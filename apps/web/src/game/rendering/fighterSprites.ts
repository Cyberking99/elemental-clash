import type { CharacterId } from "@elemental-clash/game-core";

export interface SpriteClipSpec {
  readonly start: number;
  readonly end: number;
  readonly fps: number;
  readonly repeat: number;
}

export interface FighterSpriteManifest {
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly originX: number;
  readonly originY: number;
  readonly displayScale: number;
  readonly clips: Record<
    "idle" | "walk" | "jump" | "light" | "heavy" | "special" | "block" | "hit" | "ko",
    SpriteClipSpec
  >;
}

/**
 * Characters with baked 2.5D sprite sheets & portraits in public/assets/characters/<id>/.
 * Characters not listed here automatically fall back to procedural 2.5D silhouettes.
 */
export const BAKED_FIGHTER_SPRITES: Partial<Record<CharacterId, FighterSpriteManifest>> = {
  kael: {
    frameWidth: 256,
    frameHeight: 256,
    originX: 0.5,
    originY: 0.895,
    displayScale: 1.52,
    clips: {
      idle: { start: 0, end: 5, fps: 8, repeat: -1 },
      walk: { start: 6, end: 11, fps: 11, repeat: -1 },
      jump: { start: 12, end: 17, fps: 10, repeat: 0 },
      light: { start: 18, end: 22, fps: 16, repeat: 0 },
      heavy: { start: 23, end: 28, fps: 13, repeat: 0 },
      special: { start: 29, end: 34, fps: 13, repeat: 0 },
      block: { start: 35, end: 38, fps: 10, repeat: 0 },
      hit: { start: 39, end: 42, fps: 12, repeat: 0 },
      ko: { start: 43, end: 48, fps: 10, repeat: 0 },
    },
  },
  mira: {
    frameWidth: 256,
    frameHeight: 256,
    originX: 0.5,
    originY: 0.895,
    displayScale: 1.48,
    clips: {
      idle: { start: 0, end: 5, fps: 8, repeat: -1 },
      walk: { start: 6, end: 11, fps: 11, repeat: -1 },
      jump: { start: 12, end: 17, fps: 10, repeat: 0 },
      light: { start: 18, end: 22, fps: 16, repeat: 0 },
      heavy: { start: 23, end: 28, fps: 13, repeat: 0 },
      special: { start: 29, end: 34, fps: 13, repeat: 0 },
      block: { start: 35, end: 38, fps: 10, repeat: 0 },
      hit: { start: 39, end: 42, fps: 12, repeat: 0 },
      ko: { start: 43, end: 48, fps: 10, repeat: 0 },
    },
  },
  doran: {
    frameWidth: 256,
    frameHeight: 256,
    originX: 0.5,
    originY: 0.895,
    displayScale: 1.62,
    clips: {
      idle: { start: 0, end: 5, fps: 8, repeat: -1 },
      walk: { start: 6, end: 11, fps: 10, repeat: -1 },
      jump: { start: 12, end: 17, fps: 10, repeat: 0 },
      light: { start: 18, end: 22, fps: 15, repeat: 0 },
      heavy: { start: 23, end: 28, fps: 12, repeat: 0 },
      special: { start: 29, end: 34, fps: 12, repeat: 0 },
      block: { start: 35, end: 38, fps: 10, repeat: 0 },
      hit: { start: 39, end: 42, fps: 12, repeat: 0 },
      ko: { start: 43, end: 48, fps: 10, repeat: 0 },
    },
  },
  aeris: {
    frameWidth: 256,
    frameHeight: 256,
    originX: 0.5,
    originY: 0.895,
    displayScale: 1.46,
    clips: {
      idle: { start: 0, end: 5, fps: 9, repeat: -1 },
      walk: { start: 6, end: 11, fps: 12, repeat: -1 },
      jump: { start: 12, end: 17, fps: 11, repeat: 0 },
      light: { start: 18, end: 22, fps: 17, repeat: 0 },
      heavy: { start: 23, end: 28, fps: 14, repeat: 0 },
      special: { start: 29, end: 34, fps: 14, repeat: 0 },
      block: { start: 35, end: 38, fps: 11, repeat: 0 },
      hit: { start: 39, end: 42, fps: 12, repeat: 0 },
      ko: { start: 43, end: 48, fps: 10, repeat: 0 },
    },
  },
};

export function getFighterTextureKey(characterId: CharacterId): string {
  return `fighter-${characterId}`;
}

export function getFighterAnimKey(
  characterId: CharacterId,
  clip: keyof FighterSpriteManifest["clips"],
): string {
  return `fighter-${characterId}-${clip}`;
}

export function getFighterPortraitUrl(characterId: CharacterId): string | null {
  return BAKED_FIGHTER_SPRITES[characterId]
    ? `./assets/characters/${characterId}/portrait.webp`
    : null;
}
