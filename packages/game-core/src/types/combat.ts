import type { ElementType, PlayerSlot } from "@elemental-clash/shared";

export type AttackType = "light" | "heavy" | "special" | "ultimate";

export interface RectBox {
  readonly x: number; // left edge in arena coordinates
  readonly y: number; // bottom edge (height above ground, >= 0)
  readonly width: number;
  readonly height: number;
}

export interface HitboxSpec {
  readonly offsetX: number; // forward offset from fighter center (mirrored by facing)
  readonly offsetY: number; // height offset above fighter feet (jumpHeight)
  readonly width: number;
  readonly height: number;
}

export interface ProjectileSpec {
  readonly speed: number;
  readonly maxRange: number;
  readonly width: number;
  readonly height: number;
  readonly spawnOffsetX: number;
  readonly spawnOffsetY: number;
  readonly element: ElementType;
  readonly isUltimate?: boolean;
}

export interface AttackDefinition {
  readonly id: string;
  readonly name: string;
  readonly type: AttackType;
  readonly damage: number;
  readonly chipDamage: number;
  readonly startupFrames: number;
  readonly activeFrames: number;
  readonly recoveryFrames: number;
  readonly energyCost: number;
  readonly energyGainOnHit: number;
  readonly knockback: number;
  readonly hitstunFrames: number;
  readonly blockstunFrames: number;
  readonly hitstopFrames: number;
  readonly hitbox: HitboxSpec;
  readonly cancelInto: readonly AttackType[];
  readonly forwardLungeSpeed?: number; // optional forward impulse applied during active frames (e.g. Air Gale Dash)
  readonly projectile?: ProjectileSpec;
}

export interface ActiveAttackState {
  readonly instanceId: number;
  readonly definition: AttackDefinition;
  readonly frame: number; // 0-based frame counter inside current attack
  readonly hasConnected: boolean;
  readonly projectileSpawned: boolean;
}

export interface BufferedAttack {
  readonly type: AttackType;
  readonly expiresAtTick: number;
}

export interface ProjectileEntity {
  readonly id: number;
  readonly ownerSlot: PlayerSlot;
  readonly element: ElementType;
  readonly attackId: string;
  readonly x: number;
  readonly y: number; // height above floor
  readonly width: number;
  readonly height: number;
  readonly velocityX: number;
  readonly distanceTraveled: number;
  readonly maxRange: number;
  readonly damage: number;
  readonly chipDamage: number;
  readonly knockback: number;
  readonly hitstunFrames: number;
  readonly blockstunFrames: number;
  readonly hitstopFrames: number;
  readonly energyGainOnHit: number;
  readonly isUltimate: boolean;
}

export type CombatEvent =
  | {
      readonly kind: "hit";
      readonly attackerSlot: PlayerSlot;
      readonly defenderSlot: PlayerSlot;
      readonly attackType: AttackType;
      readonly element: ElementType;
      readonly damage: number;
      readonly blocked: boolean;
      readonly comboCount: number;
      readonly impactX: number;
      readonly impactY: number;
    }
  | {
      readonly kind: "ko";
      readonly winnerSlot: PlayerSlot;
      readonly defeatedSlot: PlayerSlot;
    }
  | {
      readonly kind: "projectile-spawn";
      readonly ownerSlot: PlayerSlot;
      readonly element: ElementType;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "ultimate-activated";
      readonly slot: PlayerSlot;
      readonly element: ElementType;
      readonly attackName: string;
    }
  | {
      readonly kind: "round-start";
      readonly roundNumber: number;
    }
  | {
      readonly kind: "round-end";
      readonly roundNumber: number;
      readonly winner: PlayerSlot | "draw";
      readonly reason: "ko" | "double-ko" | "time-over";
    }
  | {
      readonly kind: "match-end";
      readonly winnerSlot: PlayerSlot;
      readonly score: { readonly p1: number; readonly p2: number };
    };
