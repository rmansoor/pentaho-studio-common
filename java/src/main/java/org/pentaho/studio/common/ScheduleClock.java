/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.scheduler2.IJob;
import org.pentaho.platform.api.scheduler2.IScheduler;
import org.pentaho.platform.engine.core.system.PentahoSystem;

import java.time.Clock;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.function.Supplier;

/**
 * What day it is for a scheduled run (CWBA-407): the day in the schedule's own time zone, else in the server's. The
 * scheduler keeps the zone on the trigger and doesn't hand it to the action, so the run looks its own job up.
 */
public final class ScheduleClock {
  private static final Log LOG = LogFactory.getLog( ScheduleClock.class );
  /** The zone as a job parameter: schedulers before 11 read it from here. */
  private static final String ZONE_PARAM = "timezone";

  private ScheduleClock() {
  }

  /** Today for the job these parameters belong to. */
  public static LocalDate today( Map<String, Object> jobParams ) {
    return today( jobParams, Clock.systemDefaultZone(), () -> PentahoSystem.get( IScheduler.class, "IScheduler2", null ) );
  }

  static LocalDate today( Map<String, Object> jobParams, Clock clock, Supplier<IScheduler> scheduler ) {
    ZoneId zone = zone( jobParams, scheduler );
    return LocalDate.now( zone == null ? clock : clock.withZone( zone ) );
  }

  /** The schedule's zone; null when it has none, or this isn't a scheduled run. Never fails: a run matters more. */
  private static ZoneId zone( Map<String, Object> jobParams, Supplier<IScheduler> scheduler ) {
    Object given = jobParams.get( ZONE_PARAM );
    Object id = jobParams.get( IScheduler.RESERVEDMAPKEY_LINEAGE_ID );
    try {
      if ( given != null && !String.valueOf( given ).isBlank() ) {
        return ZoneId.of( String.valueOf( given ).trim(), ZoneId.SHORT_IDS );
      }
      IScheduler s = id == null ? null : scheduler.get();
      if ( s == null ) {
        return null;
      }
      for ( IJob job : s.getJobs( j -> j.getJobParams() != null && id.equals( j.getJobParams().get( IScheduler.RESERVEDMAPKEY_LINEAGE_ID ) ) ) ) {
        String zone = job.getJobTrigger() == null ? null : job.getJobTrigger().getTimeZone();
        if ( zone != null && !zone.isBlank() ) {
          return ZoneId.of( zone.trim(), ZoneId.SHORT_IDS );
        }
      }
    } catch ( DateTimeException e ) {
      LOG.warn( "The schedule's time zone isn't known here; using the server's: " + e.getMessage() );
    } catch ( Exception | LinkageError e ) {
      LOG.warn( "Couldn't read the schedule's time zone; using the server's", e );
    }
    return null;
  }
}
