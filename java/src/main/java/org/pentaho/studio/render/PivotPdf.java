package org.pentaho.studio.render;

import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.ColumnText;
import com.lowagie.text.pdf.PdfContentByte;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;

import java.awt.Color;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** Draws a {@link PivotLayout} as a PDF table (CWBA-449). Its headings, and the group a page starts in, are repeated on every page. */
final class PivotPdf {
  /** A cell's padding and an average letter's width, for a font of size 1. */
  private static final float PAD = 0.44f;
  private static final float LETTER = 0.58f;
  private static final float SMALLEST = 4.5f;
  private static final Color HEAD_BG = new Color( 0xE8, 0xEC, 0xFF );
  private static final Map<String, Color> INK = Map.ofEntries(
    Map.entry( "red", new Color( 0xA63A1B ) ), Map.entry( "green", new Color( 0x23704A ) ), Map.entry( "yellow", new Color( 0x7A5300 ) ), Map.entry( "orange", new Color( 0x7A5300 ) ),
    Map.entry( "black", Color.BLACK ), Map.entry( "white", Color.WHITE ), Map.entry( "gray", new Color( 0x808080 ) ), Map.entry( "grey", new Color( 0x808080 ) ), Map.entry( "silver", new Color( 0xC0C0C0 ) ),
    Map.entry( "blue", new Color( 0x0000FF ) ), Map.entry( "navy", new Color( 0x000080 ) ), Map.entry( "teal", new Color( 0x008080 ) ), Map.entry( "aqua", new Color( 0x00FFFF ) ), Map.entry( "cyan", new Color( 0x00FFFF ) ),
    Map.entry( "lime", new Color( 0x00FF00 ) ), Map.entry( "olive", new Color( 0x808000 ) ), Map.entry( "maroon", new Color( 0x800000 ) ), Map.entry( "purple", new Color( 0x800080 ) ),
    Map.entry( "fuchsia", new Color( 0xFF00FF ) ), Map.entry( "magenta", new Color( 0xFF00FF ) ), Map.entry( "brown", new Color( 0xA52A2A ) ), Map.entry( "pink", new Color( 0xFFC0CB ) ) );
  private static final Color SUBTOTAL_BG = new Color( 0xF2, 0xF4, 0xFA );
  private static final Color TOTAL_BG = new Color( 0xE1, 0xE4, 0xEF );
  /** The trend's colour: the first of the studio palette, as on screen. */
  private static final Color TREND = new Color( 0x4F, 0x5B, 0xD5 );
  private static final float TREND_LETTERS = 12;

  private PivotPdf() {
  }

