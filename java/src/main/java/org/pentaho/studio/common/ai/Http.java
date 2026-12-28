/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;

/** The JSON calls of the providers without an SDK: 10 s to connect, 120 s per call, errors cleaned of the key. */
final class Http {

  static final Duration CONNECT = Duration.ofSeconds( 10 );
  static final Duration REQUEST = Duration.ofSeconds( 120 );
  private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout( CONNECT ).followRedirects( HttpClient.Redirect.NEVER ).build();

  private Http() {
  }

  /**
   * POSTs a JSON body and returns the JSON answer.
   *
   * @param who     the provider's name, for messages
   * @param secrets values to keep out of any message (the key)
   */
  static JsonNode post( String who, URI uri, Map<String, String> headers, String body, String... secrets ) {
    HttpRequest.Builder b = HttpRequest.newBuilder( uri ).timeout( REQUEST ).header( "Content-Type", "application/json" )
      .header( "Accept", "application/json" ).POST( HttpRequest.BodyPublishers.ofString( body ) );
    headers.forEach( b::header );
    HttpResponse<String> res;
    try {
      res = CLIENT.send( b.build(), HttpResponse.BodyHandlers.ofString() );
    } catch ( java.net.http.HttpTimeoutException e ) {
      throw new ProviderError( 0, who + " didn't answer within " + REQUEST.toSeconds() + " seconds." );
    } catch ( IOException e ) {
      throw new ProviderError( 0, who + " can't be reached from this server." );
    } catch ( InterruptedException e ) {
      Thread.currentThread().interrupt();
      throw new ProviderError( 0, "The call to " + who + " was interrupted." );
    }
    return answer( who, res.statusCode(), res.body(), secrets );
  }

  /** The answer, or a {@link ProviderError} with the provider's own message. */
  static JsonNode answer( String who, int status, String body, String... secrets ) {
    JsonNode r = null;
    try {
      r = AiSettings.JSON.readTree( body == null ? "" : body );
    } catch ( Exception e ) {
      // not JSON: say what came back, cut
    }
    if ( status / 100 != 2 ) {
      String detail = r == null ? body : message( r );
      throw new ProviderError( status, ProviderError.clean( who + " answered " + status + ( detail == null || detail.isBlank() ? "." : ": " + detail ), secrets ) );
    }
    if ( r == null || !r.isObject() ) {
      throw new ProviderError( status, who + " answered with something that isn't JSON." );
    }
    return r;
  }

  /** The error message in the shapes providers use: {"error":{"message"}}, {"error":"..."}, {"message"}. */
  private static String message( JsonNode r ) {
    JsonNode e = r.path( "error" );
    if ( e.isTextual() ) {
      return e.asText();
    }
    if ( e.path( "message" ).isTextual() ) {
      return e.path( "message" ).asText();
    }
    if ( r.isArray() && r.size() > 0 ) {
      return message( r.get( 0 ) );
    }
    return r.path( "message" ).asText( r.toString() );
  }
}
