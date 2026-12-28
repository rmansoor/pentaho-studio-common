/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

/**
 * An exception whose message is a sentence for people, in the user's language: no passwords, connection addresses, SQL
 * or stack traces. A failed schedule shows it to the schedule's owner as the reason (CWBA-504). Other exceptions'
 * messages are for developers and stay in the server log.
 */
public interface ForPeople {

  /** The first exception in the chain whose message is for people, or {@code null}. */
  static String reasonIn( Throwable t ) {
    for ( int depth = 0; t != null && depth < 20; depth++, t = t.getCause() ) {
      if ( t instanceof ForPeople && t.getMessage() != null && !t.getMessage().isBlank() ) {
        return t.getMessage();
      }
    }
    return null;
  }
}
