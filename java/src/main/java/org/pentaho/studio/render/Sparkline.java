/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfContentByte;

import java.awt.Color;
import java.util.ArrayList;
import java.util.List;

/**
 * A small line or bar chart drawn as vector paths inside a PDF table cell, as the Sparkline component draws it on
 * screen (CWBA-795, CWBA-797): no chart engine and no image. Used by a pivot's trend column and a report's total rows.
 */
public final class Sparkline {
  /** At most this many points are drawn; a longer series is sampled evenly, keeping its first and last point. */
  public static final int MAX_POINTS = 500;

  private Sparkline() {
  }

  /** The points drawn: the values themselves, or {@link #MAX_POINTS} of them taken evenly. */
  public static List<Double> capped( List<Double> values ) {
    if ( values.size() <= MAX_POINTS ) {
      return values;
    }
    List<Double> out = new ArrayList<>( MAX_POINTS );
    double step = ( values.size() - 1 ) / (double) ( MAX_POINTS - 1 );
    for ( int i = 0; i < MAX_POINTS; i++ ) {
      out.add( values.get( (int) Math.round( i * step ) ) );
    }
    return out;
  }

  /** Draws the values in the cell's box less {@code pad}: a line through them, or a bar for each from zero. */
  public static void draw( PdfContentByte g, Rectangle at, float pad, List<Double> all, boolean bars, Color color ) {
    List<Double> values = capped( all );
    if ( values.size() < ( bars ? 1 : 2 ) ) {
      return;
    }
    double lo = values.stream().mapToDouble( Double::doubleValue ).min().orElse( 0 );
    double hi = values.stream().mapToDouble( Double::doubleValue ).max().orElse( 0 );
    if ( bars ) {
      lo = Math.min( 0, lo );
      hi = Math.max( 0, hi );
    }
    double span = hi == lo ? 1 : hi - lo;
    float left = at.getLeft() + pad;
    float bottom = at.getBottom() + pad;
    float w = Math.max( 1, at.getWidth() - 2 * pad );
    float h = Math.max( 1, at.getHeight() - 2 * pad );
    g.saveState();
    if ( bars ) {
      g.setColorFill( color );
      float step = w / values.size();
      float zero = (float) ( bottom + ( 0 - lo ) / span * h );
      for ( int i = 0; i < values.size(); i++ ) {
        float y = (float) ( bottom + ( values.get( i ) - lo ) / span * h );
        g.rectangle( left + i * step + step * 0.15f, Math.min( zero, y ), step * 0.7f, Math.max( 0.3f, Math.abs( y - zero ) ) );
      }
      g.fill();
    } else {
      g.setColorStroke( color );
      g.setLineWidth( 0.8f );
      for ( int i = 0; i < values.size(); i++ ) {
        float x = left + w * i / ( values.size() - 1 );
        float y = (float) ( bottom + ( values.get( i ) - lo ) / span * h );
        if ( i == 0 ) {
          g.moveTo( x, y );
        } else {
          g.lineTo( x, y );
        }
      }
      g.stroke();
    }
    g.restoreState();
  }
}
