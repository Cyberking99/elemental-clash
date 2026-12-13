import type { ArenaBoundsConfig, FighterPhysicsConfig } from "@elemental-clash/shared";
import type { FacingDirection, FighterActionState, FighterCoreState } from "../types/fighter.js";
import type { PlayerInput } from "../types/input.js";

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function stepFighterMovement(
  fighter: FighterCoreState,
  input: PlayerInput,
  physics: FighterPhysicsConfig,
  dt: number,
): FighterCoreState {
  if (dt <= 0) {
    return fighter;
  }

  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  let velocityX = fighter.transform.velocityX;
  let velocityJump = fighter.transform.velocityJump;
  let jumpHeight = fighter.transform.jumpHeight;
  let grounded = fighter.grounded;
  let state: FighterActionState = fighter.state;
  let height = fighter.height;

  if (grounded) {
    if (input.jump && !input.crouch) {
      grounded = false;
      velocityJump = physics.jumpVelocity;
      velocityX = moveDir * physics.moveSpeed;
      state = "JUMPING";
      height = physics.standingHeight;
    } else if (input.crouch) {
      velocityX = 0;
      velocityJump = 0;
      state = "CROUCHING";
      height = physics.crouchingHeight;
    } else if (moveDir !== 0) {
      velocityX = moveDir * physics.moveSpeed;
      velocityJump = 0;
      state = "WALKING";
      height = physics.standingHeight;
    } else {
      velocityX = 0;
      velocityJump = 0;
      state = "IDLE";
      height = physics.standingHeight;
    }
  } else {
    // Airborne: allow responsive steering when holding direction, otherwise keep jump momentum.
    if (moveDir !== 0) {
      velocityX = moveDir * physics.moveSpeed * physics.airControlFactor;
    }
    state = "JUMPING";
    height = physics.standingHeight;
  }

  const nextX = fighter.transform.x + velocityX * dt;

  if (!grounded) {
    velocityJump = velocityJump - physics.gravity * dt;
    jumpHeight = jumpHeight + velocityJump * dt;

    if (jumpHeight <= 0) {
      jumpHeight = 0;
      velocityJump = 0;
      grounded = true;
      if (input.crouch) {
        velocityX = 0;
        state = "CROUCHING";
        height = physics.crouchingHeight;
      } else if (moveDir !== 0) {
        velocityX = moveDir * physics.moveSpeed;
        state = "WALKING";
        height = physics.standingHeight;
      } else {
        velocityX = 0;
        state = "IDLE";
        height = physics.standingHeight;
      }
    }
  }

  return {
    ...fighter,
    grounded,
    state,
    height,
    transform: {
      ...fighter.transform,
      x: nextX,
      jumpHeight,
      velocityX,
      velocityJump,
    },
  };
}

export function resolveArenaBounds(
  fighter: FighterCoreState,
  arena: ArenaBoundsConfig,
): FighterCoreState {
  const halfWidth = fighter.width / 2;
  const minX = arena.leftBound + halfWidth;
  const maxX = arena.rightBound - halfWidth;

  const clampedX = clamp(fighter.transform.x, minX, maxX);
  const clampedLaneY = clamp(fighter.transform.laneY, arena.minLaneY, arena.maxLaneY);
  const clampedJumpHeight = Math.max(0, fighter.transform.jumpHeight);

  if (
    clampedX === fighter.transform.x &&
    clampedLaneY === fighter.transform.laneY &&
    clampedJumpHeight === fighter.transform.jumpHeight
  ) {
    return fighter;
  }

  return {
    ...fighter,
    transform: {
      ...fighter.transform,
      x: clampedX,
      laneY: clampedLaneY,
      jumpHeight: clampedJumpHeight,
    },
  };
}

function verticallyOverlaps(a: FighterCoreState, b: FighterCoreState): boolean {
  const aBottom = a.transform.jumpHeight;
  const aTop = aBottom + a.height;
  const bBottom = b.transform.jumpHeight;
  const bTop = bBottom + b.height;
  return aBottom < bTop && bBottom < aTop;
}

