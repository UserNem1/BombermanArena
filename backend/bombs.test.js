const { GameManager } = require("./dist/gameManager");
const { Player } = require("./dist/Player");
const { Tile } = require("./dist/Tile");
const { TileMap } = require("./dist/TileMap");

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

/** Place un joueur au centre de la case (x, y). */
function teleport(gameManager, id, x, y) {
  const player = gameManager.world.players.get(id);
  player.x = (x + 0.5) * TILE_SIZE;
  player.y = (y + 0.5) * TILE_SIZE;
}

/** Crée une partie démarrée sur une carte vide de 11x7 avec `count` joueurs. */
function startGame(count) {
  const gameManager = new GameManager();
  gameManager.world.gameMap = createTileMap(11, 7);
  const sockets = [];
  for (let index = 1; index <= count; index++) {
    const socket = new MockSocket();
    sockets.push(socket);
    gameManager.connect(`p${index}`, socket, index);
    gameManager.handleMessage(`p${index}`, { type: "JOIN_LOBBY" });
  }
  for (const id of gameManager.world.players.keys()) {
    gameManager.handleMessage(id, { type: "SET_READY", data: { ready: true } });
  }
  gameManager.handleMessage("p1", { type: "START_GAME" });
  return { gameManager, sockets };
}

describe("Player", () => {
  test("un joueur éliminé ne bouge plus", () => {
    const player = new Player("p1", 5, 5);
    player.die();

    player.move("down");

    expect(player.isAlive).toBe(false);
    expect(player.health).toBe(0);
    expect(player.y).toBe(5);
  });

  test("revive remet le joueur en jeu", () => {
    const player = new Player("p1", 5, 5);
    player.die();

    player.revive();

    expect(player.isAlive).toBe(true);
    expect(player.health).toBe(5);
    player.move("down");
    expect(player.y).toBe(6);
  });
});

describe("TileMap : explosion", () => {
  test("les flammes forment une croix limitée par la portée", () => {
    const map = createTileMap(11, 7);

    const { burned, destroyed } = map.computeBlast(5, 3, 2);

    expect(burned).toHaveLength(9);
    expect(burned).toContainEqual({ x: 5, y: 3 });
    expect(burned).toContainEqual({ x: 7, y: 3 });
    expect(burned).not.toContainEqual({ x: 8, y: 3 });
    expect(destroyed).toEqual([]);
  });

  test("un mur indestructible arrête les flammes et n'est pas brûlé", () => {
    const map = createTileMap(11, 7);
    map.setTile(5, 2, wall);

    const { burned } = map.computeBlast(5, 3, 2);

    expect(burned).not.toContainEqual({ x: 5, y: 2 });
    expect(burned).not.toContainEqual({ x: 5, y: 1 });
  });

  test("un mur destructible est brûlé, à détruire, et arrête les flammes", () => {
    const map = createTileMap(11, 7);
    map.setTile(6, 3, rock);

    const { burned, destroyed } = map.computeBlast(5, 3, 2);

    expect(burned).toContainEqual({ x: 6, y: 3 });
    expect(burned).not.toContainEqual({ x: 7, y: 3 });
    expect(destroyed).toEqual([{ x: 6, y: 3 }]);
  });

  test("les flammes s'arrêtent au bord de la carte", () => {
    const map = createTileMap(11, 7);

    const { burned } = map.computeBlast(1, 1, 5);

    expect(burned.every(({ x, y }) => x >= 1 && y >= 1)).toBe(true);
  });

  test("destroyTile ne détruit que les murs destructibles", () => {
    const map = createTileMap(11, 7);
    map.setTile(3, 3, rock);

    expect(map.destroyTile(3, 3, floor)).toBe(true);
    expect(map.getTile(3, 3)).toBe(floor);
    expect(map.destroyTile(0, 0, floor)).toBe(false);
    expect(map.getTile(0, 0)).toBe(wall);
  });
});

describe("GameManager : bombes", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("la bombe explose après 3 secondes et détruit les murs touchés", () => {
    const { gameManager, sockets } = startGame(2);
    gameManager.world.gameMap.setTile(4, 3, rock);
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 9, 5);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1); // le poseur s'écarte de la croix
    expect(sockets[0].ofType("BOMB_PLACED")).toEqual([
      { type: "BOMB_PLACED", data: { id: "p1", x: 3, y: 3 } },
    ]);

    jest.advanceTimersByTime(2999);
    expect(sockets[0].ofType("BOMB_EXPLODED")).toHaveLength(0);
    jest.advanceTimersByTime(1);

    const [explosion] = sockets[1].ofType("BOMB_EXPLODED");
    expect(explosion.data.destroyedTiles).toEqual([{ x: 4, y: 3 }]);
    expect(explosion.data.burnedTiles).toContainEqual({ x: 4, y: 3 });
    expect(gameManager.world.gameMap.getTile(4, 3).id).toBe("floor");
  });

  test("une bombe en fait exploser une autre (réaction en chaîne)", () => {
    const { gameManager, sockets } = startGame(3);
    gameManager.world.gameMap.setTile(7, 3, rock);
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 5, 3);
    teleport(gameManager, "p3", 9, 5);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1);
    jest.advanceTimersByTime(1000);
    gameManager.handleMessage("p2", { type: "PLACE_BOMB" });
    teleport(gameManager, "p2", 9, 1);
    // La bombe de p1 explose à t=3s et atteint celle de p2 (case voisine).
    jest.advanceTimersByTime(2000);

    const [explosion] = sockets[2].ofType("BOMB_EXPLODED");
    // Le mur en (7,3) n'est atteint que par la bombe de p2 (rayon 2).
    expect(explosion.data.destroyedTiles).toEqual([{ x: 7, y: 3 }]);
    // Il ne reste aucun minuteur : la 2e bombe n'explosera pas deux fois.
    expect(jest.getTimerCount()).toBe(0);
    expect(sockets[2].ofType("BOMB_EXPLODED")).toHaveLength(1);
  });

  test("on ne peut pas poser deux bombes sur la même case", () => {
    const { gameManager, sockets } = startGame(2);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });

    expect(sockets[0].ofType("BOMB_PLACED")).toHaveLength(1);
    expect(sockets[0].ofType("ERROR")).toHaveLength(1);
  });

  test("un joueur est limité à une bombe à la fois", () => {
    const { gameManager, sockets } = startGame(2);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 3, 3);
    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });

    expect(sockets[0].ofType("BOMB_PLACED")).toHaveLength(1);
    expect(sockets[0].ofType("ERROR")).toHaveLength(1);
  });
});

