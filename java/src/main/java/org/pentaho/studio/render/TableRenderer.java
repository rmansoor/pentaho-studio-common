/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;

import java.awt.Color;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

/** Writes a TableData as PDF (OpenPDF, shipped with Pentaho Server) or CSV. */
public final class TableRenderer {
  private static final Color HEAD_BG = new Color( 0xE8, 0xEC, 0xFF );
  private static final Color GROUP_BG = new Color( 0xF2, 0xF4, 0xFA );
  private static final Color TOTAL_BG = new Color( 0xE1, 0xE4, 0xEF );
  public static final Color LINE = new Color( 0xDD, 0xE2, 0xEA );
  public static final Color INK = new Color( 0x1A, 0x1D, 0x3A );
  public static final Color SOFT = new Color( 0x5B, 0x60, 0x79 );

  private TableRenderer() {
  }

  public static void pdf( TableData t, OutputStream out ) throws Exception {
    Document doc = new Document( page( t ), 32, 32, 32, 32 );
    PdfWriter writer = PdfWriter.getInstance( doc, out );
    doc.addTitle( t.title );
    doc.addCreator( "Pentaho Analytics Studio" );
    doc.open();

    Font title = FontFactory.getFont( FontFactory.HELVETICA_BOLD, 16, Font.NORMAL, INK );
    Font sub = FontFactory.getFont( FontFactory.HELVETICA, 9, Font.NORMAL, SOFT );
    doc.add( PdfText.paragraph( t.title, title ) );
    String stamp = new SimpleDateFormat( "yyyy-MM-dd HH:mm" ).format( new Date() );
    doc.add( PdfText.paragraph( ( t.subtitle == null || t.subtitle.isBlank() ? "" : t.subtitle + "  ·  " ) + "Generated " + stamp
      + ( t.truncated ? "  ·  row limit reached" : "" ), sub ) );
    if ( t.notice != null ) {
      doc.add( PdfText.paragraph( t.notice, FontFactory.getFont( FontFactory.HELVETICA_BOLD, 9, Font.NORMAL, INK ) ) );
    }
    doc.add( new Paragraph( " ", sub ) );

    float chartWidth = doc.getPageSize().getWidth() - 64;
    float chartHeight = ( doc.getPageSize().getHeight() - 64 ) * 0.55f;
    Image chart = t.chartSvg == null ? null : PdfCharts.image( writer.getDirectContent(), t.chartSvg, chartWidth, chartHeight );
    if ( chart != null ) {
      // the chart as the browser draws it, in vectors (CWBA-805)
      chart.setAlignment( Element.ALIGN_CENTER );
      doc.add( chart );
      doc.add( new Paragraph( " ", sub ) );
    } else if ( t.chartPng != null && t.chartPng.length > 0 ) {
      Image img = Image.getInstance( t.chartPng );
      img.scaleToFit( doc.getPageSize().getWidth() - 64, ( doc.getPageSize().getHeight() - 64 ) * 0.55f );
      img.setAlignment( Element.ALIGN_CENTER );
      doc.add( img );
      doc.add( new Paragraph( " ", sub ) );
    }

    PdfPTable table = table( t, Integer.MAX_VALUE, 8, doc.right() - doc.left() );
    doc.add( table );
    doc.close();
  }

  private static Rectangle page( TableData t ) {
    Rectangle paper = "letter".equals( t.paper ) ? PageSize.LETTER : "a3".equals( t.paper ) ? PageSize.A3 : PageSize.A4;
    int columns = t.pivot == null ? t.headers.size() : t.pivot.labels.size() + t.pivot.names.size();
    boolean wide = "landscape".equals( t.orientation ) || !"portrait".equals( t.orientation ) && columns > 5;
    return wide ? paper.rotate() : paper;
  }

  /** The data table as a PDF element; rows past {@code maxRows} are summarized in a final line. */
  public static PdfPTable table( TableData t, int maxRows, float size ) {
    return table( t, maxRows, size, 0 );
  }

  /** The same for a place {@code width} points wide: a wide analysis gets smaller letters there. */
  public static PdfPTable table( TableData t, int maxRows, float size, float width ) {
    if ( t.pivot != null ) {
      return PivotPdf.table( t.pivot, maxRows, size, width );
    }
    int n = Math.max( 1, t.headers.size() );
    Font head = FontFactory.getFont( FontFactory.HELVETICA_BOLD, size, Font.NORMAL, INK );
    Font body = FontFactory.getFont( FontFactory.HELVETICA, size, Font.NORMAL, INK );
    Font bold = FontFactory.getFont( FontFactory.HELVETICA_BOLD, size, Font.NORMAL, INK );
    Font soft = FontFactory.getFont( FontFactory.HELVETICA_OBLIQUE, size, Font.NORMAL, SOFT );
    PdfPTable table = new PdfPTable( n );
    table.setWidthPercentage( 100 );
    table.setHeaderRows( 1 );
    for ( int i = 0; i < n; i++ ) {
      PdfPCell c = cell( i < t.headers.size() ? t.headers.get( i ) : "", head, HEAD_BG );
      c.setHorizontalAlignment( isNum( t, i ) ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT );
      table.addCell( c );
    }
    int shown = 0;
    int hidden = 0;
    for ( TableData.Row r : t.rows ) {
      boolean total = r.kind == TableData.RowKind.TOTAL;
      if ( !total && shown >= maxRows ) {
        hidden += r.kind == TableData.RowKind.DATA ? 1 : 0;
        continue;
      }
      if ( r.kind == TableData.RowKind.GROUP ) {
        PdfPCell c = cell( r.cells.isEmpty() ? "" : r.cells.get( 0 ), bold, GROUP_BG );
        c.setColspan( n );
        table.addCell( c );
        continue;
      }
      if ( total && hidden > 0 ) {
        PdfPCell more = cell( "… " + hidden + " more row" + ( hidden == 1 ? "" : "s" ), soft, null );
        more.setColspan( n );
        table.addCell( more );
        hidden = 0;
      }
      shown += total ? 0 : 1;
      for ( int i = 0; i < n; i++ ) {
        String v = i < r.cells.size() && r.cells.get( i ) != null ? r.cells.get( i ) : "";
        PdfPCell c = cell( v, total ? bold : body, total ? TOTAL_BG : null );
        c.setHorizontalAlignment( isNum( t, i ) ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT );
        table.addCell( c );
      }
    }
    if ( hidden > 0 ) {
      PdfPCell more = cell( "… " + hidden + " more row" + ( hidden == 1 ? "" : "s" ), soft, null );
      more.setColspan( n );
      table.addCell( more );
    }
    return table;
  }

