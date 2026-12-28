/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.awt.Color;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * CWBA-795, CWBA-805: a chart's forecast, references and events in the PDF, as the dashboard draws them on screen: the
 * kernel is given them as chartExtras.ts has them and draws them with the browser's code.
 */
class ChartExtrasTest {

  private static TableData months( String view, double... values ) {
    TableData t = new TableData();
    t.view = view;
    t.labelColumns = 1;
    t.headers.addAll( List.of( "Month", "Sales" ) );
    t.numeric.addAll( List.of( false, true ) );
    for ( int i = 0; i < values.length; i++ ) {
      String m = "M" + ( i + 1 );
      t.addRow( TableData.RowKind.DATA, List.of( m, String.valueOf( values[ i ] ) ), new ArrayList<>( List.of( m, values[ i ] ) ) );
    }
    return t;
  }

  private static TableData withExtras() {
    TableData t = months( "line", 10, 12, 15, 14, 18, 21 );
    t.extras = new ChartExtras();
    t.extras.forecastPeriods = 3;
    t.extras.references.add( new ChartExtras.Reference( "Target", 40, null, null ) );
    t.extras.references.add( new ChartExtras.Reference( "Normal", 12, 16d, new Color( 0x1F, 0xA2, 0x8A ) ) );
    t.extras.events.add( new ChartExtras.Event( "M3", "Price change" ) );
    return t;
  }

  @Test
  void theKernelIsGivenTheExtrasAsTheBrowserHasThem() throws Exception {
    JsonNode x = PdfCharts.input( withExtras(), null, null, null, null, 400, 240 ).path( "extras" );
    assertEquals( 3, x.path( "forecast" ).path( "periods" ).asInt() );
    assertTrue( x.path( "forecast" ).path( "season" ).isMissingNode() );
    assertEquals( "Target", x.path( "references" ).get( 0 ).path( "label" ).asText() );
    assertEquals( 40, x.path( "references" ).get( 0 ).path( "value" ).asDouble() );
    assertTrue( x.path( "references" ).get( 0 ).path( "color" ).isMissingNode() );
    assertEquals( 16, x.path( "references" ).get( 1 ).path( "to" ).asDouble() );
    assertEquals( "#1fa28a", x.path( "references" ).get( 1 ).path( "color" ).asText() );
    assertEquals( "M3", x.path( "events" ).get( 0 ).path( "at" ).asText() );
    assertEquals( "Price change", x.path( "events" ).get( 0 ).path( "label" ).asText() );
  }

  @Test
  void theChartShowsTheForecastReferencesAndEvents() {
    String svg = PdfCharts.svg( withExtras(), null, null, null, null, 400, 240 );
    assertNotNull( svg );
    assertTrue( svg.contains( "Target" ), "the target line's name" );
    assertTrue( svg.contains( "Normal" ), "the band's name" );
    assertTrue( svg.contains( "Price change" ), "the event" );
    assertTrue( svg.length() > PdfCharts.svg( months( "line", 10, 12, 15, 14, 18, 21 ), null, null, null, null, 400, 240 ).length(),
      "more is drawn than the data alone" );
  }

  @Test
  void aChartWithoutExtrasIsGivenNone() throws Exception {
    TableData t = months( "column", 1, 2, 3, 4 );
    assertTrue( PdfCharts.input( t, null, null, null, null, 400, 240 ).path( "extras" ).isMissingNode() );
    t.extras = new ChartExtras();
    assertFalse( PdfCharts.input( t, null, null, null, null, 400, 240 ).has( "extras" ) );
  }
}
