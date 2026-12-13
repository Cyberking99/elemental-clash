import type { ElementType, FighterPhysicsConfig } from "@elemental-clash/shared";
import { DEFAULT_FIGHTER_PHYSICS } from "@elemental-clash/shared";

export type CharacterId = "kael" | "mira" | "doran" | "aeris";

export interface CharacterStats {
  readonly maxHealth: number;
  readonly moveSpeed: number;
  readonly jumpVelocity: number;
  readonly damageMultiplier: number;
  readonly knockbackMultiplier: number;
  readonly energyGainMultiplier: number;
  readonly standingWidth: number;
  readonly standingHeight: number;
  readonly crouchingHeight: number;
}

export interface CharacterDefinition {
  readonly id: CharacterId;
  readonly name: string;
  readonly title: string;
  readonly element: ElementType;
  readonly archetype: string;
  readonly description: string;
  readonly specialName: string;
  readonly ultimateName: string;
  readonly ratings: {
    readonly power: number; // 1-5 display rating
    readonly speed: number;
    readonly defense: number;
  };
  readonly stats: CharacterStats;
}

export const CHARACTER_ROSTER: Record<CharacterId, CharacterDefinition> = {
  kael: {
    id: "kael",
    name: "Kael",
    title: "The Inferno",
    element: "fire",
    archetype: "Aggressive Pressure",
    description: "Relentless flame martial artist with high offensive pressure and fireball zoning.",
    specialName: "Flame Surge",
    ultimateName: "Inferno Nova",
    ratings: { power: 5, speed: 4, defense: 3 },
    stats: {
      maxHealth: 100,
      moveSpeed: 550,
      jumpVelocity: DEFAULT_FIGHTER_PHYSICS.jumpVelocity,
      damageMultiplier: 1.08,
      knockbackMultiplier: 1.0,
      energyGainMultiplier: 1.0,
      standingWidth: DEFAULT_FIGHTER_PHYSICS.standingWidth,
      standingHeight: DEFAULT_FIGHTER_PHYSICS.standingHeight,
      crouchingHeight: DEFAULT_FIGHTER_PHYSICS.crouchingHeight,
    },
  },
  mira: {
    id: "mira",
    name: "Mira",
    title: "The Tide",
    element: "water",
    archetype: "Fluid Counter & Control",
    description: "Adaptive tide warrior with sweeping mid-range reach and faster energy flow.",
    specialName: "Tidal Whip",
    ultimateName: "Abyssal Tidal Wave",
    ratings: { power: 3, speed: 4, defense: 4 },
    stats: {
      maxHealth: 100,
      moveSpeed: 540,
      jumpVelocity: DEFAULT_FIGHTER_PHYSICS.jumpVelocity,
      damageMultiplier: 1.0,
      knockbackMultiplier: 1.0,
      energyGainMultiplier: 1.15,
      standingWidth: DEFAULT_FIGHTER_PHYSICS.standingWidth,
      standingHeight: DEFAULT_FIGHTER_PHYSICS.standingHeight,
      crouchingHeight: DEFAULT_FIGHTER_PHYSICS.crouchingHeight,
    },
  },
  doran: {
    id: "doran",
    name: "Doran",
    title: "The Mountain",
    element: "earth",
    archetype: "Heavy Bruiser",
    description: "Unshakeable stone guardian boasting high vitality, crushing knockback, and boulder projectiles.",
    specialName: "Boulder Toss",
    ultimateName: "Tectonic Earthquake",
    ratings: { power: 5, speed: 2, defense: 5 },
    stats: {
      maxHealth: 118,
      moveSpeed: 465,
      jumpVelocity: 1240,
      damageMultiplier: 1.06,
      knockbackMultiplier: 1.16,
      energyGainMultiplier: 0.95,
      standingWidth: 122,
      standingHeight: 234,
      crouchingHeight: 156,
    },
  },
  aeris: {
    id: "aeris",
    name: "Aeris",
    title: "The Tempest",
    element: "air",
    archetype: "Agile Rushdown",
    description: "Razor-fast wind acrobat with superior mobility, lofty jumps, and lunging Gale Dash strikes.",
    specialName: "Gale Dash",
    ultimateName: "Tempest Cyclone",
    ratings: { power: 3, speed: 5, defense: 2 },
    stats: {
      maxHealth: 90,
      moveSpeed: 645,
      jumpVelocity: 1410,
      damageMultiplier: 0.94,
      knockbackMultiplier: 0.95,
      energyGainMultiplier: 1.1,
      standingWidth: 98,
      standingHeight: 214,
      crouchingHeight: 140,
    },
  },
};

export const CHARACTER_LIST: readonly CharacterDefinition[] = [
  CHARACTER_ROSTER.kael,
  CHARACTER_ROSTER.mira,
  CHARACTER_ROSTER.doran,
  CHARACTER_ROSTER.aeris,
];

export function getCharacterDefinition(id: CharacterId): CharacterDefinition {
  return CHARACTER_ROSTER[id];
}

export function getFighterPhysicsForCharacter(
  characterId: CharacterId,
  base: FighterPhysicsConfig = DEFAULT_FIGHTER_PHYSICS,
): FighterPhysicsConfig {
  const { stats } = getCharacterDefinition(characterId);
  return {
    ...base,
    moveSpeed: stats.moveSpeed,
    jumpVelocity: stats.jumpVelocity,
    standingWidth: stats.standingWidth,
    standingHeight: stats.standingHeight,
    crouchingHeight: stats.crouchingHeight,
  };
}
