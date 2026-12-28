/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

/** Each provider's request and answer against a fake server: no real provider, no real key (CWBA-964). */
class ProvidersTest {

  static final String KEY = "sk-test-0123456789";
  static final Chat.Tool LOOKUP = new Chat.Tool( "lookup", "Finds a step", Map.of( "type", "object", "properties",
    Map.of( "name", Map.of( "type", "string" ) ), "required", List.of( "name" ) ) );

  static AiSettings settings( AiProvider p, String model, String endpoint, String deployment, String version, String key ) {
    return new AiSettings( p.id(), model, endpoint, deployment, version, key, "admin", 1 );
  }

  static Chat.Request ask( List<Chat.Message> messages ) {
    return new Chat.Request( "Be brief.", messages, List.of( LOOKUP ), 1000 );
  }

  static JsonNode json( String s ) throws Exception {
    return AiSettings.JSON.readTree( s );
  }

  static final String OPENAI_TOOL_CALL = """
    {"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":null,
     "tool_calls":[{"id":"call_1","type":"function","function":{"name":"lookup","arguments":"{\\"name\\":\\"Gen\\"}"}}]}}],
     "usage":{"prompt_tokens":100,"completion_tokens":7,"prompt_tokens_details":{"cached_tokens":40}}}""";
  static final String OPENAI_TEXT = """
    {"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"Done."}}]}""";

  @Test
  void openAiSendsTheKeyAsBearerAndKeepsToolCallsAcrossTurns() throws Exception {
    try ( FakeServer f = new FakeServer().answer( 200, OPENAI_TOOL_CALL ).answer( 200, OPENAI_TEXT ) ) {
      ChatCompletionsProvider p = new ChatCompletionsProvider( settings( AiProvider.OPENAI, "gpt-test", "", "", "", KEY ),
        URI.create( f.base() + "/v1/chat/completions" ) );
      List<Chat.Message> history = new ArrayList<>( List.of( new Chat.User( "Find Gen" ) ) );
      Chat.Reply r = p.chat( ask( history ) );
      FakeServer.Call c = f.last();
      assertEquals( "/v1/chat/completions", c.path() );
      assertEquals( "Bearer " + KEY, c.header( "Authorization" ) );
      JsonNode sent = json( c.body() );
      assertEquals( "gpt-test", sent.path( "model" ).asText() );
      assertEquals( "system", sent.path( "messages" ).path( 0 ).path( "role" ).asText() );
      assertEquals( "lookup", sent.path( "tools" ).path( 0 ).path( "function" ).path( "name" ).asText() );
      assertEquals( 1000, sent.path( "max_completion_tokens" ).asInt() );

      assertEquals( Chat.Stop.TOOLS, r.stop() );
      assertEquals( List.of( Chat.Block.tool( "call_1", "lookup", Map.of( "name", "Gen" ) ) ), r.toolCalls() );
      assertEquals( new Chat.Usage( 60, 40, 0, 7 ), r.usage() );

      history.add( r.message() );
      history.add( new Chat.ToolResults( List.of( new Chat.ToolResult( "call_1", "no such step", true ) ), null ) );
      Chat.Reply done = p.chat( ask( history ) );
      JsonNode second = json( f.last().body() ).path( "messages" );
      assertEquals( "call_1", second.path( 2 ).path( "tool_calls" ).path( 0 ).path( "id" ).asText(), "the assistant's own message goes back" );
      assertEquals( "tool", second.path( 3 ).path( "role" ).asText() );
      assertEquals( "Error: no such step", second.path( 3 ).path( "content" ).asText() );
      assertEquals( "Done.", done.text() );
      assertEquals( Chat.Stop.END, done.stop() );
    }
  }

