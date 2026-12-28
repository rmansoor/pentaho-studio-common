/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.pdi;

import org.pentaho.platform.api.repository2.unified.IUnifiedRepository;
import org.pentaho.platform.api.repository2.unified.RepositoryFile;
import org.pentaho.platform.api.repository2.unified.RepositoryFileAce;
import org.pentaho.platform.api.repository2.unified.RepositoryFileAcl;
import org.pentaho.platform.api.repository2.unified.RepositoryFilePermission;
import org.pentaho.platform.api.repository2.unified.RepositoryFileSid;
import org.pentaho.platform.engine.core.system.PentahoSystem;
import org.pentaho.platform.engine.security.SecurityHelper;

import java.util.concurrent.Callable;

/**
 * What the server knows of a transformation file it would run (CWBA-695), read as the system: which version it is, and
 * whether anyone but administrators could change it.
 */
public interface TransformationFiles {

  /** Its version (version id and when it last changed); null when there's no such file. */
  String stamp( String path );

  /**
   * Who other than administrators could change the file, through its own permissions or a folder's it inherits; null
   * when no one.
   */
  String writableByOthers( String path );

  /** In the platform's repository. */
  final class InRepository implements TransformationFiles {

    @Override
    public String stamp( String path ) {
      return system( () -> stamp( PentahoSystem.get( IUnifiedRepository.class ), path ) );
    }

    public static String stamp( IUnifiedRepository repo, String path ) {
      RepositoryFile f = repo.getFile( path );
      if ( f == null || f.isFolder() ) {
        return null;
      }
      long changed = f.getLastModifiedDate() != null ? f.getLastModifiedDate().getTime() : f.getCreatedDate() != null
        ? f.getCreatedDate().getTime() : 0;
      return ( f.getVersionId() == null ? "-" : f.getVersionId().toString() ) + "@" + changed;
    }

    @Override
    public String writableByOthers( String path ) {
      return system( () -> writableByOthers( PentahoSystem.get( IUnifiedRepository.class ), path, AdminOnly.adminRole() ) );
    }

    public static String writableByOthers( IUnifiedRepository repo, String path, String adminRole ) {
      String at = path;
      while ( at != null ) {
        RepositoryFile f = repo.getFile( at );
        if ( f == null ) {
          return "no file or folder " + at;
        }
        RepositoryFileAcl acl = repo.getAcl( f.getId() );
        for ( RepositoryFileAce ace : acl.getAces() ) {
          RepositoryFileSid sid = ace.getSid();
          boolean admin = sid.getType() == RepositoryFileSid.Type.ROLE && adminRole.equals( sid.getName() );
          if ( !admin && ( ace.getPermissions().contains( RepositoryFilePermission.WRITE )
            || ace.getPermissions().contains( RepositoryFilePermission.ALL ) ) ) {
            return ( sid.getType() == RepositoryFileSid.Type.ROLE ? "the role " : "" ) + sid.getName() + " may write " + at;
          }
        }
        if ( !acl.isEntriesInheriting() || "/".equals( at ) ) {
          return null;
        }
        int slash = at.lastIndexOf( '/' );
        at = slash <= 0 ? "/" : at.substring( 0, slash );
      }
      return null;
    }

    static <T> T system( Callable<T> work ) {
      try {
        return SecurityHelper.getInstance().runAsSystem( work );
      } catch ( RuntimeException e ) {
        throw e;
      } catch ( Exception e ) {
        throw new IllegalStateException( e.getMessage(), e );
      }
    }
  }
}
