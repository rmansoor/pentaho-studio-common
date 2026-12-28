/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.JsonNode;
import org.pentaho.studio.mdx.MdxBuilder.Group;
import org.pentaho.studio.render.CellFormats;
import org.pentaho.studio.render.PivotLayout;
import org.pentaho.studio.util.Json;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.function.ToIntFunction;

import static org.pentaho.studio.mdx.MdxBuilder.groupByHierarchy;
import static org.pentaho.studio.mdx.MdxBuilder.measureName;
import static org.pentaho.studio.mdx.MdxBuilder.text;

/**
 * Lays out an analysis's result the way the screen does (CWBA-449): a Java copy of {@code buildPivot} (lib/pivot.ts),
 * {@code totalsLookup} (lib/totals.ts) and {@code pivotLayout} (lib/pivotLayout.ts). {@code pivot-golden.json} keeps
 * the two the same.
 */
public final class PivotBuilder {
  /** A member of a result: unique name, caption, level, hierarchy and depth. */
  public record Member( String u, String c, String l, String h, int d ) {
  }

  /** A query's result. {@code values} and {@code texts} (as the cube formats them) go by row, then column; an empty cell is null. */
  public static final class Result {
    public final List<List<Member>> columns = new ArrayList<>();
    public final List<List<Member>> rows = new ArrayList<>();
    public final List<Double[]> values = new ArrayList<>();
    public final List<String[]> texts = new ArrayList<>();
  }

  private static final String SEP = "\u0001";
  private static final List<String> TYPES = List.of( "AGG", "SUM", "AVG", "MIN", "MAX" );
  private static final Map<String, String> TOTAL_LABEL = Map.of( "AGG", "Grand total", "SUM", "Grand sum", "AVG", "Grand average", "MIN", "Grand min", "MAX", "Grand max" );

  private record Head( String caption, String member ) {
  }

  private static final class Column {
    final List<Head> path = new ArrayList<>();
    JsonNode measure;
    boolean total;
    CellFormats.Format format;
    double min;
    double max;
  }

  private static final class Row {
    String kind = "data";
    String type;
    List<Head> headers = new ArrayList<>();
    final List<Double> values = new ArrayList<>();
    final List<CellFormats.Styled> texts = new ArrayList<>();
    /** What a total row stands for, so that the total columns can ask for the same rows; null for totals of the rows shown. */
    Integer totals;
    String key;
  }

  private final JsonNode spec;
  private final CubeModel meta;
  private final ToIntFunction<String> depthOf;
  private final List<JsonNode> rowLevels = new ArrayList<>();
  private final Map<String, Double> totals = new HashMap<>();

  private PivotBuilder( JsonNode spec, CubeModel meta ) {
    this.spec = spec;
    this.meta = meta;
    this.depthOf = level -> {
      CubeModel.Level l = meta.levels.get( level );
      return l == null ? 0 : l.depth;
    };
    spec.path( "rows" ).forEach( rowLevels::add );
  }

  /**
   * Whether {@code result} answers {@code spec}. A dashboard can hold the query of an older version of an analysis, and
   * laying its answer out by today's fields would put numbers under the wrong names.
   */
  public static boolean fits( JsonNode spec, Result result ) {
    Set<String> measures = new HashSet<>();
    spec.path( "measures" ).forEach( m -> measures.add( measureName( m ) ) );
    for ( List<Member> t : result.columns ) {
      if ( t.isEmpty() || !measures.contains( t.get( t.size() - 1 ).u ) || !hierarchies( t.subList( 0, t.size() - 1 ) ).equals( axis( spec.path( "columns" ) ) ) ) {
        return false;
      }
    }
    return result.rows.isEmpty() ? spec.path( "rows" ).isEmpty() || result.values.isEmpty()
      : result.rows.stream().allMatch( t -> hierarchies( t ).equals( axis( spec.path( "rows" ) ) ) );
  }

  private static Set<String> hierarchies( List<Member> tuple ) {
    Set<String> out = new HashSet<>();
    tuple.forEach( m -> out.add( m.h ) );
    return out;
  }

  private static Set<String> axis( JsonNode levels ) {
    Set<String> out = new HashSet<>();
    levels.forEach( l -> out.add( text( l, "hierarchy" ) ) );
    return out;
  }

  /** @param queries {@code exec.totals}; {@code results} holds their answers in the same order, null where there is none */
  public static PivotLayout build( JsonNode spec, CubeModel meta, Result result, JsonNode queries, List<Result> results ) {
    PivotBuilder b = new PivotBuilder( spec, meta );
    for ( int i = 0; i < results.size(); i++ ) {
      if ( results.get( i ) != null ) {
        b.index( Totals.rows( queries.get( i ) ), results.get( i ) );
      }
    }
    return b.layout( result );
  }

