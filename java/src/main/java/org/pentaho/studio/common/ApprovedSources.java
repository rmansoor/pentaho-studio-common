/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Set;

import com.fasterxml.jackson.databind.JsonNode;

import org.pentaho.platform.engine.core.system.PentahoSystem;
import org.pentaho.studio.util.Json;

/**
 * Where the list of approved data sources is, and what is in it. Administrators choose them in Studio Reporting
 * (CWBA-104), the only one that writes the file; the other Studio plugins read it through this class:
 * <pre>{"sql": [{"name": "SampleData", "label": "Sample data"}], "olap": [{"name": "SteelWheels", "label": "Steel Wheels"}]}</pre>
 *
 * <p>It is a file on the server, outside the plugins' folders, so that only the administrators' API changes it and a
 * new version of a plugin keeps it.</p>
 */
public final class ApprovedSources {

  /** In pentaho-solutions. */
  public static final String PATH = "system/studio-reporting-settings/sources.json";
  /** Database connections. */
  public static final String SQL = "sql";
  /** Analysis (Mondrian) catalogs. */
  public static final String OLAP = "olap";

  private ApprovedSources() {
  }

  /** The list's file on this server; it may not exist yet. */
  public static Path file() {
    return Path.of( PentahoSystem.getApplicationContext().getSolutionPath( PATH ) );
  }

  /** The approved names of a type, in their order; none when no list was saved yet. Throws when it can't be read. */
  public static Set<String> names( String type ) throws IOException {
    return names( file(), type );
  }

  public static Set<String> names( Path file, String type ) throws IOException {
    Set<String> out = new LinkedHashSet<>();
    if ( !Files.exists( file ) ) {
      return out;
    }
    for ( JsonNode s : Json.MAPPER.readTree( Files.readString( file, StandardCharsets.UTF_8 ) ).path( type ) ) {
      String name = s.path( "name" ).asText( "" ).trim();
      if ( !name.isEmpty() ) {
        out.add( name );
      }
    }
    return out;
  }
}
