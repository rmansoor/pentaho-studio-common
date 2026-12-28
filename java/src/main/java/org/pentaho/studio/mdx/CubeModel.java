/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.mdx;

import com.fasterxml.jackson.databind.JsonNode;
import org.pentaho.studio.util.Json;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** A cube's names as the analytics plugin describes them to the current user: what a query may use. */
public final class CubeModel {
  public final Set<String> measures = new HashSet<>();
  public final Map<String, String> measureCaptions = new HashMap<>();
  public final Map<String, String> measureAggregators = new HashMap<>();
  /** For an average: the cube's sum and count of the same column, which make it too (CWBA-416). */
  public final Map<String, String[]> averageOf = new HashMap<>();
  public final Map<String, String> levelHierarchy = new HashMap<>();
  public final Map<String, Level> levels = new HashMap<>();
  /** The levels in the order the cube lists them (dimension, hierarchy, level). */
  public final List<Level> levelList = new ArrayList<>();
  public final Set<String> hierarchies = new HashSet<>();
  /** Each hierarchy in the cube's order, and whether it has an All member (false only when the cube says so). */
  public final Map<String, Boolean> hasAll = new java.util.LinkedHashMap<>();

  public CubeModel( JsonNode meta ) {
    for ( JsonNode m : meta.path( "measures" ) ) {
      String u = Json.text( m, "uniqueName", "" );
      measures.add( u );
      if ( !m.path( "caption" ).isMissingNode() ) {
        measureCaptions.put( u, Json.text( m, "caption", u ) );
      }
      if ( m.path( "aggregator" ).isTextual() ) {
        measureAggregators.put( u, m.path( "aggregator" ).asText() );
      }
      JsonNode of = m.path( "averageOf" );
      if ( of.path( "sum" ).isTextual() && of.path( "count" ).isTextual() ) {
        averageOf.put( u, new String[] { of.path( "sum" ).asText(), of.path( "count" ).asText() } );
      }
    }
    for ( JsonNode d : meta.path( "dimensions" ) ) {
      for ( JsonNode h : d.path( "hierarchies" ) ) {
        String hier = Json.text( h, "uniqueName", "" );
        hierarchies.add( hier );
        hasAll.put( hier, h.path( "hasAll" ).asBoolean( true ) );
        for ( JsonNode l : h.path( "levels" ) ) {
          String u = Json.text( l, "uniqueName", "" );
          levelHierarchy.put( u, hier );
          String df = l.path( "dateFormat" ).isTextual() && !l.path( "dateFormat" ).asText().isEmpty() ? l.path( "dateFormat" ).asText() : null;
          Level lv = new Level( u, hier, Json.text( h, "caption", "" ), Json.text( d, "caption", "" ), Json.text( l, "caption", "" ), l.path( "depth" ).asInt( 0 ),
            Json.text( l, "levelType", "" ), df );
          levels.put( u, lv );
          levelList.add( lv );
        }
      }
    }
    measures.remove( "" );
    levelHierarchy.remove( "" );
    levels.remove( "" );
  }

  /** The measure's caption, or its unique name when the cube gives none. */
  public String measureCaption( String uniqueName ) {
    return measureCaptions.getOrDefault( uniqueName, uniqueName );
  }

  /** One level of the cube, with what the query builder needs to know about it. */
  public static final class Level {
    public final String uniqueName;
    public final String hierarchy;
    public final String hierarchyCaption;
    public final String dimensionCaption;
    public final String caption;
    public final int depth;
    public final String levelType;
    public final String dateFormat;

    Level( String uniqueName, String hierarchy, String hierarchyCaption, String dimensionCaption, String caption, int depth, String levelType, String dateFormat ) {
      this.uniqueName = uniqueName;
      this.hierarchy = hierarchy;
      this.hierarchyCaption = hierarchyCaption;
      this.dimensionCaption = dimensionCaption;
      this.caption = caption;
      this.depth = depth;
      this.levelType = levelType;
      this.dateFormat = dateFormat;
    }
  }
}