  /** @param width the room there is, or 0: a table that needs more gets smaller letters, so that its numbers stay whole */
  static PdfPTable table( PivotLayout p, int maxRows, float most, float width ) {
    int labels = Math.max( 1, p.labels.size() );
    List<Integer> trendColumns = p.trend == null ? List.of() : p.trendColumns();
    boolean trend = !trendColumns.isEmpty();
    int n = labels + p.names.size() + ( trend ? 1 : 0 );
    float[] letters = letters( p, labels );
    float[] widths = new float[ n ];
    float all = 0;
    for ( int i = 0; i < n; i++ ) {
      // a trend's small chart takes about as much room as twelve letters
      widths[ i ] = ( i < letters.length ? letters[ i ] : TREND_LETTERS ) * LETTER + 2 * PAD;
      all += widths[ i ];
    }
    float size = width <= 0 ? most : Math.min( most, Math.max( SMALLEST, width / all ) );
    float pad = size * PAD;
    Font head = FontFactory.getFont( FontFactory.HELVETICA_BOLD, size, Font.NORMAL, TableRenderer.INK );
    Font body = FontFactory.getFont( FontFactory.HELVETICA, size, Font.NORMAL, TableRenderer.INK );
    Font soft = FontFactory.getFont( FontFactory.HELVETICA_OBLIQUE, size, Font.NORMAL, TableRenderer.SOFT );
    PdfPTable table = new PdfPTable( widths );
    table.setWidthPercentage( 100 );

    int lines = p.heads.size() + ( p.measures == null ? 0 : 1 );
    table.setHeaderRows( lines );
    for ( int line = 0; line < lines; line++ ) {
      boolean last = line == lines - 1;
      for ( int k = 0; k < labels; k++ ) {
        // the row levels' names stand at the bottom of the headings
        PdfPCell c = cell( pad, last && k < p.labels.size() ? p.labels.get( k ) : "", head, HEAD_BG );
        if ( !last ) {
          c.setBorder( Rectangle.NO_BORDER );
        }
        table.addCell( c );
      }
      if ( line < p.heads.size() ) {
        for ( PivotLayout.Head h : p.heads.get( line ) ) {
          PdfPCell c = cell( pad, h.caption, head, HEAD_BG );
          c.setColspan( h.span );
          c.setHorizontalAlignment( h.span == 1 ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT );
          c.setBorder( Rectangle.BOTTOM | Rectangle.LEFT );
          table.addCell( c );
        }
      } else {
        for ( String m : p.measures ) {
          PdfPCell c = cell( pad, m, head, HEAD_BG );
          c.setHorizontalAlignment( Element.ALIGN_RIGHT );
          table.addCell( c );
        }
      }
      if ( trend ) {
        PdfPCell c = cell( pad, last ? "Trend" : "", head, HEAD_BG );
        if ( !last ) {
          c.setBorder( Rectangle.NO_BORDER );
        }
        table.addCell( c );
      }
    }

    PageStart pages = new PageStart( labels, pad );
    int shown = 0;
    int hidden = 0;
    for ( int r = 0; r < p.rows.size(); r++ ) {
      PivotLayout.Row row = p.rows.get( r );
      boolean data = "data".equals( row.kind );
      boolean total = "total".equals( row.kind );
      if ( !total && shown >= maxRows ) {
        hidden += data ? 1 : 0;
        continue;
      }
      if ( total && hidden > 0 ) {
        table.addCell( more( hidden, n, soft, pad ) );
        hidden = 0;
      }
      shown += data ? 1 : 0;
      Color bg = data ? null : total ? TOTAL_BG : SUBTOTAL_BG;
      Font font = data ? body : head;
      for ( int k = 0; k < labels; k++ ) {
        String label = k < row.labels.size() ? row.labels.get( k ) : total ? "Total" : "";
        PdfPCell c = cell( pad, k < row.repeated ? "" : label, font, bg );
        PivotLayout.Row next = r + 1 < p.rows.size() ? p.rows.get( r + 1 ) : null;
        if ( next != null && k < next.repeated ) {
          c.setBorder( Rectangle.NO_BORDER );
        }
        pages.watch( c, k, k < row.repeated ? PdfText.phrase( label, font ) : null );
        table.addCell( c );
      }
      for ( PivotLayout.Cell v : row.cells ) {
        Font own = font;
        Color ink = v.color == null ? null : ink( v.color );
        if ( ink != null ) {
          own = new Font( font );
          own.setColor( ink );
        }
        PdfPCell c = cell( pad, v.text, own, v.background == null ? bg : color( v.background ) );
        c.setHorizontalAlignment( Element.ALIGN_RIGHT );
        if ( v.bar != null ) {
          c.setCellEvent( ( cell, at, canvases ) -> bar( canvases[ PdfPTable.BACKGROUNDCANVAS ], at, color( v.bar ), v.pct == null ? 0 : v.pct.floatValue() ) );
        } else if ( v.arrow != null ) {
          float textWidth = ColumnText.getWidth( PdfText.phrase( v.text, font ) );
          c.setPaddingLeft( size + 2 );
          c.setCellEvent( ( cell, at, canvases ) -> arrow( canvases[ PdfPTable.LINECANVAS ], at.getRight() - pad - textWidth - size, ( at.getTop() + at.getBottom() ) / 2, size * 0.6f, v.arrow, color( v.arrowColor ) ) );
        }
        table.addCell( c );
      }
      if ( trend ) {
        List<Double> values = new ArrayList<>();
        for ( int i : trendColumns ) {
          Double v = i < row.cells.size() ? row.cells.get( i ).value : null;
          if ( v != null && Double.isFinite( v ) ) {
            values.add( v );
          }
        }
        PdfPCell c = cell( pad, "", font, bg );
        boolean bars = "bar".equals( p.trend );
        c.setCellEvent( ( cell, at, canvases ) -> spark( canvases[ PdfPTable.LINECANVAS ], at, pad, values, bars ) );
        table.addCell( c );
      }
    }
    if ( hidden > 0 ) {
      table.addCell( more( hidden, n, soft, pad ) );
    }
    return table;
  }

