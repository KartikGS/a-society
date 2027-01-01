import { LLMGatewayError } from '../../../common/types.js';
import type { HostModelOption } from '../../../../shared/settings.js';
import { HostAgentError } from '../types.js';
import type {
  HostAgentAdapter,
  HostCapabilities,
  HostCompactionRequest,
  HostCompactionResult,
  HostLiveEvent,
  HostProbe,
  HostTurnRequest,
  HostTurnResult,
  SupportedVersionRange,
} from '../types.js';
import { resolveExecutable, runHostProcess } from '../process-runner.js';
import { buildClaudeCommand, buildClaudeCompactCommand } from './command.js';
import { CLAUDE_EXECUTABLE_NAME, probeClaudeCode } from './probe.js';
import { ClaudeStreamParser } from './stream-parser.js';

/** Versions verified against this adapter's command builder and parser. */
export const CLAUDE_CODE_SUPPORTED_VERSIONS: SupportedVersionRange = { min: '2.1.304', maxExclusive: '2.2.0' };

export const CLAUDE_CODE_CAPABILITIES: HostCapabilities = {
  systemPromptMode: 'append-file',
  assignsConversationId: true,
  modelFlag: true,
  listModels: false,
  permissionDenialReport: true,
  extraDirs: true,
  liveEvents: true,
  rateLimitReport: true,
  textDeltas: true,
  effortFlag: true,
  compaction: true,
};

/** Claude Code's `auto` compaction window on 1M-context models, the default for every alias offered. */
export const CLAUDE_CODE_DEFAULT_AUTO_COMPACT_WINDOW = 400_000;
/** The smallest value Claude Code accepts for `CLAUDE_CODE_AUTO_COMPACT_WINDOW`. */
const CLAUDE_CODE_MIN_AUTO_COMPACT_WINDOW = 100_000;

/**
 * The window Claude Code compacts at: `CLAUDE_CODE_AUTO_COMPACT_WINDOW` when the runtime's
 * environment sets a valid value (the host inherits it), otherwise the default.
 */
export function claudeCodeAutoCompactWindow(env: NodeJS.ProcessEnv = process.env): number {
  const configured = Number.parseInt(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW ?? '', 10);
  return Number.isFinite(configured) && configured >= CLAUDE_CODE_MIN_AUTO_COMPACT_WINDOW
    ? configured
    : CLAUDE_CODE_DEFAULT_AUTO_COMPACT_WINDOW;
}

/** Model aliases `--model` accepts; the CLI has no model-listing command. */
export const CLAUDE_CODE_MODELS: readonly HostModelOption[] = [
  { id: 'opus', displayName: 'Opus' },
  { id: 'sonnet', displayName: 'Sonnet' },
  { id: 'haiku', displayName: 'Haiku' },
  { id: 'fable', displayName: 'Fable' },
];

/** Levels `--effort` accepts, per the Claude Code CLI reference (live `claude --help` check pending the real-CLI pass). */
export const CLAUDE_CODE_EFFORT_LEVELS: readonly string[] = ['low', 'medium', 'high', 'xhigh', 'max'];

function formatReset(resetsAt: number | undefined): string {
  return resetsAt ? ` Resets at ${new Date(resetsAt * 1000).toISOString()}.` : '';
}

export class ClaudeCodeAdapter implements HostAgentAdapter {
  readonly id = 'claude-code' as const;
  readonly displayName = 'Claude Code';
  readonly executableName = CLAUDE_EXECUTABLE_NAME;
  readonly supportedVersions = CLAUDE_CODE_SUPPORTED_VERSIONS;
  readonly capabilities = CLAUDE_CODE_CAPABILITIES;
  readonly models = CLAUDE_CODE_MODELS;
  readonly effortLevels = CLAUDE_CODE_EFFORT_LEVELS;

  autoCompactionWindow(): number {
    return claudeCodeAutoCompactWindow();
  }

  probe(executablePath: string | null): Promise<HostProbe> {
    return probeClaudeCode(executablePath, this.supportedVersions);
  }

  async compact(req: HostCompactionRequest, signal: AbortSignal, executablePath: string | null): Promise<HostCompactionResult> {
    const executable = resolveExecutable(this.executableName, executablePath);
    if (!executable) {
      throw new HostAgentError('NOT_INSTALLED', `${this.displayName} is not installed at ${executablePath ?? 'any directory on PATH'}.`);
    }
    const command = buildClaudeCompactCommand(req);
    const parser = new ClaudeStreamParser(() => {});
    const run = await runHostProcess({
      executable,
      args: command.args,
      stdin: command.stdin,
      cwd: req.cwd,
      signal,
      onLine: (line) => parser.pushLine(line),
    });
    if (run.aborted) throw new LLMGatewayError('ABORTED', 'Compaction aborted by operator');

    const outcome = parser.finish(run.stderrTail);
    switch (outcome.kind) {
      case 'conversation-missing':
        return outcome;
      case 'auth-error':
        throw new LLMGatewayError('AUTH_ERROR', `${this.displayName}: ${outcome.message}`);
      case 'rate-limited':
        throw new LLMGatewayError('RATE_LIMIT', `${this.displayName}: ${outcome.message}${formatReset(outcome.resetsAt)}`);
      case 'host-error':
        throw new LLMGatewayError('UNKNOWN', `${this.displayName}: ${outcome.message}`);
      case 'malformed':
        throw new LLMGatewayError('PROVIDER_MALFORMED', `${this.displayName} returned unreadable output: ${outcome.detail}\n${outcome.stderrTail}`.trim());
      default: {
        const compaction = parser.compaction;
        if (compaction?.compacted) {
          return compaction.postTokens !== undefined ? { kind: 'compacted', contextUsage: compaction.postTokens } : { kind: 'compacted' };
        }
        return { kind: 'not-compacted', reason: compaction?.reason ?? (outcome.text || 'The coding agent did not compact the conversation.') };
      }
    }
  }

  async runTurn(
    req: HostTurnRequest,
    onEvent: (event: HostLiveEvent) => void,
    signal: AbortSignal,
    executablePath: string | null
  ): Promise<HostTurnResult> {
    const executable = resolveExecutable(this.executableName, executablePath);
    if (!executable) {
      throw new HostAgentError('NOT_INSTALLED', `${this.displayName} is not installed at ${executablePath ?? 'any directory on PATH'}.`);
    }

    const command = buildClaudeCommand(req);
    const parser = new ClaudeStreamParser(onEvent);
    const run = await runHostProcess({
      executable,
      args: command.args,
      stdin: command.stdin,
      cwd: req.cwd,
      signal,
      onLine: (line) => parser.pushLine(line),
    });

    if (run.aborted) {
      throw new LLMGatewayError('ABORTED', 'Turn aborted by operator', parser.partialText || undefined);
    }

    const outcome = parser.finish(run.stderrTail);
    switch (outcome.kind) {
      case 'auth-error':
        throw new LLMGatewayError('AUTH_ERROR', `${this.displayName}: ${outcome.message}`);
      case 'rate-limited':
        throw new LLMGatewayError('RATE_LIMIT', `${this.displayName}: ${outcome.message}${formatReset(outcome.resetsAt)}`);
      case 'host-error':
        throw new LLMGatewayError('UNKNOWN', `${this.displayName}: ${outcome.message}`);
      default:
        return outcome;
    }
  }
}