  @Test
  void azureUsesTheDeploymentAddressAndTheApiKeyHeader() throws Exception {
    try ( FakeServer f = new FakeServer().answer( 200, OPENAI_TEXT ) ) {
      ChatCompletionsProvider p = new ChatCompletionsProvider( settings( AiProvider.AZURE_OPENAI, "", f.base(), "my-dep", "2024-10-21", KEY ) );
      p.chat( ask( List.of( new Chat.User( "Hi" ) ) ) );
      FakeServer.Call c = f.last();
      assertEquals( "/openai/deployments/my-dep/chat/completions", c.path() );
      assertEquals( "api-version=2024-10-21", c.query() );
      assertEquals( KEY, c.header( "api-key" ) );
      assertNull( c.header( "Authorization" ) );
      assertFalse( json( c.body() ).has( "model" ), "Azure names the deployment in the address" );
    }
  }

  @Test
  void anOpenAiCompatibleEndpointMayNeedNoKey() throws Exception {
    try ( FakeServer f = new FakeServer().answer( 200, OPENAI_TEXT ) ) {
      ChatCompletionsProvider p = new ChatCompletionsProvider( settings( AiProvider.OPENAI_COMPATIBLE, "llama3", f.base() + "/v1", "", "", "" ) );
      p.chat( ask( List.of( new Chat.User( "Hi" ) ) ) );
      FakeServer.Call c = f.last();
      assertEquals( "/v1/chat/completions", c.path() );
      assertNull( c.header( "Authorization" ) );
      assertEquals( 1000, json( c.body() ).path( "max_tokens" ).asInt() );
    }
  }

  @Test
  void geminiKeepsTheKeyOutOfTheAddressAndAnswersFunctionCallsByName() throws Exception {
    String call = """
      {"candidates":[{"finishReason":"STOP","content":{"role":"model","parts":[
        {"text":"thinking...","thought":true},
        {"functionCall":{"name":"lookup","args":{"name":"Gen"}},"thoughtSignature":"sig-1"}]}}],
       "usageMetadata":{"promptTokenCount":50,"candidatesTokenCount":5}}""";
    String text = """
      {"candidates":[{"finishReason":"STOP","content":{"role":"model","parts":[{"text":"Found it."}]}}]}""";
    try ( FakeServer f = new FakeServer().answer( 200, call ).answer( 200, text ) ) {
      GeminiProvider p = new GeminiProvider( settings( AiProvider.GEMINI, "gemini-test", "", "", "", KEY ), f.base() + "/v1beta/models/" );
      List<Chat.Message> history = new ArrayList<>( List.of( new Chat.User( "Find Gen" ) ) );
      Chat.Reply r = p.chat( ask( history ) );
      FakeServer.Call c = f.last();
      assertEquals( "/v1beta/models/gemini-test:generateContent", c.path() );
      assertNull( c.query(), "no key in the address" );
      assertEquals( KEY, c.header( "x-goog-api-key" ) );
      JsonNode sent = json( c.body() );
      assertEquals( "Be brief.", sent.path( "systemInstruction" ).path( "parts" ).path( 0 ).path( "text" ).asText() );
      assertEquals( "lookup", sent.path( "tools" ).path( 0 ).path( "functionDeclarations" ).path( 0 ).path( "name" ).asText() );
      assertEquals( Chat.Stop.TOOLS, r.stop() );
      assertEquals( 1, r.message().blocks().size(), "the thought part isn't shown" );
      Chat.Block b = r.toolCalls().get( 0 );
      assertEquals( "lookup", b.name() );

      history.add( r.message() );
      history.add( new Chat.ToolResults( List.of( new Chat.ToolResult( b.id(), "step Gen", false ) ), "thanks" ) );
      assertEquals( "Found it.", p.chat( ask( history ) ).text() );
      JsonNode contents = json( f.last().body() ).path( "contents" );
      assertEquals( "sig-1", contents.path( 1 ).path( "parts" ).path( 1 ).path( "thoughtSignature" ).asText(), "the model's content goes back as it was" );
      JsonNode fr = contents.path( 2 ).path( "parts" ).path( 0 ).path( "functionResponse" );
      assertEquals( "lookup", fr.path( "name" ).asText() );
      assertEquals( "step Gen", fr.path( "response" ).path( "content" ).asText() );
      assertEquals( "thanks", contents.path( 2 ).path( "parts" ).path( 1 ).path( "text" ).asText() );
    }
  }

