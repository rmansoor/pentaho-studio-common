package org.pentaho.studio.common;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.pentaho.platform.api.repository2.unified.IUnifiedRepository;
import org.pentaho.platform.api.repository2.unified.RepositoryFile;
import org.pentaho.platform.api.repository2.unified.UnifiedRepositoryAccessDeniedException;
import org.pentaho.platform.api.repository2.unified.data.simple.SimpleRepositoryFileData;
import org.pentaho.studio.util.Json;

import java.io.ByteArrayInputStream;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Opening and saving Studio documents as the signed-in user (CWBA-448). */
class StudioFilesTest {
  private static final String SQL = "{\"version\":1,\"kind\":\"report\",\"title\":\"Größe\",\"source\":{\"type\":\"sql\",\"name\":\"SampleData\","
    + "\"query\":\"select SECRET from T\",\"params\":[{\"name\":\"region\"}],\"columns\":[{\"name\":\"A\"}]},\"exec\":{\"query\":{\"columns\":[]}}}";
  private static final String MODEL = "{\"kind\":\"report\",\"domain\":\"d\",\"columns\":[],\"exec\":{\"query\":{}}}";

  private final Map<String, String> files = new HashMap<>( Map.of( "/public/sql.xtable", SQL, "/public/model.xtable", MODEL, "/public/q.cda", "<CDA/>" ) );
  private final Set<String> writable = new HashSet<>( Set.of( "/home/reader" ) );
  private final Map<String, String> written = new HashMap<>();
  private boolean denied;
  private boolean create = true;

  private final IUnifiedRepository repo = (IUnifiedRepository) Proxy.newProxyInstance( getClass().getClassLoader(),
    new Class<?>[] { IUnifiedRepository.class }, ( self, method, args ) -> {
      switch ( method.getName() ) {
        case "getFile":
          String p = (String) args[ 0 ];
          boolean folder = Set.of( "/public", "/home/reader" ).contains( p );
          return folder || files.containsKey( p )
            ? new RepositoryFile.Builder( p, p.substring( p.lastIndexOf( '/' ) + 1 ) ).path( p ).folder( folder ).build() : null;
        case "getDataForRead":
          if ( denied ) {
            throw new UnifiedRepositoryAccessDeniedException( "no" );
          }
          return new SimpleRepositoryFileData( new ByteArrayInputStream( files.get( args[ 0 ] ).getBytes( StandardCharsets.UTF_8 ) ), "UTF-8", "text/plain" );
        case "hasAccess":
          return writable.contains( args[ 0 ] );
        default:
          throw new UnsupportedOperationException( method.getName() );
      }
    } );

  private final StudioFiles studio = new StudioFiles( repo, Set.of( "xtable", "xboard" ) ) {
    @Override
    boolean mayCreate() {
      return create;
    }

    @Override
    void write( String path, byte[] content ) {
      written.put( path, new String( content, StandardCharsets.UTF_8 ) );
    }
  };

  private static String message( StudioFiles.Answer r, int status ) {
    assertEquals( status, r.status() );
    return r.text();
  }

  private StudioFiles.Answer save( String path, String content ) {
    return studio.store( path, content.getBytes( StandardCharsets.UTF_8 ) );
  }

  @Test
  void someoneWhoMayChangeTheFileGetsItAsItIs() {
    writable.add( "/public/sql.xtable" );
    StudioFiles.Answer r = studio.open( "/public/sql.xtable" );
    assertEquals( 200, r.status() );
    assertEquals( SQL, r.text() );
  }

  @Test
  void aReaderGetsTheReportWithoutItsQuery() {
    String text = studio.open( "/public/sql.xtable" ).text();
    assertFalse( text.contains( "SECRET" ), text );
    JsonNode doc = Json.parse( text );
    assertTrue( doc.path( StudioFiles.QUERY_HIDDEN ).asBoolean() );
    assertFalse( doc.has( "exec" ) );
    assertEquals( "Größe", doc.path( "title" ).asText() );
    assertEquals( "region", doc.path( "source" ).path( "params" ).path( 0 ).path( "name" ).asText(), "the prompts stay" );
    assertEquals( "A", doc.path( "source" ).path( "columns" ).path( 0 ).path( "name" ).asText(), "the fields stay" );
  }

