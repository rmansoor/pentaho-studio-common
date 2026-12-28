/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.awt.Color;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** CWBA-796, CWBA-805: a chart drawn for a PDF uses the series colours it is given, else the usual ones. */
class ChartColorsTest {
  private static final Color BRAND_1 = new Color( 0x11, 0x22, 0x33 );
  private static final Color BRAND_2 = new Color( 0xAB, 0xCD, 0xEF );

  private static TableData table( String view ) {
    TableData t = new TableData();
    t.view = view;
    t.labelColumns = 1;
    t.headers.addAll( List.of( "Region", "Sales", "Units", "Cost" ) );
    t.numeric.addAll( List.of( false, true, true, true ) );
    for ( String r : List.of( "East", "West" ) ) {
      t.addRow( TableData.RowKind.DATA, List.of( r, "1", "2", "3" ), new ArrayList<>( List.of( r, 1d, 2d, 3d ) ) );
    }
    return t;
  }

  @Test
  void theKernelIsGivenTheColoursInTurn() throws Exception {
    TableData t = table( "column" );
    t.colors = List.of( BRAND_1, BRAND_2 );
    JsonNode colors = PdfCharts.input( t, null, null, null, null, 400, 240 ).path( "options" ).path( "colors" );
    assertEquals( "#112233", colors.get( 0 ).asText() );
    assertEquals( "#abcdef", colors.get( 1 ).asText() );
  }

  @Test
  void seriesAndSlicesAreDrawnInThem() {
    TableData t = table( "column" );
    t.colors = List.of( BRAND_1, BRAND_2 );
    String svg = PdfCharts.svg( t, null, null, null, null, 400, 240 ).toLowerCase( Locale.ROOT );
    assertTrue( svg.contains( "#112233" ) || svg.contains( "rgb(17,34,51)" ), "first series" );
    assertTrue( svg.contains( "#abcdef" ) || svg.contains( "rgb(171,205,239)" ), "second series" );
    TableData pie = table( "pie" );
    pie.colors = List.of( BRAND_2 );
    String slices = PdfCharts.svg( pie, null, null, null, null, 400, 240 ).toLowerCase( Locale.ROOT );
    assertTrue( slices.contains( "#abcdef" ) || slices.contains( "rgb(171,205,239)" ), "a slice" );
  }

  @Test
  void theUsualColoursWithoutAny() throws Exception {
    TableData t = table( "column" );
    assertTrue( PdfCharts.input( t, null, null, null, null, 400, 240 ).path( "options" ).path( "colors" ).isMissingNode() );
    assertFalse( PdfCharts.svg( t, null, null, null, null, 400, 240 ).toLowerCase( Locale.ROOT ).contains( "#112233" ) );
  }
}
