import type { ElementType } from "@elemental-clash/shared";
import type { AttackDefinition } from "../types/combat.js";

/**
 * Kael — The Inferno: launches a fast Fire projectile along the arena plane.
 */
export const FIRE_FLAME_SURGE_DEF: AttackDefinition = {
  id: "fire-flame-surge",
  name: "Flame Surge",
  type: "special",
  damage: 15,
  chipDamage: 3,
  startupFrames: 14,
  activeFrames: 6,
  recoveryFrames: 18,
  energyCost: 20,
  energyGainOnHit: 0,
  knockback: 490,
  hitstunFrames: 22,
  blockstunFrames: 14,
  hitstopFrames: 6,
  hitbox: {
    offsetX: 76,
    offsetY: 118,
    width: 68,
    height: 48,
  },
  cancelInto: [],
  projectile: {
    speed: 920,
    maxRange: 1050,
    width: 68,
    height: 48,
    spawnOffsetX: 76,
    spawnOffsetY: 118,
    element: "fire",
  },
};

/**
 * Mira — The Tide: sweeping long-reach water whip that controls mid-range space.
 */
export const WATER_TIDAL_WHIP_DEF: AttackDefinition = {
  id: "water-tidal-whip",
  name: "Tidal Whip",
  type: "special",
  damage: 14,
  chipDamage: 3,
  startupFrames: 11,
  activeFrames: 7,
  recoveryFrames: 16,
  energyCost: 20,
  energyGainOnHit: 0,
  knockback: 430,
  hitstunFrames: 24,
  blockstunFrames: 13,
  hitstopFrames: 6,
  hitbox: {
    offsetX: 138,
    offsetY: 94,
    width: 196,
    height: 78,
  },
  cancelInto: [],
};

/**
 * Doran — The Mountain: hurls a heavy jagged earth boulder with crushing knockback.
 */
export const EARTH_BOULDER_TOSS_DEF: AttackDefinition = {
  id: "earth-boulder-toss",
  name: "Boulder Toss",
  type: "special",
  damage: 17,
  chipDamage: 4,
  startupFrames: 17,
  activeFrames: 6,
  recoveryFrames: 21,
  energyCost: 20,
  energyGainOnHit: 0,
  knockback: 620,
  hitstunFrames: 26,
  blockstunFrames: 16,
  hitstopFrames: 7,
  hitbox: {
    offsetX: 84,
    offsetY: 108,
    width: 82,
    height: 72,
  },
  cancelInto: [],
  projectile: {
    speed: 740,
    maxRange: 940,
    width: 82,
    height: 72,
    spawnOffsetX: 84,
    spawnOffsetY: 108,
    element: "earth",
  },
};

/**
 * Aeris — The Tempest: rapid forward wind-burst dash strike that closes distance fast.
 */
export const AIR_GALE_DASH_DEF: AttackDefinition = {
  id: "air-gale-dash",
  name: "Gale Dash",
  type: "special",
  damage: 13,
  chipDamage: 2,
  startupFrames: 8,
  activeFrames: 9,
  recoveryFrames: 15,
  energyCost: 20,
  energyGainOnHit: 0,
  knockback: 440,
  hitstunFrames: 21,
  blockstunFrames: 11,
  hitstopFrames: 5,
  forwardLungeSpeed: 1040,
  hitbox: {
    offsetX: 74,
    offsetY: 88,
    width: 122,
    height: 92,
  },
  cancelInto: [],
};

export const ELEMENT_SPECIAL_DEFINITIONS: Partial<Record<ElementType, AttackDefinition>> = {
  fire: FIRE_FLAME_SURGE_DEF,
  water: WATER_TIDAL_WHIP_DEF,
  earth: EARTH_BOULDER_TOSS_DEF,
  air: AIR_GALE_DASH_DEF,
};
