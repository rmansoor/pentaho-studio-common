/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.pentaho.studio.util.Json;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class StudioParamsTest {
  private static final String MDX = "SELECT {[Measures].[Sales]} ON COLUMNS FROM [Orders] WHERE {/*@p:f1*/{[Markets].[EMEA]}/*@/p*/}";
  private static final JsonNode DEFS = Json.parse(
    "[{\"name\":\"f1\",\"label\":\"Territory\",\"level\":\"[Markets].[Territory]\",\"hierarchy\":\"[Markets]\","
      + "\"values\":[{\"u\":\"[Markets].[EMEA]\",\"c\":\"EMEA\"}]}]" );

  @Test
  void noOverridesKeepDefaultsAndStripMarkers() {
    String out = StudioParams.none().applyMdx( MDX, DEFS );
    assertEquals( "SELECT {[Measures].[Sales]} ON COLUMNS FROM [Orders] WHERE {{[Markets].[EMEA]}}", out );
  }

  @Test
  void memberOverrideReplacesSet() {
    StudioParams p = StudioParams.parse( "{\"f1\":[{\"u\":\"[Markets].[APAC]\",\"c\":\"APAC\"},{\"u\":\"[Markets].[NA]\",\"c\":\"NA\"}]}" );
    assertTrue( p.applyMdx( MDX, DEFS ).endsWith( "WHERE {{[Markets].[APAC], [Markets].[NA]}}" ) );
  }

  @Test
  void foreignOrMalformedUniqueNamesFallBackToQuotedCaptions() {
    StudioParams p = StudioParams.parse( "{\"f1\":[{\"u\":\"[Markets].[APAC]} ON ROWS FROM [X] --\",\"c\":\"A\\\"PAC\"}]}" );
    String out = p.applyMdx( MDX, DEFS );
    assertTrue( out.contains( "Filter([Markets].[Territory].Members, [Markets].CurrentMember.Caption = \"A\"\"PAC\")" ), out );
    assertFalse( out.contains( "ON ROWS FROM [X]" ) );
    StudioParams other = StudioParams.parse( "{\"f1\":[{\"u\":\"[Product].[Cars]\",\"c\":\"Cars\"}]}" );
    assertTrue( other.applyMdx( MDX, DEFS ).contains( "Caption = \"Cars\"" ) );
  }

  @Test
  void emptyOverrideKeepsDefaultUnlessAllAllowed() {
    StudioParams p = StudioParams.parse( "{\"f1\":[]}" );
    assertTrue( p.applyMdx( MDX, DEFS ).contains( "{[Markets].[EMEA]}" ) );
    JsonNode all = Json.parse( DEFS.toString().replace( "\"values\"", "\"allowAll\":true,\"values\"" ) );
    assertTrue( p.applyMdx( MDX, all ).contains( "{[Markets].[Territory].Members}" ) );
  }

  @Test
  void textValuesAndJobParamShapes() {
    assertTrue( StudioParams.parse( new String[] { "{\"f1\":[\"EMEA\"]}" } ).has( "f1" ) );
    assertTrue( StudioParams.parse( List.of( "{\"f1\":[]}" ) ).has( "f1" ) );
    assertFalse( StudioParams.parse( null ).has( "f1" ) );
    assertFalse( StudioParams.parse( "" ).has( "f1" ) );
  }

  @Test
  void reportOverridesReplaceValuesAndDropEmptyFilters() {
    JsonNode q = Json.parse( "{\"filters\":[{\"column\":\"C1\",\"op\":\"IN\",\"values\":[\"a\"],\"param\":\"r1\"},"
      + "{\"column\":\"C2\",\"op\":\"IN\",\"values\":[],\"param\":\"d\"},{\"column\":\"C3\",\"op\":\"IS_NULL\",\"values\":[]}]}" );
    JsonNode out = StudioParams.parse( "{\"r1\":[{\"u\":\"x\",\"c\":\"x\"}]}" ).applyReport( q );
    assertEquals( 2, out.path( "filters" ).size() );
    assertEquals( "x", out.path( "filters" ).get( 0 ).path( "values" ).get( 0 ).asText() );
    assertEquals( "C3", out.path( "filters" ).get( 1 ).path( "column" ).asText() );
    JsonNode bound = StudioParams.parse( "{\"d\":[\"Cars\"]}" ).applyReport( q );
    assertEquals( 3, bound.path( "filters" ).size() );
  }

  @Test
  void filterTextShowsOverriddenValues() {
    JsonNode exec = Json.parse( "{\"params\":" + DEFS + ",\"filterParts\":[{\"param\":\"f1\",\"text\":\"Territory: EMEA\"},"
      + "{\"text\":\"Year: last 2\"}]}" );
    assertEquals( "Territory: EMEA; Year: last 2", Formats.filterText( exec, StudioParams.none() ) );
    StudioParams p = StudioParams.parse( "{\"f1\":[{\"u\":\"[Markets].[NA]\",\"c\":\"NA\"}]}" );
    assertEquals( "Territory: NA; Year: last 2", Formats.filterText( exec, p ) );
  }

  @Test
  void whatIfMarkersOnlyEverBecomeNumbers() {
    String mdx = "WITH MEMBER [Measures].[P] AS [Measures].[Sales] * (1 + /*@p:price*/5/*@/p*/ / 100) SELECT";
    com.fasterxml.jackson.databind.JsonNode defs = Json.parse( "[{\"name\":\"price\",\"type\":\"number\",\"min\":-20,\"max\":20,\"values\":[{\"u\":\"n:5\",\"c\":\"5\"}]}]" );
    assertEquals( "WITH MEMBER [Measures].[P] AS [Measures].[Sales] * (1 + 7.5 / 100) SELECT",
      StudioParams.parse( "{\"price\":[{\"u\":\"n:7.5\",\"c\":\"7.5\"}]}" ).applyMdx( mdx, defs ) );
    // not given: the default; negative: bracketed; out of bounds: clamped
    assertEquals( "(1 + 5 / 100)", part( StudioParams.none().applyMdx( mdx, defs ) ) );
    assertEquals( "(1 + (-3) / 100)", part( StudioParams.parse( "{\"price\":[\"-3\"]}" ).applyMdx( mdx, defs ) ) );
    assertEquals( "(1 + 20 / 100)", part( StudioParams.parse( "{\"price\":[\"n:900\"]}" ).applyMdx( mdx, defs ) ) );
    // anything else is ignored, never pasted in
    for ( String bad : new String[] { "5) + [Measures].[Secret", "1e3", "NaN", "" } ) {
      String out = StudioParams.parse( "{\"price\":[" + Json.MAPPER.valueToTree( bad ) + "]}" ).applyMdx( mdx, defs );
      assertEquals( "(1 + 5 / 100)", part( out ), bad );
    }
  }

  private static String part( String mdx ) {
    return mdx.substring( mdx.indexOf( "(1 + " ), mdx.indexOf( " / 100)" ) + 7 );
  }
}
