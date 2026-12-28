/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.pdi;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.repository2.unified.IUnifiedRepository;
import org.pentaho.platform.api.repository2.unified.RepositoryFile;
import org.pentaho.platform.api.repository2.unified.data.simple.SimpleRepositoryFileData;
import org.pentaho.platform.engine.core.system.PentahoSystem;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Administrators' rules for transformations the server runs (CWBA-695): the folder they come from, and whether steps
 * that run code are allowed. Data-access keeps them in {@value #SETTINGS} and writes them; other plugins only read
 * them, here, and use them only while the file and its folder are administrator-only. Otherwise the defaults apply:
 * {@value #DEFAULT_FOLDER}, code steps refused.
 */
public final class TransformationRules {
  private static final Log LOG = LogFactory.getLog( TransformationRules.class );
  /** Data-access's SecureFiles.FOLDER. */
  public static final String SECURE_FOLDER = "/etc/datasets/secure";
  public static final String NAME = "transformations.json";
  public static final String SETTINGS = SECURE_FOLDER + "/" + NAME;
  public static final String DEFAULT_FOLDER = "/public/datasets/transformations";

  public final String folder;
  public final boolean allowCodeSteps;

  public TransformationRules( String folder, boolean allowCodeSteps ) {
    this.folder = folder;
    this.allowCodeSteps = allowCodeSteps;
  }

  public static TransformationRules defaults() {
    return new TransformationRules( DEFAULT_FOLDER, false );
  }

  /** Whether a path is inside the folder (not the folder itself). */
  public boolean holds( String path ) {
    return TransformationPolicy.holds( folder, path );
  }

  /** The rules as data-access keeps them, read as the system; the defaults when they can't be read. */
  public static TransformationRules fromRepository() {
    try {
      return TransformationFiles.InRepository.system( () -> read( PentahoSystem.get( IUnifiedRepository.class ) ) );
    } catch ( RuntimeException e ) {
      LOG.warn( "The transformation settings couldn't be read; the defaults apply (code steps refused)", e );
      return defaults();
    }
  }

  /** The rules in {@code repo}, or the defaults when there are none or they aren't administrator-only. Never writes. */
  public static TransformationRules read( IUnifiedRepository repo ) throws IOException {
    RepositoryFile f = repo.getFile( SETTINGS );
    if ( f == null ) {
      return defaults();
    }
    RepositoryFile folder = repo.getFile( SECURE_FOLDER );
    String role = AdminOnly.adminRole();
    if ( !AdminOnly.isAdminOnly( repo.getAcl( f.getId() ), role ) || folder == null
      || !AdminOnly.isAdminOnly( repo.getAcl( folder.getId() ), role ) ) {
      // data-access refuses it too, and uses the defaults until an administrator saves again
      LOG.warn( SETTINGS + " or its folder isn't administrator-only: the defaults apply" );
      return defaults();
    }
    try ( InputStream in = repo.getDataForRead( f.getId(), SimpleRepositoryFileData.class ).getInputStream() ) {
      JsonNode n = new ObjectMapper().readTree( new String( in.readNBytes( 64 * 1024 ), StandardCharsets.UTF_8 ) );
      String folderPath = n.path( "folder" ).isTextual() ? n.get( "folder" ).asText() : DEFAULT_FOLDER;
      return new TransformationRules( folderPath, n.path( "allowCodeSteps" ).asBoolean( false ) );
    }
  }
}
