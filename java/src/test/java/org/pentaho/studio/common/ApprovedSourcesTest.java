/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.pentaho.studio.util.Json;

class ApprovedSourcesTest {
  /** The server's connections now: name -> repository id ("" for one without an id). */
  final Map<String, String> now = new LinkedHashMap<>();
  Supplier<Map<String, String>> connections0;

  @BeforeEach
  void hook() {
    connections0 = ApprovedSources.connections;
    ApprovedSources.connections = () -> now;
  }

  @AfterEach
  void reset() {
    ApprovedSources.connections = connections0;
  }

  private static void write( Path f, String sql ) throws IOException {
    Files.writeString( f, "{\"sql\":" + sql + ",\"olap\":[{\"name\":\"SteelWheels\"}]}" );
  }

  @Test
  void readsTheNamesOfAType( @TempDir Path dir ) throws IOException {
    now.put( "SampleData", "id-sd" );
    Path f = dir.resolve( "sources.json" );
    assertEquals( Set.of(), ApprovedSources.names( f, ApprovedSources.SQL ) ); // none saved yet
    Files.writeString( f, "{\"sql\":[{\"name\":\"SampleData\",\"label\":\"Sample data\"},{\"name\":\" \"}],\"olap\":[{\"name\":\"SteelWheels\"}]}" );
    assertEquals( Set.of( "SampleData" ), ApprovedSources.names( f, ApprovedSources.SQL ) );
    assertEquals( Set.of( "SteelWheels" ), ApprovedSources.names( f, ApprovedSources.OLAP ) );
    assertEquals( Set.of(), ApprovedSources.names( f, "other" ) );
    Files.writeString( f, "{\"sql\":" );
    assertThrows( IOException.class, () -> ApprovedSources.names( f, ApprovedSources.SQL ) );
  }

  @Test
  void aConnectionCountsOnlyWhileItIsTheOneThatWasApproved( @TempDir Path dir ) throws IOException {
    Path f = dir.resolve( "sources.json" );
    now.put( "Sales", "id-1" );
    now.put( "HR", "id-2" );
    write( f, "[{\"name\":\"Sales\",\"id\":\"id-1\"},{\"name\":\"HR\",\"id\":\"id-2\"}]" );
    assertEquals( Set.of( "Sales", "HR" ), ApprovedSources.names( f, ApprovedSources.SQL ) );
    // deleted, then made again with the same name: a new id
    now.put( "Sales", "id-9" );
    assertEquals( Set.of( "HR" ), ApprovedSources.names( f, ApprovedSources.SQL ) );
    // renamed: the id moves to another name
    now.remove( "HR" );
    now.put( "People", "id-2" );
    assertEquals( Set.of(), ApprovedSources.names( f, ApprovedSources.SQL ) );
    // the cubes aren't tied to connections
    assertEquals( Set.of( "SteelWheels" ), ApprovedSources.names( f, ApprovedSources.OLAP ) );
  }

  @Test
  void aConnectionWithoutAnIdCountsByName( @TempDir Path dir ) throws IOException {
    Path f = dir.resolve( "sources.json" );
    now.put( "Listed", "" );
    write( f, "[{\"name\":\"Listed\",\"id\":\"\"}]" );
    assertEquals( Set.of( "Listed" ), ApprovedSources.names( f, ApprovedSources.SQL ) );
    now.put( "Listed", "id-3" ); // another connection, with an id, took the name
    assertEquals( Set.of(), ApprovedSources.names( f, ApprovedSources.SQL ) );
  }

  @Test
  void aListFromBeforeCountsOnlyForConnectionsThatExist( @TempDir Path dir ) throws IOException {
    Path f = dir.resolve( "sources.json" );
    write( f, "[{\"name\":\"Sales\"},{\"name\":\"Gone\"}]" );
    now.put( "Sales", "id-1" );
    assertEquals( Set.of( "Sales" ), ApprovedSources.names( f, ApprovedSources.SQL ) );
    ApprovedSources.Current c = ApprovedSources.current( Json.parse( "[{\"name\":\"Sales\"},{\"name\":\"Gone\"},{\"name\":\"Old\",\"id\":\"x\"}]" ), now );
    assertEquals( List.of( "Sales" ), c.tied );
    assertEquals( List.of( "Gone" ), c.unknown );
    assertEquals( List.of( "Old" ), c.stale );
    assertTrue( c.changed() );
    assertEquals( "[{\"name\":\"Sales\",\"id\":\"id-1\"}]", c.entries.toString() );
  }

