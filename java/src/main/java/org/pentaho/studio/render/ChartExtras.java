package org.pentaho.studio.render;

import java.awt.Color;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * What a chart draws on top of its data in the PDF (CWBA-795), as the dashboard draws it on screen (CWBA-168): a
 * forecast of the next periods with its band, reference lines and bands, and events marked at a category.
 */
public final class ChartExtras {

  /** A line at {@code value}, or a band from {@code value} to {@code to} when that is set. */
  public record Reference( String label, double value, Double to, Color color ) {
  }

  /** A marker at the category whose label is {@code at}. */
  public record Event( String at, String label ) {
  }

  /** A forecast: one mean, lower and upper value per future period. */
  public record Forecast( double[] mean, double[] lower, double[] upper, boolean seasonal ) {
  }

  public int forecastPeriods;
  public int season;
  public final List<Reference> references = new ArrayList<>();
  public final List<Event> events = new ArrayList<>();

  public boolean isEmpty() {
    return forecastPeriods <= 0 && references.isEmpty() && events.isEmpty();
  }

  /**
   * The next {@code periods} values of a series, as the browser computes them (@studio/common lib/forecast.ts):
   * exponential smoothing with an additive trend, and additive Holt–Winters seasonality once there are two full
   * seasons; weights from a small grid by the smallest squared error; the band is ±1.96 σ of the one-step errors,
   * widening with √h. Null for fewer than 4 values, a gap, or no periods.
   */
  public static Forecast forecast( Double[] values, int periods, int season ) {
    if ( periods < 1 || values.length < 4 || Arrays.stream( values ).anyMatch( v -> v == null || !Double.isFinite( v ) ) ) {
      return null;
    }
    double[] y = Arrays.stream( values ).mapToDouble( Double::doubleValue ).toArray();
    int m = season > 1 && y.length >= 2 * season ? season : 1;
    double[] alphas = { 0.1, 0.3, 0.5, 0.7, 0.9 };
    double[] betas = { 0.05, 0.1, 0.3 };
    double[] gammas = m > 1 ? new double[] { 0.1, 0.3, 0.5 } : new double[] { 0 };
    Run best = null;
    for ( double a : alphas ) {
      for ( double b : betas ) {
        for ( double g : gammas ) {
          Run r = new Run( y, a, b, g, m );
          if ( best == null || r.sse < best.sse ) {
            best = r;
          }
        }
      }
    }
    double sd = Math.sqrt( best.sse / Math.max( 1, best.fits - 1 ) );
    double[] mean = new double[ periods ];
    double[] lower = new double[ periods ];
    double[] upper = new double[ periods ];
    for ( int h = 1; h <= periods; h++ ) {
      mean[ h - 1 ] = best.at( h );
      double half = 1.96 * sd * Math.sqrt( h );
      lower[ h - 1 ] = mean[ h - 1 ] - half;
      upper[ h - 1 ] = mean[ h - 1 ] + half;
    }
    return new Forecast( mean, lower, upper, m > 1 );
  }

  /** One set of smoothing weights run over the series: its squared error and its state at the end. */
  private static final class Run {
    double level;
    double trend;
    final double[] seas;
    final int m;
    final int n;
    double sse;
    int fits;

    Run( double[] y, double alpha, double beta, double gamma, int m ) {
      this.m = m;
      this.n = y.length;
      seas = new double[ m ];
      if ( m > 1 ) {
        double first = 0;
        double second = 0;
        for ( int i = 0; i < m; i++ ) {
          first += y[ i ];
          second += y[ m + i ];
        }
        first /= m;
        second /= m;
        level = first;
        trend = ( second - first ) / m;
        for ( int i = 0; i < m; i++ ) {
          seas[ i ] = y[ i ] - first;
        }
      } else {
        level = y[ 0 ];
        trend = y[ 1 ] - y[ 0 ];
      }
      for ( int t = m > 1 ? m : 1; t < y.length; t++ ) {
        double s = m > 1 ? seas[ t % m ] : 0;
        double f = level + trend + s;
        sse += ( y[ t ] - f ) * ( y[ t ] - f );
        fits++;
        double prev = level;
        level = alpha * ( y[ t ] - s ) + ( 1 - alpha ) * ( level + trend );
        trend = beta * ( level - prev ) + ( 1 - beta ) * trend;
        if ( m > 1 ) {
          seas[ t % m ] = gamma * ( y[ t ] - level ) + ( 1 - gamma ) * s;
        }
      }
    }

    double at( int h ) {
      return level + h * trend + ( m > 1 ? seas[ ( n + h - 1 ) % m ] : 0 );
    }
  }
}
