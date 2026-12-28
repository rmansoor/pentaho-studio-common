/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

/** A provider's failed call: its HTTP status (401, 429, 500…; 0 when it can't be reached) and a short message. */
public final class ProviderError extends RuntimeException {
  private final int status;

  public ProviderError( int status, String message ) {
    super( message );
    this.status = status;
  }

  public int status() {
    return status;
  }

  /** The most characters of a provider's message we pass on. */
  static final int MAX = 300;

  /**
   * A provider's message as we pass it on: every secret replaced (a provider may quote the key it refused), control
   * characters removed, and cut to {@link #MAX} characters.
   */
  static String clean( String message, String... secrets ) {
    String m = message == null ? "" : message;
    for ( String s : secrets ) {
      if ( s != null && s.length() >= 4 ) {
        m = m.replace( s, "[redacted]" );
      }
    }
    m = m.replaceAll( "[\\p{Cntrl}&&[^\\n\\t]]", "" ).strip();
    return m.length() > MAX ? m.substring( 0, MAX - 1 ) + "…" : m;
  }
}
