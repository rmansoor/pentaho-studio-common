/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.pentaho.studio.util.Json;

import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * The query of a saved analysis, built when it runs (CWBA-427) instead of read from the file, where it's as old as the
 * last save. The file may have been written by someone else than who it runs for, so its definition passes the same
 * checks as a chart built in a dashboard, against the cube as the current user may see it.
 */
public final class SavedAnalysis {
  /** What a reader is told when {@link #mayDiffer} (CWBA-446). */
  public static final String MAY_DIFFER = "These rows may not match the screen, because this analysis was last saved by an older version. To fix it, open the analysis and save it again.";
  /** A totals query failed (CWBA-449). */
  public static final String TOTALS_MISSING = "Some totals could not be calculated, so they are missing here.";
  /** The table couldn't be laid out (CWBA-449). */
  public static final String PLAIN_ROWS = "This table shows only plain rows, because it could not be laid out as on the screen. Subtotals and formatting may be missing.";

  private SavedAnalysis() {
  }

  /**
   * Whether the rows of a stored query, run because the analysis couldn't be built again, may not be the rows the screen
   * shows. They are the same when the query was built the way it is now, or when nothing in the analysis depends on what
   * changed since (CWBA-409): the order of its filters, and what rankings count. {@code bound} holds the hierarchies a
   * dashboard filters besides. Whoever raises {@link MdxBuilder#BUILD} has to think this list over.
   */
  public static boolean mayDiffer( JsonNode file, JsonNode exec, Collection<String> bound ) {
    if ( lacksTotals( file, exec ) ) {
      return true;
    }
    if ( exec.path( "build" ).asInt( 0 ) == MdxBuilder.BUILD ) {
      return false;
    }
    Set<String> hierarchies = new HashSet<>();
    for ( String h : bound ) {
      if ( !hierarchies.add( h ) ) {
        return true;
      }
    }
    for ( JsonNode f : file.path( "filters" ) ) {
      if ( !PLAIN_FILTERS.contains( Json.text( f, "kind", "" ) ) || !hierarchies.add( Json.text( f, "hierarchy", "" ) ) ) {
        return true;
      }
    }
    boolean totals = file.path( "options" ).path( "grandTotalRows" ).asBoolean( false );
    for ( JsonNode m : file.path( "measures" ) ) {
      String kind = Json.text( m, "kind", "" );
      if ( !Json.text( m, "sort", "" ).isEmpty() || "rank".equals( kind ) || totals && NO_TOTAL.contains( kind ) ) {
        return true;
      }
    }
    return false;
  }

  /** Subtotals and total columns a stored query from before CWBA-449 doesn't have; a grand total it does. */
  private static boolean lacksTotals( JsonNode file, JsonNode exec ) {
    return Totals.missing( file, exec ) && ( !Totals.subtotalLevels( file ).isEmpty() || Totals.wantsColumns( file ) );
  }

  /** Whether the stored query holds all that the table on screen shows, so that the server can lay it out the same (CWBA-449). */
  public static boolean hasWholeTable( JsonNode file, JsonNode exec ) {
    return !Totals.missing( file, exec );
  }

  /** Filters that only narrow a set: one per hierarchy gives the same rows in any order. */
  private static final Set<String> PLAIN_FILTERS = Set.of( "members", "captions", "contains", "relativeDate" );
  /** Measures that had a grand total before CWBA-409. */
  private static final Set<String> NO_TOTAL = Set.of( "runningSum", "pctRunningSum", "trend" );

  /** Throws with the reason when the file doesn't hold a whole definition that this cube can answer. */
  public static void check( JsonNode file, CubeModel cube ) throws InvalidSpec {
    if ( !"analysis".equals( Json.text( file, "kind", "" ) ) || file.path( "version" ).asInt( 0 ) != 1 ) {
      throw new InvalidSpec( "It isn't an analysis of a version this server can build." );
    }
    if ( Json.text( file, "cube", "" ).isBlank() || !file.path( "options" ).isObject() ) {
      throw new InvalidSpec( "Its definition isn't complete." );
    }
    AnalysisCheck.check( file, cube, AnalysisCheck.Limits.SAVED );
  }

  /** The file's {@code exec} as the browser would save it on {@code today}; what the file holds there isn't read. */
  public static ObjectNode exec( JsonNode file, CubeModel cube, LocalDate today ) throws InvalidSpec {
    check( file, cube );
    ObjectNode spec = file.deepCopy();
    spec.remove( "exec" );
    // only a dashboard's period sets this, and it holds MDX
    spec.path( "measures" ).forEach( m -> ( (ObjectNode) m ).remove( "window" ) );
    return MdxBuilder.analysisExec( spec, cube, Json.text( file, "cube", "" ), List.of(), today );
  }
}
