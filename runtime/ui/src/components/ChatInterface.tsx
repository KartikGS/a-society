import { ArrowDown, Send, Square } from 'lucide-react';
import { FeedbackReportBanner } from './FeedbackReportBanner';
import type { FeedbackReportNotice } from '../app/feedback-copy';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  CONSENT_MODE,
  CONSENT_RESPONSE_DECISION,
  HANDOFF_APPROVAL_DECISION,
} from '../../../shared/protocol-constants.js';
import { FeedMessage } from './FeedMessage';
import type { ProtocolHandoffApprovalDecision } from '../../../shared/protocol-constants.js';
import type { DocumentRequest } from '../../../shared/document-view.js';
import type { ConsentMode, ConsentRequest, ConsentResponseDecision, FeedItem, HandoffTarget } from '../../../shared/types.js';
import type {
  HostAgentSummary,
  HostModelChoice,
  McpServerSummary,
  ModelConfig,
} from '../../../shared/settings.js';
import type { SkillSummary } from '../../../shared/skills.js';
import type { HostUsage } from '../app/flow-ui';

export type { FeedItem };

export interface RoleConfigurationPrompt {
  nodeId: string;
  models: ModelConfig[];
  skills: SkillSummary[];
  mcpServers: McpServerSummary[];
  /** Dimensions the operator must still pick; auto-resolved dimensions are not shown. */
  pendingModel: boolean;
  pendingSkills: boolean;
  pendingMcp: boolean;
  /**
   * Present only for flows running on a host coding agent: its declared models and effort
   * levels replace the API model list. `null` while the host list is still loading.
   */
  hostAgent?: HostAgentSummary | null;
}

/** Role-configuration answer; `hostModel` applies to host flows, `modelConfigId` to API flows. */
export interface RoleConfigurePayload {
  modelConfigId?: string;
  hostModel?: HostModelChoice;
  skills: string[];
  mcpServers: string[];
}

export interface HandoffApprovalPrompt {
  nodeId: string;
  targets: HandoffTarget[];
}

/** A forward-pass closure staged by a human-collaborative node, awaiting the operator. */
export interface ClosureApprovalPrompt {
  nodeId: string;
  artifactPath: string | null;
}

interface ChatInterfaceProps {
  subtitle: string;
  messages: FeedItem[];
  waitingLabel: string | null;
  inputValue: string;
  inputDisabled: boolean;
  placeholder: string;
  showComposer?: boolean;
  canStop?: boolean;
  stopRequested?: boolean;
  roles?: string[];
  selectedRole?: string;
  activeRoles?: string[];
  consentRequest?: ConsentRequest | null;
  consentMode?: ConsentMode;
  /** Set when the host agent decides tool permissions itself; replaces the permission dropdown. */
  hostPermissionLabel?: string | null;
  projectSettingsEnabled?: boolean;
  roleConfiguration?: RoleConfigurationPrompt | null;
  handoffApproval?: HandoffApprovalPrompt | null;
  closureApproval?: ClosureApprovalPrompt | null;
  /** Flow-level notice that the upstream feedback report was written. */
  feedbackReport?: FeedbackReportNotice | null;
  contextWindow?: number | null;
  /** Words after the window size in the meter, e.g. "until the coding agent compacts". */
  contextWindowLabel?: string | null;
  /** Bytes of the role's startup context (role, contracts, required readings). */
  systemPromptBytes?: number | null;
  latestContextUsage?: number | null;
  /** Plan usage reported by a host coding agent; shown instead of the context ring. */
  hostUsage?: HostUsage | null;
  onRoleSelect?: (role: string) => void;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onStop?: () => void;
  onConsentResponse?: (decision: ConsentResponseDecision) => void;
  onRoleConfigure?: (nodeId: string, payload: RoleConfigurePayload) => void;
  onHandoffApproval?: (nodeId: string, decision: ProtocolHandoffApprovalDecision) => void;
  /** Opens a proposed change or an artifact in the document panel. */
  onOpenDocument?: (request: DocumentRequest) => void;
  onConsentModeChange?: (mode: ConsentMode) => void;
  onCompactContext?: () => void;
  isCompactingContext?: boolean;
}

