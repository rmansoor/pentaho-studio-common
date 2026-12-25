package org.pentaho.studio.common.ai;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * The server-wide AI provider setting every assistant uses (CWBA-752/964): which provider, its model or deployment,
 * its address, and its key. The key is in clear here only; it is stored encrypted and never returned to a browser.
 * Each assistant keeps its own switches (on or off, what it may send) in its own settings.
 *
 * @param provider   a provider id ({@link AiProvider#id()}), or null when none is set
 * @param apiKey     in clear; "" when none is saved
 * @param updatedAt  epoch milliseconds of the last change, 0 when never saved
 */
public record AiSettings( String provider, String model, String endpoint, String deployment, String apiVersion, String apiKey,
                          String updatedBy, long updatedAt ) {

  public static final ObjectMapper JSON = new ObjectMapper();

  /** The file format's version; a reader refuses a newer one rather than guess. */
  public static final int VERSION = 1;

  private static final java.util.regex.Pattern PLAIN_NAME = java.util.regex.Pattern.compile( "[A-Za-z0-9._-]{1,100}" );

  public AiSettings {
    provider = blank( provider ) ? null : provider;
    model = model == null ? "" : model;
    endpoint = endpoint == null ? "" : endpoint;
    deployment = deployment == null ? "" : deployment;
    apiVersion = apiVersion == null ? "" : apiVersion;
    apiKey = apiKey == null ? "" : apiKey;
  }

  /** No provider set: every assistant says it isn't set up. */
  public static AiSettings none() {
    return new AiSettings( null, "", "", "", "", "", null, 0 );
  }

  public AiProvider kind() {
    return provider == null ? null : AiProvider.of( provider ).orElse( null );
  }

  /** What is still needed before a call can be made: names of the missing fields, empty when ready. */
  public List<String> missing() {
    List<String> out = new ArrayList<>();
    AiProvider p = kind();
    if ( p == null ) {
      out.add( "provider" );
      return out;
    }
    if ( p.usesModel() && model.isBlank() ) {
      out.add( "model" );
    }
    if ( p.usesEndpoint() && endpoint.isBlank() ) {
      out.add( "endpoint" );
    }
    if ( p.usesDeployment() && deployment.isBlank() ) {
      out.add( "deployment" );
    }
    if ( p.usesDeployment() && apiVersion.isBlank() ) {
      out.add( "apiVersion" );
    }
    if ( p.needsKey() && apiKey.isBlank() ) {
      out.add( "apiKey" );
    }
    return out;
  }

  public boolean ready() {
    return missing().isEmpty();
  }

  /**
   * These settings with an administrator's change applied: any of provider, model, endpoint, deployment, apiVersion,
   * apiKey and clearApiKey. A key left out is kept only while the provider stays the same, so changing the provider
   * never hands a saved key to another company. Fields that don't belong to the provider are cleared.
   *
   * @throws IllegalArgumentException with a message for the administrator when a value isn't acceptable
   */
  public AiSettings with( JsonNode change, String user, long at ) {
    if ( change == null || !change.isObject() ) {
      throw new IllegalArgumentException( "The change must be a JSON object." );
    }
    String p = change.has( "provider" ) ? text( change, "provider", 50 ) : provider;
    AiProvider kind = null;
    if ( !blank( p ) ) {
      kind = AiProvider.of( p ).orElseThrow( () -> new IllegalArgumentException( "Not a provider: choose one of " + AiProvider.ids() + "." ) );
    }
    boolean same = java.util.Objects.equals( blank( p ) ? null : p, provider );
    String m = change.has( "model" ) ? text( change, "model", 200 ) : same ? model : "";
    String e = change.has( "endpoint" ) ? text( change, "endpoint", 500 ) : same ? endpoint : "";
    String d = change.has( "deployment" ) ? text( change, "deployment", 100 ) : same ? deployment : "";
    String v = change.has( "apiVersion" ) ? text( change, "apiVersion", 100 ) : same ? apiVersion : "";
    String k = same ? apiKey : "";
    if ( change.path( "clearApiKey" ).asBoolean( false ) ) {
      k = "";
    }
    if ( change.hasNonNull( "apiKey" ) && !change.get( "apiKey" ).asText().isEmpty() ) {
      k = change.get( "apiKey" ).asText().strip();
      if ( k.length() > 4096 || k.chars().anyMatch( c -> c < 0x21 || c == 0x7f ) ) {
        throw new IllegalArgumentException( "The API key has spaces, control characters or more than 4096 characters." );
      }
    }
    if ( kind == null ) {
      return new AiSettings( null, "", "", "", "", "", user, at );
    }
    if ( !kind.usesModel() ) {
      m = "";
    }
    if ( !kind.usesEndpoint() ) {
      e = "";
    }
    if ( !kind.usesDeployment() ) {
      d = "";
      v = "";
    }
    if ( !e.isEmpty() ) {
      e = endpoint( e, kind == AiProvider.AZURE_OPENAI );
    }
    if ( !d.isEmpty() && !PLAIN_NAME.matcher( d ).matches() ) {
      throw new IllegalArgumentException( "The deployment is a plain name: letters, digits, '.', '_' and '-'." );
    }
    if ( !v.isEmpty() && !PLAIN_NAME.matcher( v ).matches() ) {
      throw new IllegalArgumentException( "The API version is a plain name, such as 2024-10-21." );
    }
    return new AiSettings( kind.id(), m, e, d, v, k, user, at );
  }

  /** An endpoint as kept: an absolute http(s) address without user or password, https for Azure, no trailing slash. */
  static String endpoint( String value, boolean httpsOnly ) {
    URI u;
    try {
      u = new URI( value );
    } catch ( Exception x ) {
      throw new IllegalArgumentException( "The endpoint isn't a web address." );
    }
    String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase( java.util.Locale.ROOT );
    if ( !( scheme.equals( "https" ) || !httpsOnly && scheme.equals( "http" ) ) || u.getHost() == null ) {
      throw new IllegalArgumentException( httpsOnly ? "The endpoint must be an https:// address." : "The endpoint must be an http:// or https:// address." );
    }
    if ( u.getRawUserInfo() != null || u.getRawQuery() != null || u.getRawFragment() != null ) {
      throw new IllegalArgumentException( "The endpoint can't hold a user, a password, a query or a fragment; put the key in the API key field." );
    }
    String s = u.toString();
    while ( s.endsWith( "/" ) ) {
      s = s.substring( 0, s.length() - 1 );
    }
    return s;
  }

  /**
   * What administrators see: everything but the key, which shows only as saved or not, plus the providers to choose
   * from and what is still missing.
   */
  public Map<String, Object> view() {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put( "provider", provider );
    m.put( "model", model );
    m.put( "endpoint", endpoint );
    m.put( "deployment", deployment );
    m.put( "apiVersion", apiVersion );
    m.put( "keySaved", !apiKey.isEmpty() );
    m.put( "ready", ready() );
    m.put( "missing", missing() );
    m.put( "updatedBy", updatedBy );
    m.put( "updatedAt", updatedAt );
    List<Map<String, Object>> providers = new ArrayList<>();
    for ( AiProvider p : AiProvider.values() ) {
      Map<String, Object> d = new LinkedHashMap<>();
      d.put( "id", p.id() );
      d.put( "label", p.label() );
      d.put( "usesModel", p.usesModel() );
      d.put( "usesEndpoint", p.usesEndpoint() );
      d.put( "usesDeployment", p.usesDeployment() );
      d.put( "needsKey", p.needsKey() );
      providers.add( d );
    }
    m.put( "providers", providers );
    return m;
  }

  /** What every assistant may show anyone who can use it: the provider and model, never the address or the key. */
  public Map<String, Object> summary() {
    Map<String, Object> m = new LinkedHashMap<>();
    AiProvider p = kind();
    m.put( "provider", provider );
    m.put( "label", p == null ? null : p.label() );
    m.put( "model", p != null && p.usesDeployment() ? deployment : model );
    m.put( "ready", ready() );
    return m;
  }

  /** The settings as JSON with the key in clear; {@link AiSettingsStore} seals it before storing. */
  ObjectNode toNode() {
    ObjectNode n = JSON.createObjectNode();
    n.put( "version", VERSION );
    n.put( "provider", provider );
    n.put( "model", model );
    n.put( "endpoint", endpoint );
    n.put( "deployment", deployment );
    n.put( "apiVersion", apiVersion );
    n.put( "apiKey", apiKey );
    n.put( "updatedBy", updatedBy );
    n.put( "updatedAt", updatedAt );
    return n;
  }

  /** Settings from JSON with the key in clear; an unknown provider reads as none. */
  static AiSettings fromNode( JsonNode n ) {
    String p = n.path( "provider" ).asText( "" );
    if ( AiProvider.of( p ).isEmpty() ) {
      return none();
    }
    return new AiSettings( p, n.path( "model" ).asText( "" ), n.path( "endpoint" ).asText( "" ), n.path( "deployment" ).asText( "" ),
      n.path( "apiVersion" ).asText( "" ), n.path( "apiKey" ).asText( "" ), n.path( "updatedBy" ).asText( null ),
      n.path( "updatedAt" ).asLong( 0 ) );
  }

  @Override
  public String toString() {
    // Never the key, should a record be logged.
    return "AiSettings[provider=" + provider + ", model=" + model + ", endpoint=" + endpoint + ", deployment=" + deployment
      + ", keySaved=" + !apiKey.isEmpty() + "]";
  }

  private static boolean blank( String s ) {
    return s == null || s.isBlank();
  }

  private static String text( JsonNode change, String field, int max ) {
    JsonNode v = change.get( field );
    if ( v == null || v.isNull() ) {
      return "";
    }
    if ( !v.isTextual() ) {
      throw new IllegalArgumentException( field + " must be text." );
    }
    String s = v.asText().strip();
    if ( s.length() > max || s.chars().anyMatch( c -> c < 0x20 || c == 0x7f ) ) {
      throw new IllegalArgumentException( field + " has control characters or more than " + max + " characters." );
    }
    return s;
  }
}
