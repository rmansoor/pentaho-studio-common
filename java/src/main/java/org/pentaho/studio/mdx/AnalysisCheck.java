/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.JsonNode;
import org.pentaho.studio.render.RelativeDates;
import org.pentaho.studio.util.Json;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The checks an analysis's definition must pass before {@link MdxBuilder} writes it into a query. The definition comes
 * from a file that others may have written: a dashboard's own chart (CWBA-350) or a saved analysis (CWBA-427).
 */
public final class AnalysisCheck {
  private AnalysisCheck() {
  }

  /** How large a definition may be: levels on an axis, measures, filters, values in a filter, characters in a formula. */
  public record Limits( int levels, int measures, int filters, int values, int expression ) {
    /** A chart built in a dashboard. */
    public static final Limits CHART = new Limits( 10, 20, 30, 1000, 2000 );
    /** A saved analysis (CWBA-446): the screen has no limits, so these are only far above what anyone builds. */
    public static final Limits SAVED = new Limits( 100, 200, 200, 50_000, 20_000 );
  }

  public static final Set<String> MEASURE_KINDS = Set.of( "base", "calc", "pctOf", "rank", "runningSum", "pctRunningSum", "trend" );
  public static final Pattern ID = Pattern.compile( "[\\w-]{1,64}" );
  private static final Pattern DATE = Pattern.compile( "\\d{4}-\\d{2}-\\d{2}" );
  private static final Pattern NAME_CHAIN = Pattern.compile( "\\[(?:[^\\]]|\\]\\])*\\](?:\\.\\[(?:[^\\]]|\\]\\])*\\])*" );
  public static final Set<String> SORTS = Set.of( "ASC", "DESC" );
  public static final Set<String> FORMAT_CATEGORIES = Set.of( "default", "number", "currency", "percent" );
  public static final Set<String> TREND_TYPES = Set.of( "prev", "delta", "pctChange", "avg", "sum" );
  public static final Set<String> FILTER_KINDS = Set.of( "members", "captions", "topN", "measure", "contains", "lastN", "relativeDate" );
  public static final Set<String> OPS = Set.of( "GT", "GTE", "LT", "LTE", "EQ", "NEQ", "BETWEEN" );
  public static final int MAX_VALUES = 1000;
  public static final int MAX_TEXT = 500;
  public static final int MAX_COUNT = 100_000;
  /** Largest number written into a query: below it, JavaScript and Java write the same digits. */
  public static final double MAX_NUMBER = 1e15;

  /**
   * Checks a chart's fields against the cube; throws with the first thing it doesn't accept. Everything the query
   * builder writes into MDX comes through here: names must be the cube's own, enumerations must be known words,
   * numbers must be numbers in range, and a calculated measure's formula must be a single expression
   * ({@link MdxFormula}). Free text that is quoted into the query (captions, search text) can't hold a comment
   * marker, since the server's parameter markers look like comments.
   */
  public static void check( JsonNode spec, CubeModel cube ) throws InvalidSpec {
    check( spec, cube, Limits.CHART );
  }

  public static void check( JsonNode spec, CubeModel cube, Limits max ) throws InvalidSpec {
    for ( String axis : new String[] { "rows", "columns" } ) {
      JsonNode list = spec.path( axis );
      if ( !list.isArray() || list.size() > max.levels() ) {
        throw new InvalidSpec( "There can be at most " + max.levels() + " levels on its " + axis + "." );
      }
      for ( JsonNode l : list ) {
        level( Json.text( l, "level", "" ), Json.text( l, "hierarchy", "" ), cube );
        oneOf( l.path( "sort" ), SORTS, "A level's sort" );
        text( l.path( "caption" ), "A level's caption" );
      }
    }
    JsonNode measures = spec.path( "measures" );
    if ( !measures.isArray() || measures.size() == 0 || measures.size() > max.measures() ) {
      throw new InvalidSpec( "There can be one to " + max.measures() + " measures." );
    }
    Set<String> ids = new HashSet<>();
    for ( JsonNode m : measures ) {
      measure( m, cube, ids, max );
    }
    JsonNode filters = spec.path( "filters" );
    if ( !filters.isArray() || filters.size() > max.filters() ) {
      throw new InvalidSpec( "There can be at most " + max.filters() + " filters." );
    }
    ids.clear();
    for ( JsonNode f : filters ) {
      filter( f, cube, ids, max );
    }
    JsonNode options = spec.path( "options" );
    for ( String flag : new String[] { "showEmpty", "grandTotalRows", "grandTotalCols" } ) {
      if ( !options.path( flag ).isMissingNode() && !options.path( flag ).isNull() && !options.path( flag ).isBoolean() ) {
        throw new InvalidSpec( "The chart's option " + flag + " must be on or off." );
      }
    }
  }

