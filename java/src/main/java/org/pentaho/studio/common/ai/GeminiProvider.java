/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * Google Gemini's generateContent, with the key in the x-goog-api-key header (never in the address, where logs would
 * keep it). Function calls and their responses are matched by name; the model's own content (with its thought
 * signatures) is sent back unchanged.
 */
final class GeminiProvider implements ChatProvider {

  static final String BASE = "https://generativelanguage.googleapis.com/v1beta/models/";
  private static final Set<String> REFUSALS = Set.of( "SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "IMAGE_SAFETY" );
  private static final AtomicLong CALLS = new AtomicLong();

  private final URI uri;
  private final String apiKey;

  GeminiProvider( AiSettings s ) {
    this( s, null );
  }

  GeminiProvider( AiSettings s, String base ) {
    String m = s.model().startsWith( "models/" ) ? s.model().substring( 7 ) : s.model();
    this.uri = URI.create( ( base == null ? BASE : base ) + URLEncoder.encode( m, StandardCharsets.UTF_8 ) + ":generateContent" );
    this.apiKey = s.apiKey();
  }

  @Override
  public String id() {
    return AiProvider.GEMINI.id();
  }

  URI uri() {
    return uri;
  }

  @Override
  public Chat.Reply chat( Chat.Request r ) {
    return parse( Http.post( AiProvider.GEMINI.label(), uri, Map.of( "x-goog-api-key", apiKey ), body( r ).toString(), apiKey ) );
  }

  ObjectNode body( Chat.Request r ) {
    ObjectNode body = AiSettings.JSON.createObjectNode();
    if ( r.system() != null && !r.system().isBlank() ) {
      body.putObject( "systemInstruction" ).putArray( "parts" ).addObject().put( "text", r.system() );
    }
    // A function response names its function: find it from the call's id.
    Map<String, String> names = new HashMap<>();
    ArrayNode contents = body.putArray( "contents" );
    for ( Chat.Message m : r.messages() ) {
      if ( m instanceof Chat.User u ) {
        userText( contents, u.text() );
      } else if ( m instanceof Chat.ToolResults t ) {
        {
          ObjectNode c = contents.addObject().put( "role", "user" );
          ArrayNode parts = c.putArray( "parts" );
          for ( Chat.ToolResult x : t.results() ) {
            ObjectNode fr = parts.addObject().putObject( "functionResponse" );
            fr.put( "name", names.getOrDefault( x.id(), "unknown" ) );
            if ( x.id() != null && !x.id().startsWith( "gemini-" ) ) {
              fr.put( "id", x.id() );
            }
            fr.putObject( "response" ).put( x.error() ? "error" : "content", x.content() );
          }
          if ( t.text() != null && !t.text().isBlank() ) {
            parts.addObject().put( "text", t.text() );
          }
        }
      } else if ( m instanceof Chat.Assistant a ) {
        a.blocks().stream().filter( Chat.Block::isTool ).forEach( b -> names.put( b.id(), b.name() ) );
        contents.add( a.raw() instanceof ObjectNode raw && id().equals( a.provider() ) ? raw : fromBlocks( a ) );
      }
    }
    if ( !r.tools().isEmpty() ) {
      ArrayNode decls = body.putArray( "tools" ).addObject().putArray( "functionDeclarations" );
      for ( Chat.Tool t : r.tools() ) {
        ObjectNode d = decls.addObject().put( "name", t.name() ).put( "description", t.description() );
        d.set( "parametersJsonSchema", AiSettings.JSON.valueToTree( t.inputSchema() ) );
      }
    }
    ObjectNode config = body.putObject( "generationConfig" ).put( "maxOutputTokens", r.maxTokens() );
    if ( r.outputSchema() != null ) {
      config.put( "responseMimeType", "application/json" );
      config.set( "responseJsonSchema", AiSettings.JSON.valueToTree( r.outputSchema() ) );
    }
    return body;
  }

  private static void userText( ArrayNode contents, String text ) {
    contents.addObject().put( "role", "user" ).putArray( "parts" ).addObject().put( "text", text );
  }

  private static ObjectNode fromBlocks( Chat.Assistant a ) {
    ObjectNode c = AiSettings.JSON.createObjectNode().put( "role", "model" );
    ArrayNode parts = c.putArray( "parts" );
    for ( Chat.Block b : a.blocks() ) {
      if ( b.isTool() ) {
        ObjectNode fc = parts.addObject().putObject( "functionCall" ).put( "name", b.name() );
        fc.set( "args", AiSettings.JSON.valueToTree( b.input() == null ? Map.of() : b.input() ) );
      } else if ( b.text() != null ) {
        parts.addObject().put( "text", b.text() );
      }
    }
    return c;
  }

  Chat.Reply parse( JsonNode reply ) {
    JsonNode candidate = reply.path( "candidates" ).path( 0 );
    JsonNode content = candidate.path( "content" );
    List<Chat.Block> blocks = new ArrayList<>();
    boolean calls = false;
    for ( JsonNode p : content.path( "parts" ) ) {
      if ( p.path( "thought" ).asBoolean( false ) ) {
        continue;
      }
      if ( p.has( "functionCall" ) ) {
        JsonNode fc = p.get( "functionCall" );
        String id = fc.path( "id" ).asText( "" );
        if ( id.isEmpty() ) {
          id = "gemini-" + CALLS.incrementAndGet();
        }
        Object args = AiSettings.JSON.convertValue( fc.path( "args" ).isObject() ? fc.get( "args" ) : AiSettings.JSON.createObjectNode(), Object.class );
        blocks.add( Chat.Block.tool( id, fc.path( "name" ).asText(), args ) );
        calls = true;
      } else if ( p.path( "text" ).isTextual() && !p.path( "text" ).asText().isBlank() ) {
        blocks.add( Chat.Block.text( p.path( "text" ).asText() ) );
      }
    }
    String finish = candidate.path( "finishReason" ).asText( "STOP" );
    boolean blocked = reply.path( "promptFeedback" ).hasNonNull( "blockReason" );
    Chat.Stop stop = blocked || REFUSALS.contains( finish ) ? Chat.Stop.REFUSED
      : "MAX_TOKENS".equals( finish ) ? Chat.Stop.CUT : calls ? Chat.Stop.TOOLS : Chat.Stop.END;
    JsonNode u = reply.path( "usageMetadata" );
    long cached = u.path( "cachedContentTokenCount" ).asLong( 0 );
    Chat.Usage usage = u.isMissingNode() ? null
      : new Chat.Usage( u.path( "promptTokenCount" ).asLong( 0 ) - cached, cached, 0,
        u.path( "candidatesTokenCount" ).asLong( 0 ) + u.path( "thoughtsTokenCount" ).asLong( 0 ) );
    ObjectNode kept = content.isObject() ? ( (ObjectNode) content ).deepCopy() : AiSettings.JSON.createObjectNode().put( "role", "model" );
    if ( !kept.has( "role" ) ) {
      kept.put( "role", "model" );
    }
    if ( !kept.has( "parts" ) ) {
      kept.putArray( "parts" );
    }
    return new Chat.Reply( new Chat.Assistant( blocks, id(), kept ), stop, usage );
  }
}
