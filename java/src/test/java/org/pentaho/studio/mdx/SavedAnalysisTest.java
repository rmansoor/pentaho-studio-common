/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.pentaho.studio.util.Json;

import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** CWBA-446: large analyses are built too, and a stored query is only reported when its rows can differ. */
class SavedAnalysisTest {
  private static final LocalDate TODAY = LocalDate.of( 2005, 5, 17 );
  private static final CubeModel CUBE = new CubeModel( AnalysisCheckTest.META );
  private static final String[][] LEVELS = { { "[Markets]", "[Markets].[Territory]" }, { "[Markets]", "[Markets].[State Province]" }, { "[Product]", "[Product].[Line]" },
    { "[Product]", "[Product].[Vendor]" }, { "[Ship Time]", "[Ship Time].[Months]" }, { "[Time]", "[Time].[Years]" }, { "[Time]", "[Time].[Months]" } };

  private static ObjectNode file() {
    return AnalysisCheckTest.spec().put( "version", 1 );
  }

  private static String built( ObjectNode file ) throws InvalidSpec {
    return SavedAnalysis.exec( file, CUBE, TODAY ).path( "mdx" ).asText();
  }

  private static ObjectNode filter( ObjectNode file, String kind, String hierarchy, String level ) {
    ArrayNode all = (ArrayNode) file.path( "filters" );
    ObjectNode f = all.addObject().put( "id", "f" + all.size() ).put( "kind", kind ).put( "level", level ).put( "hierarchy", hierarchy ).put( "caption", "x" );
    switch ( kind ) {
      case "members" -> f.put( "mode", "include" ).putArray( "members" ).addObject().put( "u", hierarchy + ".[a]" ).put( "c", "a" );
      case "measure" -> f.put( "measure", "[Measures].[Sales]" ).put( "op", "GT" ).putArray( "values" ).add( all.size() );
      case "lastN" -> f.put( "measure", "[Measures].[Sales]" ).put( "from", "last" ).put( "count", all.size() );
      default -> f.put( "measure", "[Measures].[Sales]" ).put( "mode", "top" ).put( "count", all.size() );
    }
    return f;
  }

  // ------------------------------------------------------------------ limits

  @Test
  void whatTheScreenSavesIsBuilt() throws Exception {
    ObjectNode f = file();
    for ( int i = 2; i <= 25; i++ ) {
      ( (ArrayNode) f.path( "measures" ) ).addObject().put( "id", "m" + i ).put( "kind", i % 2 == 0 ? "base" : "rank" ).put( "base", "[Measures].[Sales]" ).put( "caption", "M" + i );
    }
    for ( int i = 0; i < 11; i++ ) {
      ( (ArrayNode) f.path( "columns" ) ).addObject().put( "level", "[Markets].[Territory]" ).put( "hierarchy", "[Markets]" ).put( "caption", "T" );
    }
    for ( int i = 0; i < 40; i++ ) {
      filter( f, "members", "[Product]", "[Product].[Vendor]" );
    }
    ArrayNode many = ( (ObjectNode) f.path( "filters" ).get( 0 ) ).putArray( "members" );
    for ( int i = 0; i < 5000; i++ ) {
      many.addObject().put( "u", "[Product].[Cars].[Vendor " + i + "]" ).put( "c", "Vendor " + i );
    }
    assertTrue( built( f ).contains( "[Product].[Cars].[Vendor 4999]" ) );
    assertThrows( InvalidSpec.class, () -> AnalysisCheck.check( f, CUBE ), "a chart in a dashboard keeps its limits" );
  }

  @Test
  void aLongFormulaIsBuilt() throws Exception {
    ObjectNode f = file();
    ( (ArrayNode) f.path( "measures" ) ).addObject().put( "id", "c" ).put( "kind", "calc" ).put( "caption", "c" ).put( "expression", "[Measures].[Sales]" + " + [Measures].[Sales]".repeat( 400 ) );
    assertTrue( built( f ).length() > 8000 );
  }

  @Test
  void thereIsStillAnEnd() {
    ObjectNode f = file();
    for ( int i = 0; i < 201; i++ ) {
      filter( f, "members", "[Product]", "[Product].[Vendor]" );
    }
    assertTrue( assertThrows( InvalidSpec.class, () -> built( f ) ).getMessage().contains( "at most 200 filters" ) );
  }

  /** CWBA-449: a filter that the report's own query has room for, repeated by a query for each level with subtotals. */
  @Test
  void subtotalsOnManyLevelsCantMultiplyAQueryWithoutEnd() throws Exception {
    ObjectNode f = file();
    ArrayNode many = filter( f, "members", "[Product]", "[Product].[Vendor]" ).putArray( "members" );
    for ( int i = 0; i < 50_000; i++ ) {
      many.addObject().put( "u", "[Product].[Cars].[Vendor " + i + "]" ).put( "c", "Vendor " + i );
    }
    ArrayNode rows = f.putArray( "rows" );
    for ( int i = 0; i < 100; i++ ) {
      rows.addObject().put( "level", "[Product].[Vendor]" ).put( "hierarchy", "[Product]" ).put( "caption", "Vendor" );
    }
    built( f );
    rows.forEach( r -> ( (ObjectNode) r ).put( "showSubtotals", true ) );
    InvalidSpec refused = assertThrows( InvalidSpec.class, () -> built( f ) );
    assertTrue( refused.getMessage().contains( "too large a query" ), refused.getMessage() );
  }

