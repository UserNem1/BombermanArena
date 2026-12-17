const { GameManager } = require("./dist/gameManager");
const { Player } = require("./dist/Player");
const { Tile } = require("./dist/Tile");
const { TileMap } = require("./dist/TileMap");
const {
  BONUS_DROP_CHANCE,
  BOMB_RANGE_CAP,
  MAX_BOMBS_CAP,
  SPEED_CAP,
  rollBonus,
} = require("./dist/Bonus");

const TILE_SIZE = 32;
const floor = new Tile("floor", true, false, false);
const wall = new Tile("wall", false, false, true);
const rock = new Tile("rock", false, true, true);

/** Carte rectangulaire : murs sur le bord, sol à l'intérieur. */
function createTileMap(width, height) {
  const tiles = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) =>
      x === 0 || y === 0 || x === width - 1 || y === height - 1 ? wall : floor,
    ),
  );
  return new TileMap(tiles);
}

class MockSocket {
  readyState = 1;
  messages = [];

  send(raw) {
    this.messages.push(JSON.parse(raw));
  }

  ofType(type) {
    return this.messages.filter((message) => message.type === type);
  }
}

function teleport(gameManager, id, x, y) {
  const player = gameManager.world.players.get(id);
  player.x = (x + 0.5) * TILE_SIZE;
  player.y = (y + 0.5) * TILE_SIZE;
}

/**
 * Partie démarrée à 2 joueurs sur une carte vide de 11x7.
 * `random` décide des bonus : () => 0 en laisse toujours un (type "bomb"),
 * () => 0.99 n'en laisse jamais.
 */
function startGame(random) {
  const gameManager = new GameManager(random);
  gameManager.world.gameMap = createTileMap(11, 7);
  const sockets = [];
  for (const id of ["p1", "p2"]) {
    const socket = new MockSocket();
    sockets.push(socket);
    gameManager.connect(id, socket, sockets.length);
    gameManager.handleMessage(id, { type: "JOIN_LOBBY" });
  }
  for (const id of gameManager.world.players.keys()) {
    gameManager.handleMessage(id, { type: "SET_READY", data: { ready: true } });
  }
  gameManager.handleMessage("p1", { type: "START_GAME" });
  return { gameManager, sockets };
}

describe("rollBonus", () => {
  test("ne laisse rien si le tirage dépasse la probabilité de drop", () => {
    expect(rollBonus(() => BONUS_DROP_CHANCE)).toBeUndefined();
    expect(rollBonus(() => 0.99)).toBeUndefined();
  });

  test("choisit le type de bonus selon le second tirage", () => {
    const draws = (first, second) => {
      const values = [first, second];
      return () => values.shift();
    };

    expect(rollBonus(draws(0, 0))).toBe("bomb");
    expect(rollBonus(draws(0, 0.5))).toBe("range");
    expect(rollBonus(draws(0, 0.99))).toBe("speed");
  });
});

describe("Player : effets des bonus", () => {
  test("chaque bonus améliore une caractéristique", () => {
    const player = new Player("p1");

    player.applyBonus("bomb");
    player.applyBonus("range");
    player.applyBonus("speed");

    expect(player.maxBombs).toBe(2);
    expect(player.bombRange).toBe(3);
    expect(player.speed).toBe(210);
  });

  test("les caractéristiques sont plafonnées", () => {
    const player = new Player("p1");

    for (let count = 0; count < 20; count++) {
      player.applyBonus("bomb");
      player.applyBonus("range");
      player.applyBonus("speed");
    }

    expect(player.maxBombs).toBe(MAX_BOMBS_CAP);
    expect(player.bombRange).toBe(BOMB_RANGE_CAP);
    expect(player.speed).toBe(SPEED_CAP);
  });

  test("revive remet les caractéristiques de départ", () => {
    const player = new Player("p1");
    player.applyBonus("bomb");
    player.applyBonus("range");
    player.applyBonus("speed");

    player.revive();

    expect(player.maxBombs).toBe(1);
    expect(player.bombRange).toBe(2);
    expect(player.speed).toBe(180);
  });
});

