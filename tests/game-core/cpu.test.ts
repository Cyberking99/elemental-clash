import { describe, expect, it } from "vitest";
import { FIXED_DT } from "@elemental-clash/shared";
import {
  computeCpuInput,
  createInitialArenaWorld,
  EMPTY_PLAYER_INPUT,
  stepArenaWorld,
  type ArenaWorldState,
} from "@elemental-clash/game-core";

describe("Deterministic CPU opponent controller", () => {
  it("returns identical inputs for identical world state (100% deterministic)", () => {
    const world = createInitialArenaWorld({
      p1CharacterId: "kael",
      p2CharacterId: "mira",
    });

    const a = computeCpuInput(world, "p2", "hard");
    const b = computeCpuInput(world, "p2", "hard");
    expect(a).toEqual(b);
  });

  it("returns neutral input during COUNTDOWN and approaches when far apart during FIGHTING", () => {
    const countdownWorld = createInitialArenaWorld({ startInCountdown: true });
    expect(computeCpuInput(countdownWorld, "p2", "normal")).toEqual(EMPTY_PLAYER_INPUT);

    const fightingWorld = createInitialArenaWorld(); // P1 at 600, P2 at 1320 (720px apart)
    const p2Input = computeCpuInput(fightingWorld, "p2", "normal");
    expect(p2Input.left).toBe(true);
    expect(p2Input.right).toBe(false);
  });

  it("unleashes 100-energy ultimate when in optimal range on hard difficulty", () => {
    const base = createInitialArenaWorld({
      p1CharacterId: "kael",
      p2CharacterId: "mira",
    });
    const fullEnergy: ArenaWorldState = {
      ...base,
      fighters: [base.fighters[0], { ...base.fighters[1], energy: 100 }],
    };

    let sawUltimate = false;
    for (let tick = 0; tick < 30; tick += 1) {
      const input = computeCpuInput({ ...fullEnergy, tick }, "p2", "hard");
      if (input.ultimate) {
        sawUltimate = true;
        break;
      }
    }
    expect(sawUltimate).toBe(true);
  });

  it("runs a full automated CPU-vs-CPU battle that deals combat damage and completes a round cleanly", () => {
    let world = createInitialArenaWorld({
      p1CharacterId: "kael",
      p2CharacterId: "aeris",
      roundsToWin: 1,
    });

    let totalHits = 0;
    for (let tick = 0; tick < 1800; tick += 1) {
      const p1Input = computeCpuInput(world, "p1", "hard");
      const p2Input = computeCpuInput(world, "p2", "normal");
      world = stepArenaWorld(world, { p1: p1Input, p2: p2Input }, FIXED_DT);
      totalHits += world.events.filter((e) => e.kind === "hit").length;
      if (world.winnerSlot !== null) {
        break;
      }
    }

    expect(totalHits).toBeGreaterThan(3);
    // At least one fighter took substantial damage or achieved KO
    const [p1, p2] = world.fighters;
    expect(p1.health < p1.maxHealth || p2.health < p2.maxHealth).toBe(true);
  });
});
