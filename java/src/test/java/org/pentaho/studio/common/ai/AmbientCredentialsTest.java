/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * The Claude client sends the saved key and nothing from the server's environment (CWBA-964 review): a child process
 * runs with decoy ANTHROPIC_* variables (never real ones: its environment holds only what is set here) and an empty
 * home, and the fake server checks what it receives.
 */
class AmbientCredentialsTest {

  static final String DECOY_KEY = "sk-env-decoy-111111";
  static final String DECOY_TOKEN = "env-token-decoy-222222";

  @TempDir
  Path home;

  @Test
  void theClientUsesOnlyTheConfiguredKey() throws Exception {
    String done = """
      {"id":"msg_1","type":"message","role":"assistant","model":"claude-test","stop_reason":"end_turn","stop_sequence":null,
       "content":[{"type":"text","text":"ok"}],"usage":{"input_tokens":1,"output_tokens":1}}""";
    try ( FakeServer f = new FakeServer().answer( 200, done ) ) {
      ProcessBuilder pb = new ProcessBuilder( Path.of( System.getProperty( "java.home" ), "bin", "java" ).toString(), "-cp",
        System.getProperty( "java.class.path" ), EnvProbe.class.getName(), f.base() );
      Map<String, String> env = pb.environment();
      env.clear();
      env.put( "HOME", home.toString() );
      env.put( "ANTHROPIC_API_KEY", DECOY_KEY );
      env.put( "ANTHROPIC_AUTH_TOKEN", DECOY_TOKEN );
      env.put( "ANTHROPIC_BASE_URL", "http://127.0.0.1:1" );
      env.put( "ANTHROPIC_PROFILE", "decoy" );
      pb.redirectErrorStream( true );
      Process p = pb.start();
      String out = new String( p.getInputStream().readAllBytes(), StandardCharsets.UTF_8 );
      assertTrue( p.waitFor( 60, TimeUnit.SECONDS ) );
      assertEquals( 0, p.exitValue(), out );
      assertTrue( out.contains( "ok" ), out );

      assertEquals( 1, f.calls.size(), "the call went to the configured address, not ANTHROPIC_BASE_URL" );
      FakeServer.Call c = f.last();
      String sent = String.valueOf( c.header( "x-api-key" ) ) + " " + c.header( "Authorization" );
      assertTrue( ProvidersTest.KEY.equals( c.header( "x-api-key" ) ) || ( "Bearer " + ProvidersTest.KEY ).equals( c.header( "Authorization" ) ),
        "the configured key is sent" );
      assertFalse( sent.contains( DECOY_KEY ) || sent.contains( DECOY_TOKEN ), "nothing from the environment is sent" );
      assertFalse( c.headers().toString().contains( "decoy" ), "no header carries a value from the environment" );
    }
  }
}
