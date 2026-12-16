package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.pentaho.studio.util.Json;

import java.time.LocalDate;
import java.util.List;

/**
 * The query of a saved analysis, built when it runs (CWBA-427) instead of read from the file, where it's as old as the
 * last save. The file may have been written by someone else than who it runs for, so its definition passes the same
 * checks as a chart built in a dashboard, against the cube as the current user may see it.
 */
public final class SavedAnalysis {
  private SavedAnalysis() {
  }

  /** Throws with the reason when the file doesn't hold a whole definition that this cube can answer. */
  public static void check( JsonNode file, CubeModel cube ) throws InvalidSpec {
    if ( !"analysis".equals( Json.text( file, "kind", "" ) ) || file.path( "version" ).asInt( 0 ) != 1 ) {
      throw new InvalidSpec( "It isn't an analysis of a version this server can build." );
    }
    if ( Json.text( file, "cube", "" ).isBlank() || !file.path( "options" ).isObject() ) {
      throw new InvalidSpec( "Its definition isn't complete." );
    }
    AnalysisCheck.check( file, cube );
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
