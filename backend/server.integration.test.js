/**
 * Tests d'intégration : un vrai serveur WebSocket est démarré sur un port
 * libre et de vrais clients `ws` lui parlent, comme le ferait le jeu.
 */
const WebSocket = require("ws");

const WAIT_TIMEOUT_MS = 5000;

/** Client de test : conserve les messages reçus et permet de les attendre. */
function connect(port) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`);
    const messages = [];
    const waiters = [];

    const client = {
      socket,
      messages,
      send(type, data) {
        socket.send(JSON.stringify(data === undefined ? { type } : { type, data }));
      },
      sendRaw(text) {
        socket.send(text);
      },
      /** Attend (ou retrouve) un message du type donné vérifiant `predicate`. */
      waitFor(type, predicate = () => true, timeoutMs = WAIT_TIMEOUT_MS) {
        const found = messages.find(
          (message) => message.type === type && predicate(message.data),
        );
        if (found) return Promise.resolve(found);

        return new Promise((resolveWait, rejectWait) => {
          const waiter = { type, predicate, resolve: resolveWait };
          waiter.timer = setTimeout(() => {
            waiters.splice(waiters.indexOf(waiter), 1);
            rejectWait(new Error(`Message ${type} non reçu à temps`));
          }, timeoutMs);
          waiters.push(waiter);
        });
      },
      /** Vrai si un message du type donné a été reçu. */
      received(type) {
        return messages.some((message) => message.type === type);
      },
    };

    socket.on("message", (raw) => {
      const message = JSON.parse(raw.toString());
      messages.push(message);
      for (const waiter of [...waiters]) {
        if (waiter.type === message.type && waiter.predicate(message.data)) {
          clearTimeout(waiter.timer);
          waiters.splice(waiters.indexOf(waiter), 1);
          waiter.resolve(message);
        }
      }
    });
    socket.once("open", () => resolve(client));
    socket.once("error", reject);
  });
}

describe("Serveur WebSocket (intégration)", () => {
  let serverModule;
  let port;
  let clients;

  /** Connecte un client et le mémorise pour le nettoyer en fin de test. */
  async function newClient() {
    const client = await connect(port);
    clients.push(client);
    return client;
  }

  /** Connecte un client et l'inscrit au lobby ; renvoie aussi son id. */
  async function joinedClient() {
    const client = await newClient();
    client.send("JOIN_LOBBY");
    const joined = await client.waitFor("JOINED_LOBBY");
    client.id = joined.data.id;
    client.send("SET_CHARACTER", { characterId: client.id });
    client.send("SET_READY", { ready: true });
    return client;
  }

  beforeEach(async () => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.resetModules(); // nouveau serveur et nouveau GameManager à chaque test
    serverModule = require("./dist/server");
    port = await serverModule.startServer(0);
    clients = [];
  });

  afterEach(async () => {
    await serverModule.stopServer();
    jest.restoreAllMocks();
  });

  test("refuse proprement un port déjà utilisé", async () => {
    jest.resetModules();
    const secondServer = require("./dist/server");

    await expect(secondServer.startServer(port)).rejects.toMatchObject({
      code: "EADDRINUSE",
    });
  });

  describe("Lobby", () => {
    test("JOIN_LOBBY renvoie l'identifiant du joueur et l'état du lobby", async () => {
      const client = await newClient();

      client.send("JOIN_LOBBY");

      const joined = await client.waitFor("JOINED_LOBBY");
      expect(typeof joined.data.id).toBe("string");
      const state = await client.waitFor("LOBBY_STATE");
      expect(state.data).toEqual({
        players: [
          {
            id: joined.data.id,
            name: "Player 1",
            characterId: "perso-1",
            ready: false,
          },
        ],
        mapId: "classic",
      });
    });

    test("tous les clients sont prévenus de l'arrivée d'un joueur", async () => {
      const first = await joinedClient();
      const second = await joinedClient();

      const state = await first.waitFor(
        "LOBBY_STATE",
        (data) => data.players.length === 2,
      );
      expect(state.data.players.map((player) => player.id)).toEqual([
        first.id,
        second.id,
      ]);
    });

    test("chaque arrivée reçoit le personnage par défaut", async () => {
      const first = await newClient();
      first.send("JOIN_LOBBY");
      await first.waitFor("JOINED_LOBBY");
      const firstState = await first.waitFor(
        "LOBBY_STATE",
        (data) => data.players.length === 1,
      );
      expect(firstState.data.players[0].characterId).toBe("perso-1");

      const second = await newClient();
      second.send("JOIN_LOBBY");
      await second.waitFor("JOINED_LOBBY");
      const secondState = await second.waitFor(
        "LOBBY_STATE",
        (data) => data.players.length === 2,
      );
      expect(secondState.data.players.map((player) => player.characterId)).toEqual([
        "perso-1",
        "perso-1",
      ]);
    });

    test("le lobby refuse un 5e joueur", async () => {
      for (let count = 0; count < 4; count++) await joinedClient();
      const fifth = await newClient();

      fifth.send("JOIN_LOBBY");

      const error = await fifth.waitFor("ERROR");
      expect(error.data.message).toBe("Lobby plein");
    });

    test("le départ d'un joueur est signalé aux autres", async () => {
      const first = await joinedClient();
      const second = await joinedClient();
      second.send("LEAVE_LOBBY");

      await first.waitFor(
        "LOBBY_STATE",
        (data) => data.players.length === 1,
      );
    });
  });

  describe("Validation des messages", () => {
    test("un JSON invalide est rejeté", async () => {
      const client = await newClient();

      client.sendRaw("ceci n'est pas du JSON");

      const error = await client.waitFor("ERROR");
      expect(error.data.message).toBe("Format JSON invalide");
    });

    test("un message sans type est rejeté", async () => {
      const client = await newClient();

      client.sendRaw(JSON.stringify({ data: 1 }));

      const error = await client.waitFor("ERROR");
      expect(error.data.message).toBe("Message invalide");
    });

    test("une commande inconnue est rejetée", async () => {
      const client = await newClient();

      client.send("TELEPORT");

      const error = await client.waitFor("ERROR");
      expect(error.data.message).toBe("Commande inconnue");
    });

    test("MOVE avant le début de la partie est refusé", async () => {
      const client = await joinedClient();

      client.send("MOVE", { direction: "right" });

      const error = await client.waitFor("ERROR");
      expect(error.data.message).toBe("Partie non démarrée");
    });

    test("une direction invalide est refusée", async () => {
      const playerA = await joinedClient();
      const playerB = await joinedClient();
      playerA.send("START_GAME");
      await playerB.waitFor("IN_GAME");

      playerA.send("MOVE", { direction: "diagonale" });

      const error = await playerA.waitFor("ERROR");
      expect(error.data.message).toBe("Direction invalide");
    });
  });

  describe("Déplacement synchronisé", () => {
    test("quand A envoie MOVE, A et B reçoivent POSITION_UPDATED", async () => {
      const playerA = await joinedClient();
      const playerB = await joinedClient();
      playerA.send("START_GAME");
      await playerA.waitFor("IN_GAME");
      await playerB.waitFor("IN_GAME");

      playerA.send("MOVE", { direction: "right" });

      // B voit A avancer vers la droite (A part de x = 48).
      const seenByB = await playerB.waitFor(
        "POSITION_UPDATED",
        (data) => data.id === playerA.id && data.x > 48,
      );
      expect(seenByB.data).toMatchObject({
        id: playerA.id,
        y: 48,
        direction: "right",
        moving: true,
      });
      await playerA.waitFor(
        "POSITION_UPDATED",
        (data) => data.id === playerA.id && data.x > 48,
      );
    });

    test("STOP_MOVE immobilise le joueur", async () => {
      const playerA = await joinedClient();
      const playerB = await joinedClient();
      playerA.send("START_GAME");
      await playerB.waitFor("IN_GAME");
      playerA.send("MOVE", { direction: "right" });
      await playerB.waitFor(
        "POSITION_UPDATED",
        (data) => data.id === playerA.id && data.x > 48,
      );

      playerA.send("STOP_MOVE");

      const stopped = await playerB.waitFor(
        "POSITION_UPDATED",
        (data) => data.id === playerA.id && data.moving === false,
      );
      expect(stopped.data.x).toBeGreaterThan(48);
    });

    test("le serveur bloque un joueur contre un mur", async () => {
      const playerA = await joinedClient();
      const playerB = await joinedClient();
      playerA.send("START_GAME");
      await playerB.waitFor("IN_GAME");

      // Le joueur est collé au mur du haut/gauche : il ne peut pas aller plus loin.
      playerA.send("MOVE", { direction: "up" });

      const stopped = await playerA.waitFor(
        "POSITION_UPDATED",
        (data) => data.moving === false,
      );
      // Hitbox de 32px : le joueur reste exactement au bord de la case.
      expect(stopped.data.y).toBe(48);
    });
  });

  describe("Bombes", () => {
    test("PLACE_BOMB est diffusé à tous les joueurs", async () => {
      const playerA = await joinedClient();
      const playerB = await joinedClient();
      playerA.send("START_GAME");
      await playerB.waitFor("IN_GAME");

      playerA.send("PLACE_BOMB");

      const placed = await playerB.waitFor("BOMB_PLACED");
      expect(placed.data).toEqual({ id: playerA.id, x: 1, y: 1 });
    });

    test("la bombe explose, élimine le poseur et désigne le gagnant", async () => {
      const playerA = await joinedClient();
      const playerB = await joinedClient();
      playerA.send("START_GAME");
      await playerB.waitFor("IN_GAME");

      // A reste sur sa bombe : il est touché par l'explosion (au bout de 3 s).
      playerA.send("PLACE_BOMB");

      const explosion = await playerB.waitFor("BOMB_EXPLODED", () => true, 6000);
      expect(explosion.data.x).toBe(1);
      expect(explosion.data.y).toBe(1);
      expect(explosion.data.burnedTiles).toContainEqual({ x: 1, y: 1 });
      const dead = await playerB.waitFor("PLAYER_DEAD");
      expect(dead.data).toEqual({ id: playerA.id });
      const gameOver = await playerA.waitFor("GAME_OVER");
      expect(gameOver.data).toEqual({ winner: playerB.id });
      expect(playerB.received("GAME_OVER")).toBe(true);
    }, 12000);

    test("une partie déjà lancée refuse un nouveau joueur", async () => {
      const playerA = await joinedClient();
      const playerB = await joinedClient();
      playerA.send("START_GAME");
      await playerB.waitFor("IN_GAME");
      const late = await newClient();

      late.send("JOIN_LOBBY");

      const error = await late.waitFor("ERROR");
      expect(error.data.message).toBe("Partie en cours");
    });
  });
});
