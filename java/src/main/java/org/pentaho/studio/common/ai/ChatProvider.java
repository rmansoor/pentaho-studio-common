/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.common.ai;

/** A language model provider (CWBA-964): one call of a conversation. Tests use their own. */
public interface ChatProvider {

  /** The provider's id, as in {@link AiProvider#id()}. */
  String id();

  /**
   * One call. A failed call is a {@link ProviderError}: the provider's HTTP status (0 when it can't be reached) and its
   * message, without the key and at most 300 characters.
   */
  Chat.Reply chat( Chat.Request request );
}
