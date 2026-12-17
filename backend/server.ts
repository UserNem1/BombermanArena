import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { performance } from "node:perf_hooks";
import { WebSocketServer, type RawData } from "ws";
import { GameManager, type ClientMessage } from "./gameManager";

const server = createServer();
const wss = new WebSocketServer({ server });
const gameManager = new GameManager();
const DEFAULT_PORT = 8080;
const movementTickMs = 1000 / 60;
let movementTimer: NodeJS.Timeout | undefined;

function isClientMessage(value: unknown): value is ClientMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    typeof value.type === "string"
  );
}

wss.on("connection", (socket) => {
  const playerId = randomUUID();
  gameManager.connect(playerId, socket, wss.clients.size);

  socket.on("message", (raw: RawData) => {
    try {
      const message: unknown = JSON.parse(raw.toString());
      if (!isClientMessage(message)) {
        socket.send(
          JSON.stringify({
            type: "ERROR",
            data: { message: "Message invalide" },
          }),
        );
        return;
      }
      gameManager.handleMessage(playerId, message);
    } catch {
      socket.send(
        JSON.stringify({
          type: "ERROR",
          data: { message: "Format JSON invalide" },
        }),
      );
    }
  });

  socket.on("close", () => {
    gameManager.disconnect(playerId, wss.clients.size);
  });
});

/**
 * Démarre le serveur et la boucle de mouvement.
 * @param port port d'écoute ; 0 laisse le système en choisir un libre (tests).
 * @returns le port réellement utilisé.
 */
function startServer(port = DEFAULT_PORT): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error): void => {
      server.off("error", onError);
      wss.off("error", onError);
      reject(error);
    };
    const onListening = (): void => {
      server.off("error", onError);
      wss.off("error", onError);
      let lastTick = performance.now();
      movementTimer = setInterval(() => {
        const now = performance.now();
        gameManager.updateMovement(now - lastTick);
        lastTick = now;
      }, movementTickMs);

      const address = server.address();
      const listeningPort =
        typeof address === "object" && address !== null ? address.port : port;
      console.log(`Serveur démarré sur le port ${listeningPort}`);
      resolve(listeningPort);
    };

    server.once("error", onError);
    wss.once("error", onError);
    server.listen(port, () => {
      onListening();
    });
  });
}

/** Arrête la boucle de mouvement, coupe les clients et ferme le serveur. */
function stopServer(): Promise<void> {
  if (movementTimer) {
    clearInterval(movementTimer);
    movementTimer = undefined;
  }
  for (const client of wss.clients) {
    client.terminate();
  }
  return new Promise((resolve) => {
    wss.close(() => {
      server.close(() => {
        console.log("Serveur arrêté");
        resolve();
      });
    });
  });
}

export { startServer, stopServer, wss };

if (require.main === module) {
  void startServer().catch((error: unknown) => {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "EADDRINUSE"
    ) {
      console.log(`Serveur déjà démarré sur le port ${DEFAULT_PORT}`);
      return;
    }
    console.error("Impossible de démarrer le serveur :", error);
    process.exitCode = 1;
  });
}
