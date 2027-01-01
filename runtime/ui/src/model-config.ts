import { DEFAULT_AGENT_MODE_SETTINGS, isHostAgentId } from '../../shared/settings.js';
import type {
  AgentModeResponse,
  AgentModeSettings,
  FeedSettings,
  HostAgentSummary,
  HostModelOption,
  HostProbeSummary,
  InputModality,
  McpServerSummary,
  ModelConfig,
  ProviderType,
  SettingsStatus,
  ToolSettings,
} from '../../shared/settings.js';
import type { SkillLoadResult, SkillSummary } from '../../shared/skills.js';
import { normalizeModelReasoningConfig } from '../../shared/model-reasoning.js';
import { normalizePromptCacheTtl } from '../../shared/prompt-cache.js';

const INPUT_MODALITY_SET = new Set<InputModality>(['image', 'audio', 'video']);

function isProviderType(value: unknown): value is ProviderType {
  return value === 'anthropic' || value === 'openai-compatible';
}

function normalizeInteger(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.trunc(parsed);
}

function normalizeSupportedInputTypes(supportedInputTypes: unknown): InputModality[] {
  if (Array.isArray(supportedInputTypes)) {
    return supportedInputTypes
      .filter((value): value is InputModality => typeof value === 'string' && INPUT_MODALITY_SET.has(value as InputModality))
      .filter((value, index, values) => values.indexOf(value) === index);
  }
  return [];
}

export function normalizeModelConfig(value: unknown): ModelConfig | null {
  if (!value || typeof value !== 'object') return null;

  const raw = value as Record<string, unknown>;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.displayName !== 'string' ||
    !isProviderType(raw.providerType) ||
    typeof raw.modelId !== 'string'
  ) {
    return null;
  }

  return {
    id: raw.id,
    displayName: raw.displayName,
    providerType: raw.providerType,
    providerBaseUrl: typeof raw.providerBaseUrl === 'string' ? raw.providerBaseUrl : '',
    modelId: raw.modelId,
    contextWindow: normalizeInteger(raw.contextWindow),
    maxOutputTokens: normalizeInteger(raw.maxOutputTokens),
    reasoning: normalizeModelReasoningConfig(raw.reasoning),
    cacheTtl: normalizePromptCacheTtl(raw.cacheTtl),
    supportedInputTypes: normalizeSupportedInputTypes(raw.supportedInputTypes),
    active: raw.active === true,
  };
}

export function normalizeModelConfigs(value: unknown): ModelConfig[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => normalizeModelConfig(entry))
    .filter((entry): entry is ModelConfig => entry !== null);
}

export function normalizeSettingsStatus(value: unknown): SettingsStatus | null {
  if (!value || typeof value !== 'object') return null;

  const raw = value as Record<string, unknown>;
  if (typeof raw.hasConfiguredModel !== 'boolean') return null;

  return {
    hasConfiguredModel: raw.hasConfiguredModel,
    modelCount: normalizeInteger(raw.modelCount),
    turnBackend: raw.turnBackend === 'host' ? 'host' : 'api',
    turnBackendReady: typeof raw.turnBackendReady === 'boolean' ? raw.turnBackendReady : raw.hasConfiguredModel,
  };
}

/** Status assumed when the server cannot be reached. */
export const UNAVAILABLE_SETTINGS_STATUS: SettingsStatus = {
  hasConfiguredModel: false,
  modelCount: 0,
  turnBackend: 'api',
  turnBackendReady: false,
};

export function normalizeToolSettings(value: unknown): ToolSettings | null {
  if (!value || typeof value !== 'object') return null;

  const raw = value as Record<string, unknown>;
  const webSearch = raw.webSearch;
  if (!webSearch || typeof webSearch !== 'object') return null;

  const webSearchRaw = webSearch as Record<string, unknown>;
  if (typeof webSearchRaw.enabled !== 'boolean' || typeof webSearchRaw.hasApiKey !== 'boolean') {
    return null;
  }

  return {
    webSearch: {
      enabled: webSearchRaw.enabled,
      hasApiKey: webSearchRaw.hasApiKey,
    },
  };
}

export function normalizeFeedSettings(value: unknown): FeedSettings | null {
  if (!value || typeof value !== 'object') return null;

  const raw = value as Record<string, unknown>;
  const historyLimit = normalizeInteger(raw.historyLimit);
  if (historyLimit <= 0) return null;

  return { historyLimit };
}

export function normalizeSkillSummary(value: unknown): SkillSummary | null {
  if (!value || typeof value !== 'object') return null;

  const raw = value as Record<string, unknown>;
  if (
    typeof raw.name !== 'string' ||
    typeof raw.description !== 'string' ||
    typeof raw.skillMdPath !== 'string'
  ) {
    return null;
  }

  return {
    name: raw.name,
    description: raw.description,
    skillMdPath: raw.skillMdPath,
  };
}

