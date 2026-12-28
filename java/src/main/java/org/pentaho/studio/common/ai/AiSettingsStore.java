/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.EnumSet;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.repository2.unified.IUnifiedRepository;
import org.pentaho.platform.api.repository2.unified.RepositoryFile;
import org.pentaho.platform.api.repository2.unified.RepositoryFileAcl;
import org.pentaho.platform.api.repository2.unified.RepositoryFilePermission;
import org.pentaho.platform.api.repository2.unified.RepositoryFileSid;
import org.pentaho.platform.api.repository2.unified.data.simple.SimpleRepositoryFileData;
import org.pentaho.platform.engine.core.system.PentahoSystem;
import org.pentaho.platform.engine.security.SecurityHelper;
import org.pentaho.studio.common.secrets.Secrets;
import org.pentaho.studio.pdi.AdminOnly;

/**
 * Where the shared AI provider setting is kept (CWBA-964): {@value #PATH} in the repository, unversioned, and trusted
 * only while the file and its folder are administrators-only (owned by an administrator, nothing inherited, no entries
 * but the administrator role's), the check data-access applies to its secure settings (CWBA-206). The key is sealed
 * with the server's shared key {@code system/studio-secrets/studio-ai.key}, bound to this file and to the provider, so
 * it can't be moved to another place or provider and still decrypt.
 *
 * <p>The format (also read by data-access, CWBA-968) is in docs/ai-providers.md.
 */
public class AiSettingsStore {

  private static final Log LOG = LogFactory.getLog( AiSettingsStore.class );

  public static final String FOLDER = "/etc/studio-common";
  public static final String NAME = "ai-providers.json";
  public static final String PATH = FOLDER + "/" + NAME;
  /** The shared secret key's name: system/studio-secrets/studio-ai.key. */
  public static final String SECRETS = "studio-ai";

  /** How long a read stays good: every call to a model reads the setting, the file rarely changes. */
  static final long CACHE_MILLIS = 10_000;

  private final Secrets secrets;
  private volatile AiSettings cached;
  private volatile long cachedAt;
  private volatile String problem;

  public AiSettingsStore() {
    this( Secrets.forPlugin( SECRETS ) );
  }

  public AiSettingsStore( Secrets secrets ) {
    this.secrets = secrets;
  }

  /** The key's context: the file and the provider it belongs to. */
  static String context( String provider ) {
    return context( "apiKey", provider );
  }

  static String context( String field, String provider ) {
    return PATH + "#" + field + ":" + provider;
  }

  /** The fields stored sealed. */
  static final String[] SEALED = { "apiKey", "sessionToken" };

  /** Settings as read, and why a saved key couldn't be used (null when nothing is wrong). */
  public record Decoded( AiSettings settings, String problem ) {
  }

  /** The stored JSON in clear; a key that can't be decrypted is dropped, with the reason. */
  public static Decoded decode( String json, Secrets secrets ) {
    JsonNode n;
    try {
      n = AiSettings.JSON.readTree( json );
    } catch ( Exception e ) {
      return new Decoded( AiSettings.none(), "The AI provider setting can't be read: it isn't JSON." );
    }
    if ( n == null || !n.isObject() ) {
      return new Decoded( AiSettings.none(), "The AI provider setting can't be read: it isn't a JSON object." );
    }
    if ( n.path( "version" ).asInt( 0 ) > AiSettings.VERSION ) {
      return new Decoded( AiSettings.none(), "The AI provider setting was saved by a newer version (format "
        + n.path( "version" ).asInt() + "): update this plugin." );
    }
    ObjectNode copy = ( (ObjectNode) n ).deepCopy();
    String problem = null;
    for ( String field : SEALED ) {
      String stored = n.path( field ).asText( "" );
      if ( stored.isEmpty() ) {
        continue;
      }
      if ( !Secrets.isSealed( stored ) ) {
        // Never written that way by this class: don't trust a secret someone put there in clear.
        copy.put( field, "" );
        problem = "The AI provider setting holds a key that isn't encrypted: enter it again.";
        continue;
      }
      try {
        copy.put( field, secrets.unseal( stored, context( field, n.path( "provider" ).asText( "" ) ) ) );
      } catch ( Secrets.Unreadable e ) {
        copy.put( field, "" );
        problem = "The saved key can't be decrypted with this server's key (" + e.getMessage()
          + "): the assistants stay off until an administrator enters it again.";
      }
    }
    return new Decoded( AiSettings.fromNode( copy ), problem );
  }

  /** The settings as stored: the key sealed for its provider. */
  public static String encode( AiSettings s, Secrets secrets ) {
    ObjectNode n = s.toNode();
    for ( String field : SEALED ) {
      n.put( field, s.provider() == null ? "" : secrets.seal( n.path( field ).asText( "" ), context( field, s.provider() ) ) );
    }
    return n.toPrettyString();
  }

