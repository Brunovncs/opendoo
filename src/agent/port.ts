import * as bridge from "./bridge";

/**
 * O que o loop do modelo (modelRunner.ts) e as sessões de MCP (mcps.ts) usam do Rust. Por padrão é o próprio
 * bridge; os testes trocam por um modelo roteirizado (src/test/scriptedModel.ts) sem mexer nos módulos.
 */
export interface ModelPort {
  chat: typeof bridge.chat;
  cloudChat: typeof bridge.cloudChat;
  cancelChat: typeof bridge.cancelChat;
  probe: typeof bridge.probe;
  loadModel: typeof bridge.loadModel;
  mcpStart: typeof bridge.mcpStart;
  mcpCall: typeof bridge.mcpCall;
  mcpStop: typeof bridge.mcpStop;
  mcpRunning: typeof bridge.mcpRunning;
}

const bridgePort: ModelPort = {
  chat: bridge.chat,
  cloudChat: bridge.cloudChat,
  cancelChat: bridge.cancelChat,
  probe: bridge.probe,
  loadModel: bridge.loadModel,
  mcpStart: bridge.mcpStart,
  mcpCall: bridge.mcpCall,
  mcpStop: bridge.mcpStop,
  mcpRunning: bridge.mcpRunning,
};

let current: ModelPort = bridgePort;

export const port = (): ModelPort => current;

/** Troca partes do port (o resto continua o bridge). Devolve como desfazer. */
export function setPort(parts: Partial<ModelPort>): () => void {
  const previous = current;
  current = { ...bridgePort, ...parts };
  return () => {
    current = previous;
  };
}