  @Test
  void withoutTheServersConnectionsNoConnectionCounts( @TempDir Path dir ) throws IOException {
    Path f = dir.resolve( "sources.json" );
    write( f, "[{\"name\":\"Sales\",\"id\":\"id-1\"}]" );
    ApprovedSources.connections = () -> null;
    assertThrows( IllegalStateException.class, () -> ApprovedSources.names( f, ApprovedSources.SQL ) );
    // the cubes are still read
    assertEquals( Set.of( "SteelWheels" ), ApprovedSources.names( f, ApprovedSources.OLAP ) );
  }

  @Test
  void savingTiesEachEntryToTheConnectionThatHasItsName() {
    now.put( "Sales", "id-1" );
    var bound = ApprovedSources.bind( Json.parse( "[{\"name\":\"Sales\",\"label\":\"S\",\"id\":\"forged\"},{\"name\":\"Nope\"}]" ), now );
    // an id a client sends isn't believed; a name no connection has is left out
    assertEquals( "[{\"name\":\"Sales\",\"label\":\"S\",\"id\":\"id-1\"}]", bound.toString() );
    assertFalse( ApprovedSources.counts( Json.parse( "{\"name\":\"Sales\",\"id\":\"forged\"}" ), now ) );
    assertTrue( ApprovedSources.counts( Json.parse( "{\"name\":\"Sales\"}" ), now ) );
  }

  /** CWBA-1296: whichever plugin reads the list first keeps it current, so every plugin sees the same list after. */
  @Test
  void theFirstReaderTiesOldEntriesAndDropsGoneOnes( @TempDir Path dir ) throws IOException {
    Path f = dir.resolve( "sources.json" );
    write( f, "[{\"name\":\"Sales\",\"label\":\"Sales\"},{\"name\":\"Gone\"},{\"name\":\"Old\",\"id\":\"x\"}]" );
    now.put( "Sales", "id-1" );
    assertEquals( Set.of( "Sales" ), ApprovedSources.names( f, ApprovedSources.SQL ) );
    com.fasterxml.jackson.databind.JsonNode stored = Json.parse( Files.readString( f ) );
    assertEquals( "[{\"name\":\"Sales\",\"label\":\"Sales\",\"id\":\"id-1\"}]", stored.path( "sql" ).toString() );
    assertEquals( "[{\"name\":\"SteelWheels\"}]", stored.path( "olap" ).toString(), "other kinds are kept as they were" );
    // tied now: made again under the same name, it no longer counts
    now.put( "Sales", "id-9" );
    assertEquals( Set.of(), ApprovedSources.names( f, ApprovedSources.SQL ) );
  }

  @Test
  void aListThatIsCurrentIsNotWritten( @TempDir Path dir ) throws IOException {
    Path f = dir.resolve( "sources.json" );
    write( f, "[{\"name\":\"Sales\",\"id\":\"id-1\"}]" );
    now.put( "Sales", "id-1" );
    java.nio.file.attribute.FileTime before = java.nio.file.attribute.FileTime.fromMillis( 1_000_000L );
    Files.setLastModifiedTime( f, before );
    assertEquals( Set.of( "Sales" ), ApprovedSources.names( f, ApprovedSources.SQL ) );
    assertEquals( before, Files.getLastModifiedTime( f ) );
    // the cubes are never written back
    ApprovedSources.names( f, ApprovedSources.OLAP );
    assertEquals( before, Files.getLastModifiedTime( f ) );
  }

  @Test
  void withoutTheServersConnectionsTheListIsLeftAlone( @TempDir Path dir ) throws IOException {
    Path f = dir.resolve( "sources.json" );
    write( f, "[{\"name\":\"Sales\"}]" );
    String before = Files.readString( f );
    ApprovedSources.connections = () -> null;
    assertThrows( IllegalStateException.class, () -> ApprovedSources.names( f, ApprovedSources.SQL ) );
    assertEquals( before, Files.readString( f ) );
  }

  @Test
  void aConnectionSavedThroughBindCounts() {
    now.put( "Sales", "id-1" );
    now.put( "Listed", "" );
    com.fasterxml.jackson.databind.node.ArrayNode saved = ApprovedSources.bind(
      Json.parse( "[{\"name\":\"Sales\",\"id\":\"forged\"},{\"name\":\"Listed\"},{\"name\":\"Nowhere\"}]" ), now );
    assertEquals( 2, saved.size(), "a name no connection has is left out" );
    assertEquals( "id-1", saved.get( 0 ).path( "id" ).asText(), "the id a client sent isn't believed" );
    for ( com.fasterxml.jackson.databind.JsonNode e : saved ) {
      assertTrue( ApprovedSources.counts( e, now ), e.toString() );
    }
  }
}

