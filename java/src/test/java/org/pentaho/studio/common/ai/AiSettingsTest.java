/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.pentaho.studio.common.secrets.Secrets;

/** The shared setting's rules and its stored form (CWBA-964). */
class AiSettingsTest {

  @TempDir
  Path dir;

  static JsonNode change( String json ) throws Exception {
    return AiSettings.JSON.readTree( json );
  }

  static AiSettings claude() throws Exception {
    return AiSettings.none().with( change( "{\"provider\":\"claude\",\"model\":\"claude-opus-5-5\",\"apiKey\":\"sk-ant-1234\"}" ), "admin", 1 );
  }

  @Test
  void aKeyStaysWithItsProviderAndIsNeverShown() throws Exception {
    AiSettings s = claude();
    assertTrue( s.ready() );
    assertEquals( "sk-ant-1234", s.with( change( "{\"model\":\"claude-sonnet-5-5\"}" ), "admin", 2 ).apiKey(), "same provider: kept" );
    AiSettings moved = s.with( change( "{\"provider\":\"openai\",\"model\":\"gpt-x\"}" ), "admin", 3 );
    assertEquals( "", moved.apiKey(), "another provider never gets the saved key" );
    assertEquals( List.of( "apiKey" ), moved.missing() );
    assertEquals( "", s.with( change( "{\"clearApiKey\":true}" ), "admin", 4 ).apiKey() );
    assertFalse( s.view().toString().contains( "sk-ant-1234" ) );
    assertEquals( true, s.view().get( "keySaved" ) );
    assertFalse( s.toString().contains( "sk-ant-1234" ) );
    assertFalse( s.summary().toString().contains( "sk-ant-1234" ) );
  }

  @Test
  void eachProviderSaysWhatItStillNeeds() throws Exception {
    assertEquals( List.of( "provider" ), AiSettings.none().missing() );
    AiSettings azure = AiSettings.none().with( change( "{\"provider\":\"azure-openai\"}" ), "admin", 1 );
    assertEquals( List.of( "endpoint", "deployment", "apiVersion", "apiKey" ), azure.missing() );
    AiSettings local = AiSettings.none().with( change( "{\"provider\":\"openai-compatible\",\"model\":\"llama3\",\"endpoint\":\"http://localhost:11434/v1/\"}" ), "admin", 1 );
    assertTrue( local.ready(), "a local endpoint may need no key" );
    assertEquals( "http://localhost:11434/v1", local.endpoint() );
  }

  @Test
  void valuesAreChecked() {
    assertThrows( IllegalArgumentException.class, () -> AiSettings.none().with( change( "{\"provider\":\"acme\"}" ), "a", 1 ) );
    assertThrows( IllegalArgumentException.class, () -> AiSettings.none().with( change( "{\"provider\":\"azure-openai\",\"endpoint\":\"http://x.openai.azure.com\"}" ), "a", 1 ),
      "Azure only over https" );
    assertThrows( IllegalArgumentException.class, () -> AiSettings.none().with( change( "{\"provider\":\"openai-compatible\",\"endpoint\":\"https://u:p@host/v1\"}" ), "a", 1 ) );
    assertThrows( IllegalArgumentException.class, () -> AiSettings.none().with( change( "{\"provider\":\"openai-compatible\",\"endpoint\":\"file:///etc/passwd\"}" ), "a", 1 ) );
    assertThrows( IllegalArgumentException.class, () -> AiSettings.none().with( change( "{\"provider\":\"azure-openai\",\"deployment\":\"a/../b\"}" ), "a", 1 ) );
    assertThrows( IllegalArgumentException.class, () -> AiSettings.none().with( change( "{\"provider\":\"claude\",\"apiKey\":\"sk ant\"}" ), "a", 1 ) );
    assertThrows( IllegalArgumentException.class, () -> AiSettings.none().with( change( "{\"provider\":\"claude\",\"model\":\"a\\nb\"}" ), "a", 1 ) );
  }

  @Test
  void fieldsThatDontBelongToTheProviderAreDropped() throws Exception {
    AiSettings s = AiSettings.none().with( change( "{\"provider\":\"gemini\",\"model\":\"g\",\"endpoint\":\"https://evil.example\",\"deployment\":\"d\"}" ), "a", 1 );
    assertEquals( "", s.endpoint() );
    assertEquals( "", s.deployment() );
    assertNull( AiSettings.none().with( change( "{\"provider\":\"\"}" ), "a", 1 ).provider() );
  }

  @Test
  void theStoredKeyIsSealedForItsProvider() throws Exception {
    Secrets secrets = new Secrets( () -> dir.resolve( "studio-ai.key" ) );
    AiSettings s = claude();
    String stored = AiSettingsStore.encode( s, secrets );
    assertFalse( stored.contains( "sk-ant-1234" ) );
    JsonNode n = AiSettings.JSON.readTree( stored );
    assertEquals( 1, n.path( "version" ).asInt() );
    assertTrue( Secrets.isSealed( n.path( "apiKey" ).asText() ) );
    AiSettingsStore.Decoded back = AiSettingsStore.decode( stored, secrets );
    assertEquals( s, back.settings() );
    assertNull( back.problem() );

    // The same sealed key under another provider doesn't decrypt.
    String moved = stored.replace( "\"claude\"", "\"openai\"" );
    AiSettingsStore.Decoded d = AiSettingsStore.decode( moved, secrets );
    assertEquals( "", d.settings().apiKey() );
    assertTrue( d.problem().contains( "can't be decrypted" ) );
  }

  @Test
  void aKeyInClearANewerFormatOrJunkIsNotUsed() throws Exception {
    Secrets secrets = new Secrets( () -> dir.resolve( "studio-ai.key" ) );
    AiSettingsStore.Decoded plain = AiSettingsStore.decode( "{\"version\":1,\"provider\":\"openai\",\"model\":\"m\",\"apiKey\":\"sk-plain\"}", secrets );
    assertEquals( "", plain.settings().apiKey() );
    assertTrue( plain.problem().contains( "isn't encrypted" ) );
    AiSettingsStore.Decoded newer = AiSettingsStore.decode( "{\"version\":2,\"provider\":\"openai\"}", secrets );
    assertNull( newer.settings().provider() );
    assertTrue( newer.problem().contains( "newer version" ) );
    assertNull( AiSettingsStore.decode( "not json", secrets ).settings().provider() );
    assertNull( AiSettingsStore.decode( "{\"provider\":\"acme\"}", secrets ).settings().provider() );
  }
}
