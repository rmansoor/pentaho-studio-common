/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.pentaho.studio.mdx.MdxBuilder.FilterSets;
import org.pentaho.studio.mdx.MdxBuilder.Group;
import org.pentaho.studio.util.Json;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.ToIntFunction;

import static org.pentaho.studio.mdx.MdxBuilder.bracket;
import static org.pentaho.studio.mdx.MdxBuilder.crossJoin;
import static org.pentaho.studio.mdx.MdxBuilder.groupByHierarchy;
import static org.pentaho.studio.mdx.MdxBuilder.measureName;
import static org.pentaho.studio.mdx.MdxBuilder.text;

/**
 * The queries for a table's subtotals, grand totals and total columns (CWBA-449): a Java copy of {@code lib/totals.ts},
 * whose comments say why each total is asked for the way it is. {@code analysis-golden.json} keeps the two the same.
 */
final class Totals {
  static final String ROW_TOTAL = "__rt";
  /** Marks an average that a totals query works out from its sum and count; see {@link #totalName}. */
  static final String AVERAGE = "__avg__";
  static final String COL_TOTAL = "__ct";
  /** Which rows a query totals: an index into the rows (that level's subtotals), or one of these. */
  static final int GRAND = -1;
  static final int DATA = -2;

  private Totals() {
  }

  /**
   * An average's subtotals the cube works out group by group, with one database query each, and it can't total more
   * than mondrian.rolap.maxConstraints members at all (CWBA-416, CWBA-520). Its sum and count roll up like any sum, so
   * where the cube has both for the same column, totals ask for them instead. As totals.ts.
   */
  private static String[] averageOf( JsonNode m, CubeModel meta ) {
    return "base".equals( text( m, "kind" ) ) ? meta.averageOf.get( text( m, "base" ) ) : null;
  }

  /** The measure a totals query asks for: the measure itself, or its average worked out from sum and count. */
  private static String totalName( JsonNode m, CubeModel meta ) {
    if ( averageOf( m, meta ) == null ) {
      return measureName( m );
    }
    List<String> segs = PivotBuilder.segments( text( m, "base" ) );
    return "[Measures]." + bracket( AVERAGE + segs.get( segs.size() - 1 ) );
  }

  /** The measure a totals result is for, whichever way the query asked for it. */
  static String resultMeasure( String u ) {
    List<String> segs = PivotBuilder.segments( u );
    String name = segs.isEmpty() ? "" : segs.get( segs.size() - 1 );
    return name.startsWith( AVERAGE ) ? "[Measures]." + bracket( name.substring( AVERAGE.length() ) ) : u;
  }

  /** {@code rows} as the browser writes it. */
  static int rows( JsonNode query ) {
    JsonNode r = query.path( "rows" );
    return r.isInt() ? r.asInt() : "grand".equals( r.asText() ) ? GRAND : DATA;
  }

  // ------------------------------------------------------------------ which totals there are

  /** Rank and running totals depend on a row's place among the others: no total of them means anything. */
  static boolean isPositional( JsonNode m ) {
    return Set.of( "rank", "runningSum", "pctRunningSum" ).contains( text( m, "kind" ) );
  }

  /** The totals a measure shows (defaultTotals). */
  static List<String> chosen( JsonNode m ) {
    if ( m.path( "totals" ).isArray() ) {
      List<String> out = new ArrayList<>();
      m.path( "totals" ).forEach( t -> out.add( t.asText() ) );
      return out;
    }
    return isPositional( m ) ? List.of() : List.of( "AGG" );
  }

  private static boolean addsUp( String aggregator ) {
    return "SUM".equalsIgnoreCase( aggregator ) || "COUNT".equalsIgnoreCase( aggregator );
  }

  static boolean uses( JsonNode levels, String hierarchy ) {
    for ( JsonNode l : levels ) {
      if ( hierarchy.equals( text( l, "hierarchy" ) ) ) {
        return true;
      }
    }
    return false;
  }

  private static boolean rollsUpRows( JsonNode spec, int rows, String hierarchy ) {
    JsonNode levels = spec.path( "rows" );
    for ( int i = rows == GRAND ? 0 : rows + 1; rows != DATA && i < levels.size(); i++ ) {
      if ( hierarchy.equals( text( levels.get( i ), "hierarchy" ) ) ) {
        return true;
      }
    }
    return false;
  }

