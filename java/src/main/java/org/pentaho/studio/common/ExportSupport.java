/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;
import org.pentaho.studio.render.TableData;
import org.pentaho.studio.render.TableRenderer;
import org.pentaho.studio.util.Json;

import java.io.ByteArrayOutputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

/** Shared body of each plugin's POST /api/export/{pdf|csv}: TableData to a download response. */
public final class ExportSupport {
  private ExportSupport() {
  }

  /** @param chartPng optional base64 PNG (data: URL accepted) drawn above the table in PDFs. */
  public static Response respond( TableData t, String format, String chartPng ) throws Exception {
    if ( !"pdf".equals( format ) && !"csv".equals( format ) ) {
      return Json.error( 400, "Format must be pdf or csv" );
    }
    if ( chartPng != null && !chartPng.isBlank() && "pdf".equals( format ) ) {
      String b64 = chartPng.contains( "," ) ? chartPng.substring( chartPng.indexOf( ',' ) + 1 ) : chartPng;
      byte[] bytes = Base64.getDecoder().decode( b64 );
      if ( bytes.length > 12 * 1024 * 1024 ) {
        return Json.error( 400, "Chart image too large" );
      }
      t.chartPng = bytes;
    }
    ByteArrayOutputStream buf = new ByteArrayOutputStream();
    if ( "pdf".equals( format ) ) {
      TableRenderer.pdf( t, buf );
    } else {
      TableRenderer.csv( t, buf );
    }
    return download( buf.toByteArray(), t.title == null || t.title.isBlank() ? "export" : t.title, format,
      "pdf".equals( format ) ? "application/pdf" : "text/csv; charset=UTF-8", false );
  }

  public static Response download( byte[] bytes, String title, String ext, String type, boolean inline ) {
    String name = URLEncoder.encode( title + "." + ext, StandardCharsets.UTF_8 ).replace( "+", "%20" );
    return Response.ok( (StreamingOutput) os -> os.write( bytes ), type )
      .header( "Content-Disposition", ( inline ? "inline" : "attachment" ) + "; filename*=UTF-8''" + name )
      .header( "Cache-Control", "no-store" ).build();
  }
}
