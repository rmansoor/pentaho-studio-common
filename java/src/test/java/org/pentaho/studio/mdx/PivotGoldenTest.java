package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import org.pentaho.studio.render.PivotLayout;
import org.pentaho.studio.util.Json;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** CWBA-449: the server lays a result out as the browser does. {@code pivotGolden.test.ts} writes what the browser shows. */
public class PivotGoldenTest {
  public static JsonNode golden() throws Exception {
    try ( InputStream in = PivotGoldenTest.class.getResourceAsStream( "/pivot-golden.json" ) ) {
      return Json.parse( new String( in.readAllBytes(), StandardCharsets.UTF_8 ) );
    }
  }

  static PivotBuilder.Result result( JsonNode json ) {
    PivotBuilder.Result out = new PivotBuilder.Result();
    json.path( "columns" ).forEach( t -> out.columns.add( tuple( t ) ) );
    json.path( "rows" ).forEach( t -> out.rows.add( tuple( t ) ) );
    json.path( "cells" ).forEach( row -> {
      Double[] values = new Double[ row.size() ];
      String[] texts = new String[ row.size() ];
      for ( int i = 0; i < row.size(); i++ ) {
        values[ i ] = row.get( i ).path( 0 ).isNumber() ? row.get( i ).path( 0 ).asDouble() : null;
        texts[ i ] = row.get( i ).path( 1 ).isTextual() ? row.get( i ).path( 1 ).asText() : null;
      }
      out.values.add( values );
      out.texts.add( texts );
    } );
    return out;
  }

  private static List<PivotBuilder.Member> tuple( JsonNode t ) {
    List<PivotBuilder.Member> out = new ArrayList<>();
    t.forEach( m -> out.add( new PivotBuilder.Member( m.path( "u" ).asText(), m.path( "c" ).asText(), m.path( "l" ).asText(), m.path( "h" ).asText(), m.path( "d" ).asInt() ) ) );
    return out;
  }

  public static PivotLayout layout( JsonNode golden, JsonNode c ) {
    List<PivotBuilder.Result> results = new ArrayList<>();
    c.path( "results" ).forEach( r -> results.add( result( r ) ) );
    CubeModel cube = new CubeModel( golden.path( "metas" ).path( c.path( "spec" ).path( "cube" ).asText() ) );
    return PivotBuilder.build( c.path( "spec" ), cube, results.get( 0 ), c.path( "totals" ), c.path( "totals" ).isEmpty() ? List.of() : results.subList( 1, results.size() ) );
  }

  @TestFactory
  List<DynamicTest> theServersTableIsTheScreens() throws Exception {
    JsonNode golden = golden();
    List<DynamicTest> tests = new ArrayList<>();
    for ( JsonNode c : golden.path( "cases" ) ) {
      tests.add( DynamicTest.dynamicTest( c.path( "name" ).asText(), () -> {
        // through the class, so that 150 and 150.0 are one number
        PivotLayout screen = Json.MAPPER.convertValue( c.path( "layout" ), PivotLayout.class );
        assertTrue( screen.rows.size() > 0 );
        assertEquals( Json.MAPPER.valueToTree( screen ).toPrettyString(), Json.MAPPER.valueToTree( layout( golden, c ) ).toPrettyString() );
      } ) );
    }
    return tests;
  }
}
