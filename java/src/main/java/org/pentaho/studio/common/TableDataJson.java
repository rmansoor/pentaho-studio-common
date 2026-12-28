/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.pentaho.studio.render.PivotLayout;
import org.pentaho.studio.render.TableData;
import org.pentaho.studio.util.Json;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

/**
 * {@link TableData} as JSON: the wire format of the cross-plugin table contract (see {@link PluginTables}).
 * Plugins have separate class loaders, so a TableData object can't cross from one plugin to another;
 * its JSON can.
 */
public final class TableDataJson {
  private TableDataJson() {
  }

  public static String write( TableData t ) {
    ObjectNode o = Json.MAPPER.createObjectNode();
    o.put( "title", t.title );
    o.put( "subtitle", t.subtitle );
    t.headers.forEach( o.putArray( "headers" )::add );
    t.numeric.forEach( o.putArray( "numeric" )::add );
    ArrayNode keys = o.putArray( "keys" );
    t.keys.forEach( keys::add );
    o.put( "labelColumns", t.labelColumns );
    if ( t.view != null ) {
      o.put( "view", t.view );
    }
    o.put( "truncated", t.truncated );
    if ( t.notice != null ) {
      o.put( "notice", t.notice );
    }
    if ( t.chartPng != null ) {
      o.put( "chartPng", Base64.getEncoder().encodeToString( t.chartPng ) );
    }
    if ( t.pivot != null ) {
      o.set( "pivot", Json.MAPPER.valueToTree( t.pivot ) );
    }
    ArrayNode rows = o.putArray( "rows" );
    for ( TableData.Row r : t.rows ) {
      ObjectNode row = rows.addObject();
      row.put( "kind", r.kind.name() );
      ArrayNode cells = row.putArray( "cells" );
      r.cells.forEach( cells::add );
      ArrayNode raw = row.putArray( "raw" );
      for ( Object v : r.raw ) {
        raw.add( Json.MAPPER.valueToTree( v ) );
      }
    }
    return o.toString();
  }

  public static TableData read( String json ) {
    JsonNode o = Json.parse( json );
    TableData t = new TableData();
    t.title = Json.text( o, "title", "" );
    t.subtitle = Json.text( o, "subtitle", "" );
    o.path( "headers" ).forEach( h -> t.headers.add( h.asText() ) );
    o.path( "numeric" ).forEach( n -> t.numeric.add( n.asBoolean() ) );
    o.path( "keys" ).forEach( k -> t.keys.add( k.isNull() ? null : k.asText() ) );
    t.labelColumns = o.path( "labelColumns" ).asInt( 0 );
    t.view = Json.text( o, "view", null );
    t.truncated = o.path( "truncated" ).asBoolean( false );
    t.notice = Json.text( o, "notice", null );
    String png = Json.text( o, "chartPng", null );
    if ( png != null ) {
      t.chartPng = Base64.getDecoder().decode( png );
    }
    if ( o.path( "pivot" ).isObject() ) {
      t.pivot = Json.MAPPER.convertValue( o.path( "pivot" ), PivotLayout.class );
    }
    for ( JsonNode r : o.path( "rows" ) ) {
      List<String> cells = new ArrayList<>();
      r.path( "cells" ).forEach( c -> cells.add( c.isNull() ? null : c.asText() ) );
      List<Object> raw = new ArrayList<>();
      for ( JsonNode v : r.path( "raw" ) ) {
        raw.add( v.isNull() ? null : v.isNumber() ? (Object) v.numberValue() : v.isBoolean() ? v.asBoolean() : v.asText() );
      }
      t.addRow( TableData.RowKind.valueOf( Json.text( r, "kind", "DATA" ) ), cells, raw );
    }
    return t;
  }
}
