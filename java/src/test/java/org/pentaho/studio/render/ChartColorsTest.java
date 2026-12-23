package org.pentaho.studio.render;

import org.jfree.chart.plot.PiePlot;
import org.junit.jupiter.api.Test;

import java.awt.Color;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** CWBA-796: a chart drawn for a PDF uses the series colours it is given, else the usual ones. */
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
  void seriesTakeTheGivenColoursInTurn() {
    TableData t = table( "column" );
    t.colors = List.of( BRAND_1, BRAND_2 );
    var r = ChartImages.chart( t ).getCategoryPlot().getRenderer();
    assertEquals( BRAND_1, r.getSeriesPaint( 0 ) );
    assertEquals( BRAND_2, r.getSeriesPaint( 1 ) );
    assertEquals( BRAND_1, r.getSeriesPaint( 2 ) );
  }

  @Test
  void slicesTooAndTheUsualColoursWithoutAny() {
    TableData t = table( "pie" );
    t.colors = List.of( BRAND_2 );
    PiePlot plot = (PiePlot) ChartImages.chart( t ).getPlot();
    assertEquals( BRAND_2, plot.getSectionPaint( "East" ) );
    var usual = ChartImages.chart( table( "column" ) ).getCategoryPlot().getRenderer();
    assertEquals( new Color( 0x4F, 0x5B, 0xD5 ), usual.getSeriesPaint( 0 ) );
  }
}
