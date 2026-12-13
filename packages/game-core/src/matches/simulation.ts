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
import {
  DEFAULT_ROUND_DURATION_FRAMES,
  DEFAULT_ROUNDS_TO_WIN,
  resolveRoundOutcome,
  ROUND_COUNTDOWN_FRAMES,
} from "./roundSystem.js";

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
  readonly roundsToWin?: number;
  readonly startInCountdown?: boolean;
  readonly roundDurationFrames?: number;
}

export function createInitialArenaWorld(
  options: CreateArenaWorldOptions = {},
): ArenaWorldState {
  const arena = options.arena ?? DEFAULT_ARENA_CONFIG;
  const physics = options.physics ?? DEFAULT_FIGHTER_PHYSICS;
  const p1CharacterId = options.p1CharacterId ?? "kael";
  const p2CharacterId = options.p2CharacterId ?? "mira";
  const startInCountdown = options.startInCountdown ?? false;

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
    roundsToWin: options.roundsToWin ?? DEFAULT_ROUNDS_TO_WIN,
    roundNumber: 1,
    roundPhase: startInCountdown ? "COUNTDOWN" : "FIGHTING",
    roundPhaseFrames: startInCountdown ? ROUND_COUNTDOWN_FRAMES : 0,
    roundTimeRemainingFrames: options.roundDurationFrames ?? DEFAULT_ROUND_DURATION_FRAMES,
    roundsWon: { p1: 0, p2: 0 },
    lastRoundWinner: null,
    lastRoundEndReason: null,
    winnerSlot: null,
  };
}

function resetFightersForNextRound(world: ArenaWorldState): readonly [FighterCoreState, FighterCoreState] {
  const [prevP1, prevP2] = world.fighters;
  return [
    createFighterState({
      characterId: prevP1.characterId,
      slot: "p1",
      spawnX: world.arena.p1SpawnX,
      facing: "right",
      basePhysics: world.physics,
      initialEnergy: prevP1.energy,
    }),
    createFighterState({
      characterId: prevP2.characterId,
      slot: "p2",
      spawnX: world.arena.p2SpawnX,
      facing: "left",
      basePhysics: world.physics,
      initialEnergy: prevP2.energy,
    }),
  ];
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

  // Countdown phase: lock fighters at spawn until FIGHT! begins
  if (world.roundPhase === "COUNTDOWN") {
    const remaining = Math.max(0, world.roundPhaseFrames - 1);
    const transitioningToFight = remaining === 0;
    return {
      ...world,
      tick: nextTick,
      roundPhase: transitioningToFight ? "FIGHTING" : "COUNTDOWN",
      roundPhaseFrames: remaining,
      events: transitioningToFight ? [{ kind: "round-start", roundNumber: world.roundNumber }] : [],
      fighters: [
        { ...world.fighters[0], previousInput: inputs.p1 },
        { ...world.fighters[1], previousInput: inputs.p2 },
      ],
    };
  }

  // Round-over pause: let physics settle briefly, then start the next round automatically
  if (world.roundPhase === "ROUND_OVER") {
    const remaining = Math.max(0, world.roundPhaseFrames - 1);
    if (remaining === 0) {
      return {
        ...world,
        tick: nextTick,
        roundNumber: world.roundNumber + 1,
        roundPhase: "COUNTDOWN",
        roundPhaseFrames: ROUND_COUNTDOWN_FRAMES,
        roundTimeRemainingFrames: DEFAULT_ROUND_DURATION_FRAMES,
        fighters: resetFightersForNextRound(world),
        projectiles: [],
        events: [],
        hitstopFrames: 0,
        lastRoundWinner: null,
        lastRoundEndReason: null,
      };
    }

    const p1Physics = getFighterPhysicsForCharacter(world.fighters[0].characterId, world.physics);
    const p2Physics = getFighterPhysicsForCharacter(world.fighters[1].characterId, world.physics);
    const settledP1 = stepNonLocomotionPhysics(world.fighters[0], p1Physics, dt);
    const settledP2 = stepNonLocomotionPhysics(world.fighters[1], p2Physics, dt);
    const [collidedP1, collidedP2] = resolveFighterPushboxes(settledP1, settledP2, world.arena);

    return {
      ...world,
      tick: nextTick,
      roundPhaseFrames: remaining,
      fighters: [
        { ...collidedP1, previousInput: inputs.p1 },
        { ...collidedP2, previousInput: inputs.p2 },
      ],
      projectiles: [],
      events: [],
    };
  }

  // Match over: settle fighters gently on floor, no new attacks
  const matchEnded = world.roundPhase === "MATCH_OVER" || world.winnerSlot !== null;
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

  const movedP1 = p1Timer.handledByCombat || matchEnded
    ? stepNonLocomotionPhysics(p1Timer.fighter, p1Physics, dt)
    : stepFighterMovement(p1Timer.fighter, inputs.p1, p1Physics, dt);

  const movedP2 = p2Timer.handledByCombat || matchEnded
    ? stepNonLocomotionPhysics(p2Timer.fighter, p2Physics, dt)
    : stepFighterMovement(p2Timer.fighter, inputs.p2, p2Physics, dt);

  const [collidedP1, collidedP2] = resolveFighterPushboxes(movedP1, movedP2, world.arena);

  if (matchEnded) {
    return {
      ...world,
      tick: nextTick,
      fighters: [collidedP1, collidedP2],
      projectiles: [],
      events: [],
    };
  }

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

  const [facedP1, facedP2] = updateFacingDirections(
    projectileStep.fighters[0],
    projectileStep.fighters[1],
  );

  const nextRoundTime = Math.max(0, world.roundTimeRemainingFrames - 1);
  const roundResolution = resolveRoundOutcome(world, facedP1, facedP2, nextRoundTime === 0);

  const allEvents: CombatEvent[] = [
    ...activationEvents,
    ...spawned.events,
    ...melee.events,
    ...projectileStep.events,
    ...(roundResolution ? roundResolution.events : []),
  ];

  return {
    ...world,
    tick: nextTick,
    fighters: [facedP1, facedP2],
    projectiles: roundResolution ? [] : projectileStep.projectiles,
    events: allEvents,
    hitstopFrames: Math.max(melee.hitstopFrames, projectileStep.hitstopFrames),
    nextAttackInstanceId,
    roundTimeRemainingFrames: nextRoundTime,
    roundsWon: roundResolution ? roundResolution.roundsWon : world.roundsWon,
    roundPhase: roundResolution ? roundResolution.roundPhase : world.roundPhase,
    roundPhaseFrames: roundResolution ? roundResolution.roundPhaseFrames : world.roundPhaseFrames,
    lastRoundWinner: roundResolution ? roundResolution.lastRoundWinner : world.lastRoundWinner,
    lastRoundEndReason: roundResolution
      ? roundResolution.lastRoundEndReason
      : world.lastRoundEndReason,
    winnerSlot: roundResolution ? roundResolution.winnerSlot : world.winnerSlot,
  };
}
