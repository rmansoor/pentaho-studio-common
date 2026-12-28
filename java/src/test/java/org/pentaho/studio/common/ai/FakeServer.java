/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;

import com.sun.net.httpserver.HttpServer;

/** A provider stand-in on 127.0.0.1: answers each call with the next queued reply and keeps what was sent. */
final class FakeServer implements AutoCloseable {

  record Call( String method, String path, String query, Map<String, List<String>> headers, String body ) {
    String header( String name ) {
      return headers.entrySet().stream().filter( e -> e.getKey().equalsIgnoreCase( name ) ).findFirst()
        .map( e -> e.getValue().get( 0 ) ).orElse( null );
    }
  }

  private record Answer( int status, String body ) {
  }

  final List<Call> calls = new ArrayList<>();
  private final Deque<Answer> answers = new ArrayDeque<>();
  private final HttpServer server;

  FakeServer() throws IOException {
    server = HttpServer.create( new InetSocketAddress( "127.0.0.1", 0 ), 0 );
    server.createContext( "/", ex -> {
      String body = new String( ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8 );
      synchronized ( calls ) {
        calls.add( new Call( ex.getRequestMethod(), ex.getRequestURI().getPath(), ex.getRequestURI().getRawQuery(),
          Map.copyOf( ex.getRequestHeaders() ), body ) );
      }
      Answer a;
      synchronized ( answers ) {
        a = answers.isEmpty() ? new Answer( 500, "{\"error\":{\"message\":\"no answer queued\"}}" ) : answers.poll();
      }
      byte[] out = a.body().getBytes( StandardCharsets.UTF_8 );
      ex.getResponseHeaders().add( "Content-Type", "application/json" );
      ex.sendResponseHeaders( a.status(), out.length );
      try ( OutputStream o = ex.getResponseBody() ) {
        o.write( out );
      }
    } );
    server.start();
  }

  FakeServer answer( int status, String body ) {
    answers.add( new Answer( status, body ) );
    return this;
  }

  String base() {
    return "http://127.0.0.1:" + server.getAddress().getPort();
  }

  Call last() {
    return calls.get( calls.size() - 1 );
  }

  @Override
  public void close() {
    server.stop( 0 );
  }
}
