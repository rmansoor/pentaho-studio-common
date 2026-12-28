/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class ApprovedSourcesTest {

  @Test
  void readsTheNamesOfAType( @TempDir Path dir ) throws IOException {
    Path f = dir.resolve( "sources.json" );
    assertEquals( Set.of(), ApprovedSources.names( f, ApprovedSources.SQL ) ); // none saved yet
    Files.writeString( f, "{\"sql\":[{\"name\":\"SampleData\",\"label\":\"Sample data\"},{\"name\":\" \"}],\"olap\":[{\"name\":\"SteelWheels\"}]}" );
    assertEquals( Set.of( "SampleData" ), ApprovedSources.names( f, ApprovedSources.SQL ) );
    assertEquals( Set.of( "SteelWheels" ), ApprovedSources.names( f, ApprovedSources.OLAP ) );
    assertEquals( Set.of(), ApprovedSources.names( f, "other" ) );
    Files.writeString( f, "{\"sql\":" );
    assertThrows( IOException.class, () -> ApprovedSources.names( f, ApprovedSources.SQL ) );
  }
}
