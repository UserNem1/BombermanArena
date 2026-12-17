const { GameManager } = require("./dist/gameManager");
const { Tile } = require("./dist/Tile");
const { TileMap } = require("./dist/TileMap");

const TILE_SIZE = 32;
const floor = new Tile("floor", true, false, false);
const wall = new Tile("wall", false, false, true);

function createTileMap(width, height) {
  return new TileMap(
    Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) =>
        x === 0 || y === 0 || x === width - 1 || y === height - 1
          ? wall
          : floor,
      ),
    ),
  );
}

class MockSocket {
  readyState = 1;
  messages = [];

  send(raw) {
    this.messages.push(JSON.parse(raw));
  }
}

describe("GameManager", () => {
  it("simule un déplacement continu avec hitbox sur la TileMap serveur", () => {
    const gameManager = new GameManager();
    const socket = new MockSocket();
    const secondSocket = new MockSocket();
    gameManager.connect("player-1", socket, 1);
    gameManager.connect("player-2", secondSocket, 2);

    gameManager.handleMessage("player-1", { type: "JOIN_LOBBY" });
    gameManager.handleMessage("player-2", { type: "JOIN_LOBBY" });
    gameManager.handleMessage("player-1", {
      type: "SET_CHARACTER",
      data: { characterId: "bomber" },
    });

    gameManager.handleMessage("player-2", {
      type: "SET_CHARACTER",
      data: { characterId: "pirate" },
    });
    gameManager.handleMessage("player-1", {
      type: "SET_READY",
      data: { ready: true },
    });
    gameManager.handleMessage("player-2", {
      type: "SET_READY",
      data: { ready: true },
    });
    gameManager.handleMessage("player-1", { type: "START_GAME" });

    const gameState = socket.messages.find(
      (message) => message.type === "GAME_STATE",
    );

    expect(gameState.data.map).toMatchObject({ width: 21, height: 13 });
    expect(gameState.data.map.tiles).toHaveLength(13);
    expect(gameState.data.map.tiles[0]).toHaveLength(21);
    expect(gameState.data.map.tiles.flat()).toContain("wall");
    expect(gameState.data.map.tiles.flat()).toContain("rock");
    expect(gameState.data.players).toContainEqual({
      id: "player-1",
      x: 48,
      y: 48,
      direction: "down",
      moving: false,
    });
    gameManager.handleMessage("player-1", {
      type: "MOVE",
      data: { direction: "right" },
    });
    gameManager.updateMovement(1000 / 60);

    expect(socket.messages.at(-1)).toMatchObject({
      type: "POSITION_UPDATED",
      data: {
        id: "player-1",
        x: 51,
        y: 48,
        direction: "right",
        moving: true,
      },
    });

    gameManager.handleMessage("player-1", {
      type: "MOVE",
      data: { direction: "up" },
    });
    for (let tick = 0; tick < 30; tick++) {
      gameManager.updateMovement(50);
    }

    const position = socket.messages
      .filter((message) => message.type === "POSITION_UPDATED")
      .at(-1);
    expect(position.data.x).toBeCloseTo(48);
    expect(position.data.y).toBe(48);

    gameManager.handleMessage("player-1", { type: "STOP_MOVE" });

    expect(socket.messages.at(-1)).toMatchObject({
      type: "POSITION_UPDATED",
      data: { id: "player-1", direction: "up", moving: false },
    });
  });

  it("se réaligne sur la case lorsqu un coin de mur bloque le passage", () => {
    const gameManager = new GameManager();
    const first = new MockSocket();
    const second = new MockSocket();
    gameManager.connect("player-1", first, 1);
    gameManager.connect("player-2", second, 2);
    gameManager.handleMessage("player-1", { type: "JOIN_LOBBY" });
    gameManager.handleMessage("player-2", { type: "JOIN_LOBBY" });
    for (const id of ["player-1", "player-2"]) {
      gameManager.handleMessage(id, {
        type: "SET_CHARACTER",
        data: { characterId: `character-${id}` },
      });
      gameManager.handleMessage(id, {
        type: "SET_READY",
        data: { ready: true },
      });
    }
    gameManager.handleMessage("player-1", { type: "START_GAME" });

    gameManager.gameMap = createTileMap(11, 7);
    gameManager.gameMap.setTile(4, 2, wall);
    const player = gameManager.players.get("player-1");
    player.x = 3.5 * TILE_SIZE;
    player.y = 3.5 * TILE_SIZE - 15;

    gameManager.handleMessage("player-1", {
      type: "MOVE",
      data: { direction: "right" },
    });
    gameManager.updateMovement(50);

    expect(player.x).toBe(3.5 * TILE_SIZE);
    expect(player.y).toBeGreaterThan(3.5 * TILE_SIZE - 15);
    expect(player.y).toBeLessThan(3.5 * TILE_SIZE);

    for (let tick = 0; tick < 20; tick++) {
      gameManager.updateMovement(50);
    }
    expect(player.x).toBeGreaterThan(3.5 * TILE_SIZE);
    expect(player.y).toBe(3.5 * TILE_SIZE);
  });

  it("valide les règles du lobby et démarre avec la map choisie", () => {
    const gameManager = new GameManager();
    const first = new MockSocket();
    const second = new MockSocket();
    gameManager.connect("player-1", first, 1);
    gameManager.connect("player-2", second, 2);
    gameManager.handleMessage("player-1", { type: "JOIN_LOBBY" });
    gameManager.handleMessage("player-2", { type: "JOIN_LOBBY" });

    gameManager.handleMessage("player-1", {
      type: "SET_CHARACTER",
      data: { characterId: "bomber" },
    });
    gameManager.handleMessage("player-2", {
      type: "SET_CHARACTER",
      data: { characterId: "bomber" },
    });
    expect(second.messages.at(-1)).toMatchObject({
      type: "LOBBY_STATE",
      data: {
        players: [
          { id: "player-1", characterId: "bomber" },
          { id: "player-2", characterId: "bomber" },
        ],
      },
    });
    gameManager.handleMessage("player-1", {
      type: "SET_READY",
      data: { ready: true },
    });
    gameManager.handleMessage("player-2", {
      type: "SET_READY",
      data: { ready: true },
    });
    gameManager.handleMessage("player-1", {
      type: "SELECT_MAP",
      data: { mapId: "unknown" },
    });
    expect(first.messages.at(-1)).toMatchObject({
      type: "ERROR",
      data: { message: "Map inconnue" },
    });

    gameManager.handleMessage("player-1", {
      type: "START_GAME",
      data: { mapId: "classic" },
    });
    expect(first.messages.at(-1)).toMatchObject({
      type: "IN_GAME",
      data: { mapId: "classic" },
    });
    expect(
      first.messages
        .slice(-2)
        .map((message) => message.type),
    ).toEqual(["GAME_STATE", "IN_GAME"]);

    gameManager.handleMessage("player-1", { type: "START_GAME" });
    expect(first.messages.at(-1)).toMatchObject({
      type: "ERROR",
      data: { message: "Partie en cours" },
    });
  });

  it("reconnecte au lobby puis retire un joueur quitté en partie", () => {
    const gameManager = new GameManager();
    const first = new MockSocket();
    const second = new MockSocket();
    const reconnected = new MockSocket();
    const gameReconnected = new MockSocket();
    const playerId = "11111111-1111-4111-8111-111111111111";
    gameManager.connect(playerId, first, 1);
    gameManager.handleMessage(playerId, { type: "JOIN_LOBBY" });
    gameManager.disconnect(playerId, 0);

    gameManager.connect("connection-1", reconnected, 1);
    gameManager.handleMessage("connection-1", {
      type: "RECONNECT",
      data: { playerId },
    });
    expect(reconnected.messages.at(-2)).toMatchObject({
      type: "RECONNECTED_LOBBY",
      data: { id: playerId, name: "Player 1" },
    });
    expect(reconnected.messages.at(-1)).toMatchObject({
      type: "LOBBY_STATE",
      data: {
        players: [
          {
            id: playerId,
            name: "Player 1",
            characterId: "perso-1",
            ready: false,
          },
        ],
        mapId: "classic",
      },
    });

    gameManager.handleMessage("connection-1", {
      type: "SET_CHARACTER",
      data: { characterId: "bomber" },
    });
    gameManager.handleMessage("connection-1", {
      type: "SET_READY",
      data: { ready: true },
    });
    gameManager.connect("player-2", second, 2);
    gameManager.handleMessage("player-2", { type: "JOIN_LOBBY" });
    gameManager.handleMessage("player-2", {
      type: "SET_CHARACTER",
      data: { characterId: "pirate" },
    });
    gameManager.handleMessage("player-2", {
      type: "SET_READY",
      data: { ready: true },
    });
    gameManager.handleMessage("connection-1", { type: "START_GAME" });

    gameManager.disconnect("connection-1", 1);
    gameManager.connect("connection-2", gameReconnected, 1);
    gameManager.handleMessage("connection-2", {
      type: "RECONNECT",
      data: { playerId },
    });
    expect(gameReconnected.messages.at(-3)).toMatchObject({
      type: "RECONNECTED_GAME",
      data: { id: playerId, mapId: "classic" },
    });
    expect(gameReconnected.messages.at(-1)).toMatchObject({
      type: "IN_GAME",
      data: { mapId: "classic" },
    });
  });

  it("retire définitivement un joueur après le délai de reconnexion", () => {
    jest.useFakeTimers();
    const gameManager = new GameManager(undefined, 100);
    const first = new MockSocket();
    const second = new MockSocket();
    gameManager.connect("player-1", first, 1);
    gameManager.connect("player-2", second, 2);
    gameManager.handleMessage("player-1", { type: "JOIN_LOBBY" });
    gameManager.handleMessage("player-2", { type: "JOIN_LOBBY" });
    for (const id of ["player-1", "player-2"]) {
      gameManager.handleMessage(id, {
        type: "SET_CHARACTER",
        data: { characterId: `character-${id}` },
      });
      gameManager.handleMessage(id, {
        type: "SET_READY",
        data: { ready: true },
      });
    }
    gameManager.handleMessage("player-1", { type: "START_GAME" });

    gameManager.disconnect("player-1", 1);
    expect(gameManager.players.has("player-1")).toBe(true);

    jest.advanceTimersByTime(100);
    expect(gameManager.players.has("player-1")).toBe(false);
    jest.useRealTimers();
  });
});
