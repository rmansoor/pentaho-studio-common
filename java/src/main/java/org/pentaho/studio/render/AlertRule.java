/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import org.pentaho.studio.util.Json;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * A scheduled alert: the job runs as usual but only delivers (writes output, sends email) when the
 * condition holds. Sent as job parameter {@code studioAlert}:
 * <pre>{"key": "[Measures].[Sales]", "label": "Sales", "op": "LT", "value": 10000, "scope": "any"}</pre>
 * Scopes: {@code any} (some data row), {@code all} (every data row), {@code total} (grand total row,
 * or the sum of data rows when there is none), {@code rows} (number of data rows; {@code key} unused).
 */
public final class AlertRule {
  public static final String JOB_PARAM = "studioAlert";

  public final String key;
  public final String label;
  public final String op;
  public final double value;
  public final String scope;

  private AlertRule( String key, String label, String op, double value, String scope ) {
    this.key = key;
    this.label = label;
    this.op = op;
    this.value = value;
    this.scope = scope;
  }

  /** Null when no alert was configured. */
  public static AlertRule parse( Object raw ) {
    if ( raw == null ) {
      return null;
    }
    String s = raw instanceof String[] ? ( ( (String[]) raw ).length > 0 ? ( (String[]) raw )[ 0 ] : null ) : String.valueOf( raw );
    if ( s == null || s.isBlank() ) {
      return null;
    }
    return fromJson( Json.parse( s ) );
  }

  public static AlertRule fromJson( JsonNode n ) {
    String op = Json.text( n, "op", "GT" );
    if ( !List.of( "GT", "GTE", "LT", "LTE", "EQ", "NEQ" ).contains( op ) ) {
      throw new Json.BadRequest( "Unknown alert operator " + op );
    }
    String scope = Json.text( n, "scope", "any" );
    if ( !List.of( "any", "all", "total", "rows" ).contains( scope ) ) {
      throw new Json.BadRequest( "Unknown alert scope " + scope );
    }
    if ( !n.path( "value" ).isNumber() ) {
      throw new Json.BadRequest( "Alert threshold must be a number" );
    }
    String key = Json.text( n, "key", null );
    if ( key == null && !"rows".equals( scope ) ) {
      throw new Json.BadRequest( "Alert needs a measure or column" );
    }
    return new AlertRule( key, Json.text( n, "label", key ), op, n.path( "value" ).asDouble(), scope );
  }

  /** Result of evaluating the rule against a rendered table. */
  public static final class Outcome {
    public final boolean triggered;
    public final String summary;

    Outcome( boolean triggered, String summary ) {
      this.triggered = triggered;
      this.summary = summary;
    }
  }

  public Outcome evaluate( TableData t ) {
    List<TableData.Row> data = new ArrayList<>();
    TableData.Row total = null;
    for ( TableData.Row r : t.rows ) {
      if ( r.kind == TableData.RowKind.DATA ) {
        data.add( r );
      } else if ( r.kind == TableData.RowKind.TOTAL ) {
        total = r;
      }
    }
    String cond = describe();
    if ( "rows".equals( scope ) ) {
      boolean hit = test( data.size() );
      return new Outcome( hit, cond + " — " + data.size() + " row" + ( data.size() == 1 ? "" : "s" ) );
    }
    List<Integer> cols = new ArrayList<>();
    for ( int i = 0; i < t.keys.size(); i++ ) {
      if ( key.equals( t.keys.get( i ) ) ) {
        cols.add( i );
      }
    }
    if ( cols.isEmpty() ) {
      throw new Json.BadRequest( "The alert's measure \"" + label + "\" is no longer in this document" );
    }
    if ( "total".equals( scope ) ) {
      double sum = 0;
      boolean any = false;
      for ( int c : cols ) {
        Double v = total != null ? num( total, c ) : null;
        if ( total == null ) {
          for ( TableData.Row r : data ) {
            Double x = num( r, c );
            if ( x != null ) {
              sum += x;
              any = true;
            }
          }
        } else if ( v != null ) {
          sum += v;
          any = true;
        }
      }
      boolean hit = any && test( sum );
      return new Outcome( hit, cond + " — total is " + fmt( sum ) );
    }
    List<String> matches = new ArrayList<>();
    int checked = 0;
    for ( TableData.Row r : data ) {
      for ( int c : cols ) {
        Double v = num( r, c );
        if ( v == null ) {
          continue;
        }
        checked++;
        if ( test( v ) ) {
          matches.add( rowLabel( t, r ) + " (" + fmt( v ) + ")" );
        }
      }
    }
    boolean hit = "all".equals( scope ) ? checked > 0 && matches.size() == checked : !matches.isEmpty();
    String detail = matches.isEmpty() ? "no matching rows"
      : matches.size() + " matching: " + String.join( ", ", matches.subList( 0, Math.min( 10, matches.size() ) ) )
        + ( matches.size() > 10 ? ", …" : "" );
    return new Outcome( hit, cond + " — " + detail );
  }

  private static Double num( TableData.Row r, int c ) {
    Object v = c < r.raw.size() ? r.raw.get( c ) : null;
    return v instanceof Number ? ( (Number) v ).doubleValue() : null;
  }

  private static String rowLabel( TableData t, TableData.Row r ) {
    List<String> parts = new ArrayList<>();
    if ( t.labelColumns == 0 ) {
      // reports: the first text column names the row
      for ( int i = 0; i < r.cells.size() && i < t.numeric.size(); i++ ) {
        if ( !Boolean.TRUE.equals( t.numeric.get( i ) ) && r.cells.get( i ) != null && !r.cells.get( i ).isEmpty() ) {
          return r.cells.get( i );
        }
      }
    }
    for ( int i = 0; i < Math.max( t.labelColumns, 0 ) && i < r.cells.size(); i++ ) {
      if ( r.cells.get( i ) != null && !r.cells.get( i ).isEmpty() ) {
        parts.add( r.cells.get( i ) );
      }
    }
    return parts.isEmpty() ? "row" : String.join( " / ", parts );
  }

  boolean test( double v ) {
    switch ( op ) {
      case "GT":
        return v > value;
      case "GTE":
        return v >= value;
      case "LT":
        return v < value;
      case "LTE":
        return v <= value;
      case "EQ":
        return v == value;
      default:
        return v != value;
    }
  }

  public String describe() {
    String sym = "GT".equals( op ) ? ">" : "GTE".equals( op ) ? "≥" : "LT".equals( op ) ? "<" : "LTE".equals( op ) ? "≤"
      : "EQ".equals( op ) ? "=" : "≠";
    switch ( scope ) {
      case "rows":
        return "Row count " + sym + " " + fmt( value );
      case "total":
        return "Total " + label + " " + sym + " " + fmt( value );
      case "all":
        return label + " " + sym + " " + fmt( value ) + " on every row";
      default:
        return label + " " + sym + " " + fmt( value ) + " on any row";
    }
  }

  public static String fmt( double d ) {
    return new DecimalFormat( d == Math.rint( d ) ? "#,##0" : "#,##0.##", DecimalFormatSymbols.getInstance( Locale.US ) ).format( d );
  }
}