function consentPromptTitle(request: ConsentRequest): string {
  if (request.kind === 'file-write') {
    return `Allow write ${request.path}?`;
  }
  if (request.kind === 'mcp-tool') {
    return `Arguments: ${request.argsPreview}`;
  }
  return `Allow ${request.command}?`;
}

function consentToolLabel(request: ConsentRequest): string {
  if (request.kind === 'mcp-tool') {
    return `${request.serverName} · ${request.toolDisplayName}`;
  }
  return request.toolName;
}

function consentAllowFlowLabel(request: ConsentRequest, projectSettingsEnabled: boolean): string {
  const scope = projectSettingsEnabled ? 'this project' : 'this flow';
  if (request.kind === 'file-write') {
    return `Allow all edits for ${scope}`;
  }
  if (request.kind === 'mcp-tool') {
    return `Allow this tool for ${scope}`;
  }
  return `Allow this command for ${scope}`;
}

/** Last path segment, for either separator; the UI cannot use `node:path`. */
function basename(filePath: string): string {
  const segments = filePath.split(/[/\\]/).filter((segment) => segment.length > 0);
  return segments[segments.length - 1] ?? filePath;
}

const HOST_DEFAULT_OPTION = '';

/**
 * Host-flow variant: the operator picks one of the host's declared models (or the host
 * default) and, when the host supports it, an effort level. Skills and MCP are host-managed.
 */
