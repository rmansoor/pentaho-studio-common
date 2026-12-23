package org.pentaho.studio.render;

import org.jfree.chart.ChartFactory;
import org.jfree.chart.JFreeChart;
import org.jfree.chart.axis.CategoryAxis;
import org.jfree.chart.axis.CategoryLabelPositions;
import org.jfree.chart.plot.CategoryPlot;
import org.jfree.chart.plot.PiePlot;
import org.jfree.chart.plot.PlotOrientation;
import org.jfree.chart.renderer.category.BarRenderer;
import org.jfree.chart.renderer.category.StandardBarPainter;
import org.jfree.chart.title.LegendTitle;
import org.jfree.data.category.DefaultCategoryDataset;
import org.jfree.data.general.DefaultPieDataset;
import org.jfree.ui.RectangleEdge;

import javax.imageio.ImageIO;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Server-drawn charts (JFreeChart 1.0.13, shipped with Pentaho Server) for scheduled PDFs, where no
 * browser is available to render the editor's ECharts view. Covers the common category and pie
 * charts; other chart types fall back to the table.
 */
public final class ChartImages {
  private static final Color[] PALETTE = {
    new Color( 0x4F, 0x5B, 0xD5 ), new Color( 0x1F, 0xA2, 0x8A ), new Color( 0xE0, 0x8A, 0x1E ), new Color( 0xD1, 0x4B, 0x6A ),
    new Color( 0x6E, 0x8F, 0xE8 ), new Color( 0x8C, 0x5C, 0xC7 ), new Color( 0x4C, 0xA8, 0xD8 ), new Color( 0x9A, 0xA2, 0x3B ) };
  private static final Color INK = new Color( 0x1A, 0x1D, 0x3A );
  private static final Color GRID = new Color( 0xE4, 0xE7, 0xEE );
  private static final int MAX_CATEGORIES = 40;
  private static final int MAX_SERIES = 8;

  private ChartImages() {
  }

  public static boolean supports( String view ) {
    return view != null && List.of( "column", "stackedColumn", "bar", "stackedBar", "line", "area", "stackedArea", "combo", "pie",
      "donut" ).contains( view );
  }

  /** PNG bytes, or null when the view is not chartable or the table has nothing to plot. */
  public static byte[] png( TableData t, int width, int height ) throws Exception {
    JFreeChart chart = chart( t );
    if ( chart == null ) {
      return null;
    }
    int scale = 2;
    BufferedImage img = new BufferedImage( width * scale, height * scale, BufferedImage.TYPE_INT_RGB );
    Graphics2D g = img.createGraphics();
    g.setRenderingHint( RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON );
    g.setRenderingHint( RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON );
    g.scale( scale, scale );
    chart.draw( g, new Rectangle2D.Double( 0, 0, width, height ) );
    g.dispose();
    ByteArrayOutputStream buf = new ByteArrayOutputStream();
    ImageIO.write( img, "png", buf );
    return buf.toByteArray();
  }

