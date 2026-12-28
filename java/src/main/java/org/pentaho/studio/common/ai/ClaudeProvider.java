/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.core.JsonValue;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.models.beta.messages.BetaCacheControlEphemeral;
import com.anthropic.models.beta.messages.BetaContentBlock;
import com.anthropic.models.beta.messages.BetaContentBlockParam;
import com.anthropic.models.beta.messages.BetaJsonOutputFormat;
import com.anthropic.models.beta.messages.BetaMessage;
import com.anthropic.models.beta.messages.BetaMessageParam;
import com.anthropic.models.beta.messages.BetaOutputConfig;
import com.anthropic.models.beta.messages.BetaStopReason;
import com.anthropic.models.beta.messages.BetaTextBlockParam;
import com.anthropic.models.beta.messages.BetaTool;
import com.anthropic.models.beta.messages.BetaToolResultBlockParam;
import com.anthropic.models.beta.messages.BetaToolUseBlock;
import com.anthropic.models.beta.messages.BetaToolUseBlockParam;
import com.anthropic.models.beta.messages.MessageCreateParams;

/**
 * Anthropic's Claude through the official SDK (which each plugin bundles; provided here). The model's replies are kept
 * as returned, so its thinking goes back unchanged. Server-side fallbacks route a request a safety classifier declines
 * to another model; the tools, instructions and earlier turns are cached (top-level automatic caching).
 */
final class ClaudeProvider implements ChatProvider {

  private final AnthropicClient client;
  private final String model;
  private final String apiKey;

  ClaudeProvider( AiSettings s ) {
    this( s, null );
  }

  /** With {@code baseUrl} (tests): the address used in place of Anthropic's. */
  ClaudeProvider( AiSettings s, String baseUrl ) {
    AnthropicOkHttpClient.Builder b = AnthropicOkHttpClient.builder().apiKey( s.apiKey() ).timeout( Http.REQUEST );
    if ( baseUrl != null ) {
      b.baseUrl( baseUrl ).maxRetries( 0 );
    }
    this.client = b.build();
    this.model = s.model();
    this.apiKey = s.apiKey();
  }

  @Override
  public String id() {
    return AiProvider.CLAUDE.id();
  }

  @Override
  public Chat.Reply chat( Chat.Request r ) {
    BetaMessage reply;
    try {
      reply = client.beta().messages().create( params( r ) );
    } catch ( AnthropicServiceException e ) {
      throw new ProviderError( e.statusCode(), ProviderError.clean( "Anthropic answered " + e.statusCode() + ": " + e.getMessage(), apiKey ) );
    } catch ( RuntimeException e ) {
      throw new ProviderError( 0, ProviderError.clean( "Anthropic can't be reached from this server (" + e.getClass().getSimpleName() + ").", apiKey ) );
    }
    return parse( reply );
  }

  MessageCreateParams params( Chat.Request r ) {
    List<BetaMessageParam> messages = new ArrayList<>();
    for ( Chat.Message m : r.messages() ) {
      if ( m instanceof Chat.User u ) {
        messages.add( BetaMessageParam.ofUser( u.text() ) );
      } else if ( m instanceof Chat.ToolResults t ) {
        {
          List<BetaContentBlockParam> content = new ArrayList<>();
          for ( Chat.ToolResult x : t.results() ) {
            content.add( BetaContentBlockParam.ofToolResult( BetaToolResultBlockParam.builder().toolUseId( x.id() ).content( x.content() )
              .isError( x.error() ).build() ) );
          }
          if ( t.text() != null && !t.text().isBlank() ) {
            content.add( BetaContentBlockParam.ofText( BetaTextBlockParam.builder().text( t.text() ).build() ) );
          }
          messages.add( BetaMessageParam.ofUserOfContentBlockParams( content ) );
        }
      } else if ( m instanceof Chat.Assistant a ) {
        messages.add( a.raw() instanceof BetaMessageParam raw && id().equals( a.provider() ) ? raw : fromBlocks( a ) );
      }
    }
    BetaOutputConfig.Builder out = BetaOutputConfig.builder().effort( r.effort() == Chat.Effort.LOW ? BetaOutputConfig.Effort.LOW
      : r.effort() == Chat.Effort.HIGH ? BetaOutputConfig.Effort.HIGH : BetaOutputConfig.Effort.MEDIUM );
    if ( r.outputSchema() != null ) {
      BetaJsonOutputFormat.Schema.Builder s = BetaJsonOutputFormat.Schema.builder();
      r.outputSchema().forEach( ( k, v ) -> s.putAdditionalProperty( k, JsonValue.from( v ) ) );
      out.format( BetaJsonOutputFormat.builder().schema( s.build() ).build() );
    }
    MessageCreateParams.Builder p = MessageCreateParams.builder()
      .model( model )
      .maxTokens( r.maxTokens() )
      .messages( messages )
      .outputConfig( out.build() )
      .cacheControl( BetaCacheControlEphemeral.builder().build() )
      .addBeta( "server-side-fallback-2026-07-01" )
      .fallbacksDefault();
    if ( r.system() != null && !r.system().isBlank() ) {
      p.system( r.system() );
    }
    if ( !r.tools().isEmpty() ) {
      p.tools( r.tools().stream().map( t -> com.anthropic.models.beta.messages.BetaToolUnion.ofBetaTool( tool( t ) ) ).toList() );
    }
    return p.build();
  }

