import {
  DEFAULT_ARENA_CONFIG,
  DEFAULT_FIGHTER_PHYSICS,
  type ArenaBoundsConfig,
  type ElementType,
  type FighterPhysicsConfig,
  type PlayerSlot,
} from "@elemental-clash/shared";
import {
  resolveFighterPushboxes,
  stepFighterMovement,
  updateFacingDirections,
} from "../physics/movement.js";
import type { FacingDirection, FighterCoreState } from "../types/fighter.js";
import type { ArenaInputs } from "../types/input.js";
import type { ArenaWorldState } from "../types/world.js";

export interface CreateFighterOptions {
  readonly id: string;
  readonly slot: PlayerSlot;
  readonly name: string;
  readonly element: ElementType;
  readonly spawnX: number;
  readonly facing: FacingDirection;
  readonly physics?: FighterPhysicsConfig;
}

export function createFighterState(options: CreateFighterOptions): FighterCoreState {
  const physics = options.physics ?? DEFAULT_FIGHTER_PHYSICS;
  return {
    id: options.id,
    slot: options.slot,
    name: options.name,
    element: options.element,
    transform: {
      x: options.spawnX,
      laneY: 0,
      jumpHeight: 0,
      velocityX: 0,
      velocityLane: 0,
      velocityJump: 0,
    },
    facing: options.facing,
    state: "IDLE",
    grounded: true,
    width: physics.standingWidth,
    height: physics.standingHeight,
    health: 100,
    maxHealth: 100,
    energy: 0,
    maxEnergy: 100,
    isBlocking: false,
  };
}

export interface CreateArenaWorldOptions {
  readonly arena?: ArenaBoundsConfig;
  readonly physics?: FighterPhysicsConfig;
}

export function createInitialArenaWorld(
  options: CreateArenaWorldOptions = {},
): ArenaWorldState {
  const arena = options.arena ?? DEFAULT_ARENA_CONFIG;
  const physics = options.physics ?? DEFAULT_FIGHTER_PHYSICS;

  const p1 = createFighterState({
    id: "p1-kael",
    slot: "p1",
    name: "Kael",
    element: "fire",
    spawnX: arena.p1SpawnX,
    facing: "right",
    physics,
  });

  const p2 = createFighterState({
    id: "p2-mira",
    slot: "p2",
    name: "Mira",
    element: "water",
    spawnX: arena.p2SpawnX,
    facing: "left",
    physics,
  });

  return {
    tick: 0,
    arena,
    physics,
    fighters: [p1, p2],
  };
}

export function stepArenaWorld(
  world: ArenaWorldState,
  inputs: ArenaInputs,
  dt: number,
): ArenaWorldState {
  if (dt <= 0) {
    return world;
  }

  const [p1, p2] = world.fighters;

  const movedP1 = stepFighterMovement(p1, inputs.p1, world.physics, dt);
  const movedP2 = stepFighterMovement(p2, inputs.p2, world.physics, dt);

  const [collidedP1, collidedP2] = resolveFighterPushboxes(movedP1, movedP2, world.arena);
  const [facedP1, facedP2] = updateFacingDirections(collidedP1, collidedP2);

  return {
    ...world,
    tick: world.tick + 1,
    fighters: [facedP1, facedP2],
  };
}
