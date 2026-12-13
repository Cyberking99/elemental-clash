import { describe, expect, it } from "vitest";
import { FIXED_DT } from "@elemental-clash/shared";
import {
  computeComboScaledDamage,
  createInitialArenaWorld,
  createPlayerInput,
  EMPTY_PLAYER_INPUT,
  FIRE_FLAME_SURGE_DEF,
  stepArenaWorld,
  WATER_TIDAL_WHIP_DEF,
  type ArenaWorldState,
} from "@elemental-clash/game-core";

function withEnergy(world: ArenaWorldState, p1Energy: number, p2Energy: number): ArenaWorldState {
  return {
    ...world,
    fighters: [
      { ...world.fighters[0], energy: p1Energy },
      { ...world.fighters[1], energy: p2Energy },
    ],
  };
}

describe("Fire and Water elemental special abilities", () => {
  it("spawns Kael's Flame Surge projectile, spends energy, hits Mira at range, and dissipates on impact", () => {
    const start = withEnergy(createInitialArenaWorld(), 40, 0);

    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ special: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    expect(world.fighters[0].state).toBe("SPECIAL_ATTACK");
    expect(world.fighters[0].energy).toBe(40 - FIRE_FLAME_SURGE_DEF.energyCost);

    let spawned = false;
    let hitCount = 0;

    for (let i = 0; i < 80; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "projectile-spawn")) {
        spawned = true;
      }
      hitCount += world.events.filter((e) => e.kind === "hit").length;
    }

    expect(spawned).toBe(true);
    expect(hitCount).toBe(1);
    const expectedFireDmg = computeComboScaledDamage(FIRE_FLAME_SURGE_DEF.damage, 1, "kael");
    expect(world.fighters[1].health).toBe(100 - expectedFireDmg);
    expect(world.projectiles.length).toBe(0);
  });

  it("allows Mira to block Kael's Flame Surge projectile for chip damage", () => {
    const start = withEnergy(createInitialArenaWorld(), 30, 0);
    const p2Block = createPlayerInput({ block: true });

    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ special: true }), p2: p2Block },
      FIXED_DT,
    );

    let blocked = false;
    for (let i = 0; i < 80; i += 1) {
      world = stepArenaWorld(world, { p1: EMPTY_PLAYER_INPUT, p2: p2Block }, FIXED_DT);
      if (world.events.some((e) => e.kind === "hit" && e.blocked)) {
        blocked = true;
      }
    }

    expect(blocked).toBe(true);
    expect(world.fighters[1].health).toBe(100 - FIRE_FLAME_SURGE_DEF.chipDamage);
    expect(world.projectiles.length).toBe(0);
  });

  it("expires Flame Surge cleanly if opponent jumps over it and it exceeds max range", () => {
    const base = withEnergy(createInitialArenaWorld(), 30, 0);
    // Place P2 far out of reach (near right edge) and keep jumping so projectile whiffs past maxRange
    const start: ArenaWorldState = {
      ...base,
      fighters: [
        { ...base.fighters[0], transform: { ...base.fighters[0].transform, x: 250 } },
        { ...base.fighters[1], transform: { ...base.fighters[1].transform, x: 1650 } },
      ],
    };

    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ special: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    for (let i = 0; i < 120; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
    }

    expect(world.projectiles.length).toBe(0);
    expect(world.fighters[1].health).toBe(100);
  });

  it("executes Mira's long-reach Tidal Whip special from mid-range and spends 20 energy", () => {
    const base = withEnergy(createInitialArenaWorld(), 0, 50);
    const centerX = base.arena.width / 2;
    // Distance 220px: beyond normal heavy range, within Mira's Tidal Whip reach
    const start: ArenaWorldState = {
      ...base,
      fighters: [
        { ...base.fighters[0], transform: { ...base.fighters[0].transform, x: centerX - 110 } },
        { ...base.fighters[1], transform: { ...base.fighters[1].transform, x: centerX + 110 } },
      ],
    };

    let world = stepArenaWorld(
      start,
      { p1: EMPTY_PLAYER_INPUT, p2: createPlayerInput({ special: true }) },
      FIXED_DT,
    );

    expect(world.fighters[1].state).toBe("SPECIAL_ATTACK");
    expect(world.fighters[1].energy).toBe(50 - WATER_TIDAL_WHIP_DEF.energyCost);

    let hitLanded = false;
    for (let i = 0; i < 35; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "hit" && e.attackerSlot === "p2")) {
        hitLanded = true;
      }
    }

    expect(hitLanded).toBe(true);
    expect(world.fighters[0].health).toBe(100 - WATER_TIDAL_WHIP_DEF.damage);
  });

  it("cancels opposing projectiles when they clash mid-air", () => {
    const base = withEnergy(createInitialArenaWorld(), 50, 50);
    // Give both fighters Fire element so both launch opposing Flame Surge projectiles
    const start: ArenaWorldState = {
      ...base,
      fighters: [
        base.fighters[0],
        { ...base.fighters[1], element: "fire" },
      ],
    };

    let world = stepArenaWorld(
      start,
      {
        p1: createPlayerInput({ special: true }),
        p2: createPlayerInput({ special: true }),
      },
      FIXED_DT,
    );

    let sawBothProjectiles = false;
    for (let i = 0; i < 80; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.projectiles.length === 2) {
        sawBothProjectiles = true;
      }
    }

    expect(sawBothProjectiles).toBe(true);
    expect(world.projectiles.length).toBe(0);
    expect(world.fighters[0].health).toBe(100);
    expect(world.fighters[1].health).toBe(100);
  });
});
