/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.util.List;
import java.util.Map;

/**
 * A conversation with a language model, the same for every provider (CWBA-964): instructions, messages and the tools
 * the model may call go in; text, tool calls and why it stopped come out. A provider's own reply is kept with the
 * assistant's message and sent back unchanged on the next turn, so what only that provider understands (Claude's
 * thinking, Gemini's thought signatures) survives the round trip.
 */
public final class Chat {

  private Chat() {
  }

  /** A tool the model may call: its name, what it does, and a JSON schema of its input. */
  public record Tool( String name, String description, Map<String, Object> inputSchema ) {
  }

  /** How hard the model should think, where the provider lets us say. */
  public enum Effort { LOW, MEDIUM, HIGH }

  /**
   * One call: the instructions, the conversation so far (oldest first, ending with the user's or the tools' turn),
   * the tools offered, the most output tokens, and optionally a JSON schema the answer must follow (no tools then).
   */
  public record Request( String system, List<Message> messages, List<Tool> tools, int maxTokens, Effort effort,
                         Map<String, Object> outputSchema ) {
    public Request {
      messages = List.copyOf( messages );
      tools = tools == null ? List.of() : List.copyOf( tools );
      effort = effort == null ? Effort.MEDIUM : effort;
      if ( maxTokens <= 0 ) {
        throw new IllegalArgumentException( "maxTokens must be positive" );
      }
    }

    public Request( String system, List<Message> messages, List<Tool> tools, int maxTokens ) {
      this( system, messages, tools, maxTokens, Effort.MEDIUM, null );
    }
  }

  /** A message in the conversation. */
  public sealed interface Message permits User, ToolResults, Assistant {
  }

  /** What the user said. */
  public record User( String text ) implements Message {
  }

  /** A tool call's outcome: the call's id, what came back, and whether it failed. */
  public record ToolResult( String id, String content, boolean error ) {
  }

  /** The answers to the model's tool calls, and anything the user said with them (may be null). */
  public record ToolResults( List<ToolResult> results, String text ) implements Message {
    public ToolResults {
      results = List.copyOf( results );
    }
  }

  /**
   * What the model said: its blocks, and the provider's own message ({@code raw}), sent back as it is. A message
   * from another provider is sent as its blocks instead.
   */
  public record Assistant( List<Block> blocks, String provider, Object raw ) implements Message {
    public Assistant {
      blocks = List.copyOf( blocks );
    }
  }

  /** A text ({@code type} "text") or a tool call ("tool": its id, the tool's name and its input). */
  public record Block( String type, String text, String id, String name, Object input ) {
    public static Block text( String text ) {
      return new Block( "text", text, null, null, null );
    }

    public static Block tool( String id, String name, Object input ) {
      return new Block( "tool", null, id, name, input );
    }

    public boolean isTool() {
      return "tool".equals( type );
    }
  }

  /** Why the model stopped: done, waiting for tool results, out of tokens, or declined. */
  public enum Stop { END, TOOLS, CUT, REFUSED }

  /** Tokens used, where the provider says (cache figures 0 where it doesn't). */
  public record Usage( long input, long cacheRead, long cacheWrite, long output ) {
  }

  /** The model's answer: its message (to keep in the conversation), why it stopped, and what it used (may be null). */
  public record Reply( Assistant message, Stop stop, Usage usage ) {
    /** The answer's text, its text blocks joined. */
    public String text() {
      StringBuilder b = new StringBuilder();
      for ( Block x : message.blocks() ) {
        if ( !x.isTool() && x.text() != null ) {
          b.append( b.isEmpty() ? "" : "\n\n" ).append( x.text() );
        }
      }
      return b.toString();
    }

    public List<Block> toolCalls() {
      return message.blocks().stream().filter( Block::isTool ).toList();
    }
  }
}
