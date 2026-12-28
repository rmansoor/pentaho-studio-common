/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.lowagie.text.pdf.PdfPTable;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** CWBA-795: a table's trend per row in the PDF, across the same columns as on screen. */
class PivotTrendTest {

  private static PivotLayout.Cell cell( double v ) {
    PivotLayout.Cell c = new PivotLayout.Cell();
    c.value = v;
    c.text = String.valueOf( v );
    return c;
  }

  /** Regions by month, two measures, a total column per measure. */
  private static PivotLayout layout() {
    PivotLayout p = new PivotLayout();
    p.labels.add( "Region" );
    p.heads.add( List.of( new PivotLayout.Head( "Jan", 2 ), new PivotLayout.Head( "Feb", 2 ), new PivotLayout.Head( "Mar", 2 ), new PivotLayout.Head( "", 2 ) ) );
    p.measures = List.of( "Sales", "Units", "Sales", "Units", "Sales", "Units", "Sales total", "Units total" );
    p.names.addAll( List.of( "Jan / Sales", "Jan / Units", "Feb / Sales", "Feb / Units", "Mar / Sales", "Mar / Units", "Sales", "Units" ) );
    p.totalColumns = List.of( 6, 7 );
    for ( String region : List.of( "East", "West" ) ) {
      PivotLayout.Row r = new PivotLayout.Row();
      r.kind = "data";
      r.labels.add( region );
      for ( int i = 0; i < 8; i++ ) {
        r.cells.add( cell( i + 1 ) );
      }
      p.rows.add( r );
    }
    return p;
  }

  @Test
  void theTrendRunsAcrossTheFirstMeasuresColumnsWithoutTotals() {
    assertEquals( List.of( 0, 2, 4 ), layout().trendColumns() );
    PivotLayout one = layout();
    one.measures = null; // one measure under the months: every column but the totals
    one.totalColumns = List.of( 6, 7 );
    assertEquals( List.of( 0, 1, 2, 3, 4, 5 ), one.trendColumns() );
    PivotLayout unknown = layout();
    unknown.totalColumns = null; // a layout from before totals were marked can't tell
    assertEquals( List.of(), unknown.trendColumns() );
  }

  @Test
  void thePdfTableGetsATrendColumnOnlyWhenAsked() {
    PivotLayout p = layout();
    PdfPTable plain = PivotPdf.table( p, 50, 7, 500 );
    assertEquals( 9, plain.getNumberOfColumns() );
    p.trend = "line";
    PdfPTable lined = PivotPdf.table( p, 50, 7, 500 );
    assertEquals( 10, lined.getNumberOfColumns() );
    assertEquals( "Trend", lined.getRow( 1 ).getCells()[ 9 ].getPhrase().getContent() );
    p.trend = "bar";
    assertEquals( 10, PivotPdf.table( p, 50, 7, 500 ).getNumberOfColumns() );
  }
}