  // ------------------------------------------------------------------ names

  /** A unique name's parts, with &amp; left out: [Time].&amp;[2004] and [Time].[2004] are one member. */
  static List<String> segments( String u ) {
    List<String> out = new ArrayList<>();
    for ( int i = 0; i < u.length(); i++ ) {
      if ( u.charAt( i ) != '[' ) {
        continue;
      }
      StringBuilder seg = new StringBuilder();
      for ( i++; i < u.length(); i++ ) {
        if ( u.charAt( i ) == ']' ) {
          if ( i + 1 >= u.length() || u.charAt( i + 1 ) != ']' ) {
            break;
          }
          i++;
        }
        seg.append( u.charAt( i ) );
      }
      out.add( seg.toString() );
    }
    return out;
  }

  private static String memberKey( String u ) {
    return u == null ? "" : String.join( "\u0000", segments( u ) );
  }

  /** The caption for {@code level} of a member that may be deeper (captionAt). */
  private Head at( Member m, JsonNode level ) {
    String name = text( level, "level" );
    if ( m.l.equals( name ) ) {
      return new Head( m.c, m.u );
    }
    List<String> all = segments( m.u );
    int hier = Math.min( segments( m.h ).size(), all.size() );
    List<String> path = all.subList( hier, all.size() );
    if ( path.size() == m.d + 1 ) {
      path = path.subList( 1, path.size() ); // the name includes the All member
    }
    int d = depthOf.applyAsInt( name );
    List<String> unique = new ArrayList<>( all.subList( 0, Math.min( all.size(), hier + ( path.size() == m.d ? 0 : 1 ) ) ) );
    unique.addAll( path.subList( 0, Math.max( 0, Math.min( d, path.size() ) ) ) );
    unique.replaceAll( MdxBuilder::bracket );
    return new Head( d >= 1 && d <= path.size() ? path.get( d - 1 ) : "", String.join( ".", unique ) );
  }

  // ------------------------------------------------------------------ the cube's totals, by member

  private String rowKey( int last, Function<Group, String> memberAt ) {
    List<String> out = new ArrayList<>();
    for ( Group g : groupByHierarchy( rowLevels.subList( 0, last + 1 ), depthOf ) ) {
      out.add( memberKey( memberAt.apply( g ) ) );
    }
    return String.join( SEP, out );
  }

  private String columnKey( List<Member> tuple ) {
    Set<String> hierarchies = new LinkedHashSet<>();
    spec.path( "columns" ).forEach( l -> hierarchies.add( text( l, "hierarchy" ) ) );
    StringBuilder out = new StringBuilder();
    hierarchies.forEach( h -> out.append( memberKey( of( tuple, h ) ) ).append( SEP ) );
    return out.append( tuple.isEmpty() ? "" : Totals.resultMeasure( tuple.get( tuple.size() - 1 ).u ) ).toString();
  }

  private static String of( List<Member> tuple, String hierarchy ) {
    Member m = member( tuple, hierarchy );
    return m == null ? null : m.u;
  }

  private static Member member( List<Member> tuple, String hierarchy ) {
    return tuple.stream().filter( t -> t.h.equals( hierarchy ) ).findFirst().orElse( null );
  }

  private void index( int rows, Result r ) {
    List<Group> colGroups = groupByHierarchy( spec.path( "columns" ), depthOf );
    Group first = colGroups.isEmpty() ? null : colGroups.get( 0 );
    List<String> columns = new ArrayList<>();
    for ( List<Member> t : r.columns ) {
      Member m = first == null ? null : member( t, first.hierarchy );
      List<String> segs = m == null ? List.of() : segments( m.u );
      boolean total = m != null && ( !m.l.equals( text( first.deepest, "level" ) ) || !segs.isEmpty() && Totals.COL_TOTAL.equals( segs.get( segs.size() - 1 ) ) );
      columns.add( total ? "T" + SEP + Totals.resultMeasure( t.get( t.size() - 1 ).u ) : "C" + SEP + columnKey( t ) );
    }
    int last = rows == Totals.DATA ? rowLevels.size() - 1 : rows;
    for ( int i = 0; i < r.values.size(); i++ ) {
      List<Member> tuple = i < r.rows.size() ? r.rows.get( i ) : List.of();
      String key = rowKey( last, g -> of( tuple, g.hierarchy ) );
      for ( int c = 0; c < columns.size(); c++ ) {
        totals.put( rows + SEP + key + SEP + columns.get( c ), r.values.get( i )[ c ] );
      }
    }
  }