  private static PdfPCell cell( float pad, String text, Font font, Color bg ) {
    PdfPCell c = TableRenderer.cell( text, font, bg );
    c.setPadding( pad );
    return c;
  }

  private static PdfPCell more( int hidden, int span, Font soft, float pad ) {
    PdfPCell c = cell( pad, "… " + hidden + " more row" + ( hidden == 1 ? "" : "s" ), soft, null );
    c.setColspan( span );
    return c;
  }

  /** How many letters each column needs side by side, within limits. */
  private static float[] letters( PivotLayout p, int labels ) {
    float[] w = new float[ labels + p.names.size() ];
    Arrays.fill( w, 4 );
    for ( int k = 0; k < p.labels.size(); k++ ) {
      w[ k ] = Math.max( w[ k ], Math.min( 24, length( p.labels.get( k ) ) ) );
    }
    for ( int c = 0; p.measures != null && c < p.measures.size(); c++ ) {
      // a heading may wrap between words
      for ( String word : p.measures.get( c ).split( "\\s+" ) ) {
        w[ labels + c ] = Math.max( w[ labels + c ], Math.min( 18, length( word ) + 0.6f ) );
      }
    }
    for ( PivotLayout.Row row : p.rows ) {
      for ( int k = 0; k < row.labels.size() && k < labels; k++ ) {
        w[ k ] = Math.max( w[ k ], Math.min( 30, length( row.labels.get( k ) ) ) );
      }
      for ( int c = 0; c < row.cells.size(); c++ ) {
        PivotLayout.Cell v = row.cells.get( c );
        w[ labels + c ] = Math.max( w[ labels + c ], Math.min( 30, length( v.text ) + ( v.arrow == null ? 0 : 2 ) ) );
      }
    }
    return w;
  }

  /** In letters of average width; Chinese, Japanese and Korean ones count double. */
  private static float length( String s ) {
    return s == null ? 0 : (float) s.codePoints().mapToDouble( c -> c >= 0x1100 && Character.isIdeographic( c ) || c >= 0x3040 && c < 0xD7B0 ? 2 : 1 ).sum();
  }

  /** A row's trend, as the Sparkline component draws it: a line through the values, or a bar for each. */
  static void spark( PdfContentByte g, Rectangle at, float pad, List<Double> values, boolean bars ) {
    if ( values.size() < ( bars ? 1 : 2 ) ) {
      return;
    }
    double lo = values.stream().mapToDouble( Double::doubleValue ).min().orElse( 0 );
    double hi = values.stream().mapToDouble( Double::doubleValue ).max().orElse( 0 );
    if ( bars ) {
      lo = Math.min( 0, lo );
      hi = Math.max( 0, hi );
    }
    double span = hi == lo ? 1 : hi - lo;
    float left = at.getLeft() + pad;
    float bottom = at.getBottom() + pad;
    float w = Math.max( 1, at.getWidth() - 2 * pad );
    float h = Math.max( 1, at.getHeight() - 2 * pad );
    g.saveState();
    if ( bars ) {
      g.setColorFill( TREND );
      float step = w / values.size();
      float zero = (float) ( bottom + ( 0 - lo ) / span * h );
      for ( int i = 0; i < values.size(); i++ ) {
        float y = (float) ( bottom + ( values.get( i ) - lo ) / span * h );
        g.rectangle( left + i * step + step * 0.15f, Math.min( zero, y ), step * 0.7f, Math.max( 0.3f, Math.abs( y - zero ) ) );
      }
      g.fill();
    } else {
      g.setColorStroke( TREND );
      g.setLineWidth( 0.8f );
      for ( int i = 0; i < values.size(); i++ ) {
        float x = left + w * i / ( values.size() - 1 );
        float y = (float) ( bottom + ( values.get( i ) - lo ) / span * h );
        if ( i == 0 ) {
          g.moveTo( x, y );
        } else {
          g.lineTo( x, y );
        }
      }
      g.stroke();
    }
    g.restoreState();
  }

