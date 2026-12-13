import type { ElementType, PlayerSlot } from "@elemental-clash/shared";
import type { CharacterId } from "../characters/roster.js";
import type { ActiveAttackState, BufferedAttack } from "./combat.js";
import type { PlayerInput } from "./input.js";

export type FacingDirection = "left" | "right";

export type FighterActionState =
  | "IDLE"
  | "WALKING"
  | "JUMPING"
  | "CROUCHING"
  | "ATTACKING"
  | "BLOCKING"
  | "HITSTUN"
  | "KNOCKBACK"
  | "SPECIAL_ATTACK"
  | "ULTIMATE"
  | "DEFEATED";

export interface FighterTransform {
  readonly x: number;
  readonly laneY: number;
  readonly jumpHeight: number;
  readonly velocityX: number;
  readonly velocityLane: number;
  readonly velocityJump: number;
}

export interface FighterCoreState {
  readonly id: string;
  readonly characterId: CharacterId;
  readonly slot: PlayerSlot;
  readonly name: string;
  readonly element: ElementType;
  readonly transform: FighterTransform;
  readonly facing: FacingDirection;
  readonly state: FighterActionState;
  readonly grounded: boolean;
  readonly width: number;
  readonly height: number;
  readonly health: number;
  readonly maxHealth: number;
  readonly energy: number;
  readonly maxEnergy: number;
  readonly isBlocking: boolean;
  readonly activeAttack: ActiveAttackState | null;
  readonly bufferedAttack: BufferedAttack | null;
  readonly hitstunFrames: number;
  readonly blockstunFrames: number;
  readonly specialCooldownFrames: number;
  readonly comboCountReceived: number;
  readonly lastHitByAttackId: number | null;
  readonly previousInput: PlayerInput;
}
