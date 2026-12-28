/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.pentaho.platform.api.usersettings.IUserSettingService;
import org.pentaho.platform.api.usersettings.pojo.IUserSetting;
import org.pentaho.studio.util.Json;

import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ScheduleNotesTest {
  private static final Instant NOW = Instant.parse( "2026-12-16T12:00:00Z" );
  private final Map<String, String> stored = new HashMap<>();
  private int writes;

  @SuppressWarnings( "unchecked" )
  private static <T> T proxy( Class<T> type, java.util.function.BiFunction<String, Object[], Object> answer ) {
    return (T) Proxy.newProxyInstance( type.getClassLoader(), new Class<?>[] { type }, ( p, m, args ) -> answer.apply( m.getName(), args ) );
  }

  /** As in a scheduled run: one setting can't be asked for there, only the list. */
  private final IUserSettingService service = proxy( IUserSettingService.class, ( name, args ) -> {
    if ( "getUserSettings".equals( name ) ) {
      List<IUserSetting> all = new ArrayList<>();
      stored.forEach( ( k, v ) -> all.add( proxy( IUserSetting.class, ( get, none ) -> "getSettingName".equals( get ) ? k : "getSettingValue".equals( get ) ? v : null ) ) );
      return all;
    }
    if ( "setUserSetting".equals( name ) ) {
      writes++;
      stored.put( (String) args[0], (String) args[1] );
      return null;
    }
    throw new AssertionError( name );
  } );

  private void run( String schedule, boolean differ ) {
    Map<String, Object> params = new HashMap<>();
    if ( schedule != null ) {
      params.put( "lineage-id", schedule );
    }
    ScheduleNotes.rowsMayDiffer( params, differ, NOW, () -> service );
  }

  private JsonNode notes() {
    return Json.parse( stored.getOrDefault( ScheduleNotes.SETTING, "{}" ) );
  }

  @Test
  void aNoteStaysUntilARunWithoutTheProblem() {
    stored.put( "theme", "dark" );
    run( "a", true );
    run( "b", true );
    assertEquals( "rows-may-differ", notes().path( "a" ).path( "kind" ).asText() );
    assertEquals( "2026-12-16T12:00:00Z", notes().path( "a" ).path( "at" ).asText() );
    run( "a", false );
    assertFalse( notes().has( "a" ) );
    assertTrue( notes().has( "b" ) );
    assertEquals( "dark", stored.get( "theme" ) );
  }

  @Test
  void aRunWithNothingToSayWritesNothing() {
    run( "a", false );
    run( null, true );
    assertEquals( 0, writes );
  }

  @Test
  void theOldestGoFirst() {
    for ( int i = 0; i <= ScheduleNotes.MAX_NOTES; i++ ) {
      run( "s" + i, true );
    }
    assertEquals( ScheduleNotes.MAX_NOTES, notes().size() );
    assertFalse( notes().has( "s0" ) );
    assertTrue( notes().has( "s" + ScheduleNotes.MAX_NOTES ) );
  }

  private void summary( String schedule, String label, String text ) {
    Map<String, Object> params = new HashMap<>();
    if ( schedule != null ) {
      params.put( "lineage-id", schedule );
    }
    ScheduleNotes.summary( params, label, text, NOW, () -> service );
  }

  /** CWBA-1028 */
  @Test
  void theLastSummaryIsKeptAndTakenAwayWhenTheScheduleHasNone() {
    summary( "a", "Summary written by the AI assistant (Dec 16, 2026)", "Sales rose by $5." );
    JsonNode a = notes().path( "a" );
    assertEquals( "summary", a.path( "kind" ).asText() );
    assertEquals( "Summary written by the AI assistant (Dec 16, 2026)", a.path( "label" ).asText() );
    assertEquals( "Sales rose by $5.", a.path( "text" ).asText() );
    assertEquals( "2026-12-16T12:00:00Z", a.path( "at" ).asText() );

    summary( "a", null, "Summary skipped: the report shows no totals" );
    assertFalse( notes().path( "a" ).has( "label" ), "a skipped line has no label" );
    assertEquals( "Summary skipped: the report shows no totals", notes().path( "a" ).path( "text" ).asText() );

    summary( "a", null, null );
    assertFalse( notes().has( "a" ) );
    int before = writes;
    summary( "a", null, null );
    summary( null, "label", "text" );
    assertEquals( before, writes, "nothing to say, nothing written" );
  }

  /** CWBA-1028: one note per schedule, so neither the summary nor the rows warning takes the other away. */
  @Test
  void aSummaryAndTheRowsWarningLiveTogether() {
    summary( "a", "Label", "Sales rose." );
    run( "a", true );
    assertEquals( "rows-may-differ", notes().path( "a" ).path( "kind" ).asText() );
    assertEquals( "Sales rose.", notes().path( "a" ).path( "summary" ).path( "text" ).asText() );

    summary( "a", "Label", "Sales fell." ); // the next run: summary first, then the rows check
    assertEquals( "rows-may-differ", notes().path( "a" ).path( "kind" ).asText() );
    assertEquals( "Sales fell.", notes().path( "a" ).path( "summary" ).path( "text" ).asText() );

    run( "a", false );
    assertEquals( "summary", notes().path( "a" ).path( "kind" ).asText() );
    assertEquals( "Sales fell.", notes().path( "a" ).path( "text" ).asText() );
    assertEquals( "Label", notes().path( "a" ).path( "label" ).asText() );

    run( "a", true );
    summary( "a", null, null );
    assertEquals( "rows-may-differ", notes().path( "a" ).path( "kind" ).asText() );
    assertFalse( notes().path( "a" ).has( "summary" ) );
  }

  @Test
  void theRowsCheckLeavesOtherKindsAlone() {
    stored.put( ScheduleNotes.SETTING, "{\"p\":{\"kind\":\"run-failed\",\"reason\":\"FAILED\"}}" );
    run( "p", false );
    assertEquals( "run-failed", notes().path( "p" ).path( "kind" ).asText() );
    assertEquals( 0, writes );
  }

  @Test
  void aBrokenNoteOrServiceDoesntStopTheRun() {
    stored.put( ScheduleNotes.SETTING, "{oops" );
    run( "a", true );
    assertTrue( notes().has( "a" ) );
    ScheduleNotes.rowsMayDiffer( Map.of( "lineage-id", "a" ), true, NOW, () -> {
      throw new IllegalStateException( "no home folder" );
    } );
    ScheduleNotes.rowsMayDiffer( Map.of( "lineage-id", "a" ), true, NOW, () -> null );
    ScheduleNotes.summary( Map.of( "lineage-id", "a" ), "l", "t", NOW, () -> {
      throw new IllegalStateException( "no home folder" );
    } );
    ScheduleNotes.summary( null, "l", "t", NOW, () -> service );
  }
}
