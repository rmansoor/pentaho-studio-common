/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.junit.jupiter.api.Test;
import org.pentaho.platform.api.scheduler2.IJob;
import org.pentaho.platform.api.scheduler2.IJobFilter;
import org.pentaho.platform.api.scheduler2.IJobTrigger;
import org.pentaho.platform.api.scheduler2.IScheduler;

import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** CWBA-407: "today" for a scheduled run is the day in the schedule's own time zone, else in the server's. */
class ScheduleClockTest {
  /** 02:30 on 1 January in London, still 31 December in New York and already 1 January, 11:30, in Tokyo. */
  private static final Clock SERVER = Clock.fixed( Instant.parse( "2027-01-01T02:30:00Z" ), ZoneId.of( "Europe/London" ) );
  private static final LocalDate DEC_31 = LocalDate.of( 2026, 12, 31 );
  private static final LocalDate JAN_1 = LocalDate.of( 2027, 1, 1 );

  @SuppressWarnings( "unchecked" )
  private static <T> T stub( Class<T> type, Map<String, Object> answers ) {
    return (T) Proxy.newProxyInstance( type.getClassLoader(), new Class<?>[] { type }, ( p, m, a ) -> {
      if ( !answers.containsKey( m.getName() ) ) {
        throw new UnsupportedOperationException( m.getName() );
      }
      return answers.get( m.getName() );
    } );
  }

  private static IJob job( String lineage, String zone ) {
    Map<String, Object> trigger = new HashMap<>();
    trigger.put( "getTimeZone", zone );
    return stub( IJob.class, Map.of( "getJobParams", Map.of( "lineage-id", lineage ), "getJobTrigger", stub( IJobTrigger.class, trigger ) ) );
  }

  private static IScheduler scheduler( IJob... jobs ) {
    return (IScheduler) Proxy.newProxyInstance( ScheduleClockTest.class.getClassLoader(), new Class<?>[] { IScheduler.class }, ( p, m, a ) -> {
      List<IJob> out = new ArrayList<>();
      for ( IJob j : jobs ) {
        if ( ( (IJobFilter) a[ 0 ] ).accept( j ) ) {
          out.add( j );
        }
      }
      return out;
    } );
  }

  @Test
  void theSchedulesOwnZone() {
    IScheduler s = scheduler( job( "other", "Asia/Tokyo" ), job( "mine", null ), job( "mine", "America/New_York" ) );
    assertEquals( DEC_31, ScheduleClock.today( Map.of( "lineage-id", "mine" ), SERVER, () -> s ) );
    assertEquals( JAN_1, ScheduleClock.today( Map.of( "lineage-id", "other" ), SERVER, () -> s ) );
    assertEquals( DEC_31, ScheduleClock.today( Map.of( "timezone", "America/New_York" ), SERVER, () -> null ) );
  }

  @Test
  void elseTheServers() {
    assertEquals( JAN_1, ScheduleClock.today( Map.of(), SERVER, () -> {
      throw new AssertionError( "a run without a schedule asks nothing" );
    } ) );
    assertEquals( JAN_1, ScheduleClock.today( Map.of( "lineage-id", "mine" ), SERVER, () -> null ) );
    assertEquals( JAN_1, ScheduleClock.today( Map.of( "lineage-id", "mine" ), SERVER, () -> scheduler( job( "mine", null ) ) ) );
    assertEquals( JAN_1, ScheduleClock.today( Map.of( "lineage-id", "mine" ), SERVER, () -> scheduler( job( "mine", "Mars/Olympus" ) ) ) );
    assertEquals( JAN_1, ScheduleClock.today( Map.of( "lineage-id", "mine" ), SERVER, () -> {
      throw new IllegalStateException( "a broken trigger" );
    } ) );
  }
}
