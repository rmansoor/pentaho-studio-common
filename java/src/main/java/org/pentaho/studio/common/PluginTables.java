/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.pentaho.platform.api.engine.IPluginManager;
import org.pentaho.platform.engine.core.system.PentahoSystem;
import org.pentaho.studio.render.StudioParams;
import org.pentaho.studio.render.TableData;
import org.pentaho.studio.util.Json;

import java.util.function.BiFunction;

/**
 * Cross-plugin table contract. A plugin that can run its documents as a table publishes a bean
 * {@code <extension>.tableData} (e.g. {@code xview.tableData}, {@code xtable.tableData}) implementing
 * {@code BiFunction<String, String, String>}: (document JSON, parameter overrides JSON) to
 * {@link TableDataJson table JSON}. Only JDK types cross the plugin boundary, so each plugin can keep
 * its own class loader and its own copy of this library.
 *
 * <p>Used by studio-dashboards to render analysis, KPI and report widgets into dashboard PDFs.</p>
 */
public final class PluginTables {
  public static final String BEAN_SUFFIX = ".tableData";

  private PluginTables() {
  }

  /** Runs {@code file} through the plugin that owns {@code extension}. */
  @SuppressWarnings( "unchecked" )
  public static TableData run( String extension, String fileJson, StudioParams params ) throws Exception {
    IPluginManager pm = PentahoSystem.get( IPluginManager.class );
    String bean = extension + BEAN_SUFFIX;
    if ( pm == null || !pm.isBeanRegistered( bean ) ) {
      throw new Json.BadRequest( "No installed plugin can run ." + extension + " files (bean " + bean + " not found)" );
    }
    Object o = pm.getBean( bean );
    if ( !( o instanceof BiFunction ) ) {
      throw new IllegalStateException( bean + " is not a BiFunction<String, String, String>" );
    }
    String json = ( (BiFunction<String, String, String>) o ).apply( fileJson, params.toJson() );
    return TableDataJson.read( json );
  }

  /**
   * Base for a plugin's {@code <ext>.tableData} bean: implement {@link #table}. Errors surface as
   * runtime exceptions carrying the message (Json.BadRequest stays a BadRequest within the plugin).
   */
  public abstract static class Provider implements BiFunction<String, String, String> {
    protected abstract TableData table( com.fasterxml.jackson.databind.JsonNode file, StudioParams params ) throws Exception;

    @Override
    public final String apply( String fileJson, String paramsJson ) {
      try {
        return TableDataJson.write( table( Json.parse( fileJson ), StudioParams.parse( paramsJson ) ) );
      } catch ( RuntimeException e ) {
        throw e;
      } catch ( Exception e ) {
        throw new IllegalStateException( e.getMessage(), e );
      }
    }
  }
}