  /** Why the saved key couldn't be used, for administrators (null when there's nothing to say). */
  public String problem() {
    return problem;
  }

  /** The setting (cached for a few seconds), or none when there is none or it can't be trusted. */
  public AiSettings read() throws Exception {
    AiSettings c = cached;
    if ( c != null && System.currentTimeMillis() - cachedAt < CACHE_MILLIS ) {
      return c;
    }
    AiSettings fresh = SecurityHelper.getInstance().runAsSystem( this::readNow );
    cached = fresh;
    cachedAt = System.currentTimeMillis();
    return fresh;
  }

  /** Whether a setting file exists at all (trusted or not): an import (CWBA-969) runs only when there is none. */
  public boolean exists() throws Exception {
    return SecurityHelper.getInstance().runAsSystem( () -> PentahoSystem.get( IUnifiedRepository.class ).getFile( PATH ) != null );
  }

  private AiSettings readNow() throws Exception {
    IUnifiedRepository repo = PentahoSystem.get( IUnifiedRepository.class );
    RepositoryFile f = repo.getFile( PATH );
    if ( f == null ) {
      problem = null;
      return AiSettings.none();
    }
    RepositoryFile folder = repo.getFile( FOLDER );
    String role = AdminOnly.adminRole();
    if ( folder == null || !AdminOnly.isAdminOnly( repo.getAcl( f.getId() ), role ) || !AdminOnly.isAdminOnly( repo.getAcl( folder.getId() ), role ) ) {
      problem = PATH + " or its folder isn't administrators-only, so the assistants don't use it. Save the AI provider setting again as an administrator.";
      LOG.warn( problem + " File: " + AdminOnly.describe( repo.getAcl( f.getId() ) ) );
      return AiSettings.none();
    }
    String json;
    try ( InputStream in = repo.getDataForRead( f.getId(), SimpleRepositoryFileData.class ).getInputStream() ) {
      json = new String( in.readAllBytes(), StandardCharsets.UTF_8 );
    }
    Decoded d = decode( json, secrets );
    problem = d.problem();
    if ( d.problem() != null ) {
      LOG.warn( d.problem() );
    }
    return d.settings();
  }

  /** Saves the setting, administrators-only and unversioned (no history keeps an earlier key). */
  public void write( AiSettings s ) throws Exception {
    String body = encode( s, secrets );
    SecurityHelper.getInstance().runAsSystem( () -> {
      IUnifiedRepository repo = PentahoSystem.get( IUnifiedRepository.class );
      String role = AdminOnly.adminRole();
      RepositoryFile folder = repo.getFile( FOLDER );
      if ( folder == null ) {
        folder = repo.createFolder( repo.getFile( "/etc" ).getId(), new RepositoryFile.Builder( "studio-common" ).folder( true ).build(),
          "Studio settings shared by the plugins" );
      }
      lockDown( repo, folder, role );
      SimpleRepositoryFileData data = new SimpleRepositoryFileData( new ByteArrayInputStream( body.getBytes( StandardCharsets.UTF_8 ) ),
        StandardCharsets.UTF_8.name(), "application/json" );
      RepositoryFile f = repo.getFile( PATH );
      if ( f != null && f.isVersioned() ) {
        repo.deleteFile( f.getId(), true, "AI provider setting: replaced by an unversioned file" );
        f = null;
      }
      if ( f == null ) {
        f = repo.createFile( folder.getId(), new RepositoryFile.Builder( NAME ).versioned( false ).build(), data, "AI provider setting" );
      } else {
        f = repo.updateFile( f, data, "AI provider setting" );
      }
      lockDown( repo, f, role );
      return null;
    } );
    cached = s;
    cachedAt = System.currentTimeMillis();
    problem = null;
    LOG.info( "AI provider setting changed by " + s.updatedBy() + ": " + s );
  }

  private static void lockDown( IUnifiedRepository repo, RepositoryFile f, String role ) {
    RepositoryFileAcl acl = repo.getAcl( f.getId() );
    if ( !AdminOnly.isAdminOnly( acl, role ) ) {
      RepositoryFileSid owner = AdminOnly.adminOwner( acl.getOwner() ) ? acl.getOwner()
        : new RepositoryFileSid( AdminOnly.adminUser(), RepositoryFileSid.Type.USER );
      repo.updateAcl( new RepositoryFileAcl.Builder( acl.getId(), owner ).entriesInheriting( false )
        .ace( new RepositoryFileSid( role, RepositoryFileSid.Type.ROLE ), EnumSet.of( RepositoryFilePermission.ALL ) ).build() );
    }
  }
}
