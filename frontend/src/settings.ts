/**
 * Réglages du jeu et leur persistance.
 *
 * Les réglages sont stockés en frontal dans le `localStorage` du renderer :
 * aucune donnée ne part sur le réseau, aucune clé backend n'est nécessaire.
 * La structure est versionnée (`SETTINGS_STORAGE_KEY`) : si le format
 * change, une version différente invalide simplement les anciennes valeurs.
 *
 * Toute valeur relue depuis le disque passe par `normalizeSettings`, qui
 * ignore ce qu'il ne connaît pas et remet le reste dans ses bornes : un
 * réglage corrompu ou un champ abandonné par une version antérieure ne
 * peuvent pas casser le lancement du jeu.
 */

import { CONTROL_DEFINITIONS, DEFAULT_CONTROLS, type ControlBindings } from './controls.js';

/** Résolution de fenêtre proposée dans les options d'affichage. */
export interface Resolution {
  /** Identifiant persisté ('1280x720'). */
  readonly id: string;
  /** Largeur en pixels. */
  readonly width: number;
  /** Hauteur en pixels. */
  readonly height: number;
  /** Libellé affiché sur le bouton. */
  readonly label: string;
}

/** Résolution par défaut, utilisée quand aucune n'a été enregistrée. */
const RESOLUTION_1280: Resolution = {
  id: '1280x720',
  width: 1280,
  height: 720,
  label: '1280 x 720',
};

/** Résolutions proposées, de la plus petite à la plus grande (16:9). */
export const RESOLUTIONS: readonly Resolution[] = [
  { id: '960x540', width: 960, height: 540, label: '960 x 540' },
  { id: '1024x576', width: 1024, height: 576, label: '1024 x 576' },
  { id: '1152x648', width: 1152, height: 648, label: '1152 x 648' },
  RESOLUTION_1280,
  { id: '1600x900', width: 1600, height: 900, label: '1600 x 900' },
  { id: '1920x1080', width: 1920, height: 1080, label: '1920 x 1080' },
];

/** Résolution de repli (première de la liste). */
export const DEFAULT_RESOLUTION: Resolution = RESOLUTION_1280;

/** Marge (px) laissée à l'encadrement de la fenêtre (bordures + titre). */
const WINDOW_FRAME_WIDTH = 32;
const WINDOW_FRAME_HEIGHT = 80;

/**
 * Renvoie les résolutions du catalogue qui tiennent sur un écran donné.
 *
 * La comparaison inclut une marge pour l'encadrement de la fenêtre : une
 * résolution de contenu 1280x720 occupe environ 1295x784 à l'écran. On garde
 * toujours au moins la plus petite résolution, même sur un écran plus petit
 * qu'elle : le rendu PixiJS s'adapte de toute façon à la taille disponible.
 *
 * @param screenWidth  Largeur disponible de l'écran, en pixels.
 * @param screenHeight Hauteur disponible de l'écran, en pixels.
 */
export function resolutionsForScreen(
  screenWidth: number,
  screenHeight: number,
): readonly Resolution[] {
  if (!Number.isFinite(screenWidth) || !Number.isFinite(screenHeight)) {
    return RESOLUTIONS;
  }

  const fitting = RESOLUTIONS.filter(
    (resolution) =>
      resolution.width + WINDOW_FRAME_WIDTH <= screenWidth &&
      resolution.height + WINDOW_FRAME_HEIGHT <= screenHeight,
  );
  const smallest = RESOLUTIONS[0];
  return fitting.length > 0 ? fitting : smallest ? [smallest] : [];
}

/** Clé d'entrée du `localStorage`. */
export const SETTINGS_STORAGE_KEY = 'bomberman.settings.v1';

/** Réglages de la catégorie « Affichage ». */
export interface DisplaySettings {
  /** Identifiant de la résolution choisie (`RESOLUTIONS[].id`). */
  resolution: string;
  /** True si le jeu doit être affiché en plein écran. */
  fullscreen: boolean;
}

/** Réglages de la catégorie « Sons ». */
export interface SoundSettings {
  /** Volume de la musique, de 0 à 1. */
  music: number;
  /** Volume des bruitages, de 0 à 1. */
  sfx: number;
}

/** Ensemble complet des réglages. */
export interface Settings {
  display: DisplaySettings;
  sound: SoundSettings;
  controls: ControlBindings;
}

/** Valeurs de départ, utilisées quand rien n'a encore été enregistré. */
export const DEFAULT_SETTINGS: Settings = {
  display: { resolution: DEFAULT_RESOLUTION.id, fullscreen: false },
  sound: { music: 1, sfx: 1 },
  controls: { ...DEFAULT_CONTROLS },
};

