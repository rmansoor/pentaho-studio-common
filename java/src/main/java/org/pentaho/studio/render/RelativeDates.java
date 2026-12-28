/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.pentaho.studio.util.Json;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * "Relative to today" filters in a saved analysis (CWBA-407). The browser writes the dates into the saved query, so a
 * schedule kept sending the periods of the day the file was saved. Here a run finds those dates, by the filter's own
 * definition, and puts in the ones for the day it runs. Files saved before this have the definition too, in their
 * filters; newer ones also carry it beside the query ({@code exec.dates}), where a dashboard's snapshot needs it.
 *
 * <p>A filter with an "as of" date counts from that date and is left alone.</p>
 */
public final class RelativeDates {
  /** In {@code exec}: the date (yyyy-MM-dd) a run counts back from, for a plugin that runs another one's document. */
  public static final String RUN_DATE = "runDate";

  private static final String[] MONTHS = { "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" };
  private static final String[] MONTHS_LONG = { "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" };
  private static final String[] TOKENS = { "yyyy", "MMMM", "MMM", "yy", "MM", "dd", "q", "M", "d" };

  private RelativeDates() {
  }

  /** One date filter as a run uses it. */
  public static final class Period {
    /** The filter's text in the file, e.g. "Month: last 3". */
    public final String text;
    /** Its periods as an MDX set; null when the query's dates couldn't be found. */
    public final String set;
    /** The period it counts back from, e.g. "2026 QTR4 Dec"; null with {@link #set}. */
    public final String end;

    Period( String text, String set, String end ) {
      this.text = text;
      this.set = set;
      this.end = end;
    }
  }

  /** A file's query with its date filters worked out. */
  public static final class Run {
    public final JsonNode exec;
    public final List<Period> periods;

    Run( JsonNode exec, List<Period> periods ) {
      this.exec = exec;
      this.periods = periods;
    }
  }

  /** The date filters of a document. */
  public static List<JsonNode> of( JsonNode file ) {
    JsonNode saved = file.path( "exec" ).path( "dates" );
    List<JsonNode> out = new ArrayList<>();
    for ( JsonNode f : saved.isArray() ? saved : file.path( "filters" ) ) {
      if ( "relativeDate".equals( Json.text( f, "kind", "" ) ) && !Json.text( f, "hierarchy", "" ).isEmpty() ) {
        out.add( f );
      }
    }
    return out;
  }

  /** The date another plugin asked this document to count back from, else {@code otherwise}. */
  public static LocalDate runDate( JsonNode file, LocalDate otherwise ) {
    LocalDate d = date( Json.text( file.path( "exec" ), RUN_DATE, "" ) );
    return d == null ? otherwise : d;
  }

  /**
   * The document's {@code exec} with every date filter counting back from {@code today}. With null the dates stay as
   * saved (an export from the screen shows what its viewer sees), and the periods are the saved ones.
   */
  public static Run run( JsonNode file, LocalDate today ) {
    JsonNode exec = file.path( "exec" );
    List<JsonNode> dates = of( file );
    List<Period> periods = new ArrayList<>();
    if ( dates.isEmpty() || !exec.isObject() ) {
      return new Run( exec, periods );
    }
    ObjectNode out = exec.deepCopy();
    List<ObjectNode> holders = new ArrayList<>( List.of( out ) );
    out.path( "totals" ).forEach( q -> holders.add( (ObjectNode) q ) );
    List<String> fixed = new ArrayList<>();
    for ( JsonNode f : dates ) {
      LocalDate asOf = date( Json.text( f, "asOf", "" ) );
      if ( asOf != null ) {
        fixed.add( set( f, asOf ) );
      }
    }
    for ( JsonNode f : dates ) {
      LocalDate asOf = date( Json.text( f, "asOf", "" ) );
      if ( asOf != null ) {
        periods.add( new Period( describe( f ), set( f, asOf ), end( format( Json.text( f, "dateFormat", "" ), asOf ) ) ) );
        continue;
      }
      Pattern saved = savedSet( f );
      String found = null;
      String end = null;
      for ( ObjectNode holder : holders ) {
        for ( String key : new String[] { "mdx", "totalsMdx" } ) {
          String mdx = Json.text( holder, key, null );
          if ( mdx == null ) {
            continue;
          }
          Matcher m = saved.matcher( mdx );
          StringBuilder sb = new StringBuilder();
          while ( m.find() ) {
            String now = m.group();
            if ( !fixed.contains( now ) ) {
              String period = today == null ? m.group( 1 ) : format( Json.text( f, "dateFormat", "" ), today );
              now = set( f, period );
              found = now;
              end = end( period );
            }
            m.appendReplacement( sb, Matcher.quoteReplacement( now ) );
          }
          holder.put( key, m.appendTail( sb ).toString() );
        }
      }
      periods.add( new Period( describe( f ), found, end ) );
    }
    return new Run( out, periods );
  }