  private static boolean isNum( TableData t, int i ) {
    return i < t.numeric.size() && Boolean.TRUE.equals( t.numeric.get( i ) );
  }

  public static PdfPCell cell( String text, Font f, Color bg ) {
    PdfPCell c = new PdfPCell( PdfText.phrase( text, f ) );
    c.setPadding( 3.5f );
    c.setBorder( Rectangle.BOTTOM );
    c.setBorderColor( LINE );
    if ( bg != null ) {
      c.setBackgroundColor( bg );
    }
    return c;
  }

  public static void csv( TableData t, OutputStream out ) throws Exception {
    Writer w = new OutputStreamWriter( out, StandardCharsets.UTF_8 );
    w.write( '﻿' ); // BOM so Excel detects UTF-8
    if ( t.pivot != null ) {
      pivot( t.pivot, w );
      w.flush();
      return;
    }
    w.write( line( t.headers.toArray() ) );
    for ( TableData.Row r : t.rows ) {
      if ( r.kind == TableData.RowKind.GROUP ) {
        continue;
      }
      Object[] vals = new Object[ r.cells.size() ];
      for ( int i = 0; i < vals.length; i++ ) {
        Object raw = i < r.raw.size() ? r.raw.get( i ) : null;
        vals[ i ] = raw instanceof Number ? raw : r.cells.get( i );
      }
      w.write( line( vals ) );
    }
    w.flush();
  }

  /**
   * The headings and the data rows only, without subtotals, grand totals or total columns (CWBA-500): for loading
   * into another program. The same lines as the screen's "CSV (plain rows)" (pivotToPlainCsv in export.ts).
   */
  public static void plainCsv( TableData t, OutputStream out ) throws Exception {
    Writer w = new OutputStreamWriter( out, StandardCharsets.UTF_8 );
    w.write( '\uFEFF' ); // BOM so Excel detects UTF-8
    PivotLayout p = t.pivot;
    if ( p != null ) {
      java.util.Set<Integer> totals = new java.util.HashSet<>( p.totalColumns == null ? List.of() : p.totalColumns );
      List<Object> vals = new ArrayList<>( p.labels );
      for ( int c = 0; c < p.names.size(); c++ ) {
        if ( !totals.contains( c ) ) {
          vals.add( p.names.get( c ) );
        }
      }
      w.write( line( vals.toArray() ) );
      for ( PivotLayout.Row r : p.rows ) {
        if ( r.kind != null && !"data".equals( r.kind ) ) {
          continue;
        }
        vals = new ArrayList<>( r.labels );
        for ( int c = 0; c < r.cells.size(); c++ ) {
          if ( !totals.contains( c ) ) {
            PivotLayout.Cell cell = r.cells.get( c );
            vals.add( cell.value == null ? null : CellFormats.plain( cell.value ) );
          }
        }
        w.write( line( vals.toArray() ) );
      }
    } else {
      w.write( line( t.headers.toArray() ) );
      for ( TableData.Row r : t.rows ) {
        if ( r.kind != TableData.RowKind.DATA ) {
          continue;
        }
        Object[] vals = new Object[ r.cells.size() ];
        for ( int i = 0; i < vals.length; i++ ) {
          Object raw = i < r.raw.size() ? r.raw.get( i ) : null;
          vals[ i ] = raw instanceof Number ? CellFormats.plain( ( (Number) raw ).doubleValue() ) : r.cells.get( i );
        }
        w.write( line( vals ) );
      }
    }
    w.flush();
  }

  /** The same lines as a CSV downloaded from the screen (pivotToCsv in export.ts). */
  private static void pivot( PivotLayout p, Writer w ) throws java.io.IOException {
    List<Object> vals = new ArrayList<>( p.labels );
    vals.addAll( p.names );
    w.write( line( vals.toArray() ) );
    for ( PivotLayout.Row r : p.rows ) {
      vals = new ArrayList<>( r.labels );
      for ( PivotLayout.Cell c : r.cells ) {
        vals.add( c.value == null ? null : CellFormats.plain( c.value ) );
      }
      w.write( line( vals.toArray() ) );
    }
  }

  private static String line( Object[] vals ) {
    StringBuilder sb = new StringBuilder();
    for ( int i = 0; i < vals.length; i++ ) {
      if ( i > 0 ) {
        sb.append( ',' );
      }
      String s = vals[ i ] == null ? "" : String.valueOf( vals[ i ] );
      if ( s.indexOf( ',' ) >= 0 || s.indexOf( '"' ) >= 0 || s.indexOf( '\n' ) >= 0 ) {
        s = '"' + s.replace( "\"", "\"\"" ) + '"';
      }
      sb.append( s );
    }
    return sb.append( "\r\n" ).toString();
  }
}