function HostRoleConfigurationBanner({
  nodeId,
  hostAgent,
  onRoleConfigure,
}: {
  nodeId: string;
  hostAgent: HostAgentSummary | null;
  onRoleConfigure?: (nodeId: string, payload: RoleConfigurePayload) => void;
}) {
  // undefined = nothing picked yet; HOST_DEFAULT_OPTION = host default; otherwise a model id.
  const [model, setModel] = useState<string | undefined>(undefined);
  const [effort, setEffort] = useState(HOST_DEFAULT_OPTION);
  const hostName = hostAgent?.displayName ?? 'the coding agent';
  const modelOptions = [
    { id: HOST_DEFAULT_OPTION, displayName: 'Host default', meta: `Use ${hostName}'s default model` },
    ...(hostAgent?.models ?? []).map((option) => ({ ...option, meta: option.id })),
  ];
  const effortLevels = hostAgent?.effortLevels ?? [];

  return (
    <div className="model-select-banner">
      <div className="model-select-banner-body">
        <span className="model-select-banner-title">Configure this role</span>
        <span className="model-select-banner-desc">
          The selection is used for this role&apos;s turns in this flow. {hostName} manages its own skills and MCP servers.
        </span>
      </div>

      {hostAgent === null ? (
        <p className="model-select-empty">Loading the coding agent&apos;s models…</p>
      ) : (
        <section className="role-config-section" aria-label="Model">
          <h3 className="role-config-section-title">Model</h3>
          <ul className="model-select-options role-config-options">
            {modelOptions.map((option) => (
              <li key={option.id || 'host-default'}>
                <button
                  type="button"
                  className={`model-select-option${model === option.id ? ' model-select-option-selected' : ''}`}
                  aria-pressed={model === option.id}
                  onClick={() => setModel(option.id)}
                >
                  <span className="model-select-option-name">{option.displayName}</span>
                  <span className="model-select-option-meta">{option.meta}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hostAgent && effortLevels.length > 0 ? (
        <div className="form-field role-config-section">
          <label className="role-config-section-title" htmlFor={`host-effort-${nodeId}`}>Effort</label>
          <select
            id={`host-effort-${nodeId}`}
            className="form-input form-select"
            value={effort}
            onChange={(event) => setEffort(event.target.value)}
          >
            <option value={HOST_DEFAULT_OPTION}>Host default</option>
            {effortLevels.map((level) => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="role-config-actions">
        <button
          type="button"
          className="form-btn-submit role-config-submit"
          disabled={model === undefined}
          onClick={() => {
            if (model === undefined) return;
            onRoleConfigure?.(nodeId, {
              hostModel: { model: model || null, effort: effort || null },
              skills: [],
              mcpServers: [],
            });
          }}
        >
          Continue
        </button>
      </div>
    </div>
  );
}

function RoleConfigurationBanner({
  roleConfiguration,
  onRoleConfigure,
}: {
  roleConfiguration: RoleConfigurationPrompt;
  onRoleConfigure?: (nodeId: string, payload: RoleConfigurePayload) => void;
}) {
  const showModelSection = roleConfiguration.pendingModel && roleConfiguration.models.length > 1;
  const showSkillsSection = roleConfiguration.pendingSkills && roleConfiguration.skills.length > 0;
  const showMcpSection = roleConfiguration.pendingMcp && roleConfiguration.mcpServers.length > 0;
  const [modelConfigId, setModelConfigId] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedMcpServers, setSelectedMcpServers] = useState<string[]>([]);

  function toggleSkill(name: string, checked: boolean): void {
    setSelectedSkills((current) => checked
      ? [...current, name].sort((a, b) => a.localeCompare(b))
      : current.filter((entry) => entry !== name));
  }

  function toggleMcpServer(id: string, checked: boolean): void {
    setSelectedMcpServers((current) => checked
      ? [...current, id].sort((a, b) => a.localeCompare(b))
      : current.filter((entry) => entry !== id));
  }

  const submitDisabled = showModelSection && !modelConfigId;
  const hasCapabilitySections = showSkillsSection || showMcpSection;

  return (
    <div className="model-select-banner">
      <div className="model-select-banner-body">
        <span className="model-select-banner-title">Configure this role</span>
        <span className="model-select-banner-desc">
          The selection is used for this role&apos;s turns in this flow.
        </span>
      </div>

      {showModelSection ? (
        <section className="role-config-section" aria-label="Model">
          <h3 className="role-config-section-title">Model</h3>
          <ul className="model-select-options role-config-options">
            {roleConfiguration.models.map((model) => (
              <li key={model.id}>
                <button
                  type="button"
                  className={`model-select-option${modelConfigId === model.id ? ' model-select-option-selected' : ''}`}
                  aria-pressed={modelConfigId === model.id}
                  onClick={() => setModelConfigId(model.id)}
                >
                  <span className="model-select-option-name">{model.displayName}</span>
                  <span className="model-select-option-meta">
                    {model.providerType} · {model.modelId}{model.active ? ' · active' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {showSkillsSection ? (
        <section className="role-config-section" aria-label="Skills">
          <h3 className="role-config-section-title">Skills</h3>
          <div className="skill-select-list role-config-options">
            {roleConfiguration.skills.map((skill) => {
              const selected = selectedSkills.includes(skill.name);
              return (
                <label
                  key={skill.name}
                  className={`skill-select-option model-select-option${selected ? ' model-select-option-selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={(event) => toggleSkill(skill.name, event.target.checked)}
                  />
                  <span>
                    <span className="skill-select-name model-select-option-name">{skill.name}</span>
                    <span className="skill-select-desc model-select-option-meta">{skill.description}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>
      ) : null}

      {showMcpSection ? (
        <section className="role-config-section" aria-label="MCP">
          <h3 className="role-config-section-title">MCP</h3>
          <div className="skill-select-list role-config-options">
            {roleConfiguration.mcpServers.map((server) => {
              const selected = selectedMcpServers.includes(server.id);
              return (
                <label
                  key={server.id}
                  className={`skill-select-option model-select-option${selected ? ' model-select-option-selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={(event) => toggleMcpServer(server.id, event.target.checked)}
                  />
                  <span>
                    <span className="skill-select-name model-select-option-name">{server.name}</span>
                    <span className="skill-select-desc model-select-option-meta">
                      {server.transport} · {server.toolNames.length} tools
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="role-config-actions">
        <button
          type="button"
          className="form-btn-submit role-config-submit"
          disabled={submitDisabled}
          onClick={() => onRoleConfigure?.(roleConfiguration.nodeId, {
            modelConfigId: modelConfigId || undefined,
            skills: selectedSkills,
            mcpServers: selectedMcpServers,
          })}
        >
          Continue
        </button>
      </div>

      {!showModelSection && !hasCapabilitySections ? (
        <p className="model-select-empty">No role configuration options are available.</p>
      ) : null}
    </div>
  );
}

function HandoffApprovalBanner({
  handoffApproval,
  onHandoffApproval,
  onOpenDocument,
}: {
  handoffApproval: HandoffApprovalPrompt;
  onHandoffApproval?: (nodeId: string, decision: ProtocolHandoffApprovalDecision) => void;
  onOpenDocument?: (request: DocumentRequest) => void;
}) {
  const linkedTargets = handoffApproval.targets.filter(
    (target): target is HandoffTarget & { artifact_path: string } => target.artifact_path !== null
  );
  const targetLabel = handoffApproval.targets.map((target) => target.target_node_id).join(', ');
  return (
    <div className="consent-banner">
      <div className="consent-banner-body">
        <span className="consent-banner-tool">Proceed with handoff{targetLabel ? ` to ${targetLabel}` : ''}?</span>
        <span className="consent-banner-desc">
          This is a human-collaborative node. Approve to commit the handoff, or decline to keep working with the role.
        </span>
        {linkedTargets.length > 0 ? (
          <span className="consent-links">
            {linkedTargets.map((target) => (
              <button
                key={target.target_node_id}
                type="button"
                className="consent-link"
                aria-label={`Open artifact for ${target.target_node_id}`}
                onClick={() => onOpenDocument?.({
                  kind: 'file',
                  path: target.artifact_path,
                  label: `Handoff to ${target.target_node_id}`,
                })}
              >
                {`${target.target_node_id}: ${basename(target.artifact_path)}`}
              </button>
            ))}
          </span>
        ) : null}
      </div>
      <div className="consent-banner-actions">
        <button
          type="button"
          className="consent-btn consent-btn-allow"
          onClick={() => onHandoffApproval?.(handoffApproval.nodeId, HANDOFF_APPROVAL_DECISION.APPROVE)}
        >
          Approve handoff
        </button>
        <button
          type="button"
          className="consent-btn consent-btn-deny"
          onClick={() => onHandoffApproval?.(handoffApproval.nodeId, HANDOFF_APPROVAL_DECISION.DECLINE)}
        >
          Decline
        </button>
      </div>
    </div>
  );
}

function ClosureApprovalBanner({
  closureApproval,
  onHandoffApproval,
  onOpenDocument,
}: {
  closureApproval: ClosureApprovalPrompt;
  onHandoffApproval?: (nodeId: string, decision: ProtocolHandoffApprovalDecision) => void;
  onOpenDocument?: (request: DocumentRequest) => void;
}) {
  const { nodeId, artifactPath } = closureApproval;
  return (
    <div className="consent-banner">
      <div className="consent-banner-body">
        <span className="consent-banner-tool">Close the forward pass?</span>
        <span className="consent-banner-desc">
          This is a human-collaborative node. Approve to close the forward pass, or decline to keep working with the Owner.
        </span>
        {artifactPath ? (
          <span className="consent-links">
            <button
              type="button"
              className="consent-link"
              aria-label="Open closure artifact"
              onClick={() => onOpenDocument?.({ kind: 'file', path: artifactPath, label: 'Closure artifact' })}
            >
              {`Closure artifact: ${basename(artifactPath)}`}
            </button>
          </span>
        ) : (
          <span className="consent-banner-muted">The Owner did not name a closure artifact.</span>
        )}
      </div>
      <div className="consent-banner-actions">
        <button
          type="button"
          className="consent-btn consent-btn-allow"
          onClick={() => onHandoffApproval?.(nodeId, HANDOFF_APPROVAL_DECISION.APPROVE)}
        >
          Approve closure
        </button>
        <button
          type="button"
          className="consent-btn consent-btn-deny"
          onClick={() => onHandoffApproval?.(nodeId, HANDOFF_APPROVAL_DECISION.DECLINE)}
        >
          Decline
        </button>
      </div>
    </div>
  );
}

function ConsentChangeLink({
  path,
  previewId,
  onOpenDocument,
}: {
  path: string;
  previewId: string;
  onOpenDocument?: (request: DocumentRequest) => void;
}) {
  return (
    <span className="consent-links">
      <button
        type="button"
        className="consent-link"
        aria-label={`View proposed change to ${path}`}
        onClick={() => onOpenDocument?.({ kind: 'change-preview', previewId, path })}
      >
        View change
      </button>
    </span>
  );
}

/** "86 KB, about 22,000 tokens": a rough 4-bytes-per-token estimate, rounded to the thousand. */
export function formatStartupContextSize(bytes: number): string {
  const kilobytes = Math.max(1, Math.round(bytes / 1024));
  const tokens = Math.max(1000, Math.round(bytes / 4 / 1000) * 1000);
  return `${kilobytes.toLocaleString()} KB, about ${tokens.toLocaleString()} tokens`;
}

function ContextRing({
  contextWindow,
  contextWindowLabel,
  contextUsage,
  systemPromptBytes,
  onCompactContext,
  isCompactingContext = false,
}: {
  contextWindow: number;
  contextWindowLabel?: string | null;
  contextUsage: number | null;
  systemPromptBytes?: number | null;
  onCompactContext?: () => void;
  isCompactingContext?: boolean;
}) {
  const RADIUS = 16;
  const STROKE = 3;
  const normalizedRadius = RADIUS - STROKE / 2;
  const circumference = 2 * Math.PI * normalizedRadius;
  const pct = contextUsage != null ? Math.min(contextUsage / contextWindow, 1) : 0;
  const strokeDashoffset = circumference * (1 - pct);
  const pctDisplay = Math.round(pct * 100);

  return (
    <button
      type="button"
      className="context-ring"
      onClick={onCompactContext}
      disabled={!onCompactContext || isCompactingContext}
      aria-label={isCompactingContext ? 'Context compaction in progress' : 'Compact context'}
    >
      <svg width={RADIUS * 2} height={RADIUS * 2} aria-hidden="true">
        <circle cx={RADIUS} cy={RADIUS} r={normalizedRadius} fill="none" stroke="var(--border)" strokeWidth={STROKE} />
        <circle
          cx={RADIUS} cy={RADIUS} r={normalizedRadius}
          fill="none" stroke="var(--accent)" strokeWidth={STROKE}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${RADIUS} ${RADIUS})`}
        />
      </svg>
      <span className="context-ring-pct">{pctDisplay}%</span>
      <div className="context-ring-tooltip">
        <span>{contextUsage != null ? contextUsage.toLocaleString() : '0'} / {contextWindow.toLocaleString()} tokens{contextWindowLabel ? ` ${contextWindowLabel}` : ''}</span>
        {systemPromptBytes ? <span>Startup context: {formatStartupContextSize(systemPromptBytes)}</span> : null}
        <span className="context-ring-tooltip-action">{isCompactingContext ? 'Compacting context' : 'Click to compact'}</span>
        <span className="context-ring-tooltip-hint">Usage updated at end of LLM turn</span>
      </div>
    </button>
  );
}

function formatUsageShare(value: number | undefined): string | null {
  return value === undefined ? null : `${Math.round(value * 100)}%`;
}

function HostUsageBadge({ usage }: { usage: HostUsage }) {
  const parts = [
    formatUsageShare(usage.fiveHour) ? `5-hour ${formatUsageShare(usage.fiveHour)}` : null,
    formatUsageShare(usage.sevenDay) ? `7-day ${formatUsageShare(usage.sevenDay)}` : null,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return (
    <span className="host-usage" title="Share of the coding agent's plan limits used, as last reported by the agent">
      Plan usage: {parts.join(' · ')}
    </span>
  );
}

export function ChatInterface(props: ChatInterfaceProps) {
  const feedRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);

  const handleFeedScroll = useCallback(() => {
    const element = feedRef.current;
    if (!element) return;

    const distanceFromBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 48;
    setShowJumpToLatest(distanceFromBottom >= 48);
  }, []);

  const jumpToLatest = useCallback(() => {
    const element = feedRef.current;
    if (!element) return;
    shouldAutoScrollRef.current = true;
    element.scrollTop = element.scrollHeight;
    setShowJumpToLatest(false);
  }, []);

  useLayoutEffect(() => {
    const element = feedRef.current;
    if (!element || !shouldAutoScrollRef.current) return;
    element.scrollTop = element.scrollHeight;
  }, [props.messages, props.waitingLabel]);

  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;

    if (!props.inputValue) {
      element.style.height = '52px';
      element.style.overflowY = 'hidden';
      return;
    }

    const currentScrollTop = element.scrollTop;
    element.style.height = '0px';
    const nextHeight = Math.min(Math.max(element.scrollHeight, 52), 220);
    element.style.height = `${nextHeight}px`;
    element.style.overflowY = element.scrollHeight > 220 ? 'auto' : 'hidden';

    if (element.selectionStart === props.inputValue.length) {
      element.scrollTop = element.scrollHeight;
    } else {
      element.scrollTop = currentScrollTop;
    }
  }, [props.inputValue, props.showComposer]);

  const showActionButton = props.canStop || !props.inputDisabled;

  return (
    <section className="panel chat-panel">
      <div className="chat-subtitle-row">
        <p className="panel-copy chat-subtitle">{props.subtitle}</p>
        {props.waitingLabel ? (
          <span className="status-pill status-pill-wait chat-wait-pill">{props.waitingLabel}</span>
        ) : null}
      </div>

      {props.roles && props.roles.length > 0 ? (
        <div className="role-tabs" role="group" aria-label="Conversation roles">
          {props.roles.map((role) => (
            <button
              key={role}
              className={`role-tab${props.selectedRole === role ? ' role-tab-active' : ''}${props.activeRoles?.includes(role) ? ' role-tab-live' : ''}`}
              aria-pressed={props.selectedRole === role}
              onClick={() => props.onRoleSelect?.(role)}
              type="button"
            >
              {role}
              {props.activeRoles?.includes(role) ? <span className="role-tab-dot" aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
      ) : null}

      <div className="feed-shell">
        <div
          className={`feed${props.messages.length > 0 ? ' feed-has-messages' : ''}`}
          ref={feedRef}
          onScroll={handleFeedScroll}
          role="log"
          aria-live="polite"
          aria-label="Runtime conversation"
        >
          {props.messages.length === 0 ? (
            <div className="feed-empty">
              Waiting for runtime output.
            </div>
          ) : (
            props.messages.map((message) => (
              <FeedMessage key={message.id} message={message} />
            ))
          )}
        </div>
        {showJumpToLatest && props.messages.length > 0 ? (
          <button type="button" className="feed-jump-btn" onClick={jumpToLatest}>
            <ArrowDown aria-hidden="true" />
            Jump to latest
          </button>
        ) : null}
      </div>

      {props.showComposer ? (
        <div className="composer-area">
          {props.roleConfiguration && props.roleConfiguration.hostAgent !== undefined ? (
            <HostRoleConfigurationBanner
              key={props.roleConfiguration.nodeId}
              nodeId={props.roleConfiguration.nodeId}
              hostAgent={props.roleConfiguration.hostAgent}
              onRoleConfigure={props.onRoleConfigure}
            />
          ) : props.roleConfiguration ? (
            <RoleConfigurationBanner
              key={props.roleConfiguration.nodeId}
              roleConfiguration={props.roleConfiguration}
              onRoleConfigure={props.onRoleConfigure}
            />
          ) : null}

          {props.handoffApproval ? (
            <HandoffApprovalBanner
              key={props.handoffApproval.nodeId}
              handoffApproval={props.handoffApproval}
              onHandoffApproval={props.onHandoffApproval}
              onOpenDocument={props.onOpenDocument}
            />
          ) : null}

          {props.closureApproval ? (
            <ClosureApprovalBanner
              key={props.closureApproval.nodeId}
              closureApproval={props.closureApproval}
              onHandoffApproval={props.onHandoffApproval}
              onOpenDocument={props.onOpenDocument}
            />
          ) : null}

          {props.feedbackReport ? <FeedbackReportBanner report={props.feedbackReport} /> : null}

          {props.consentRequest ? (
            <div className="consent-banner">
              <div className="consent-banner-body">
                <span className="consent-banner-tool">{consentToolLabel(props.consentRequest)}</span>
                <span className="consent-banner-desc">{consentPromptTitle(props.consentRequest)}</span>
                {props.consentRequest.kind === 'file-write' && props.consentRequest.preview ? (
                  <ConsentChangeLink
                    path={props.consentRequest.path}
                    previewId={props.consentRequest.preview.id}
                    onOpenDocument={props.onOpenDocument}
                  />
                ) : null}
              </div>
              <div className="consent-banner-actions">
                <button
                  type="button"
                  className="consent-btn consent-btn-allow"
                  onClick={() => props.onConsentResponse?.(CONSENT_RESPONSE_DECISION.ALLOW_ONCE)}
                >
                  {props.consentRequest.kind === 'bash-command'
                    ? 'Allow this command'
                    : props.consentRequest.kind === 'mcp-tool'
                      ? 'Allow this tool'
                      : 'Allow'}
                </button>
                <button
                  type="button"
                  className="consent-btn consent-btn-allow-flow"
                  onClick={() => props.onConsentResponse?.(CONSENT_RESPONSE_DECISION.ALLOW_FLOW)}
                >
                  {consentAllowFlowLabel(props.consentRequest, props.projectSettingsEnabled ?? false)}
                </button>
                <button
                  type="button"
                  className="consent-btn consent-btn-deny"
                  onClick={() => props.onConsentResponse?.(CONSENT_RESPONSE_DECISION.DENY)}
                >
                  Deny
                </button>
              </div>
            </div>
          ) : null}

          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              if (props.canStop) return;
              props.onSubmit();
            }}
          >
            <div className="composer-shell">
              <textarea
                ref={textareaRef}
                value={props.inputValue}
                onChange={(event) => props.onInputChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    if (event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    if (props.canStop) return;
                    if (!props.inputDisabled && props.inputValue.trim().length > 0) {
                      props.onSubmit();
                    }
                  }
                }}
                disabled={props.inputDisabled}
                placeholder={props.placeholder}
                aria-label="Message to the active role"
                rows={1}
              />
              {showActionButton ? (
                <button
                  type={props.canStop ? 'button' : 'submit'}
                  className={`composer-action${props.canStop ? ' composer-action-stop' : ''}`}
                  onClick={props.canStop ? props.onStop : undefined}
                  disabled={props.canStop ? props.stopRequested : props.inputDisabled || props.inputValue.trim().length === 0}
                  aria-label={props.canStop ? (props.stopRequested ? 'Stopping response' : 'Stop response') : 'Send reply'}
                  title={props.canStop ? (props.stopRequested ? 'Stopping response' : 'Stop response') : 'Send reply'}
                >
                  {props.canStop ? <Square aria-hidden="true" /> : <Send aria-hidden="true" />}
                </button>
              ) : null}
            </div>
          </form>

          <div className="composer-footer">
            {props.contextWindow ? (
              <ContextRing
                contextWindow={props.contextWindow}
                contextWindowLabel={props.contextWindowLabel}
                contextUsage={props.latestContextUsage ?? null}
                systemPromptBytes={props.systemPromptBytes}
                onCompactContext={props.onCompactContext}
                isCompactingContext={props.isCompactingContext}
              />
            ) : null}
            {props.hostUsage ? <HostUsageBadge usage={props.hostUsage} /> : null}
            {props.hostPermissionLabel ? (
              <span className="consent-mode-label" title="Tool permissions are decided by the coding agent for this flow">
                {props.hostPermissionLabel}
              </span>
            ) : (
            <select
              className="consent-mode-select"
              value={props.consentMode ?? CONSENT_MODE.NO_ACCESS}
              onChange={(e) => props.onConsentModeChange?.(e.target.value as ConsentMode)}
              aria-label={props.projectSettingsEnabled ? 'Tool permission mode for this project' : 'Tool permission mode for this flow'}
              title={props.projectSettingsEnabled ? 'Tool permission mode for this project' : 'Tool permission mode for this flow'}
            >
              <option value={CONSENT_MODE.NO_ACCESS}>No Access</option>
              <option value={CONSENT_MODE.PARTIAL_ACCESS}>Partial Access</option>
              <option value={CONSENT_MODE.FULL_ACCESS}>Full Access</option>
            </select>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
