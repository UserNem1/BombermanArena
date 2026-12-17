/**
 * Point d'entrée du renderer : démarrage de l'application et câblage.
 *
 * Initialise PixiJS, crée les écrans (menu principal, salle d'attente, options et
 * leurs sous-écrans), applique les réglages persistés et relie le lobby au modèle.
 * L'interface est dessinée dans un espace de conception de 1280x720, mis à l'échelle
 * et centré pour s'adapter à la fenêtre ; le fond uni est celui du canvas.
 *
 * Ce fichier ne contient que ce qui est propre à l'application : le reste vit
 * dans des modules testables (`design`, `screens`, `components`, `lobby`,
 * `previews`).
 */

import { Application, Assets, Container, Texture } from 'pixi.js';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from './design.js';
import { Menu } from './screens/Menu.js';
import { WaitingMenu } from './screens/WaitingMenu.js';
import { Options } from './screens/Options.js';
import {
  applyDisplaySettings,
  browserDisplay,
  DisplaySettings,
  screenResolutions,
} from './screens/DisplaySettings.js';
import { SoundSettings } from './screens/SoundSettings.js';
import { ControlsSettings } from './screens/ControlsSettings.js';
import { loadSettings } from '../settings.js';
import { AnimationPersonnageMenu } from './AnimationPersonnageMenu.js';
import { Navigation } from './Navigation.js';
import { CHARACTERS } from './lobby/characters.js';
import { LobbyBus } from './lobby/LobbyBus.js';
import { LobbyClient } from './lobby/LobbyClient.js';
import { NetworkManager } from '../core/NetworkManager.js';
import { CharacterPreviews } from './previews.js';

const SERVER_URL = 'ws://localhost:8080';

/** Application PixiJS : contient le renderer, le stage et la boucle de rendu. */
const app = new Application();

/**
 * Initialise l'application PixiJS.
 *
 * - `resizeTo: window` : le canvas s'adapte à la taille de la fenêtre.
 * - `autoDensity` / `resolution` : rendu net sur les écrans HiDPI.
 * - `background` : fond uni du menu.
 */
await app.init({
  resizeTo: window,
  preference: 'webgl',
  autoDensity: true,
  resolution: window.devicePixelRatio || 1,
  antialias: true,
  background: '#140f2e',
});

// Insère le canvas créé par PixiJS dans la page HTML.
document.body.appendChild(app.canvas);

// Réglages persistés (localStorage), appliqués dès le démarrage : la
// résolution et le mode plein écran sont ainsi respectés sans passer par
// l'écran des options.
const settings = loadSettings();
const availableResolutions = screenResolutions();
applyDisplaySettings(settings, browserDisplay, availableResolutions);

// Fond du menu (image 1920x1080). Un échec de chargement ne doit pas
// casser l'écran : on journalise et Menu retombe sur la grille par défaut.
let background: Texture | null = null;
try {
  const loadedBackground = await Assets.load(
    'public/assets/menu-background.png',
  );
  loadedBackground.source.scaleMode = 'nearest';
  background = loadedBackground;
} catch (error) {
  console.error('[renderer] chargement du fond du menu impossible :', error);
}

// Aperçus des personnages (première pose de chaque planche) : l'écran
// d'attente demande une image par joueur à cette fabrique.
const previews = new CharacterPreviews();
const getPreview: (characterId: string, height?: number) => import('pixi.js').Sprite | null = (
  characterId,
  height,
) => previews.get(characterId, height);

// Salle d'attente : le bus d'événements joue les intermédiaires entre le
// serveur (réel ou simulé) et l'écran.
const lobby = new LobbyBus();
let lobbyClient: LobbyClient | undefined;

// Écrans créés à l'avance, puis un seul est monté sur la scène à la fois.
const menu = new Menu(background ?? undefined, showWaiting, showOptions);
const waiting = new WaitingMenu(
  showMenu,
  toggleReady,
  cycleCharacter,
  '',
  getPreview,
  selectMap,
  startGame,
);
const options = new Options({
  onDisplay: showDisplay,
  onSound: showSound,
  onControls: showControls,
  onBack: showMenu,
});
const display = new DisplaySettings({
  settings,
  env: browserDisplay,
  onBack: showOptions,
  resolutions: availableResolutions,
});
const sound = new SoundSettings({ settings, onBack: showOptions });
const controls = new ControlsSettings({ settings, onBack: showOptions });