export function resolveFighterPushboxes(
  p1: FighterCoreState,
  p2: FighterCoreState,
  arena: ArenaBoundsConfig,
): readonly [FighterCoreState, FighterCoreState] {
  if (!verticallyOverlaps(p1, p2)) {
    return [resolveArenaBounds(p1, arena), resolveArenaBounds(p2, arena)];
  }

  const minDistance = (p1.width + p2.width) / 2;
  const dx = p2.transform.x - p1.transform.x;
  const distance = Math.abs(dx);

  if (distance >= minDistance) {
    return [resolveArenaBounds(p1, arena), resolveArenaBounds(p2, arena)];
  }

  const overlap = minDistance - distance;
  // Tie-break exact x overlap consistently using facing or player slot so fighters never stall inside each other.
  const direction = dx !== 0 ? Math.sign(dx) : p1.facing === "right" ? 1 : -1;
  const halfPush = overlap / 2;

  let nextP1 = resolveArenaBounds(
    {
      ...p1,
      transform: {
        ...p1.transform,
        x: p1.transform.x - direction * halfPush,
      },
    },
    arena,
  );

  let nextP2 = resolveArenaBounds(
    {
      ...p2,
      transform: {
        ...p2.transform,
        x: p2.transform.x + direction * halfPush,
      },
    },
    arena,
  );

  // If one fighter hit a corner wall, push the unpinned fighter out of the remaining overlap.
  const postDx = nextP2.transform.x - nextP1.transform.x;
  const remainingOverlap = minDistance - Math.abs(postDx);
  if (remainingOverlap > 0.0001) {
    const p1MinX = arena.leftBound + nextP1.width / 2;
    const p1MaxX = arena.rightBound - nextP1.width / 2;
    const p2MinX = arena.leftBound + nextP2.width / 2;
    const p2MaxX = arena.rightBound - nextP2.width / 2;

    const p1Pinned =
      nextP1.transform.x <= p1MinX + 0.0001 || nextP1.transform.x >= p1MaxX - 0.0001;
    const p2Pinned =
      nextP2.transform.x <= p2MinX + 0.0001 || nextP2.transform.x >= p2MaxX - 0.0001;

    if (p1Pinned && !p2Pinned) {
      nextP2 = resolveArenaBounds(
        {
          ...nextP2,
          transform: {
            ...nextP2.transform,
            x: nextP2.transform.x + direction * remainingOverlap,
          },
        },
        arena,
      );
    } else if (p2Pinned && !p1Pinned) {
      nextP1 = resolveArenaBounds(
        {
          ...nextP1,
          transform: {
            ...nextP1.transform,
            x: nextP1.transform.x - direction * remainingOverlap,
          },
        },
        arena,
      );
    }
  }

  return [nextP1, nextP2];
}

function canAutoFace(fighter: FighterCoreState): boolean {
  return (
    fighter.grounded &&
    !fighter.isBlocking &&
    fighter.activeAttack === null &&
    fighter.hitstunFrames === 0 &&
    fighter.blockstunFrames === 0 &&
    fighter.state !== "DEFEATED"
  );
}

function resolveFacingForFighter(
  self: FighterCoreState,
  opponent: FighterCoreState,
): FacingDirection {
  // Preserve facing while airborne, attacking, stunned, or defeated.
  if (!canAutoFace(self)) {
    return self.facing;
  }
  if (opponent.transform.x > self.transform.x) {
    return "right";
  }
  if (opponent.transform.x < self.transform.x) {
    return "left";
  }
  return self.facing;
}

export function updateFacingDirections(
  p1: FighterCoreState,
  p2: FighterCoreState,
): readonly [FighterCoreState, FighterCoreState] {
  const nextP1Facing = resolveFacingForFighter(p1, p2);
  const nextP2Facing = resolveFacingForFighter(p2, p1);

  return [
    nextP1Facing === p1.facing ? p1 : { ...p1, facing: nextP1Facing },
    nextP2Facing === p2.facing ? p2 : { ...p2, facing: nextP2Facing },
  ];
}