  /** Rankings on many fields, over a filter with many members: each repeats what comes before it. */
  @Test
  void aFileCantAskForAnEndlessQuery() {
    ObjectNode f = file();
    ArrayNode many = filter( f, "members", "[Product]", "[Product].[Vendor]" ).putArray( "members" );
    for ( int i = 0; i < 50_000; i++ ) {
      many.addObject().put( "u", "[Product].[Cars].[Vendor " + i + "]" ).put( "c", "Vendor " + i );
    }
    for ( int i = 0; i < 199; i++ ) {
      String[] l = LEVELS[i % LEVELS.length];
      filter( f, new String[] { "topN", "measure", "lastN" }[i % 3], l[0], l[1] );
    }
    // The builder must refuse this file ("too large a query"), and quickly (CWBA-481): it is refused in about 0.1 s, so
    // ten seconds leaves room for a busy machine, while a builder that works on (20 s before) or never stops fails.
    InvalidSpec refused = assertTimeoutPreemptively( Duration.ofSeconds( 10 ), () -> assertThrows( InvalidSpec.class, () -> built( f ) ),
      "an endless query was not stopped" );
    assertTrue( refused.getMessage().contains( "too large a query" ), refused.getMessage() );
  }

  /** The same with a filter of many captions: each ranking repeats its condition, made once. */
  @Test
  void manyCaptionsAreRefusedQuicklyToo() {
    ObjectNode f = file();
    ArrayNode captions = filter( f, "members", "[Product]", "[Product].[Vendor]" ).put( "kind", "captions" ).putArray( "captions" );
    for ( int i = 0; i < 50_000; i++ ) {
      captions.add( "Vendor " + i );
    }
    for ( int i = 0; i < 199; i++ ) {
      String[] l = LEVELS[i % LEVELS.length];
      filter( f, new String[] { "topN", "measure", "lastN" }[i % 3], l[0], l[1] );
    }
    InvalidSpec refused = assertTimeoutPreemptively( Duration.ofSeconds( 10 ), () -> assertThrows( InvalidSpec.class, () -> built( f ) ),
      "an endless query was not stopped" );
    assertTrue( refused.getMessage().contains( "too large a query" ), refused.getMessage() );
  }

  // ------------------------------------------------------------------ what is said

  private static boolean differs( Consumer<ObjectNode> change, String... bound ) {
    ObjectNode f = file();
    change.accept( f );
    return SavedAnalysis.mayDiffer( f, Json.MAPPER.createObjectNode().put( "mdx", "SELECT" ), List.of( bound ) );
  }

  @Test
  void onlyWhatTheOrderOfFiltersChangesIsReported() {
    assertFalse( differs( f -> { } ) );
    assertFalse( differs( f -> filter( f, "members", "[Product]", "[Product].[Line]" ) ) );
    assertFalse( differs( f -> {
      filter( f, "members", "[Product]", "[Product].[Line]" );
      filter( f, "members", "[Markets]", "[Markets].[Territory]" );
    } ) );
    assertFalse( differs( f -> filter( f, "members", "[Product]", "[Product].[Line]" ), "[Markets]" ) );

    assertTrue( differs( f -> filter( f, "topN", "[Product]", "[Product].[Line]" ) ) );
    assertTrue( differs( f -> filter( f, "lastN", "[Product]", "[Product].[Line]" ) ) );
    assertTrue( differs( f -> filter( f, "measure", "[Product]", "[Product].[Line]" ) ) );
    assertTrue( differs( f -> {
      filter( f, "members", "[Time]", "[Time].[Years]" );
      filter( f, "members", "[Time]", "[Time].[Months]" );
    } ), "two levels of one field" );
    assertTrue( differs( f -> filter( f, "members", "[Product]", "[Product].[Line]" ), "[Product]" ), "the dashboard filters it too" );
    assertTrue( differs( f -> AnalysisCheckTest.measure( f ).put( "sort", "DESC" ) ) );
    assertTrue( differs( f -> AnalysisCheckTest.measure( f ).put( "kind", "rank" ) ) );
    assertFalse( differs( f -> AnalysisCheckTest.measure( f ).put( "kind", "runningSum" ) ) );
    assertTrue( differs( f -> {
      AnalysisCheckTest.measure( f ).put( "kind", "runningSum" );
      ( (ObjectNode) f.path( "options" ) ).put( "grandTotalRows", true );
    } ), "its grand total is gone" );
  }

  @Test
  void aQueryBuiltAsNowGivesTheSameRows() throws Exception {
    ObjectNode f = file();
    filter( f, "topN", "[Product]", "[Product].[Line]" );
    filter( f, "members", "[Markets]", "[Markets].[Territory]" );
    ObjectNode exec = SavedAnalysis.exec( f, CUBE, TODAY );
    assertEquals( MdxBuilder.BUILD, exec.path( "build" ).asInt() );
    assertFalse( SavedAnalysis.mayDiffer( f, exec, List.of() ) );
    exec.put( "build", MdxBuilder.BUILD + 1 );
    assertTrue( SavedAnalysis.mayDiffer( f, exec, List.of() ) );
  }
}