  private static void measure( JsonNode m, CubeModel cube, Set<String> ids, Limits max ) throws InvalidSpec {
    String id = Json.text( m, "id", "" );
    if ( !ID.matcher( id ).matches() || !ids.add( id ) ) {
      throw new InvalidSpec( "Each measure needs its own short id of letters, digits, - and _." );
    }
    String kind = Json.text( m, "kind", "" );
    if ( !MEASURE_KINDS.contains( kind ) ) {
      throw new InvalidSpec( "Unknown measure kind " + clip( kind ) + "." );
    }
    text( m.path( "caption" ), "A measure's caption" );
    String base = Json.text( m, "base", "" );
    if ( ( "base".equals( kind ) || !base.isEmpty() ) && !cube.measures.contains( base ) ) {
      throw new InvalidSpec( "The measure " + clip( base ) + " isn't one of this cube's." );
    }
    oneOf( m.path( "sort" ), SORTS, "A measure's sort" );
    if ( "calc".equals( kind ) ) {
      JsonNode e = m.path( "expression" );
      if ( !e.isTextual() ) {
        throw new InvalidSpec( "Calculated measure " + clip( Json.text( m, "caption", id ) ) + " has no formula." );
      }
      MdxFormula.check( e.asText(), max.expression() );
    }
    if ( "trend".equals( kind ) ) {
      JsonNode t = m.path( "trend" );
      if ( !t.isObject() ) {
        throw new InvalidSpec( "Trend measure " + clip( Json.text( m, "caption", id ) ) + " isn't set up." );
      }
      level( Json.text( t, "level", "" ), Json.text( t, "hierarchy", "" ), cube );
      if ( !t.path( "type" ).isTextual() || !TREND_TYPES.contains( t.path( "type" ).asText() ) ) {
        throw new InvalidSpec( "Unknown trend type " + clip( t.path( "type" ).asText( "" ) ) + "." );
      }
      count( t.path( "periods" ), "A trend's periods" );
    }
    JsonNode fmt = m.path( "format" );
    if ( fmt.isObject() ) {
      oneOf( fmt.path( "category" ), FORMAT_CATEGORIES, "A number format's category" );
      if ( !fmt.path( "decimals" ).isMissingNode() && !( fmt.path( "decimals" ).isInt() && fmt.path( "decimals" ).asInt() >= 0 && fmt.path( "decimals" ).asInt() <= 10 ) ) {
        throw new InvalidSpec( "A number format has 0 to 10 decimals." );
      }
      text( fmt.path( "currencySymbol" ), "A currency symbol" );
      if ( fmt.path( "currencySymbol" ).asText( "" ).length() > 8 ) {
        throw new InvalidSpec( "A currency symbol is at most 8 characters." );
      }
    }
  }

