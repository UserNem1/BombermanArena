type MessageHandler = (data: unknown) => void;
export declare class NetworkManager {
    private readonly socket;
    private readonly handlers;
    private readonly openPromise;
    constructor(url: string);
    waitUntilOpen(): Promise<void>;
    get isConnected(): boolean;
    on(type: string, handler: MessageHandler): () => void;
    send(type: string, data?: unknown): void;
    private dispatch;
}
export {};
//# sourceMappingURL=NetworkManager.d.ts.map