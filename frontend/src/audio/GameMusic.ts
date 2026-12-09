/**
 * Directeur musical du client.
 *
 * Une seule piste joue à la fois :
 * - hors partie (menu, options, salle d'attente) : `music_menu.ogg` ;
 * - en partie avec 3 ou 4 joueurs encore en jeu : `music_fight.ogg` ;
 * - en partie quand il ne reste que 2 joueurs : `music_1vs1.ogg`.
 *
 * Le choix de la piste est une fonction pure (`musicFor`) : on peut tester les
 * règles sans navigateur ni fichier audio. Le changement de piste passe par
 * `update()`, qui met en pause la piste précédente avant d'en lancer une autre.
 */

import { MenuMusic, type AudioFactory } from './MenuMusic.js';

/** Pistes disponibles. */
export type MusicTrack = 'menu' | 'fight' | 'duel';

/** État du jeu, tel que le voit le client. */
export type MusicState =
  | { phase: 'menu' }
  | { phase: 'game'; alivePlayers: number };

/** En dessous de 2 joueurs encore en jeu, la partie est terminée. */
export const DUEL_ALIVE_PLAYERS = 2;

/**
 * Renvoie la piste à jouer pour un état donné.
 *
 * Une partie se joue à 2, 3 ou 4 joueurs : 3/4 → combat, 2 → duel,
 * moins de 2 → partie terminée, donc retour à la musique du menu.
 */
export function musicFor(state: MusicState): MusicTrack {
  if (state.phase === 'menu' || state.alivePlayers < DUEL_ALIVE_PLAYERS) {
    return 'menu';
  }
  return state.alivePlayers === DUEL_ALIVE_PLAYERS ? 'duel' : 'fight';
}

/**
 * Fichiers audio, relatifs à la page HTML.
 *
 * Electron charge `frontend/index.html` directement : le dossier `public/`
 * n'est pas servi à la racine comme avec un serveur de développement, donc
 * le chemin doit inclure `public/` (comme les sprites du jeu).
 */
const SOURCES: Record<MusicTrack, string> = {
  menu: 'public/assets/music_menu.ogg',
  fight: 'public/assets/music_fight.ogg',
  duel: 'public/assets/music_1vs1.ogg',
};

/** Pilote les trois pistes et garantit qu'une seule joue à la fois. */
export class GameMusic {
  /** Un lecteur par piste : l'élément audio n'est créé qu'à la première lecture. */
  private readonly tracks: Record<MusicTrack, MenuMusic>;

  /** Dernier état appliqué (utile pour ignorer une mise à jour sans changement). */
  private state_: MusicState = { phase: 'menu' };

  /** Piste en cours, ou `null` avant le premier `update`. */
  private current_: MusicTrack | null = null;

  /** @param createAudio Fabrique d'éléments audio injectée dans les tests. */
  constructor(createAudio?: AudioFactory) {
    this.tracks = {
      menu: new MenuMusic(SOURCES.menu, createAudio),
      fight: new MenuMusic(SOURCES.fight, createAudio),
      duel: new MenuMusic(SOURCES.duel, createAudio),
    };
  }

  /** État courant du directeur musical. */
  get state(): MusicState {
    return this.state_;
  }

  /** Piste actuellement jouée (ou `null` avant le démarrage). */
  get track(): MusicTrack | null {
    return this.current_;
  }

  /** Applique un nouvel état ; ne touche aux lecteurs que si la piste change. */
  update(state: MusicState): void {
    const next = musicFor(state);
    if (next === this.current_) {
      this.state_ = state;
      return;
    }

    if (this.current_) {
      this.tracks[this.current_].pause();
    }
    this.current_ = next;
    this.state_ = state;
    this.tracks[next].play();
  }

  /** Rejouer la musique du menu (écrans hors partie). */
  showMenu(): void {
    this.update({ phase: 'menu' });
  }

  /** Démarre la musique de partie avec le nombre de joueurs présents. */
  startGame(alivePlayers: number): void {
    this.update({ phase: 'game', alivePlayers });
  }

  /**
   * Reflète une élimination pendant la partie. Sans effet hors partie : le
   * nombre de joueurs d'une salle d'attente ne doit pas changer la musique.
   */
  setAlivePlayers(alivePlayers: number): void {
    if (this.state_.phase !== 'game') {
      return;
    }
    this.update({ phase: 'game', alivePlayers });
  }

  /** Applique un volume identique aux trois pistes. */
  setVolume(volume: number): void {
    this.tracks.menu.setVolume(volume);
    this.tracks.fight.setVolume(volume);
    this.tracks.duel.setVolume(volume);
  }
}

/** Directeur partagé par le menu et l'écran de jeu. */
export const gameMusic = new GameMusic();
