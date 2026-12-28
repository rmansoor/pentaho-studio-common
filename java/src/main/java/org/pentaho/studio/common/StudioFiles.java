/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.engine.IAuthorizationPolicy;
import org.pentaho.platform.api.repository2.unified.IRepositoryVersionManager;
import org.pentaho.platform.api.repository2.unified.IUnifiedRepository;
import org.pentaho.platform.api.repository2.unified.RepositoryFile;
import org.pentaho.platform.api.repository2.unified.RepositoryFilePermission;
import org.pentaho.platform.api.repository2.unified.UnifiedRepositoryAccessDeniedException;
import org.pentaho.platform.api.repository2.unified.VersionSummary;
import org.pentaho.platform.api.repository2.unified.data.simple.SimpleRepositoryFileData;
import org.pentaho.platform.engine.core.system.PentahoSystem;
import org.pentaho.platform.repository2.unified.fileio.RepositoryFileOutputStream;
import org.pentaho.studio.util.Json;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Opening and saving Studio documents as the signed-in user, for each plugin's {@code /file} address (CWBA-448).
 *
 * <p>Whoever may read a file can open it. Someone who can't change it gets the document without what only its author
 * needs: the text of a report's own query ({@code source.query}) and the stored queries ({@code exec}). Where a query's
 * text was left out, the document says so with {@link #QUERY_HIDDEN}; running, exporting and scheduling then use the
 * query stored in the file. Such a document can't be saved, because the copy would have no query.
 * This keeps the page to what it needs; it doesn't make the query secret, as a reader may copy the file.</p>
 */
public class StudioFiles {
  /** True in a document whose own query was left out. */
  public static final String QUERY_HIDDEN = "queryHidden";
  private static final Set<String> DOCUMENTS = Set.of( "xview", "xtable", "xboard" );
  private static final int MAX_BYTES = 20 * 1024 * 1024;
  private static final Log LOG = LogFactory.getLog( StudioFiles.class );

  private final IUnifiedRepository repo;
  private final Set<String> readable;

  StudioFiles( IUnifiedRepository repo, Set<String> readable ) {
    this.repo = repo;
    this.readable = readable;
  }

  /** @param readable the file extensions this plugin's pages open, in lower case */
  public static StudioFiles of( String... readable ) {
    return new StudioFiles( PentahoSystem.get( IUnifiedRepository.class ), Set.of( readable ) );
  }

  /** The file's text, or 400, 403 or 404 with a message for the user. */
  public Response read( String path ) {
    return response( open( path ) );
  }

  /** Writes a Studio document, or answers 400, 403 or 404 with a message for the user. */
  public Response save( String path, byte[] content ) {
    return response( store( path, content ) );
  }

  /**
   * The saved versions of a Studio document, newest first (CWBA-163): {@code {"enabled":…, "versions":[{"id", "date",
   * "author", "message"}]}}. Changes of permissions alone are left out: they don't change the document.
   */
  public Response versions( String path ) {
    Answer a = history( path );
    return a.status != 200 ? response( a )
      : Response.ok( a.text, MediaType.APPLICATION_JSON_TYPE.withCharset( "UTF-8" ) ).header( "Cache-Control", "no-store" )
        .header( "X-Content-Type-Options", "nosniff" ).build();
  }

  /** The document as it was saved in one version, cut for a reader as {@link #read} does; or 400, 403 or 404. */
  public Response readVersion( String path, String versionId ) {
    return response( openVersion( path, versionId ) );
  }

  /** What to answer: the file's text (empty for a save), or with another status the message for the user. */
  record Answer( int status, String text ) {
  }

  private static Response response( Answer a ) {
    return a.status != 200 ? Json.error( a.status, a.text )
      : Response.ok( a.text, MediaType.TEXT_PLAIN_TYPE.withCharset( "UTF-8" ) ).header( "Cache-Control", "no-store" )
        .header( "X-Content-Type-Options", "nosniff" ).build();
  }

  Answer open( String path ) {
    return answer( path, "open", () -> new Answer( 200, text( path ) ) );
  }

  Answer store( String path, byte[] content ) {
    return answer( path, "save", () -> {
      check( path, DOCUMENTS );
      if ( content == null || content.length > MAX_BYTES ) {
        throw new Json.BadRequest( "The document is empty or too large to save" );
      }
      JsonNode doc = Json.parse( new String( content, StandardCharsets.UTF_8 ) );
      if ( !doc.isObject() || !doc.has( "kind" ) ) {
        throw new Json.BadRequest( "This isn't a Studio document" );
      }
      if ( withoutQuery( doc ) ) {
        throw new Json.BadRequest( "This document runs a query that isn't shown to you, so a copy saved here would have no query. "
          + "Use Copy in Files instead." );
      }
      if ( !mayCreate() ) {
        return new Answer( 403, "Saving needs the Create Content permission, which you don't have" );
      }
      if ( !mayWrite( path ) ) {
        throw new UnifiedRepositoryAccessDeniedException( path );
      }
      write( path, content );
      return new Answer( 200, "" );
    } );
  }

  Answer history( String path ) {
    return answer( path, "open", () -> {
      checkDocument( path );
      Map<String, Object> out = new LinkedHashMap<>();
      out.put( "enabled", versioningEnabled( path ) );
      List<Map<String, Object>> versions = new ArrayList<>();
      List<VersionSummary> all = summaries( file( path ) );
      for ( int i = all.size() - 1; i >= 0; i-- ) { // the repository lists them oldest first
        VersionSummary v = all.get( i );
        if ( v.isAclOnlyChange() || v.getId() == null ) {
          continue;
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put( "id", String.valueOf( v.getId() ) );
        m.put( "date", v.getDate() == null ? null : v.getDate().toInstant().toString() );
        m.put( "author", v.getAuthor() );
        if ( v.getMessage() != null && !v.getMessage().isBlank() ) {
          m.put( "message", v.getMessage() );
        }
        versions.add( m );
      }
      out.put( "versions", versions );
      return new Answer( 200, Json.MAPPER.writeValueAsString( out ) );
    } );
  }

  Answer openVersion( String path, String versionId ) {
    return answer( path, "open", () -> {
      String ext = checkDocument( path );
      RepositoryFile f = file( path );
      // only an id the repository listed for this file: never one of another file's versions
      VersionSummary v = summaries( f ).stream().filter( s -> String.valueOf( s.getId() ).equals( versionId ) ).findFirst()
        .orElseThrow( NotFound::new );
      SimpleRepositoryFileData data = repo.getDataAtVersionForRead( f.getId(), v.getId(), SimpleRepositoryFileData.class );
      if ( data == null ) {
        throw new NotFound();
      }
      return new Answer( 200, forUser( path, ext, data ) );
    } );
  }

  private List<VersionSummary> summaries( RepositoryFile f ) {
    List<VersionSummary> all = repo.getVersionSummaries( f.getId() );
    return all == null ? List.of() : all;
  }

  /** A dashboard, report or analysis this plugin's pages open. */
  private String checkDocument( String path ) {
    String ext = check( path, readable );
    if ( !DOCUMENTS.contains( ext ) ) {
      throw new Json.BadRequest( "Choose a Studio file" );
    }
    return ext;
  }

  /** Whether the repository keeps a new version on every save of this file; when it doesn't, there is only one. */
  boolean versioningEnabled( String path ) {
    IRepositoryVersionManager versions = PentahoSystem.get( IRepositoryVersionManager.class );
    return versions == null || versions.isVersioningEnabled( path );
  }

  private RepositoryFile file( String path ) {
    RepositoryFile f = repo.getFile( path );
    if ( f == null || f.isFolder() ) {
      throw new NotFound(); // also what a user who may not read the file gets: the repository hides it
    }
    return f;
  }

  String text( String path ) throws IOException {
    String ext = check( path, readable );
    RepositoryFile f = file( path );
    return forUser( path, ext, repo.getDataForRead( f.getId(), SimpleRepositoryFileData.class ) );
  }

  /** The file's text as this user gets it: whole for someone who may change it, else without its queries. */
  private String forUser( String path, String ext, SimpleRepositoryFileData data ) throws IOException {
    byte[] bytes;
    try ( InputStream in = data.getInputStream() ) {
      bytes = in.readNBytes( MAX_BYTES + 1 );
    }
    if ( bytes.length > MAX_BYTES ) {
      throw new Json.BadRequest( path + " is too large to open" );
    }
    String text = new String( bytes, StandardCharsets.UTF_8 );
    if ( !DOCUMENTS.contains( ext ) || repo.hasAccess( path, EnumSet.of( RepositoryFilePermission.WRITE ) ) ) {
      return text;
    }
    JsonNode doc;
    try {
      doc = Json.parse( text );
    } catch ( Json.BadRequest e ) {
      throw new Json.BadRequest( path + " is not a valid Studio file" );
    }
    return forReader( doc ).toString();
  }

  /** The document as someone gets it who can't change the file. */
  static JsonNode forReader( JsonNode doc ) {
    if ( strip( doc ) && doc.isObject() ) {
      ( (ObjectNode) doc ).put( QUERY_HIDDEN, true );
    }
    return doc;
  }

  /** Takes out stored queries at any depth (a dashboard holds whole reports); true if a report's own query was there. */
  private static boolean strip( JsonNode n ) {
    boolean hidden = false;
    if ( n.isObject() ) {
      ( (ObjectNode) n ).remove( "exec" );
      JsonNode source = n.get( "source" );
      if ( source != null && source.isObject() && source.has( "query" ) ) {
        ( (ObjectNode) source ).remove( "query" );
        hidden = true;
      }
    }
    for ( JsonNode child : n ) {
      hidden |= strip( child );
    }
    return hidden;
  }

  /** Whether the document is a reader's copy, also when the mark was taken off it. */
  private static boolean withoutQuery( JsonNode doc ) {
    JsonNode source = doc.path( "source" );
    return doc.path( QUERY_HIDDEN ).asBoolean( false )
      || "report".equals( Json.text( doc, "kind", "" ) ) && source.isObject() && Json.text( source, "query", "" ).isBlank();
  }

  /** The file if it exists, else the nearest folder that does: saving creates missing folders. */
  private boolean mayWrite( String path ) {
    String p = path;
    while ( p.lastIndexOf( '/' ) > 0 && repo.getFile( p ) == null ) {
      p = p.substring( 0, p.lastIndexOf( '/' ) );
    }
    return repo.hasAccess( p, EnumSet.of( RepositoryFilePermission.WRITE ) );
  }

  /** The right the repository asks for on every write; asked here first for a message that names it. */
  boolean mayCreate() {
    IAuthorizationPolicy policy = PentahoSystem.get( IAuthorizationPolicy.class );
    return policy != null && policy.isAllowed( "org.pentaho.repository.create" );
  }

  /** As the platform's own file address writes it: in the user's session, so the repository checks their rights. */
  void write( String path, byte[] content ) throws IOException {
    try ( RepositoryFileOutputStream out = new RepositoryFileOutputStream( path ) ) {
      out.setCharsetName( "UTF-8" );
      out.setAutoCreateDirStructure( true );
      out.write( content );
    }
  }

  private static String check( String path, Set<String> allowed ) {
    String ext = path == null ? "" : path.substring( path.lastIndexOf( '.' ) + 1 ).toLowerCase( Locale.ROOT );
    if ( path == null || !path.startsWith( "/" ) || ( path + "/" ).contains( "/../" )
      || path.chars().anyMatch( Character::isISOControl ) || !allowed.contains( ext ) ) {
      throw new Json.BadRequest( "Choose a Studio file" );
    }
    return ext;
  }

  private interface Work {
    Answer run() throws Exception;
  }

  private static final class NotFound extends RuntimeException {
  }

  private static Answer answer( String path, String verb, Work work ) {
    try {
      return work.run();
    } catch ( Json.BadRequest e ) {
      return new Answer( 400, e.getMessage() );
    } catch ( NotFound e ) {
      return new Answer( 404, path + " wasn't found, or you don't have access to it" );
    } catch ( Exception e ) {
      if ( denied( e ) ) {
        return new Answer( 403, "open".equals( verb ) ? "You don't have access to " + path
          : "You can't save in " + path.substring( 0, Math.max( path.lastIndexOf( '/' ), 1 ) ) + ". Choose a folder you can change, such as your home folder." );
      }
      String id = UUID.randomUUID().toString().substring( 0, 8 );
      LOG.error( "Could not " + verb + " " + path + " [" + id + "]", e );
      return new Answer( 500, "Could not " + verb + " " + path + " (error " + id + ")" );
    }
  }

  /** The repository's refusal, also where a stream or a proxy wrapped it, and Spring Security's (not on our class path). */
  private static boolean denied( Throwable e ) {
    for ( Throwable t = e; t != null; t = t.getCause() == t ? null : t.getCause() ) {
      if ( t instanceof UnifiedRepositoryAccessDeniedException || t.getClass().getSimpleName().equals( "AccessDeniedException" ) ) {
        return true;
      }
    }
    return false;
  }
}
