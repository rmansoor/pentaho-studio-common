/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.pdi;

import org.pentaho.platform.api.engine.IUserRoleListService;
import org.pentaho.platform.api.repository2.unified.RepositoryFileAce;
import org.pentaho.platform.api.repository2.unified.RepositoryFileAcl;
import org.pentaho.platform.api.repository2.unified.RepositoryFileSid;
import org.pentaho.platform.engine.core.system.PentahoSystem;

import java.util.List;
import java.util.function.Predicate;

/**
 * Whether a repository file lets only administrators in (CWBA-206, CWBA-695): the check data-access applies to its
 * secure settings before it uses them, shared so that every plugin reading those settings trusts the same files.
 */
public final class AdminOnly {
  public static final String DEFAULT_ADMIN_ROLE = "Administrator";

  private AdminOnly() {
  }

  /**
   * The platform's administrator role: {@code singleTenantAdminAuthorityName} in repository.spring.properties. The id
   * must exist: for an unknown one {@link PentahoSystem} answers with any String that is published.
   */
  public static String adminRole() {
    return bean( "singleTenantAdminAuthorityName", DEFAULT_ADMIN_ROLE );
  }

  /** The platform's administrator user, who owns what is written as the system. */
  public static String adminUser() {
    return bean( "singleTenantAdminUserName", "admin" );
  }

  /**
   * Whether an ACL lets only administrators in: owned by an administrator, no inherited entries, and no entries but
   * the administrator role's. No entries at all counts (CWBA-206): that is how Pentaho stores an
   * administrators-only ACL; administrators get in implicitly.
   */
  public static boolean isAdminOnly( RepositoryFileAcl acl, String role ) {
    return isAdminOnly( acl, role, AdminOnly::adminOwner );
  }

  public static boolean isAdminOnly( RepositoryFileAcl acl, String role, Predicate<RepositoryFileSid> adminOwner ) {
    if ( acl == null || acl.isEntriesInheriting() || !adminOwner.test( acl.getOwner() ) ) {
      return false;
    }
    for ( RepositoryFileAce ace : acl.getAces() ) {
      RepositoryFileSid sid = ace.getSid();
      if ( sid.getType() != RepositoryFileSid.Type.ROLE || !role.equals( sid.getName() ) ) {
        return false;
      }
    }
    return true;
  }

  /**
   * Whether an ACL's owner is an administrator: the platform's administrator user, the repository's own admin user,
   * the administrator role, or a user in that role. With no entries, the owner alone still has full rights.
   */
  public static boolean adminOwner( RepositoryFileSid owner ) {
    if ( owner == null || owner.getName() == null ) {
      return false;
    }
    String role = adminRole();
    if ( owner.getType() == RepositoryFileSid.Type.ROLE ) {
      return role.equals( owner.getName() );
    }
    if ( owner.getName().equals( adminUser() ) || owner.getName().equals( bean( "repositoryAdminUsername", "pentahoRepoAdmin" ) ) ) {
      return true;
    }
    try {
      IUserRoleListService users = PentahoSystem.get( IUserRoleListService.class );
      List<String> roles = users == null ? null : users.getRolesForUser( null, owner.getName() );
      return roles != null && roles.contains( role );
    } catch ( RuntimeException | LinkageError e ) {
      return false;
    }
  }

  /** An ACL in a log line: its owner, whether it inherits, and its entries' recipients; nothing else. */
  public static String describe( RepositoryFileAcl acl ) {
    if ( acl == null ) {
      return "none";
    }
    RepositoryFileSid owner = acl.getOwner();
    StringBuilder b = new StringBuilder( "owner " ).append( owner == null ? "none" : owner.getType() + " " + owner.getName() )
      .append( acl.isEntriesInheriting() ? ", inherits" : ", own entries" );
    for ( RepositoryFileAce ace : acl.getAces() ) {
      b.append( ", " ).append( ace.getSid().getType() ).append( ' ' ).append( ace.getSid().getName() );
    }
    return b.toString();
  }

  static String bean( String name, String fallback ) {
    String v = null;
    try {
      v = PentahoSystem.get( String.class, name, null );
    } catch ( RuntimeException | LinkageError e ) {
      // no such bean, or no platform (tests): the default
    }
    return v == null || v.isBlank() ? fallback : v;
  }
}
