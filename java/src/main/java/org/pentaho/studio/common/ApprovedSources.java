/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import org.pentaho.platform.engine.core.system.PentahoSystem;
import org.pentaho.studio.util.Json;

/**
 * Where the list of approved data sources is, and what is in it. Administrators choose them in Studio Reporting
 * (CWBA-104), the only one that writes the file; the other Studio plugins read it through this class:
 * <pre>{"sql": [{"name": "SampleData", "label": "Sample data"}], "olap": [{"name": "SteelWheels", "label": "Steel Wheels"}]}</pre>
 *
 * <p>It is a file on the server, outside the plugins' folders, so that only the administrators' API changes it and a
 * new version of a plugin keeps it.</p>
 *
 * <p>CWBA-1295, CWBA-1296: an approved connection is tied to the connection it was approved for, by its repository id
 * (<code>{"name": "Sales", "label": "Sales", "id": "…"}</code>), and counts only while a connection with that name and
 * that id exists. A connection deleted and made again with the same name, or renamed, isn't approved until an
 * administrator approves it again. Every plugin applies this rule through {@link #names}.</p>
 */
public final class ApprovedSources {

  /** In pentaho-solutions. */
  public static final String PATH = "system/studio-reporting-settings/sources.json";
  /** Database connections. */
  public static final String SQL = "sql";
  /** Analysis (Mondrian) catalogs. */
  public static final String OLAP = "olap";

  private static final org.apache.commons.logging.Log LOG = org.apache.commons.logging.LogFactory.getLog( ApprovedSources.class );

  private ApprovedSources() {
  }

  /**
   * The server's database connections now, as name -> repository id ("" for a listed connection without an id), or
   * null when they can't be listed. Replaceable in tests (each plugin bundles its own copy of this class).
   */
  public static Supplier<Map<String, String>> connections = ApprovedSources::serverConnections;

  /**
   * Whether an approved connection entry counts now: a connection with its name exists and, when the entry carries the
   * id of the connection it was approved for, has that id. An entry without an id (saved before CWBA-1295) counts for
   * the connection that has its name now, which is the connection Studio Reporting ties it to when it next reads the
   * list.
   */
  public static boolean counts( JsonNode entry, Map<String, String> now ) {
    String name = entry.path( "name" ).asText( "" ).trim();
    if ( name.isEmpty() || !now.containsKey( name ) ) {
      return false;
    }
    return !entry.has( "id" ) || now.get( name ).equals( entry.path( "id" ).asText( null ) );
  }

  /** The connection entries that count now, each with its connection's id, and what was tied or dropped on the way. */
  public static final class Current {
    /** The entries that count, each with an id. */
    public final ArrayNode entries = Json.MAPPER.createArrayNode();
    /** Entries without an id that were tied to the connection with their name. */
    public final List<String> tied = new ArrayList<>();
    /** Entries without an id whose name no connection has. */
    public final List<String> unknown = new ArrayList<>();
    /** Entries whose connection was deleted or renamed. */
    public final List<String> stale = new ArrayList<>();

    /** Whether the stored list differs from the entries that count. */
    public boolean changed() {
      return !tied.isEmpty() || !unknown.isEmpty() || !stale.isEmpty();
    }
  }

  /** Applies {@link #counts} to a list's connection entries; nothing in {@code sql} is changed. */
  public static Current current( JsonNode sql, Map<String, String> now ) {
    Current out = new Current();
    for ( JsonNode s : sql ) {
      String name = s.path( "name" ).asText( "" ).trim();
      if ( counts( s, now ) ) {
        if ( !s.has( "id" ) ) {
          out.tied.add( name );
        }
        out.entries.add( ( (ObjectNode) s.deepCopy() ).put( "id", now.get( name ) ) );
      } else if ( s.has( "id" ) ) {
        out.stale.add( name );
      } else {
        out.unknown.add( name );
      }
    }
    return out;
  }

  /**
   * The connection entries to save: each with the id of the connection that has its name now; an id a client sent is
   * not believed, and a name no connection has is left out.
   */
  public static ArrayNode bind( JsonNode sql, Map<String, String> now ) {
    ArrayNode out = Json.MAPPER.createArrayNode();
    for ( JsonNode s : sql ) {
      String name = s.path( "name" ).asText( "" ).trim();
      if ( now.containsKey( name ) ) {
        out.add( ( (ObjectNode) s.deepCopy() ).put( "id", now.get( name ) ) );
      }
    }
    return out;
  }