/** Stockage minimal sur lequel on peut écrire (localStorage ou faux disque). */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Copie profonde des réglages, pour ne jamais modifier une table partagée. */
export function cloneSettings(settings: Settings): Settings {
  return {
    display: { ...settings.display },
    sound: { ...settings.sound },
    controls: { ...settings.controls },
  };
}

/** Renvoie la résolution d'identifiant `id`, si elle fait partie des choix. */
export function findResolution(id: string): Resolution | undefined {
  return RESOLUTIONS.find((resolution) => resolution.id === id);
}

/**
 * Renvoie l'identifiant de la résolution suivante, en revenant au début
 * après la dernière. Un identifiant inconnu redémarre depuis la première.
 *
 * @param id          Identifiant de la résolution courante.
 * @param resolutions Liste parcourue (par défaut le catalogue complet).
 */
export function nextResolutionId(
  id: string,
  resolutions: readonly Resolution[] = RESOLUTIONS,
): string {
  if (resolutions.length === 0) return DEFAULT_RESOLUTION.id;
  const index = resolutions.findIndex((resolution) => resolution.id === id);
  const next =
    index < 0 ? resolutions[0] : resolutions[(index + 1) % resolutions.length];
  return (next ?? DEFAULT_RESOLUTION).id;
}

/** Renvoie un objet de type record si `value` en est un, sinon undefined. */
function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

/** Ramène une valeur dans [0, 1] ; toute autre chose vaut `fallback`. */
function toRatio(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

/**
 * Valide une table de réglages relue (JSON) et complète ce qui manque.
 *
 * @param raw Valeur déserialisée, de n'importe quelle forme.
 * @returns Des réglages toujours utilisables : chaque champ inconnu ou
 *          invalide est remplacé par sa valeur par défaut.
 */
export function normalizeSettings(raw: unknown): Settings {
  const data = asRecord(raw) ?? {};
  const display = asRecord(data.display) ?? {};
  const sound = asRecord(data.sound) ?? {};
  const controls = asRecord(data.controls) ?? {};

  const resolution =
    typeof display.resolution === 'string' &&
    findResolution(display.resolution) !== undefined
      ? display.resolution
      : DEFAULT_SETTINGS.display.resolution;

  const controlBindings = {} as ControlBindings;
  for (const definition of CONTROL_DEFINITIONS) {
    const stored = controls[definition.id];
    controlBindings[definition.id] =
      typeof stored === 'string' && stored.length > 0
        ? stored
        : DEFAULT_CONTROLS[definition.id];
  }

  return {
    display: {
      resolution,
      fullscreen:
        typeof display.fullscreen === 'boolean'
          ? display.fullscreen
          : DEFAULT_SETTINGS.display.fullscreen,
    },
    sound: {
      music: toRatio(sound.music, DEFAULT_SETTINGS.sound.music),
      sfx: toRatio(sound.sfx, DEFAULT_SETTINGS.sound.sfx),
    },
    controls: controlBindings,
  };
}

/**
 * Repère le `localStorage` du renderer.
 *
 * On ne touche jamais à `window` à l'importation du module (sinon les tests
 * Node échoueraient), et le stockage peut être indisponible (navigation
 * privée, quotas) : dans ce cas, les réglages valent simplement défaut.
 */
function defaultStorage(): SettingsStorage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage as SettingsStorage;
  } catch {
    return null;
  }
}

/**
 * Lit les réglages persistés.
 *
 * @param storage Stockage à lire ; par défaut le `localStorage` du renderer.
 * @returns Les réglages normalisés, ou leurs valeurs par défaut si rien
 *          n'est enregistré ou si le stockage est illisible.
 */
export function loadSettings(storage?: SettingsStorage | null): Settings {
  const target = storage === undefined ? defaultStorage() : storage;
  if (!target) return cloneSettings(DEFAULT_SETTINGS);
  try {
    const stored = target.getItem(SETTINGS_STORAGE_KEY);
    if (stored === null) return cloneSettings(DEFAULT_SETTINGS);
    return normalizeSettings(JSON.parse(stored));
  } catch {
    return cloneSettings(DEFAULT_SETTINGS);
  }
}

/**
 * Enregistre les réglages.
 *
 * @param settings Réglages à écrire (jamais modifiés).
 * @param storage  Stockage cible ; par défaut le `localStorage` du renderer.
 * @returns True si les réglages ont bien été écrits.
 */
export function saveSettings(
  settings: Settings,
  storage?: SettingsStorage | null,
): boolean {
  const target = storage === undefined ? defaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
