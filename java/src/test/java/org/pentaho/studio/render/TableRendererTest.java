/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TableRendererTest {
  private TableData sample() {
    TableData t = new TableData();
    t.title = "Sales by territory";
    t.headers.addAll( List.of( "Territory", "Sales" ) );
    t.numeric.addAll( List.of( false, true ) );
    t.addRow( TableData.RowKind.GROUP, List.of( "Region: All" ), List.of( "Region: All" ) );
    t.addRow( TableData.RowKind.DATA, List.of( "EMEA, Inc", "1,000" ), List.of( "EMEA, Inc", 1000.0 ) );
    t.addRow( TableData.RowKind.TOTAL, List.of( "Grand total", "1,000" ), List.of( "Grand total", 1000.0 ) );
    return t;
  }

  @Test
  void pdfIsWritten() throws Exception {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    TableRenderer.pdf( sample(), out );
    String head = new String( out.toByteArray(), 0, 5, StandardCharsets.US_ASCII );
    assertEquals( "%PDF-", head );
    assertTrue( out.size() > 800 );
  }

  @Test
  void csvSkipsGroupsKeepsNumbersAndQuotes() throws Exception {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    TableRenderer.csv( sample(), out );
    String s = out.toString( StandardCharsets.UTF_8 ).replace( "﻿", "" );
    assertEquals( "Territory,Sales\r\n\"EMEA, Inc\",1000.0\r\nGrand total,1000.0\r\n", s );
  }

  @Test
  void numberFormatsMirrorTheEditor() throws Exception {
    ObjectMapper m = new ObjectMapper();
    assertEquals( "$1,234.50", Formats.format( 1234.5, m.readTree( "{\"category\":\"currency\",\"decimals\":2}" ) ) );
    assertEquals( "12.5%", Formats.format( 0.125, m.readTree( "{\"category\":\"percent\",\"decimals\":1}" ) ) );
    assertEquals( "1.2M", Formats.format( 1234567, m.readTree( "{\"category\":\"number\",\"decimals\":1,\"scale\":\"M\"}" ) ) );
    assertEquals( "2004-01-31", Formats.format( "2004-01-31T00:00:00", m.missingNode() ) );
  }
}
