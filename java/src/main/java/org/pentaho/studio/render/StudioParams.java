/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.pentaho.studio.util.Json;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parameter values for a server-side run (per-schedule parameters, dashboard parameters).
 *
 * <p>Analyses: the editor saves its execution MDX with every overridable member set wrapped in a
 * marker, {@code /*@p:NAME*}{@code /<default set>/*@/p*}{@code /}, and describes each parameter in
 * {@code exec.params} ({@code name, level, hierarchy, values, allowAll}). Before running, every
 * marker is replaced by the default set or by a set built from the override values. Override values
 * are validated (unique names must belong to the parameter's hierarchy; captions are quoted), so a
 * job parameter can never inject MDX.</p>
 *
 * <p>Reports: filters in {@code exec.query.filters} carry {@code param}; an override replaces their
 * values. Filters left without values are dropped (meaning "All").</p>
 */
public final class StudioParams {
  /** Job parameter holding the JSON overrides: {"name": [{"u": "...", "c": "..."}], ...}. */
  public static final String JOB_PARAM = "studioParams";

  private static final Pattern MARKER = Pattern.compile( "/\\*@p:([\\w-]+)\\*/(.*?)/\\*@/p\\*/", Pattern.DOTALL );
  private static final Pattern NAME_PART = Pattern.compile( "\\[(?:[^\\]]|\\]\\])*\\]" );
  private static final Pattern UNIQUE_NAME = Pattern.compile( "^\\[(?:[^\\]]|\\]\\])*\\](?:\\.\\[(?:[^\\]]|\\]\\])*\\])+$" );

  /** One value: technical (unique name / raw value) and caption. */
  public static final class Value {
    public final String u;
    public final String c;

    public Value( String u, String c ) {
      this.u = u == null ? "" : u;
      this.c = c == null ? this.u : c;
    }
  }

  private final Map<String, List<Value>> values;

  private StudioParams( Map<String, List<Value>> values ) {
    this.values = values;
  }

  public static StudioParams none() {
    return new StudioParams( Collections.emptyMap() );
  }

  /** Parses the job parameter. Accepts a JSON string (what the dialogs send) or null. */
  public static StudioParams parse( Object raw ) {
    if ( raw == null ) {
      return none();
    }
    String s = raw instanceof String[] ? ( ( (String[]) raw ).length > 0 ? ( (String[]) raw )[ 0 ] : null )
      : raw instanceof Iterable ? firstOf( (Iterable<?>) raw ) : String.valueOf( raw );
    if ( s == null || s.isBlank() ) {
      return none();
    }
    JsonNode n = Json.parse( s );
    return fromJson( n );
  }

  private static String firstOf( Iterable<?> it ) {
    for ( Object o : it ) {
      return o == null ? null : String.valueOf( o );
    }
    return null;
  }

  public static StudioParams fromJson( JsonNode n ) {
    Map<String, List<Value>> out = new HashMap<>();
    if ( n != null && n.isObject() ) {
      n.fields().forEachRemaining( e -> {
        List<Value> list = new ArrayList<>();
        e.getValue().forEach( v -> list.add( v.isTextual() ? new Value( v.asText(), v.asText() )
          : new Value( Json.text( v, "u", null ), Json.text( v, "c", null ) ) ) );
        out.put( e.getKey(), list );
      } );
    }
    return new StudioParams( out );
  }

  /** The overrides as the job-parameter JSON ({"name": [{"u": "...", "c": "..."}]}); inverse of {@link #parse}. */
  public String toJson() {
    com.fasterxml.jackson.databind.node.ObjectNode o = Json.MAPPER.createObjectNode();
    values.forEach( ( k, list ) -> {
      com.fasterxml.jackson.databind.node.ArrayNode a = o.putArray( k );
      list.forEach( v -> a.addObject().put( "u", v.u ).put( "c", v.c ) );
    } );
    return o.toString();
  }

  public boolean has( String name ) {
    return values.containsKey( name );
  }

  public List<Value> get( String name ) {
    return values.get( name );
  }

  /** Values for a parameter: the override if given, else the defaults described in {@code exec.params}. */
  public List<Value> effective( JsonNode paramDef ) {
    String name = Json.text( paramDef, "name", "" );
    List<Value> o = values.get( name );
    if ( o != null && ( !o.isEmpty() || paramDef.path( "allowAll" ).asBoolean( false ) ) ) {
      return o;
    }
    List<Value> d = new ArrayList<>();
    paramDef.path( "values" ).forEach( v -> d.add( new Value( Json.text( v, "u", null ), Json.text( v, "c", null ) ) ) );
    return d;
  }

  /** A copy of these overrides plus/over another set (dashboard values first, then the schedule's). */
  public StudioParams with( Map<String, List<Value>> more ) {
    Map<String, List<Value>> m = new HashMap<>( more );
    m.putAll( values );
    return new StudioParams( m );
  }

  // ------------------------------------------------------------------ analysis (MDX)

  /** Replaces every parameter marker in {@code mdx}. Unknown markers keep their default content. */
  public String applyMdx( String mdx, JsonNode params ) {
    if ( mdx == null ) {
      return null;
    }
    Map<String, JsonNode> defs = new HashMap<>();
    if ( params != null ) {
      params.forEach( p -> defs.put( Json.text( p, "name", "" ), p ) );
    }
    Matcher m = MARKER.matcher( mdx );
    StringBuilder sb = new StringBuilder();
    while ( m.find() ) {
      String name = m.group( 1 );
      JsonNode def = defs.get( name );
      String replacement = m.group( 2 );
      if ( def != null && "number".equals( Json.text( def, "type", "" ) ) ) {
        // a what-if value in a formula (CWBA-148): a number, whatever was asked for
        replacement = number( def, values.get( name ) );
      } else if ( def != null && values.containsKey( name ) ) {
        List<Value> vals = effective( def );
        replacement = memberSet( Json.text( def, "level", "" ), Json.text( def, "hierarchy", "" ), vals );
      }
      m.appendReplacement( sb, Matcher.quoteReplacement( replacement ) );
    }
    m.appendTail( sb );
    return sb.toString();
  }

  /**
   * The MDX number for a what-if parameter (CWBA-148): the run's value when it is a number ({@code n:5} or {@code 5}),
   * else the first default, else 0; kept within the definition's {@code min} and {@code max}. Never anything but a
   * number literal, so a schedule's value can't add MDX to a formula. Negatives are bracketed.
   */
  static String number( JsonNode def, List<Value> given ) {
    Double v = given == null || given.isEmpty() ? null : parseNumber( given.get( 0 ).u );
    if ( v == null && def.path( "values" ).size() > 0 ) {
      v = parseNumber( Json.text( def.path( "values" ).get( 0 ), "u", null ) );
    }
    double n = v == null ? 0 : v;
    if ( def.path( "min" ).isNumber() ) {
      n = Math.max( n, def.path( "min" ).asDouble() );
    }
    if ( def.path( "max" ).isNumber() ) {
      n = Math.min( n, def.path( "max" ).asDouble() );
    }
    String text = n == Math.rint( n ) && Math.abs( n ) < 1e15 ? String.valueOf( (long) n ) : java.math.BigDecimal.valueOf( n ).toPlainString();
    return n < 0 ? "(" + text + ")" : text;
  }

  private static final Pattern NUMBER = Pattern.compile( "^(?:n:)?(-?\\d+(?:\\.\\d+)?)$" );

  static Double parseNumber( String u ) {
    Matcher m = u == null ? null : NUMBER.matcher( u.trim() );
    if ( m == null || !m.matches() ) {
      return null;
    }
    double d = Double.parseDouble( m.group( 1 ) );
    return Double.isFinite( d ) ? d : null;
  }

  /**
   * Set expression for parameter values on {@code level}: the members themselves when every value is a
   * unique name in {@code hierarchy}, else the level's members whose caption matches, and every member
   * of the level when there are no values ("All"). Mirrors paramSet() in the editor's mdx.ts.
   */
  public static String memberSet( String level, String hierarchy, List<Value> vals ) {
    if ( !UNIQUE_NAME.matcher( level ).matches() || !UNIQUE_NAME.matcher( hierarchy ).matches()
      && !NAME_PART.matcher( hierarchy ).matches() ) {
      throw new Json.BadRequest( "Invalid parameter definition" );
    }
    if ( vals.isEmpty() ) {
      return "{" + level + ".Members}";
    }
    boolean members = true;
    for ( Value v : vals ) {
      if ( !isMemberOf( v.u, hierarchy ) ) {
        members = false;
        break;
      }
    }
    StringBuilder sb = new StringBuilder();
    if ( members ) {
      sb.append( '{' );
      for ( int i = 0; i < vals.size(); i++ ) {
        sb.append( i > 0 ? ", " : "" ).append( vals.get( i ).u );
      }
      return sb.append( '}' ).toString();
    }
    sb.append( "Filter(" ).append( level ).append( ".Members, " );
    for ( int i = 0; i < vals.size(); i++ ) {
      sb.append( i > 0 ? " OR " : "" ).append( hierarchy ).append( ".CurrentMember.Caption = " ).append( mdxString( vals.get( i ).c ) );
    }
    return sb.append( ')' ).toString();
  }

  static boolean isMemberOf( String u, String hierarchy ) {
    return u != null && UNIQUE_NAME.matcher( u ).matches() && u.startsWith( hierarchy + "." );
  }

  static String mdxString( String s ) {
    return '"' + ( s == null ? "" : s ).replace( "\"", "\"\"" ) + '"';
  }

  /** "Region: East, West" lines for parameters that were overridden (for PDF subtitles). */
  public List<String> describe( JsonNode params ) {
    List<String> out = new ArrayList<>();
    if ( params == null ) {
      return out;
    }
    params.forEach( p -> {
      String name = Json.text( p, "name", "" );
      if ( !values.containsKey( name ) ) {
        return;
      }
      List<Value> vals = effective( p );
      List<String> caps = new ArrayList<>();
      vals.forEach( v -> caps.add( v.c ) );
      out.add( Json.text( p, "label", name ) + ": " + ( caps.isEmpty() ? "All" : String.join( ", ", caps ) ) );
    } );
    return out;
  }

  /** The overrides as plain values by name (technical values), e.g. for a report's query parameters. */
  public Map<String, List<String>> asMap() {
    Map<String, List<String>> out = new java.util.LinkedHashMap<>();
    values.forEach( ( k, v ) -> {
      List<String> vs = new java.util.ArrayList<>();
      v.forEach( x -> vs.add( x.u ) );
      out.put( k, vs );
    } );
    return out;
  }

  // ------------------------------------------------------------------ report (metadata query)

  /** Copy of a report query with overridden filter values; filters without values are dropped. */
  public JsonNode applyReport( JsonNode query ) {
    ObjectNode q = query.deepCopy();
    ArrayNode kept = Json.MAPPER.createArrayNode();
    for ( JsonNode f : q.path( "filters" ) ) {
      ObjectNode filter = (ObjectNode) f;
      String param = Json.text( filter, "param", null );
      if ( param != null && values.containsKey( param ) ) {
        ArrayNode vs = Json.MAPPER.createArrayNode();
        values.get( param ).forEach( v -> vs.add( v.c ) );
        filter.set( "values", vs );
      }
      String op = Json.text( filter, "op", "" );
      boolean nullOp = "IS_NULL".equals( op ) || "NOT_NULL".equals( op );
      if ( nullOp || filter.path( "values" ).size() > 0 ) {
        kept.add( filter );
      }
    }
    q.set( "filters", kept );
    return q;
  }
}
