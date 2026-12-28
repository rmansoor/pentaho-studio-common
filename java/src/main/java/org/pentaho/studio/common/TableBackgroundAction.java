/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.action.IStreamProcessingAction;
import org.pentaho.platform.api.action.IStreamingAction;
import org.pentaho.platform.api.action.IVarArgsAction;
import org.pentaho.studio.render.AlertRule;
import org.pentaho.studio.render.ChartKernel;
import org.pentaho.studio.render.PdfCharts;
import org.pentaho.studio.render.StudioParams;
import org.pentaho.studio.render.TableData;
import org.pentaho.studio.render.TableRenderer;
import org.pentaho.studio.util.Json;

import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

/**
 * Base scheduler / "Run in background" action (bean {@code <ext>.backgroundExecution}) for documents
 * that run as a table: analyses and reports. The scheduler streams the saved file in and the rendered
 * output out. Output is PDF unless the job parameter "outputFormat" or the file's
 * options.scheduleFormat says "csv"; subclasses can add formats via {@link #render}.
 *
 * <p>Job parameters read here:</p>
 * <ul>
 *   <li>{@code studioParams}: JSON parameter values for this schedule (see {@link StudioParams}).</li>
 *   <li>{@code studioAlert}: JSON alert rule (see {@link AlertRule}). When the condition does not hold,
 *   nothing is delivered: no bytes are written (the scheduler deletes empty output files) and the email
 *   recipients are removed from the parameter map the scheduler's email step reads.</li>
 *   <li>{@code csvPlainRows}: "true" writes a CSV with the headings and data rows only, no subtotals or totals
 *   (CWBA-500). Schedules made before it have no such parameter and keep the table's shape.</li>
 * </ul>
 */
public abstract class TableBackgroundAction implements IStreamingAction, IStreamProcessingAction, IVarArgsAction {
  private static final Log LOG = LogFactory.getLog( TableBackgroundAction.class );
  public static final String[] EMAIL_KEYS = { "_SCH_EMAIL_TO", "_SCH_EMAIL_CC", "_SCH_EMAIL_BCC" };
  public static final String PLAIN_ROWS = "csvPlainRows";
  private InputStream in;
  private OutputStream out;
  private Map<String, Object> varArgs = new HashMap<>();
  private String format;
  private JsonNode file;
  private boolean ok;
  private String failureReason;

  /** Runs the document. */
  protected abstract TableData table( JsonNode file, StudioParams params ) throws Exception;

  /** Name used in log lines, e.g. "Studio Reporting". */
  protected abstract String label();

  /** Formats this action can write; the first is the default. */
  protected String[] formats() {
    return new String[] { "pdf", "csv" };
  }

  protected String mimeType( String format ) {
    return "csv".equals( format ) ? "text/csv" : "application/pdf";
  }

  /** Writes {@code t} in {@code format}. Override to render some formats differently (e.g. through an engine). */
  protected void render( JsonNode file, TableData t, StudioParams params, String format, OutputStream out ) throws Exception {
    if ( "csv".equals( format ) ) {
      if ( plainRows() ) {
        TableRenderer.plainCsv( t, out );
      } else {
        TableRenderer.csv( t, out );
      }
      return;
    }
    if ( PdfCharts.draws( t.view ) ) {
      // the chart as the browser draws it (CWBA-805): the browser's chart code and ECharts in the sandboxed kernel
      ChartKernel.configure( chartSettings() );
      JsonNode doc = file == null ? Json.MAPPER.createObjectNode() : file;
      t.chartSvg = PdfCharts.svg( t, doc.path( "options" ), doc.path( "measures" ), null, additive( doc, t ), CHART_WIDTH, CHART_HEIGHT );
      if ( t.chartSvg == null ) {
        LOG.info( label() + ": the chart of '" + t.title + "' isn't drawn; the PDF shows its table" );
      }
    }
    TableRenderer.pdf( t, out );
  }

  /** The chart's place on the page, in points (A4 landscape less its margins, a little over half its height). */
  static final float CHART_WIDTH = 760;
  static final float CHART_HEIGHT = 400;

  /** The plugin's settings file with the {@code pdf-chart-*} limits ({@link ChartKernel}); null for the defaults. */
  protected String chartSettings() {
    return null;
  }

  /**
   * Whether a column of {@code t} (by index) may be added up, for the charts that add values up (100% stacked,
   * waterfall). None by default: adding up averages or ratios gives wrong numbers. A plugin that knows its measures'
   * aggregations overrides it (Analytics Studio with {@link PdfCharts#additive}).
   */
  protected java.util.function.IntPredicate additive( JsonNode file, TableData t ) {
    return c -> false;
  }

  /** The schedule asked for a CSV of the data rows only. */
  protected boolean plainRows() {
    Object v = varArgs.get( PLAIN_ROWS );
    if ( v instanceof String[] ) {
      v = ( (String[]) v ).length > 0 ? ( (String[]) v )[ 0 ] : null;
    } else if ( v instanceof java.util.List ) {
      v = ( (java.util.List<?>) v ).isEmpty() ? null : ( (java.util.List<?>) v ).get( 0 );
    }
    return v != null && "true".equalsIgnoreCase( String.valueOf( v ).trim() );
  }

  @Override
  public void setInputStream( InputStream inputStream ) {
    this.in = inputStream;
  }

