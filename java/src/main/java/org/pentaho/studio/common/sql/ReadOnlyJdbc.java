/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.sql;

import java.io.PrintWriter;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.SQLFeatureNotSupportedException;
import java.util.logging.Logger;

import javax.sql.DataSource;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;

/**
 * Connections that only read (CWBA-334; Studio Reporting's designer runs and Studio Models' draft checks): each is set
 * read-only and runs in a transaction that is rolled back when it is closed, so a database that honours read-only
 * refuses writes a function inside a SELECT could make, and anything else is undone. Asking for a writable or
 * auto-commit connection again, or committing, is ignored, and the real connection can't be unwrapped. A connection
 * that can be neither read-only nor transactional isn't handed out.
 * <p>A safeguard, not the boundary: the connection's database account is.</p>
 */
public final class ReadOnlyJdbc {

  private static final Log LOG = LogFactory.getLog( ReadOnlyJdbc.class );

  private ReadOnlyJdbc() {
  }

  /** Whether a connection or data source is already one of these. */
  public static boolean isReadOnly( Object o ) {
    return o instanceof ReadOnlyDataSource || o != null && Proxy.isProxyClass( o.getClass() ) && Proxy.getInvocationHandler( o ) instanceof Handler;
  }

  /** A data source whose connections only read; null stays null, and one is wrapped once. */
  public static DataSource dataSource( DataSource ds ) {
    return ds == null || ds instanceof ReadOnlyDataSource ? ds : new ReadOnlyDataSource( ds );
  }

  /**
   * The connection, read-only and in a transaction rolled back when it closes. Closes it and throws when it can be
   * neither.
   */
  public static Connection connection( Connection c ) throws SQLException {
    if ( c == null || isReadOnly( c ) ) {
      return c;
    }
    boolean readOnly;
    try {
      c.setReadOnly( true );
      readOnly = true;
    } catch ( SQLException e ) {
      readOnly = false;
      LOG.debug( "The driver can't mark the connection read-only; it runs in a rolled-back transaction", e );
    }
    boolean tx;
    try {
      c.setAutoCommit( false );
      tx = true;
    } catch ( SQLException e ) {
      tx = false;
      LOG.debug( "The connection can't start a transaction; it stays read-only", e );
    }
    if ( !readOnly && !tx ) {
      try {
        c.close();
      } catch ( SQLException e ) {
        LOG.debug( "Closing a connection that can't be made read-only failed", e );
      }
      throw new SQLException( "The connection can be neither read-only nor transactional, so it isn't used" );
    }
    return (Connection) Proxy.newProxyInstance( ReadOnlyJdbc.class.getClassLoader(), new Class<?>[] { Connection.class },
      new Handler( c, tx ) );
  }

  private static final class Handler implements InvocationHandler {
    private final Connection c;
    private final boolean rollback;

    Handler( Connection c, boolean rollback ) {
      this.c = c;
      this.rollback = rollback;
    }

    @Override
    public Object invoke( Object proxy, java.lang.reflect.Method m, Object[] args ) throws Throwable {
      switch ( m.getName() ) {
        case "setReadOnly":
        case "setAutoCommit":
        case "commit":
          return null; // stays read-only, in its transaction, never committed
        case "close":
          try {
            if ( rollback && !c.isClosed() ) {
              c.rollback();
            }
          } catch ( SQLException e ) {
            LOG.debug( "Rolling back a read-only connection failed", e );
          }
          c.close();
          return null;
        case "unwrap":
          throw new SQLException( "Not available" );
        case "isWrapperFor":
          return false;
        case "equals":
          return proxy == args[ 0 ];
        case "hashCode":
          return System.identityHashCode( proxy );
        case "toString":
          return "ReadOnlyJdbc(" + c + ")";
        default:
          try {
            return m.invoke( c, args );
          } catch ( InvocationTargetException e ) {
            throw e.getCause();
          }
      }
    }
  }

  private static final class ReadOnlyDataSource implements DataSource {
    private final DataSource delegate;

    ReadOnlyDataSource( DataSource delegate ) {
      this.delegate = delegate;
    }

    @Override
    public Connection getConnection() throws SQLException {
      return connection( delegate.getConnection() );
    }

    @Override
    public Connection getConnection( String username, String password ) throws SQLException {
      return connection( delegate.getConnection( username, password ) );
    }

    @Override
    public PrintWriter getLogWriter() throws SQLException {
      return delegate.getLogWriter();
    }

    @Override
    public void setLogWriter( PrintWriter out ) throws SQLException {
      delegate.setLogWriter( out );
    }

    @Override
    public void setLoginTimeout( int seconds ) throws SQLException {
      delegate.setLoginTimeout( seconds );
    }

    @Override
    public int getLoginTimeout() throws SQLException {
      return delegate.getLoginTimeout();
    }

    @Override
    public Logger getParentLogger() throws SQLFeatureNotSupportedException {
      return delegate.getParentLogger();
    }

    @Override
    public <T> T unwrap( Class<T> iface ) throws SQLException {
      throw new SQLException( "Not available" );
    }

    @Override
    public boolean isWrapperFor( Class<?> iface ) {
      return false;
    }
  }
}
