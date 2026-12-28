/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.junit.jupiter.api.Test;
import org.pentaho.platform.api.usersettings.IUserSettingService;
import org.pentaho.platform.api.usersettings.pojo.IUserSetting;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Where Studio writes to a user (CWBA-158, CWBA-162): their own setting, else a verified sign-on address, else nowhere. */
class UserEmailTest {
  @SuppressWarnings( "unchecked" )
  private static <T> T proxy( Class<T> type, java.util.function.BiFunction<String, Object[], Object> answer ) {
    return (T) Proxy.newProxyInstance( type.getClassLoader(), new Class<?>[] { type }, ( p, m, args ) -> answer.apply( m.getName(), args ) );
  }

  private static IUserSettingService settings( Map<String, String> stored ) {
    return proxy( IUserSettingService.class, ( name, args ) -> {
      if ( "getUserSettings".equals( name ) ) {
        List<IUserSetting> all = new ArrayList<>();
        stored.forEach( ( k, v ) -> all.add( proxy( IUserSetting.class, ( get, none ) -> "getSettingName".equals( get ) ? k : "getSettingValue".equals( get ) ? v : null ) ) );
        return all;
      }
      throw new AssertionError( name );
    } );
  }

  @Test
  void onlyOnePlainAddressCounts() {
    assertTrue( UserEmail.valid( "pat.lee+alerts@example.co.uk" ) );
    assertFalse( UserEmail.valid( "Pat <pat@example.com>" ) );
    assertFalse( UserEmail.valid( "a@example.com, b@example.com" ) );
    assertFalse( UserEmail.valid( "a@example.com\nBcc: b@example.com" ) );
    assertFalse( UserEmail.valid( "nobody" ) );
    assertFalse( UserEmail.valid( "x".repeat( 250 ) + "@example.com" ) );
    assertFalse( UserEmail.valid( null ) );
  }

  @Test
  void theUsersOwnSettingComesFirstAndIsReadFromTheList() {
    Map<String, String> stored = new HashMap<>( Map.of( "theme", "dark", UserEmail.SETTING, " pat@example.com " ) );
    assertEquals( Optional.of( "pat@example.com" ), UserEmail.own( () -> settings( stored ) ) );
    stored.put( UserEmail.SETTING, "not an address" );
    assertEquals( Optional.empty(), UserEmail.own( () -> settings( stored ) ) );
    assertEquals( Optional.empty(), UserEmail.own( () -> null ) );
  }

  @Test
  void elseTheVerifiedSignOnAddressElseNone() {
    Function<String, String> sso = user -> "pat".equals( user ) ? "pat@corp.example" : null;
    assertEquals( Optional.of( "own@example.com" ), UserEmail.of( "pat", () -> Optional.of( "own@example.com" ), () -> sso ) );
    assertEquals( Optional.of( "pat@corp.example" ), UserEmail.of( "pat", Optional::empty, () -> sso ) );
    // the sign-on lookup answers null for an unverified or unknown address
    assertEquals( Optional.empty(), UserEmail.of( "suzy", Optional::empty, () -> sso ) );
    // helix-sso not installed, or an older one without the lookup
    assertEquals( Optional.empty(), UserEmail.of( "pat", Optional::empty, () -> null ) );
    assertEquals( Optional.empty(), UserEmail.of( "pat", Optional::empty, () -> u -> "two@x.example, three@x.example" ) );
    assertEquals( Optional.empty(), UserEmail.of( "pat", Optional::empty, () -> u -> {
      throw new IllegalStateException( "down" );
    } ) );
    assertEquals( Optional.empty(), UserEmail.of( null, () -> Optional.of( "own@example.com" ), () -> sso ) );
  }
}
