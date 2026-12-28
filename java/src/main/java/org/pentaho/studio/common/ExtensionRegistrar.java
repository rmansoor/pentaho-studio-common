/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.pentaho.platform.api.mimetype.IMimeType;
import org.pentaho.platform.api.mimetype.IPlatformMimeResolver;
import org.pentaho.platform.api.repository2.unified.Converter;
import org.pentaho.platform.api.repository2.unified.IRepositoryContentConverterHandler;
import org.pentaho.platform.core.mimetype.MimeType;
import org.pentaho.platform.engine.core.system.PentahoSystem;

import java.util.Collections;
import java.util.List;

/**
 * Registers a plugin's file extensions (e.g. .xtable) with the repository's mime resolver and
 * content-converter handler, so they can be saved through PUT /api/repo/files/{path} and
 * imported/exported like any other content, without editing ImportHandlerMimeTypeDefinitions.xml.
 * They reuse the platform's "application/json" mime type and its stream converter.
 *
 * <p>Each Studio plugin owns one instance for its own extensions; call {@link #ensureRegistered()}
 * from the plugin's lifecycle listener and from its GET /system/status (self-heal when plugin start-up
 * raced the importer).</p>
 */
public final class ExtensionRegistrar {
  private static final Log LOG = LogFactory.getLog( ExtensionRegistrar.class );
  static final String MIME = "application/json";

  private final String label;
  private final List<String> extensions;
  private volatile String lastError;

  public ExtensionRegistrar( String label, List<String> extensions ) {
    this.label = label;
    this.extensions = List.copyOf( extensions );
  }

  public List<String> extensions() {
    return extensions;
  }

  /** Idempotent. Returns a one-line status, also served by the plugin's GET /system/status. */
  public synchronized String ensureRegistered() {
    try {
      IRepositoryContentConverterHandler converters = PentahoSystem.get( IRepositoryContentConverterHandler.class );
      if ( converters != null && extensions.stream().allMatch( e -> converters.getConverter( e ) != null ) ) {
        return "extensions registered " + extensions;
      }
      register();
      boolean ok = converters != null && extensions.stream().allMatch( e -> converters.getConverter( e ) != null );
      lastError = ok ? null : "registration did not take effect";
      return ok ? "extensions registered " + extensions : "could not register extensions: " + lastError;
    } catch ( Throwable t ) {
      lastError = t.getClass().getSimpleName() + ": " + t.getMessage();
      LOG.error( label + ": could not register file extensions " + extensions, t );
      return "could not register extensions: " + lastError;
    }
  }

  public boolean isReady( String status ) {
    return status.startsWith( "extensions registered" );
  }

  private void register() {
    IPlatformMimeResolver resolver = PentahoSystem.get( IPlatformMimeResolver.class );
    IRepositoryContentConverterHandler converters = PentahoSystem.get( IRepositoryContentConverterHandler.class );
    if ( resolver == null || converters == null ) {
      LOG.warn( label + ": mime resolver / converter handler unavailable; extensions not registered" );
      return;
    }
    IMimeType json = resolver.resolveMimeTypeForFileName( "probe.json" );
    Converter converter = json != null ? json.getConverter() : null;
    if ( converter == null ) {
      converter = converters.getConverter( "json" );
    }
    if ( converter == null ) {
      // The importer adds its converters lazily; the platform's stream converter is always published.
      converter = PentahoSystem.get( Converter.class, null, Collections.singletonMap( "name", "streamConverter" ) );
    }
    if ( converter == null ) {
      LOG.warn( label + ": no converter registered for .json; extensions not registered" );
      return;
    }
    MimeType mime = new MimeType( json != null ? json.getName() : MIME, extensions );
    mime.setConverter( converter );
    mime.setHidden( false );
    resolver.addMimeType( mime );
    for ( String ext : extensions ) {
      converters.addConverter( ext, converter );
    }
    LOG.info( label + ": registered repository extensions " + extensions );
  }
}