  private Double cubeTotal( JsonNode m, int rows, String key, List<Member> tuple ) {
    return Totals.has( m, spec, meta, rows, false ) ? totals.get( rows + SEP + key + SEP + "C" + SEP + columnKey( tuple ) ) : null;
  }

  private Double columnTotal( JsonNode m, int rows, String key ) {
    return Totals.has( m, spec, meta, rows, true ) ? totals.get( rows + SEP + key + SEP + "T" + SEP + measureName( m ) ) : null;
  }

  // ------------------------------------------------------------------ totals of the rows shown

  private static Double shown( JsonNode m, List<Double> all, String type ) {
    if ( "SUM".equals( type ) && Totals.isPositional( m ) ) {
      return null; // adding up ranks or running totals means nothing
    }
    List<Double> xs = all.stream().filter( Objects::nonNull ).toList();
    if ( xs.isEmpty() ) {
      return null;
    }
    double sum = 0;
    double min = xs.get( 0 );
    double max = min;
    for ( double x : xs ) {
      sum += x;
      min = Math.min( min, x );
      max = Math.max( max, x );
    }
    return switch ( type ) {
      case "SUM" -> sum;
      case "AVG" -> sum / xs.size();
      case "MIN" -> min;
      case "MAX" -> max;
      default -> null;
    };
  }

  /** The one total a subtotal row or a total column shows for a measure: the cube's, else the first one chosen. */
  private static String main( JsonNode m ) {
    List<String> chosen = Totals.chosen( m );
    return chosen.contains( "AGG" ) ? "AGG" : chosen.isEmpty() ? null : chosen.get( 0 );
  }

  private static List<Double> column( List<Row> rows, int c ) {
    List<Double> out = new ArrayList<>();
    rows.forEach( r -> out.add( r.values.get( c ) ) );
    return out;
  }

  private static void range( Column col, List<Double> values ) {
    List<Double> xs = values.stream().filter( Objects::nonNull ).toList();
    col.min = xs.stream().mapToDouble( x -> x ).min().orElse( 0 );
    col.max = xs.stream().mapToDouble( x -> x ).max().orElse( 0 );
  }

  // ------------------------------------------------------------------ the table

  private PivotLayout layout( Result cs ) {
    List<JsonNode> measures = new ArrayList<>();
    spec.path( "measures" ).forEach( measures::add );
    boolean hasRows = !rowLevels.isEmpty();

    List<Column> columns = new ArrayList<>();
    for ( int c = 0; c < cs.columns.size(); c++ ) {
      List<Member> tuple = cs.columns.get( c );
      Column col = new Column();
      String name = tuple.isEmpty() ? "" : tuple.get( tuple.size() - 1 ).u;
      col.measure = measures.stream().filter( m -> measureName( m ).equals( name ) ).findFirst().orElse( measures.get( 0 ) );
      for ( JsonNode level : spec.path( "columns" ) ) {
        Member m = member( tuple.subList( 0, Math.max( 0, tuple.size() - 1 ) ), text( level, "hierarchy" ) );
        col.path.add( m == null ? new Head( "", null ) : at( m, level ) );
      }
      String sample = null;
      for ( int r = 0; r < cs.texts.size() && sample == null; r++ ) {
        String t = CellFormats.styled( cs.texts.get( r )[ c ] ).text();
        sample = t == null || t.isEmpty() ? null : t;
      }
      CellFormats.Format own = CellFormats.Format.of( col.measure.path( "format" ) );
      col.format = own != null ? own : CellFormats.infer( sample );
      columns.add( col );
    }

    List<Row> data = new ArrayList<>();
    for ( int r = 0; r < ( hasRows ? cs.rows.size() : 1 ); r++ ) {
      Row row = new Row();
      for ( JsonNode level : rowLevels ) {
        Member m = member( cs.rows.get( r ), text( level, "hierarchy" ) );
        row.headers.add( m == null ? new Head( "", null ) : at( m, level ) );
      }
      for ( int c = 0; c < columns.size(); c++ ) {
        row.values.add( r < cs.values.size() ? cs.values.get( r )[ c ] : null );
        row.texts.add( CellFormats.styled( r < cs.texts.size() ? cs.texts.get( r )[ c ] : null ) );
      }
      data.add( row );
    }
    for ( int c = 0; c < columns.size(); c++ ) {
      range( columns.get( c ), column( data, c ) );
    }

    List<Row> rows = withSubtotals( data, columns, cs );
    if ( hasRows && Totals.wantsGrand( spec ) ) {
      for ( String type : TYPES ) {
        if ( measures.stream().noneMatch( m -> Totals.chosen( m ).contains( type ) ) ) {
          continue;
        }
        Row row = new Row();
        row.kind = "total";
        row.type = type;
        for ( int i = 0; i < rowLevels.size(); i++ ) {
          row.headers.add( new Head( i == 0 ? TOTAL_LABEL.get( type ) : "", null ) );
        }
        for ( int c = 0; c < columns.size(); c++ ) {
          JsonNode m = columns.get( c ).measure;
          row.values.add( !Totals.chosen( m ).contains( type ) ? null
            : "AGG".equals( type ) ? cubeTotal( m, Totals.GRAND, "", cs.columns.get( c ) ) : shown( m, column( data, c ), type ) );
        }
        if ( "AGG".equals( type ) ) {
          row.totals = Totals.GRAND;
          row.key = "";
        }
        rows.add( row );
      }
    }
    if ( Totals.wantsColumns( spec ) ) {
      addTotalColumns( measures, columns, rows, data );
    }
    return draw( columns, rows );
  }

