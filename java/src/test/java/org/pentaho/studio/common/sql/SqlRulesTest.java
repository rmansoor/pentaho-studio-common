/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.sql;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/**
 * The contract of the shared SQL rules (CWBA-334): Studio Reporting's QueryGuard tests (review of #57) and Studio
 * Models' SqlGuard tests (reviews of #1), together.
 */
class SqlRulesTest {
  static final String WHAT = "report queries";

  static String problem( String sql ) {
    return SqlRules.problem( sql, true, WHAT );
  }

  static String refused( String sql ) {
    String p = problem( sql );
    assertNotNull( p, sql );
    return p;
  }

  // ---- functions that read or write server files or run commands (studio-reporting #57) ----

  @Test
  void eachFileFunctionIsRefused() {
    for ( String f : new String[] { "FILE_READ", "FILE_WRITE", "CSVREAD", "CSVWRITE", "LINK_SCHEMA", "LOAD_FILE", "PG_READ_FILE",
      "PG_READ_BINARY_FILE", "PG_LS_DIR", "LO_IMPORT", "LO_EXPORT", "DBMS_JAVA", "UTL_FILE", "XP_CMDSHELL", "OPENROWSET" } ) {
      assertTrue( refused( "SELECT " + f + "('/etc/passwd')" ).startsWith( f ) );
      assertTrue( refused( "select " + f.toLowerCase() + " ('/etc/passwd') from dual" ).contains( "files" ) );
    }
  }

  @Test
  void fileFunctionsHoweverTheyAreWritten() {
    for ( String q : new String[] {
      "SELECT \"FILE_READ\"('/etc/passwd')",
      "SELECT `load_file`('/etc/passwd')",
      "SELECT [xp_cmdshell]('dir')",
      "SELECT pg_catalog.pg_read_file('/etc/passwd')",
      "SELECT X FROM CSVREAD\n('/etc/passwd')",
      "SELECT UTL_FILE.FOPEN('/tmp','x','r') FROM dual",
      "SELECT DBMS_JAVA.RUNJAVA('x') FROM dual",
      "SELECT * FROM OPENROWSET('SQLNCLI', 'x', 'SELECT 1')",
      "WITH t AS (SELECT FILE_READ('/etc/passwd') AS F) SELECT * FROM t" } ) {
      assertTrue( refused( q ).contains( "files" ), q );
    }
    // an expression too (Studio Models' measure and level expressions)
    assertTrue( SqlRules.problem( "LOAD_FILE('/etc/passwd')", false, "the model's SQL" ).startsWith( "LOAD_FILE" ) );
  }

  @Test
  void functionNamesInStringsOrInsideOtherNamesAreFine() {
    assertNull( problem( "SELECT 'FILE_READ(x)' AS NOTE FROM CUSTOMERS" ) );
    assertNull( problem( "SELECT MY_FILE_READ_COUNT FROM STATS" ) );
    assertNull( problem( "SELECT CUSTOMERNAME FROM CUSTOMER_W_TER WHERE TERRITORY = ${REGION}" ) );
  }

  // ---- quoting the checker and a database could read differently ----

  @Test
  void backslashEscapesAreRefused() {
    // MySQL (default sql_mode): the checker saw SELECT ''/etc/passwd' and MySQL ran LOAD_FILE
    assertTrue( refused( "SELECT 'a\\'' , LOAD_FILE('/etc/passwd') , '' AS x" ).startsWith( "Backslash" ) );
    assertTrue( refused( "SELECT 'a\\'' , LOAD_FILE('/etc/passwd') , ''' AS x" ).startsWith( "Backslash" ) );
    // PostgreSQL E'' string
    assertTrue( refused( "SELECT E'a\\'' , pg_read_file('/etc/passwd') , '' AS x" ).startsWith( "Backslash" ) );
    for ( String q : new String[] { "SELECT 'a\\\\' AS x", "SELECT \"a\\\"b\" FROM t", "SELECT CONCAT('a', '\\'') FROM t" } ) {
      assertTrue( refused( q ).startsWith( "Backslash" ), q );
    }
  }

  @Test
  void escapeStringsAndDollarQuotingAreRefused() {
    for ( String q : new String[] { "SELECT E'abc' AS x", "SELECT e'abc' AS x", "SELECT U&'d\\0061t' AS x", "SELECT u&'x' AS x",
      "SELECT X FROM T WHERE A = E'x'" } ) {
      refused( q );
    }
    assertTrue( refused( "SELECT e'abc' AS x" ).startsWith( "E'" ) );
    assertTrue( refused( "SELECT u&'x' AS x" ).startsWith( "E'" ) );
    for ( String q : new String[] { "SELECT $$a$$ AS x", "SELECT $tag$a$tag$ AS x", "SELECT $$a'$$ , pg_read_file('/etc/passwd') , '' AS x",
      "SELECT $t$a'$t$ , pg_read_file('/etc/passwd') , '' AS x" } ) {
      assertTrue( refused( q ).startsWith( "Dollar" ), q );
    }
  }

