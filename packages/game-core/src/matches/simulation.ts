import {
  DEFAULT_ARENA_CONFIG,
  DEFAULT_FIGHTER_PHYSICS,
  type ArenaBoundsConfig,
  type FighterPhysicsConfig,
  type PlayerSlot,
} from "@elemental-clash/shared";
import {
  spawnProjectilesForFighters,
  stepProjectiles,
} from "../abilities/projectiles.js";
import {
  getCharacterDefinition,
  getFighterPhysicsForCharacter,
  type CharacterId,
} from "../characters/roster.js";
import {
  advanceFighterCombatTimers,
  captureBufferedAttack,
  resolveMeleeHits,
  stepNonLocomotionPhysics,
} from "../combat/combatSystem.js";
import {
  resolveFighterPushboxes,
  stepFighterMovement,
  updateFacingDirections,
} from "../physics/movement.js";
import type { CombatEvent } from "../types/combat.js";
import type { FacingDirection, FighterCoreState } from "../types/fighter.js";
import { EMPTY_PLAYER_INPUT, type ArenaInputs } from "../types/input.js";
import type { ArenaWorldState } from "../types/world.js";

export interface CreateFighterOptions {
  readonly characterId: CharacterId;
  readonly slot: PlayerSlot;
  readonly spawnX: number;
  readonly facing: FacingDirection;
  readonly basePhysics?: FighterPhysicsConfig;
  readonly initialEnergy?: number;
}

export function createFighterState(options: CreateFighterOptions): FighterCoreState {
  const character = getCharacterDefinition(options.characterId);
  const physics = getFighterPhysicsForCharacter(options.characterId, options.basePhysics);
  return {
    id: `${options.slot}-${character.id}`,
    characterId: character.id,
    slot: options.slot,
    name: character.name,
    element: character.element,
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
    health: character.stats.maxHealth,
    maxHealth: character.stats.maxHealth,
    energy: options.initialEnergy ?? 0,
    maxEnergy: 100,
    isBlocking: false,
    activeAttack: null,
    bufferedAttack: null,
    hitstunFrames: 0,
    blockstunFrames: 0,
    specialCooldownFrames: 0,
    comboCountReceived: 0,
    lastHitByAttackId: null,
    previousInput: EMPTY_PLAYER_INPUT,
  };
}

export interface CreateArenaWorldOptions {
  readonly arena?: ArenaBoundsConfig;
  readonly physics?: FighterPhysicsConfig;
  readonly p1CharacterId?: CharacterId;
  readonly p2CharacterId?: CharacterId;
}

export function createInitialArenaWorld(
  options: CreateArenaWorldOptions = {},
): ArenaWorldState {
  const arena = options.arena ?? DEFAULT_ARENA_CONFIG;
  const physics = options.physics ?? DEFAULT_FIGHTER_PHYSICS;
  const p1CharacterId = options.p1CharacterId ?? "kael";
  const p2CharacterId = options.p2CharacterId ?? "mira";

  const p1 = createFighterState({
    characterId: p1CharacterId,
    slot: "p1",
    spawnX: arena.p1SpawnX,
    facing: "right",
    basePhysics: physics,
  });

  const p2 = createFighterState({
    characterId: p2CharacterId,
    slot: "p2",
    spawnX: arena.p2SpawnX,
    facing: "left",
    basePhysics: physics,
  });

  return {
    tick: 0,
    arena,
    physics,
    fighters: [p1, p2],
    projectiles: [],
    events: [],
    hitstopFrames: 0,
    nextAttackInstanceId: 1,
    winnerSlot: null,
  };
}

function resolveWinnerFromEvents(
  existingWinner: PlayerSlot | null,
  events: readonly CombatEvent[],
): PlayerSlot | null {
  if (existingWinner !== null) {
    return existingWinner;
  }
  for (const event of events) {
    if (event.kind === "ko") {
      return event.winnerSlot;
    }
  }
  return null;
}