  private static void filter( JsonNode f, CubeModel cube, Set<String> ids, Limits max ) throws InvalidSpec {
    String id = Json.text( f, "id", "" );
    if ( !ID.matcher( id ).matches() || !ids.add( id ) ) {
      throw new InvalidSpec( "Each filter needs its own short id of letters, digits, - and _." );
    }
    String kind = Json.text( f, "kind", "" );
    if ( !FILTER_KINDS.contains( kind ) ) {
      throw new InvalidSpec( "Unknown filter kind " + clip( kind ) + "." );
    }
    String level = Json.text( f, "level", "" );
    level( level, Json.text( f, "hierarchy", "" ), cube );
    text( f.path( "caption" ), "A filter's caption" );
    switch ( kind ) {
      case "members":
        oneOf( f.path( "mode" ), Set.of( "include", "exclude" ), "A filter's mode", true );
        JsonNode members = f.path( "members" );
        if ( !members.isArray() || members.size() > max.values() ) {
          throw new InvalidSpec( "A filter lists at most " + max.values() + " members." );
        }
        for ( JsonNode v : members ) {
          if ( !v.path( "u" ).isTextual() && !v.path( "c" ).isTextual() ) {
            throw new InvalidSpec( "A filter member needs a name." );
          }
          text( v.path( "u" ), "A filter member" );
          text( v.path( "c" ), "A filter member" );
        }
        break;
      case "captions":
        oneOf( f.path( "mode" ), Set.of( "include", "exclude" ), "A filter's mode", true );
        JsonNode caps = f.path( "captions" );
        if ( !caps.isArray() || caps.size() > max.values() ) {
          throw new InvalidSpec( "A filter lists at most " + max.values() + " captions." );
        }
        for ( JsonNode c : caps ) {
          if ( !c.isTextual() ) {
            throw new InvalidSpec( "A filter caption must be text." );
          }
          text( c, "A filter caption" );
        }
        break;
      case "contains":
        if ( !f.path( "text" ).isTextual() ) {
          throw new InvalidSpec( "A text filter needs its text." );
        }
        text( f.path( "text" ), "A filter's text" );
        if ( !f.path( "negate" ).isMissingNode() && !f.path( "negate" ).isNull() && !f.path( "negate" ).isBoolean() ) {
          throw new InvalidSpec( "A text filter's negate must be on or off." );
        }
        break;
      case "topN":
        oneOf( f.path( "mode" ), Set.of( "top", "bottom" ), "A top/bottom filter's mode", true );
        count( f.path( "count" ), "A filter's count" );
        filterMeasure( f, cube );
        break;
      case "lastN":
        oneOf( f.path( "from" ), Set.of( "last", "first" ), "A first/last filter's direction", true );
        count( f.path( "count" ), "A filter's count" );
        filterMeasure( f, cube );
        break;
      case "measure":
        filterMeasure( f, cube );
        oneOf( f.path( "op" ), OPS, "A measure filter's comparison", true );
        JsonNode values = f.path( "values" );
        int need = "BETWEEN".equals( f.path( "op" ).asText() ) ? 2 : 1;
        if ( !values.isArray() || values.size() < need || values.size() > 2 ) {
          throw new InvalidSpec( "A measure filter needs " + need + " number" + ( need == 1 ? "" : "s" ) + "." );
        }
        for ( JsonNode v : values ) {
          number( v, "A filter value" );
        }
        break;
      default: // relativeDate
        count( f.path( "count" ), "A date filter's count" );
        if ( !f.path( "includeCurrent" ).isBoolean() ) {
          throw new InvalidSpec( "A date filter says whether it includes the current period." );
        }
        CubeModel.Level lv = cube.levels.get( level );
        String df = Json.text( f, "dateFormat", "" );
        if ( lv == null || lv.dateFormat == null || !lv.dateFormat.equals( df ) ) {
          throw new InvalidSpec( "The level " + clip( level ) + " has no such date format." );
        }
        for ( LocalDate d : new LocalDate[] { LocalDate.of( 2000, 1, 1 ), LocalDate.of( 2000, 12, 31 ) } ) {
          if ( !NAME_CHAIN.matcher( RelativeDates.format( df, d ) ).matches() ) {
            throw new InvalidSpec( "The level " + clip( level ) + "'s date format doesn't name members." );
          }
        }
        JsonNode asOf = f.path( "asOf" );
        if ( !asOf.isMissingNode() && !asOf.isNull() && !asOf.isTextual() ) {
          throw new InvalidSpec( "A date filter's as-of date is written yyyy-mm-dd." );
        }
        if ( asOf.isTextual() && !asOf.asText().isEmpty() ) {
          try {
            if ( !DATE.matcher( asOf.asText() ).matches() ) {
              throw new java.time.format.DateTimeParseException( "format", asOf.asText(), 0 );
            }
            LocalDate.parse( asOf.asText() );
          } catch ( java.time.format.DateTimeParseException e ) {
            throw new InvalidSpec( "A date filter's as-of date is written yyyy-mm-dd." );
          }
        }
        break;
    }
  }

