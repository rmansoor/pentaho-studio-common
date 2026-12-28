/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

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
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TableBackgroundActionTest {
  private static Map<String, Object> run( String notice, String message ) throws Exception {
    Map<String, Object> job = new HashMap<>( Map.of( "outputFormat", "csv" ) );
    if ( message != null ) {
      job.put( "_SCH_EMAIL_MESSAGE", message );
    }
    return runOn( job, notice );
  }

  private static boolean saveAgain;
  private static Boolean noted;

  private static Map<String, Object> runOn( Map<String, Object> job, String notice ) throws Exception {
    TableBackgroundAction action = new TableBackgroundAction() {
      @Override
      protected TableData table( JsonNode file, StudioParams params ) {
        TableData t = new TableData();
        t.headers.add( "Line" );
        t.numeric.add( false );
        t.addRow( TableData.RowKind.DATA, List.of( "Cars" ), List.of( "Cars" ) );
        t.notice = notice;
        t.saveAgain = saveAgain;
        return t;
      }

      @Override
      protected void noteForOwner( boolean again ) {
        noted = again;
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

  /** CWBA-449: "save it again" is no help when a total failed. */
  @Test
  void theOwnerIsAskedToSaveOnlyWhenThatHelps() throws Exception {
    run( "Some totals could not be calculated.", null );
    assertEquals( false, noted );
    saveAgain = true;
    try {
      run( "Rows may differ.", null );
    } finally {
      saveAgain = false;
    }
    assertEquals( true, noted );
  }

  @Test
  void otherwiseTheEmailStaysAsItIs() throws Exception {
    assertEquals( "Hello", run( null, "Hello" ).get( "_SCH_EMAIL_MESSAGE" ) );
    assertFalse( run( null, null ).containsKey( "_SCH_EMAIL_MESSAGE" ) );
  }

  @Test
  void theSameMapTwiceHasTheSentenceOnce() throws Exception {
    for ( String message : new String[] { null, "Hello" } ) {
      Map<String, Object> job = run( "Rows may differ.", message );
      Object once = job.get( "_SCH_EMAIL_MESSAGE" );
      assertEquals( once, runOn( job, "Rows may differ." ).get( "_SCH_EMAIL_MESSAGE" ) );
    }
  }

  /** CWBA-500: the schedule's "Plain rows only" leaves the totals out; a schedule without it keeps them. */
  @Test
  void plainRowsOnlyWhenTheScheduleAsks() throws Exception {
    assertEquals( "Line,Sales\r\nCars,1500.0\r\nTotal,1500.0\r\n", csvOf( Map.of( "outputFormat", "csv" ) ) );
    assertEquals( "Line,Sales\r\nCars,1500\r\n", csvOf( Map.of( "outputFormat", "csv", TableBackgroundAction.PLAIN_ROWS, "true" ) ) );
    assertEquals( "Line,Sales\r\nCars,1500\r\n",
      csvOf( Map.of( "outputFormat", "csv", TableBackgroundAction.PLAIN_ROWS, new String[] { "true" } ) ) );
    assertEquals( "Line,Sales\r\nCars,1500.0\r\nTotal,1500.0\r\n",
      csvOf( Map.of( "outputFormat", "csv", TableBackgroundAction.PLAIN_ROWS, "false" ) ) );
  }

  private static String csvOf( Map<String, Object> args ) throws Exception {
    TableBackgroundAction action = new TableBackgroundAction() {
      @Override
      protected TableData table( JsonNode file, StudioParams params ) {
        TableData t = new TableData();
        t.headers.addAll( List.of( "Line", "Sales" ) );
        t.numeric.addAll( List.of( false, true ) );
        t.addRow( TableData.RowKind.DATA, List.of( "Cars", "1,500" ), List.of( "Cars", 1500.0 ) );
        t.addRow( TableData.RowKind.TOTAL, List.of( "Total", "1,500" ), List.of( "Total", 1500.0 ) );
        return t;
      }

      @Override
      protected String label() {
        return "Test";
      }
    };
    action.setVarArgs( new HashMap<>( args ) );
    action.setInputStream( new ByteArrayInputStream( "{\"title\":\"T\"}".getBytes( StandardCharsets.UTF_8 ) ) );
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    action.setOutputStream( out );
    action.execute();
    return out.toString( StandardCharsets.UTF_8 ).replace( "\uFEFF", "" );
  }

  private static TableBackgroundAction failing( Exception e ) {
    TableBackgroundAction action = new TableBackgroundAction() {
      @Override
      protected TableData table( JsonNode file, StudioParams params ) throws Exception {
        throw e;
      }

      @Override
      protected String label() {
        return "Test";
      }
    };
    action.setVarArgs( new HashMap<>( Map.of( "outputFormat", "csv" ) ) );
    action.setInputStream( new ByteArrayInputStream( "{\"title\":\"T\"}".getBytes( StandardCharsets.UTF_8 ) ) );
    action.setOutputStream( new ByteArrayOutputStream() );
    return action;
  }

  /** CWBA-504: the scheduler shows the schedule's owner why a run failed, when the reason is for people. */
  @Test
  void aFailedRunSaysWhyInPlainWords() {
    TableBackgroundAction action = failing( new IllegalStateException( "wrapped", new NoDataAccess( "SALES" ) ) );
    assertThrows( IllegalStateException.class, action::execute );
    assertEquals( new NoDataAccess( "SALES" ).getMessage(), action.getFailureReason() );
  }

  @Test
  void otherFailuresGiveNoReason() {
    TableBackgroundAction action = failing( new java.sql.SQLException( "select * from secret at jdbc:h2:mem:x" ) );
    assertThrows( java.sql.SQLException.class, action::execute );
    assertNull( action.getFailureReason() );
  }

  @Test
  void aRunThatWorkedHasNoReason() throws Exception {
    TableBackgroundAction action = failing( null );
    assertNull( action.getFailureReason() );
    assertNull( ForPeople.reasonIn( null ) );
  }

  @Test
  void countsAgainstItsOwnersLimitOfBackgroundRuns() throws Exception {
    // CWBA-482: the scheduler looks the method up by name on the public class, reflectively
    java.lang.reflect.Method m = TableBackgroundAction.class.getMethod( "isLimitedPerPerson" );
    assertEquals( boolean.class, m.getReturnType() );
    assertEquals( Boolean.TRUE, m.invoke( new TableBackgroundAction() {
      @Override
      protected TableData table( JsonNode file, StudioParams params ) {
        return null;
      }

      @Override
      protected String label() {
        return "test";
      }
    } ) );
  }

  /** A scheduled analysis's PDF draws its chart with the browser's chart code, as vectors (CWBA-805). */
  @Test
  void aScheduledChartIsDrawnByTheKernel() throws Exception {
    org.junit.jupiter.api.Assumptions.assumeTrue( org.pentaho.studio.render.ChartKernel.class.getResource( "/org/pentaho/studio/render/kernel/chart-kernel.js" ) != null );
    TableData[] drawn = new TableData[ 1 ];
    TableBackgroundAction action = new TableBackgroundAction() {
      @Override
      protected TableData table( JsonNode file, StudioParams params ) {
        TableData t = new TableData();
        t.title = "Sales";
        t.view = "column";
        t.labelColumns = 1;
        t.headers.addAll( List.of( "Region & <area>", "Sales" ) );
        t.numeric.addAll( List.of( false, true ) );
        t.addRow( TableData.RowKind.DATA, List.of( "East", "50" ), new java.util.ArrayList<>( List.of( "East", 50d ) ) );
        t.addRow( TableData.RowKind.DATA, List.of( "West ]]>", "80" ), new java.util.ArrayList<>( List.of( "West ]]>", 80d ) ) );
        drawn[ 0 ] = t;
        return t;
      }

      @Override
      protected String label() {
        return "Test";
      }
    };
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    action.setVarArgs( new HashMap<>( Map.of( "outputFormat", "pdf" ) ) );
    action.setInputStream( new ByteArrayInputStream( "{\"title\":\"T\",\"options\":{\"legend\":\"none\",\"dataLabels\":true}}".getBytes( StandardCharsets.UTF_8 ) ) );
    action.setOutputStream( out );
    action.execute();
    assertTrue( drawn[ 0 ].chartSvg != null && drawn[ 0 ].chartSvg.startsWith( "<svg" ) );
    assertEquals( null, drawn[ 0 ].chartPng );
    byte[] pdf = out.toByteArray();
    assertTrue( new String( pdf, StandardCharsets.ISO_8859_1 ).contains( "/Subtype/Form" ), "the chart as a form XObject" );
    String text = new com.lowagie.text.pdf.parser.PdfTextExtractor( new com.lowagie.text.pdf.PdfReader( pdf ) ).getTextFromPage( 1 );
    assertTrue( text.contains( "West ]]>" ) && text.contains( "80" ), text );
  }
}
