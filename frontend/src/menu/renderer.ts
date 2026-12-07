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

import { Application, Assets, Texture } from 'pixi.js';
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

// Fond du menu (image 1920x1080). Un échec de chargement ne doit pas
// casser l'écran : on journalise et Menu retombe sur la grille par défaut.
let background: Texture | null = null;
try {
  background = await Assets.load('assets/menu-background.png');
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
// puis disparaît, en boucle. Le sprite est inséré en dessous du texte
// (index 1). La taille se règle dans AnimationPersonnageMenu.ts (DISPLAY_HEIGHT).
// Un échec de chargement ne doit pas casser le menu entier : on
// journalise l'erreur et on continue sans la démo.
let demo: AnimationPersonnageMenu | null = null;
try {
  demo = await AnimationPersonnageMenu.load('public/assets/spriteBombermanNormal.png');
  menu.addChildAt(demo, 1);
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
 * On calcule le plus petit facteur d'échelle qui fait tenir tout l'espace
 * de conception (1280x720) dans la fenêtre, puis on décale le menu courant
 * pour le centrer. L'interface reste ainsi complète et proportionnée,
 * quelle que soit la résolution ou le format de la fenêtre.
 */
const layout = (): void => {
  const { width, height } = app.screen;
  const scale = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
  menu.scale.set(scale);
  menu.position.set(
    (width - DESIGN_WIDTH * scale) / 2,
    (height - DESIGN_HEIGHT * scale) / 2,
  );
};

// Recalcule la disposition à chaque redimensionnement, puis une fois au départ.
app.renderer.on('resize', layout);
layout();