import type { FighterCoreState } from "../types/fighter.js";
import type { ProjectileEntity, RectBox } from "../types/combat.js";
import { isAttackInActiveWindow } from "./attacks.js";

export function getFighterHurtbox(fighter: FighterCoreState): RectBox {
  return {
    x: fighter.transform.x - fighter.width / 2,
    y: fighter.transform.jumpHeight,
    width: fighter.width,
    height: fighter.height,
  };
}

export function getActiveAttackHitbox(fighter: FighterCoreState): RectBox | null {
  const active = fighter.activeAttack;
  if (!active || !isAttackInActiveWindow(active.definition, active.frame)) {
    return null;
  }

  // Pure projectile specials deal damage through their spawned ProjectileEntity rather than a melee box
  if (active.definition.projectile) {
    return null;
  }

  const { hitbox } = active.definition;
  const dir = fighter.facing === "right" ? 1 : -1;
  const centerX = fighter.transform.x + dir * hitbox.offsetX;

  return {
    x: centerX - hitbox.width / 2,
    y: fighter.transform.jumpHeight + hitbox.offsetY,
    width: hitbox.width,
    height: hitbox.height,
  };
}

export function getProjectileHitbox(projectile: ProjectileEntity): RectBox {
  return {
    x: projectile.x - projectile.width / 2,
    y: projectile.y - projectile.height / 2,
    width: projectile.width,
    height: projectile.height,
  };
}

export function boxesOverlap(a: RectBox, b: RectBox): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function getOverlapCenter(a: RectBox, b: RectBox): { x: number; y: number } {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y, b.y);
  const top = Math.min(a.y + a.height, b.y + b.height);
  return {
    x: (left + right) / 2,
    y: (bottom + top) / 2,
  };
}