  @SuppressWarnings( "unchecked" )
  static BetaTool tool( Chat.Tool t ) {
    Map<String, Object> schema = t.inputSchema() == null ? Map.of() : t.inputSchema();
    BetaTool.InputSchema.Builder in = BetaTool.InputSchema.builder();
    BetaTool.InputSchema.Properties.Builder props = BetaTool.InputSchema.Properties.builder();
    Object p = schema.get( "properties" );
    if ( p instanceof Map<?, ?> pm ) {
      ( (Map<String, Object>) pm ).forEach( ( k, v ) -> props.putAdditionalProperty( k, JsonValue.from( v ) ) );
    }
    in.properties( props.build() );
    if ( schema.get( "required" ) instanceof List<?> req && !req.isEmpty() ) {
      in.required( req.stream().map( String::valueOf ).toList() );
    }
    schema.forEach( ( k, v ) -> {
      if ( !k.equals( "type" ) && !k.equals( "properties" ) && !k.equals( "required" ) ) {
        in.putAdditionalProperty( k, JsonValue.from( v ) );
      }
    } );
    return BetaTool.builder().name( t.name() ).description( t.description() == null ? "" : t.description() ).inputSchema( in.build() ).build();
  }

  /** Another provider's message for Claude: its text, then its tool calls. */
  private static BetaMessageParam fromBlocks( Chat.Assistant a ) {
    List<BetaContentBlockParam> content = new ArrayList<>();
    for ( Chat.Block b : a.blocks() ) {
      if ( b.isTool() ) {
        content.add( BetaContentBlockParam.ofToolUse( BetaToolUseBlockParam.builder().id( b.id() ).name( b.name() )
          .input( JsonValue.from( b.input() == null ? Map.of() : b.input() ) ).build() ) );
      } else if ( b.text() != null && !b.text().isEmpty() ) {
        content.add( BetaContentBlockParam.ofText( BetaTextBlockParam.builder().text( b.text() ).build() ) );
      }
    }
    return BetaMessageParam.ofAssistantOfContentBlockParams( content );
  }

  Chat.Reply parse( BetaMessage reply ) {
    List<Chat.Block> blocks = new ArrayList<>();
    for ( BetaContentBlock b : reply.content() ) {
      if ( b.isText() ) {
        blocks.add( Chat.Block.text( b.text().get().text() ) );
      } else if ( b.isToolUse() ) {
        BetaToolUseBlock u = b.toolUse().get();
        blocks.add( Chat.Block.tool( u.id(), u.name(), u._input().convert( Object.class ) ) );
      }
    }
    Chat.Usage usage = null;
    try {
      var u = reply.usage();
      usage = new Chat.Usage( u.inputTokens(), u.cacheReadInputTokens().orElse( 0L ), u.cacheCreationInputTokens().orElse( 0L ), u.outputTokens() );
    } catch ( RuntimeException e ) {
      // no usage reported
    }
    Chat.Stop stop = reply.stopReason().map( ClaudeProvider::stop ).orElse( Chat.Stop.END );
    return new Chat.Reply( new Chat.Assistant( blocks, id(), reply.toParam() ), stop, usage );
  }

  static Chat.Stop stop( BetaStopReason r ) {
    if ( r.equals( BetaStopReason.TOOL_USE ) ) {
      return Chat.Stop.TOOLS;
    }
    if ( r.equals( BetaStopReason.REFUSAL ) ) {
      return Chat.Stop.REFUSED;
    }
    if ( r.equals( BetaStopReason.MAX_TOKENS ) || r.equals( BetaStopReason.MODEL_CONTEXT_WINDOW_EXCEEDED ) ) {
      return Chat.Stop.CUT;
    }
    return Chat.Stop.END;
  }
}