  private static void bar( PdfContentByte g, Rectangle at, Color color, float pct ) {
    g.saveState();
    g.setColorFill( color );
    g.rectangle( at.getLeft() + 1, at.getBottom() + 2, Math.max( 0, ( at.getWidth() - 2 ) * pct / 100 ), at.getHeight() - 4 );
    g.fill();
    g.restoreState();
  }

  private static void arrow( PdfContentByte g, float x, float y, float d, String kind, Color color ) {
    g.saveState();
    g.setColorFill( color );
    float h = d / 2;
    if ( "flat".equals( kind ) ) {
      triangle( g, x, y + h, x, y - h, x + d, y );
    } else {
      float tip = "up".equals( kind ) ? h : -h;
      triangle( g, x, y - tip, x + d, y - tip, x + h, y + tip );
    }
    g.restoreState();
  }

  private static void triangle( PdfContentByte g, float ax, float ay, float bx, float by, float cx, float cy ) {
    g.moveTo( ax, ay );
    g.lineTo( bx, by );
    g.lineTo( cx, cy );
    g.closePathFillStroke();
  }

  /** The color of a text on white paper: the theme's for red, green and yellow, as on screen; null for a name not known here. */
  static Color ink( String name ) {
    if ( name.startsWith( "#" ) ) {
      int digits = name.length() - 1; // the fourth or eighth digits are the opacity
      return digits == 5 || digits == 7 ? null : color( name.substring( 0, digits < 5 ? 4 : 7 ) );
    }
    return INK.get( name );
  }

  /** {@code #a9c4ea}, {@code #888} or {@code rgb(1, 2, 3)} */
  static Color color( String css ) {
    if ( css.startsWith( "rgb" ) ) {
      String[] v = css.substring( css.indexOf( '(' ) + 1, css.indexOf( ')' ) ).split( "," );
      return new Color( Integer.parseInt( v[ 0 ].trim() ), Integer.parseInt( v[ 1 ].trim() ), Integer.parseInt( v[ 2 ].trim() ) );
    }
    return Color.decode( css.length() == 4 ? "#" + css.charAt( 1 ) + css.charAt( 1 ) + css.charAt( 2 ) + css.charAt( 2 ) + css.charAt( 3 ) + css.charAt( 3 ) : css );
  }

  /**
   * Writes a group's name again where a page starts in the middle of it. Cells are drawn from top to bottom, so a cell
   * that is higher than the one before it is the first on its page.
   */
  private static final class PageStart {
    private final float pad;
    private final List<Float> tops = new ArrayList<>();

    PageStart( int columns, float pad ) {
      this.pad = pad;
      for ( int i = 0; i < columns; i++ ) {
        tops.add( -1f );
      }
    }

    void watch( PdfPCell cell, int column, Phrase label ) {
      cell.setCellEvent( ( c, at, canvases ) -> {
        boolean first = at.getTop() > tops.get( column );
        tops.set( column, at.getTop() );
        if ( first && label != null ) {
          ColumnText text = new ColumnText( canvases[ PdfPTable.TEXTCANVAS ] );
          text.setSimpleColumn( label, at.getLeft() + pad, at.getBottom(), at.getRight() - pad, at.getTop() - pad + 3, label.getLeading(), Element.ALIGN_LEFT );
          try {
            text.go();
          } catch ( com.lowagie.text.DocumentException e ) {
            throw new com.lowagie.text.ExceptionConverter( e );
          }
        }
      } );
    }
  }
}
