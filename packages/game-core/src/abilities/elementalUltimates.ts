import type { ElementType } from "@elemental-clash/shared";
import type { AttackDefinition } from "../types/combat.js";

/**
 * Kael — The Inferno: Massive forward flame eruption engulfing close-to-mid range.
 */
export const FIRE_INFERNO_NOVA_DEF: AttackDefinition = {
  id: "fire-inferno-nova",
  name: "Inferno Nova",
  type: "ultimate",
  damage: 34,
  chipDamage: 7,
  startupFrames: 22,
  activeFrames: 10,
  recoveryFrames: 24,
  energyCost: 100,
  energyGainOnHit: 0,
  knockback: 760,
  hitstunFrames: 34,
  blockstunFrames: 18,
  hitstopFrames: 12,
  hitbox: {
    offsetX: 115,
    offsetY: 18,
    width: 320,
    height: 220,
  },
  cancelInto: [],
};

/**
 * Mira — The Tide: Giant surging tidal wave sweeping across the arena floor, crushing normal projectiles.
 */
export const WATER_TIDAL_WAVE_DEF: AttackDefinition = {
  id: "water-tidal-wave",
  name: "Abyssal Tidal Wave",
  type: "ultimate",
  damage: 33,
  chipDamage: 7,
  startupFrames: 22,
  activeFrames: 8,
  recoveryFrames: 24,
  energyCost: 100,
  energyGainOnHit: 0,
  knockback: 740,
  hitstunFrames: 34,
  blockstunFrames: 18,
  hitstopFrames: 12,
  hitbox: {
    offsetX: 105,
    offsetY: 88,
    width: 150,
    height: 168,
  },
  cancelInto: [],
  projectile: {
    speed: 780,
    maxRange: 1450,
    width: 150,
    height: 168,
    spawnOffsetX: 105,
    spawnOffsetY: 88,
    element: "water",
    isUltimate: true,
  },
};

/**
 * Doran — The Mountain: Wide seismic ground slam reaching across mid-to-long range (jumpable!).
 */
export const EARTH_TECTONIC_EARTHQUAKE_DEF: AttackDefinition = {
  id: "earth-tectonic-earthquake",
  name: "Tectonic Earthquake",
  type: "ultimate",
  damage: 36,
  chipDamage: 8,
  startupFrames: 24,
  activeFrames: 10,
  recoveryFrames: 26,
  energyCost: 100,
  energyGainOnHit: 0,
  knockback: 820,
  hitstunFrames: 36,
  blockstunFrames: 20,
  hitstopFrames: 13,
  hitbox: {
    offsetX: 225,
    offsetY: 0,
    width: 470,
    height: 82,
  },
  cancelInto: [],
};

/**
 * Aeris — The Tempest: Towering swirling tornado vortex catching grounded and airborne foes alike.
 */
export const AIR_TEMPEST_CYCLONE_DEF: AttackDefinition = {
  id: "air-tempest-cyclone",
  name: "Tempest Cyclone",
  type: "ultimate",
  damage: 32,
  chipDamage: 6,
  startupFrames: 19,
  activeFrames: 12,
  recoveryFrames: 22,
  energyCost: 100,
  energyGainOnHit: 0,
  knockback: 720,
  hitstunFrames: 32,
  blockstunFrames: 16,
  hitstopFrames: 11,
  forwardLungeSpeed: 420,
  hitbox: {
    offsetX: 118,
    offsetY: 14,
    width: 248,
    height: 280,
  },
  cancelInto: [],
};

export const ELEMENT_ULTIMATE_DEFINITIONS: Record<ElementType, AttackDefinition> = {
  fire: FIRE_INFERNO_NOVA_DEF,
  water: WATER_TIDAL_WAVE_DEF,
  earth: EARTH_TECTONIC_EARTHQUAKE_DEF,
  air: AIR_TEMPEST_CYCLONE_DEF,
};