describe("GameManager : élimination et fin de partie", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("un joueur touché est éliminé et le dernier survivant gagne", () => {
    const { gameManager, sockets } = startGame(2);
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 4, 3);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1); // p1 s'écarte hors de la croix
    jest.advanceTimersByTime(3000);

    expect(sockets[0].ofType("PLAYER_DEAD")).toEqual([
      { type: "PLAYER_DEAD", data: { id: "p2" } },
    ]);
    expect(sockets[0].ofType("GAME_OVER")).toEqual([
      { type: "GAME_OVER", data: { winner: "p1" } },
    ]);
  });

  test("après la fin de partie, retour au lobby avec joueurs ressuscités", () => {
    const { gameManager, sockets } = startGame(2);
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 4, 3);
    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1);
    jest.advanceTimersByTime(3000);

    expect(gameManager.world.gameState).toBe("LOBBY");
    expect(gameManager.world.players.get("p2").isAlive).toBe(true);
    expect(gameManager.world.players.get("p1").x).toBe(48);

    for (const id of gameManager.world.players.keys()) {
      gameManager.handleMessage(id, {
        type: "SET_READY",
        data: { ready: true },
      });
    }
    gameManager.handleMessage("p1", { type: "START_GAME" });
    expect(sockets[0].ofType("IN_GAME")).toHaveLength(2);
  });

  test("la partie continue tant qu'il reste plusieurs survivants", () => {
    const { gameManager, sockets } = startGame(3);
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 4, 3);
    teleport(gameManager, "p3", 9, 5);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1);
    jest.advanceTimersByTime(3000);

    expect(sockets[0].ofType("PLAYER_DEAD")).toHaveLength(1);
    expect(sockets[0].ofType("GAME_OVER")).toHaveLength(0);
    expect(gameManager.world.gameState).toBe("IN_GAME");
  });

  test("un joueur éliminé ne peut plus ni bouger ni poser de bombe", () => {
    const { gameManager, sockets } = startGame(3);
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 4, 3);
    teleport(gameManager, "p3", 9, 5);
    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    teleport(gameManager, "p1", 1, 1);
    jest.advanceTimersByTime(3000);

    gameManager.handleMessage("p2", {
      type: "MOVE",
      data: { direction: "up" },
    });
    gameManager.handleMessage("p2", { type: "PLACE_BOMB" });

    expect(sockets[1].ofType("ERROR")).toHaveLength(2);
    expect(gameManager.world.movementDirections.has("p2")).toBe(false);
  });

  test("une partie ne peut pas démarrer avec un seul joueur", () => {
    const { gameManager, sockets } = startGame(1);

    expect(gameManager.world.gameState).toBe("LOBBY");
    expect(sockets[0].ofType("IN_GAME")).toHaveLength(0);
    expect(sockets[0].ofType("ERROR")).toEqual([
      { type: "ERROR", data: { message: "Pas assez de joueurs" } },
    ]);
  });

  test("si tous les survivants meurent en même temps, il n'y a pas de gagnant", () => {
    const { gameManager, sockets } = startGame(2);
    teleport(gameManager, "p1", 3, 3);
    teleport(gameManager, "p2", 4, 3);

    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    jest.advanceTimersByTime(3000);

    expect(sockets[0].ofType("GAME_OVER")).toEqual([
      { type: "GAME_OVER", data: { winner: null } },
    ]);
  });

  test("le départ du dernier adversaire termine la partie", () => {
    const { gameManager, sockets } = startGame(2);

    gameManager.disconnect("p2", 1);

    expect(sockets[0].ofType("GAME_OVER")).toEqual([
      { type: "GAME_OVER", data: { winner: "p1" } },
    ]);
  });

  test("quand tout le monde part, aucun minuteur de bombe ne reste", () => {
    const { gameManager } = startGame(2);
    gameManager.handleMessage("p1", { type: "PLACE_BOMB" });
    expect(jest.getTimerCount()).toBe(1);

    gameManager.disconnect("p1", 1);
    gameManager.disconnect("p2", 0);

    expect(jest.getTimerCount()).toBe(0);
    expect(gameManager.world.gameState).toBe("LOBBY");
  });
});
