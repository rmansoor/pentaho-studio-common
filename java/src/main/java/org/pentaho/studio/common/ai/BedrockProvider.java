/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * AWS Bedrock's Converse API with an access key (CWBA-965): requests are signed with our own {@link SigV4}, no AWS
 * SDK. Tools are Converse tool specs; the model's own message (with any reasoning) is sent back unchanged.
 *
 * <p>Converse has no answer schema for every model: with an output schema, the instructions ask for JSON that follows
 * it, and the caller checks the answer as it does for every provider.
 */
final class BedrockProvider implements ChatProvider {

  private final URI uri;
  private final String host;
  private final String region;
  private final SigV4.Credentials credentials;
  private final String[] secrets;
  private final Supplier<ZonedDateTime> clock;

  BedrockProvider( AiSettings s ) {
    this( s, null, () -> ZonedDateTime.now( ZoneOffset.UTC ) );
  }

  /** With {@code base} (tests): the address used in place of bedrock-runtime.<region>.amazonaws.com. */
  BedrockProvider( AiSettings s, String base, Supplier<ZonedDateTime> clock ) {
    this.region = s.region();
    String root = base != null ? base : "https://bedrock-runtime." + region + ".amazonaws.com";
    this.uri = URI.create( root + "/model/" + SigV4.encode( s.model() ) + "/converse" );
    this.host = uri.getPort() < 0 ? uri.getHost() : uri.getHost() + ":" + uri.getPort();
    this.credentials = new SigV4.Credentials( s.accessKeyId(), s.apiKey(), s.sessionToken() );
    this.secrets = s.secrets();
    this.clock = clock;
  }

  @Override
  public String id() {
    return AiProvider.BEDROCK.id();
  }

  URI uri() {
    return uri;
  }

  @Override
  public Chat.Reply chat( Chat.Request r ) {
    byte[] payload = body( r ).toString().getBytes( StandardCharsets.UTF_8 );
    Map<String, String> headers = new LinkedHashMap<>( SigV4.sign( "POST", host, uri.getRawPath(), uri.getRawQuery(),
      Map.of( "content-type", "application/json" ), payload, region, "bedrock", credentials, clock.get(), true ) );
    return parse( Http.post( AiProvider.BEDROCK.label(), uri, headers, new String( payload, StandardCharsets.UTF_8 ), secrets ) );
  }

  ObjectNode body( Chat.Request r ) {
    ObjectNode body = AiSettings.JSON.createObjectNode();
    String system = r.system() == null ? "" : r.system();
    if ( r.outputSchema() != null ) {
      system = ( system.isBlank() ? "" : system + "\n\n" ) + "Answer with one JSON value only, no other text, that follows this JSON schema:\n"
        + AiSettings.JSON.valueToTree( r.outputSchema() );
    }
    if ( !system.isBlank() ) {
      body.putArray( "system" ).addObject().put( "text", system );
    }
    ArrayNode messages = body.putArray( "messages" );
    for ( Chat.Message m : r.messages() ) {
      if ( m instanceof Chat.User u ) {
        ObjectNode msg = messages.addObject().put( "role", "user" );
        msg.putArray( "content" ).addObject().put( "text", u.text() );
      } else if ( m instanceof Chat.ToolResults t ) {
        ObjectNode msg = messages.addObject().put( "role", "user" );
        ArrayNode content = msg.putArray( "content" );
        for ( Chat.ToolResult x : t.results() ) {
          ObjectNode tr = content.addObject().putObject( "toolResult" );
          tr.put( "toolUseId", x.id() );
          tr.putArray( "content" ).addObject().put( "text", x.content() );
          tr.put( "status", x.error() ? "error" : "success" );
        }
        if ( t.text() != null && !t.text().isBlank() ) {
          content.addObject().put( "text", t.text() );
        }
      } else if ( m instanceof Chat.Assistant a ) {
        messages.add( a.raw() instanceof ObjectNode raw && id().equals( a.provider() ) ? raw : fromBlocks( a ) );
      }
    }
    if ( !r.tools().isEmpty() ) {
      ArrayNode tools = body.putObject( "toolConfig" ).putArray( "tools" );
      for ( Chat.Tool t : r.tools() ) {
        ObjectNode spec = tools.addObject().putObject( "toolSpec" ).put( "name", t.name() ).put( "description", t.description() );
        spec.putObject( "inputSchema" ).set( "json", AiSettings.JSON.valueToTree( t.inputSchema() ) );
      }
    }
    body.putObject( "inferenceConfig" ).put( "maxTokens", r.maxTokens() );
    return body;
  }

  private static ObjectNode fromBlocks( Chat.Assistant a ) {
    ObjectNode msg = AiSettings.JSON.createObjectNode().put( "role", "assistant" );
    ArrayNode content = msg.putArray( "content" );
    for ( Chat.Block b : a.blocks() ) {
      if ( b.isTool() ) {
        ObjectNode tu = content.addObject().putObject( "toolUse" ).put( "toolUseId", b.id() ).put( "name", b.name() );
        tu.set( "input", AiSettings.JSON.valueToTree( b.input() == null ? Map.of() : b.input() ) );
      } else if ( b.text() != null && !b.text().isEmpty() ) {
        content.addObject().put( "text", b.text() );
      }
    }
    return msg;
  }

  Chat.Reply parse( JsonNode reply ) {
    JsonNode message = reply.path( "output" ).path( "message" );
    List<Chat.Block> blocks = new ArrayList<>();
    for ( JsonNode c : message.path( "content" ) ) {
      if ( c.has( "toolUse" ) ) {
        JsonNode tu = c.get( "toolUse" );
        Object input = AiSettings.JSON.convertValue( tu.path( "input" ).isObject() ? tu.get( "input" ) : AiSettings.JSON.createObjectNode(), Object.class );
        blocks.add( Chat.Block.tool( tu.path( "toolUseId" ).asText(), tu.path( "name" ).asText(), input ) );
      } else if ( c.path( "text" ).isTextual() && !c.path( "text" ).asText().isBlank() ) {
        blocks.add( Chat.Block.text( c.path( "text" ).asText() ) );
      }
    }
    String reason = reply.path( "stopReason" ).asText( "end_turn" );
    Chat.Stop stop = switch ( reason ) {
      case "tool_use" -> Chat.Stop.TOOLS;
      case "max_tokens", "model_context_window_exceeded" -> Chat.Stop.CUT;
      case "guardrail_intervened", "content_filtered" -> Chat.Stop.REFUSED;
      default -> Chat.Stop.END;
    };
    JsonNode u = reply.path( "usage" );
    Chat.Usage usage = u.isMissingNode() ? null : new Chat.Usage( u.path( "inputTokens" ).asLong( 0 ), u.path( "cacheReadInputTokens" ).asLong( 0 ),
      u.path( "cacheWriteInputTokens" ).asLong( 0 ), u.path( "outputTokens" ).asLong( 0 ) );
    ObjectNode kept = message.isObject() ? ( (ObjectNode) message ).deepCopy() : AiSettings.JSON.createObjectNode().put( "role", "assistant" );
    if ( !kept.has( "content" ) ) {
      kept.putArray( "content" );
    }
    return new Chat.Reply( new Chat.Assistant( blocks, id(), kept ), stop, usage );
  }
}
