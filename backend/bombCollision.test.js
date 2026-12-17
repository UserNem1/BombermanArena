const { GameManager } = require("./dist/gameManager");
const { Tile } = require("./dist/Tile");
const { TileMap } = require("./dist/TileMap");

const TILE_SIZE = 32;
const floor = new Tile("floor", true, false, false);
const wall = new Tile("wall", false, false, true);

/** Partie en cours à 2 joueurs, sur une carte vide de 11x7 entourée de murs. */
function setup() {
  const gameManager = new GameManager();
  gameManager.world.gameMap = new TileMap(
    Array.from({ length: 7 }, (_, y) =>
      Array.from({ length: 11 }, (_, x) =>
        x === 0 || y === 0 || x === 10 || y === 6 ? wall : floor,
      ),
    ),
  );
  for (const id of ["p1", "p2"]) {
    gameManager.connect(id, { readyState: 1, send() {} }, 0);
    gameManager.handleMessage(id, { type: "JOIN_LOBBY" });
  }
  gameManager.world.gameState = "IN_GAME";

  const player = (id) => gameManager.world.players.get(id);
  const teleport = (id, x, y) => {
    player(id).x = (x + 0.5) * TILE_SIZE;
    player(id).y = (y + 0.5) * TILE_SIZE;
  };
  const walk = (id, direction, ticks = 120) => {
    gameManager.handleMessage(id, { type: "MOVE", data: { direction } });
    for (let tick = 0; tick < ticks; tick++) {
      gameManager.updateMovement(1000 / 60);
    }
    gameManager.handleMessage(id, { type: "STOP_MOVE" });
  };
  const bombAt = (id, x, y) => {
    teleport(id, x, y);
    gameManager.handleMessage(id, { type: "PLACE_BOMB" });
  };
  return { gameManager, player, teleport, walk, bombAt };
}

describe("GameManager : collision avec les bombes", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test.each([
    ["right", { x: 3, y: 3 }, "x", "below", 5 * TILE_SIZE],
    ["left", { x: 7, y: 3 }, "x", "above", 6 * TILE_SIZE],
    ["down", { x: 5, y: 1 }, "y", "below", 3 * TILE_SIZE],
    ["up", { x: 5, y: 5 }, "y", "above", 4 * TILE_SIZE],
  ])(
    "une bombe bloque un joueur qui va vers %s",
    (dir, from, axis, side, edge) => {
      const { player, teleport, walk, bombAt } = setup();
      bombAt("p2", 5, 3);
      teleport("p2", 9, 5);
      teleport("p1", from.x, from.y);

      walk("p1", dir);

      const position = player("p1")[axis];
      if (side === "below") {
        expect(position).toBeLessThanOrEqual(edge - 9);
        expect(position).toBeGreaterThan(edge - 14);
      } else {
        expect(position).toBeGreaterThanOrEqual(edge + 9);
        expect(position).toBeLessThan(edge + 14);
      }
    },
  );

  test("le poseur peut sortir de la case de sa bombe", () => {
    const { player, walk, bombAt } = setup();
    bombAt("p1", 5, 3);

    walk("p1", "right", 40);

    expect(player("p1").x).toBeGreaterThan(6 * TILE_SIZE);
  });

  test("une fois sorti, le poseur ne peut plus y revenir", () => {
    const { player, walk, bombAt } = setup();
    bombAt("p1", 5, 3);
    walk("p1", "right", 40);

    walk("p1", "left");

    expect(player("p1").x).toBeGreaterThanOrEqual(6 * TILE_SIZE + 9);
  });

  test("après l'explosion, la case redevient franchissable", () => {
    const { player, teleport, walk, bombAt } = setup();
    bombAt("p2", 5, 3);
    teleport("p2", 9, 5);
    teleport("p1", 1, 1); // hors de la croix
    jest.advanceTimersByTime(3000);
    teleport("p1", 3, 3);

    walk("p1", "right", 60);

    expect(player("p1").x).toBeGreaterThan(6 * TILE_SIZE);
  });
});
