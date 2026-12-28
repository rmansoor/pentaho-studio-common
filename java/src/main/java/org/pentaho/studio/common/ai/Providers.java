/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

/** The client for the shared setting's provider (CWBA-964). */
public final class Providers {

  private Providers() {
  }

  /**
   * A client for these settings.
   *
   * @throws IllegalStateException naming what is missing when the settings aren't ready
   */
  public static ChatProvider open( AiSettings s ) {
    if ( !s.ready() ) {
      throw new IllegalStateException( "The AI provider isn't set up: " + String.join( ", ", s.missing() ) + " missing." );
    }
    return switch ( s.kind() ) {
      case CLAUDE -> new ClaudeProvider( s );
      case OPENAI, AZURE_OPENAI, OPENAI_COMPATIBLE -> new ChatCompletionsProvider( s );
      case GEMINI -> new GeminiProvider( s );
      case BEDROCK -> new BedrockProvider( s );
    };
  }
}
