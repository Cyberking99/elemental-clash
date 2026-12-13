import type { ElementType } from "@elemental-clash/shared";
import { ELEMENT_SPECIAL_DEFINITIONS } from "../abilities/elementalSpecials.js";
import { ELEMENT_ULTIMATE_DEFINITIONS } from "../abilities/elementalUltimates.js";
import { getCharacterDefinition, type CharacterId } from "../characters/roster.js";
import type { AttackDefinition, AttackType } from "../types/combat.js";

export const LIGHT_ATTACK_DEF: AttackDefinition = {
  id: "basic-light",
  name: "Quick Strike",
  type: "light",
  damage: 6,
  chipDamage: 0,
  startupFrames: 5,
  activeFrames: 4,
  recoveryFrames: 9,
  energyCost: 0,
  energyGainOnHit: 8,
  knockback: 230,
  hitstunFrames: 15,
  blockstunFrames: 8,
  hitstopFrames: 3,
  hitbox: {
    offsetX: 68,
    offsetY: 112,
    width: 84,
    height: 54,
  },
  cancelInto: ["light", "heavy", "special"],
};

export const HEAVY_ATTACK_DEF: AttackDefinition = {
  id: "basic-heavy",
  name: "Heavy Palm",
  type: "heavy",
  damage: 13,
  chipDamage: 2,
  startupFrames: 11,
  activeFrames: 5,
  recoveryFrames: 17,
  energyCost: 0,
  energyGainOnHit: 14,
  knockback: 470,
  hitstunFrames: 22,
  blockstunFrames: 13,
  hitstopFrames: 6,
  hitbox: {
    offsetX: 82,
    offsetY: 96,
    width: 112,
    height: 76,
  },
  cancelInto: ["special", "ultimate"],
};

export const DEFAULT_SPECIAL_ATTACK_DEF: AttackDefinition = {
  id: "basic-special",
  name: "Elemental Burst",
  type: "special",
  damage: 15,
  chipDamage: 3,
  startupFrames: 14,
  activeFrames: 6,
  recoveryFrames: 18,
  energyCost: 20,
  energyGainOnHit: 0,
  knockback: 540,
  hitstunFrames: 24,
  blockstunFrames: 14,
  hitstopFrames: 7,
  hitbox: {
    offsetX: 102,
    offsetY: 90,
    width: 136,
    height: 86,
  },
  cancelInto: [],
};

export function getAttackDefinition(
  element: ElementType,
  type: AttackType,
): AttackDefinition | null {
  switch (type) {
    case "light":
      return LIGHT_ATTACK_DEF;
    case "heavy":
      return HEAVY_ATTACK_DEF;
    case "special":
      return ELEMENT_SPECIAL_DEFINITIONS[element] ?? DEFAULT_SPECIAL_ATTACK_DEF;
    case "ultimate":
      return ELEMENT_ULTIMATE_DEFINITIONS[element];
  }
}

export function getAttackTotalFrames(def: AttackDefinition): number {
  return def.startupFrames + def.activeFrames + def.recoveryFrames;
}

export function isAttackInActiveWindow(def: AttackDefinition, frame: number): boolean {
  return frame >= def.startupFrames && frame < def.startupFrames + def.activeFrames;
}

/**
 * Diminishing returns combo scaling to prevent infinite or 100-0 spam.
 * Hit 1: 100%, Hit 2: 85%, Hit 3: 70%, Hit 4: 55%, Hit 5+: 40% floor.
 */
export function computeComboScaledDamage(
  baseDamage: number,
  comboHitNumber: number,
  characterId?: CharacterId,
): number {
  const charMultiplier = characterId
    ? getCharacterDefinition(characterId).stats.damageMultiplier
    : 1;
  const step = Math.max(0, comboHitNumber - 1);
  const comboMultiplier = Math.max(0.4, 1 - step * 0.15);
  return Math.max(1, Math.round(baseDamage * charMultiplier * comboMultiplier));
}
