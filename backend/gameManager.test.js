const { GameManager } = require("./dist/gameManager");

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
    gameManager.connect("player-1", socket, 1);

    gameManager.handleMessage("player-1", { type: "JOIN_LOBBY" });
    const gameState = socket.messages.find(
      (message) => message.type === "GAME_STATE",
    );

    expect(gameState.data.map).toMatchObject({ width: 21, height: 13 });
    expect(gameState.data.map.tiles).toHaveLength(13);
    expect(gameState.data.map.tiles[0]).toHaveLength(21);
    expect(gameState.data.map.tiles.flat()).toContain("wall");
    expect(gameState.data.map.tiles.flat()).toContain("rock");
    expect(gameState.data.players).toEqual([
      {
        id: "player-1",
        x: 48,
        y: 48,
        direction: "down",
        moving: false,
        isAlive: true,
        stats: { maxBombs: 1, bombRange: 2, speed: 180 },
      },
    ]);

    gameManager.connect("player-2", new MockSocket(), 2);
    gameManager.handleMessage("player-2", { type: "JOIN_LOBBY" });
    for (const id of gameManager.world.players.keys()) {
      gameManager.handleMessage(id, {
        type: "SET_READY",
        data: { ready: true },
      });
    }
    gameManager.handleMessage("player-1", { type: "START_GAME" });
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
    expect(position.data.x).toBeCloseTo(51);
    expect(position.data.y).toBeGreaterThanOrEqual(42);
    expect(position.data.y).toBeLessThan(44);

    gameManager.handleMessage("player-1", { type: "STOP_MOVE" });

    expect(socket.messages.at(-1)).toMatchObject({
      type: "POSITION_UPDATED",
      data: { id: "player-1", direction: "up", moving: false },
    });
  });
});
