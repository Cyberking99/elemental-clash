import type { StageId } from "@elemental-clash/shared";

export type { StageId };

export interface StagePropSpec {
  readonly textureKey: string;
  readonly assetPath: string;
  readonly scale: number;
  readonly glowOffsetY: number;
  readonly outerGlowColor: number;
  readonly innerGlowColor: number;
  readonly glowSpeed: number;
}

export interface ArenaStageDefinition {
  readonly id: StageId;
  readonly name: string;
  readonly subtitle: string;
  readonly elementsTag: string;
  readonly bgTextureKey: string;
  readonly bgAssetPath: string;
  readonly leftProp: StagePropSpec;
  readonly rightProp: StagePropSpec;
  readonly leftMoteColors: readonly number[];
  readonly rightMoteColors: readonly number[];
  readonly foregroundLeftAccent: number;
  readonly foregroundRightAccent: number;
  readonly topScrimAlpha: number;
  readonly centerRingPrimary: number;
  readonly centerRingSecondary: number;
}

export const ARENA_STAGES: Record<StageId, ArenaStageDefinition> = {
  sanctuary: {
    id: "sanctuary",
    name: "Elemental Sanctuary",
    subtitle: "Twilight Courtyard",
    elementsTag: "Fire · Water",
    bgTextureKey: "arena-sanctuary-bg",
    bgAssetPath: "./assets/arena/sanctuary-bg.webp",
    leftProp: {
      textureKey: "arena-prop-fire",
      assetPath: "./assets/arena/fire-brazier.webp",
      scale: 0.48,
      glowOffsetY: 196,
      outerGlowColor: 0xf97316,
      innerGlowColor: 0xfde047,
      glowSpeed: 5.2,
    },
    rightProp: {
      textureKey: "arena-prop-water",
      assetPath: "./assets/arena/water-pillar.webp",
      scale: 0.5,
      glowOffsetY: 188,
      outerGlowColor: 0x38bdf8,
      innerGlowColor: 0xa5f3fc,
      glowSpeed: 3.1,
    },
    leftMoteColors: [0xf97316, 0xfbbf24, 0xfef08a],
    rightMoteColors: [0x38bdf8, 0x67e8f9, 0xbae6fd],
    foregroundLeftAccent: 0xf97316,
    foregroundRightAccent: 0x38bdf8,
    topScrimAlpha: 0.28,
    centerRingPrimary: 0xfbbf24,
    centerRingSecondary: 0x38bdf8,
  },
  "sky-spire": {
    id: "sky-spire",
    name: "Sky Spire",
    subtitle: "Floating Cloud Citadel",
    elementsTag: "Earth · Air",
    bgTextureKey: "arena-sky-spire-bg",
    bgAssetPath: "./assets/arena/sky-spire-bg.webp",
    leftProp: {
      textureKey: "arena-prop-earth",
      assetPath: "./assets/arena/earth-obelisk.webp",
      scale: 0.52,
      glowOffsetY: 158,
      outerGlowColor: 0x84cc16,
      innerGlowColor: 0xd9f99d,
      glowSpeed: 2.8,
    },
    rightProp: {
      textureKey: "arena-prop-air",
      assetPath: "./assets/arena/air-totem.webp",
      scale: 0.52,
      glowOffsetY: 204,
      outerGlowColor: 0xa78bfa,
      innerGlowColor: 0xf5f3ff,
      glowSpeed: 3.8,
    },
    leftMoteColors: [0x84cc16, 0xbef264, 0xfde68a],
    rightMoteColors: [0xe2e8f0, 0xc4b5fd, 0xffffff],
    foregroundLeftAccent: 0x84cc16,
    foregroundRightAccent: 0xc4b5fd,
    topScrimAlpha: 0.22,
    centerRingPrimary: 0xa3e635,
    centerRingSecondary: 0xc4b5fd,
  },
  "volcanic-forge": {
    id: "volcanic-forge",
    name: "Volcanic Forge",
    subtitle: "Molten Obsidian Caldera",
    elementsTag: "Fire · Earth",
    bgTextureKey: "arena-volcanic-forge-bg",
    bgAssetPath: "./assets/arena/volcanic-forge-bg.webp",
    leftProp: {
      textureKey: "arena-prop-fire",
      assetPath: "./assets/arena/fire-brazier.webp",
      scale: 0.48,
      glowOffsetY: 196,
      outerGlowColor: 0xf97316,
      innerGlowColor: 0xfde047,
      glowSpeed: 5.5,
    },
    rightProp: {
      textureKey: "arena-prop-earth",
      assetPath: "./assets/arena/earth-obelisk.webp",
      scale: 0.52,
      glowOffsetY: 158,
      outerGlowColor: 0xf59e0b,
      innerGlowColor: 0xfef08a,
      glowSpeed: 3.4,
    },
    leftMoteColors: [0xf97316, 0xef4444, 0xfde047],
    rightMoteColors: [0xf59e0b, 0xfb923c, 0xfef08a],
    foregroundLeftAccent: 0xf97316,
    foregroundRightAccent: 0xf59e0b,
    topScrimAlpha: 0.26,
    centerRingPrimary: 0xf97316,
    centerRingSecondary: 0xfbbf24,
  },
};

export const ARENA_STAGE_LIST: readonly ArenaStageDefinition[] = [
  ARENA_STAGES.sanctuary,
  ARENA_STAGES["sky-spire"],
  ARENA_STAGES["volcanic-forge"],
];

export function getArenaStage(stageId: StageId): ArenaStageDefinition {
  return ARENA_STAGES[stageId] ?? ARENA_STAGES.sanctuary;
}
