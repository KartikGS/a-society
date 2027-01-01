import path from 'node:path';
import type { FlowRef, FlowRun, OperatorRenderSink, RuntimeMessageParam } from '../../common/types.js';
import type { HostAgentId } from '../../../shared/settings.js';
import { LLMGatewayError } from '../../common/types.js';
import { resolveHostRoleModel } from '../../orchestration/host-role-model.js';
import { assertHostReady, getHostAgent } from '../../providers/host-agents/registry.js';
import { getAgentModeSettings } from '../../settings/settings-store.js';
import {
  compactRoleSession,
  type CompactionTrigger,
  type RoleSessionCompactionResult,
} from '../../orchestration/compaction.js';
import { resolveRoleModel } from '../../orchestration/role-model.js';
import * as SessionStore from '../../orchestration/store.js';

export async function compactPersistedRoleContext(options: {
  flowRun: FlowRun;
  flowRef: FlowRef;
  roleName: string;
  roleInstanceId: string;
  trigger: CompactionTrigger;
  signal: AbortSignal;
  operatorRenderer: OperatorRenderSink;
}): Promise<RoleSessionCompactionResult> {
  const session = SessionStore.loadRoleSession(
    options.roleInstanceId,
    options.flowRef
  );
  if (!session) {
    const reason = `No persisted session found for role "${options.roleName}".`;
    options.operatorRenderer.emit({
      kind: 'session.compaction_failed',
      role: options.roleName,
      trigger: options.trigger,
      reason,
    });
    return { compacted: false, reason };
  }

  options.operatorRenderer.emit({
    kind: 'session.compaction_started',
    role: options.roleName,
    trigger: options.trigger,
  });

  const nodeId = session.currentNodeContext?.nodeId ?? session.currentNodeId ?? options.roleInstanceId;
  const exchanges = session.currentNodeContext?.exchanges?.length
    ? session.currentNodeContext.exchanges as RuntimeMessageParam[]
    : session.transcriptHistory as RuntimeMessageParam[];

  let result: RoleSessionCompactionResult;
  try {
    result = await compactRoleSession({
      session,
      flowRun: options.flowRun,
      roleName: options.roleName,
      trigger: options.trigger,
      signal: options.signal,
      operatorRenderer: options.operatorRenderer,
      nodeId,
      exchanges,
      model: resolveRoleModel(options.flowRef, options.roleInstanceId),
    });
  } catch (error) {
    if (options.signal.aborted) {
      const reason = 'Context compaction aborted by operator.';
      options.operatorRenderer.emit({
        kind: 'session.compaction_failed',
        role: options.roleName,
        trigger: options.trigger,
        reason,
      });
      return { compacted: false, aborted: true, reason };
    }
    const reason = error instanceof Error ? error.message : String(error);
    options.operatorRenderer.emit({
      kind: 'session.compaction_failed',
      role: options.roleName,
      trigger: options.trigger,
      reason,
    });
    throw error;
  }

  if (!result.compacted) {
    options.operatorRenderer.emit({
      kind: 'session.compaction_failed',
      role: options.roleName,
      trigger: options.trigger,
      reason: result.reason ?? 'No context was available to compact.',
    });
    return result;
  }

  SessionStore.saveRoleSession(session, options.flowRef);
  options.operatorRenderer.emit({
    kind: 'session.compacted',
    role: options.roleName,
    nodeId,
    trigger: options.trigger,
    archiveId: result.archiveId!,
  });

  return result;
}

export interface HostCompactionOutcome {
  compacted: boolean;
  aborted?: boolean;
  reason?: string;
}

/**
 * Asks the coding agent to compact a role's conversation (`/compact` on Claude Code).
 * The runtime keeps its own transcript; only the host's conversation shrinks.
 */
export async function compactHostRoleConversation(options: {
  flowRun: FlowRun;
  flowRef: FlowRef;
  roleName: string;
  roleInstanceId: string;
  agentId: HostAgentId;
  signal: AbortSignal;
  operatorRenderer: OperatorRenderSink;
}): Promise<HostCompactionOutcome> {
  const fail = (reason: string, aborted = false): HostCompactionOutcome => {
    options.operatorRenderer.emit({ kind: 'session.compaction_failed', role: options.roleName, trigger: 'manual', reason });
    return { compacted: false, reason, ...(aborted ? { aborted } : {}) };
  };

  const adapter = getHostAgent(options.agentId);
  if (!adapter.capabilities.compaction || !adapter.compact) {
    return fail(`${adapter.displayName} cannot compact a conversation on request.`);
  }
  const session = SessionStore.loadRoleSession(options.roleInstanceId, options.flowRef);
  const conversation = session?.hostSession?.agentId === options.agentId ? session.hostSession : undefined;
  if (!session || !conversation) {
    return fail(`Role "${options.roleName}" has no ${adapter.displayName} conversation to compact yet.`);
  }

  options.operatorRenderer.emit({ kind: 'session.compaction_started', role: options.roleName, trigger: 'manual' });
  let result;
  try {
    const { executablePath } = getAgentModeSettings();
    await assertHostReady(adapter, executablePath);
    result = await adapter.compact({
      conversationId: conversation.conversationId,
      cwd: path.join(options.flowRun.workspaceRoot, options.flowRun.projectNamespace),
      model: resolveHostRoleModel(options.flowRef, options.roleInstanceId, options.agentId).model,
    }, options.signal, executablePath);
  } catch (error) {
    if (options.signal.aborted || (error instanceof LLMGatewayError && error.type === 'ABORTED')) {
      return fail('Context compaction aborted by operator.', true);
    }
    return fail(error instanceof Error ? error.message : String(error));
  }

  if (result.kind === 'conversation-missing') {
    return fail(`${adapter.displayName} no longer has this role's conversation; its next turn starts a new one.`);
  }
  if (result.kind === 'not-compacted') return fail(result.reason);

  session.latestContextUsage = result.contextUsage ?? 0;
  SessionStore.saveRoleSession(session, options.flowRef);
  options.operatorRenderer.emit({
    kind: 'session.compacted',
    role: options.roleName,
    nodeId: session.currentNodeId ?? options.roleInstanceId,
    trigger: 'manual',
    ...(result.contextUsage !== undefined ? { contextUsage: result.contextUsage } : {}),
  });
  return { compacted: true };
}
