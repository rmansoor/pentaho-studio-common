/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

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
 * a JSON object from the schedule's lineage id to one note. The console's Schedules page shows it. A run has its
 * owner's session, so nobody else's settings are touched.
 * <ul>
 *   <li>{@code {"kind": "rows-may-differ", "at": "<time>"}}: the rows may differ from what the report showed.</li>
 *   <li>{@code {"kind": "summary", "label": "...", "text": "...", "at": "<time>"}}: the last run's scheduled summary or
 *   its "Summary skipped" line (CWBA-1028); {@code label} is missing for a skipped one.</li>
 * </ul>
 * There is one note per schedule, so when both apply the summary rides on the rows-may-differ note as {@code "summary":
 * {label, text, at}}: neither takes the other away.
 */
public final class ScheduleNotes {
  private static final Log LOG = LogFactory.getLog( ScheduleNotes.class );
  public static final String SETTING = "studio.schedule-notes";
  public static final String ROWS_MAY_DIFFER = "rows-may-differ";
  public static final String SUMMARY = "summary";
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
        String key = String.valueOf( id );
        JsonNode had = notes.get( key );
        ObjectNode summary = summaryOf( had );
        if ( differ ) {
          ObjectNode note = Json.MAPPER.createObjectNode().put( "kind", ROWS_MAY_DIFFER ).put( "at", now.toString() );
          if ( summary != null ) {
            note.set( SUMMARY, summary );
          }
          put( notes, key, note );
        } else if ( had != null && ROWS_MAY_DIFFER.equals( had.path( "kind" ).asText() ) ) {
          if ( summary != null ) {
            notes.set( key, summary.put( "kind", SUMMARY ) );
          } else {
            notes.remove( key );
          }
        } else {
          return; // nothing of ours to take away
        }
        service.setUserSetting( SETTING, notes.toString() );
      }
    } catch ( Exception | LinkageError e ) {
      LOG.warn( "Couldn't keep the note for the schedule's owner", e );
    }
  }

  /**
   * Keeps the last run's scheduled summary for its owner (CWBA-1028), or with a null {@code text} takes it away (the
   * schedule no longer has one). {@code label} is null for a "Summary skipped" line. Never fails: the run matters more.
   */
  public static void summary( Map<String, Object> jobParams, String label, String text ) {
    summary( jobParams, label, text, Instant.now(), () -> PentahoSystem.get( IUserSettingService.class, PentahoSessionHolder.getSession() ) );
  }

  static void summary( Map<String, Object> jobParams, String label, String text, Instant now, Supplier<IUserSettingService> settings ) {
    Object id = jobParams == null ? null : jobParams.get( IScheduler.RESERVEDMAPKEY_LINEAGE_ID );
    if ( id == null || String.valueOf( id ).isBlank() ) {
      return; // run once, by hand
    }
    try {
      IUserSettingService service = settings.get();
      if ( service == null ) {
        return;
      }
      synchronized ( IUserSettingService.class ) {
        ObjectNode notes = read( service );
        String key = String.valueOf( id );
        JsonNode had = notes.get( key );
        boolean rows = had != null && ROWS_MAY_DIFFER.equals( had.path( "kind" ).asText() );
        if ( text == null || text.isBlank() ) {
          if ( rows && had.has( SUMMARY ) ) {
            ( (ObjectNode) had ).remove( SUMMARY );
          } else if ( had != null && SUMMARY.equals( had.path( "kind" ).asText() ) ) {
            notes.remove( key );
          } else {
            return;
          }
        } else {
          ObjectNode summary = Json.MAPPER.createObjectNode();
          if ( label != null && !label.isBlank() ) {
            summary.put( "label", label );
          }
          summary.put( "text", text ).put( "at", now.toString() );
          if ( rows ) {
            ( (ObjectNode) had ).set( SUMMARY, summary );
          } else {
            put( notes, key, summary.put( "kind", SUMMARY ) );
          }
        }
        service.setUserSetting( SETTING, notes.toString() );
      }
    } catch ( Exception | LinkageError e ) {
      LOG.warn( "Couldn't keep the summary for the schedule's owner", e );
    }
  }

  /** The summary a note holds, as {label, text, at}, or null. */
  private static ObjectNode summaryOf( JsonNode note ) {
    if ( note == null ) {
      return null;
    }
    JsonNode s = SUMMARY.equals( note.path( "kind" ).asText() ) ? note : note.path( SUMMARY );
    if ( !s.path( "text" ).isTextual() ) {
      return null;
    }
    ObjectNode copy = Json.MAPPER.createObjectNode();
    if ( s.path( "label" ).isTextual() ) {
      copy.put( "label", s.path( "label" ).asText() );
    }
    copy.put( "text", s.path( "text" ).asText() );
    if ( s.path( "at" ).isTextual() ) {
      copy.put( "at", s.path( "at" ).asText() );
    }
    return copy;
  }

  /** Puts a note last (newest), and lets the oldest go past {@link #MAX_NOTES}. */
  private static void put( ObjectNode notes, String key, ObjectNode note ) {
    notes.remove( key );
    notes.set( key, note );
    while ( notes.size() > MAX_NOTES ) {
      notes.remove( notes.fieldNames().next() );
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