  @Test
  void writeAccessIsAskedOnEveryRead() {
    writable.add( "/public/sql.xtable" );
    assertTrue( studio.open( "/public/sql.xtable" ).text().contains( "SECRET" ) );
    writable.remove( "/public/sql.xtable" );
    assertFalse( studio.open( "/public/sql.xtable" ).text().contains( "SECRET" ) );
  }

  @Test
  void aReportOnAModelHasNothingToHide() {
    JsonNode doc = Json.parse( studio.open( "/public/model.xtable" ).text() );
    assertFalse( doc.has( StudioFiles.QUERY_HIDDEN ) );
    assertFalse( doc.has( "exec" ) );
  }

  @Test
  void aReportInsideADashboardLosesItsQueryToo() {
    JsonNode doc = StudioFiles.forReader( Json.parse( "{\"kind\":\"dashboard\",\"widgets\":[{\"id\":\"w\",\"query\":{\"kind\":\"report\",\"spec\":" + SQL
      + "}},{\"prompt\":{\"source\":{\"type\":\"olap\",\"level\":\"[A]\"}}}],\"freshness\":{\"sourceLoad\":{\"kind\":\"sql\",\"query\":\"load-1\"}}}" ) );
    assertFalse( doc.toString().contains( "SECRET" ) );
    assertTrue( doc.path( StudioFiles.QUERY_HIDDEN ).asBoolean() );
    assertEquals( "load-1", doc.path( "freshness" ).path( "sourceLoad" ).path( "query" ).asText(), "an id, not a query" );
    assertEquals( "[A]", doc.path( "widgets" ).path( 1 ).path( "prompt" ).path( "source" ).path( "level" ).asText() );
  }

  @Test
  void otherFilesAndPathsAreRefused() {
    for ( String path : new String[] { "/public/q.cda", "/public/../etc/x.xtable", "public/model.xtable", "/public/a\n.xtable", "", null } ) {
      assertEquals( 400, studio.open( path ).status(), String.valueOf( path ) );
    }
  }

  @Test
  void aFileThatIsntThereOrIsntReadableSaysSo() {
    assertTrue( message( studio.open( "/public/gone.xtable" ), 404 ).contains( "don't have access" ) );
    denied = true;
    assertEquals( "You don't have access to /public/model.xtable", message( studio.open( "/public/model.xtable" ), 403 ) );
  }

  @Test
  void savesWhereTheUserMayWriteAndInNewFoldersBelow() {
    assertEquals( 200, save( "/home/reader/a.xtable", SQL ).status() );
    assertEquals( 200, save( "/home/reader/new/b.xtable", MODEL ).status() );
    assertEquals( SQL, written.get( "/home/reader/a.xtable" ) );
  }

  @Test
  void refusesToSaveWhereTheUserMayNotWrite() {
    assertTrue( message( save( "/public/new.xtable", MODEL ), 403 ).startsWith( "You can't save in /public. " ) );
    assertEquals( 403, save( "/public/model.xtable", MODEL ).status() );
    assertTrue( written.isEmpty() );
  }

  @Test
  void savingNeedsTheCreatePermission() {
    create = false;
    assertTrue( message( save( "/home/reader/a.xtable", MODEL ), 403 ).contains( "Create Content" ) );
    assertTrue( written.isEmpty() );
  }

  @Test
  void aReadersCopyCantBeSaved() {
    String copy = studio.open( "/public/sql.xtable" ).text();
    assertTrue( message( save( "/home/reader/copy.xtable", copy ), 400 ).contains( "Copy in Files" ) );
    // nor with the mark taken off
    assertEquals( 400, save( "/home/reader/copy.xtable", copy.replace( ",\"queryHidden\":true", "" ) ).status() );
    assertTrue( written.isEmpty() );
  }

  @Test
  void onlyStudioDocumentsAreSaved() {
    assertEquals( 400, save( "/home/reader/a.xtable", "not json" ).status() );
    assertEquals( 400, save( "/home/reader/a.xtable", "[1]" ).status() );
    assertEquals( 400, save( "/home/reader/a.cda", MODEL ).status() );
    assertTrue( written.isEmpty() );
  }
}
