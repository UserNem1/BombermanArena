/**
 * Règles et messages de la salle d'attente. Le catalogue doit rester aligné
 * sur celui du client (frontend/src/menu/lobby/characters.ts).
 */
export const CHARACTER_IDS: readonly string[] = [
  "perso-1",
  "perso-2",
  "perso-3",
  "perso-4",
  "perso-5",
  "perso-6",
];

export const MAX_NAME_LENGTH = 20;

/** Joueur tel qu'il est décrit aux clients dans `LOBBY_UPDATE`. */
export interface LobbyPlayer {
  id: string;
  name: string;
  characterId: string;
  ready: boolean;
}

/**
 * Nettoie un pseudo reçu d'un client.
 * @returns le pseudo sans espaces superflus, ou `undefined` s'il est invalide.
 */
export function parseName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = value.trim();
  return name.length > 0 && name.length <= MAX_NAME_LENGTH ? name : undefined;
}
