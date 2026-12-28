/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.util.List;

/** Run in a child process by {@link AmbientCredentialsTest}: one Claude call to the fake server named in args[0]. */
public final class EnvProbe {
  private EnvProbe() {
  }

  public static void main( String[] args ) {
    ClaudeProvider p = new ClaudeProvider( ProvidersTest.settings( AiProvider.CLAUDE, "claude-test", "", "", "", ProvidersTest.KEY ), args[ 0 ] );
    System.out.println( p.chat( new Chat.Request( null, List.of( new Chat.User( "hi" ) ), List.of(), 100 ) ).text() );
  }
}