  @Test
  void aQuoteInsideAQuotedNameCantHideAFunction() {
    // "…" is one token everywhere (a name, or a MySQL string): its text is a call when followed by (
    assertTrue( refused( "SELECT \"x'\" , LOAD_FILE('/etc/passwd') , '' AS x" ).startsWith( "LOAD_FILE" ) );
    // `…` and […] are names in MySQL and SQL Server, but [ is an array subscript in PostgreSQL, H2 and HSQLDB, where a
    // ' inside it starts a string: refused, as databases disagree where the token ends
    assertTrue( refused( "SELECT `x'` , LOAD_FILE('/etc/passwd') , '' AS x" ).startsWith( "A quote" ) );
    assertTrue( refused( "SELECT [x'] , xp_cmdshell('dir') , '' AS x" ).startsWith( "A quote" ) );
    // CWBA-334: PostgreSQL reads 'a]' as a string and runs pg_read_file; a scanner reading [...] as a name didn't see it
    assertTrue( refused( "SELECT ARRAY['a]', pg_read_file('/etc/passwd'), ']'] AS x" ).startsWith( "A quote" ) );
    assertTrue( refused( "SELECT a[1;2] FROM t" ).startsWith( "A quote or ';'" ) );
  }

  @Test
  void quotedNamesAndDoubledQuotesAreReadAsDatabasesDo() {
    assertNull( problem( "SELECT \"Order \"\"Total\"\"\" AS t, 'it''s' AS s FROM orders" ) );
    assertNull( problem( "SELECT `weird``name` FROM t" ) );
    assertNull( problem( "SELECT [my col], [a]]b] FROM [dbo].[t]" ) );
    assertNull( problem( "SELECT arr[1], arr[i + 1] FROM t" ) );
    // "type" ends in e before a quote but isn't an E'' string
    assertNull( SqlRules.problem( "CASE WHEN type='A' THEN 1 ELSE 0 END", false, WHAT ) );
    assertNull( problem( "SELECT NAME AS \"e\" FROM T WHERE CODE = 'E' AND TYPE='e'" ) );
    // $$ inside a string is text
    assertNull( problem( "SELECT TYPE FROM T WHERE NAME = 'ue' AND NOTE = 'a $$ b' AND CODE='E'" ) );
    assertNull( problem( "SELECT TYPE FROM T WHERE NAME = 'it''s E''s'" ) );
    assertNull( problem( "SELECT ORDERDATE FROM ORDERS WHERE STATUS = 'Shipped' AND PRICE > 1e3" ) );
    // inside a quoted name a function name is a call
    assertNotNull( problem( "SELECT \"LOAD_FILE\"('/x') FROM t" ) );
    assertTrue( refused( "SELECT 'unclosed" ).startsWith( "Unclosed" ) );
    assertTrue( refused( "SELECT \"unclosed" ).startsWith( "Unclosed" ) );
    assertTrue( refused( "SELECT [unclosed" ).startsWith( "Unclosed" ) );
  }

  // ---- one statement that reads ----

  @Test
  void oneStatementThatReads() {
    assertTrue( refused( "select 1; drop table t" ).contains( "';'" ) );
    assertTrue( refused( "select 1 -- hidden" ).startsWith( "Comments" ) );
    assertTrue( refused( "select 1 /* x */" ).startsWith( "Comments" ) );
    assertTrue( refused( "select 1 # x" ).startsWith( "Comments" ) );
    assertTrue( refused( "select * into t2 from t" ).contains( "'into'" ) );
    assertTrue( refused( "WITH d AS (DELETE FROM t RETURNING *) SELECT * FROM d" ).contains( "'DELETE'" ) );
    assertNotNull( problem( "delete from t" ) );
    assertTrue( refused( "upper(name)" ).contains( "SELECT" ) );
    // an expression needn't be a SELECT, but follows the other rules
    assertNull( SqlRules.problem( "upper(name)", false, WHAT ) );
    assertNotNull( SqlRules.problem( "upper(name); drop table t", false, WHAT ) );
  }

  @Test
  void ordinarySqlPasses() {
    assertNull( problem( "select customer_id, sum(total) as total from orders group by customer_id" ) );
    assertNull( problem( "WITH x AS (SELECT 1 AS a FROM T) SELECT * FROM x" ) );
    assertNull( problem( "SELECT REPLACE(NAME, 'a', 'b'), 'it''s; fine -- in a string' FROM T" ) );
    assertNull( problem( "SELECT CUSTOMERNAME, 'it''s' AS NOTE FROM CUSTOMER_W_TER WHERE TERRITORY = ${REGION}" ) );
    assertNull( SqlRules.problem( "EXTRACT(YEAR FROM order_date)", false, WHAT ) );
    assertNull( SqlRules.problem( "first_name || ' -- ' || last_name", false, WHAT ) );
    assertNull( SqlRules.problem( "\"STATUS\" = 'done; really'", false, WHAT ) );
    assertNull( problem( null ) );
    assertNull( problem( "  " ) );
  }

  @Test
  void limitsAndTheThrowingForm() {
    assertTrue( refused( "SELECT " + "x".repeat( SqlRules.MAX_SQL ) ).contains( "too long" ) );
    SqlRules.check( "SELECT 1", true, WHAT );
    SqlRules.Refused r = assertThrows( SqlRules.Refused.class, () -> SqlRules.check( "SELECT 1; SELECT 2", true, WHAT ) );
    assertTrue( r.getMessage().contains( "';'" ) );
    assertTrue( refused( "select 1 -- x" ).contains( WHAT ) );
  }
}