describe("GameManager : bonus", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  /** p1 pose une bombe en (3,3) puis s'écarte ; p2 est loin. */
  function explodeWithRockAt(gameManager, x, y) {
    gameManager.world.gameMap.setTile(x, y, rock);
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 9, 5);
    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1);
    jest.advanceTimersByTime(3000);
  }

  test("un mur détruit peut laisser un bonus", () => {
    const { gameManager, sockets } = startGame(() => 0);

    explodeWithRockAt(gameManager, 4, 3);

    expect(sockets[1].ofType("BONUS_SPAWNED")).toEqual([
      { type: "BONUS_SPAWNED", data: { kind: "bomb", x: 4, y: 3 } },
    ]);
    expect(gameManager.world.bonuses.get("4,3")).toEqual({
      kind: "bomb",
      x: 4,
      y: 3,
    });
  });

  test("un mur détruit ne laisse parfois rien", () => {
    const { gameManager, sockets } = startGame(() => 0.99);

    explodeWithRockAt(gameManager, 4, 3);

    expect(sockets[1].ofType("BONUS_SPAWNED")).toHaveLength(0);
    expect(gameManager.world.bonuses.size).toBe(0);
  });

  test("le bonus apparu n'est pas détruit par l'explosion qui l'a fait apparaître", () => {
    const { gameManager, sockets } = startGame(() => 0);

    explodeWithRockAt(gameManager, 4, 3);

    expect(sockets[1].ofType("BONUS_DESTROYED")).toHaveLength(0);
    expect(gameManager.world.bonuses.has("4,3")).toBe(true);
  });

  test("les flammes détruisent un bonus déjà au sol", () => {
    const { gameManager, sockets } = startGame(() => 0.99);
    gameManager.world.bonuses.set("4,3", { kind: "range", x: 4, y: 3 });
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 9, 5);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1);
    jest.advanceTimersByTime(3000);

    expect(sockets[1].ofType("BONUS_DESTROYED")).toEqual([
      { type: "BONUS_DESTROYED", data: { x: 4, y: 3 } },
    ]);
    expect(gameManager.world.bonuses.size).toBe(0);
  });

  test("le joueur qui marche sur un bonus le ramasse côté serveur", () => {
    const { gameManager, sockets } = startGame(() => 0.99);
    gameManager.world.bonuses.set("4,3", { kind: "speed", x: 4, y: 3 });
    teleport(gameManager, "p1", 3, 3);

    gameManager.handleMessage("p1", {
      type: "MOVE",
      data: { direction: "right" },
    });
    for (let tick = 0; tick < 30; tick++) gameManager.updateMovement(1000 / 60);

    expect(sockets[0].ofType("BONUS_PICKED")).toEqual([
      {
        type: "BONUS_PICKED",
        data: {
          id: "p1",
          x: 4,
          y: 3,
          kind: "speed",
          stats: { maxBombs: 1, bombRange: 2, speed: 210 },
        },
      },
    ]);
    expect(gameManager.world.bonuses.size).toBe(0);
    expect(gameManager.world.players.get("p1").speed).toBe(210);
  });

  test("un bonus ne peut être ramassé qu'une fois", () => {
    const { gameManager, sockets } = startGame(() => 0.99);
    gameManager.world.bonuses.set("4,3", { kind: "bomb", x: 4, y: 3 });
    teleport(gameManager, "p1", 3, 3);
    gameManager.handleMessage("p1", {
      type: "MOVE",
      data: { direction: "right" },
    });
    for (let tick = 0; tick < 30; tick++) gameManager.updateMovement(1000 / 60);

    gameManager.handleMessage("p1", {
      type: "MOVE",
      data: { direction: "left" },
    });
    for (let tick = 0; tick < 30; tick++) gameManager.updateMovement(1000 / 60);
    gameManager.handleMessage("p1", {
      type: "MOVE",
      data: { direction: "right" },
    });
    for (let tick = 0; tick < 30; tick++) gameManager.updateMovement(1000 / 60);

    expect(sockets[0].ofType("BONUS_PICKED")).toHaveLength(1);
    expect(gameManager.world.players.get("p1").maxBombs).toBe(2);
  });

  test("le bonus de bombe permet d'en poser une deuxième", () => {
    const { gameManager, sockets } = startGame(() => 0.99);
    gameManager.world.players.get("p1").applyBonus("bomb");
    teleport(gameManager, "p1", 3, 3);
    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 4, 3);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });

    expect(sockets[0].ofType("BOMB_PLACED")).toHaveLength(2);
    expect(sockets[0].ofType("ERROR")).toHaveLength(0);
  });

  test("le bonus de portée allonge les flammes", () => {
    const { gameManager, sockets } = startGame(() => 0.99);
    gameManager.world.players.get("p1").applyBonus("range");
    teleport(gameManager, "p1", 5, 3);
    teleport(gameManager, "p2", 9, 5);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1);
    jest.advanceTimersByTime(3000);

    const [explosion] = sockets[1].ofType("BOMB_EXPLODED");
    // Portée 3 : les flammes atteignent la case (8,3) mais pas (9,3).
    expect(explosion.data.burnedTiles).toContainEqual({ x: 8, y: 3 });
    expect(explosion.data.burnedTiles).not.toContainEqual({ x: 9, y: 3 });
  });

  test("les bonus disparaissent et les caractéristiques sont remises à zéro en fin de partie", () => {
    const { gameManager, sockets } = startGame(() => 0.99);
    gameManager.world.bonuses.set("8,5", { kind: "bomb", x: 8, y: 5 });
    gameManager.world.players.get("p1").applyBonus("bomb");
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 4, 3);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1);
    jest.advanceTimersByTime(3000);

    expect(sockets[0].ofType("GAME_OVER")).toHaveLength(1);
    expect(gameManager.world.bonuses.size).toBe(0);
    expect(gameManager.world.players.get("p1").maxBombs).toBe(1);
  });
});
