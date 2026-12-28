/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.secrets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** CWDI-229 (from CWBA-367): secrets encrypted under a key file outside the repository, bound to where they belong. */
class SecretsTest {

  @TempDir
  Path dir;

  @Test
  void secretsRoundTripUnderAKeyFileOnlyTheServerReads() throws Exception {
    Path key = dir.resolve( "keys/studio-pipelines.key" );
    Secrets s = new Secrets( () -> key );
    String a = s.seal( "sk-ant-secret", "assistant.json/anthropicKey" );
    String b = s.seal( "sk-ant-secret", "assistant.json/anthropicKey" );
    assertTrue( a.startsWith( Secrets.PREFIX ) );
    assertFalse( a.contains( "sk-ant" ) );
    assertNotEquals( a, b, "a fresh IV each time" );
    assertEquals( "sk-ant-secret", s.unseal( a, "assistant.json/anthropicKey" ) );
    assertEquals( "rw-------", PosixFilePermissions.toString( Files.getPosixFilePermissions( key ) ) );

    // Bound to its place: moved to another field, it doesn't decrypt.
    assertThrows( Secrets.Unreadable.class, () -> s.unseal( a, "assistant.json/openaiKey" ) );
    // Changed, or never encrypted (edited into the file by hand): refused.
    String tampered = a.substring( 0, a.length() - 4 ) + ( a.endsWith( "AAAA" ) ? "BBBB" : "AAAA" );
    assertThrows( Secrets.Unreadable.class, () -> s.unseal( tampered, "assistant.json/anthropicKey" ) );
    assertThrows( Secrets.Unreadable.class, () -> s.unseal( "plain", "assistant.json/anthropicKey" ) );

    // Another server's key (or none) can't read it.
    Secrets other = new Secrets( () -> dir.resolve( "other.key" ) );
    assertThrows( Secrets.Unreadable.class, () -> other.unseal( a, "assistant.json/anthropicKey" ) );
    other.seal( "x", "c" );
    assertThrows( Secrets.Unreadable.class, () -> other.unseal( a, "assistant.json/anthropicKey" ) );

    // A second instance on the same key file reads what the first wrote.
    assertEquals( "sk-ant-secret", new Secrets( () -> key ).unseal( a, "assistant.json/anthropicKey" ) );
    assertNull( s.seal( null, "c" ) );
    assertEquals( "", s.seal( "", "c" ) );
  }

  @Test
  void aPluginsKeyFileCanBeSetAndItsNameIsChecked() {
    Path key = dir.resolve( "set.key" );
    System.setProperty( "pentaho.studio.studio-test.secretKeyFile", key.toString() );
    try {
      Secrets s = Secrets.forPlugin( "studio-test" );
      assertEquals( "v", s.unseal( s.seal( "v", "c" ), "c" ) );
      assertTrue( Files.exists( key ) );
    } finally {
      System.clearProperty( "pentaho.studio.studio-test.secretKeyFile" );
    }
    assertThrows( IllegalArgumentException.class, () -> Secrets.forPlugin( "../etc" ) );
  }
}
