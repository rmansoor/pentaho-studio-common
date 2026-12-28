/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.pentaho.studio.common.secrets.Secrets;

/** Bedrock: our SigV4 against AWS's published test suite, and Converse against a fake server (CWBA-965). No AWS call. */
class BedrockTest {

  /** AWS's example credentials from the Signature Version 4 test suite (not a real account). */
  static final SigV4.Credentials AWS_EXAMPLE = new SigV4.Credentials( "AKIDEXAMPLE", "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", "" );
  static final ZonedDateTime SUITE_TIME = ZonedDateTime.of( 2015, 8, 30, 12, 36, 0, 0, ZoneOffset.UTC );

  static final String SECRET = "wJalrXUtnFEMI-test-secret-0000";
  static final String TOKEN = "session-token-test-0000";

  @TempDir
  Path dir;

  @Test
  void signsAwssTestSuiteGetVanilla() {
    Map<String, String> h = SigV4.sign( "GET", "example.amazonaws.com", "/", "", Map.of(), new byte[ 0 ], "us-east-1", "service", AWS_EXAMPLE,
      SUITE_TIME, true );
    assertEquals( "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, "
      + "Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31", h.get( "Authorization" ) );
    assertEquals( "20150830T123600Z", h.get( "x-amz-date" ) );
  }

  @Test
  void signsAwssTestSuitePostVanilla() {
    Map<String, String> h = SigV4.sign( "POST", "example.amazonaws.com", "/", "", Map.of(), new byte[ 0 ], "us-east-1", "service", AWS_EXAMPLE,
      SUITE_TIME, true );
    assertTrue( h.get( "Authorization" ).endsWith( "Signature=5da7c1a2acd57cee7505fc6676e4e544621c30862966e37dddb68e92efbe5d6b" ), h.get( "Authorization" ) );
  }

  @Test
  void aModelIdWithAColonIsEncodedAndSignedEncodedTwice() {
    assertEquals( "/model/anthropic.claude-x-v1%253A0/converse", SigV4.canonicalPath( "/model/anthropic.claude-x-v1%3A0/converse", true ) );
    assertEquals( "/", SigV4.canonicalPath( "/", true ) );
    assertEquals( "a=1&b=2", SigV4.canonicalQuery( "b=2&a=1" ) );
  }

  static AiSettings bedrock( String model, String token ) {
    return new AiSettings( "bedrock", model, "", "", "", SECRET, "admin", 1, "us-east-1", "AKIATESTTESTTEST0000", token );
  }

  @Test
  void conversesWithToolsSignedAndKeepsItsOwnMessage() throws Exception {
    String toolUse = """
      {"output":{"message":{"role":"assistant","content":[
        {"reasoningContent":{"reasoningText":{"text":"hmm","signature":"sig"}}},
        {"text":"Looking."},
        {"toolUse":{"toolUseId":"tu_1","name":"lookup","input":{"name":"Gen"}}}]}},
       "stopReason":"tool_use","usage":{"inputTokens":20,"outputTokens":8,"cacheReadInputTokens":4}}""";
    String done = """
      {"output":{"message":{"role":"assistant","content":[{"text":"Done."}]}},"stopReason":"end_turn"}""";
    try ( FakeServer f = new FakeServer().answer( 200, toolUse ).answer( 200, done ) ) {
      BedrockProvider p = new BedrockProvider( bedrock( "anthropic.claude-x-v1:0", TOKEN ), f.base(), () -> SUITE_TIME );
      List<Chat.Message> history = new ArrayList<>( List.of( new Chat.User( "Find Gen" ) ) );
      Chat.Reply r = p.chat( ProvidersTest.ask( history ) );
      FakeServer.Call c = f.last();
      assertEquals( "/model/anthropic.claude-x-v1:0/converse", c.path(), "the server decodes the %3A" );
      String auth = c.header( "Authorization" );
      assertTrue( auth.startsWith( "AWS4-HMAC-SHA256 Credential=AKIATESTTESTTEST0000/20150830/us-east-1/bedrock/aws4_request, "
        + "SignedHeaders=content-type;host;x-amz-date;x-amz-security-token, Signature=" ), auth );
      assertEquals( TOKEN, c.header( "x-amz-security-token" ) );
      assertFalse( auth.contains( SECRET ) );
      // The signature is what we compute for exactly what was sent.
      String expected = SigV4.sign( "POST", f.base().substring( 7 ), "/model/anthropic.claude-x-v1%3A0/converse", null,
        Map.of( "content-type", "application/json" ), c.body().getBytes( StandardCharsets.UTF_8 ), "us-east-1", "bedrock",
        new SigV4.Credentials( "AKIATESTTESTTEST0000", SECRET, TOKEN ), SUITE_TIME, true ).get( "Authorization" );
      assertEquals( expected, auth );

      JsonNode sent = ProvidersTest.json( c.body() );
      assertEquals( "Be brief.", sent.path( "system" ).path( 0 ).path( "text" ).asText() );
      assertEquals( "lookup", sent.path( "toolConfig" ).path( "tools" ).path( 0 ).path( "toolSpec" ).path( "name" ).asText() );
      assertEquals( "object", sent.path( "toolConfig" ).path( "tools" ).path( 0 ).path( "toolSpec" ).path( "inputSchema" ).path( "json" ).path( "type" ).asText() );
      assertEquals( 1000, sent.path( "inferenceConfig" ).path( "maxTokens" ).asInt() );

      assertEquals( Chat.Stop.TOOLS, r.stop() );
      assertEquals( "Looking.", r.text() );
      assertEquals( Chat.Block.tool( "tu_1", "lookup", Map.of( "name", "Gen" ) ), r.toolCalls().get( 0 ) );
      assertEquals( new Chat.Usage( 20, 4, 0, 8 ), r.usage() );

      history.add( r.message() );
      history.add( new Chat.ToolResults( List.of( new Chat.ToolResult( "tu_1", "no such step", true ) ), null ) );
      assertEquals( "Done.", p.chat( ProvidersTest.ask( history ) ).text() );
      JsonNode msgs = ProvidersTest.json( f.last().body() ).path( "messages" );
      assertEquals( "sig", msgs.path( 1 ).path( "content" ).path( 0 ).path( "reasoningContent" ).path( "reasoningText" ).path( "signature" ).asText(),
        "the model's own message goes back with its reasoning" );
      JsonNode tr = msgs.path( 2 ).path( "content" ).path( 0 ).path( "toolResult" );
      assertEquals( "tu_1", tr.path( "toolUseId" ).asText() );
      assertEquals( "error", tr.path( "status" ).asText() );
    }
  }

