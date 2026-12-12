import * as bridge from "./bridge";

/** Os testes trocam por um modelo roteirizado (src/test/scriptedModel.ts). */
export interface ModelPort {
  chat: typeof bridge.chat;
  cloudChat: typeof bridge.cloudChat;
  cancelChat: typeof bridge.cancelChat;
  probe: typeof bridge.probe;
  loadModel: typeof bridge.loadModel;
  mcpStart: typeof bridge.mcpStart;
  mcpCall: typeof bridge.mcpCall;
  approvalGrant: typeof bridge.approvalGrant;
  mcpStop: typeof bridge.mcpStop;
  mcpRunning: typeof bridge.mcpRunning;
  mcpCached: typeof bridge.mcpCached;
  nodePrepare: typeof bridge.nodePrepare;
}

const bridgePort: ModelPort = {
  chat: bridge.chat,
  cloudChat: bridge.cloudChat,
  cancelChat: bridge.cancelChat,
  probe: bridge.probe,
  loadModel: bridge.loadModel,
  mcpStart: bridge.mcpStart,
  mcpCall: bridge.mcpCall,
  approvalGrant: bridge.approvalGrant,
  mcpStop: bridge.mcpStop,
  mcpRunning: bridge.mcpRunning,
  mcpCached: bridge.mcpCached,
  nodePrepare: bridge.nodePrepare,
};

let current: ModelPort = bridgePort;

export const port = (): ModelPort => current;

export function setPort(parts: Partial<ModelPort>): () => void {
  const previous = current;
  current = { ...bridgePort, ...parts };
  return () => {
    current = previous;
  };
}
