const { GameManager } = require("./dist/gameManager");

const socket = () => ({ readyState: 1, send() {} });

function join(gameManager, id) {
  gameManager.connect(id, socket(), 0);
  gameManager.handleMessage(id, { type: "JOIN_LOBBY" });
}

function positionOf(gameManager, id) {
  const { x, y } = gameManager.world.players.get(id);
  return { x, y };
}

describe("GameManager : points d'apparition", () => {
  let gameManager;

  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    gameManager = new GameManager();
  });

  afterEach(() => jest.restoreAllMocks());

  test("un nouveau joueur ne prend pas la place d'un joueur présent", () => {
    join(gameManager, "a");
    join(gameManager, "b");
    gameManager.disconnect("a", 1);

    join(gameManager, "c");

    expect(positionOf(gameManager, "c")).not.toEqual(
      positionOf(gameManager, "b"),
    );
  });

  test("il reprend le premier point d'apparition libéré", () => {
    join(gameManager, "a");
    const freed = positionOf(gameManager, "a");
    join(gameManager, "b");
    gameManager.handleMessage("a", { type: "LEAVE_LOBBY" });

    join(gameManager, "c");

    expect(positionOf(gameManager, "c")).toEqual(freed);
  });

  test.each([0, 1, 2, 3])(
    "après le départ du joueur %i, les 4 joueurs ont des places distinctes",
    (leaving) => {
      const ids = ["p0", "p1", "p2", "p3"];
      ids.forEach((id) => join(gameManager, id));
      gameManager.disconnect(ids[leaving], 3);

      join(gameManager, "nouveau");

      const positions = [...gameManager.world.players.keys()].map((id) =>
        JSON.stringify(positionOf(gameManager, id)),
      );
      expect(new Set(positions).size).toBe(4);
    },
  );
});
