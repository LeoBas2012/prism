import type { Message } from "../types";

/** Punto di aggancio per il futuro server: basta un'implementazione WebSocket di questa interfaccia. */
export interface ChatTransport {
  publish(message: Message): void;
  subscribe(onMessage: (message: Message) => void): () => void;
}

/** Oggi Prism è solo locale: non esce e non arriva nulla. */
export const transport: ChatTransport = {
  publish: () => {},
  subscribe: () => () => {},
};
