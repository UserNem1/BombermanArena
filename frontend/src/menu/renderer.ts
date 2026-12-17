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

import { Application, Assets, Container, Sprite, Texture } from 'pixi.js';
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
import { gameMusic } from '../audio/GameMusic.js';
import { Navigation } from './Navigation.js';
import { CHARACTERS } from './lobby/characters.js';
import { LobbyBus } from './lobby/LobbyBus.js';
import { LobbyMock } from './lobby/LobbyMock.js';
import { CharacterPreviews } from './previews.js';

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
  autoDensity: true,
  resolution: window.devicePixelRatio || 1,
  antialias: true,
  background: '#140f2e',
});

// Insère le canvas créé par PixiJS dans la page HTML.
document.body.appendChild(app.canvas);

// La musique du menu joue sur tous les écrans hors partie (menu, options,
// salle d'attente). Le directeur musical prend le relais quand la partie
// démarre, selon le nombre de joueurs encore en jeu.
gameMusic.showMenu();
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
  background = await Assets.load('./public/assets/menu-background.png');
} catch (error) {
  console.error('[renderer] chargement du fond du menu impossible :', error);
}

/**
 * Fonds des écrans qui ne sont pas le menu principal. Le menu gère le sien
 * lui-même (`Menu.coverBackdrop`) ; les écrans d'options reçoivent ici la
 * même image, placée derrière leur contenu et recadrée par `layout()`.
 */
const screenBackdrops = new Map<Container, Sprite>();
const addBackdrop = (screen: Container): void => {
  if (!background) return;
  const sprite = new Sprite(background);
  sprite.anchor.set(0.5);
  screen.addChildAt(sprite, 0);
  screenBackdrops.set(screen, sprite);
};

/** Étire le fond d'un écran pour couvrir la zone visible (repère de l'écran). */
const coverScreen = (
  screen: Container,
  x: number,
  y: number,
  width: number,
  height: number,
): void => {
  const sprite = screenBackdrops.get(screen);
  if (!sprite) return;
  const image = sprite.texture;
  const cover = Math.max(width / image.width, height / image.height);
  sprite.setSize(image.width * cover, image.height * cover);
  sprite.position.set(x + width / 2, y + height / 2);
};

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
const mock = new LobbyMock(lobby, ['LeBGdu80', 'Bread', 'Joe', 'Bob'], 900);

// Écrans créés à l'avance, puis un seul est monté sur la scène à la fois.
const menu = new Menu(background ?? undefined, showWaiting, showOptions);

// Démonstration animée : le personnage traverse l'écran, saute puis
// disparaît en boucle. Avec un fond, il est placé DANS l'image : il garde
// ainsi sa position par rapport au décor quand la fenêtre change de
// taille. Sans fond, il reste dans l'espace de conception, sous le texte.
// Un échec de chargement ne doit pas casser le menu : on journalise et
// on continue sans la démo.
let demo: AnimationPersonnageMenu | null = null;
try {
  demo = await AnimationPersonnageMenu.load('public/assets/spriteBombermanNormal.png');
  if (background) {
    const charWrapper = new Container();
    charWrapper.scale.set(
      background.width / DESIGN_WIDTH,
      background.height / DESIGN_HEIGHT,
    );
    // Le fond a son ancre au centre : on ramène le repère de conception
    // dans le coin haut-gauche de l'image.
    charWrapper.position.set(-background.width / 2, -background.height / 2);
    charWrapper.addChild(demo);
    menu.addToBackdrop(charWrapper);
  } else {
    menu.addChildAt(demo, 1);
  }
} catch (error) {
  console.error('[renderer] chargement du perso impossible :', error);
}

const waiting = new WaitingMenu(
  showMenu,
  toggleReady,
  cycleCharacter,
  mock.selfId,
  getPreview,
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

// Les écrans d'options et leurs sous-écrans partagent le fond du menu.
[options, display, sound, controls].forEach(addBackdrop);

lobby.on((players) => waiting.setPlayers(players));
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

/** Bascule vers la salle d'attente (bouton JOUER) et lance la simulation. */
function showWaiting(): void {
  showScreen(waiting);
  mock.start();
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

/** Bascule vers le menu principal et interrompt la simulation en cours. */
function showMenu(): void {
  showScreen(menu);
  mock.stop();
}

/** Bascule l'état prêt du joueur local dans le bus. */
function toggleReady(): void {
  const self = lobby.players.find((p) => p.id === mock.selfId);
  lobby.setReady(mock.selfId, !self?.ready);
}

/**
 * Change le personnage du joueur local vers le premier personnage libre
 * après le sien dans le catalogue (un joueur par personnage). Sans libre, il
 * garde son personnage.
 */
function cycleCharacter(): void {
  const player = lobby.players.find((p) => p.id === mock.selfId);
  if (!player || CHARACTERS.length === 0) return;

  const taken = new Set(lobby.players.map((p) => p.characterId));
  const start = CHARACTERS.findIndex((c) => c.id === player!.characterId);
  for (let step = 1; step <= CHARACTERS.length; step++) {
    const n = (<any>CHARACTERS)[(start + step + CHARACTERS.length) % CHARACTERS.length];
    if (!taken.has(n?.id)) {
      lobby.setCharacter(mock.selfId, n!.id!);
      return;
    }
  }
}

// La boucle de rendu fait avancer la démonstration à chaque image. On
// mesure le vrai temps écoulé (performance.now) plutôt que le delta du
// ticker, pour une vitesse identique quel que soit le rafraîchissement.
// La démo ne s'anime que tant que le menu est affiché.
let lastTime = performance.now();
app.ticker.add(() => {
  const now = performance.now();
  if (menu.parent) {
    demo?.update((now - lastTime) / 1000);
  }
  lastTime = now;
});

// Met l'interface à l'échelle et la centre dans la fenêtre.
/**
 * On calcule le plus grand facteur d'échelle qui remplit la fenêtre avec
 * l'espace de conception (1280x720), puis on centre l'écran courant. Ainsi
 * le fond, les boutons et le personnage suivent la même mise à l'échelle :
 * aucun ne continue de rétrécir alors que les autres se sont arrêtés.
 * Sur un format très éloigné du 16:9, le débordement est recadré autour
 * du centre, où se trouve l'essentiel de l'interface.
 */
const layout = (): void => {
  const { width, height } = app.screen;
  const scale = Math.max(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
  const offsetX = (width - DESIGN_WIDTH * scale) / 2;
  const offsetY = (height - DESIGN_HEIGHT * scale) / 2;
  current.scale.set(scale);
  current.position.set(offsetX, offsetY);

  // Le fond couvre toute la fenêtre : la zone visible est convertie dans
  // le repère de l'écran affiché (menu ou options).
  const area: [number, number, number, number] = [
    -offsetX / scale,
    -offsetY / scale,
    width / scale,
    height / scale,
  ];
  if (current === menu) {
    menu.coverBackdrop(...area);
  } else {
    coverScreen(current, ...area);
  }
};

// Recalcule la disposition à chaque redimensionnement, puis une fois au départ.
app.renderer.on('resize', layout);
layout();

// Navigation clavier : Tab/Entrée pilotent les boutons de l'écran affiché.
navigation = new Navigation(app, () => current);