/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.pentaho.studio.util.Json;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertNull;

/** CWBA-407: the dates of "relative to today" filters move with the day a saved query runs. */
class RelativeDatesTest {
  private static final LocalDate DEC = LocalDate.of( 2026, 12, 16 );

  static String filter( int count, boolean current, String format, String asOf ) {
    return "{\"kind\":\"relativeDate\",\"hierarchy\":\"[Time]\",\"level\":\"[Time].[Months]\",\"caption\":\"Month\",\"count\":" + count
      + ",\"includeCurrent\":" + current + ",\"dateFormat\":\"" + format + "\"" + ( asOf == null ? "" : ",\"asOf\":\"" + asOf + "\"" ) + "}";
  }

  /** A file saved before CWBA-407: the definition is in its filters only. */
  static JsonNode old( String set, String filters ) {
    return Json.parse( "{\"filters\":[" + filters + "],\"exec\":{\"mdx\":\"SELECT A ON 0 FROM [C] WHERE {" + set + "}\",\"totalsMdx\":\"SELECT T ON 0 FROM [C] WHERE {" + set + "}\"}}" );
  }

  static String mdx( JsonNode file, LocalDate today ) {
    return RelativeDates.run( file, today ).exec.path( "mdx" ).asText();
  }

  @Test
  void theSameFileOnTwoDaysReadsTwoPeriods() {
    JsonNode f = old( "{[Time].[2005].[QTR2].[May].Lag(2) : [Time].[2005].[QTR2].[May]}", filter( 3, true, "[yyyy].['QTR'q].[MMM]", null ) );
    assertEquals( "SELECT A ON 0 FROM [C] WHERE {{[Time].[2026].[QTR4].[Dec].Lag(2) : [Time].[2026].[QTR4].[Dec]}}", mdx( f, DEC ) );
    assertEquals( "SELECT A ON 0 FROM [C] WHERE {{[Time].[2027].[QTR1].[Jan].Lag(2) : [Time].[2027].[QTR1].[Jan]}}", mdx( f, DEC.plusMonths( 1 ) ) );
    RelativeDates.Run run = RelativeDates.run( f, DEC );
    assertEquals( "SELECT T ON 0 FROM [C] WHERE {{[Time].[2026].[QTR4].[Dec].Lag(2) : [Time].[2026].[QTR4].[Dec]}}", run.exec.path( "totalsMdx" ).asText() );
    assertEquals( "Month: last 3", run.periods.get( 0 ).text );
    assertEquals( "2026 QTR4 Dec", run.periods.get( 0 ).end );
    assertEquals( "SELECT A ON 0 FROM [C] WHERE {{[Time].[2005].[QTR2].[May].Lag(2) : [Time].[2005].[QTR2].[May]}}", f.path( "exec" ).path( "mdx" ).asText(), "the file isn't changed" );
  }

  /** CWBA-449: subtotals and total columns are for the same dates as the rows. */
  @Test
  void theTotalsMoveToo() {
    ObjectNode f = old( "{[Time].[2005].[QTR2].[May].Lag(2) : [Time].[2005].[QTR2].[May]}", filter( 3, true, "[yyyy].['QTR'q].[MMM]", null ) ).deepCopy();
    ObjectNode exec = (ObjectNode) f.path( "exec" );
    exec.putArray( "totals" ).addObject().put( "rows", "data" ).put( "mdx", exec.path( "mdx" ).asText() );
    exec.withArray( "totals" ).addObject().put( "rows", 0 ).putNull( "mdx" );
    JsonNode out = RelativeDates.run( f, DEC ).exec;
    assertEquals( out.path( "mdx" ), out.path( "totals" ).get( 0 ).path( "mdx" ) );
    assertTrue( out.path( "totals" ).get( 1 ).path( "mdx" ).isNull() );
  }

