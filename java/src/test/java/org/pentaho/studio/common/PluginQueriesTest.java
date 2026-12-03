package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.pentaho.studio.util.Json;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PluginQueriesTest {
  /** A plugin's bean: echoes the catalog, rejects a missing mdx, fails on "boom". */
  static final PluginQueries.Provider BEAN = new PluginQueries.Provider() {
    @Override
    protected Object query( JsonNode req ) {
      String mdx = Json.required( req, "mdx" );
      if ( mdx.equals( "secret" ) ) {
        throw new SecurityException( "Not allowed to read this model" );
      }
      if ( mdx.equals( "boom" ) ) {
        throw new IllegalStateException( "Mondrian said no" );
      }
      return Map.of( "catalog", req.path( "catalog" ).asText() );
    }
  };

  @Test
  void runsTheBeanAndReturnsItsJson() throws Exception {
    assertEquals( "{\"catalog\":\"SteelWheels\"}", PluginQueries.call( BEAN, "xview.query", "{\"catalog\":\"SteelWheels\",\"mdx\":\"SELECT\"}" ) );
  }

  @Test
  void rejectedIs400DeniedIs403FailedIs500WithTheMessage() {
    PluginQueries.Failure bad = assertThrows( PluginQueries.Failure.class, () -> PluginQueries.call( BEAN, "xview.query", "{\"catalog\":\"c\"}" ) );
    assertEquals( 400, bad.status );
    assertEquals( "Missing required field 'mdx'", bad.getMessage() );
    PluginQueries.Failure fail = assertThrows( PluginQueries.Failure.class, () -> PluginQueries.call( BEAN, "xview.query", "{\"mdx\":\"boom\"}" ) );
    assertEquals( 500, fail.status );
    assertEquals( "Mondrian said no", fail.getMessage() );
    assertEquals( "Mondrian said no", fail.getCause().getCause().getMessage(), "the plugin's exception is kept for the caller to log" );
    PluginQueries.Failure denied = assertThrows( PluginQueries.Failure.class, () -> PluginQueries.call( BEAN, "xtable.query", "{\"mdx\":\"secret\"}" ) );
    assertEquals( 403, denied.status );
  }

  @Test
  void noBeanIs501() {
    assertEquals( 501, assertThrows( PluginQueries.Failure.class, () -> PluginQueries.call( null, "xtable.query", "{}" ) ).status );
  }
}
