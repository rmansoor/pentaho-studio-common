/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.pentaho.platform.engine.core.system.PentahoSystem;

import java.util.Map;
import java.util.function.Function;

/**
 * The Helix license answer for a plugin (CWBA-576): the state of its license id (the {@code license} in its
 * {@code helix-plugin.json}, for example {@code helix.studio-reporting}), with the reason and the end date. A plugin
 * never reads license files: it asks the server, which keeps one answer for all plugins and the console, and sees a
 * license installed or renewed without a restart.
 *
 * <pre>{@code
 * HelixLicenses.Answer a = HelixLicenses.answer( "helix.studio-reporting" );
 * if ( !a.usable() ) { ... the plugin's own rule for no license (CWBA-577) ... }
 * }</pre>
 *
 * <p>The server publishes the bean {@value #BEAN}, a {@code Function<String, Map<String, Object>>}: only JDK types cross
 * the plugin boundary, as with {@link PluginTables}, so each plugin keeps its own class loader and its own copy of this
 * library, and needs neither the license library nor any Helix class. On a server without it (an older Helix), the
 * answer is {@link #UNKNOWN}, not usable.
 */
public final class HelixLicenses {

  /** The server's bean: {@code PentahoSystem.get( Function.class, "helixLicenses", null )}. */
  public static final String BEAN = "helixLicenses";

  /** A plugin that needs no license. */
  public static final String NOT_REQUIRED = "NOT_REQUIRED";
  /** The server gave no answer (no {@value #BEAN} bean, or it failed). */
  public static final String UNKNOWN = "UNKNOWN";

  private HelixLicenses() {
  }

  /**
   * One license id's answer.
   *
   * @param licenseId as asked
   * @param state     LICENSED, TRIAL, ENDING, ENDED, NOT_LICENSED, {@value #NOT_REQUIRED} or {@value #UNKNOWN}
   * @param usable    whether the plugin may be used fully now
   * @param reason    a sentence for an administrator, in the server's caller's language; empty when there is nothing to
   *                  say
   * @param endsAt    {@code yyyy-mm-dd} (UTC), or null when it doesn't end or isn't licensed
   * @param reasonCode the reason as a stable code (CWBA-1278), for a plugin's own words or for support: for example
   *                  {@code NOT_INCLUDED}, {@code ENDED}, {@code ENDING}, {@code GRACE}, {@code NO_LICENSE}. Empty when
   *                  there is nothing to say, and from servers older than CWBA-1278.
   */
  public record Answer( String licenseId, String state, boolean usable, String reason, String endsAt,
                        String reasonCode ) {
    /** Without a code, as before CWBA-1278. */
    public Answer( String licenseId, String state, boolean usable, String reason, String endsAt ) {
      this( licenseId, state, usable, reason, endsAt, "" );
    }
  }

  /** The server's answer for {@code licenseId}; never null, never throws. */
  @SuppressWarnings( "unchecked" )
  public static Answer answer( String licenseId ) {
    Object service;
    try {
      service = PentahoSystem.get( Function.class, BEAN, null );
    } catch ( RuntimeException | LinkageError e ) {
      service = null;
    }
    return answer( licenseId, service instanceof Function ? (Function<String, Map<String, Object>>) service : null );
  }

  /** {@link #answer(String)} with the server's service given (for tests). */
  static Answer answer( String licenseId, Function<String, Map<String, Object>> service ) {
    String id = licenseId == null ? "none" : licenseId;
    if ( service == null ) {
      return new Answer( id, UNKNOWN, false, "This server gives no license answers (it is older than Helix 1.0).",
        null );
    }
    Map<String, Object> a;
    try {
      a = service.apply( licenseId );
    } catch ( RuntimeException e ) {
      return new Answer( id, UNKNOWN, false, "The server's license answer failed: " + e.getMessage(), null );
    }
    if ( a == null ) {
      return new Answer( id, UNKNOWN, false, "The server gave no license answer.", null );
    }
    Object state = a.get( "state" );
    Object reason = a.get( "reason" );
    Object endsAt = a.get( "endsAt" );
    Object asked = a.get( "licenseId" );
    Object code = a.get( "reasonCode" );
    return new Answer( asked instanceof String s ? s : id, state instanceof String s ? s : UNKNOWN,
      Boolean.TRUE.equals( a.get( "usable" ) ), reason instanceof String s ? s : "",
      endsAt instanceof String s ? s : null, code instanceof String s ? s : "" );
  }
}
