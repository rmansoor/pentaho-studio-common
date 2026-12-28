/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.util;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.LinkedHashMap;
import java.util.Map;

/** Small JSON helpers. Responses are serialized here so we don't depend on the server's Jersey JSON provider setup. */
public final class Json {
  public static final ObjectMapper MAPPER = new ObjectMapper();

  private Json() {
  }

  public static JsonNode parse( String body ) {
    try {
      return MAPPER.readTree( body == null || body.isBlank() ? "{}" : body );
    } catch ( Exception e ) {
      throw new BadRequest( "Malformed JSON body: " + e.getMessage() );
    }
  }

  public static Response ok( Object value ) {
    try {
      return Response.ok( MAPPER.writeValueAsString( value ), MediaType.APPLICATION_JSON_TYPE )
        .header( "Cache-Control", "no-store" ).build();
    } catch ( Exception e ) {
      return error( 500, "Serialization failed: " + e.getMessage() );
    }
  }

  public static Response error( int status, String message ) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put( "error", message == null ? "Unknown error" : message );
    try {
      return Response.status( status ).type( MediaType.APPLICATION_JSON_TYPE )
        .entity( MAPPER.writeValueAsString( m ) ).build();
    } catch ( Exception e ) {
      return Response.status( status ).build();
    }
  }

  public static String text( JsonNode n, String field, String dflt ) {
    JsonNode v = n == null ? null : n.get( field );
    return v == null || v.isNull() ? dflt : v.asText();
  }

  public static String required( JsonNode n, String field ) {
    String v = text( n, field, null );
    if ( v == null || v.isBlank() ) {
      throw new BadRequest( "Missing required field '" + field + "'" );
    }
    return v;
  }

  /** Thrown for client errors; mapped to HTTP 400 by the resources. */
  public static class BadRequest extends RuntimeException {
    public BadRequest( String msg ) {
      super( msg );
    }
  }

  /** A JDBC / result-set value as a JSON-friendly value: decimals as doubles, dates as ISO local date-time. */
  public static Object value( Object v ) {
    if ( v == null ) {
      return null;
    }
    if ( v instanceof java.math.BigDecimal ) {
      return ( (java.math.BigDecimal) v ).doubleValue();
    }
    if ( v instanceof Number || v instanceof Boolean ) {
      return v;
    }
    if ( v instanceof java.util.Date ) {
      return new java.text.SimpleDateFormat( "yyyy-MM-dd'T'HH:mm:ss" ).format( (java.util.Date) v );
    }
    return String.valueOf( v );
  }
}
