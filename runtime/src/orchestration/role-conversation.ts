import type { RoleSession } from '../common/types.js';
import { getAgentModeSettings } from '../settings/settings-store.js';

/** True when a role starts a new conversation at each node and backward-pass step. */
export function isNewConversationPerNode(): boolean {
  return getAgentModeSettings().newConversationPerNode;
}

/**
 * Starts the role's next turn in a new conversation: an empty transcript, a freshly
 * built system prompt, and, in agent mode, a new host conversation. The operator feed
 * and compaction archives are kept.
 */
export function startNewRoleConversation(session: RoleSession): void {
  session.transcriptHistory = [];
  delete session.currentNodeContext;
  delete session.systemPrompt;
  delete session.hostSession;
  session.latestContextUsage = 0;
}