  @Test
  void geminiSaysWhenItDeclines() throws Exception {
    try ( FakeServer f = new FakeServer().answer( 200, "{\"candidates\":[{\"finishReason\":\"SAFETY\",\"content\":{\"parts\":[]}}]}" ) ) {
      GeminiProvider p = new GeminiProvider( settings( AiProvider.GEMINI, "gemini-test", "", "", "", KEY ), f.base() + "/m/" );
      assertEquals( Chat.Stop.REFUSED, p.chat( ask( List.of( new Chat.User( "x" ) ) ) ).stop() );
    }
  }

  @Test
  void claudeGoesThroughTheSdkWithToolsAndKeepsItsOwnMessage() throws Exception {
    String toolUse = """
      {"id":"msg_1","type":"message","role":"assistant","model":"claude-test","stop_reason":"tool_use","stop_sequence":null,
       "content":[{"type":"text","text":"Looking."},{"type":"tool_use","id":"toolu_1","name":"lookup","input":{"name":"Gen"}}],
       "usage":{"input_tokens":20,"output_tokens":9,"cache_read_input_tokens":5,"cache_creation_input_tokens":0}}""";
    String done = """
      {"id":"msg_2","type":"message","role":"assistant","model":"claude-test","stop_reason":"end_turn","stop_sequence":null,
       "content":[{"type":"text","text":"Done."}],"usage":{"input_tokens":30,"output_tokens":2}}""";
    try ( FakeServer f = new FakeServer().answer( 200, toolUse ).answer( 200, done ) ) {
      ClaudeProvider p = new ClaudeProvider( settings( AiProvider.CLAUDE, "claude-test", "", "", "", KEY ), f.base() );
      List<Chat.Message> history = new ArrayList<>( List.of( new Chat.User( "Find Gen" ) ) );
      Chat.Reply r = p.chat( ask( history ) );
      FakeServer.Call c = f.last();
      assertEquals( "/v1/messages", c.path() );
      // The SDK sends the saved key as x-api-key, or as a bearer token to an address other than Anthropic's.
      assertTrue( KEY.equals( c.header( "x-api-key" ) ) || ( "Bearer " + KEY ).equals( c.header( "Authorization" ) ), "the saved key is what is sent" );
      JsonNode sent = json( c.body() );
      assertEquals( "claude-test", sent.path( "model" ).asText() );
      assertEquals( "lookup", sent.path( "tools" ).path( 0 ).path( "name" ).asText() );
      assertEquals( "name", sent.path( "tools" ).path( 0 ).path( "input_schema" ).path( "required" ).path( 0 ).asText() );
      assertEquals( Chat.Stop.TOOLS, r.stop() );
      assertEquals( "Looking.", r.text() );
      assertEquals( "toolu_1", r.toolCalls().get( 0 ).id() );
      assertEquals( new Chat.Usage( 20, 5, 0, 9 ), r.usage() );

      history.add( r.message() );
      history.add( new Chat.ToolResults( List.of( new Chat.ToolResult( "toolu_1", "step Gen", false ) ), null ) );
      assertEquals( "Done.", p.chat( ask( history ) ).text() );
      JsonNode msgs = json( f.last().body() ).path( "messages" );
      assertEquals( "tool_use", msgs.path( 1 ).path( "content" ).path( 1 ).path( "type" ).asText() );
      assertEquals( "tool_result", msgs.path( 2 ).path( "content" ).path( 0 ).path( "type" ).asText() );
    }
  }

