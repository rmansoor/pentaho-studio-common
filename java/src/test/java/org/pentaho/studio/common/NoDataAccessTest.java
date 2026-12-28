/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.pentaho.platform.api.engine.IPentahoSession;
import org.pentaho.platform.engine.core.system.PentahoSessionHolder;
import org.pentaho.platform.util.messages.LocaleHelper;

import java.lang.reflect.Proxy;
import java.util.Locale;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** One message for a data model that isn't there and one the user may not use (CWBA-472). */
class NoDataAccessTest {
  /** A session in which the user chose {@code locale} in the console, or null for none. */
  private static IPentahoSession session( String locale ) {
    return (IPentahoSession) Proxy.newProxyInstance( NoDataAccessTest.class.getClassLoader(), new Class<?>[] { IPentahoSession.class },
      ( p, m, a ) -> "getAttribute".equals( m.getName() ) && IPentahoSession.ATTRIBUTE_LOCALE_OVERRIDE.equals( a[ 0 ] ) ? locale : null );
  }

  @AfterEach
  void clear() {
    PentahoSessionHolder.removeSession();
    LocaleHelper.setThreadLocaleOverride( null );
    LocaleHelper.setThreadLocaleBase( null );
  }

  @Test
  void itSaysWhatCantBeOpenedAndWhoCanHelp() {
    assertEquals( "This data can't be opened. Its data model “SALES” doesn't exist, or you don't have access to it. An administrator can give you access.",
      NoDataAccess.text( "SALES", Locale.US ) );
    assertEquals( "Diese Daten können nicht geöffnet werden. Das Datenmodell „SALES“ gibt es nicht, oder Sie haben keinen Zugriff darauf. Ein Administrator kann Ihnen Zugriff geben.",
      NoDataAccess.text( "SALES", Locale.GERMANY ) );
    assertTrue( NoDataAccess.text( null, Locale.FRANCE ).startsWith( "This data can't be opened. Its data model doesn't exist" ) );
    assertTrue( NoDataAccess.text( "x".repeat( 5000 ), Locale.US ).length() < 300 );
  }

  @Test
  void itUsesTheLanguageChosenInTheConsole() {
    PentahoSessionHolder.setSession( session( "de_DE" ) );
    LocaleHelper.setThreadLocaleBase( Locale.US );
    assertTrue( new NoDataAccess( "SALES" ).getMessage().startsWith( "Diese Daten" ) );
  }

  @Test
  void aScheduleUsesItsOwnersLanguage() {
    PentahoSessionHolder.setSession( session( null ) );
    LocaleHelper.setThreadLocaleOverride( Locale.GERMAN );
    assertTrue( new NoDataAccess( "SALES" ).getMessage().startsWith( "Diese Daten" ) );
  }

  @Test
  void itIsA403WithItsMessageForAnotherPlugin() {
    Function<String, String> bean = new PluginQueries.Provider() {
      @Override
      protected Object query( com.fasterxml.jackson.databind.JsonNode request ) {
        throw new NoDataAccess( "SALES" );
      }
    };
    PluginQueries.Failure f = assertThrows( PluginQueries.Failure.class, () -> PluginQueries.call( bean, "xtable.query", "{}" ) );
    assertEquals( 403, f.status );
    assertTrue( f.getMessage().contains( "SALES" ) );
  }
}
