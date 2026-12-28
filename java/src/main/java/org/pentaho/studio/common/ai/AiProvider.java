/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/**
 * The providers every assistant can use (CWBA-752), with the settings each needs. Ids are what the shared setting
 * file stores; they never change.
 */
public enum AiProvider {
  CLAUDE( "claude", "Anthropic Claude", true, false, false ),
  OPENAI( "openai", "OpenAI", true, false, false ),
  AZURE_OPENAI( "azure-openai", "Azure OpenAI", false, true, true ),
  GEMINI( "gemini", "Google Gemini", true, false, false ),
  BEDROCK( "bedrock", "AWS Bedrock", true, false, false ),
  OPENAI_COMPATIBLE( "openai-compatible", "Other OpenAI-compatible endpoint", true, true, false );

  private final String id;
  private final String label;
  private final boolean usesModel;
  private final boolean usesEndpoint;
  private final boolean azure;

  AiProvider( String id, String label, boolean usesModel, boolean usesEndpoint, boolean azure ) {
    this.id = id;
    this.label = label;
    this.usesModel = usesModel;
    this.usesEndpoint = usesEndpoint;
    this.azure = azure;
  }

  public String id() {
    return id;
  }

  public String label() {
    return label;
  }

  /** Whether a model id is set (Azure names a deployment instead). */
  public boolean usesModel() {
    return usesModel;
  }

  /** Whether an endpoint address is set. */
  public boolean usesEndpoint() {
    return usesEndpoint;
  }

  /** Whether a deployment and API version are set (Azure). */
  public boolean usesDeployment() {
    return azure;
  }

  /** Whether an AWS region, access key id and secret access key are set (Bedrock) in place of an API key. */
  public boolean usesAws() {
    return this == BEDROCK;
  }

  /** Whether an API key is required (an OpenAI-compatible endpoint, such as a local model server, may need none). */
  public boolean needsKey() {
    return this != OPENAI_COMPATIBLE;
  }

  public static Optional<AiProvider> of( String id ) {
    return Arrays.stream( values() ).filter( p -> p.id.equals( id ) ).findFirst();
  }

  public static List<String> ids() {
    return Arrays.stream( values() ).map( AiProvider::id ).toList();
  }
}
