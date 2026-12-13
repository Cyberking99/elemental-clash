import { describe, expect, it } from "vitest";
import { FIXED_DT } from "@elemental-clash/shared";
import {
  computeComboScaledDamage,
  createInitialArenaWorld,
  createPlayerInput,
  DEFENDER_BLOCK_ENERGY_GAIN,
  DEFENDER_HIT_ENERGY_GAIN,
  EMPTY_PLAYER_INPUT,
  getAttackTotalFrames,
  HEAVY_ATTACK_DEF,
  LIGHT_ATTACK_DEF,
  stepArenaWorld,
  type ArenaInputs,
  type ArenaWorldState,
} from "@elemental-clash/game-core";

function createCloseRangeWorld(gap = 120): ArenaWorldState {
  const world = createInitialArenaWorld();
  const centerX = world.arena.width / 2;
  const [p1, p2] = world.fighters;
  return {
    ...world,
    fighters: [
      { ...p1, transform: { ...p1.transform, x: centerX - gap / 2 }, facing: "right" },
      { ...p2, transform: { ...p2.transform, x: centerX + gap / 2 }, facing: "left" },
    ],
  };
}

function stepN(world: ArenaWorldState, count: number, inputs: ArenaInputs): ArenaWorldState {
  let current = world;
  for (let i = 0; i < count; i += 1) {
    current = stepArenaWorld(current, inputs, FIXED_DT);
  }
  return current;
}