  private List<Row> withSubtotals( List<Row> data, List<Column> columns, Result cs ) {
    List<Integer> levels = Totals.subtotalLevels( spec );
    if ( levels.isEmpty() || data.isEmpty() ) {
      return new ArrayList<>( data );
    }
    List<Row> out = new ArrayList<>();
    List<int[]> open = new ArrayList<>(); // {level, start}
    for ( int r = 0; r <= data.size(); r++ ) {
      Row row = r < data.size() ? data.get( r ) : null;
      Row prev = r > 0 ? data.get( r - 1 ) : null;
      if ( row == null ) {
        close( 0, open, out, columns, cs );
        break;
      }
      for ( int level : levels ) {
        boolean changed = prev == null;
        for ( int i = 0; i <= level && !changed; i++ ) {
          changed = !same( row.headers.get( i ), prev.headers.get( i ) );
        }
        if ( changed ) {
          close( level, open, out, columns, cs );
          if ( open.stream().noneMatch( g -> g[ 0 ] == level ) ) {
            open.add( new int[] { level, out.size() } );
          }
        }
      }
      out.add( row );
    }
    return out;
  }

  /** Two members can share a caption (Springfield), so groups are told apart by member where there is one. */
  private static boolean same( Head a, Head b ) {
    return a.member != null && b.member != null ? memberKey( a.member ).equals( memberKey( b.member ) ) : a.caption.equals( b.caption );
  }

  private void close( int upto, List<int[]> open, List<Row> out, List<Column> columns, Result cs ) {
    for ( int k = open.size() - 1; k >= 0; k-- ) {
      int level = open.get( k )[ 0 ];
      if ( level < upto ) {
        continue;
      }
      List<Row> group = out.subList( open.get( k )[ 1 ], out.size() ).stream().filter( x -> "data".equals( x.kind ) ).toList();
      Row ref = out.get( open.get( k )[ 1 ] );
      Row row = new Row();
      row.kind = "subtotal";
      row.totals = level;
      row.key = keyOf( ref.headers, level );
      for ( int i = 0; i < rowLevels.size(); i++ ) {
        String caption = ref.headers.get( i ).caption;
        row.headers.add( new Head( i < level ? caption : i == level ? caption + " total" : "", null ) );
      }
      for ( int c = 0; c < columns.size(); c++ ) {
        JsonNode m = columns.get( c ).measure;
        String type = main( m );
        row.values.add( type == null ? null : "AGG".equals( type ) ? cubeTotal( m, level, row.key, cs.columns.get( c ) ) : shown( m, column( group, c ), type ) );
      }
      out.add( row );
      open.remove( k );
    }
  }

  private String keyOf( List<Head> headers, int last ) {
    return rowKey( last, g -> {
      for ( int i = 0; i < rowLevels.size(); i++ ) {
        if ( rowLevels.get( i ) == g.deepest ) {
          return headers.get( i ).member;
        }
      }
      return null;
    } );
  }