  @Override
  public void setOutputStream( OutputStream outputStream ) {
    this.out = outputStream;
  }

  @Override
  public void setVarArgs( Map<String, Object> args ) {
    // Keep the scheduler's own map (not a copy): its email step reads the same instance after execute().
    this.varArgs = args == null ? new HashMap<>() : args;
  }

  /** Today where the schedule runs: what dates relative to today count back from (CWBA-407). */
  protected LocalDate today() {
    return ScheduleClock.today( varArgs );
  }

  protected JsonNode file() throws Exception {
    if ( file == null && in != null ) {
      file = Json.parse( new String( in.readAllBytes(), StandardCharsets.UTF_8 ) );
    }
    return file;
  }

  protected String format() {
    if ( format == null ) {
      String f = null;
      try {
        Object p = varArgs.get( "outputFormat" );
        f = p != null ? String.valueOf( p ) : Json.text( file().path( "options" ), "scheduleFormat", null );
      } catch ( Exception ignore ) {
        // fall through to the default
      }
      String[] supported = formats();
      format = supported[ 0 ];
      for ( String s : supported ) {
        if ( s.equalsIgnoreCase( f ) ) {
          format = s;
        }
      }
    }
    return format;
  }

  @Override
  public String getMimeType( String streamProperty ) {
    return mimeType( format() );
  }

  @Override
  public void execute() throws Exception {
    JsonNode f = file();
    if ( f == null ) {
      throw new IllegalStateException( "No input file was provided to the " + label() + " action" );
    }
    if ( out == null ) {
      throw new IllegalStateException( "No output stream was provided to the " + label() + " action" );
    }
    StudioParams params = StudioParams.parse( varArgs.get( StudioParams.JOB_PARAM ) );
    String title = Json.text( f, "title", "document" );

    TableData t;
    try {
      t = table( f, params );
    } catch ( Exception e ) {
      failureReason = ForPeople.reasonIn( e );
      // the scheduler's own message only says that the action failed, so the reason is written here (CWBA-472)
      LOG.error( label() + ": '" + title + "' couldn't run: " + e.getMessage(), e instanceof SecurityException ? null : e );
      throw e;
    }
    // also when an alert then stays quiet: it was decided on these rows
    noteForOwner( t.saveAgain );
    AlertRule alert = AlertRule.parse( varArgs.get( AlertRule.JOB_PARAM ) );
    if ( alert != null ) {
      AlertRule.Outcome o = alert.evaluate( t );
      if ( !o.triggered ) {
        suppressDelivery();
        ok = true;
        LOG.info( label() + ": alert on '" + title + "' not triggered (" + o.summary + "); nothing delivered" );
        return;
      }
      t.subtitle = "Alert: " + o.summary + ( t.subtitle == null || t.subtitle.isBlank() ? "" : "  ·  " + t.subtitle );
      Object msg = varArgs.get( "_SCH_EMAIL_MESSAGE" );
      varArgs.put( "_SCH_EMAIL_MESSAGE", "Alert: " + o.summary + ( msg == null || String.valueOf( msg ).isBlank() ? "" : "\n\n" + msg ) );
      LOG.info( label() + ": alert on '" + title + "' triggered (" + o.summary + ")" );
    }
    if ( t.notice != null ) {
      addToEmail( varArgs, t.notice );
    }
    render( f, t, params, format(), out );
    out.flush();
    ok = true;
    LOG.info( label() + ": rendered '" + t.title + "' as " + format() + " (" + t.rows.size() + " rows)" );
  }

  /**
   * Puts a sentence below the text of the email that goes out with a run's file, once. The scheduler gives every run a
   * new map (ActionRunner copies the job's parameters), so it isn't there in the next run unless that needs it too.
   */
  public static void addToEmail( Map<String, Object> jobParams, String sentence ) {
    Object msg = jobParams.get( "_SCH_EMAIL_MESSAGE" );
    if ( msg != null && String.valueOf( msg ).contains( sentence ) ) {
      return;
    }
    jobParams.put( "_SCH_EMAIL_MESSAGE", ( msg == null || String.valueOf( msg ).isBlank() ? "" : msg + "\n\n" ) + sentence );
  }

  /** The note on the Schedules page asks the owner to save the document again, so it's only for tables that need that. */
  protected void noteForOwner( boolean saveAgain ) {
    ScheduleNotes.rowsMayDiffer( varArgs, saveAgain );
  }

  /** No output bytes (the scheduler then deletes the empty file) and no email recipients. */
  protected void suppressDelivery() {
    for ( String k : EMAIL_KEYS ) {
      varArgs.remove( k );
    }
  }

  /** For tests. */
  public Map<String, Object> varArgs() {
    return varArgs;
  }

  /**
   * Why the run failed, in plain words for the schedule's owner, or {@code null} when there are none (CWBA-504). The
   * scheduler finds this method by its name and shows the sentence on the console's Schedules page.
   */
  public String getFailureReason() {
    return ok ? null : failureReason;
  }

  /**
   * Counts this run against its owner's limit of background runs going at once on the server (CWBA-482), so one
   * person's many slow runs can't take every scheduler thread. The scheduler finds this method by its name.
   */
  public boolean isLimitedPerPerson() {
    return true;
  }

  @Override
  public boolean isExecutionSuccessful() {
    return ok;
  }
}
