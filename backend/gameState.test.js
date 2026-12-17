const { GameManager } = require("./dist/gameManager");

function setup() {
  const gameManager = new GameManager();
  const messages = [];
  const socket = {
    readyState: 1,
    send: (raw) => messages.push(JSON.parse(raw)),
  };
  gameManager.connect("p1", socket, 1);
  gameManager.handleMessage("p1", { type: "JOIN_LOBBY" });
  const requestState = () => {
    gameManager.handleMessage("p1", { type: "GET_GAME_STATE" });
    return messages.at(-1);
  };
  return { gameManager, messages, requestState };
}

describe("GameManager : snapshot GAME_STATE", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test("sans bombe ni bonus, les listes sont vides", () => {
    const { requestState } = setup();

    expect(requestState()).toMatchObject({
      type: "GAME_STATE",
      data: { bombs: [], bonuses: [] },
    });
  });

  test("les bombes posées sont incluses, avec leur propriétaire", () => {
    const { gameManager, requestState } = setup();
    gameManager.world.gameState = "IN_GAME";
    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });

    expect(requestState().data.bombs).toEqual([
      { ownerId: "p1", x: 1, y: 1, range: 2 },
    ]);
  });

  test("les bonus au sol sont inclus", () => {
    const { gameManager, requestState } = setup();
    gameManager.world.bonuses.set("4,3", { kind: "speed", x: 4, y: 3 });

    expect(requestState().data.bonuses).toEqual([
      { kind: "speed", x: 4, y: 3 },
    ]);
  });

  test("les joueurs indiquent s'ils sont vivants et leurs statistiques", () => {
    const { gameManager, requestState } = setup();
    const player = gameManager.world.players.get("p1");
    player.applyBonus("range");
    player.die();

    expect(requestState().data.players).toEqual([
      {
        id: "p1",
        x: 48,
        y: 48,
        direction: "down",
        moving: false,
        isAlive: false,
        stats: { maxBombs: 1, bombRange: 3, speed: 180 },
      },
    ]);
  });

  test("les murs détruits apparaissent comme du sol", () => {
    const { gameManager, requestState } = setup();
    const { tiles } = gameManager.world.gameMap;
    const y = tiles.findIndex((row) => row.some((tile) => tile.breakable));
    const x = tiles[y].findIndex((tile) => tile.breakable);
    gameManager.world.gameMap.destroyTile(
      x,
      y,
      gameManager.world.tileSet.get_tile("floor"),
    );

    expect(requestState().data.map.tiles[y][x]).toBe("floor");
  });

  test("GET_GAME_STATE ne répond qu'au client qui le demande", () => {
    const { gameManager, requestState } = setup();
    const others = [];
    gameManager.connect(
      "p2",
      { readyState: 1, send: (raw) => others.push(JSON.parse(raw)) },
      2,
    );

    requestState();

    expect(others).toEqual([]);
  });
});
