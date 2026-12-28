/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.pdi;

import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.pentaho.studio.pdi.fixtures.PolicyFixtures;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** CWBA-695: the transformation policy data-access and Studio Reporting share. */
class TransformationPolicyTest {

  @TestFactory
  List<DynamicTest> eachFixtureGetsItsVerdict() {
    List<DynamicTest> tests = new ArrayList<>();
    Map<String, PolicyFixtures.Verdict> verdicts = PolicyFixtures.verdicts();
    assertTrue( verdicts.size() >= 7 );
    verdicts.forEach( ( name, v ) -> tests.add( DynamicTest.dynamicTest( name, () -> {
      byte[] ktr = PolicyFixtures.ktr( name );
      if ( v.unreadable ) {
        IOException e = assertThrows( IOException.class, () -> TransformationPolicy.codeSteps( ktr ) );
        assertTrue( e.getMessage().startsWith( "The transformation couldn't be read" ), e.getMessage() );
      } else {
        assertEquals( v.codeSteps, TransformationPolicy.codeSteps( ktr ) );
      }
    } ) ) );
    return tests;
  }

  /** No DTD at all: external entities can't read files, and nested ones can't blow up. */
  @Test
  void aDoctypeIsRefusedBeforeAnyEntityIsRead() {
    for ( String name : List.of( "external-entity.ktr", "billion-laughs.ktr" ) ) {
      IOException e = assertThrows( IOException.class, () -> TransformationPolicy.parse( PolicyFixtures.ktr( name ) ) );
      assertTrue( e.getMessage().contains( "DOCTYPE" ), e.getMessage() );
      assertFalse( e.getMessage().contains( "root:" ), "nothing of the file comes back" );
    }
  }

  @Test
  void xincludeIsNotFollowed() throws Exception {
    String text = TransformationPolicy.parse( PolicyFixtures.ktr( "xinclude.ktr" ) ).getDocumentElement().getTextContent();
    assertFalse( text.contains( "root:" ), text );
    assertEquals( 1, TransformationPolicy.parse( PolicyFixtures.ktr( "xinclude.ktr" ) ).getElementsByTagName( "xi:include" ).getLength() );
  }

  @Test
  void aStepThatIsntCodeIsNotListed() throws Exception {
    byte[] ktr = "<transformation><step><name>x</name><type>ExecProcessLookalike</type></step></transformation>".getBytes( StandardCharsets.UTF_8 );
    assertEquals( List.of(), TransformationPolicy.codeSteps( ktr ) );
  }

  @Test
  void theCodeStepList() {
    assertEquals( 16, TransformationPolicy.CODE_STEPS.size() );
    assertTrue( TransformationPolicy.CODE_STEPS.containsAll( List.of( "ExecProcess", "UserDefinedJavaClass", "Janino", "ScriptValueMod",
      "SCRIPT", "SSH", "XSLT", "MetaInject", "TransExecutor", "JobExecutor", "Mapping", "SimpleMapping", "SingleThreader" ) ) );
  }

  @Test
  void pathsMustBeInsideTheFolderWithoutClimbing() {
    String f = "/public/datasets/transformations";
    assertTrue( TransformationPolicy.holds( f, f + "/orders.ktr" ) );
    assertTrue( TransformationPolicy.holds( f + "//", f + "/a/b.ktr" ) );
    assertFalse( TransformationPolicy.holds( f, f ), "the folder itself" );
    assertFalse( TransformationPolicy.holds( f, f + "-other/x.ktr" ) );
    assertFalse( TransformationPolicy.holds( f, f + "/../../home/x.ktr" ) );
    assertFalse( TransformationPolicy.holds( f, f + "/a\\..\\..\\x.ktr" ) );
    assertFalse( TransformationPolicy.holds( "", "/x.ktr" ) );
    assertFalse( TransformationPolicy.holds( null, "/x.ktr" ) );
    assertFalse( TransformationPolicy.holds( f, null ) );
    assertTrue( new TransformationRules( f, false ).holds( f + "/x.ktr" ) );
    assertFalse( TransformationRules.defaults().allowCodeSteps );
    assertEquals( f, TransformationRules.defaults().folder );
  }
}
