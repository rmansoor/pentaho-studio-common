/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.engine.IPluginManager;
import org.pentaho.platform.engine.core.system.PentahoSystem;
import org.pentaho.studio.util.Json;

import java.util.function.Function;

/**
 * Cross-plugin query contract (CWBA-140). A plugin that answers its editors' data queries publishes a bean
 * {@code <extension>.query} (e.g. {@code xview.query} for MDX, {@code xtable.query} for report-model queries)
 * implementing {@code Function<String, String>}: request JSON (the body its own REST query endpoint takes) to
 * response JSON (what that endpoint returns). Studio Dashboards uses it to run a dashboard's widget queries in one
 * request, through the same code, checks and session as the plugin's own endpoint.
 *
 * <p>Only JDK types cross the plugin boundary. A rejected request surfaces as {@link IllegalArgumentException}
 * (HTTP 400 at the plugin's endpoint), a denied one as {@link SecurityException} (403), any other failure as
 * {@link IllegalStateException} (500); each carries the message the endpoint would have sent.</p>
 */
public final class PluginQueries {
  public static final String BEAN_SUFFIX = ".query";

  private PluginQueries() {
  }

  /** A query that failed, with the HTTP status the plugin's endpoint would have answered. */
  public static final class Failure extends Exception {
    public final int status;

    public Failure( int status, String message ) {
      this( status, message, null );
    }

    /** {@code cause} is the exception the plugin threw, kept so the caller can log it. */
    public Failure( int status, String message, Throwable cause ) {
      super( message, cause );
      this.status = status;
    }
  }

  /** Whether an installed plugin answers queries for {@code extension}. */
  public static boolean available( String extension ) {
    IPluginManager pm = PentahoSystem.get( IPluginManager.class );
    return pm != null && pm.isBeanRegistered( extension + BEAN_SUFFIX );
  }

  /** Runs one query through the plugin that owns {@code extension}. */
  public static String run( String extension, String requestJson ) throws Failure {
    IPluginManager pm = PentahoSystem.get( IPluginManager.class );
    String bean = extension + BEAN_SUFFIX;
    Object o;
    try {
      o = pm == null || !pm.isBeanRegistered( bean ) ? null : pm.getBean( bean );
    } catch ( Exception e ) {
      throw new Failure( 500, "Could not load " + bean + ": " + e.getMessage(), e );
    }
    return call( o, bean, requestJson );
  }

  @SuppressWarnings( "unchecked" )
  static String call( Object bean, String name, String requestJson ) throws Failure {
    if ( !( bean instanceof Function ) ) {
      throw new Failure( 501, bean == null ? "No installed plugin answers " + name : name + " is not a Function<String, String>" );
    }
    // run with the owning plugin's classloader as the context classloader: Mondrian and olap4j find drivers and
    // schema processors through it, and a pool thread would otherwise carry whichever one created it
    Thread thread = Thread.currentThread();
    ClassLoader previous = thread.getContextClassLoader();
    thread.setContextClassLoader( bean.getClass().getClassLoader() );
    try {
      return ( (Function<String, String>) bean ).apply( requestJson );
    } catch ( IllegalArgumentException e ) {
      throw new Failure( 400, e.getMessage(), e );
    } catch ( SecurityException e ) {
      throw new Failure( 403, e.getMessage(), e );
    } catch ( RuntimeException e ) {
      throw new Failure( 500, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage(), e );
    } finally {
      thread.setContextClassLoader( previous );
    }
  }

  /**
   * Base for a plugin's {@code <ext>.query} bean: implement {@link #query}, returning what the plugin's endpoint
   * would serialise. {@link Json.BadRequest} becomes {@link IllegalArgumentException} at the boundary. Any other
   * failure is logged here with its stack trace, under the plugin's own class, as the plugin's endpoint logs a 500,
   * before it crosses the boundary as {@link IllegalStateException}.
   */
  public abstract static class Provider implements Function<String, String> {
    protected abstract Object query( JsonNode request ) throws Exception;

    @Override
    public final String apply( String requestJson ) {
      try {
        return Json.MAPPER.writeValueAsString( query( Json.parse( requestJson ) ) );
      } catch ( Json.BadRequest e ) {
        throw new IllegalArgumentException( e.getMessage(), e );
      } catch ( IllegalArgumentException | SecurityException e ) {
        throw e;
      } catch ( Exception e ) {
        LogFactory.getLog( getClass() ).warn( "query failed", e );
        throw new IllegalStateException( e.getMessage(), e );
      }
    }
  }
}