  /** Whether a measure has a total of its own for these rows, and in the total columns when {@code colTotal} (hasCubeTotal). */
  static boolean has( JsonNode m, JsonNode spec, CubeModel meta, int rows, boolean colTotal ) {
    return has( m, spec, meta, rows, colTotal, Set.of() );
  }

  private static boolean has( JsonNode m, JsonNode spec, CubeModel meta, int rows, boolean colTotal, Set<String> seen ) {
    switch ( text( m, "kind" ) ) {
      case "base":
        return true;
      case "calc": {
        String id = text( m, "id" );
        if ( seen.contains( id ) ) {
          return false;
        }
        Set<String> now = new HashSet<>( seen );
        now.add( id );
        String expression = text( m, "expression" ).toLowerCase( Locale.ROOT );
        for ( JsonNode x : spec.path( "measures" ) ) {
          if ( !"base".equals( text( x, "kind" ) ) && !id.equals( text( x, "id" ) ) && expression.contains( measureName( x ).toLowerCase( Locale.ROOT ) )
            && !has( x, spec, meta, rows, colTotal, now ) ) {
            return false;
          }
        }
        return true;
      }
      case "pctOf":
        return addsUp( meta.measureAggregators.get( text( m, "base" ) ) );
      case "trend": {
        String h = text( m.path( "trend" ), "hierarchy" );
        return !rollsUpRows( spec, rows, h ) && !( colTotal && uses( spec.path( "columns" ), h ) );
      }
      default:
        return false;
    }
  }

  /** The row levels (indexes) that show subtotals; the innermost level has none. */
  static List<Integer> subtotalLevels( JsonNode spec ) {
    List<Integer> out = new ArrayList<>();
    for ( int i = 0; i < spec.path( "rows" ).size() - 1; i++ ) {
      if ( spec.path( "rows" ).get( i ).path( "showSubtotals" ).asBoolean( false ) ) {
        out.add( i );
      }
    }
    return out;
  }

  static boolean wantsColumns( JsonNode spec ) {
    return spec.path( "options" ).path( "grandTotalCols" ).asBoolean( false ) && !spec.path( "columns" ).isEmpty();
  }

  static boolean wantsGrand( JsonNode spec ) {
    return spec.path( "options" ).path( "grandTotalRows" ).asBoolean( false ) && !spec.path( "rows" ).isEmpty();
  }

  /** Whether the table shows any total: then {@code exec.totals} is there, even when it's empty. */
  static boolean wanted( JsonNode spec ) {
    return !subtotalLevels( spec ).isEmpty() || wantsGrand( spec ) || wantsColumns( spec );
  }

