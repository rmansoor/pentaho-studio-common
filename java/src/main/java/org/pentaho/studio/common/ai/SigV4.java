/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * AWS Signature Version 4 for one request (CWBA-965), so Bedrock can be called with an access key and no AWS SDK. Only
 * what a JSON POST needs: the path, an optional query, the host and date headers (and the session token, if any), and
 * the payload's hash. Checked against AWS's published test suite.
 */
final class SigV4 {

  static final DateTimeFormatter AMZ_DATE = DateTimeFormatter.ofPattern( "yyyyMMdd'T'HHmmss'Z'" ).withZone( ZoneOffset.UTC );

  private SigV4() {
  }

  /** The access key's parts; the session token may be empty. */
  record Credentials( String accessKeyId, String secretAccessKey, String sessionToken ) {
    @Override
    public String toString() {
      return "Credentials[" + accessKeyId + "]";
    }
  }

  /**
   * The headers to add: x-amz-date, x-amz-security-token (with a session token) and Authorization.
   *
   * @param path      the request's path as sent, already percent-encoded
   * @param query     the request's query as sent (may be empty)
   * @param otherSigned other headers to sign, lower-case names (host is added)
   * @param doubleEncode every service but S3 signs the path encoded once more
   */
  static Map<String, String> sign( String method, String host, String path, String query, Map<String, String> otherSigned, byte[] payload,
                                   String region, String service, Credentials c, ZonedDateTime at, boolean doubleEncode ) {
    String amzDate = AMZ_DATE.format( at );
    String day = amzDate.substring( 0, 8 );
    TreeMap<String, String> headers = new TreeMap<>();
    otherSigned.forEach( ( k, v ) -> headers.put( k.toLowerCase( Locale.ROOT ), v.strip() ) );
    headers.put( "host", host );
    headers.put( "x-amz-date", amzDate );
    if ( c.sessionToken() != null && !c.sessionToken().isEmpty() ) {
      headers.put( "x-amz-security-token", c.sessionToken() );
    }
    StringBuilder canonicalHeaders = new StringBuilder();
    headers.forEach( ( k, v ) -> canonicalHeaders.append( k ).append( ':' ).append( v.replaceAll( "\\s+", " " ) ).append( '\n' ) );
    String signed = String.join( ";", headers.keySet() );
    String canonical = method + "\n" + canonicalPath( path, doubleEncode ) + "\n" + canonicalQuery( query ) + "\n" + canonicalHeaders + "\n"
      + signed + "\n" + hex( sha256( payload ) );
    String scope = day + "/" + region + "/" + service + "/aws4_request";
    String toSign = "AWS4-HMAC-SHA256\n" + amzDate + "\n" + scope + "\n" + hex( sha256( canonical.getBytes( StandardCharsets.UTF_8 ) ) );
    byte[] key = hmac( ( "AWS4" + c.secretAccessKey() ).getBytes( StandardCharsets.UTF_8 ), day );
    key = hmac( key, region );
    key = hmac( key, service );
    key = hmac( key, "aws4_request" );
    String signature = hex( hmac( key, toSign ) );
    Map<String, String> out = new TreeMap<>();
    out.put( "x-amz-date", amzDate );
    if ( headers.containsKey( "x-amz-security-token" ) ) {
      out.put( "x-amz-security-token", c.sessionToken() );
    }
    out.put( "Authorization", "AWS4-HMAC-SHA256 Credential=" + c.accessKeyId() + "/" + scope + ", SignedHeaders=" + signed + ", Signature=" + signature );
    return out;
  }

  static String canonicalPath( String path, boolean doubleEncode ) {
    if ( path == null || path.isEmpty() ) {
      return "/";
    }
    if ( !doubleEncode ) {
      return path;
    }
    StringBuilder b = new StringBuilder();
    for ( String seg : path.split( "/", -1 ) ) {
      b.append( encode( seg ) ).append( '/' );
    }
    return b.substring( 0, b.length() - 1 );
  }

  static String canonicalQuery( String query ) {
    if ( query == null || query.isEmpty() ) {
      return "";
    }
    TreeMap<String, String> sorted = new TreeMap<>();
    for ( String part : query.split( "&" ) ) {
      int eq = part.indexOf( '=' );
      sorted.put( eq < 0 ? part : part.substring( 0, eq ), eq < 0 ? "" : part.substring( eq + 1 ) );
    }
    StringBuilder b = new StringBuilder();
    sorted.forEach( ( k, v ) -> b.append( b.isEmpty() ? "" : "&" ).append( k ).append( '=' ).append( v ) );
    return b.toString();
  }

  /** RFC 3986 percent-encoding: everything but A-Z a-z 0-9 - _ . ~ */
  static String encode( String s ) {
    StringBuilder b = new StringBuilder();
    for ( byte x : s.getBytes( StandardCharsets.UTF_8 ) ) {
      int c = x & 0xff;
      if ( c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-' || c == '_' || c == '.' || c == '~' ) {
        b.append( (char) c );
      } else {
        b.append( '%' ).append( String.format( "%02X", c ) );
      }
    }
    return b.toString();
  }

  static byte[] sha256( byte[] data ) {
    try {
      return MessageDigest.getInstance( "SHA-256" ).digest( data );
    } catch ( Exception e ) {
      throw new IllegalStateException( e );
    }
  }

  static byte[] hmac( byte[] key, String data ) {
    try {
      Mac mac = Mac.getInstance( "HmacSHA256" );
      mac.init( new SecretKeySpec( key, "HmacSHA256" ) );
      return mac.doFinal( data.getBytes( StandardCharsets.UTF_8 ) );
    } catch ( Exception e ) {
      throw new IllegalStateException( e );
    }
  }

  static String hex( byte[] b ) {
    return HexFormat.of().formatHex( b );
  }
}
