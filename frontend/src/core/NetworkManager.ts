type MessageHandler = (data: unknown) => void;

interface ServerMessage {
  type: string;
  data?: unknown;
}

function isServerMessage(value: unknown): value is ServerMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    typeof value.type === 'string'
  );
}

export class NetworkManager {
  private readonly socket: WebSocket;
  private readonly handlers = new Map<string, Set<MessageHandler>>();
  private readonly openPromise: Promise<void>;

  constructor(url: string) {
    this.socket = new WebSocket(url);
    this.openPromise = new Promise((resolve, reject) => {
      this.socket.addEventListener(
        'open',
        () => {
          console.log('Connecté au serveur');
          resolve();
        },
        { once: true },
      );
      this.socket.addEventListener(
        'error',
        () => reject(new Error(`Connexion WebSocket impossible : ${url}`)),
        { once: true },
      );
    });

    this.socket.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (typeof event.data !== 'string') {
        console.error('Message WebSocket reçu dans un format inattendu');
        return;
      }

      let message: unknown;
      try {
        message = JSON.parse(event.data);
      } catch (error) {
        console.error('Message JSON invalide reçu du serveur', error);
        return;
      }

      if (!isServerMessage(message)) {
        console.error('Structure de message serveur invalide', message);
        return;
      }
      this.dispatch(message.type, message.data);
    });

    this.socket.addEventListener('close', () => {
      console.log('Déconnecté du serveur');
    });
    this.socket.addEventListener('error', (error) => {
      console.error('Erreur WebSocket', error);
    });
  }

  waitUntilOpen(): Promise<void> {
    return this.openPromise;
  }

  get isConnected(): boolean {
    return this.socket.readyState === WebSocket.OPEN;
  }

  on(type: string, handler: MessageHandler): () => void {
    let handlers = this.handlers.get(type);
    if (!handlers) {
      handlers = new Set();
      this.handlers.set(type, handlers);
    }
    handlers.add(handler);
    return () => handlers?.delete(handler);
  }

  send(type: string, data?: unknown): void {
    if (!this.isConnected) {
      throw new Error(`Impossible d'envoyer ${type} : WebSocket déconnecté`);
    }

    this.socket.send(
      JSON.stringify(data === undefined ? { type } : { type, data }),
    );
  }

  private dispatch(type: string, data: unknown): void {
    for (const handler of this.handlers.get(type) ?? []) {
      handler(data);
    }
  }
}
