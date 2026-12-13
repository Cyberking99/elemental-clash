import type { ElementType, PlayerSlot } from "@elemental-clash/shared";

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
}
