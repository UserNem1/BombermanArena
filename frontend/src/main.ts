import { Application, Assets, Container } from 'pixi.js';
import { InputManager } from './core/InputManager.js';
import { NetworkManager } from './core/NetworkManager.js';
import { drawBoard, gridToPixel, TILE_SIZE, type TileMapSnapshot } from './core/grid.js';
import { HUD } from './ui/HUD.js';
import { Player } from './entities/Player.js';

const HUD_HEIGHT = 50;
const MOVE_INTERVAL_MS = 140;
const SERVER_URL = 'ws://localhost:8080';

type Direction = 'up' | 'down' | 'left' | 'right';

interface PlayerSnapshot {
  id: string;
  x: number;
  y: number;
}

interface GameStateSnapshot {
  map: TileMapSnapshot;
  players: PlayerSnapshot[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isTileMapSnapshot(value: unknown): value is TileMapSnapshot {
  return (
    isRecord(value) &&
    isInteger(value.width) &&
    isInteger(value.height) &&
    Array.isArray(value.tiles) &&
    value.tiles.every(
      (row) => Array.isArray(row) && row.every((tile) => typeof tile === 'string'),
    )
  );
}

function isPlayerSnapshot(value: unknown): value is PlayerSnapshot {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isInteger(value.x) &&
    isInteger(value.y)
  );
}

function parseGameState(value: unknown): GameStateSnapshot {
  if (
    !isRecord(value) ||
    !isTileMapSnapshot(value.map) ||
    !Array.isArray(value.players) ||
    !value.players.every(isPlayerSnapshot)
  ) {
    throw new Error('État de jeu reçu du serveur invalide');
  }
  return { map: value.map, players: value.players };
}

function getPressedDirection(input: InputManager): Direction | undefined {
  if (input.isPressed('ArrowUp') || input.isPressed('w')) return 'up';
  if (input.isPressed('ArrowDown') || input.isPressed('s')) return 'down';
  if (input.isPressed('ArrowLeft') || input.isPressed('a')) return 'left';
  if (input.isPressed('ArrowRight') || input.isPressed('d')) return 'right';
  return undefined;
}

async function main(): Promise<void> {
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: '#363b3c',
  });
  document.body.appendChild(app.canvas);

  const gameContainer = new Container();
  app.stage.addChild(gameContainer);

  const spriteSheetTexture = await Assets.load(
    'public/assets/spriteBombermanNormal.png',
  );
  const players = new Map<string, Player>();
  const network = new NetworkManager(SERVER_URL);
  const input = new InputManager();

  let localPlayerId: string | undefined;
  let gameStarted = false;
  let currentMap: TileMapSnapshot | undefined;
  let hud: HUD | undefined;

  const resizeGame = (): void => {
    if (!currentMap) return;
    const gameWidth = currentMap.width * TILE_SIZE;
    const gameHeight = currentMap.height * TILE_SIZE + HUD_HEIGHT;
    const scale = Math.min(
      window.innerWidth / gameWidth,
      window.innerHeight / gameHeight,
    );
    gameContainer.scale.set(scale);
    gameContainer.position.set(
      (window.innerWidth - gameWidth * scale) / 2,
      (window.innerHeight - gameHeight * scale) / 2,
    );
  };
  window.addEventListener('resize', resizeGame);

  network.on('JOINED_LOBBY', (data) => {
    if (!isRecord(data) || typeof data.id !== 'string') {
      throw new Error('Identifiant de joueur invalide reçu du serveur');
    }
    localPlayerId = data.id;
    network.send('START_GAME');
  });

  network.on('GAME_STATE', (data) => {
    const state = parseGameState(data);
    if (
      !currentMap ||
      currentMap.width !== state.map.width ||
      currentMap.height !== state.map.height
    ) {
      if (currentMap) {
        throw new Error('Le serveur a changé la carte pendant la partie');
      }
      currentMap = state.map;
      const board = drawBoard(currentMap);
      board.position.set(0, HUD_HEIGHT);
      gameContainer.addChild(board);
      hud = new HUD(currentMap.width * TILE_SIZE);
      gameContainer.addChild(hud);
      resizeGame();
    }

    const activeIds = new Set(state.players.map((player) => player.id));
    for (const [id, player] of players) {
      if (!activeIds.has(id)) {
        gameContainer.removeChild(player);
        players.delete(id);
      }
    }

    for (const snapshot of state.players) {
      let player = players.get(snapshot.id);
      if (!player) {
        player = new Player(spriteSheetTexture);
        players.set(snapshot.id, player);
        gameContainer.addChild(player);
      }
      const position = gridToPixel(snapshot.x, snapshot.y);
      player.position.set(position.x, position.y + HUD_HEIGHT);
    }
  });

  network.on('IN_GAME', () => {
    gameStarted = true;
  });

  network.on('POSITION_UPDATED', (data) => {
    if (
      !isRecord(data) ||
      typeof data.id !== 'string' ||
      !isInteger(data.x) ||
      !isInteger(data.y)
    ) {
      console.error('Mise à jour de position invalide reçue du serveur', data);
      return;
    }

    const player = players.get(data.id);
    if (!player) return;

    const position = gridToPixel(data.x, data.y);
    player.position.set(position.x, position.y + HUD_HEIGHT);
    if (
      data.direction === 'up' ||
      data.direction === 'down' ||
      data.direction === 'left' ||
      data.direction === 'right'
    ) {
      player.update(true, data.direction);
    }
  });

  network.on('ERROR', (data) => {
    console.error('Erreur renvoyée par le serveur', data);
  });

  await network.waitUntilOpen();
  network.send('JOIN_LOBBY');

  let lastMoveAt = 0;
  app.ticker.add(() => {
    const direction = getPressedDirection(input);
    const now = performance.now();
    if (
      direction &&
      gameStarted &&
      network.isConnected &&
      now - lastMoveAt >= MOVE_INTERVAL_MS
    ) {
      network.send('MOVE', { direction });
      lastMoveAt = now;
    }

    const localPlayer = localPlayerId
      ? players.get(localPlayerId)
      : undefined;
    localPlayer?.update(direction !== undefined, direction);
    hud?.updateTime(Math.floor(app.ticker.lastTime / 1000));
  });
}

void main().catch((error: unknown) => {
  console.error('[game] Initialisation impossible :', error);
});
