/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.sql;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The SQL safety checks every Studio plugin applies to SQL an author writes (CWBA-334): Studio Reporting's report
 * queries (QueryGuard, CWBA-104) and Studio Models' schema SQL (SqlGuard). One copy, so a fix to the deny-list reaches
 * every plugin at once.
 * <ul>
 *   <li>one statement: no {@code ;} outside strings and quoted names, and no comments that could hide a second one;</li>
 *   <li>nothing that writes or calls procedures (insert, update, delete, merge, create, drop, call, exec, into …);</li>
 *   <li>no database functions that read or write server files or run commands ({@link #FILE_FUNCTIONS}), quoted,
 *   bracketed or schema-qualified too;</li>
 *   <li>where a statement is required, a SELECT (or WITH … SELECT).</li>
 * </ul>
 * <p>The SQL is read by one scanner ({@link #scan}) that refuses what databases read differently, so the checker can't
 * disagree with the database about where a string ends and miss a function "inside a string" (reviews of
 * studio-reporting #57 and studio-models #1).</p>
 * <p>A deny-list over the text is a safeguard, not the security boundary: <b>the connection's database account
 * is</b>. Approve only connections whose account is read-only; Studio also opens them read-only ({@link ReadOnlyJdbc}).</p>
 */
public final class SqlRules {

  /** The longest SQL text checked. */
  public static final int MAX_SQL = 20_000;

  /** Writes that can hide inside a SELECT / WITH statement (CTE DML, SELECT INTO, procedure calls). */
  public static final Pattern WRITES = Pattern.compile(
    "\\b(insert|update|delete|merge|upsert|create|alter|drop|truncate|grant|revoke|call|exec|execute|copy|into|lock)\\b",
    Pattern.CASE_INSENSITIVE );

  /**
   * Database functions that read or write server files, or run commands, even inside a SELECT: H2 FILE_READ /
   * FILE_WRITE / CSVREAD / CSVWRITE / LINK_SCHEMA, HSQLDB and MySQL LOAD_FILE, PostgreSQL PG_READ_FILE /
   * PG_READ_BINARY_FILE / PG_LS_DIR / LO_IMPORT / LO_EXPORT, Oracle DBMS_JAVA / UTL_FILE, SQL Server XP_CMDSHELL /
   * OPENROWSET. Matched as identifiers followed by "(" or "." (quoted, bracketed or schema-qualified too).
   */
  public static final Pattern FILE_FUNCTIONS = Pattern.compile(
    "(?<![A-Za-z0-9_$])(file_read|file_write|csvread|csvwrite|link_schema|load_file|pg_read_file|pg_read_binary_file|pg_ls_dir|lo_import"
      + "|lo_export|dbms_java|utl_file|xp_cmdshell|openrowset)\\s*(\\.|\\()", Pattern.CASE_INSENSITIVE );

  private SqlRules() {
  }

  /** SQL the rules refuse; the message says why, for the author. */
  public static final class Refused extends IllegalArgumentException {
    private static final long serialVersionUID = 1L;

    public Refused( String message ) {
      super( message );
    }
  }

  /**
   * The SQL as two texts: {@code code}, with the contents of string literals and quoted names blanked (to look for
   * separators, comments and keywords); and {@code calls}, with string literals blanked but the text of quoted names
   * kept, without their quotes (to look for function names).
   */
  public record Scanned( String code, String calls ) {
  }

  /**
   * What is wrong with one SQL text, or null when it passes.
   *
   * @param sql    the text; null or blank passes (callers report a missing query their own way)
   * @param select whether it must be a SELECT (or WITH … SELECT): a query or view, not an expression
   * @param what   the SQL as the author knows it, for messages: "report queries", "the model's SQL"
   */
  public static String problem( String sql, boolean select, String what ) {
    if ( sql == null || sql.isBlank() ) {
      return null;
    }
    if ( sql.length() > MAX_SQL ) {
      return "The SQL is too long.";
    }
    Scanned s;
    try {
      s = scan( sql, what );
    } catch ( Refused r ) {
      return r.getMessage();
    }
    String code = s.code().trim();
    if ( code.contains( ";" ) ) {
      return "One statement only: remove the ';'.";
    }
    if ( code.contains( "--" ) || code.contains( "/*" ) || code.contains( "#" ) ) {
      return "Comments aren't allowed in " + what + ".";
    }
    String lower = code.toLowerCase( Locale.ROOT );
    if ( select && !( lower.startsWith( "select" ) || lower.startsWith( "with" ) && lower.contains( "select" ) ) ) {
      return "Only a SELECT (or WITH … SELECT) is allowed in " + what + ".";
    }
    // quoted names can't hide a function ("FILE_READ"(, `load_file`(, [xp_cmdshell]( ): their text is kept in calls
    Matcher f = FILE_FUNCTIONS.matcher( s.calls() );
    if ( f.find() ) {
      return f.group( 1 ).toUpperCase( Locale.ROOT ) + " isn't allowed: it reads or writes files or runs commands on the server.";
    }
    Matcher w = WRITES.matcher( code );
    if ( w.find() ) {
      return "'" + w.group( 1 ) + "' isn't allowed in " + what + ": it only reads data.";
    }
    return null;
  }

  /** {@link #problem}, thrown. */
  public static void check( String sql, boolean select, String what ) {
    String p = problem( sql, select, what );
    if ( p != null ) {
      throw new Refused( p );
    }
  }

  /**
   * Reads the SQL the way every database does, and refuses what databases read differently:
   * <ul>
   *   <li>backslashes anywhere: MySQL (default sql_mode) and PostgreSQL E'' strings take \' as a quote inside a
   *   string, so a string could end where the checker doesn't see it end;</li>
   *   <li>E'…' and U&amp;'…' strings, and dollar quoting ($$…$$, $tag$…$tag$) outside strings (PostgreSQL); a
   *   {@code ${name}} report placeholder isn't dollar quoting;</li>
   *   <li>a quote or ';' inside a [...] or `...` name: those are names in SQL Server and MySQL, but in PostgreSQL, H2
   *   and HSQLDB [ is an array subscript and ' inside it starts a string.</li>
   * </ul>
   * Otherwise only a doubled quote escapes one: '…' is a string; "…", `…` and […] are each one token.
   *
   * @throws Refused with the reason
   */
  public static Scanned scan( String sql, String what ) {
    if ( sql.indexOf( '\\' ) >= 0 ) {
      throw new Refused( "Backslashes aren't allowed in " + what + ": databases disagree about what they escape." );
    }
    StringBuilder code = new StringBuilder();
    StringBuilder calls = new StringBuilder();
    int n = sql.length();
    for ( int i = 0; i < n; i++ ) {
      char c = sql.charAt( i );
      if ( c == '\'' ) {
        if ( prefixed( sql, i ) ) {
          throw new Refused( "E'…' and U&'…' strings aren't allowed in " + what + "; use '…' with '' for a quote." );
        }
        int end = closing( sql, i + 1, '\'', null );
        code.append( "''" );
        calls.append( "''" );
        i = end;
      } else if ( c == '"' || c == '`' || c == '[' ) {
        char close = c == '[' ? ']' : c;
        StringBuilder name = new StringBuilder();
        int end = closing( sql, i + 1, close, name );
        if ( c != '"' && ( name.indexOf( "'" ) >= 0 || name.indexOf( "\"" ) >= 0 || name.indexOf( ";" ) >= 0 ) ) {
          throw new Refused( "A quote or ';' inside a " + c + "…" + close + " name isn't allowed in " + what
            + ": databases disagree about where it ends." );
        }
        code.append( c ).append( close );
        calls.append( name );
        i = end;
      } else if ( c == '$' && dollarQuote( sql, i ) ) {
        throw new Refused( "Dollar-quoted strings ($$…$$) aren't allowed in " + what + "; use '…' with '' for a quote." );
      } else {
        code.append( c );
        calls.append( c );
      }
    }
    return new Scanned( code.toString(), calls.toString() );
  }

  /** The index of the quote closing a token that starts at {@code from}; a doubled quote is part of the token. */
  private static int closing( String sql, int from, char close, StringBuilder content ) {
    int n = sql.length();
    int i = from;
    while ( true ) {
      if ( i >= n ) {
        throw new Refused( "Unclosed quote in the SQL." );
      }
      char d = sql.charAt( i );
      if ( d == close ) {
        // '' "" `` and ]] (SQL Server) escape the closing quote inside the token
        if ( i + 1 < n && sql.charAt( i + 1 ) == close ) {
          if ( content != null ) {
            content.append( d );
          }
          i += 2;
          continue;
        }
        return i;
      }
      if ( content != null ) {
        content.append( d );
      }
      i++;
    }
  }

  /** Whether the quote at i opens an E'...' or U&'...' string (the prefix not part of a longer name). */
  private static boolean prefixed( String q, int i ) {
    int p = i - 1;
    if ( p >= 0 && ( q.charAt( p ) == 'e' || q.charAt( p ) == 'E' ) ) {
      return p == 0 || !wordChar( q.charAt( p - 1 ) );
    }
    if ( p >= 1 && q.charAt( p ) == '&' && ( q.charAt( p - 1 ) == 'u' || q.charAt( p - 1 ) == 'U' ) ) {
      return p == 1 || !wordChar( q.charAt( p - 2 ) );
    }
    return false;
  }

  /** $$ or $tag$ at i (a ${name} placeholder isn't one). */
  private static boolean dollarQuote( String q, int i ) {
    int j = i + 1;
    while ( j < q.length() && ( Character.isLetterOrDigit( q.charAt( j ) ) || q.charAt( j ) == '_' ) ) {
      j++;
    }
    return j < q.length() && q.charAt( j ) == '$' && ( j == i + 1 || !Character.isDigit( q.charAt( i + 1 ) ) );
  }

  private static boolean wordChar( char c ) {
    return Character.isLetterOrDigit( c ) || c == '_' || c == '$';
  }
}
