/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.NullNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * OpenAI's Chat Completions, as OpenAI, Azure OpenAI and other OpenAI-compatible endpoints (Mistral, Groq, OpenRouter,
 * Ollama, vLLM…) serve it: function tools, a "tool" message per result (a failed one marked in its text, as the API has
 * no error flag). OpenAI caches repeated prefixes by itself.
 */
final class ChatCompletionsProvider implements ChatProvider {

  static final URI OPENAI = URI.create( "https://api.openai.com/v1/chat/completions" );
  /** The providers that share this format: a message from one is sent to another as it is. */
  private static final Set<String> FAMILY = Set.of( AiProvider.OPENAI.id(), AiProvider.AZURE_OPENAI.id(), AiProvider.OPENAI_COMPATIBLE.id() );

  private final AiProvider kind;
  private final URI uri;
  private final String model;
  private final String apiKey;

  ChatCompletionsProvider( AiSettings s ) {
    this( s, null );
  }

  /** With {@code base} (tests): the address used in place of OpenAI's. */
  ChatCompletionsProvider( AiSettings s, URI base ) {
    this.kind = s.kind();
    this.model = s.model();
    this.apiKey = s.apiKey();
    this.uri = switch ( kind ) {
      case OPENAI -> base != null ? base : OPENAI;
      case AZURE_OPENAI -> URI.create( s.endpoint() + "/openai/deployments/" + enc( s.deployment() ) + "/chat/completions?api-version="
        + enc( s.apiVersion() ) );
      case OPENAI_COMPATIBLE -> URI.create( s.endpoint().endsWith( "/chat/completions" ) ? s.endpoint() : s.endpoint() + "/chat/completions" );
      default -> throw new IllegalArgumentException( "Not a Chat Completions provider: " + kind );
    };
  }

  @Override
  public String id() {
    return kind.id();
  }

  URI uri() {
    return uri;
  }

  @Override
  public Chat.Reply chat( Chat.Request r ) {
    Map<String, String> headers = new LinkedHashMap<>();
    if ( kind == AiProvider.AZURE_OPENAI ) {
      headers.put( "api-key", apiKey );
    } else if ( !apiKey.isEmpty() ) {
      headers.put( "Authorization", "Bearer " + apiKey );
    }
    JsonNode reply = Http.post( kind.label(), uri, headers, body( r ).toString(), apiKey );
    return parse( reply );
  }

  ObjectNode body( Chat.Request r ) {
    ObjectNode body = AiSettings.JSON.createObjectNode();
    if ( kind != AiProvider.AZURE_OPENAI ) {
      body.put( "model", model );
    }
    ArrayNode messages = body.putArray( "messages" );
    if ( r.system() != null && !r.system().isBlank() ) {
      messages.addObject().put( "role", "system" ).put( "content", r.system() );
    }
    for ( Chat.Message m : r.messages() ) {
      if ( m instanceof Chat.User u ) {
        messages.addObject().put( "role", "user" ).put( "content", u.text() );
      } else if ( m instanceof Chat.ToolResults t ) {
        for ( Chat.ToolResult x : t.results() ) {
          messages.addObject().put( "role", "tool" ).put( "tool_call_id", x.id() ).put( "content", x.error() ? "Error: " + x.content() : x.content() );
        }
        if ( t.text() != null && !t.text().isBlank() ) {
          messages.addObject().put( "role", "user" ).put( "content", t.text() );
        }
      } else if ( m instanceof Chat.Assistant a ) {
        messages.add( a.raw() instanceof ObjectNode raw && FAMILY.contains( a.provider() ) ? raw : fromBlocks( a ) );
      }
    }
    if ( !r.tools().isEmpty() ) {
      ArrayNode tools = body.putArray( "tools" );
      for ( Chat.Tool t : r.tools() ) {
        ObjectNode f = tools.addObject().put( "type", "function" ).putObject( "function" );
        f.put( "name", t.name() ).put( "description", t.description() );
        f.set( "parameters", AiSettings.JSON.valueToTree( t.inputSchema() ) );
      }
    }
    // OpenAI's reasoning models take only max_completion_tokens; other servers mostly know max_tokens.
    body.put( kind == AiProvider.OPENAI_COMPATIBLE ? "max_tokens" : "max_completion_tokens", r.maxTokens() );
    if ( r.outputSchema() != null ) {
      ObjectNode js = body.putObject( "response_format" ).put( "type", "json_schema" ).putObject( "json_schema" );
      js.put( "name", "answer" ).put( "strict", true );
      js.set( "schema", AiSettings.JSON.valueToTree( r.outputSchema() ) );
    }
    return body;
  }

