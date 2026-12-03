const { GameManager } = require("./dist/gameManager");

class MockSocket {
  readyState = 1;
  messages = [];

  send(raw) {
    this.messages.push(JSON.parse(raw));
  }
}

describe("GameManager", () => {
  it("transmet la TileMap serveur et garde le déplacement joueur côté serveur", () => {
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
      { id: "player-1", x: 1, y: 1 },
    ]);

    gameManager.handleMessage("player-1", { type: "START_GAME" });
    gameManager.handleMessage("player-1", {
      type: "MOVE",
      data: { direction: "right" },
    });

    expect(socket.messages.at(-1)).toMatchObject({
      type: "POSITION_UPDATED",
      data: { id: "player-1", x: 2, y: 1, direction: "right" },
    });

    gameManager.handleMessage("player-1", {
      type: "MOVE",
      data: { direction: "up" },
    });

    expect(
      socket.messages.filter((message) => message.type === "POSITION_UPDATED"),
    ).toHaveLength(1);
  });
});