  /** The repository's connections, read as the system (any user may run a report or use a model), or null. */
  private static Map<String, String> serverConnections() {
    try {
      return org.pentaho.platform.engine.security.SecurityHelper.getInstance().runAsSystem( () -> {
        org.pentaho.platform.api.repository.datasource.IDatasourceMgmtService ds = PentahoSystem.get(
          org.pentaho.platform.api.repository.datasource.IDatasourceMgmtService.class,
          org.pentaho.platform.engine.core.system.PentahoSessionHolder.getSession() );
        if ( ds == null ) {
          return null;
        }
        Map<String, String> out = new LinkedHashMap<>();
        ds.getDatasources().forEach( c -> out.put( c.getName(), c.getId() == null ? "" : c.getId() ) );
        return out;
      } );
    } catch ( Exception | LinkageError e ) {
      return null;
    }
  }

  /** The list's file on this server; it may not exist yet. */
  public static Path file() {
    return Path.of( PentahoSystem.getApplicationContext().getSolutionPath( PATH ) );
  }

  /**
   * The approved names of a type, in their order; none when no list was saved yet. Connections count only by the rule of
   * {@link #counts}. Throws when the list can't be read, or, for connections, when the server's connections can't be
   * listed (IllegalStateException), so callers treat it as "nothing approved".
   *
   * <p>Whichever plugin reads the connections first (CWBA-1296) keeps the list current: entries saved before CWBA-1295
   * are tied once to the connection that has their name, and entries whose connection was deleted, renamed or never
   * existed are dropped from the file, so every plugin sees the same list after that.</p>
   */
  public static Set<String> names( String type ) throws IOException {
    return names( file(), type );
  }

  public static Set<String> names( Path file, String type ) throws IOException {
    Set<String> out = new LinkedHashSet<>();
    if ( !Files.exists( file ) ) {
      return out;
    }
    JsonNode whole = Json.MAPPER.readTree( Files.readString( file, StandardCharsets.UTF_8 ) );
    JsonNode list = whole.path( type );
    if ( SQL.equals( type ) ) {
      Map<String, String> now = connections.get();
      if ( now == null ) {
        throw new IllegalStateException( "The server's connections can't be listed, so no connection counts as approved" );
      }
      Current c = current( list, now );
      list = c.entries;
      if ( c.changed() && whole.isObject() ) {
        keepCurrent( file, (ObjectNode) whole, c );
      }
    }
    for ( JsonNode s : list ) {
      String name = s.path( "name" ).asText( "" ).trim();
      if ( !name.isEmpty() ) {
        out.add( name );
      }
    }
    return out;
  }

  /**
   * Writes the list back with its connection entries as they count now (ties and drops), logging each; a list that
   * can't be written is still read the same way, and the next reader tries again.
   */
  private static void keepCurrent( Path file, ObjectNode whole, Current c ) {
    c.tied.forEach( n -> LOG.info( "Approved connection \"" + n + "\" was tied to the connection that has that name now" ) );
    c.unknown.forEach( n -> LOG.info( "Approved connection \"" + n + "\" was dropped: no connection has that name now" ) );
    c.stale.forEach( n -> LOG.info( "Approved connection \"" + n + "\" was dropped: it was deleted or renamed" ) );
    ObjectNode out = whole.deepCopy();
    out.set( SQL, c.entries );
    try {
      store( file, out );
    } catch ( IOException | RuntimeException e ) {
      LOG.warn( "The approved connections couldn't be written back: " + e.getMessage() );
    }
  }

  /** Writes a list in one step (a temporary file moved over the old one), so a reader never sees half of it. */
  public static void store( Path file, JsonNode list ) throws IOException {
    Files.createDirectories( file.getParent() );
    Path tmp = Files.createTempFile( file.getParent(), "sources", ".tmp" );
    try {
      Files.writeString( tmp, list.toString(), StandardCharsets.UTF_8 );
      Files.move( tmp, file, java.nio.file.StandardCopyOption.REPLACE_EXISTING, java.nio.file.StandardCopyOption.ATOMIC_MOVE );
    } finally {
      Files.deleteIfExists( tmp );
    }
  }
}