  /** "Month: last 3", as describeFilter in describe.ts writes it. */
  public static String describe( JsonNode f ) {
    String asOf = Json.text( f, "asOf", "" );
    double n = f.path( "count" ).asDouble();
    return Json.text( f, "caption", "" ) + ": last " + ( n == Math.rint( n ) ? String.valueOf( (long) n ) : String.valueOf( n ) )
      + ( f.path( "includeCurrent" ).asBoolean( false ) ? "" : " before current" ) + ( asOf.isEmpty() ? "" : " as of " + asOf );
  }

  /** The last N periods ending at the one that holds {@code ref} (relativeDateSet in mdx.ts). */
  public static String set( JsonNode f, LocalDate ref ) {
    return set( f, format( Json.text( f, "dateFormat", "" ), ref ) );
  }

  private static String set( JsonNode f, String period ) {
    String cur = Json.text( f, "hierarchy", "" ) + "." + period;
    long n = count( f );
    return f.path( "includeCurrent" ).asBoolean( false ) ? "{" + cur + ".Lag(" + ( n - 1 ) + ") : " + cur + "}" : "{" + cur + ".Lag(" + n + ") : " + cur + ".Lag(1)}";
  }

  private static long count( JsonNode f ) {
    return Math.max( 1, (long) Math.floor( f.path( "count" ).asDouble() ) );
  }

  /** The set this filter wrote on any day; group 1 is the period it counted back from. */
  private static Pattern savedSet( JsonNode f ) {
    String h = Pattern.quote( Json.text( f, "hierarchy", "" ) + "." );
    String cur = h + "(" + anyDate( Json.text( f, "dateFormat", "" ) ) + ")";
    long n = count( f );
    return Pattern.compile( f.path( "includeCurrent" ).asBoolean( false ) ? "\\{" + cur + "\\.Lag\\(" + ( n - 1 ) + "\\) : " + h + "\\1\\}"
      : "\\{" + cur + "\\.Lag\\(" + n + "\\) : " + h + "\\1\\.Lag\\(1\\)\\}" );
  }

  /** "[2026].[QTR4].[Dec]" as "2026 QTR4 Dec". */
  private static String end( String period ) {
    return period.replaceAll( "^\\[|\\]$", "" ).replace( "].[", " " );
  }

  private static LocalDate date( String iso ) {
    try {
      return iso == null || iso.isEmpty() ? null : LocalDate.parse( iso );
    } catch ( DateTimeException e ) {
      return null; // a bad date counts from today
    }
  }

  // ------------------------------------------------------------------ AnalyzerDateFormat patterns

  private interface Part {
    void literal( String s );

    void token( String t );
  }

  private static void parse( String pattern, Part part ) {
    int i = 0;
    while ( i < pattern.length() ) {
      if ( pattern.charAt( i ) == '\'' ) {
        int j = pattern.indexOf( '\'', i + 1 );
        part.literal( j < 0 ? pattern.substring( i + 1 ) : pattern.substring( i + 1, j ) );
        i = j < 0 ? pattern.length() : j + 1;
        continue;
      }
      String tok = null;
      for ( String t : TOKENS ) {
        if ( pattern.startsWith( t, i ) ) {
          tok = t;
          break;
        }
      }
      if ( tok == null ) {
        part.literal( String.valueOf( pattern.charAt( i++ ) ) );
      } else {
        part.token( tok );
        i += tok.length();
      }
    }
  }

  /** A date in a cube's AnalyzerDateFormat (formatDatePattern in mdx.ts): yyyy yy q MMMM MMM MM M dd d, 'quoted' text. */
  public static String format( String pattern, LocalDate d ) {
    StringBuilder out = new StringBuilder();
    int m = d.getMonthValue();
    parse( pattern, new Part() {
      @Override
      public void literal( String s ) {
        out.append( s );
      }

      @Override
      public void token( String t ) {
        out.append( switch ( t ) {
          case "yyyy" -> String.valueOf( d.getYear() );
          case "yy" -> String.format( Locale.ROOT, "%02d", d.getYear() % 100 );
          case "q" -> String.valueOf( ( m - 1 ) / 3 + 1 );
          case "MMMM" -> MONTHS_LONG[ m - 1 ];
          case "MMM" -> MONTHS[ m - 1 ];
          case "MM" -> String.format( Locale.ROOT, "%02d", m );
          case "M" -> String.valueOf( m );
          case "dd" -> String.format( Locale.ROOT, "%02d", d.getDayOfMonth() );
          default -> String.valueOf( d.getDayOfMonth() );
        } );
      }
    } );
    return out.toString();
  }

  /** A regular expression for every date the pattern can write. */
  private static String anyDate( String pattern ) {
    StringBuilder out = new StringBuilder();
    parse( pattern, new Part() {
      @Override
      public void literal( String s ) {
        out.append( Pattern.quote( s ) );
      }

      @Override
      public void token( String t ) {
        out.append( switch ( t ) {
          case "yyyy" -> "\\d{4}";
          case "q" -> "[1-4]";
          case "MMMM" -> "(?:" + String.join( "|", MONTHS_LONG ) + ")";
          case "MMM" -> "(?:" + String.join( "|", MONTHS ) + ")";
          case "M", "d" -> "\\d{1,2}";
          default -> "\\d{2}";
        } );
      }
    } );
    return out.toString();
  }
}
