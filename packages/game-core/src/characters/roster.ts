import type { CharacterId, ElementType, FighterPhysicsConfig } from "@elemental-clash/shared";
import { DEFAULT_FIGHTER_PHYSICS } from "@elemental-clash/shared";

export type { CharacterId };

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
  readonly perkSummary: string;
  readonly specialName: string;
  readonly specialDescription: string;
  readonly specialEnergyCost: number;
  readonly ultimateName: string;
  readonly ultimateDescription: string;
  readonly ultimateEnergyCost: number;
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
    perkSummary: "+8% attack damage on all strikes",
    specialName: "Flame Surge",
    specialDescription: "Fast fireball projectile (15 DMG) for long-range zoning.",
    specialEnergyCost: 20,
    ultimateName: "Inferno Nova",
    ultimateDescription: "Massive flame eruption (34 DMG) engulfing close-to-mid range.",
    ultimateEnergyCost: 100,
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
    perkSummary: "+15% faster energy gain on combat actions",
    specialName: "Tidal Whip",
    specialDescription: "Sweeping mid-range water lash (14 DMG) with extended reach.",
    specialEnergyCost: 20,
    ultimateName: "Abyssal Tidal Wave",
    ultimateDescription: "Arena-wide surging wave (33 DMG) that crushes enemy projectiles.",
    ultimateEnergyCost: 100,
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
    perkSummary: "118 max HP & +16% heavier knockback",
    specialName: "Boulder Toss",
    specialDescription: "Heavy jagged boulder projectile (17 DMG) with crushing knockback.",
    specialEnergyCost: 20,
    ultimateName: "Tectonic Earthquake",
    ultimateDescription: "Wide seismic ground shockwave (36 DMG) across mid-to-long range.",
    ultimateEnergyCost: 100,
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
    perkSummary: "Fastest speed, highest jump & +10% energy gain",
    specialName: "Gale Dash",
    specialDescription: "Rapid 8-frame lunging wind strike (13 DMG) to close distance fast.",
    specialEnergyCost: 20,
    ultimateName: "Tempest Cyclone",
    ultimateDescription: "Towering forward tornado (32 DMG) catching grounded & airborne foes.",
    ultimateEnergyCost: 100,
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
