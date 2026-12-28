/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import java.util.ArrayList;
import java.util.List;

/** A rendered, display-ready table: what both the PDF and CSV writers consume. */
public class TableData {
  public enum RowKind { DATA, GROUP, TOTAL }

  public static class Row {
    public final RowKind kind;
    public final List<String> cells;
    public final List<Object> raw; // numbers for CSV, may contain nulls

    public Row( RowKind kind, List<String> cells, List<Object> raw ) {
      this.kind = kind;
      this.cells = cells;
      this.raw = raw;
    }
  }

  public String title = "";
  public String subtitle = "";
  public final List<String> headers = new ArrayList<>();
  /** true for numeric columns (right-aligned). */
  public final List<Boolean> numeric = new ArrayList<>();
  /**
   * Per column: what it measures, for alerts and charts. Analyses: the measure's unique name
   * (null for row-label columns); reports: the metadata column id.
   */
  public final List<String> keys = new ArrayList<>();
  /** Analyses: how many leading columns are row labels. */
  public int labelColumns;
  /** The source document's chart type (analyses), used by dashboard PDFs. */
  public String view;
  public final List<Row> rows = new ArrayList<>();
  public boolean truncated;
  /** What the reader must see with the rows, or null. */
  public String notice;
  /** The notice asks to save the document again, which the schedule's owner is told too (CWBA-446). */
  public boolean saveAgain;
  public byte[] chartPng;
  /** The chart as SVG from {@link ChartKernel} (CWBA-805), drawn above the table as vectors; null for none. Not sent between plugins. */
  public String chartSvg;
  /** The chart's series colours (CWBA-796: a brand theme's, or the dashboard's palette); null for the usual ones. */
  public List<java.awt.Color> colors;
  /** A forecast, reference lines and event markers drawn on the chart image (CWBA-795); null for none. */
  public ChartExtras extras;
  /** Analyses: the table as the screen shows it; null when only the rows above are known. */
  public PivotLayout pivot;
  /** The PDF's paper (a4, letter or a3) and orientation (auto, portrait or landscape); null for the usual ones. */
  public String paper;
  public String orientation;

  public void addNotice( String sentence ) {
    notice = notice == null ? sentence : notice.contains( sentence ) ? notice : notice + " " + sentence;
  }

  public void addRow( RowKind kind, List<String> cells, List<Object> raw ) {
    rows.add( new Row( kind, cells, raw ) );
  }
}