  /** Another provider's message in this format: its text, and its tool calls with their input as JSON text. */
  private static ObjectNode fromBlocks( Chat.Assistant a ) {
    ObjectNode m = AiSettings.JSON.createObjectNode().put( "role", "assistant" );
    String text = new Chat.Reply( a, Chat.Stop.END, null ).text();
    if ( text.isEmpty() ) {
      m.set( "content", NullNode.getInstance() );
    } else {
      m.put( "content", text );
    }
    ArrayNode calls = AiSettings.JSON.createArrayNode();
    for ( Chat.Block b : a.blocks() ) {
      if ( b.isTool() ) {
        ObjectNode c = calls.addObject().put( "id", b.id() ).put( "type", "function" );
        c.putObject( "function" ).put( "name", b.name() ).put( "arguments", AiSettings.JSON.valueToTree( b.input() == null ? Map.of() : b.input() ).toString() );
      }
    }
    if ( !calls.isEmpty() ) {
      m.set( "tool_calls", calls );
    }
    return m;
  }

  Chat.Reply parse( JsonNode reply ) {
    JsonNode choice = reply.path( "choices" ).path( 0 );
    JsonNode message = choice.path( "message" );
    ObjectNode kept = AiSettings.JSON.createObjectNode().put( "role", "assistant" );
    kept.set( "content", message.path( "content" ).isTextual() ? message.get( "content" ) : NullNode.getInstance() );
    List<Chat.Block> blocks = new java.util.ArrayList<>();
    String content = message.path( "content" ).asText( "" );
    if ( !content.isBlank() ) {
      blocks.add( Chat.Block.text( content ) );
    }
    ArrayNode calls = AiSettings.JSON.createArrayNode();
    for ( JsonNode call : message.path( "tool_calls" ) ) {
      if ( !"function".equals( call.path( "type" ).asText( "function" ) ) ) {
        continue;
      }
      calls.add( call );
      Object input;
      try {
        input = AiSettings.JSON.readValue( call.path( "function" ).path( "arguments" ).asText( "{}" ), Object.class );
      } catch ( Exception e ) {
        input = Map.of();
      }
      blocks.add( Chat.Block.tool( call.path( "id" ).asText(), call.path( "function" ).path( "name" ).asText(), input ) );
    }
    if ( !calls.isEmpty() ) {
      kept.set( "tool_calls", calls );
    }
    boolean refused = message.hasNonNull( "refusal" );
    if ( refused && content.isBlank() ) {
      blocks.add( Chat.Block.text( message.path( "refusal" ).asText() ) );
    }
    String finish = choice.path( "finish_reason" ).asText( "stop" );
    Chat.Stop stop = refused || "content_filter".equals( finish ) ? Chat.Stop.REFUSED
      : "length".equals( finish ) ? Chat.Stop.CUT : calls.isEmpty() ? Chat.Stop.END : Chat.Stop.TOOLS;
    JsonNode u = reply.path( "usage" );
    long cached = u.path( "prompt_tokens_details" ).path( "cached_tokens" ).asLong( 0 );
    Chat.Usage usage = u.isMissingNode() ? null
      : new Chat.Usage( u.path( "prompt_tokens" ).asLong( 0 ) - cached, cached, 0, u.path( "completion_tokens" ).asLong( 0 ) );
    return new Chat.Reply( new Chat.Assistant( blocks, kind.id(), kept ), stop, usage );
  }

  private static String enc( String s ) {
    return URLEncoder.encode( s, StandardCharsets.UTF_8 );
  }
}
