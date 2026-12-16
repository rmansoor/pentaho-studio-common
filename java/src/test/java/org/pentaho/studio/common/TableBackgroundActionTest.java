package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.pentaho.studio.render.StudioParams;
import org.pentaho.studio.render.TableData;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class TableBackgroundActionTest {
  private static Map<String, Object> run( String notice, String message ) throws Exception {
    Map<String, Object> job = new HashMap<>( Map.of( "outputFormat", "csv" ) );
    if ( message != null ) {
      job.put( "_SCH_EMAIL_MESSAGE", message );
    }
    TableBackgroundAction action = new TableBackgroundAction() {
      @Override
      protected TableData table( JsonNode file, StudioParams params ) {
        TableData t = new TableData();
        t.headers.add( "Line" );
        t.numeric.add( false );
        t.addRow( TableData.RowKind.DATA, List.of( "Cars" ), List.of( "Cars" ) );
        t.notice = notice;
        return t;
      }

      @Override
      protected String label() {
        return "Test";
      }
    };
    action.setVarArgs( job );
    action.setInputStream( new ByteArrayInputStream( "{\"title\":\"T\"}".getBytes( StandardCharsets.UTF_8 ) ) );
    action.setOutputStream( new ByteArrayOutputStream() );
    action.execute();
    return job;
  }

  @Test
  void whatTheReaderMustKnowIsInTheEmail() throws Exception {
    assertEquals( "Rows may differ.", run( "Rows may differ.", null ).get( "_SCH_EMAIL_MESSAGE" ) );
    assertEquals( "Hello\n\nRows may differ.", run( "Rows may differ.", "Hello" ).get( "_SCH_EMAIL_MESSAGE" ) );
  }

  @Test
  void otherwiseTheEmailStaysAsItIs() throws Exception {
    assertEquals( "Hello", run( null, "Hello" ).get( "_SCH_EMAIL_MESSAGE" ) );
    assertFalse( run( null, null ).containsKey( "_SCH_EMAIL_MESSAGE" ) );
  }
}
