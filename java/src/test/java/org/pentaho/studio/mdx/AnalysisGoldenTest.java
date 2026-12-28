/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.pentaho.studio.util.Json;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** CWBA-427: the server's query for a saved analysis is the browser's (see analysisGolden.test.ts). */
class AnalysisGoldenTest {
  private static final LocalDate TODAY = LocalDate.of( 2005, 5, 17 );
  /** The browser writes 25 where Java may write 25.0. */
  private static final Comparator<JsonNode> BY_VALUE = ( a, b ) -> a.isNumber() && b.isNumber() ? Double.compare( a.asDouble(), b.asDouble() ) : a.equals( b ) ? 0 : 1;

  static JsonNode golden() throws Exception {
    try ( InputStream in = AnalysisGoldenTest.class.getResourceAsStream( "/analysis-golden.json" ) ) {
      return Json.parse( new String( in.readAllBytes(), StandardCharsets.UTF_8 ) );
    }
  }

  @TestFactory
  List<DynamicTest> theServersQueryIsTheBrowsers() throws Exception {
    JsonNode golden = golden();
    List<DynamicTest> tests = new ArrayList<>();
    for ( JsonNode c : golden.path( "cases" ) ) {
      tests.add( DynamicTest.dynamicTest( c.path( "name" ).asText(), () -> {
        CubeModel cube = new CubeModel( golden.path( "metas" ).path( c.path( "meta" ).asText() ) );
        JsonNode expected = c.path( "expected" );
        if ( expected.isNull() ) {
          assertThrows( InvalidSpec.class, () -> SavedAnalysis.exec( c.path( "spec" ), cube, TODAY ) );
          return;
        }
        JsonNode built = SavedAnalysis.exec( c.path( "spec" ), cube, TODAY );
        for ( String query : List.of( "mdx", "totalsMdx" ) ) {
          assertEquals( expected.path( query ).asText(), built.path( query ).asText() );
        }
        assertTrue( expected.equals( BY_VALUE, built ), () -> "expected " + expected + "\nbut was " + built );
      } ) );
    }
    assertTrue( tests.size() > 40, tests.size() + " cases" );
    return tests;
  }

  private static void refused( String reason, Consumer<ObjectNode> change ) throws Exception {
    JsonNode golden = golden();
    JsonNode c = golden.path( "cases" ).get( 0 );
    ObjectNode file = c.path( "spec" ).deepCopy();
    CubeModel cube = new CubeModel( golden.path( "metas" ).path( c.path( "meta" ).asText() ) );
    SavedAnalysis.exec( file, cube, TODAY );
    change.accept( file );
    InvalidSpec e = assertThrows( InvalidSpec.class, () -> SavedAnalysis.exec( file, cube, TODAY ) );
    assertTrue( e.getMessage().contains( reason ), e.getMessage() );
  }

  @Test
  void anIncompleteOrUnknownFileIsNotBuilt() throws Exception {
    refused( "version", f -> f.put( "version", 2 ) );
    refused( "version", f -> f.remove( "version" ) );
    refused( "version", f -> f.put( "kind", "report" ) );
    refused( "complete", f -> f.remove( "options" ) );
    refused( "complete", f -> f.remove( "cube" ) );
    refused( "levels", f -> f.remove( "rows" ) );
    refused( "measures", f -> f.remove( "measures" ) );
    refused( "filters", f -> f.remove( "filters" ) );
    refused( "isn't one of this cube's", f -> ( (ObjectNode) f.path( "measures" ).get( 0 ) ).put( "base", "[Measures].[Salary]" ) );
  }
}
