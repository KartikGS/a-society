import type { FlowRef } from '../../../shared/types.js';

export function parseUrlFlowRef(): FlowRef | null {
  const pathMatch = window.location.pathname.match(/^\/projects\/([^/]+)\/flows\/([^/]+)$/);
  if (!pathMatch) return null;
  return {
    projectNamespace: decodeURIComponent(pathMatch[1]),
    flowId: decodeURIComponent(pathMatch[2]),
  };
}

export function writeUrlFlowRef(ref: FlowRef | null): void {
  const url = new URL(window.location.href);
  if (ref) {
    url.pathname = `/projects/${encodeURIComponent(ref.projectNamespace)}/flows/${encodeURIComponent(ref.flowId)}`;
  } else {
    url.pathname = '/';
  }
  window.history.replaceState({}, '', url);
}
