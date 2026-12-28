/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.pdi;

import org.junit.jupiter.api.Test;
import org.pentaho.platform.api.repository2.unified.IUnifiedRepository;
import org.pentaho.platform.api.repository2.unified.RepositoryFile;
import org.pentaho.platform.api.repository2.unified.RepositoryFileAcl;
import org.pentaho.platform.api.repository2.unified.RepositoryFilePermission;
import org.pentaho.platform.api.repository2.unified.RepositoryFileSid;
import org.pentaho.platform.api.repository2.unified.data.simple.SimpleRepositoryFileData;

import java.io.ByteArrayInputStream;
import java.io.Serializable;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** CWBA-695: the checks on repository files that data-access and Studio Reporting share. */
class RepositoryChecksTest {
  private static final RepositoryFileSid ADMIN = new RepositoryFileSid( "Administrator", RepositoryFileSid.Type.ROLE );
  private static final RepositoryFileSid USERS = new RepositoryFileSid( "Authenticated", RepositoryFileSid.Type.ROLE );

  /** A repository of a few files, by path; ids are the paths. */
  private static final class Repo {
    final Map<String, RepositoryFile> files = new HashMap<>();
    final Map<String, RepositoryFileAcl> acls = new HashMap<>();
    final Map<String, String> content = new HashMap<>();

    void node( String path, RepositoryFileAcl acl ) {
      files.put( path, new RepositoryFile.Builder( path, path.substring( path.lastIndexOf( '/' ) + 1 ) ).path( path ).build() );
      acls.put( path, acl );
    }

    IUnifiedRepository api() {
      return (IUnifiedRepository) Proxy.newProxyInstance( getClass().getClassLoader(), new Class<?>[] { IUnifiedRepository.class },
        ( p, m, args ) -> switch ( m.getName() ) {
          case "getFile" -> files.get( (String) args[ 0 ] );
          case "getAcl" -> acls.get( (Serializable) args[ 0 ] );
          case "getDataForRead" -> new SimpleRepositoryFileData( new ByteArrayInputStream(
            content.getOrDefault( (String) args[ 0 ], "" ).getBytes( StandardCharsets.UTF_8 ) ), "UTF-8", "application/json" );
          default -> throw new UnsupportedOperationException( m.getName() );
        } );
    }
  }

  private static RepositoryFileAcl acl( boolean inheriting, RepositoryFileSid sid, RepositoryFilePermission... perms ) {
    RepositoryFileAcl.Builder b = new RepositoryFileAcl.Builder( "admin" ).ace( ADMIN, RepositoryFilePermission.ALL );
    if ( sid != null ) {
      b.ace( sid, EnumSet.copyOf( Arrays.asList( perms ) ) );
    }
    return b.entriesInheriting( inheriting ).build();
  }

  @Test
  void writableByOthersWalksUpWhileEntriesAreInherited() {
    Repo r = new Repo();
    String ktr = "/public/datasets/transformations/orders.ktr";
    r.node( ktr, acl( true, USERS, RepositoryFilePermission.READ ) );
    r.node( "/public/datasets/transformations", acl( false, USERS, RepositoryFilePermission.READ ) );
    assertNull( TransformationFiles.InRepository.writableByOthers( r.api(), ktr, "Administrator" ) );

    // The folder inherits from /public/datasets, where everyone may write.
    r.node( "/public/datasets/transformations", acl( true, null ) );
    r.node( "/public/datasets", acl( true, USERS, RepositoryFilePermission.READ, RepositoryFilePermission.WRITE ) );
    assertEquals( "the role Authenticated may write /public/datasets",
      TransformationFiles.InRepository.writableByOthers( r.api(), ktr, "Administrator" ) );

    // A user given the file itself.
    r.node( ktr, acl( false, new RepositoryFileSid( "suzy" ), RepositoryFilePermission.ALL ) );
    assertEquals( "suzy may write " + ktr, TransformationFiles.InRepository.writableByOthers( r.api(), ktr, "Administrator" ) );
    assertEquals( "no file or folder /x.ktr", TransformationFiles.InRepository.writableByOthers( r.api(), "/x.ktr", "Administrator" ) );
  }

  @Test
  void onlyTheAdministratorRoleWithNothingInheritedIsAdminOnly() {
    RepositoryFileAcl.Builder base = new RepositoryFileAcl.Builder( "admin" ).entriesInheriting( false );
    assertTrue( AdminOnly.isAdminOnly( new RepositoryFileAcl.Builder( "admin" ).entriesInheriting( false ).ace( ADMIN, RepositoryFilePermission.ALL ).build(), "Administrator" ) );
    assertTrue( AdminOnly.isAdminOnly( base.build(), "Administrator" ), "Pentaho's stored form: no entries, nothing inherited" );
    assertFalse( AdminOnly.isAdminOnly( acl( true, null ), "Administrator" ), "inherits" );
    assertFalse( AdminOnly.isAdminOnly( acl( false, USERS, RepositoryFilePermission.READ ), "Administrator" ), "another recipient" );
    assertFalse( AdminOnly.isAdminOnly( acl( false, new RepositoryFileSid( "suzy" ), RepositoryFilePermission.READ ), "Administrator" ) );
    RepositoryFileAcl suzys = new RepositoryFileAcl.Builder( "suzy" ).entriesInheriting( false ).build();
    assertFalse( AdminOnly.isAdminOnly( suzys, "Administrator" ), "owned by someone else" );
    assertTrue( AdminOnly.isAdminOnly( suzys, "Administrator", o -> "suzy".equals( o.getName() ) ), "suzy in the administrator role" );
    assertTrue( AdminOnly.isAdminOnly( new RepositoryFileAcl.Builder( "pentahoRepoAdmin" ).entriesInheriting( false ).build(), "Administrator" ) );
    assertFalse( AdminOnly.isAdminOnly( null, "Administrator" ) );
    assertEquals( "owner USER admin, own entries, ROLE Administrator, ROLE Authenticated",
      AdminOnly.describe( acl( false, USERS, RepositoryFilePermission.READ ) ) );
  }

  @Test
  void theRulesAreReadOnlyWhileAdministratorOnly() throws Exception {
    Repo r = new Repo();
    assertEquals( TransformationRules.DEFAULT_FOLDER, TransformationRules.read( r.api() ).folder, "none saved: the defaults" );

    RepositoryFileAcl adminOnly = new RepositoryFileAcl.Builder( "admin" ).entriesInheriting( false ).ace( ADMIN, RepositoryFilePermission.ALL ).build();
    r.node( TransformationRules.SECURE_FOLDER, adminOnly );
    r.node( TransformationRules.SETTINGS, adminOnly );
    r.content.put( TransformationRules.SETTINGS, "{\"folder\":\"/public/etl\",\"allowCodeSteps\":true}" );
    TransformationRules rules = TransformationRules.read( r.api() );
    assertEquals( "/public/etl", rules.folder );
    assertTrue( rules.allowCodeSteps );

    // Loosened: someone else may write the folder. The defaults apply, code steps refused.
    r.node( TransformationRules.SECURE_FOLDER, acl( false, USERS, RepositoryFilePermission.WRITE ) );
    rules = TransformationRules.read( r.api() );
    assertEquals( TransformationRules.DEFAULT_FOLDER, rules.folder );
    assertFalse( rules.allowCodeSteps );
  }
}
