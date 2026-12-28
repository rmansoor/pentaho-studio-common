/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.ArrayList;
import java.util.List;

/**
 * An analysis's table as the screen shows it (CWBA-449): grouped headings, subtotals, total columns, and every cell's
 * text and colors. {@link org.pentaho.studio.mdx.PivotBuilder} makes it and {@link PivotPdf} draws it. It travels
 * between plugins as JSON beside the plain rows of {@link TableData}, which charts, alerts and KPI tiles read.
 */
@JsonInclude( JsonInclude.Include.NON_NULL )
@JsonIgnoreProperties( ignoreUnknown = true )
public class PivotLayout {
  /** The row levels' names. */
  public List<String> labels = new ArrayList<>();
  /** One heading row per column level. */
  public List<List<Head>> heads = new ArrayList<>();
  /** The measures' heading row; null when the table has a single measure under column levels, as on screen. */
  public List<String> measures;
  /** Each column's whole name ("2004 / Sales"), for a CSV's one heading row. */
  public List<String> names = new ArrayList<>();
  /** The columns that hold totals, by index (CWBA-500); null in a layout made before them, which has none or can't tell. */
  public List<Integer> totalColumns;
  public List<Row> rows = new ArrayList<>();
  /**
   * The columns a row's trend runs across (CWBA-795, as trendColumns in PivotTable.tsx): the first measure's columns that
   * aren't totals, when there are two or more; empty otherwise, and for a layout that can't tell its totals.
   */
  public List<Integer> trendColumns() {
    List<Integer> out = new ArrayList<>();
    if ( totalColumns == null ) {
      return out;
    }
    String first = null;
    for ( int c = 0; c < names.size(); c++ ) {
      if ( totalColumns.contains( c ) ) {
        continue;
      }
      // one measure under column levels has no measures' row: every column is that measure's
      String measure = measures == null ? "" : c < measures.size() ? measures.get( c ) : null;
      if ( first == null ) {
        first = measure;
      }
      if ( first != null && first.equals( measure ) ) {
        out.add( c );
      }
    }
    return out.size() > 1 ? out : List.of();
  }

  /** A trend column drawn at the right of the table: {@code line} or {@code bar}; null for none (the widget's choice). */
  @JsonIgnore
  public String trend;

  @JsonIgnoreProperties( ignoreUnknown = true )
  public static class Head {
    public String caption;
    public int span;

    public Head() {
    }

    public Head( String caption, int span ) {
      this.caption = caption;
      this.span = span;
    }
  }

  @JsonInclude( JsonInclude.Include.NON_NULL )
  @JsonIgnoreProperties( ignoreUnknown = true )
  public static class Row {
    /** data, subtotal or total */
    public String kind;
    public List<String> labels = new ArrayList<>();
    /** How many of the first labels are only repeated from the row above; the table leaves those out. */
    public int repeated;
    public List<Cell> cells = new ArrayList<>();
  }

  @JsonInclude( JsonInclude.Include.NON_NULL )
  @JsonIgnoreProperties( ignoreUnknown = true )
  public static class Cell {
    public Double value;
    public String text = "";
    /** The text's color as the cube names it: {@code red}, {@code #0a0}. */
    public String color;
    /** {@code rgb(99, 190, 123)} */
    public String background;
    /** A data bar's color, {@code #a9c4ea}, and its length in percent of the cell. */
    public String bar;
    public Double pct;
    /** up, down or flat */
    public String arrow;
    public String arrowColor;
  }
}
