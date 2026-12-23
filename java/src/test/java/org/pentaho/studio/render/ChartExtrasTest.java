package org.pentaho.studio.render;

import org.jfree.chart.JFreeChart;
import org.jfree.chart.plot.CategoryPlot;
import org.jfree.ui.Layer;
import org.junit.jupiter.api.Test;

import java.awt.Color;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** CWBA-795: a chart's forecast, references and events in the PDF, as the dashboard draws them on screen. */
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

  @Test
  void forecastContinuesATrendLikeTheBrowser() {
    ChartExtras.Forecast f = ChartExtras.forecast( new Double[] { 10d, 20d, 30d, 40d, 50d, 60d }, 3, 0 );
    assertNotNull( f );
    // a straight line is continued exactly, and its band is narrow
    assertEquals( 70, f.mean()[ 0 ], 1e-6 );
    assertEquals( 90, f.mean()[ 2 ], 1e-6 );
    assertTrue( f.upper()[ 2 ] - f.lower()[ 2 ] < 1e-6 );
    assertTrue( !f.seasonal() );
  }

  @Test
  void forecastUsesSeasonsWithTwoFullCycles() {
    Double[] y = new Double[ 12 ];
    for ( int i = 0; i < 12; i++ ) {
      y[ i ] = 100d + ( i % 4 == 0 ? 40 : 0 ) + i;
    }
    ChartExtras.Forecast f = ChartExtras.forecast( y, 4, 4 );
    assertTrue( f.seasonal() );
    // the peak comes back at the start of the next cycle
    assertTrue( f.mean()[ 0 ] > f.mean()[ 1 ] + 20 );
    assertTrue( f.upper()[ 3 ] - f.lower()[ 3 ] > f.upper()[ 0 ] - f.lower()[ 0 ] );
  }

  @Test
  void noForecastFromTooLittleOrGaps() {
    assertNull( ChartExtras.forecast( new Double[] { 1d, 2d, 3d }, 2, 0 ) );
    assertNull( ChartExtras.forecast( new Double[] { 1d, null, 3d, 4d }, 2, 0 ) );
    assertNull( ChartExtras.forecast( new Double[] { 1d, 2d, 3d, 4d }, 0, 0 ) );
  }

  @Test
  void theChartImageDrawsForecastReferencesAndEvents() throws Exception {
    TableData t = months( "line", 10, 12, 15, 14, 18, 21 );
    t.extras = new ChartExtras();
    t.extras.forecastPeriods = 3;
    t.extras.references.add( new ChartExtras.Reference( "Target", 40, null, null ) );
    t.extras.references.add( new ChartExtras.Reference( "Normal", 12, 16d, new Color( 0x1F, 0xA2, 0x8A ) ) );
    t.extras.events.add( new ChartExtras.Event( "M3", "Price change" ) );
    t.extras.events.add( new ChartExtras.Event( "M99", "Not on the chart" ) );
    JFreeChart chart = ChartImages.chart( t );
    CategoryPlot plot = chart.getCategoryPlot();
    // three future periods on the axis, a second dataset for the forecast line
    assertEquals( 9, plot.getDataset( 0 ).getColumnCount() );
    assertEquals( "+3", plot.getDataset( 0 ).getColumnKey( 8 ) );
    assertNotNull( plot.getDataset( 1 ) );
    assertEquals( 1, plot.getAnnotations().size() );
    // the target line, the normal band, and only the event whose period is on the chart
    Collection<?> front = plot.getRangeMarkers( Layer.FOREGROUND );
    Collection<?> back = plot.getRangeMarkers( Layer.BACKGROUND );
    assertEquals( 2, front.size() ); // the target line, and the band's name
    assertEquals( 1, back.size() );
    assertEquals( 1, plot.getDomainMarkers( Layer.FOREGROUND ).size() );
    // the value axis reaches the target above the data
    assertTrue( plot.getRangeAxis().getUpperBound() >= 40 );
    assertNotNull( ChartImages.png( t, 400, 240 ) );
  }

  @Test
  void barsAndHorizontalChartsGetReferencesButNoForecast() {
    TableData t = months( "bar", 5, 6, 7, 8 );
    t.extras = new ChartExtras();
    t.extras.forecastPeriods = 2;
    t.extras.references.add( new ChartExtras.Reference( "Target", 9, null, null ) );
    CategoryPlot plot = ChartImages.chart( t ).getCategoryPlot();
    assertEquals( 4, plot.getDataset( 0 ).getColumnCount() );
    assertNull( plot.getDataset( 1 ) );
    assertEquals( 1, plot.getRangeMarkers( Layer.FOREGROUND ).size() );
  }

  @Test
  void aChartWithoutExtrasIsUnchanged() {
    CategoryPlot plot = ChartImages.chart( months( "column", 1, 2, 3, 4 ) ).getCategoryPlot();
    assertNull( plot.getDataset( 1 ) );
    assertNull( plot.getRangeMarkers( Layer.FOREGROUND ) );
  }
}
