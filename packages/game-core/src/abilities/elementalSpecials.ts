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

export const ELEMENT_SPECIAL_DEFINITIONS: Partial<Record<ElementType, AttackDefinition>> = {
  fire: FIRE_FLAME_SURGE_DEF,
  water: WATER_TIDAL_WHIP_DEF,
};
