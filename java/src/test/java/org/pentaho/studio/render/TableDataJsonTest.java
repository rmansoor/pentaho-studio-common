/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import org.junit.jupiter.api.Test;
import org.pentaho.studio.common.TableDataJson;

import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TableDataJsonTest {
  @Test
  void roundTrips() {
    TableData t = new TableData();
    t.title = "Sales";
    t.subtitle = "Region: East";
    t.headers.addAll( Arrays.asList( "Region", "Sales" ) );
    t.numeric.addAll( Arrays.asList( false, true ) );
    t.keys.addAll( Arrays.asList( null, "[Measures].[Sales]" ) );
    t.labelColumns = 1;
    t.view = "bar";
    t.truncated = true;
    t.addNotice( "Some totals are missing." );
    t.addNotice( "Plain rows." );
    t.addNotice( "Plain rows." );
    t.chartPng = new byte[] { 1, 2, 3 };
    t.addRow( TableData.RowKind.GROUP, Arrays.asList( "East", null ), Arrays.asList( "East", null ) );
    t.addRow( TableData.RowKind.DATA, Arrays.asList( "East", "1,234.50" ), Arrays.asList( "East", 1234.5 ) );

    TableData r = TableDataJson.read( TableDataJson.write( t ) );
    assertEquals( "Sales", r.title );
    assertEquals( "Region: East", r.subtitle );
    assertEquals( t.headers, r.headers );
    assertEquals( t.numeric, r.numeric );
    assertNull( r.keys.get( 0 ) );
    assertEquals( "[Measures].[Sales]", r.keys.get( 1 ) );
    assertEquals( 1, r.labelColumns );
    assertEquals( "bar", r.view );
    assertTrue( r.truncated );
    assertEquals( "Some totals are missing. Plain rows.", r.notice );
    assertArrayEquals( new byte[] { 1, 2, 3 }, r.chartPng );
    assertEquals( TableData.RowKind.GROUP, r.rows.get( 0 ).kind );
    assertNull( r.rows.get( 0 ).cells.get( 1 ) );
    assertEquals( 1234.5, ( (Number) r.rows.get( 1 ).raw.get( 1 ) ).doubleValue() );
  }

  @Test
  void paramsRoundTrip() {
    StudioParams p = StudioParams.parse( "{\"region\":[{\"u\":\"[Markets].[EMEA]\",\"c\":\"EMEA\"}]}" );
    StudioParams q = StudioParams.parse( p.toJson() );
    assertEquals( "[Markets].[EMEA]", q.get( "region" ).get( 0 ).u );
    assertEquals( "EMEA", q.get( "region" ).get( 0 ).c );
  }
}
