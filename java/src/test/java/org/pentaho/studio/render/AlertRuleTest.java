/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import org.junit.jupiter.api.Test;
import org.pentaho.studio.util.Json;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AlertRuleTest {
  static TableData table( boolean withTotal ) {
    TableData t = new TableData();
    t.labelColumns = 1;
    t.headers.addAll( List.of( "Territory", "Sales" ) );
    t.numeric.addAll( List.of( false, true ) );
    t.keys.addAll( new ArrayList<>( java.util.Arrays.asList( null, "[Measures].[Sales]" ) ) );
    row( t, TableData.RowKind.DATA, "EMEA", 4000d );
    row( t, TableData.RowKind.DATA, "APAC", 12000d );
    row( t, TableData.RowKind.DATA, "NA", null );
    if ( withTotal ) {
      row( t, TableData.RowKind.TOTAL, "Grand total", 16000d );
    }
    return t;
  }

  static void row( TableData t, TableData.RowKind k, String label, Double v ) {
    t.addRow( k, new ArrayList<>( List.of( label, v == null ? "" : String.valueOf( v ) ) ), new ArrayList<>( java.util.Arrays.asList( label, v ) ) );
  }

  static AlertRule rule( String json ) {
    return AlertRule.fromJson( Json.parse( json ) );
  }

  @Test
  void anyRow() {
    AlertRule.Outcome o = rule( "{\"key\":\"[Measures].[Sales]\",\"label\":\"Sales\",\"op\":\"LT\",\"value\":5000}" ).evaluate( table( true ) );
    assertTrue( o.triggered );
    assertTrue( o.summary.contains( "EMEA (4,000)" ), o.summary );
    assertFalse( rule( "{\"key\":\"[Measures].[Sales]\",\"op\":\"LT\",\"value\":1000}" ).evaluate( table( true ) ).triggered );
  }

  @Test
  void everyRowIgnoresEmptyCells() {
    assertTrue( rule( "{\"key\":\"[Measures].[Sales]\",\"op\":\"GT\",\"value\":1000,\"scope\":\"all\"}" ).evaluate( table( true ) ).triggered );
    assertFalse( rule( "{\"key\":\"[Measures].[Sales]\",\"op\":\"GT\",\"value\":5000,\"scope\":\"all\"}" ).evaluate( table( true ) ).triggered );
  }

  @Test
  void totalUsesTotalRowOrSum() {
    assertTrue( rule( "{\"key\":\"[Measures].[Sales]\",\"op\":\"GTE\",\"value\":16000,\"scope\":\"total\"}" ).evaluate( table( true ) ).triggered );
    assertTrue( rule( "{\"key\":\"[Measures].[Sales]\",\"op\":\"EQ\",\"value\":16000,\"scope\":\"total\"}" ).evaluate( table( false ) ).triggered );
  }

  @Test
  void rowCount() {
    assertTrue( rule( "{\"op\":\"GT\",\"value\":0,\"scope\":\"rows\"}" ).evaluate( table( true ) ).triggered );
    assertFalse( rule( "{\"op\":\"GT\",\"value\":3,\"scope\":\"rows\"}" ).evaluate( table( true ) ).triggered );
  }

  @Test
  void invalidRules() {
    assertThrows( Json.BadRequest.class, () -> rule( "{\"key\":\"x\",\"op\":\"LIKE\",\"value\":1}" ) );
    assertThrows( Json.BadRequest.class, () -> rule( "{\"key\":\"x\",\"op\":\"GT\",\"value\":\"1; DROP\"}" ) );
    assertThrows( Json.BadRequest.class, () -> rule( "{\"op\":\"GT\",\"value\":1}" ) );
    assertThrows( Json.BadRequest.class, () -> rule( "{\"key\":\"[Measures].[Gone]\",\"op\":\"GT\",\"value\":1}" ).evaluate( table( true ) ) );
  }
}
