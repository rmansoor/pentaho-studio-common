/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.sql;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.PrintWriter;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.logging.Logger;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;

/** The shared read-only connections (CWBA-334): Studio Reporting's ReadOnlyConnections and Studio Models' ReadOnlyDataSource tests. */
class ReadOnlyJdbcTest {

  /** A connection that records the calls made on it; the methods named in {@code failing} throw. */
  static Connection recording( List<String> calls, Set<String> failing ) {
    return (Connection) Proxy.newProxyInstance( ReadOnlyJdbcTest.class.getClassLoader(), new Class<?>[] { Connection.class },
      ( proxy, m, args ) -> {
        calls.add( m.getName() + ( args == null ? "" : List.of( args ).toString() ) );
        if ( failing.contains( m.getName() ) ) {
          throw new SQLException( "unsupported" );
        }
        return switch ( m.getName() ) {
          case "isClosed", "getAutoCommit", "isReadOnly" -> false;
          default -> null;
        };
      } );
  }

  @Test
  void connectionsAreReadOnlyNeverCommittedAndRolledBackOnClose() throws SQLException {
    List<String> calls = new ArrayList<>();
    Connection c = ReadOnlyJdbc.connection( recording( calls, Set.of() ) );
    assertEquals( List.of( "setReadOnly[true]", "setAutoCommit[false]" ), calls );
    assertSame( c, ReadOnlyJdbc.connection( c ), "wrapped once" );
    assertTrue( ReadOnlyJdbc.isReadOnly( c ) );
    calls.clear();
    c.setReadOnly( false );
    c.setAutoCommit( true );
    c.commit();
    assertEquals( List.of(), calls ); // ignored
    c.createStatement();
    assertEquals( List.of( "createStatement" ), calls );
    calls.clear();
    c.close();
    assertEquals( List.of( "isClosed", "rollback", "close" ), calls );
    assertThrows( SQLException.class, () -> c.unwrap( Connection.class ) );
    assertFalse( c.isWrapperFor( Connection.class ) );
    assertTrue( c.equals( c ) );
  }

  @Test
  void aConnectionThatCantBeReadOnlyStillRunsInARolledBackTransaction() throws SQLException {
    List<String> calls = new ArrayList<>();
    Connection c = ReadOnlyJdbc.connection( recording( calls, Set.of( "setReadOnly" ) ) );
    c.close();
    assertEquals( List.of( "setReadOnly[true]", "setAutoCommit[false]", "isClosed", "rollback", "close" ), calls );
  }

  @Test
  void aConnectionWithoutTransactionsStaysReadOnlyAndIsntRolledBack() throws SQLException {
    List<String> calls = new ArrayList<>();
    Connection c = ReadOnlyJdbc.connection( recording( calls, Set.of( "setAutoCommit" ) ) );
    c.close();
    assertEquals( List.of( "setReadOnly[true]", "setAutoCommit[false]", "close" ), calls );
  }

  @Test
  void aConnectionThatCanBeNeitherIsClosedAndRefused() {
    List<String> calls = new ArrayList<>();
    assertThrows( SQLException.class, () -> ReadOnlyJdbc.connection( recording( calls, Set.of( "setReadOnly", "setAutoCommit" ) ) ) );
    assertEquals( "close", calls.get( calls.size() - 1 ) );
  }

  @Test
  void dataSourcesHandOutReadOnlyConnections() throws SQLException {
    List<String> calls = new ArrayList<>();
    DataSource raw = new DataSource() {
      @Override public Connection getConnection() {
        return recording( calls, Set.of() );
      }
      @Override public Connection getConnection( String u, String p ) {
        return recording( calls, Set.of() );
      }
      @Override public PrintWriter getLogWriter() {
        return null;
      }
      @Override public void setLogWriter( PrintWriter out ) {
      }
      @Override public void setLoginTimeout( int seconds ) {
      }
      @Override public int getLoginTimeout() {
        return 0;
      }
      @Override public Logger getParentLogger() {
        return null;
      }
      @Override public <T> T unwrap( Class<T> iface ) {
        return null;
      }
      @Override public boolean isWrapperFor( Class<?> iface ) {
        return false;
      }
    };
    DataSource ds = ReadOnlyJdbc.dataSource( raw );
    assertSame( ds, ReadOnlyJdbc.dataSource( ds ), "wrapped once" );
    assertNull( ReadOnlyJdbc.dataSource( null ) );
    assertTrue( ReadOnlyJdbc.isReadOnly( ds ) );
    assertThrows( SQLException.class, () -> ds.unwrap( DataSource.class ) );
    Connection c = ds.getConnection( "u", "p" );
    assertTrue( ReadOnlyJdbc.isReadOnly( c ) );
    assertEquals( List.of( "setReadOnly[true]", "setAutoCommit[false]" ), calls );
    ds.getConnection().commit();
    assertFalse( calls.contains( "commit" ) );
  }
}
