/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.mdx;

/** A definition the server won't run, with a message for the person who built it. */
public final class InvalidSpec extends Exception {
  private static final long serialVersionUID = 1L;

  public InvalidSpec( String message ) {
    super( message );
  }
}