  @Test
  void aConversationCanMoveToAnotherProvider() throws Exception {
    // The provider changed between turns: the earlier answer goes over as text and tool calls.
    Chat.Assistant fromClaude = new Chat.Assistant( List.of( Chat.Block.text( "Looking." ), Chat.Block.tool( "toolu_1", "lookup", Map.of( "name", "Gen" ) ) ),
      "claude", new Object() );
    try ( FakeServer f = new FakeServer().answer( 200, OPENAI_TEXT ) ) {
      ChatCompletionsProvider p = new ChatCompletionsProvider( settings( AiProvider.OPENAI, "gpt-test", "", "", "", KEY ), URI.create( f.base() + "/x" ) );
      p.chat( ask( List.of( new Chat.User( "Find Gen" ), fromClaude, new Chat.ToolResults( List.of( new Chat.ToolResult( "toolu_1", "ok", false ) ), null ) ) ) );
      JsonNode m = json( f.last().body() ).path( "messages" ).path( 2 );
      assertEquals( "Looking.", m.path( "content" ).asText() );
      assertEquals( "{\"name\":\"Gen\"}", m.path( "tool_calls" ).path( 0 ).path( "function" ).path( "arguments" ).asText() );
    }
  }

  @Test
  void errorsNeverCarryTheKeyAndAreCut() throws Exception {
    try ( FakeServer f = new FakeServer()
      .answer( 401, "{\"error\":{\"message\":\"Incorrect API key provided: " + KEY + "\"}}" )
      .answer( 502, "<html>" + "x".repeat( 2000 ) + "</html>" ) ) {
      ChatCompletionsProvider p = new ChatCompletionsProvider( settings( AiProvider.OPENAI, "gpt-test", "", "", "", KEY ), URI.create( f.base() + "/x" ) );
      ProviderError e = assertThrows( ProviderError.class, () -> p.chat( ask( List.of( new Chat.User( "x" ) ) ) ) );
      assertEquals( 401, e.status() );
      assertFalse( e.getMessage().contains( KEY ), e.getMessage() );
      assertTrue( e.getMessage().contains( "[redacted]" ) );
      ProviderError cut = assertThrows( ProviderError.class, () -> p.chat( ask( List.of( new Chat.User( "x" ) ) ) ) );
      assertEquals( 502, cut.status() );
      assertTrue( cut.getMessage().length() <= ProviderError.MAX, cut.getMessage().length() + "" );
    }
    try ( FakeServer f = new FakeServer().answer( 401, "{\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"invalid x-api-key " + KEY + "\"}}" ) ) {
      ClaudeProvider p = new ClaudeProvider( settings( AiProvider.CLAUDE, "claude-test", "", "", "", KEY ), f.base() );
      ProviderError e = assertThrows( ProviderError.class, () -> p.chat( ask( List.of( new Chat.User( "x" ) ) ) ) );
      assertEquals( 401, e.status() );
      assertFalse( e.getMessage().contains( KEY ), e.getMessage() );
    }
  }

  @Test
  void anUnreachableProviderIsStatusZero() {
    ChatCompletionsProvider p = new ChatCompletionsProvider( settings( AiProvider.OPENAI, "gpt-test", "", "", "", KEY ), URI.create( "http://127.0.0.1:1/x" ) );
    assertEquals( 0, assertThrows( ProviderError.class, () -> p.chat( ask( List.of( new Chat.User( "x" ) ) ) ) ).status() );
  }

  @Test
  void openRefusesSettingsThatArentReadyAndPicksTheClient() {
    assertThrows( IllegalStateException.class, () -> Providers.open( AiSettings.none() ) );
    assertEquals( "gemini", Providers.open( settings( AiProvider.GEMINI, "g", "", "", "", KEY ) ).id() );
    assertEquals( "azure-openai", Providers.open( settings( AiProvider.AZURE_OPENAI, "", "https://x.openai.azure.com", "d", "2024-10-21", KEY ) ).id() );
    assertEquals( "claude", Providers.open( settings( AiProvider.CLAUDE, "claude-opus-5-5", "", "", "", KEY ) ).id() );
  }
}
