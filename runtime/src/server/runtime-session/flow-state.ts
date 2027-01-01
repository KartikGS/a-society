import { getActiveNodeIds } from '../../../shared/flow-state.js';
import { AWAITING_HUMAN_REASON } from '../../../shared/protocol-constants.js';
import type {
  FlowRef,
  FlowRun,
} from '../../common/types.js';
import { resolveCapabilityGate } from '../../orchestration/capability-selection.js';
import { resolveRoleModel, resolveRoleModelGate } from '../../orchestration/role-model.js';
import { resolveHostModelGate } from '../../orchestration/host-role-model.js';
import * as SessionStore from '../../orchestration/store.js';
import { resolveTurnBackend } from '../../settings/turn-backend.js';
import { isProjectSettingsEnabled } from '../../projects/project-settings-store.js';
import type { FlowStateMessage, RoleConfigurationPending } from '../protocol.js';
import { loadRoleContextSizes } from './feed.js';
import { getHostAgent } from '../../providers/host-agents/registry.js';
import type { ActiveSession } from './types.js';

type ReadFlowRun = (ref: FlowRef) => FlowRun | null;

export function buildFlowStateMessage(
  session: ActiveSession | null,
  ref: FlowRef,
  readFlowRun: ReadFlowRun
): FlowStateMessage | null {
  const flowRun = readFlowRun(ref);
  if (!flowRun) return null;
  const backwardActive = session
    ? Array.from(session.backwardActive).filter((nodeId) => getActiveNodeIds(flowRun).includes(nodeId))
    : [];
  const sizes = session
    ? { contextUsageByRole: { ...session.latestContextUsageByRole }, systemPromptBytesByRole: { ...session.systemPromptBytesByRole } }
    : loadRoleContextSizes(ref, SessionStore.listRoleKeys(ref));
  const backend = resolveTurnBackend(flowRun);
  // The window each role's meter measures against: in an API flow, the context window of
  // the model the role runs on (its persisted selection when usable, otherwise the active
  // model); in a host flow, the size at which the coding agent compacts on its own.
  const hostWindow = backend.kind === 'host' ? getHostAgent(backend.agentId).autoCompactionWindow() : null;
  const contextWindowByRole: Record<string, number> = Object.fromEntries(
    SessionStore.listRoleKeys(ref)
      .map((roleKey) => {
        if (backend.kind === 'host') return hostWindow ? [roleKey, hostWindow] as const : null;
        const model = resolveRoleModel(ref, roleKey);
        return model ? [roleKey, model.contextWindow] as const : null;
      })
      .filter((entry): entry is [string, number] => entry !== null)
  );
  // Pending configuration dimensions per node awaiting role configuration, so the
  // UI prompts only for dimensions left manual (auto-resolved ones read as decided).
  const roleConfigurations: Record<string, RoleConfigurationPending> = {};
  for (const [awaitingNodeId, awaitingState] of Object.entries(flowRun.awaitingHumanNodes)) {
    if (awaitingState.reason !== AWAITING_HUMAN_REASON.ROLE_CONFIGURATION) continue;
    if (backend.kind === 'host') {
      // Host flows configure only the host model/effort; skills and MCP are host-managed.
      roleConfigurations[awaitingNodeId] = {
        pendingModel: resolveHostModelGate(ref, awaitingState.role, backend.agentId).kind === 'selection-required',
        pendingSkills: false,
        pendingMcp: false,
      };
      continue;
    }
    const modelGate = resolveRoleModelGate(ref, awaitingState.role);
    const capabilityGate = resolveCapabilityGate(ref, awaitingState.role);
    roleConfigurations[awaitingNodeId] = {
      pendingModel: modelGate.kind === 'selection-required',
      pendingSkills: capabilityGate.kind === 'selection-required' && capabilityGate.pendingSkills,
      pendingMcp: capabilityGate.kind === 'selection-required' && capabilityGate.pendingMcp,
    };
  }
  return {
    type: 'flow_state',
    flowRef: ref,
    flowRun,
    backwardActive,
    hasActiveSession: session !== null && !session.finished,
    contextUsageByRole: sizes.contextUsageByRole,
    contextWindowByRole,
    systemPromptBytesByRole: sizes.systemPromptBytesByRole,
    roleConfigurations,
    projectSettingsEnabled: isProjectSettingsEnabled(ref.projectNamespace),
  };
}