  @Test
  void everyFormatTheBrowserWritesIsFound() {
    for ( String format : new String[] { "[yyyy]", "[yyyy].[q]", "[yyyy].[MMMM]", "[yyyy].[M]", "[yyyy].[MM].[dd]", "[yy].[d]", "['FY'yy].[MMM]", "[yyyy-MM-dd]" } ) {
      for ( boolean current : new boolean[] { true, false } ) {
        String def = filter( 4, current, format, null );
        // saved on single- and double-digit days
        for ( LocalDate saved : new LocalDate[] { LocalDate.of( 2003, 2, 5 ), LocalDate.of( 2019, 11, 28 ) } ) {
          String was = RelativeDates.set( Json.parse( def ), saved );
          assertEquals( "SELECT A ON 0 FROM [C] WHERE {" + RelativeDates.set( Json.parse( def ), DEC ) + "}", mdx( old( was, def ), DEC ), format );
        }
      }
    }
  }

  @Test
  void beforeTheCurrentPeriod() {
    assertEquals( "{[Time].[2026].[12].Lag(2) : [Time].[2026].[12].Lag(1)}", RelativeDates.set( Json.parse( filter( 2, false, "[yyyy].[M]", null ) ), DEC ) );
    assertEquals( "Month: last 2 before current", RelativeDates.describe( Json.parse( filter( 2, false, "[yyyy].[M]", null ) ) ) );
  }

  @Test
  void asOfStaysFixedAlsoBesideOneThatMoves() {
    String fixed = filter( 3, true, "[yyyy]", "2004-12-31" );
    String set = "{[Time].[2004].Lag(2) : [Time].[2004]}";
    JsonNode f = old( set, fixed );
    assertEquals( f.path( "exec" ).path( "mdx" ).asText(), mdx( f, DEC ) );
    assertEquals( set, RelativeDates.run( f, DEC ).periods.get( 0 ).set );
    assertEquals( "Month: last 3 as of 2004-12-31", RelativeDates.run( f, DEC ).periods.get( 0 ).text );

    String both = mdx( old( set + " * {[Time].[2005].Lag(2) : [Time].[2005]}", fixed + "," + filter( 3, true, "[yyyy]", null ) ), DEC );
    assertEquals( "SELECT A ON 0 FROM [C] WHERE {" + set + " * {[Time].[2026].Lag(2) : [Time].[2026]}}", both );
  }

  @Test
  void withoutADayTheSavedPeriodIsKeptAndNamed() {
    JsonNode f = old( "{[Time].[2005].Lag(2) : [Time].[2005]}", filter( 3, true, "[yyyy]", null ) );
    RelativeDates.Run run = RelativeDates.run( f, null );
    assertEquals( f.path( "exec" ), run.exec );
    assertEquals( "{[Time].[2005].Lag(2) : [Time].[2005]}", run.periods.get( 0 ).set );
  }

  @Test
  void aSnapshotsOwnDefinitionWinsAndAMissingOneIsReported() {
    // the dashboard's snapshot still says 3 periods, the analysis was changed to 6 afterwards
    JsonNode f = Json.parse( "{\"filters\":[" + filter( 6, true, "[yyyy]", null ) + "],\"exec\":{\"dates\":[" + filter( 3, true, "[yyyy]", null )
      + "],\"mdx\":\"{[Time].[2005].Lag(2) : [Time].[2005]}\"}}" );
    assertEquals( "{[Time].[2026].Lag(2) : [Time].[2026]}", mdx( f, DEC ) );
    JsonNode stale = old( "{[Time].[2005].Lag(2) : [Time].[2005]}", filter( 6, true, "[yyyy]", null ) );
    assertEquals( stale.path( "exec" ).path( "mdx" ).asText(), mdx( stale, DEC ) );
    assertNull( RelativeDates.run( stale, DEC ).periods.get( 0 ).set );
  }

  @Test
  void filesWithoutDateFiltersAreLeftAlone() {
    JsonNode f = old( "{[Time].[2005].Lag(2) : [Time].[2005]}", "{\"kind\":\"members\",\"hierarchy\":\"[Time]\"}" );
    assertEquals( f.path( "exec" ), RelativeDates.run( f, DEC ).exec );
    assertEquals( DEC, RelativeDates.runDate( Json.parse( "{\"exec\":{\"runDate\":\"2026-12-16\"}}" ), LocalDate.EPOCH ) );
    assertEquals( LocalDate.EPOCH, RelativeDates.runDate( f, LocalDate.EPOCH ) );
  }
}
