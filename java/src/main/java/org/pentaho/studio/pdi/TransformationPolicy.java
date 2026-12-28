/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.pdi;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.xml.sax.SAXParseException;
import org.xml.sax.helpers.DefaultHandler;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * What a transformation the server runs for a plugin may contain, and where it may come from (CWBA-695). Data-access's
 * datasets and Studio Reporting's PDI data sources both apply it, so the list of steps and the checks can't drift.
 *
 * <p>Running a transformation is running code on the server: these step types run OS commands, Java, scripts, or other
 * transformations and jobs (which this check can't see into), so they're refused unless an administrator allows them.
 */
public final class TransformationPolicy {

  /** Kettle step type ids that run code or other content. */
  public static final Set<String> CODE_STEPS = Set.of(
    "ExecProcess",          // Execute a process
    "UserDefinedJavaClass", // User Defined Java Class
    "Janino",               // User Defined Java Expression
    "ScriptValueMod",       // Modified JavaScript Value
    "ScriptValuesModDummy",
    "SCRIPT",               // Script (JSR-223)
    "SSH",                  // Run SSH commands
    "XSLT",                 // XSL transformation (extension functions can call Java)
    "RuleExecutor", "RuleAccumulator", // Drools rules
    "MetaInject", "TransExecutor", "JobExecutor", "Mapping", "SimpleMapping", "SingleThreader" // other transformations, jobs
  );

  private TransformationPolicy() {
  }

  /** The steps of a {@code .ktr} that run code, as "name (type)"; empty when none. */
  public static List<String> codeSteps( byte[] ktr ) throws IOException {
    List<String> found = new ArrayList<>();
    NodeList steps = parse( ktr ).getElementsByTagName( "step" );
    for ( int i = 0; i < steps.getLength(); i++ ) {
      Element step = (Element) steps.item( i );
      String type = child( step, "type" );
      if ( type != null && CODE_STEPS.contains( type.trim() ) ) {
        found.add( child( step, "name" ) + " (" + type.trim() + ")" );
      }
    }
    return found;
  }

  /** XML without DTDs, external entities or XInclude; a malformed file is an error, not a line on the console. */
  public static Document parse( byte[] ktr ) throws IOException {
    try {
      DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
      f.setFeature( "http://apache.org/xml/features/disallow-doctype-decl", true );
      f.setFeature( XMLConstants.FEATURE_SECURE_PROCESSING, true );
      f.setXIncludeAware( false );
      f.setExpandEntityReferences( false );
      DocumentBuilder b = f.newDocumentBuilder();
      b.setErrorHandler( new DefaultHandler() {
        @Override
        public void fatalError( SAXParseException e ) throws SAXParseException {
          throw e;
        }
      } );
      return b.parse( new ByteArrayInputStream( ktr ) );
    } catch ( Exception e ) {
      throw new IOException( "The transformation couldn't be read: " + e.getMessage(), e );
    }
  }

  /** Whether a path is inside {@code folder} (not the folder itself), without climbing out of it. */
  public static boolean holds( String folder, String path ) {
    String f = folder == null ? "" : folder.trim().replaceAll( "/+$", "" );
    return !f.isEmpty() && path != null && path.startsWith( f + "/" ) && !climbs( path );
  }

  /** Whether a path climbs out of where it starts: a {@code ..} segment (either slash). */
  public static boolean climbs( String path ) {
    if ( path == null ) {
      return false;
    }
    for ( String segment : path.replace( '\\', '/' ).split( "/" ) ) {
      if ( segment.trim().equals( ".." ) ) {
        return true;
      }
    }
    return false;
  }

  private static String child( Element e, String tag ) {
    for ( org.w3c.dom.Node n = e.getFirstChild(); n != null; n = n.getNextSibling() ) {
      if ( n instanceof Element && tag.equals( n.getNodeName() ) ) {
        return n.getTextContent();
      }
    }
    return null;
  }
}