  /** Whether the table shows totals of the cube's own that a stored query from before CWBA-449 doesn't have. */
  static boolean missing( JsonNode spec, JsonNode exec ) {
    if ( exec.path( "totals" ).isArray() || !wanted( spec ) ) {
      return false;
    }
    for ( JsonNode m : spec.path( "measures" ) ) {
      if ( chosen( m ).contains( "AGG" ) ) {
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ the queries

  /** {@code [{"rows": 0 | "grand" | "data", "mdx": "SELECT …" | null}]} (totalsQueries). */
  static ArrayNode queries( JsonNode spec, CubeModel meta, String cube, ToIntFunction<String> depthOf, LocalDate today ) throws InvalidSpec {
    ArrayNode out = Json.MAPPER.createArrayNode();
    List<Integer> kinds = new ArrayList<>( subtotalLevels( spec ) );
    if ( wantsGrand( spec ) ) {
      kinds.add( GRAND );
    }
    if ( wantsColumns( spec ) ) {
      kinds.add( DATA );
    }
    long[] work = new long[ 1 ];
    String period = null;
    for ( JsonNode m : spec.path( "measures" ) ) {
      if ( m.path( "window" ).isObject() ) {
        period = text( m.path( "window" ), "filter" );
        break;
      }
    }
    for ( int rows : kinds ) {
      // measures limited to a period by their own formula are asked for apart, without the period's filter
      for ( boolean limited : period == null ? new boolean[] { false } : new boolean[] { false, true } ) {
        List<JsonNode> measures = new ArrayList<>();
        for ( JsonNode m : spec.path( "measures" ) ) {
          if ( m.path( "window" ).isObject() == limited && chosen( m ).contains( "AGG" )
            && ( has( m, spec, meta, rows, rows == DATA ) || wantsColumns( spec ) && has( m, spec, meta, rows, true ) ) ) {
            measures.add( m );
          }
        }
        if ( !measures.isEmpty() ) {
          ObjectNode q = out.addObject();
          if ( rows >= 0 ) {
            q.put( "rows", rows );
          } else {
            q.put( "rows", rows == GRAND ? "grand" : "data" );
          }
          q.put( "mdx", query( spec, meta, cube, depthOf, today, rows, measures, limited ? period : null, work ) );
        }
      }
    }
    return out;
  }

  private static boolean filtered( List<JsonNode> filters, String hierarchy ) {
    return filters.stream().anyMatch( f -> hierarchy.equals( text( f, "hierarchy" ) ) );
  }

  /** The All member, by way of the default member: a role can hide All from its level. */
  private static String top( String h, CubeModel meta ) {
    return meta.hasAll.getOrDefault( h, false ) ? "{Ancestor(" + h + ".DefaultMember, " + h + ".Levels(0))}" : "{" + h + ".DefaultMember}";
  }

  private static void unsorted( JsonNode levels ) {
    levels.forEach( l -> ( (ObjectNode) l ).putNull( "sort" ) );
  }

  /** One totals query; null when there is no way to ask for it (totalsMdx). */
  private static String query( JsonNode source, CubeModel meta, String cube, ToIntFunction<String> depthOf, LocalDate today, int rows, List<JsonNode> measures, String ignore, long[] work ) throws InvalidSpec {
    ObjectNode spec = source.deepCopy();
    unsorted( spec.path( "rows" ) );
    unsorted( spec.path( "columns" ) );
    boolean colTotals = wantsColumns( spec );
    boolean showEmpty = spec.path( "options" ).path( "showEmpty" ).asBoolean( false );
    List<JsonNode> counted = new ArrayList<>();
    spec.path( "filters" ).forEach( f -> {
      if ( !text( f, "id" ).equals( ignore ) ) {
        counted.add( f );
      }
    } );
    List<Group> rowGroups = groupByHierarchy( spec.path( "rows" ), depthOf );
    List<Group> colGroups = groupByHierarchy( spec.path( "columns" ), depthOf );
    FilterSets sets = new FilterSets( spec, rowGroups, colGroups, depthOf, today, meta, Json.MAPPER.createArrayNode() );
    List<String> rowSets = new ArrayList<>();
    for ( Group g : rowGroups ) {
      rowSets.add( sets.axis( g ) );
    }
    List<String> colSets = new ArrayList<>();
    for ( Group g : colGroups ) {
      colSets.add( sets.axis( g ) );
    }
    // a formula may use any measure of the report, so all of them are defined
    List<String> withs = new ArrayList<>( MdxBuilder.measureDefinitions( spec.path( "measures" ), rowGroups, crossJoin( rowSets ), showEmpty, sets ) );
    // a file can ask for a query per level: together they may take what the report's own query may
    work[ 0 ] += sets.work;
    for ( String w : withs ) {
      work[ 0 ] += w.length();
    }
    for ( String set : rowSets ) {
      work[ 0 ] += set.length();
    }
    if ( work[ 0 ] > MdxBuilder.MAX_WORK ) {
      throw new InvalidSpec( "Its filters make too large a query." );
    }
    Set<String> onAxes = new HashSet<>();
    rowGroups.forEach( g -> onAxes.add( g.hierarchy ) );
    colGroups.forEach( g -> onAxes.add( g.hierarchy ) );

    // ----- rows -----
    List<String> rowAxis = new ArrayList<>();
    if ( rows == DATA ) {
      rowAxis.addAll( rowSets );
    } else {
      List<JsonNode> keptLevels = new ArrayList<>();
      for ( int i = 0; i <= rows; i++ ) {
        keptLevels.add( spec.path( "rows" ).get( i ) );
      }
      List<Group> kept = groupByHierarchy( keptLevels, depthOf );
      List<String> parts = new ArrayList<>();
      boolean aggregate = false;
      int collapsed = -1;
      for ( int i = 0; i < rowGroups.size(); i++ ) {
        Group g = rowGroups.get( i );
        Group k = kept.stream().filter( x -> x.hierarchy.equals( g.hierarchy ) ).findFirst().orElse( null );
        String shown = "[__r" + i + "]";
        if ( k == null ) {
          collapsed = collapsed < 0 ? i : collapsed;
          if ( filtered( counted, g.hierarchy ) || !meta.hasAll.getOrDefault( g.hierarchy, false ) ) {
            withs.add( "SET " + shown + " AS " + rowSets.get( i ) );
            parts.add( shown );
            aggregate = true;
          } else {
            parts.add( top( g.hierarchy, meta ) );
          }
          rowAxis.add( top( g.hierarchy, meta ) );
          continue;
        }
        String deepest = text( g.deepest, "level" );
        int keptDepth = depthOf.applyAsInt( text( k.deepest, "level" ) );
        if ( keptDepth >= depthOf.applyAsInt( deepest ) ) {
          rowAxis.add( rowSets.get( i ) );
        } else if ( counted.stream().noneMatch( f -> g.hierarchy.equals( text( f, "hierarchy" ) ) && depthOf.applyAsInt( text( f, "level" ) ) > keptDepth ) ) {
          rowAxis.add( sets.axis( k ) );
        } else {
          withs.add( "SET " + shown + " AS " + rowSets.get( i ) );
          parts.add( "Intersect(Descendants(" + g.hierarchy + ".CurrentMember, " + deepest + "), " + shown + ")" );
          aggregate = true;
          rowAxis.add( "Generate(" + shown + ", {Ancestor(" + g.hierarchy + ".CurrentMember, " + text( k.deepest, "level" ) + ")})" );
        }
      }
      if ( aggregate ) {
        String host = collapsed >= 0 ? rowGroups.get( collapsed ).hierarchy : null;
        for ( Map.Entry<String, Boolean> h : meta.hasAll.entrySet() ) {
          if ( host == null && h.getValue() && !onAxes.contains( h.getKey() ) && !filtered( counted, h.getKey() ) ) {
            host = h.getKey();
          }
        }
        if ( host == null ) {
          return null;
        }
        String member = host + "." + bracket( ROW_TOTAL );
        if ( collapsed >= 0 ) {
          rowAxis.set( collapsed, "{" + member + "}" );
        } else {
          parts.add( top( host, meta ) );
          rowAxis.add( "{" + member + "}" );
        }
        withs.add( "MEMBER " + member + " AS Aggregate(" + crossJoin( parts ) + "), SOLVE_ORDER = -10" );
      }
    }

    // ----- columns -----
    List<String> names = new ArrayList<>();
    for ( JsonNode m : measures ) {
      String[] of = averageOf( m, meta );
      if ( of != null ) {
        withs.add( "MEMBER " + totalName( m, meta ) + " AS IIf(IsEmpty(" + of[ 1 ] + ") OR " + of[ 1 ] + " = 0, NULL, " + of[ 0 ] + " / " + of[ 1 ] + ")" );
      }
      names.add( totalName( m, meta ) );
    }
    String measureSet = "{" + String.join( ", ", names ) + "}";
    List<String> columnSets = new ArrayList<>();
    if ( rows != DATA ) {
      List<String> all = new ArrayList<>( colSets );
      all.add( measureSet );
      columnSets.add( crossJoin( all ) );
    }
    if ( colTotals ) {
      List<String> tuple = new ArrayList<>();
      List<String> parts = new ArrayList<>();
      boolean aggregate = false;
      for ( int i = 0; i < colGroups.size(); i++ ) {
        String h = colGroups.get( i ).hierarchy;
        boolean own = filtered( counted, h ) || !meta.hasAll.getOrDefault( h, false );
        aggregate |= own;
        tuple.add( top( h, meta ) );
        parts.add( own ? colSets.get( i ) : top( h, meta ) );
      }
      if ( aggregate ) {
        String member = colGroups.get( 0 ).hierarchy + "." + bracket( COL_TOTAL );
        withs.add( "SET [__cols] AS " + crossJoin( parts ) );
        withs.add( "MEMBER " + member + " AS Aggregate([__cols]), SOLVE_ORDER = -11" );
        tuple.set( 0, "{" + member + "}" );
      }
      tuple.add( measureSet );
      columnSets.add( crossJoin( tuple ) );
    }
    String columns = columnSets.size() > 1 ? "{" + String.join( ", ", columnSets ) + "}" : columnSets.get( 0 );

    String where = sets.slicer();
    withs.addAll( 0, sets.definitions );
    String ne = showEmpty ? "" : "NON EMPTY ";
    return ( withs.isEmpty() ? "" : "WITH\n  " + String.join( "\n  ", withs ) + "\n" ) + "SELECT\n  " + ne + columns + " ON COLUMNS"
      + ( rowAxis.isEmpty() ? "" : ",\n  " + ne + crossJoin( rowAxis ) + " ON ROWS" ) + "\nFROM " + bracket( cube ) + where;
  }
}
