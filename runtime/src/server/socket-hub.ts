import { WebSocket } from 'ws';
import { flowKey } from '../../shared/flow-ref.js';
import type { FlowRef } from '../common/types.js';
import type { ServerMessage } from './protocol.js';

/** The connected browser sockets and the flow each one is viewing. */
export interface SocketHub {
  add(socket: WebSocket): void;
  remove(socket: WebSocket): void;
  subscribe(socket: WebSocket, ref: FlowRef): void;
  send(socket: WebSocket, message: ServerMessage): void;
  broadcastToFlow(ref: FlowRef, message: ServerMessage): void;
  forEachClient(callback: (socket: WebSocket) => void): void;
}

/** Its functions hold no `this`, so callers can pass them around directly. */
export function createSocketHub(): SocketHub {
  const clients = new Set<WebSocket>();
  const subscriptions = new Map<WebSocket, string>();

  function send(socket: WebSocket, message: ServerMessage): void {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(message));
  }

  return {
    add: (socket) => {
      clients.add(socket);
    },
    remove: (socket) => {
      clients.delete(socket);
      subscriptions.delete(socket);
    },
    subscribe: (socket, ref) => {
      subscriptions.set(socket, flowKey(ref));
    },
    send,
    broadcastToFlow: (ref, message) => {
      const key = flowKey(ref);
      for (const socket of clients) {
        if (subscriptions.get(socket) === key) send(socket, message);
      }
    },
    forEachClient: (callback) => {
      for (const socket of clients) callback(socket);
    },
  };
}
