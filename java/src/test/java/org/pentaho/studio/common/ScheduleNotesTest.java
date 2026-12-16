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

  @Test
  void aBrokenNoteOrServiceDoesntStopTheRun() {
    stored.put( ScheduleNotes.SETTING, "{oops" );
    run( "a", true );
    assertTrue( notes().has( "a" ) );
    ScheduleNotes.rowsMayDiffer( Map.of( "lineage-id", "a" ), true, NOW, () -> {
      throw new IllegalStateException( "no home folder" );
    } );
    ScheduleNotes.rowsMayDiffer( Map.of( "lineage-id", "a" ), true, NOW, () -> null );
  }
}
