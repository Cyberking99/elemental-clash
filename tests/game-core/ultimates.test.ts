import { describe, expect, it } from "vitest";
import { FIXED_DT } from "@elemental-clash/shared";
import {
  AIR_TEMPEST_CYCLONE_DEF,
  computeComboScaledDamage,
  createInitialArenaWorld,
  createPlayerInput,
  EARTH_TECTONIC_EARTHQUAKE_DEF,
  EMPTY_PLAYER_INPUT,
  FIRE_INFERNO_NOVA_DEF,
  stepArenaWorld,
  WATER_TIDAL_WAVE_DEF,
  type ArenaWorldState,
  type CharacterId,
} from "@elemental-clash/game-core";

function createUltimateWorld(
  p1Char: CharacterId,
  p2Char: CharacterId,
  gap: number,
  p1Energy = 100,
  p2Energy = 0,
): ArenaWorldState {
  const base = createInitialArenaWorld({
    p1CharacterId: p1Char,
    p2CharacterId: p2Char,
  });
  const centerX = base.arena.width / 2;
  return {
    ...base,
    fighters: [
      { ...base.fighters[0], transform: { ...base.fighters[0].transform, x: centerX - gap / 2 }, energy: p1Energy },
      { ...base.fighters[1], transform: { ...base.fighters[1].transform, x: centerX + gap / 2 }, energy: p2Energy },
    ],
  };
}

describe("100-energy Elemental Ultimates", () => {
  it("rejects ultimate activation below 100 energy", () => {
    const start = createUltimateWorld("kael", "mira", 180, 99, 0);
    const next = stepArenaWorld(
      start,
      { p1: createPlayerInput({ ultimate: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    expect(next.fighters[0].state).toBe("IDLE");
    expect(next.fighters[0].energy).toBe(99);
    expect(next.fighters[0].activeAttack).toBeNull();
  });

  it("activates Kael's Inferno Nova at 100 energy, drains meter to 0, emits event, and lands heavy damage", () => {
    const start = createUltimateWorld("kael", "mira", 200, 100, 0);
    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ ultimate: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    expect(world.fighters[0].state).toBe("ULTIMATE");
    expect(world.fighters[0].energy).toBe(0);
    expect(
      world.events.some(
        (e) => e.kind === "ultimate-activated" && e.attackName === FIRE_INFERNO_NOVA_DEF.name,
      ),
    ).toBe(true);

    let hitLanded = false;
    for (let i = 0; i < 45; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "hit" && e.attackType === "ultimate")) {
        hitLanded = true;
      }
    }

    expect(hitLanded).toBe(true);
    const expected = computeComboScaledDamage(FIRE_INFERNO_NOVA_DEF.damage, 1, "kael");
    expect(world.fighters[1].health).toBe(start.fighters[1].maxHealth - expected);
  });

  it("launches Mira's Abyssal Tidal Wave projectile which crushes Kael's normal Flame Surge and hits Kael", () => {
    const start = createUltimateWorld("mira", "kael", 560, 100, 40);

    let world = stepArenaWorld(
      start,
      {
        p1: createPlayerInput({ ultimate: true }),
        p2: createPlayerInput({ special: true }),
      },
      FIXED_DT,
    );

    let hitLanded = false;
    for (let i = 0; i < 100; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "hit" && e.attackerSlot === "p1")) {
        hitLanded = true;
      }
    }

    expect(hitLanded).toBe(true);
    const expected = computeComboScaledDamage(WATER_TIDAL_WAVE_DEF.damage, 1, "mira");
    expect(world.fighters[1].health).toBe(start.fighters[1].maxHealth - expected);
  });

  it("hits grounded foes with Doran's Tectonic Earthquake, but allows agile jumping evasion", () => {
    // 1. Grounded target gets hit from wide mid-range
    const groundedStart = createUltimateWorld("doran", "aeris", 350, 100, 0);
    let groundedWorld = stepArenaWorld(
      groundedStart,
      { p1: createPlayerInput({ ultimate: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    for (let i = 0; i < 45; i += 1) {
      groundedWorld = stepArenaWorld(
        groundedWorld,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
    }

    const expected = computeComboScaledDamage(EARTH_TECTONIC_EARTHQUAKE_DEF.damage, 1, "doran");
    expect(groundedWorld.fighters[1].health).toBe(groundedStart.fighters[1].maxHealth - expected);

    // 2. Jumping Aeris clears the low ground fissure cleanly
    const jumpStart = createUltimateWorld("doran", "aeris", 350, 100, 0);
    let jumpWorld = stepArenaWorld(
      jumpStart,
      { p1: createPlayerInput({ ultimate: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    for (let i = 0; i < 45; i += 1) {
      // Aeris jumps right before Earthquake becomes active (startupFrames = 24)
      const shouldJump = i === 16;
      jumpWorld = stepArenaWorld(
        jumpWorld,
        { p1: EMPTY_PLAYER_INPUT, p2: createPlayerInput({ jump: shouldJump }) },
        FIXED_DT,
      );
    }

    expect(jumpWorld.fighters[1].health).toBe(jumpStart.fighters[1].maxHealth);
  });

  it("catches airborne opponents with Aeris's towering Tempest Cyclone", () => {
    const start = createUltimateWorld("aeris", "kael", 210, 100, 0);
    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ ultimate: true }), p2: createPlayerInput({ jump: true }) },
      FIXED_DT,
    );

    let hitLanded = false;
    for (let i = 0; i < 45; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "hit" && e.attackerSlot === "p1")) {
        hitLanded = true;
      }
    }

    expect(hitLanded).toBe(true);
    const expected = computeComboScaledDamage(AIR_TEMPEST_CYCLONE_DEF.damage, 1, "aeris");
    expect(world.fighters[1].health).toBe(start.fighters[1].maxHealth - expected);
  });
});
