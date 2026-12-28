/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import org.pentaho.studio.util.Json;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Number and conditional formats of an analysis's cells, as {@code lib/format.ts} does them (CWBA-449), in US English. */
public final class CellFormats {
  private static final Map<String, Double> SCALE = Map.of( "K", 1e3, "M", 1e6, "B", 1e9 );
  private static final Pattern DECIMALS = Pattern.compile( "\\.(\\d+)" );
  private static final Pattern CURRENCY = Pattern.compile( "^-?\\s*([$€£¥])" );
  private static final Pattern STYLED = Pattern.compile( "\\|([^|]*)\\|(.*)" );
  private static final Pattern STYLE = Pattern.compile( "\\s*style\\s*=\\s*['\"]?([^'\"]*)['\"]?\\s*", Pattern.CASE_INSENSITIVE );
  private static final Pattern COLOR = Pattern.compile( "#[0-9a-f]{3,8}|[a-z]+" );
  private static final int[] GREEN = { 99, 190, 123 };
  private static final int[] YELLOW = { 255, 235, 132 };
  private static final int[] RED = { 248, 105, 107 };
  private static final int[] BLUE = { 90, 138, 198 };

  private CellFormats() {
  }

  /** A chosen or guessed number format; null stands for the default one. */
  public record Format( String category, int decimals, String symbol, String scale ) {
    public static Format of( JsonNode f ) {
      String category = Json.text( f, "category", "default" );
      return "default".equals( category ) ? null
        : new Format( category, Math.min( 10, Math.max( 0, f.path( "decimals" ).asInt( 0 ) ) ), Json.text( f, "currencySymbol", "$" ), Json.text( f, "scale", "none" ) );
    }
  }

  /** A cell's text, and the color a format of the cube gives it. */
  public record Styled( String text, String color ) {
  }

  /** Splits Mondrian's {@code |4.7%|style=green} (styledCell and plainColor). Anything but a plain color is left out. */
  public static Styled styled( String formatted ) {
    Matcher m = formatted == null ? null : STYLED.matcher( formatted );
    if ( m == null || !m.matches() ) {
      return new Styled( formatted, null );
    }
    for ( String part : m.group( 2 ).split( "\\|" ) ) {
      Matcher st = STYLE.matcher( part );
      if ( st.matches() && !st.group( 1 ).isEmpty() ) {
        String color = st.group( 1 ).trim().toLowerCase( Locale.ROOT );
        return new Styled( m.group( 1 ), COLOR.matcher( color ).matches() ? color : null );
      }
    }
    return new Styled( m.group( 1 ), null );
  }

  /** The format of a text like "$1,234.50" or "12.3%" (inferFormat). */
  public static Format infer( String sample ) {
    if ( sample == null || sample.isEmpty() ) {
      return null;
    }
    Matcher d = DECIMALS.matcher( sample );
    int decimals = d.find() ? Math.min( 10, d.group( 1 ).length() ) : 0;
    if ( sample.stripTrailing().endsWith( "%" ) ) {
      return new Format( "percent", decimals, "$", "none" );
    }
    Matcher c = CURRENCY.matcher( sample );
    return c.find() ? new Format( "currency", decimals, c.group( 1 ), "none" ) : new Format( "number", decimals, "$", "none" );
  }

  /** formatNumber */
  public static String number( double v, Format f ) {
    if ( f == null ) {
      return fixed( v, 0, v == Math.rint( v ) ? 0 : 2 );
    }
    if ( "percent".equals( f.category ) ) {
      return fixed( v * 100, f.decimals, f.decimals ) + "%";
    }
    double by = SCALE.getOrDefault( f.scale, 1.0 );
    String s = fixed( v / by, f.decimals, f.decimals ) + ( by == 1 ? "" : f.scale );
    return !"currency".equals( f.category ) ? s : v < 0 ? "-" + f.symbol + s.replaceFirst( "-", "" ) : f.symbol + s;
  }

  /** toLocaleString in US English: halves are rounded away from zero, and a negative number keeps its sign at 0. */
  private static String fixed( double v, int min, int max ) {
    BigDecimal n = BigDecimal.valueOf( Math.abs( v ) ).setScale( max, RoundingMode.HALF_UP );
    if ( min < max && n.signum() != 0 ) {
      n = n.stripTrailingZeros();
    }
    n = n.signum() == 0 ? n.setScale( min ) : n.setScale( Math.max( min, n.scale() ) );
    String[] parts = n.toPlainString().split( "\\." );
    return ( Double.doubleToRawLongBits( v ) < 0 ? "-" : "" ) + parts[ 0 ].replaceAll( "(?<=\\d)(?=(\\d{3})+$)", "," ) + ( parts.length > 1 ? "." + parts[ 1 ] : "" );
  }

  /** A number as JavaScript writes it: 150, not 150.0. */
  public static String plain( double v ) {
    double a = Math.abs( v );
    return a != 0 && ( a < 1e-6 || a >= 1e21 ) ? Double.toString( v ).replaceFirst( "\\.0E", "E" ).replace( 'E', 'e' ).replaceFirst( "e(?=\\d)", "e+" )
      : a == 0 ? "0" : BigDecimal.valueOf( v ).stripTrailingZeros().toPlainString();
  }

  /** conditionalStyle: colors, data bars and arrows, by where the value lies between the column's ends. */
  public static void style( PivotLayout.Cell cell, String kind, double min, double max ) {
    double v = cell.value;
    double t = max == min ? 0.5 : ( v - min ) / ( max - min );
    switch ( kind ) {
      case "scale-gyr" -> cell.background = three( GREEN, RED, t );
      case "scale-ryg" -> cell.background = three( RED, GREEN, t );
      case "scale-byr" -> cell.background = three( BLUE, RED, t );
      case "scale-ryb" -> cell.background = three( RED, BLUE, t );
      case "bar-red", "bar-green", "bar-blue" -> {
        cell.bar = kind.endsWith( "red" ) ? "#f2a7a7" : kind.endsWith( "green" ) ? "#a8dbb5" : "#a9c4ea";
        double lo = Math.min( 0, min );
        cell.pct = max == lo ? 0.0 : Math.max( 0, Math.min( 100, ( v - lo ) / ( max - lo ) * 100 ) );
      }
      case "arrow-gr", "arrow-rg" -> {
        cell.arrow = v > 0 ? "up" : v < 0 ? "down" : "flat";
        boolean good = cell.arrow.equals( "arrow-gr".equals( kind ) ? "up" : "down" );
        cell.arrowColor = v == 0 ? "#888" : good ? "#2e9d57" : "#d14343";
      }
      default -> {
        // no conditional format
      }
    }
  }

  private static String three( int[] low, int[] high, double t ) {
    int[] a = t < 0.5 ? low : YELLOW;
    int[] b = t < 0.5 ? YELLOW : high;
    double at = t < 0.5 ? t * 2 : ( t - 0.5 ) * 2;
    StringBuilder out = new StringBuilder( "rgb(" );
    for ( int i = 0; i < 3; i++ ) {
      out.append( i > 0 ? ", " : "" ).append( (long) Math.floor( a[ i ] + ( b[ i ] - a[ i ] ) * at + 0.5 ) );
    }
    return out.append( ')' ).toString();
  }
}
