function isServerMessage(value) {
    return (typeof value === 'object' &&
        value !== null &&
        'type' in value &&
        typeof value.type === 'string');
}
export class NetworkManager {
    socket;
    handlers = new Map();
    openPromise;
    constructor(url) {
        this.socket = new WebSocket(url);
        this.openPromise = new Promise((resolve, reject) => {
            this.socket.addEventListener('open', () => {
                console.log('Connecté au serveur');
                resolve();
            }, { once: true });
            this.socket.addEventListener('error', () => reject(new Error(`Connexion WebSocket impossible : ${url}`)), { once: true });
        });
        this.socket.addEventListener('message', (event) => {
            if (typeof event.data !== 'string') {
                console.error('Message WebSocket reçu dans un format inattendu');
                return;
            }
            let message;
            try {
                message = JSON.parse(event.data);
            }
            catch (error) {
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
    waitUntilOpen() {
        return this.openPromise;
    }
    get isConnected() {
        return this.socket.readyState === WebSocket.OPEN;
    }
    on(type, handler) {
        let handlers = this.handlers.get(type);
        if (!handlers) {
            handlers = new Set();
            this.handlers.set(type, handlers);
        }
        handlers.add(handler);
        return () => handlers?.delete(handler);
    }
    send(type, data) {
        if (!this.isConnected) {
            throw new Error(`Impossible d'envoyer ${type} : WebSocket déconnecté`);
        }
        this.socket.send(JSON.stringify(data === undefined ? { type } : { type, data }));
    }
    dispatch(type, data) {
        for (const handler of this.handlers.get(type) ?? []) {
            handler(data);
        }
    }
}