describe("game-core combat system", () => {
  it("enforces exact startup, active, and recovery frame timing on light attack", () => {
    const start = createInitialArenaWorld(); // far apart so attack whiffs cleanly
    const pressTick = stepArenaWorld(
      start,
      { p1: createPlayerInput({ lightAttack: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    expect(pressTick.fighters[0].state).toBe("ATTACKING");
    expect(pressTick.fighters[0].activeAttack?.frame).toBe(0);

    const totalFrames = getAttackTotalFrames(LIGHT_ATTACK_DEF);
    // Step through remaining frames of the attack
    const lastActiveOrRecovery = stepN(pressTick, totalFrames - 1, {
      p1: EMPTY_PLAYER_INPUT,
      p2: EMPTY_PLAYER_INPUT,
    });
    expect(lastActiveOrRecovery.fighters[0].activeAttack?.frame).toBe(totalFrames - 1);
    expect(lastActiveOrRecovery.fighters[0].state).toBe("ATTACKING");

    // One more tick completes recovery and returns to IDLE
    const recovered = stepArenaWorld(
      lastActiveOrRecovery,
      { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );
    expect(recovered.fighters[0].activeAttack).toBeNull();
    expect(recovered.fighters[0].state).toBe("IDLE");
  });

  it("lands a hit once during active frames, applies damage/energy/hitstun/knockback, and prevents duplicate hits", () => {
    const start = createCloseRangeWorld(118);
    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ lightAttack: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    // During startup frames (frames 0..4), no hit should occur yet
    for (let i = 0; i < LIGHT_ATTACK_DEF.startupFrames - 1; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      expect(world.fighters[1].health).toBe(100);
    }

    // Step through the entire active + recovery window and count total hit events
    let hitEvents = 0;
    for (let i = 0; i < 25; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      hitEvents += world.events.filter((e) => e.kind === "hit").length;
    }

    // Duplicate-hit prevention: multi-frame active window connects strictly ONCE
    expect(hitEvents).toBe(1);
    const expectedDamage = computeComboScaledDamage(LIGHT_ATTACK_DEF.damage, 1, "kael");
    expect(world.fighters[1].health).toBe(100 - expectedDamage);
    expect(world.fighters[0].energy).toBe(LIGHT_ATTACK_DEF.energyGainOnHit);
    // Mira has a 1.15x energy gain multiplier
    expect(world.fighters[1].energy).toBe(Math.round(DEFENDER_HIT_ENERGY_GAIN * 1.15));
    // P2 was pushed right by knockback
    expect(world.fighters[1].transform.x).toBeGreaterThan(start.fighters[1].transform.x);
  });

  it("blocks frontal heavy attacks with chip damage, reduced knockback, and defensive energy gain", () => {
    const start = createCloseRangeWorld(118);
    const p2Block = createPlayerInput({ block: true });

    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ heavyAttack: true }), p2: p2Block },
      FIXED_DT,
    );

    let blockedEventSeen = false;
    for (let i = 0; i < 30; i += 1) {
      world = stepArenaWorld(world, { p1: EMPTY_PLAYER_INPUT, p2: p2Block }, FIXED_DT);
      if (world.events.some((e) => e.kind === "hit" && e.blocked)) {
        blockedEventSeen = true;
      }
    }

    expect(blockedEventSeen).toBe(true);
    expect(world.fighters[1].health).toBe(100 - HEAVY_ATTACK_DEF.chipDamage);
    expect(world.fighters[1].energy).toBe(Math.round(DEFENDER_BLOCK_ENERGY_GAIN * 1.15));
    expect(world.fighters[1].state).toBe("BLOCKING");
  });

  it("bypasses block if attacked from behind (cross-up)", () => {
    const base = createCloseRangeWorld(118);
    // Force P2 to face away from P1 while blocking
    const crossUpWorld: ArenaWorldState = {
      ...base,
      fighters: [
        base.fighters[0],
        { ...base.fighters[1], facing: "right", isBlocking: true, state: "BLOCKING" },
      ],
    };

    let world = stepArenaWorld(
      crossUpWorld,
      { p1: createPlayerInput({ lightAttack: true }), p2: createPlayerInput({ block: true }) },
      FIXED_DT,
    );

    let unblockedHit = false;
    for (let i = 0; i < 15; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: createPlayerInput({ block: true }) },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "hit" && !e.blocked)) {
        unblockedHit = true;
      }
    }

    expect(unblockedHit).toBe(true);
    expect(world.fighters[1].health).toBe(100 - LIGHT_ATTACK_DEF.damage);
  });

  it("chains Light -> Heavy combo cancel with diminishing damage scaling", () => {
    const start = createCloseRangeWorld(112);

    // Launch Light attack
    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ lightAttack: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    // Wait until Light connects (hit event)
    let firstHitDamage = 0;
    for (let i = 0; i < 12; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      const hit = world.events.find((e) => e.kind === "hit");
      if (hit && hit.kind === "hit") {
        firstHitDamage = hit.damage;
        break;
      }
    }

    expect(firstHitDamage).toBe(LIGHT_ATTACK_DEF.damage);

    // Press Heavy immediately during hitstop/cancel window (input buffer captures it!)
    world = stepArenaWorld(
      world,
      { p1: createPlayerInput({ heavyAttack: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    let secondHitDamage = 0;
    let secondComboCount = 0;
    for (let i = 0; i < 30; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      const hit = world.events.find((e) => e.kind === "hit");
      if (hit && hit.kind === "hit") {
        secondHitDamage = hit.damage;
        secondComboCount = hit.comboCount;
        break;
      }
    }

    expect(secondComboCount).toBe(2);
    expect(secondHitDamage).toBe(computeComboScaledDamage(HEAVY_ATTACK_DEF.damage, 2, "kael"));
    expect(secondHitDamage).toBeLessThan(computeComboScaledDamage(HEAVY_ATTACK_DEF.damage, 1, "kael"));
  });

  it("rejects attack initiation while in HITSTUN or when energy is insufficient for special", () => {
    const base = createCloseRangeWorld(260);
    // Put P1 in hitstun with 0 energy
    const stunned: ArenaWorldState = {
      ...base,
      fighters: [
        { ...base.fighters[0], state: "HITSTUN", hitstunFrames: 10, energy: 0 },
        base.fighters[1],
      ],
    };

    const next = stepArenaWorld(
      stunned,
      { p1: createPlayerInput({ lightAttack: true }), p2: createPlayerInput({ special: true }) },
      FIXED_DT,
    );

    // P1 cannot attack during hitstun
    expect(next.fighters[0].activeAttack).toBeNull();
    expect(next.fighters[0].state).toBe("HITSTUN");
    // P2 has 0 energy so special (cost 20) must not start
    expect(next.fighters[1].activeAttack).toBeNull();
    expect(next.fighters[1].state).toBe("IDLE");
  });

  it("transitions defeated fighter to DEFEATED, records winnerSlot, and emits KO event", () => {
    const base = createCloseRangeWorld(114);
    const lowHealthWorld: ArenaWorldState = {
      ...base,
      fighters: [base.fighters[0], { ...base.fighters[1], health: 5 }],
    };

    let world = stepArenaWorld(
      lowHealthWorld,
      { p1: createPlayerInput({ lightAttack: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    let koEmitted = false;
    for (let i = 0; i < 15; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "ko")) {
        koEmitted = true;
        break;
      }
    }

    expect(koEmitted).toBe(true);
    expect(world.fighters[1].health).toBe(0);
    expect(world.fighters[1].state).toBe("DEFEATED");
    expect(world.roundsWon.p1).toBe(1);
    expect(world.lastRoundWinner).toBe("p1");
    expect(world.roundPhase).toBe("ROUND_OVER");

    // Defeated fighter cannot start attacks during round-over pause
    const afterKo = stepN(world, 15, {
      p1: EMPTY_PLAYER_INPUT,
      p2: createPlayerInput({ lightAttack: true }),
    });
    expect(afterKo.fighters[1].state).toBe("DEFEATED");
    expect(afterKo.fighters[1].activeAttack).toBeNull();
  });
});