  private static void filterMeasure( JsonNode f, CubeModel cube ) throws InvalidSpec {
    String measure = Json.text( f, "measure", "" );
    if ( !cube.measures.contains( measure ) ) {
      throw new InvalidSpec( "The filter's measure " + clip( measure ) + " isn't one of this cube's." );
    }
  }

  private static void oneOf( JsonNode v, Set<String> allowed, String what ) throws InvalidSpec {
    oneOf( v, allowed, what, false );
  }

  /** A word from a fixed list; an absent value is fine unless {@code required}. */
  public static void oneOf( JsonNode v, Set<String> allowed, String what, boolean required ) throws InvalidSpec {
    if ( v.isMissingNode() || v.isNull() ) {
      if ( required ) {
        throw new InvalidSpec( what + " is missing." );
      }
      return;
    }
    if ( !v.isTextual() || !allowed.contains( v.asText() ) ) {
      throw new InvalidSpec( what + " must be one of " + String.join( ", ", new java.util.TreeSet<>( allowed ) ) + "." );
    }
  }

  /** Free text the query quotes: short, and with nothing that looks like a parameter marker. */
  public static void text( JsonNode v, String what ) throws InvalidSpec {
    if ( v.isMissingNode() || v.isNull() ) {
      return;
    }
    if ( !v.isTextual() ) {
      throw new InvalidSpec( what + " must be text." );
    }
    String s = v.asText();
    if ( s.length() > MAX_TEXT ) {
      throw new InvalidSpec( what + " is too long." );
    }
    if ( s.contains( "/*" ) || s.contains( "*/" ) ) {
      throw new InvalidSpec( what + " can't hold /* or */." );
    }
  }

  public static void count( JsonNode v, String what ) throws InvalidSpec {
    if ( !v.isNumber() || !Double.isFinite( v.asDouble() ) || v.asDouble() < 1 || v.asDouble() > MAX_COUNT ) {
      throw new InvalidSpec( what + " is a number from 1 to " + MAX_COUNT + "." );
    }
  }

  public static void number( JsonNode v, String what ) throws InvalidSpec {
    if ( !v.isNumber() || !Double.isFinite( v.asDouble() ) || Math.abs( v.asDouble() ) > MAX_NUMBER || v.asDouble() != 0 && Math.abs( v.asDouble() ) < 1e-6 ) {
      throw new InvalidSpec( what + " must be a number between -1e15 and 1e15." );
    }
  }

  /** A list of dashboard parameter values ({u, c}), as the query would quote them. */
  public static void paramValues( JsonNode values, String what ) throws InvalidSpec {
    if ( !values.isArray() || values.size() > MAX_VALUES ) {
      throw new InvalidSpec( what + " lists at most " + MAX_VALUES + " values." );
    }
    for ( JsonNode v : values ) {
      if ( !v.path( "u" ).isTextual() ) {
        throw new InvalidSpec( what + " has a value without a name." );
      }
      text( v.path( "u" ), what );
      text( v.path( "c" ), what );
    }
  }

  public static void level( String level, String hierarchy, CubeModel cube ) throws InvalidSpec {
    String of = cube.levelHierarchy.get( level );
    if ( of == null ) {
      throw new InvalidSpec( "The level " + clip( level ) + " isn't one of this cube's." );
    }
    if ( !of.equals( hierarchy ) ) {
      throw new InvalidSpec( "The level " + clip( level ) + " isn't in " + clip( hierarchy ) + "." );
    }
  }

  public static String clip( String s ) {
    return s.length() > 60 ? s.substring( 0, 60 ) + "…" : s;
  }
}
