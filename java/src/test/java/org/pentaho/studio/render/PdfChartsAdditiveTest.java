/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.pentaho.studio.mdx.CubeModel;
import org.pentaho.studio.util.Json;

import java.util.List;
import java.util.function.IntPredicate;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Which measures a scheduled analysis's 100% and waterfall charts may add up (CWBA-805). */
class PdfChartsAdditiveTest {
  private static JsonNode json( String s ) throws Exception {
    return Json.MAPPER.readTree( s.replace( '\'', '"' ) );
  }

  @Test
  void onlySumsAndCountsOfTheCubeAddUp() throws Exception {
    CubeModel cube = new CubeModel( json( "{'measures':[{'uniqueName':'[Measures].[Sales]','aggregator':'sum'},"
      + "{'uniqueName':'[Measures].[Orders]','aggregator':'count'},{'uniqueName':'[Measures].[Price]','aggregator':'avg'}]}" ) );
    JsonNode file = json( "{'measures':[{'kind':'base','base':'[Measures].[Sales]','id':'s'},{'kind':'base','base':'[Measures].[Orders]','id':'o'},"
      + "{'kind':'base','base':'[Measures].[Price]','id':'p'},{'kind':'calc','base':'[Measures].[Sales]','id':'c'}]}" );
    TableData t = new TableData();
    t.keys.addAll( List.of( "", "[Measures].[Sales]", "cmp:[Measures].[Orders]", "[Measures].[Price]", "[Measures].[__c]", "[Measures].[__s]" ) );
    IntPredicate adds = PdfCharts.additive( t, file, cube );
    assertFalse( adds.test( 0 ) );
    assertTrue( adds.test( 1 ) );
    assertTrue( adds.test( 2 ) );
    assertFalse( adds.test( 3 ), "an average" );
    assertFalse( adds.test( 4 ), "a calculated measure" );
    assertTrue( adds.test( 5 ), "a sum limited to a period" );
    assertFalse( adds.test( 9 ) );
  }

  @Test
  void withoutTheCubeNothingAddsUp() throws Exception {
    TableData t = new TableData();
    t.keys.add( "[Measures].[Sales]" );
    assertFalse( PdfCharts.additive( t, json( "{'measures':[{'kind':'base','base':'[Measures].[Sales]'}]}" ), null ).test( 0 ) );
  }
}