  /** One more column per measure that has a total. */
  private void addTotalColumns( List<JsonNode> measures, List<Column> columns, List<Row> rows, List<Row> data ) {
    int base = columns.size();
    for ( JsonNode m : measures ) {
      String type = main( m );
      if ( type == null ) {
        continue;
      }
      Column col = new Column();
      col.measure = m;
      col.total = true;
      for ( int k = 0; k < spec.path( "columns" ).size(); k++ ) {
        col.path.add( new Head( k == 0 ? "Total" : "", null ) );
      }
      List<Integer> own = new ArrayList<>();
      for ( int c = 0; c < base; c++ ) {
        if ( columns.get( c ).measure == m ) {
          own.add( c );
        }
      }
      col.format = own.isEmpty() ? null : columns.get( own.get( 0 ) ).format;
      // data rows come before the grand totals, whose sum of rows adds up the data rows' total column
      int at = columns.size();
      for ( Row row : rows ) {
        boolean isData = "data".equals( row.kind );
        Double v = null;
        if ( !isData && row.totals == null ) {
          if ( Totals.chosen( m ).contains( row.type ) ) {
            v = shown( m, column( data, at ), row.type );
          }
        } else if ( "AGG".equals( type ) ) {
          v = columnTotal( m, isData ? Totals.DATA : row.totals, isData ? keyOf( row.headers, rowLevels.size() - 1 ) : row.key );
        } else {
          v = shown( m, own.stream().map( row.values::get ).toList(), type );
        }
        row.values.add( v );
      }
      range( col, column( data, at ) );
      columns.add( col );
    }
  }

  // ------------------------------------------------------------------ what the table shows (pivotLayout)

  private PivotLayout draw( List<Column> columns, List<Row> rows ) {
    PivotLayout out = new PivotLayout();
    rowLevels.forEach( l -> out.labels.add( text( l, "caption" ) ) );
    int levels = spec.path( "columns" ).size();
    for ( int k = 0; k < levels; k++ ) {
      List<PivotLayout.Head> line = new ArrayList<>();
      for ( int c = 0; c < columns.size(); c++ ) {
        Column col = columns.get( c );
        Column prev = c > 0 ? columns.get( c - 1 ) : null;
        boolean same = prev != null && prev.total == col.total;
        for ( int j = 0; j <= k && same; j++ ) {
          same = col.path.get( j ).caption.equals( prev.path.get( j ).caption );
        }
        if ( same ) {
          line.get( line.size() - 1 ).span++;
        } else {
          line.add( new PivotLayout.Head( col.path.get( k ).caption, 1 ) );
        }
      }
      out.heads.add( line );
    }
    if ( levels == 0 || columns.stream().map( c -> text( c.measure, "id" ) ).distinct().count() > 1 ) {
      out.measures = new ArrayList<>();
      columns.forEach( c -> out.measures.add( text( c.measure, "caption" ) + ( c.total ? " total" : "" ) ) );
    }
    for ( Column c : columns ) {
      List<String> parts = new ArrayList<>();
      c.path.forEach( h -> parts.add( h.caption ) );
      parts.add( text( c.measure, "caption" ) );
      parts.removeIf( String::isEmpty );
      out.names.add( String.join( " / ", parts ) );
    }
    out.totalColumns = new ArrayList<>();
    for ( int c = 0; c < columns.size(); c++ ) {
      if ( columns.get( c ).total ) {
        out.totalColumns.add( c );
      }
    }
    String empty = Json.text( spec.path( "options" ), "emptyCellText", "-" );
    Row above = null;
    for ( Row row : rows ) {
      PivotLayout.Row line = new PivotLayout.Row();
      line.kind = row.kind;
      row.headers.forEach( h -> line.labels.add( h.caption ) );
      boolean isData = "data".equals( row.kind );
      if ( isData && above != null && "data".equals( above.kind ) ) {
        while ( line.repeated < rowLevels.size() - 1 && row.headers.get( line.repeated ).caption.equals( above.headers.get( line.repeated ).caption ) ) {
          line.repeated++;
        }
      }
      for ( int c = 0; c < columns.size(); c++ ) {
        Column col = columns.get( c );
        PivotLayout.Cell cell = new PivotLayout.Cell();
        cell.value = row.values.get( c );
        CellFormats.Styled styled = isData && c < row.texts.size() ? row.texts.get( c ) : null;
        String own = styled == null ? null : styled.text();
        cell.text = cell.value == null ? ( isData && !col.total ? empty : "" )
          : own != null && !own.isEmpty() && CellFormats.Format.of( col.measure.path( "format" ) ) == null ? own : CellFormats.number( cell.value, col.format );
        if ( isData && cell.value != null ) {
          cell.color = styled == null ? null : styled.color();
          CellFormats.style( cell, text( col.measure, "conditional" ), col.min, col.max );
        }
        line.cells.add( cell );
      }
      out.rows.add( line );
      above = row;
    }
    return out;
  }
}
