/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import com.lowagie.text.Chunk;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.pdf.PdfReader;
import com.lowagie.text.pdf.parser.PdfTextExtractor;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.pentaho.studio.common.TableDataJson;
import org.pentaho.studio.mdx.PivotGoldenTest;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** CWBA-449: PDF and CSV show the table on screen, cell by cell, in any language. */
class PivotPdfTest {
  private static TableData table( PivotLayout p ) {
    TableData t = new TableData();
    t.title = "Sales";
    t.headers.addAll( List.of( "Plain" ) );
    t.numeric.add( false );
    t.pivot = p;
    // as a dashboard gets it from the plugin
    return TableDataJson.read( TableDataJson.write( t ) );
  }

  private static PdfReader pdf( TableData t ) throws Exception {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    TableRenderer.pdf( t, out );
    String keep = System.getProperty( "pdf.dir" );
    if ( keep != null ) {
      java.nio.file.Files.write( java.nio.file.Path.of( keep, t.title.replaceAll( "\\W+", "-" ) + ".pdf" ), out.toByteArray() );
    }
    return new PdfReader( out.toByteArray() );
  }

  private static List<String> pages( PdfReader pdf ) throws Exception {
    List<String> out = new ArrayList<>();
    for ( int i = 1; i <= pdf.getNumberOfPages(); i++ ) {
      out.add( new PdfTextExtractor( pdf ).getTextFromPage( i ) );
    }
    return out;
  }

  private static String solid( String s ) {
    return s.replaceAll( "\\s+", "" );
  }

  @TestFactory
  List<DynamicTest> everyCellOnScreenIsInThePdfAndTheCsv() throws Exception {
    JsonNode golden = PivotGoldenTest.golden();
    List<DynamicTest> tests = new ArrayList<>();
    for ( JsonNode c : golden.path( "cases" ) ) {
      tests.add( DynamicTest.dynamicTest( c.path( "name" ).asText(), () -> {
        TableData t = table( PivotGoldenTest.layout( golden, c ) );
        t.title = c.path( "name" ).asText();
        String text = solid( String.join( "", pages( pdf( t ) ) ) );
        int at = 0;
        for ( JsonNode row : c.path( "layout" ).path( "rows" ) ) {
          List<String> shown = new ArrayList<>();
          for ( int k = row.path( "repeated" ).asInt(); k < row.path( "labels" ).size(); k++ ) {
            shown.add( row.path( "labels" ).get( k ).asText() );
          }
          row.path( "cells" ).forEach( v -> shown.add( v.path( "text" ).asText() ) );
          for ( String s : shown ) {
            int found = text.indexOf( solid( s ), at );
            assertTrue( found >= 0 && found - at < 400, "'" + s + "' of " + shown + " isn't next in " + text.substring( at, Math.min( text.length(), at + 400 ) ) );
            at = found + solid( s ).length();
          }
        }
        ByteArrayOutputStream csv = new ByteArrayOutputStream();
        TableRenderer.csv( t, csv );
        assertEquals( c.path( "csv" ).asText(), csv.toString( StandardCharsets.UTF_8 ).replace( "﻿", "" ).stripTrailing() );
        // CWBA-500: the same analysis as data rows only, as the screen's "CSV (plain rows)" writes it
        ByteArrayOutputStream plain = new ByteArrayOutputStream();
        TableRenderer.plainCsv( t, plain );
        String rows = plain.toString( StandardCharsets.UTF_8 ).replace( "﻿", "" ).stripTrailing();
        assertEquals( c.path( "plainCsv" ).asText(), rows );
        assertFalse( rows.contains( "Grand " ) || rows.contains( " total" ), rows );
        assertTrue( rows.lines().count() <= csv.toString( StandardCharsets.UTF_8 ).lines().count() );
      } ) );
    }
    return tests;
  }

  private static PivotLayout rows( int n, String... labels ) {
    PivotLayout p = new PivotLayout();
    p.labels.addAll( List.of( "Land", "Stadt" ) );
    p.measures = List.of( "Umsatz" );
    p.names.add( "Umsatz" );
    for ( int i = 0; i < n; i++ ) {
      PivotLayout.Row r = new PivotLayout.Row();
      r.kind = "data";
      r.labels.addAll( List.of( labels[ 0 ], labels[ 1 + i % ( labels.length - 1 ) ] ) );
      r.repeated = i == 0 ? 0 : 1;
      PivotLayout.Cell cell = new PivotLayout.Cell();
      cell.value = (double) i;
      cell.text = "v" + i;
      r.cells.add( cell );
      p.rows.add( r );
    }
    return p;
  }

