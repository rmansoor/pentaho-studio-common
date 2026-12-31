/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Function;

import org.junit.jupiter.api.Test;

/** CWBA-576: a plugin's view of the server's license answer, through the JDK-only bean. */
class HelixLicensesTest {

  private static Map<String, Object> serverAnswer( String id, String state, boolean usable, String reason,
                                                   String endsAt ) {
    Map<String, Object> a = new LinkedHashMap<>();
    a.put( "licenseId", id );
    a.put( "state", state );
    a.put( "usable", usable );
    a.put( "reason", reason );
    a.put( "endsAt", endsAt );
    return a;
  }

  @Test
  void readsTheServersAnswer() {
    Function<String, Map<String, Object>> server = id -> serverAnswer( id, "LICENSED", true, "", "2027-06-30" );
    HelixLicenses.Answer a = HelixLicenses.answer( "helix.studio-reporting", server );
    assertEquals( "helix.studio-reporting", a.licenseId() );
    assertEquals( "LICENSED", a.state() );
    assertTrue( a.usable() );
    assertEquals( "", a.reason() );
    assertEquals( "2027-06-30", a.endsAt() );
  }

  @Test
  void readsTheReasonCodeAndAnOlderServerGivesNone() {
    Function<String, Map<String, Object>> newer = id -> {
      Map<String, Object> a = serverAnswer( id, "ENDED", false, "Studio Reporting's license ended on 2 January 2027.",
        "2027-01-02" );
      a.put( "reasonCode", "ENDED" );
      return a;
    };
    assertEquals( "ENDED", HelixLicenses.answer( "helix.studio-reporting", newer ).reasonCode() );
    Function<String, Map<String, Object>> older = id -> serverAnswer( id, "NOT_LICENSED", false, "x", null );
    assertEquals( "", HelixLicenses.answer( "helix.studio-reporting", older ).reasonCode(), "before CWBA-1278" );
    assertEquals( "", HelixLicenses.answer( "helix.studio-reporting", (Function<String, Map<String, Object>>) null )
      .reasonCode() );
    assertEquals( "", new HelixLicenses.Answer( "a.b", "LICENSED", true, "", null ).reasonCode() );
  }

  @Test
  void notLicensedIsNotUsableWithTheReason() {
    Function<String, Map<String, Object>> server = id -> serverAnswer( id, "NOT_LICENSED", false,
      "The license doesn't include helix.studio-reporting.", null );
    HelixLicenses.Answer a = HelixLicenses.answer( "helix.studio-reporting", server );
    assertEquals( "NOT_LICENSED", a.state() );
    assertFalse( a.usable() );
    assertTrue( a.reason().contains( "doesn't include" ) );
    assertNull( a.endsAt() );
  }

  @Test
  void anOlderServerWithoutTheBeanIsUnknownAndNotUsable() {
    HelixLicenses.Answer a = HelixLicenses.answer( "helix.studio-reporting", null );
    assertEquals( HelixLicenses.UNKNOWN, a.state() );
    assertFalse( a.usable() );
    assertFalse( a.reason().isEmpty() );
  }

  @Test
  void aFailingOrOddServerAnswerIsUnknownNeverAnException() {
    HelixLicenses.Answer failed = HelixLicenses.answer( "helix.x", id -> {
      throw new IllegalStateException( "boom" );
    } );
    assertEquals( HelixLicenses.UNKNOWN, failed.state() );
    assertTrue( failed.reason().contains( "boom" ) );

    assertEquals( HelixLicenses.UNKNOWN, HelixLicenses.answer( "helix.x", id -> null ).state() );

    Map<String, Object> odd = new LinkedHashMap<>();
    odd.put( "state", 42 );
    odd.put( "usable", "yes" );
    HelixLicenses.Answer a = HelixLicenses.answer( "helix.x", id -> odd );
    assertEquals( HelixLicenses.UNKNOWN, a.state() );
    assertFalse( a.usable(), "only Boolean.TRUE is usable" );
    assertEquals( "helix.x", a.licenseId() );
  }

  @Test
  void withoutAServerItNeverThrows() {
    // no Pentaho system in a unit test: the lookup fails or finds nothing, and the answer is UNKNOWN
    HelixLicenses.Answer a = HelixLicenses.answer( "helix.studio-reporting" );
    assertEquals( HelixLicenses.UNKNOWN, a.state() );
    assertFalse( a.usable() );
  }
}
