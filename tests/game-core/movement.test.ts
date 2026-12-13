import { describe, expect, it } from "vitest";
import { FIXED_DT } from "@elemental-clash/shared";
import {
  createInitialArenaWorld,
  createPlayerInput,
  EMPTY_PLAYER_INPUT,
  stepArenaWorld,
  type ArenaInputs,
  type ArenaWorldState,
} from "@elemental-clash/game-core";

function runTicks(
  initial: ArenaWorldState,
  ticks: number,
  inputs: ArenaInputs,
): ArenaWorldState {
  let world = initial;
  for (let i = 0; i < ticks; i += 1) {
    world = stepArenaWorld(world, inputs, FIXED_DT);
  }
  return world;
}

describe("game-core movement and arena physics", () => {
  it("spawns P1 on the left facing right and P2 on the right facing left", () => {
    const world = createInitialArenaWorld();
    const [p1, p2] = world.fighters;

    expect(p1.transform.x).toBeLessThan(p2.transform.x);
    expect(p1.facing).toBe("right");
    expect(p2.facing).toBe("left");
    expect(p1.grounded).toBe(true);
    expect(p2.grounded).toBe(true);
    expect(p1.state).toBe("IDLE");
    expect(p2.state).toBe("IDLE");
  });

  it("moves both fighters independently and simultaneously", () => {
    const initial = createInitialArenaWorld();
    const next = runTicks(initial, 15, {
      p1: createPlayerInput({ left: true }),
      p2: createPlayerInput({ right: true }),
    });

    const [p1Before, p2Before] = initial.fighters;
    const [p1After, p2After] = next.fighters;

    expect(p1After.transform.x).toBeLessThan(p1Before.transform.x);
    expect(p2After.transform.x).toBeGreaterThan(p2Before.transform.x);
    expect(p1After.state).toBe("WALKING");
    expect(p2After.state).toBe("WALKING");
    expect(next.tick).toBe(15);
  });

  it("cancels horizontal movement when left and right are pressed simultaneously", () => {
    const initial = createInitialArenaWorld();
    const next = runTicks(initial, 10, {
      p1: createPlayerInput({ left: true, right: true }),
      p2: EMPTY_PLAYER_INPUT,
    });

    expect(next.fighters[0].transform.x).toBe(initial.fighters[0].transform.x);
    expect(next.fighters[0].state).toBe("IDLE");
  });

  it("executes a full jump arc with gravity and lands cleanly without double-jumping", () => {
    const initial = createInitialArenaWorld();
    const launch = stepArenaWorld(
      initial,
      { p1: createPlayerInput({ jump: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    expect(launch.fighters[0].grounded).toBe(false);
    expect(launch.fighters[0].state).toBe("JUMPING");
    expect(launch.fighters[0].transform.jumpHeight).toBeGreaterThan(0);

    // Continue holding jump mid-air; fighter must still peak and fall back down (no double-jump).
    let world = launch;
    let peakHeight = launch.fighters[0].transform.jumpHeight;
    let landedTick = -1;

    for (let tick = 1; tick <= 90; tick += 1) {
      // Release jump after tick 30 so it lands into IDLE cleanly
      const holdJump = tick <= 30;
      world = stepArenaWorld(
        world,
        { p1: createPlayerInput({ jump: holdJump }), p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      peakHeight = Math.max(peakHeight, world.fighters[0].transform.jumpHeight);
      if (world.fighters[0].grounded) {
        landedTick = tick;
        break;
      }
    }

    // Peak height should easily clear a standing opponent for crossover jumps
    expect(peakHeight).toBeGreaterThan(initial.physics.standingHeight + 40);
    expect(landedTick).toBeGreaterThan(20);
    expect(world.fighters[0].grounded).toBe(true);
    expect(world.fighters[0].transform.jumpHeight).toBe(0);
    expect(world.fighters[0].state).toBe("IDLE");
  });

  it("reduces fighter height when crouching and prevents walking while crouched", () => {
    const initial = createInitialArenaWorld();
    const crouched = runTicks(initial, 5, {
      p1: createPlayerInput({ crouch: true, right: true }),
      p2: EMPTY_PLAYER_INPUT,
    });

    expect(crouched.fighters[0].state).toBe("CROUCHING");
    expect(crouched.fighters[0].height).toBe(initial.physics.crouchingHeight);
    expect(crouched.fighters[0].transform.x).toBe(initial.fighters[0].transform.x);
  });

  it("clamps both fighters inside the arena left and right boundaries", () => {
    const initial = createInitialArenaWorld();
    const clamped = runTicks(initial, 180, {
      p1: createPlayerInput({ left: true }),
      p2: createPlayerInput({ right: true }),
    });

    const [p1, p2] = clamped.fighters;
    expect(p1.transform.x).toBe(initial.arena.leftBound + p1.width / 2);
    expect(p2.transform.x).toBe(initial.arena.rightBound - p2.width / 2);
  });

  it("prevents grounded fighters from passing through each other via pushbox separation", () => {
    const initial = createInitialArenaWorld();
    const collided = runTicks(initial, 120, {
      p1: createPlayerInput({ right: true }),
      p2: createPlayerInput({ left: true }),
    });

    const [p1, p2] = collided.fighters;
    const minDistance = (p1.width + p2.width) / 2;
    expect(p2.transform.x - p1.transform.x).toBeGreaterThanOrEqual(minDistance - 0.001);
  });

  it("allows a fighter to jump over the opponent and flips facing directions upon landing", () => {
    // Move P1 close to P2 first
    let world = createInitialArenaWorld();
    world = runTicks(world, 60, {
      p1: createPlayerInput({ right: true }),
      p2: EMPTY_PLAYER_INPUT,
    });

    expect(world.fighters[0].facing).toBe("right");
    expect(world.fighters[1].facing).toBe("left");

    // Jump forward over P2
    world = stepArenaWorld(
      world,
      { p1: createPlayerInput({ jump: true, right: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    // Keep moving right in the air until landing on the far side of P2
    for (let i = 0; i < 80; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: createPlayerInput({ right: !world.fighters[0].grounded }), p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.fighters[0].grounded && i > 10) {
        break;
      }
    }

    const [p1, p2] = world.fighters;
    expect(p1.grounded).toBe(true);
    expect(p1.transform.x).toBeGreaterThan(p2.transform.x);
    expect(p1.facing).toBe("left");
    expect(p2.facing).toBe("right");
  });

  it("produces bit-for-bit identical states for identical input sequences (determinism)", () => {
    const runSequence = () => {
      let world = createInitialArenaWorld();
      world = runTicks(world, 15, {
        p1: createPlayerInput({ right: true }),
        p2: createPlayerInput({ left: true, jump: true }),
      });
      world = runTicks(world, 25, {
        p1: createPlayerInput({ jump: true, left: true }),
        p2: createPlayerInput({ right: true }),
      });
      world = runTicks(world, 20, {
        p1: createPlayerInput({ crouch: true }),
        p2: EMPTY_PLAYER_INPUT,
      });
      return world;
    };

    expect(runSequence()).toEqual(runSequence());
  });
});