  @Test
  void aNewPageRepeatsTheHeadingsAndTheGroup() throws Exception {
    List<String> pages = pages( pdf( table( rows( 120, "Frankreich", "Paris", "Lyon" ) ) ) );
    assertTrue( pages.size() > 1 );
    for ( String page : pages ) {
      assertEquals( 2, page.split( "Frankreich", -1 ).length, page );
      assertTrue( page.contains( "Umsatz" ), page );
    }
  }

  @Test
  void namesInOtherAlphabetsPrint() throws Exception {
    List<String> names = List.of( "Ελλάδα", "Αθήνα", "Łódź", "Москва", "Zürich" );
    TableData t = table( rows( 5, names.toArray( new String[ 0 ] ) ) );
    t.title = "Πωλήσεις";
    String text = String.join( "", pages( pdf( t ) ) );
    assertTrue( text.contains( t.title ), text );
    for ( String name : names ) {
      assertTrue( text.contains( name ), name + " in " + text );
    }
    // the extractor can't read the standard Asian fonts, so this looks at what is drawn: every letter, in a font that has it
    Font bold = FontFactory.getFont( FontFactory.HELVETICA_BOLD, 9 );
    for ( String name : List.of( "東京 Tower", "东京都厅", "서울", "カテゴリー", "Łódź 東京" ) ) {
      StringBuilder drawn = new StringBuilder();
      for ( Object o : PdfText.phrase( name, bold ).getChunks() ) {
        Chunk c = (Chunk) o;
        drawn.append( c.getContent() );
        c.getContent().codePoints().forEach( l -> assertTrue( c.getFont().getBaseFont().charExists( l ), name + ": " + new String( Character.toChars( l ) ) ) );
        assertEquals( 9, c.getFont().getSize() );
      }
      assertEquals( name, drawn.toString() );
    }
  }

  /** The widest table of the golden file has 18 columns of numbers. */
  @Test
  void aWideTableKeepsItsNumbersWhole() throws Exception {
    JsonNode golden = PivotGoldenTest.golden();
    JsonNode c = golden.path( "cases" ).get( 1 );
    String page = pages( pdf( table( PivotGoldenTest.layout( golden, c ) ) ) ).get( 0 );
    c.path( "layout" ).path( "rows" ).forEach( r -> r.path( "cells" ).forEach( v -> assertTrue( page.contains( v.path( "text" ).asText() ), v.path( "text" ).asText() + " in " + page ) ) );
  }

  /** CWBA-476 on paper: a cube's format can name a text color. */
  @Test
  void theCubesOwnColorsPrint() throws Exception {
    PivotLayout p = rows( 1, "a", "b" );
    p.rows.get( 0 ).cells.get( 0 ).color = "red";
    assertTrue( new String( pdf( table( p ) ).getPageContent( 1 ), StandardCharsets.ISO_8859_1 ).contains( "0.65098 0.22745 0.10588 rg" ) );
    assertEquals( PivotPdf.color( "#00aa00" ), PivotPdf.ink( "#0a0" ) );
    assertEquals( PivotPdf.color( "#00aa00" ), PivotPdf.ink( "#00aa00ff" ) );
    assertNull( PivotPdf.ink( "papayawhip" ), "stays black" );
    assertNull( PivotPdf.ink( "#12345" ) );
  }

  @Test
  void paperAndOrientation() throws Exception {
    TableData t = table( rows( 1, "a", "b" ) );
    assertEquals( 595, pdf( t ).getPageSizeWithRotation( 1 ).getWidth(), 1 );
    t.paper = "letter";
    assertEquals( 612, pdf( t ).getPageSizeWithRotation( 1 ).getWidth(), 1 );
    t.orientation = "landscape";
    assertEquals( 792, pdf( t ).getPageSizeWithRotation( 1 ).getWidth(), 1 );
  }

  @Test
  void numbersReadAsOnScreen() {
    assertEquals( "1,234.57", CellFormats.number( 1234.565, null ) );
    assertEquals( "0.13", CellFormats.number( 0.125, null ) );
    assertEquals( "1,234,567", CellFormats.number( 1234567, null ) );
    assertEquals( "-0", CellFormats.number( -0.4, new CellFormats.Format( "number", 0, "$", "none" ) ) );
    assertEquals( "-$1.5K", CellFormats.number( -1499.9, new CellFormats.Format( "currency", 1, "$", "K" ) ) );
    assertEquals( "150", CellFormats.plain( 150.0 ) );
    assertEquals( "0.1", CellFormats.plain( 0.1 ) );
    assertEquals( "120000000000", CellFormats.plain( 1.2e11 ) );
    assertEquals( "1.5e-7", CellFormats.plain( 1.5e-7 ) );
  }
}
