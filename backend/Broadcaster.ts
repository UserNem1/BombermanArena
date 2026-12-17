import { WebSocket } from "ws";

function serialize(type: string, data: unknown): string {
  return JSON.stringify(data === undefined ? { type } : { type, data });
}

/** Registre des clients connectés et envoi des messages JSON. */
export class Broadcaster {
  private readonly clients = new Map<string, WebSocket>();

  add(id: string, socket: WebSocket): void {
    this.clients.set(id, socket);
  }

  remove(id: string): void {
    this.clients.delete(id);
  }

  has(id: string): boolean {
    return this.clients.has(id);
  }

  /** Envoie un message à un seul client, s'il est connecté. */
  send(id: string, type: string, data?: unknown): void {
    const socket = this.clients.get(id);
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(serialize(type, data));
    }
  }

  /** Envoie une erreur à un seul client. */
  error(id: string, message: string): void {
    this.send(id, "ERROR", { message });
  }

  /** Envoie un message à tous les clients dont la connexion est ouverte. */
  broadcast(type: string, data?: unknown): void {
    const payload = serialize(type, data);
    for (const socket of this.clients.values()) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(payload);
      }
    }
  }
}