export function normalizeSkillLoadResults(value: unknown): SkillLoadResult[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry): SkillLoadResult | null => {
      if (!entry || typeof entry !== 'object') return null;
      const raw = entry as Record<string, unknown>;
      if (raw.kind === 'ok') {
        const skill = normalizeSkillSummary(raw.skill);
        return skill ? { kind: 'ok', skill } : null;
      }
      if (raw.kind === 'malformed' && typeof raw.name === 'string' && typeof raw.reason === 'string') {
        return { kind: 'malformed', name: raw.name, reason: raw.reason };
      }
      return null;
    })
    .filter((entry): entry is SkillLoadResult => entry !== null);
}

export function normalizeMcpServerSummary(value: unknown): McpServerSummary | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.name !== 'string' ||
    (raw.transport !== 'stdio' && raw.transport !== 'http') ||
    !Array.isArray(raw.toolNames)
  ) {
    return null;
  }

  return {
    id: raw.id,
    name: raw.name,
    transport: raw.transport,
    toolNames: raw.toolNames.filter((entry): entry is string => typeof entry === 'string'),
  };
}

export function normalizeMcpServerSummaries(value: unknown): McpServerSummary[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => normalizeMcpServerSummary(entry))
    .filter((entry): entry is McpServerSummary => entry !== null);
}

export interface McpServerConfig extends McpServerSummary {
  command?: string;
  args?: string[];
  envKeys?: string[];
  url?: string;
  headerKeys?: string[];
}

export function normalizeMcpServerConfig(value: unknown): McpServerConfig | null {
  const summary = normalizeMcpServerSummary(value);
  if (!summary || !value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  return {
    ...summary,
    command: typeof raw.command === 'string' ? raw.command : undefined,
    args: Array.isArray(raw.args) ? raw.args.filter((entry): entry is string => typeof entry === 'string') : [],
    envKeys: Array.isArray(raw.envKeys) ? raw.envKeys.filter((entry): entry is string => typeof entry === 'string') : [],
    url: typeof raw.url === 'string' ? raw.url : undefined,
    headerKeys: Array.isArray(raw.headerKeys) ? raw.headerKeys.filter((entry): entry is string => typeof entry === 'string') : [],
  };
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function normalizeVersionRange(value: unknown): { min: string; maxExclusive: string } {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return { min: String(raw.min ?? ''), maxExclusive: String(raw.maxExclusive ?? '') };
}

export function normalizeAgentModeSettings(value: unknown): AgentModeSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const hostAgentId = isHostAgentId(raw.hostAgentId) ? raw.hostAgentId : null;
  return {
    mode: raw.mode === 'host' && hostAgentId ? 'host' : DEFAULT_AGENT_MODE_SETTINGS.mode,
    hostAgentId,
    executablePath: nullableString(raw.executablePath),
    permissionMode: raw.permissionMode === 'auto' ? 'auto' : 'consent',
    newConversationPerNode: raw.newConversationPerNode !== false,
  };
}

export function normalizeAgentModeResponse(value: unknown): AgentModeResponse {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const hosts: HostAgentSummary[] = Array.isArray(raw.hosts)
    ? raw.hosts.flatMap((entry) => {
      const host = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      if (!isHostAgentId(host.id)) return [];
      return [{
        id: host.id,
        displayName: String(host.displayName ?? host.id),
        supportedVersions: normalizeVersionRange(host.supportedVersions),
        models: normalizeHostModelOptions(host.models),
        effortLevels: Array.isArray(host.effortLevels)
          ? host.effortLevels.filter((level): level is string => typeof level === 'string' && level !== '')
          : [],
      }];
    })
    : [];
  return { settings: normalizeAgentModeSettings(raw.settings), hosts };
}

/** Older servers omit the list; an empty list means the host has no per-turn model choice. */
function normalizeHostModelOptions(value: unknown): HostModelOption[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const option = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    if (typeof option.id !== 'string' || option.id === '') return [];
    return [{ id: option.id, displayName: typeof option.displayName === 'string' && option.displayName !== '' ? option.displayName : option.id }];
  });
}

export function normalizeHostProbeSummary(value: unknown): HostProbeSummary | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (!isHostAgentId(raw.hostAgentId)) return null;
  return {
    hostAgentId: raw.hostAgentId,
    displayName: String(raw.displayName ?? raw.hostAgentId),
    installed: raw.installed === true,
    executablePath: nullableString(raw.executablePath),
    version: nullableString(raw.version),
    supportedVersions: normalizeVersionRange(raw.supportedVersions),
    versionSupported: raw.versionSupported === true,
    loggedIn: typeof raw.loggedIn === 'boolean' ? raw.loggedIn : null,
    authMethod: nullableString(raw.authMethod),
    subscriptionType: nullableString(raw.subscriptionType),
    checkedAt: String(raw.checkedAt ?? ''),
  };
}