export function stepArenaWorld(
  world: ArenaWorldState,
  inputs: ArenaInputs,
  dt: number,
): ArenaWorldState {
  if (dt <= 0) {
    return world;
  }

  const nextTick = world.tick + 1;

  // During hitstop, freeze world motion while still buffering new player attack presses
  if (world.hitstopFrames > 0) {
    const [p1, p2] = world.fighters;
    return {
      ...world,
      tick: nextTick,
      hitstopFrames: world.hitstopFrames - 1,
      events: [],
      fighters: [
        captureBufferedAttack(p1, inputs.p1, nextTick),
        captureBufferedAttack(p2, inputs.p2, nextTick),
      ],
    };
  }

  const matchEnded = world.winnerSlot !== null;
  let nextAttackInstanceId = world.nextAttackInstanceId;

  const p1Timer = advanceFighterCombatTimers(
    world.fighters[0],
    inputs.p1,
    nextTick,
    nextAttackInstanceId,
    matchEnded,
  );
  nextAttackInstanceId = p1Timer.nextAttackInstanceId;

  const p2Timer = advanceFighterCombatTimers(
    world.fighters[1],
    inputs.p2,
    nextTick,
    nextAttackInstanceId,
    matchEnded,
  );
  nextAttackInstanceId = p2Timer.nextAttackInstanceId;

  const activationEvents: CombatEvent[] = [];
  for (const fighter of [p1Timer.fighter, p2Timer.fighter]) {
    if (
      fighter.activeAttack &&
      fighter.activeAttack.definition.type === "ultimate" &&
      fighter.activeAttack.frame === 0
    ) {
      activationEvents.push({
        kind: "ultimate-activated",
        slot: fighter.slot,
        element: fighter.element,
        attackName: fighter.activeAttack.definition.name,
      });
    }
  }

  const p1Physics = getFighterPhysicsForCharacter(p1Timer.fighter.characterId, world.physics);
  const p2Physics = getFighterPhysicsForCharacter(p2Timer.fighter.characterId, world.physics);

  const movedP1 = p1Timer.handledByCombat
    ? stepNonLocomotionPhysics(p1Timer.fighter, p1Physics, dt)
    : stepFighterMovement(p1Timer.fighter, inputs.p1, p1Physics, dt);

  const movedP2 = p2Timer.handledByCombat
    ? stepNonLocomotionPhysics(p2Timer.fighter, p2Physics, dt)
    : stepFighterMovement(p2Timer.fighter, inputs.p2, p2Physics, dt);

  const [collidedP1, collidedP2] = resolveFighterPushboxes(movedP1, movedP2, world.arena);

  const spawned = spawnProjectilesForFighters(
    collidedP1,
    collidedP2,
    world.projectiles,
    nextAttackInstanceId,
  );
  nextAttackInstanceId = spawned.nextAttackInstanceId;

  const melee = resolveMeleeHits(spawned.fighters[0], spawned.fighters[1], world.arena);
  const projectileStep = stepProjectiles(
    spawned.projectiles,
    melee.fighters[0],
    melee.fighters[1],
    world.arena,
    dt,
  );

  const allEvents: CombatEvent[] = [
    ...activationEvents,
    ...spawned.events,
    ...melee.events,
    ...projectileStep.events,
  ];
  const [facedP1, facedP2] = updateFacingDirections(
    projectileStep.fighters[0],
    projectileStep.fighters[1],
  );

  const winnerSlot = resolveWinnerFromEvents(world.winnerSlot, allEvents);

  return {
    ...world,
    tick: nextTick,
    fighters: [facedP1, facedP2],
    projectiles: projectileStep.projectiles,
    events: allEvents,
    hitstopFrames: Math.max(melee.hitstopFrames, projectileStep.hitstopFrames),
    nextAttackInstanceId,
    winnerSlot,
  };
}