lobby.on((players) => {
  waiting.setPlayers(players);
  waiting.setMapId(lobby.mapId);
});
void previews.load().then(() => waiting.setPlayers(lobby.players));

/** Écran actuellement affiché. */
let current: Container = menu;
app.stage.addChild(current);

/** Navigation clavier, créée après les écrans (voir plus bas). */
let navigation: Navigation | null = null;

/**
 * Remplace l'écran affiché : démonte l'ancien et monte le nouveau.
 */
const showScreen = (next: Container): void => {
  app.stage.removeChild(current);
  current = next;
  app.stage.addChild(current);
  navigation?.reset();
  layout();
};

/** Bascule vers la salle d'attente (bouton JOUER) et rejoint le lobby. */
function showWaiting(): void {
  showScreen(waiting);
  void lobbyClient?.connect().catch((error: unknown) => {
    waiting.setConnectionError(
      error instanceof Error ? error.message : 'serveur indisponible',
    );
    console.error('[renderer] Connexion au lobby impossible :', error);
  });
}

/** Bascule vers la page des options. */
function showOptions(): void {
  showScreen(options);
}

/** Bascule vers les réglages d'affichage. */
function showDisplay(): void {
  showScreen(display);
}

/** Bascule vers les réglages sonores. */
function showSound(): void {
  showScreen(sound);
}

/** Bascule vers les réglages de commandes. */
function showControls(): void {
  showScreen(controls);
}

/** Bascule vers le menu principal. */
function showMenu(): void {
  showScreen(menu);
}

/** Bascule l'état prêt du joueur local dans le bus. */
function toggleReady(): void {
  const self = lobby.players.find((p) => p.id === lobbyClient?.selfId);
  lobbyClient?.setReady(!self?.ready);
}

/**
 * Change le personnage du joueur local vers le premier personnage libre
 * après le sien dans le catalogue (un joueur par personnage). Sans libre, il
 * garde son personnage.
 */
function cycleCharacter(): void {
  const player = lobby.players.find((p) => p.id === lobbyClient?.selfId);
  if (!player || CHARACTERS.length === 0) return;

  const taken = new Set(lobby.players.map((p) => p.characterId));
  const start = CHARACTERS.findIndex((c) => c.id === player!.characterId);
  for (let step = 1; step <= CHARACTERS.length; step++) {
    const n = (<any>CHARACTERS)[(start + step + CHARACTERS.length) % CHARACTERS.length];
    if (!taken.has(n?.id)) {
      lobbyClient?.setCharacter(n!.id!);
      return;
    }
  }
}

/** Sélectionne la carte minimale prise en charge par le frontend. */
function selectMap(mapId: string): void {
  lobbyClient?.selectMap(mapId);
}

/** Lance la partie uniquement lorsque l'écran confirme les conditions. */
function startGame(): void {
  if (waiting.canStart) {
    lobbyClient?.startGame();
  }
}

const network = new NetworkManager(SERVER_URL);
lobbyClient = new LobbyClient(lobby, network, {
  storage: sessionStorage,
  onJoined: (playerId) => waiting.setSelfId(playerId),
  onError: (message) => waiting.setConnectionError(message),
  onInGame: () => {
    window.location.href = 'game.html';
  },
});

// La boucle de rendu fait avancer la démonstration à chaque image. On
// mesure le vrai temps écoulé (performance.now) plutôt que le delta du
// ticker, pour une vitesse identique quel que soit le rafraîchissement.
// La démo ne s'anime que tant que le menu est affiché.
let lastTime = performance.now();
app.ticker.add(() => {
  const now = performance.now();
  if (menu.parent) {
    lastTime = now;
  }
});

// Met l'interface à l'échelle et la centre dans la fenêtre.
/**
 * On calcule le plus petit facteur d'échelle qui fait tenir tout l'espace
 * de conception (1280x720) dans la fenêtre, puis on décale l'écran courant
 * pour le centrer. L'interface reste ainsi complète et proportionnée,
 * quelle que soit la résolution ou le format de la fenêtre.
 */
const layout = (): void => {
  const { width, height } = app.screen;
  const scale = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
  current.scale.set(scale);
  current.position.set(
    (width - DESIGN_WIDTH * scale) / 2,
    (height - DESIGN_HEIGHT * scale) / 2,
  );
};

// Recalcule la disposition à chaque redimensionnement, puis une fois au départ.
app.renderer.on('resize', layout);
layout();

// Navigation clavier : Tab/Entrée pilotent les boutons de l'écran affiché.
navigation = new Navigation(app, () => current);