  @Test
  void withoutASessionTokenNothingIsSentForIt() throws Exception {
    try ( FakeServer f = new FakeServer().answer( 200, "{\"output\":{\"message\":{\"role\":\"assistant\",\"content\":[{\"text\":\"ok\"}]}},\"stopReason\":\"end_turn\"}" ) ) {
      new BedrockProvider( bedrock( "m", "" ), f.base(), () -> SUITE_TIME ).chat( ProvidersTest.ask( List.of( new Chat.User( "x" ) ) ) );
      assertEquals( null, f.last().header( "x-amz-security-token" ) );
      assertTrue( f.last().header( "Authorization" ).contains( "SignedHeaders=content-type;host;x-amz-date," ) );
    }
  }

  @Test
  void errorsNeverCarryTheSecretOrTheToken() throws Exception {
    try ( FakeServer f = new FakeServer().answer( 403, "{\"message\":\"The security token " + TOKEN + " for " + SECRET + " is invalid.\"}" ) ) {
      BedrockProvider p = new BedrockProvider( bedrock( "m", TOKEN ), f.base(), () -> SUITE_TIME );
      ProviderError e = assertThrows( ProviderError.class, () -> p.chat( ProvidersTest.ask( List.of( new Chat.User( "x" ) ) ) ) );
      assertEquals( 403, e.status() );
      assertFalse( e.getMessage().contains( TOKEN ) || e.getMessage().contains( SECRET ), e.getMessage() );
    }
  }

  @Test
  void anOutputSchemaIsAskedForInTheInstructions() {
    BedrockProvider p = new BedrockProvider( bedrock( "m", "" ) );
    JsonNode b = p.body( new Chat.Request( "Map it.", List.of( new Chat.User( "x" ) ), List.of(), 100, Chat.Effort.LOW, Map.of( "type", "object" ) ) );
    assertTrue( b.path( "system" ).path( 0 ).path( "text" ).asText().contains( "{\"type\":\"object\"}" ) );
    assertEquals( "https://bedrock-runtime.us-east-1.amazonaws.com/model/m/converse", p.uri().toString() );
  }

  @Test
  void theSettingsCheckAwsValuesAndSealTheSecretAndToken() throws Exception {
    AiSettings s = AiSettings.none().with( AiSettingsTest.change( "{\"provider\":\"bedrock\",\"model\":\"anthropic.claude-x-v1:0\",\"region\":\"us-east-1\","
      + "\"accessKeyId\":\"AKIATESTTESTTEST0000\",\"secretAccessKey\":\"" + SECRET + "\",\"sessionToken\":\"" + TOKEN + "\"}" ), "admin", 1 );
    assertTrue( s.ready(), s.missing().toString() );
    assertEquals( SECRET, s.apiKey() );
    assertFalse( s.view().toString().contains( SECRET ) || s.view().toString().contains( TOKEN ) );
    assertEquals( true, s.view().get( "sessionTokenSaved" ) );
    assertFalse( s.toString().contains( SECRET ) || s.toString().contains( TOKEN ) );
    assertEquals( List.of( "region", "accessKeyId", "secretAccessKey" ),
      AiSettings.none().with( AiSettingsTest.change( "{\"provider\":\"bedrock\",\"model\":\"m\"}" ), "a", 1 ).missing() );
    assertThrows( IllegalArgumentException.class, () -> s.with( AiSettingsTest.change( "{\"region\":\"us-east-1.evil.com\"}" ), "a", 2 ) );
    assertThrows( IllegalArgumentException.class, () -> s.with( AiSettingsTest.change( "{\"accessKeyId\":\"akia lower\"}" ), "a", 2 ) );
    assertEquals( "", s.with( AiSettingsTest.change( "{\"clearSessionToken\":true}" ), "a", 2 ).sessionToken() );
    AiSettings moved = s.with( AiSettingsTest.change( "{\"provider\":\"openai\",\"model\":\"gpt\"}" ), "a", 3 );
    assertEquals( "", moved.apiKey() );
    assertEquals( "", moved.sessionToken() );
    assertEquals( "", moved.accessKeyId() );

    Secrets secrets = new Secrets( () -> dir.resolve( "studio-ai.key" ) );
    String stored = AiSettingsStore.encode( s, secrets );
    assertFalse( stored.contains( SECRET ) || stored.contains( TOKEN ) );
    JsonNode n = AiSettings.JSON.readTree( stored );
    assertTrue( Secrets.isSealed( n.path( "sessionToken" ).asText() ) );
    assertEquals( "AKIATESTTESTTEST0000", n.path( "accessKeyId" ).asText() );
    assertEquals( s, AiSettingsStore.decode( stored, secrets ).settings() );
  }
}
