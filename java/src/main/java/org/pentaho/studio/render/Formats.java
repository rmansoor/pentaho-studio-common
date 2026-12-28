/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import org.pentaho.studio.util.Json;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Display formatting shared by the analysis and report executors (mirrors the editors). */
public final class Formats {
  private Formats() {
  }

  /**
   * Filter description for the subtitle. {@code exec.filterParts} ([{param, text}]) lets overridden
   * parameters show their run-time values; older files only have {@code filterText}.
   */
  public static String filterText( JsonNode exec, StudioParams params ) {
    JsonNode parts = exec.path( "filterParts" );
    if ( !parts.isArray() ) {
      return Json.text( exec, "filterText", "" );
    }
    Map<String, JsonNode> defs = new HashMap<>();
    exec.path( "params" ).forEach( p -> defs.put( Json.text( p, "name", "" ), p ) );
    List<String> out = new ArrayList<>();
    for ( JsonNode part : parts ) {
      String name = Json.text( part, "param", null );
      JsonNode def = name == null ? null : defs.get( name );
      if ( def != null && params.has( name ) ) {
        List<String> caps = new ArrayList<>();
        params.effective( def ).forEach( v -> caps.add( v.c ) );
        out.add( Json.text( def, "label", name ) + ( Json.text( def, "mode", "include" ).equals( "exclude" ) ? " excludes " : ": " )
          + ( caps.isEmpty() ? "All" : String.join( ", ", caps ) ) );
      } else {
        String text = Json.text( part, "text", "" );
        if ( !text.isEmpty() ) {
          out.add( text );
        }
      }
    }
    return String.join( "; ", out );
  }

  /** Number formatting that mirrors the editor's NumberFormat (category, decimals, currency, scale). */
  public static String format( Object v, JsonNode fmt ) {
    if ( v == null ) {
      return "";
    }
    if ( !( v instanceof Number ) ) {
      String s = String.valueOf( v );
      return s.length() >= 10 && s.charAt( 4 ) == '-' && s.contains( "T00:00:00" ) ? s.substring( 0, 10 ) : s;
    }
    double d = ( (Number) v ).doubleValue();
    String cat = Json.text( fmt, "category", "default" );
    int dec = fmt.path( "decimals" ).asInt( "default".equals( cat ) ? ( d == Math.rint( d ) ? 0 : 2 ) : 0 );
    StringBuilder pattern = new StringBuilder( "#,##0" );
    if ( dec > 0 ) {
      pattern.append( '.' ).append( "0".repeat( Math.min( dec, 10 ) ) );
    }
    DecimalFormat df = new DecimalFormat( pattern.toString(), DecimalFormatSymbols.getInstance( Locale.US ) );
    if ( "percent".equals( cat ) ) {
      return df.format( d * 100 ) + "%";
    }
    String scale = Json.text( fmt, "scale", "none" );
    String suffix = "";
    switch ( scale ) {
      case "K":
        d /= 1e3;
        suffix = "K";
        break;
      case "M":
        d /= 1e6;
        suffix = "M";
        break;
      case "B":
        d /= 1e9;
        suffix = "B";
        break;
      default:
        break;
    }
    String s = df.format( BigDecimal.valueOf( d ).setScale( Math.min( dec, 10 ), RoundingMode.HALF_UP ) ) + suffix;
    if ( "currency".equals( cat ) ) {
      String sym = Json.text( fmt, "currencySymbol", "$" );
      return d < 0 ? "-" + sym + s.substring( 1 ) : sym + s;
    }
    return s;
  }
}
