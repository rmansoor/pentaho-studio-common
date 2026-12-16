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

/** Draws a {@link PivotLayout} as a PDF table (CWBA-449). Its headings, and the group a page starts in, are repeated on every page. */
final class PivotPdf {
  private static final float PAD = 3.5f;
  private static final Color HEAD_BG = new Color( 0xE8, 0xEC, 0xFF );
  private static final Color SUBTOTAL_BG = new Color( 0xF2, 0xF4, 0xFA );
  private static final Color TOTAL_BG = new Color( 0xE1, 0xE4, 0xEF );

  private PivotPdf() {
  }

  static PdfPTable table( PivotLayout p, int maxRows, float size ) {
    Font head = FontFactory.getFont( FontFactory.HELVETICA_BOLD, size, Font.NORMAL, TableRenderer.INK );
    Font body = FontFactory.getFont( FontFactory.HELVETICA, size, Font.NORMAL, TableRenderer.INK );
    Font soft = FontFactory.getFont( FontFactory.HELVETICA_OBLIQUE, size, Font.NORMAL, TableRenderer.SOFT );
    int labels = Math.max( 1, p.labels.size() );
    int n = labels + p.names.size();
    PdfPTable table = new PdfPTable( widths( p, labels, size ) );
    table.setWidthPercentage( 100 );

    int lines = p.heads.size() + ( p.measures == null ? 0 : 1 );
    table.setHeaderRows( lines );
    for ( int line = 0; line < lines; line++ ) {
      boolean last = line == lines - 1;
      for ( int k = 0; k < labels; k++ ) {
        // the row levels' names stand at the bottom of the headings
        PdfPCell c = TableRenderer.cell( last && k < p.labels.size() ? p.labels.get( k ) : "", head, HEAD_BG );
        if ( !last ) {
          c.setBorder( Rectangle.NO_BORDER );
        }
        table.addCell( c );
      }
      if ( line < p.heads.size() ) {
        for ( PivotLayout.Head h : p.heads.get( line ) ) {
          PdfPCell c = TableRenderer.cell( h.caption, head, HEAD_BG );
          c.setColspan( h.span );
          c.setHorizontalAlignment( h.span == 1 ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT );
          c.setBorder( Rectangle.BOTTOM | Rectangle.LEFT );
          table.addCell( c );
        }
      } else {
        for ( String m : p.measures ) {
          PdfPCell c = TableRenderer.cell( m, head, HEAD_BG );
          c.setHorizontalAlignment( Element.ALIGN_RIGHT );
          table.addCell( c );
        }
      }
    }

    PageStart pages = new PageStart( labels );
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
        table.addCell( more( hidden, n, soft ) );
        hidden = 0;
      }
      shown += data ? 1 : 0;
      Color bg = data ? null : total ? TOTAL_BG : SUBTOTAL_BG;
      Font font = data ? body : head;
      for ( int k = 0; k < labels; k++ ) {
        String label = k < row.labels.size() ? row.labels.get( k ) : total ? "Total" : "";
        PdfPCell c = TableRenderer.cell( k < row.repeated ? "" : label, font, bg );
        PivotLayout.Row next = r + 1 < p.rows.size() ? p.rows.get( r + 1 ) : null;
        if ( next != null && k < next.repeated ) {
          c.setBorder( Rectangle.NO_BORDER );
        }
        pages.watch( c, k, k < row.repeated ? PdfText.phrase( label, font ) : null );
        table.addCell( c );
      }
      for ( PivotLayout.Cell v : row.cells ) {
        PdfPCell c = TableRenderer.cell( v.text, font, v.background == null ? bg : color( v.background ) );
        c.setHorizontalAlignment( Element.ALIGN_RIGHT );
        if ( v.bar != null ) {
          c.setCellEvent( ( cell, at, canvases ) -> bar( canvases[ PdfPTable.BACKGROUNDCANVAS ], at, color( v.bar ), v.pct == null ? 0 : v.pct.floatValue() ) );
        } else if ( v.arrow != null ) {
          float width = ColumnText.getWidth( PdfText.phrase( v.text, font ) );
          c.setPaddingLeft( size + 2 );
          c.setCellEvent( ( cell, at, canvases ) -> arrow( canvases[ PdfPTable.LINECANVAS ], at.getRight() - PAD - width - size, ( at.getTop() + at.getBottom() ) / 2, size * 0.6f, v.arrow, color( v.arrowColor ) ) );
        }
        table.addCell( c );
      }
    }
    if ( hidden > 0 ) {
      table.addCell( more( hidden, n, soft ) );
    }
    return table;
  }

  private static PdfPCell more( int hidden, int span, Font soft ) {
    PdfPCell c = TableRenderer.cell( "… " + hidden + " more row" + ( hidden == 1 ? "" : "s" ), soft, null );
    c.setColspan( span );
    return c;
  }

  /** Columns as wide as their texts need, within limits, so that numbers don't wrap while a short column has room. */
  private static float[] widths( PivotLayout p, int labels, float size ) {
    float[] w = new float[ labels + p.names.size() ];
    Arrays.fill( w, 4 );
    for ( int k = 0; k < p.labels.size(); k++ ) {
      w[ k ] = Math.max( w[ k ], Math.min( 24, length( p.labels.get( k ) ) ) );
    }
    for ( int c = 0; p.measures != null && c < p.measures.size(); c++ ) {
      // a heading may wrap between words
      for ( String word : p.measures.get( c ).split( "\\s+" ) ) {
        w[ labels + c ] = Math.max( w[ labels + c ], Math.min( 18, length( word ) ) );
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
    for ( int i = 0; i < w.length; i++ ) {
      w[ i ] = w[ i ] * size * 0.56f + 2 * PAD;
    }
    return w;
  }

  /** In letters of average width; Chinese, Japanese and Korean ones count double. */
  private static float length( String s ) {
    return s == null ? 0 : (float) s.codePoints().mapToDouble( c -> c >= 0x1100 && Character.isIdeographic( c ) || c >= 0x3040 && c < 0xD7B0 ? 2 : 1 ).sum();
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
    private final List<Float> tops = new ArrayList<>();

    PageStart( int columns ) {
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
          text.setSimpleColumn( label, at.getLeft() + PAD, at.getBottom(), at.getRight() - PAD, at.getTop() - PAD + 3, label.getLeading(), Element.ALIGN_LEFT );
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
