package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.scheduler2.IScheduler;
import org.pentaho.platform.api.usersettings.IUserSettingService;
import org.pentaho.platform.api.usersettings.pojo.IUserSetting;
import org.pentaho.platform.engine.core.system.PentahoSessionHolder;
import org.pentaho.platform.engine.core.system.PentahoSystem;
import org.pentaho.studio.util.Json;

import java.time.Instant;
import java.util.Map;
import java.util.function.Supplier;

/**
 * What a schedule's owner should know about its last run (CWBA-446), kept in the owner's user setting {@link #SETTING}:
 * a JSON object from the schedule's lineage id to {@code {"kind": "rows-may-differ", "at": "<time>"}}. The console's
 * Schedules page shows it. A run has its owner's session, so nobody else's settings are touched.
 */
public final class ScheduleNotes {
  private static final Log LOG = LogFactory.getLog( ScheduleNotes.class );
  public static final String SETTING = "studio.schedule-notes";
  public static final String ROWS_MAY_DIFFER = "rows-may-differ";
  /** Entries of deleted schedules stay behind, so the oldest go when there are more than this. */
  static final int MAX_NOTES = 100;

  private ScheduleNotes() {
  }

  /** Adds or takes away the note on the schedule these parameters belong to. Never fails: the run matters more. */
  public static void rowsMayDiffer( Map<String, Object> jobParams, boolean differ ) {
    rowsMayDiffer( jobParams, differ, Instant.now(), () -> PentahoSystem.get( IUserSettingService.class, PentahoSessionHolder.getSession() ) );
  }

  static void rowsMayDiffer( Map<String, Object> jobParams, boolean differ, Instant now, Supplier<IUserSettingService> settings ) {
    Object id = jobParams.get( IScheduler.RESERVEDMAPKEY_LINEAGE_ID );
    if ( id == null || String.valueOf( id ).isBlank() ) {
      return; // run once, by hand
    }
    try {
      IUserSettingService service = settings.get();
      if ( service == null ) {
        return;
      }
      // each plugin has its own copy of this class, so the lock is on one they share
      synchronized ( IUserSettingService.class ) {
        ObjectNode notes = read( service );
        JsonNode had = notes.remove( String.valueOf( id ) );
        if ( !differ && had == null ) {
          return;
        }
        if ( differ ) {
          notes.putObject( String.valueOf( id ) ).put( "kind", ROWS_MAY_DIFFER ).put( "at", now.toString() );
          while ( notes.size() > MAX_NOTES ) {
            notes.remove( notes.fieldNames().next() );
          }
        }
        service.setUserSetting( SETTING, notes.toString() );
      }
    } catch ( Exception | LinkageError e ) {
      LOG.warn( "Couldn't keep the note for the schedule's owner", e );
    }
  }

  /** From the whole list: asking for one setting answers with the default in a scheduled run's session. */
  private static ObjectNode read( IUserSettingService service ) {
    for ( IUserSetting s : service.getUserSettings() ) {
      if ( SETTING.equals( s.getSettingName() ) && s.getSettingValue() != null && !s.getSettingValue().isBlank() ) {
        try {
          if ( Json.parse( s.getSettingValue() ) instanceof ObjectNode notes ) {
            return notes;
          }
        } catch ( Exception e ) {
          LOG.warn( "The notes on schedules can't be read; starting again" );
        }
      }
    }
    return Json.MAPPER.createObjectNode();
  }
}
