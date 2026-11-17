import { checkWallCollision } from './core/grid.js';
import { Application, Assets, Container } from 'pixi.js';
import { InputManager } from './core/InputManager.js';
import { gridToPixel, drawBoard, GRID_WIDTH, GRID_HEIGHT, TILE_SIZE } from './core/grid.js';
import { HUD } from './ui/HUD.js';
import { Player } from './entities/Player.js';
import { NetworkManager } from './core/NetworkManager.js';
import { gameMusic } from './audio/GameMusic.js';
import { connectGameMusic } from './audio/connectGameMusic.js';

async function main() {
  // Le serveur annonce le début de la partie et les joueurs encore en jeu :
  // le directeur musical choisit la piste en conséquence (3-4 = combat,
  // 2 = 1 vs 1, hors partie = menu).
  const serverUrl = `ws://${window.location.hostname || 'localhost'}:8080`;
  const network = new NetworkManager(serverUrl);
  connectGameMusic(gameMusic, network);

  const gameWidth = GRID_WIDTH * TILE_SIZE;
  const gameHeight = GRID_HEIGHT * TILE_SIZE + 50; // +50 pour le HUD

  const app = new Application();
  await app.init({
    resizeTo: window, // le canvas suit automatiquement la taille de la fenêtre
    background: '#363b3c',
  });
  document.body.appendChild(app.canvas);

  // --- Container qui regroupe tout le contenu du jeu ---
  const gameContainer = new Container();
  app.stage.addChild(gameContainer);

  const hud = new HUD(gameWidth);
  gameContainer.addChild(hud);

  const board = drawBoard();
  board.y = 50;
  gameContainer.addChild(board);

  const spriteSheetTexture = await Assets.load('public/assets/spriteBombermanNormal.png');
  const player = new Player(spriteSheetTexture);

  player.width = TILE_SIZE;
  player.height = TILE_SIZE;

  const startPos = gridToPixel(1, 1);
  player.x = startPos.x;
  player.y = startPos.y + 50;

  gameContainer.addChild(player);

  // --- Fonction qui recalcule l'échelle et centre le jeu ---
  function resizeGame() {
    const scale = Math.min(
      window.innerWidth / gameWidth,
      window.innerHeight / gameHeight
    );

    gameContainer.scale.set(scale);
    gameContainer.x = (window.innerWidth - gameWidth * scale) / 2;
    gameContainer.y = (window.innerHeight - gameHeight * scale) / 2;
  }

  resizeGame(); // au démarrage
  window.addEventListener('resize', resizeGame); // à chaque redimensionnement

  // --- Envoyer des infos au serveur ---
  const input = new InputManager();
  let lastX = 0, lastY = 0;

  app.ticker.add(() => {
  let moved = false;
  const speed = 1;
  let direction: 'up' | 'down' | 'left' | 'right' | undefined;


  // On teste chaque axe séparément
  let newX = player.x;
  let newY = player.y;

  if (input.isPressed('ArrowUp')) { newY -= speed; direction = 'up'; }
  if (input.isPressed('ArrowDown')) { newY += speed; direction = 'down'; }
  if (input.isPressed('ArrowLeft')) { newX -= speed; direction = 'left'; }
  if (input.isPressed('ArrowRight')) { newX += speed; direction = 'right'; }

  // Déplacement horizontal, seulement si pas de collision
  if (newX !== player.x && !checkWallCollision(newX, player.y - 50, TILE_SIZE)) {
    player.x = newX;
    moved = true;
  }

  // Déplacement vertical, seulement si pas de collision
  if (newY !== player.y && !checkWallCollision(player.x, newY - 50, TILE_SIZE)) {
    player.y = newY;
    moved = true;
  }


  player.update(moved, direction);

  if (moved && (player.x !== lastX || player.y !== lastY)) {
    lastX = player.x;
    lastY = player.y;
  }

  hud.updateTime(Math.floor(app.ticker.lastTime / 1000));
});

  setTimeout(() => hud.updateKills(1), 3000);
}

main();