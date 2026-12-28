/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.pdi.fixtures;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The shared .ktr fixtures and what the transformation policy says of each (CWBA-695). Shipped in studio-common's
 * test jar: data-access and Studio Reporting run their own path on the same files and check they reach these verdicts.
 */
public final class PolicyFixtures {

  /** What the policy says of one file: the code steps found (empty for none), or that it can't be read. */
  public static final class Verdict {
    public final List<String> codeSteps;
    public final boolean unreadable;

    Verdict( List<String> codeSteps, boolean unreadable ) {
      this.codeSteps = codeSteps;
      this.unreadable = unreadable;
    }

    @Override
    public String toString() {
      return unreadable ? "unreadable" : codeSteps.toString();
    }
  }

  private PolicyFixtures() {
  }

  /** Each fixture's name and expected verdict, in file order. */
  public static Map<String, Verdict> verdicts() {
    Map<String, Verdict> out = new LinkedHashMap<>();
    try ( InputStream in = open( "verdicts.json" ) ) {
      JsonNode all = new ObjectMapper().readTree( in ).path( "verdicts" );
      all.fields().forEachRemaining( e -> {
        if ( e.getValue().isArray() ) {
          List<String> steps = new ArrayList<>();
          e.getValue().forEach( s -> steps.add( s.asText() ) );
          out.put( e.getKey(), new Verdict( steps, false ) );
        } else {
          out.put( e.getKey(), new Verdict( List.of(), true ) );
        }
      } );
    } catch ( IOException e ) {
      throw new UncheckedIOException( e );
    }
    return out;
  }

  /** A fixture's bytes. */
  public static byte[] ktr( String name ) {
    try ( InputStream in = open( name ) ) {
      return in.readAllBytes();
    } catch ( IOException e ) {
      throw new UncheckedIOException( e );
    }
  }

  private static InputStream open( String name ) throws IOException {
    InputStream in = PolicyFixtures.class.getResourceAsStream( name );
    if ( in == null ) {
      throw new IOException( "No fixture " + name );
    }
    return in;
  }
}
