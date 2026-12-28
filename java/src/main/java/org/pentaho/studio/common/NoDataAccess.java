/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.pentaho.platform.api.engine.IPentahoSession;
import org.pentaho.platform.engine.core.system.PentahoSessionHolder;
import org.pentaho.platform.util.messages.LocaleHelper;

import java.util.Locale;

/**
 * The data model or cube of a document isn't there, or the current user may not use it (CWBA-472). Both get this one
 * answer, so nobody can find out from it which models exist. The message is for people: pages, exports and failed
 * schedules show it as it is, in the user's language.
 *
 * <p>A {@link SecurityException}, so that it is a 403 at the plugins' endpoints and crosses the plugin boundary with
 * its message (see {@link PluginQueries}).</p>
 */
public final class NoDataAccess extends SecurityException implements ForPeople {
  private static final int LONGEST_NAME = 100;

  /** @param name the model, catalog or cube as the document or the request names it, never one found on the server */
  public NoDataAccess( String name ) {
    super( text( name, language() ) );
  }

  static String text( String name, Locale locale ) {
    String n = name == null ? "" : name.trim();
    if ( n.length() > LONGEST_NAME ) {
      n = n.substring( 0, LONGEST_NAME ) + "…";
    }
    if ( locale != null && "de".equals( locale.getLanguage() ) ) {
      return "Diese Daten können nicht geöffnet werden. Das Datenmodell" + ( n.isEmpty() ? "" : " „" + n + "“" )
        + " gibt es nicht, oder Sie haben keinen Zugriff darauf. Ein Administrator kann Ihnen Zugriff geben.";
    }
    return "This data can't be opened. Its data model" + ( n.isEmpty() ? "" : " “" + n + "”" )
      + " doesn't exist, or you don't have access to it. An administrator can give you access.";
  }

  /**
   * The language the user chose in the console, which the session keeps. It comes first because a dashboard's queries run
   * on threads that have the session but not the request's language. A schedule's thread has its owner's language.
   */
  static Locale language() {
    IPentahoSession session = PentahoSessionHolder.getSession();
    Object chosen = session == null ? null : session.getAttribute( IPentahoSession.ATTRIBUTE_LOCALE_OVERRIDE );
    if ( chosen != null && !chosen.toString().isBlank() ) {
      return Locale.forLanguageTag( chosen.toString().trim().replace( '_', '-' ) );
    }
    Locale thread = LocaleHelper.getThreadLocaleOverride() != null ? LocaleHelper.getThreadLocaleOverride() : LocaleHelper.getThreadLocaleBase();
    if ( thread != null ) {
      return thread;
    }
    return session != null && session.getLocale() != null ? session.getLocale() : LocaleHelper.getLocale();
  }
}