  /** The chart a PDF draws for the table, or null; public for tests of the plugins that set its colours and extras. */
  public static JFreeChart chart( TableData t ) {
    if ( !supports( t.view ) ) {
      return null;
    }
    List<Integer> series = new ArrayList<>();
    for ( int i = t.labelColumns; i < t.headers.size() && series.size() < MAX_SERIES; i++ ) {
      if ( i < t.numeric.size() && Boolean.TRUE.equals( t.numeric.get( i ) ) ) {
        series.add( i );
      }
    }
    List<TableData.Row> rows = new ArrayList<>();
    for ( TableData.Row r : t.rows ) {
      if ( r.kind == TableData.RowKind.DATA && rows.size() < MAX_CATEGORIES ) {
        rows.add( r );
      }
    }
    if ( series.isEmpty() || rows.isEmpty() ) {
      return null;
    }
    boolean legend = series.size() > 1;
    Color[] colors = t.colors == null || t.colors.isEmpty() ? PALETTE : t.colors.toArray( new Color[ 0 ] );
    if ( "pie".equals( t.view ) || "donut".equals( t.view ) ) {
      DefaultPieDataset ds = new DefaultPieDataset();
      int c = series.get( 0 );
      for ( TableData.Row r : rows ) {
        Object v = c < r.raw.size() ? r.raw.get( c ) : null;
        if ( v instanceof Number && ( (Number) v ).doubleValue() > 0 ) {
          ds.setValue( uniqueLabel( ds.getKeys(), label( t, r ) ), (Number) v );
        }
      }
      JFreeChart chart = "donut".equals( t.view ) ? ChartFactory.createRingChart( null, ds, true, false, false )
        : ChartFactory.createPieChart( null, ds, true, false, false );
      PiePlot plot = (PiePlot) chart.getPlot();
      plot.setBackgroundPaint( Color.WHITE );
      plot.setOutlineVisible( false );
      plot.setShadowPaint( null );
      plot.setLabelGenerator( null );
      plot.setSectionOutlinesVisible( false );
      for ( int i = 0; i < ds.getItemCount(); i++ ) {
        plot.setSectionPaint( ds.getKey( i ), colors[ i % colors.length ] );
      }
      style( chart, true );
      return chart;
    }
    DefaultCategoryDataset ds = new DefaultCategoryDataset();
    for ( TableData.Row r : rows ) {
      String cat = uniqueLabel( ds.getColumnKeys(), label( t, r ) );
      for ( int c : series ) {
        Object v = c < r.raw.size() ? r.raw.get( c ) : null;
        ds.addValue( v instanceof Number ? (Number) v : null, t.headers.get( c ), cat );
      }
    }
    PlotOrientation vertical = PlotOrientation.VERTICAL;
    JFreeChart chart;
    switch ( t.view ) {
      case "stackedColumn":
        chart = ChartFactory.createStackedBarChart( null, null, null, ds, vertical, legend, false, false );
        break;
      case "bar":
        chart = ChartFactory.createBarChart( null, null, null, ds, PlotOrientation.HORIZONTAL, legend, false, false );
        break;
      case "stackedBar":
        chart = ChartFactory.createStackedBarChart( null, null, null, ds, PlotOrientation.HORIZONTAL, legend, false, false );
        break;
      case "line":
        chart = ChartFactory.createLineChart( null, null, null, ds, vertical, legend, false, false );
        break;
      case "area":
        chart = ChartFactory.createAreaChart( null, null, null, ds, vertical, legend, false, false );
        break;
      case "stackedArea":
        chart = ChartFactory.createStackedAreaChart( null, null, null, ds, vertical, legend, false, false );
        break;
      default: // column, combo
        chart = ChartFactory.createBarChart( null, null, null, ds, vertical, legend, false, false );
    }
    CategoryPlot plot = chart.getCategoryPlot();
    plot.setBackgroundPaint( Color.WHITE );
    plot.setOutlineVisible( false );
    plot.setRangeGridlinePaint( GRID );
    plot.setDomainGridlinesVisible( false );
    CategoryAxis x = plot.getDomainAxis();
    x.setTickLabelFont( new Font( "SansSerif", Font.PLAIN, 9 ) );
    x.setTickLabelPaint( INK );
    x.setMaximumCategoryLabelLines( 2 );
    if ( rows.size() > 8 && plot.getOrientation() == PlotOrientation.VERTICAL ) {
      x.setCategoryLabelPositions( CategoryLabelPositions.UP_45 );
    }
    plot.getRangeAxis().setTickLabelFont( new Font( "SansSerif", Font.PLAIN, 9 ) );
    plot.getRangeAxis().setTickLabelPaint( INK );
    for ( int i = 0; i < series.size(); i++ ) {
      plot.getRenderer().setSeriesPaint( i, colors[ i % colors.length ] );
      plot.getRenderer().setSeriesStroke( i, new BasicStroke( 2f ) );
    }
    if ( plot.getRenderer() instanceof BarRenderer ) {
      BarRenderer br = (BarRenderer) plot.getRenderer();
      br.setBarPainter( new StandardBarPainter() );
      br.setShadowVisible( false );
      br.setMaximumBarWidth( 0.08 );
    }
    style( chart, legend );
    return chart;
  }

  private static void style( JFreeChart chart, boolean legend ) {
    chart.setBackgroundPaint( Color.WHITE );
    chart.setAntiAlias( true );
    LegendTitle l = chart.getLegend();
    if ( l != null ) {
      l.setVisible( legend );
      l.setPosition( RectangleEdge.BOTTOM );
      l.setItemFont( new Font( "SansSerif", Font.PLAIN, 9 ) );
      l.setFrame( org.jfree.chart.block.BlockBorder.NONE );
    }
  }

  private static String label( TableData t, TableData.Row r ) {
    List<String> parts = new ArrayList<>();
    for ( int i = 0; i < t.labelColumns && i < r.cells.size(); i++ ) {
      String s = r.cells.get( i );
      if ( s != null && !s.isEmpty() ) {
        parts.add( s );
      }
    }
    return parts.isEmpty() ? "Total" : String.join( " / ", parts );
  }

  /** JFreeChart datasets need unique keys; repeated captions (e.g. "Jan" under two years) get a suffix. */
  @SuppressWarnings( "rawtypes" )
  private static String uniqueLabel( List keys, String label ) {
    String s = label;
    int n = 2;
    while ( keys.contains( s ) ) {
      s = label + " (" + n++ + ")";
    }
    return s;
  }
}
