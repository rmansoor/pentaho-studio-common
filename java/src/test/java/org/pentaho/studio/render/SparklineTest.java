/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;

/** CWBA-797: a small chart in a PDF cell draws at most 500 points, however big its group. */
class SparklineTest {
  @Test
  void aLongSeriesIsSampledKeepingItsEnds() {
    List<Double> many = new ArrayList<>();
    for ( int i = 0; i < 100_000; i++ ) {
      many.add( (double) i );
    }
    List<Double> drawn = Sparkline.capped( many );
    assertEquals( Sparkline.MAX_POINTS, drawn.size() );
    assertEquals( 0d, drawn.get( 0 ) );
    assertEquals( 99_999d, drawn.get( drawn.size() - 1 ) );
    List<Double> few = List.of( 1d, 2d, 3d );
    assertSame( few, Sparkline.capped( few ) );
  }
}
