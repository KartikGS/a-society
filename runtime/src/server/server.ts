import express from 'express';
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { TelemetryManager } from '../observability/observability.js';
import * as SessionStore from '../orchestration/store.js';
import { CLIENT_MESSAGE_TYPE } from '../../shared/protocol-constants.js';
import { setFrameworkRoot, setWorkspaceRoot } from '../common/workspace.js';
import type { RuntimeRoots } from './runtime-roots.js';
import { createFlowReadModel } from './flow-read-model.js';
import { registerFlowRoutes } from './flow-routes.js';
import { registerDocumentRoutes } from './document-routes.js';
import { parseClientMessage } from './protocol.js';
import { createRuntimeSessionManager } from './runtime-session/manager.js';
import { registerProjectSettingsRoutes } from './project-settings-routes.js';
import { registerSettingsRoutes } from './settings-routes.js';
import { createSocketHub } from './socket-hub.js';
import { registerStaticUi } from './static-ui.js';

function buildServer() {
  SessionStore.init();

  const app = express();
  app.use(express.json());
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer });
  const socketHub = createSocketHub();
  const flowReadModel = createFlowReadModel();
  const runtimeSessions = createRuntimeSessionManager({ socketHub, flowReadModel });

  registerFlowRoutes(app, {
    flowReadModel,
    flowCreation: {
      createInitializedFlow: runtimeSessions.createInitializedFlow,
      createInitializationFlow: runtimeSessions.createInitializationFlow,
      createUpdateFlow: runtimeSessions.createUpdateFlow,
    },
    onFlowDeleted(projectNamespace) {
      runtimeSessions.refreshProjectFlows(projectNamespace);
    },
    onProjectDeleted(projectNamespace) {
      runtimeSessions.refreshProjectFlows(projectNamespace);
    }
  });
  registerDocumentRoutes(app, { flowReadModel, getChangePreview: runtimeSessions.getConsentChangePreview });
  registerSettingsRoutes(app);
  registerProjectSettingsRoutes(app);
  registerStaticUi(app);

  wss.on('connection', (socket) => {
    socketHub.add(socket);

    socket.on('message', (raw) => {
      const message = parseClientMessage(String(raw));
      if (!message) {
        runtimeSessions.sendToSocket(socket, {
          type: 'error',
          flowRef: { projectNamespace: '__system__', flowId: '__system__' },
          message: 'Malformed WebSocket message.'
        });
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.OPEN_FLOW) {
        runtimeSessions.openFlow(socket, message.flowRef);
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.RESUME_FLOW) {
        void runtimeSessions.resumeFlow(socket, message.flowRef).catch((error: any) => {
          runtimeSessions.sendToSocket(socket, {
            type: 'error',
            flowRef: message.flowRef,
            message: error instanceof Error ? error.message : String(error)
          });
        });
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.STOP_ACTIVE_TURN) {
        runtimeSessions.handleStopActiveTurn(message.flowRef, { nodeId: message.nodeId, role: message.role });
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.COMPACT_CONTEXT) {
        runtimeSessions.handleCompactContext(message.flowRef, message.role);
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.IMPROVEMENT_CHOICE) {
        void runtimeSessions.handleImprovementChoice(message.flowRef, message.mode);
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.IMPROVEMENT_HUMAN_INPUT) {
        void runtimeSessions.handleImprovementHumanInput(message.flowRef, message.role, message.text);
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.FEEDBACK_CONSENT_CHOICE) {
        void runtimeSessions.handleFeedbackConsentChoice(message.flowRef, message.decision);
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.CONSENT_RESPONSE) {
        runtimeSessions.handleConsentResponse(message.flowRef, message.decision, message.role);
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.CONSENT_MODE) {
        runtimeSessions.handleConsentMode(message.flowRef, message.mode);
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.ROLE_CONFIGURATION) {
        runtimeSessions.handleRoleConfiguration(message.flowRef, message.nodeId, {
          modelConfigId: message.modelConfigId,
          hostModel: message.hostModel,
          skills: message.skills,
          mcpServers: message.mcpServers,
        });
        return;
      }

      if (message.type === CLIENT_MESSAGE_TYPE.HANDOFF_APPROVAL) {
        void runtimeSessions.handleHandoffApproval(message.flowRef, message.nodeId, message.decision)
          .catch((error: any) => {
            runtimeSessions.sendToSocket(socket, {
              type: 'error',
              flowRef: message.flowRef,
              message: error instanceof Error ? error.message : String(error)
            });
          });
        return;
      }

      void runtimeSessions.handleHumanInput(
        message.flowRef,
        message.text,
        { nodeId: message.nodeId, role: message.role }
      ).catch((error: any) => {
        runtimeSessions.sendToSocket(socket, {
          type: 'error',
          flowRef: message.flowRef,
          message: error instanceof Error ? error.message : String(error)
        });
      });
    });

    socket.on('close', () => {
      socketHub.remove(socket);
    });
  });

  return { app, httpServer, wss };
}

export async function startServer(roots: RuntimeRoots, port: number): Promise<void> {
  TelemetryManager.init();
  setWorkspaceRoot(roots.workspaceRoot);
  setFrameworkRoot(roots.frameworkRoot);
  const { httpServer } = buildServer();

  await new Promise<void>((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException) => {
      httpServer.off('listening', onListening);
      if (error.code === 'EADDRINUSE') {
        reject(new Error(`Port ${port} is already in use. Set A_SOCIETY_UI_PORT to a free port and retry.`));
        return;
      }
      reject(error);
    };

    const onListening = () => {
      httpServer.off('error', onError);
      resolve();
    };

    httpServer.once('error', onError);
    httpServer.once('listening', onListening);
    httpServer.listen(port, '127.0.0.1');
  });
}
