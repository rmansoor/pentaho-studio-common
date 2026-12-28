/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.engine.IPentahoSession;
import org.pentaho.platform.api.usersettings.IUserSettingService;
import org.pentaho.platform.api.usersettings.pojo.IUserSetting;
import org.pentaho.platform.engine.core.system.PentahoSessionHolder;
import org.pentaho.platform.engine.core.system.PentahoSystem;

import java.util.Optional;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * A user's email address for Studio notifications (CWBA-158 alerts, CWBA-162 comment mentions): the one place that
 * says where to write to a user. In order:
 * <ol>
 *   <li>the address the user set for themselves, user setting {@value #SETTING} (only that user can write it);</li>
 *   <li>else the address their single sign-on provider gave and marked verified, from the lookup helix-sso publishes
 *   as {@value #SSO_LOOKUP} (a {@code Function<String, String>} that answers only for a verified address);</li>
 *   <li>else none: nothing is sent.</li>
 * </ol>
 * Nothing here lists users or their addresses.
 */
public final class UserEmail {
  private static final Log LOG = LogFactory.getLog( UserEmail.class );
  public static final String SETTING = "studio.email";
  public static final String SSO_LOOKUP = "helix.verifiedEmail";
  public static final int MAX_LENGTH = 254;
  /** One plain address: no names, no lists, no spaces or angle brackets. */
  private static final Pattern ADDRESS = Pattern.compile( "^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,62}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,62}[A-Za-z0-9])?)+$" );

  private UserEmail() {
  }

  /** Whether the text is one plain address this class would use. */
  public static boolean valid( String address ) {
    return address != null && address.length() <= MAX_LENGTH && ADDRESS.matcher( address ).matches();
  }

  /** The current session user's own setting, or empty. */
  public static Optional<String> own() {
    return own( () -> PentahoSystem.get( IUserSettingService.class, PentahoSessionHolder.getSession() ) );
  }

  static Optional<String> own( Supplier<IUserSettingService> settings ) {
    try {
      IUserSettingService service = settings.get();
      if ( service == null ) {
        return Optional.empty();
      }
      // from the whole list: asking for one setting answers with the default in a scheduled run's session
      for ( IUserSetting s : service.getUserSettings() ) {
        if ( SETTING.equals( s.getSettingName() ) ) {
          String v = s.getSettingValue() == null ? "" : s.getSettingValue().trim();
          return valid( v ) ? Optional.of( v ) : Optional.empty();
        }
      }
    } catch ( Exception | LinkageError e ) {
      LOG.warn( "Couldn't read the user's email setting", e );
    }
    return Optional.empty();
  }

  /** Sets the current session user's own address; empty clears it. Throws when the text isn't one plain address. */
  public static void setOwn( String address ) {
    String v = address == null ? "" : address.trim();
    if ( !v.isEmpty() && !valid( v ) ) {
      throw new IllegalArgumentException( "Enter one email address, like name@example.com" );
    }
    IUserSettingService service = PentahoSystem.get( IUserSettingService.class, PentahoSessionHolder.getSession() );
    if ( service == null ) {
      throw new IllegalStateException( "User settings aren't available" );
    }
    service.setUserSetting( SETTING, v );
  }

  /**
   * The address to write to the current session's user: their own setting, else their verified single sign-on address.
   * A scheduled run has its owner's session, so this is the owner's.
   */
  public static Optional<String> forCurrentUser() {
    IPentahoSession s = PentahoSessionHolder.getSession();
    return of( s == null ? null : s.getName(), UserEmail::own, UserEmail::ssoLookup );
  }

  /**
   * The address to write to {@code user} (for example someone @mentioned), or null when they have none: their own
   * setting, read as them, else their verified single sign-on address. Never lists users. For server code that has
   * already checked the user may be written to (for a mention: that they can read the dashboard).
   */
  public static String of( String user ) {
    if ( user == null || user.isBlank() ) {
      return null;
    }
    IPentahoSession s = PentahoSessionHolder.getSession();
    Supplier<Optional<String>> own = s != null && user.equals( s.getName() ) ? UserEmail::own : () -> ownOf( user );
    return of( user, own, UserEmail::ssoLookup ).orElse( null );
  }

  /** Another user's own setting, read in a session of theirs (user settings are per session user). */
  static Optional<String> ownOf( String user ) {
    try {
      return org.pentaho.platform.engine.security.SecurityHelper.getInstance().runAsUser( user, UserEmail::own );
    } catch ( Exception | LinkageError e ) {
      LOG.warn( "Couldn't read a user's email setting", e );
      return Optional.empty();
    }
  }

  static Optional<String> of( String user, Supplier<Optional<String>> own, Supplier<Function<String, String>> sso ) {
    if ( user == null || user.isBlank() ) {
      return Optional.empty();
    }
    Optional<String> mine = own.get();
    if ( mine.isPresent() ) {
      return mine;
    }
    try {
      Function<String, String> lookup = sso.get();
      String v = lookup == null ? null : lookup.apply( user );
      return valid( v ) ? Optional.of( v ) : Optional.empty();
    } catch ( RuntimeException | LinkageError e ) {
      LOG.warn( "Couldn't ask single sign-on for the user's verified email", e );
      return Optional.empty();
    }
  }

  /** The lookup helix-sso publishes, or null when it isn't installed (or is older and publishes none). */
  @SuppressWarnings( "unchecked" )
  static Function<String, String> ssoLookup() {
    try {
      // by its published id only: a lookup by key falls back to any Function the server has, which must never be used
      org.pentaho.platform.api.engine.IPentahoObjectReference<Function> ref =
        PentahoSystem.getObjectReference( Function.class, null, java.util.Map.of( "id", SSO_LOOKUP ) );
      if ( ref == null || ref.getAttributes() == null || !SSO_LOOKUP.equals( ref.getAttributes().get( "id" ) ) ) {
        return null;
      }
      Object o = ref.getObject();
      return o instanceof Function ? (Function<String, String>) o : null;
    } catch ( Exception | LinkageError e ) {
      return null;
    }
  }
}
