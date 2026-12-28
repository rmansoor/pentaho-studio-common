/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import java.awt.Color;
import java.util.ArrayList;
import java.util.List;

/**
 * What a chart draws on top of its data in the PDF (CWBA-795), as the dashboard draws it on screen (CWBA-168): a
 * forecast of the next periods with its band, reference lines and bands, and events marked at a category. The chart
 * kernel draws them with the browser's own code (chartExtras.ts, forecast.ts); this only says which (CWBA-805).
 */
public final class ChartExtras {

  /** A line at {@code value}, or a band from {@code value} to {@code to} when that is set. */
  public record Reference( String label, double value, Double to, Color color ) {
  }

  /** A marker at the category whose label is {@code at}. */
  public record Event( String at, String label ) {
  }

  public int forecastPeriods;
  public int season;
  public final List<Reference> references = new ArrayList<>();
  public final List<Event> events = new ArrayList<>();

  public boolean isEmpty() {
    return forecastPeriods <= 0 && references.isEmpty() && events.isEmpty();
  }
}
