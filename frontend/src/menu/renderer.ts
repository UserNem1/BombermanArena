/**
 * Point d'entrée du renderer : démarrage de l'application et câblage.
 *
 * Initialise PixiJS, affiche le menu principal et envoie directement vers
 * `game.html` lorsque le joueur choisit JOUER. L'interface du menu est
 * dessinée dans un espace de conception de 1280x720, mis à l'échelle et
 * centrée pour s'adapter à la fenêtre.
 *
 * Ce fichier ne contient que ce qui est propre à l'application : le reste vit
 * dans des modules testables (`design`, `screens`, `components`).
 */

import { Application, Assets, Container, Texture } from 'pixi.js';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from './design.js';
import { Menu } from './screens/Menu.js';
import { AnimationPersonnageMenu } from './AnimationPersonnageMenu.js';
import { gameMusic } from '../audio/GameMusic.js';

/** Application PixiJS : contient le renderer, le stage et la boucle de rendu. */
const app = new Application();

/**
 * Initialise l'application PixiJS.
 *
 * - `resizeTo: window` : le canvas s'adapte à la taille de la fenêtre.
 * - `autoDensity` / `resolution` : rendu net sur les écrans HiDPI.
 * - `background` : fond neutre derrière l'image du menu.
 */
await app.init({
  resizeTo: window,
  autoDensity: true,
  resolution: window.devicePixelRatio || 1,
  antialias: true,
  background: '#000000',
});

// Insère le canvas créé par PixiJS dans la page HTML.
document.body.appendChild(app.canvas);

// La musique du menu joue sur tous les écrans hors partie (menu, options,
// salle d'attente). Le directeur musical prend le relais quand la partie
// démarre, selon le nombre de joueurs encore en jeu.
gameMusic.showMenu();

// Fond du menu (image 1920x1080). Un échec de chargement ne doit pas
// casser l'écran : on journalise et le canvas garde son fond neutre.
// Le fichier est sous `public/assets` : Electron charge `index.html`
// directement depuis `frontend/`, donc le chemin doit inclure `public/`.
let background: Texture | null = null;
try {
  background = await Assets.load('public/assets/menu-background.png');
} catch (error) {
  console.error('[renderer] chargement du fond du menu impossible :', error);
}

// Le bouton JOUER ouvre le jeu directement, sans passer par le lobby.
const menu = new Menu(background ?? undefined, startGame);
app.stage.addChild(menu);

function startGame(): void {
  window.location.href = './game.html';
}

// Démonstration animée (test) : le personnage traverse l'écran, saute
// puis disparaît, en boucle. La taille se règle dans
// AnimationPersonnageMenu.ts (DISPLAY_HEIGHT).
//
// Le personnage est placé DANS le fond, dans le repère de l'image
// (1920x1080) : quand la fenêtre change de taille, il reste ainsi à la
// même position par rapport aux murs du décor. Sans fond, il reste dans
// l'espace de conception (1280x720), sous le texte.
// Un échec de chargement ne doit pas casser le menu entier : on
// journalise l'erreur et on continue sans la démo.
let demo: AnimationPersonnageMenu | null = null;
try {
  demo = await AnimationPersonnageMenu.load('public/assets/spriteBombermanNormal.png');

  if (background) {
    const charWrapper = new Container();
    charWrapper.scale.set(
      background.width / DESIGN_WIDTH,
      background.height / DESIGN_HEIGHT,
    );
    // Le fond a une ancre au centre : on ramène le personnage dans le
    // coin haut-gauche de l'image.
    charWrapper.position.set(-background.width / 2, -background.height / 2);
    charWrapper.addChild(demo);
    menu.addToBackdrop(charWrapper);
  } else {
    menu.addChildAt(demo, 1);
  }
} catch (error) {
  console.error('[renderer] chargement du perso impossible :', error);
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

/**
 * Met l'interface à l'échelle et la centre dans la fenêtre.
 *
 * On calcule le plus grand facteur d'échelle qui remplit toute la fenêtre
 * avec l'espace de conception (1280x720). Le menu entier — fond, personnage,
 * titre et boutons — est ainsi agrandi et recadré de la même façon : plus
 * de bandes noires, et tous les éléments restent alignés les uns avec les
 * autres. Le centrage peut sortir légèrement de l'écran sur un format très
 * différent de 16:9, mais le contenu important reste au centre.
 */
const layout = (): void => {
  const { width, height } = app.screen;
  const scale = Math.max(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
  const offsetX = (width - DESIGN_WIDTH * scale) / 2;
  const offsetY = (height - DESIGN_HEIGHT * scale) / 2;
  menu.scale.set(scale);
  menu.position.set(offsetX, offsetY);

  // Le fond couvre toute la fenêtre, sans bandes noires. La zone est
  // exprimée dans le repère du menu et déborde donc de l'espace de
  // conception quand le format n'est pas 16:9 : l'image est recadrée
  // centrée. Le personnage, qui vit dans le repère du fond, garde la même
  // position par rapport aux murs du décor.
  menu.coverBackdrop(
    -offsetX / scale,
    -offsetY / scale,
    width / scale,
    height / scale,
  );
};

// Recalcule la disposition à chaque redimensionnement, puis une fois au départ.
app.renderer.on('resize', layout);
layout();