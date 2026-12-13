import { describe, expect, it } from "vitest";
import { FIXED_DT } from "@elemental-clash/shared";
import {
  createInitialArenaWorld,
  createPlayerInput,
  EMPTY_PLAYER_INPUT,
  ROUND_COUNTDOWN_FRAMES,
  ROUND_OVER_PAUSE_FRAMES,
  stepArenaWorld,
  type ArenaWorldState,
} from "@elemental-clash/game-core";

function createCloseKoWorld(world: ArenaWorldState, p2Health = 5): ArenaWorldState {
  const centerX = world.arena.width / 2;
  return {
    ...world,
    fighters: [
      { ...world.fighters[0], transform: { ...world.fighters[0].transform, x: centerX - 58 }, facing: "right" },
      { ...world.fighters[1], transform: { ...world.fighters[1].transform, x: centerX + 58 }, facing: "left", health: p2Health },
    ],
  };
}

describe("Best-of-Three Round & Match System", () => {
  it("locks fighter movement during COUNTDOWN and emits round-start when FIGHTING begins", () => {
    let world = createInitialArenaWorld({ startInCountdown: true });
    const spawnX = world.fighters[0].transform.x;
    expect(world.roundPhase).toBe("COUNTDOWN");

    let roundStartEmitted = false;
    for (let i = 0; i < ROUND_COUNTDOWN_FRAMES; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: createPlayerInput({ right: true }), p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "round-start" && e.roundNumber === 1)) {
        roundStartEmitted = true;
      }
    }

    expect(roundStartEmitted).toBe(true);
    expect(world.roundPhase).toBe("FIGHTING");
    expect(world.fighters[0].transform.x).toBe(spawnX);

    // Once FIGHTING, movement works immediately
    const moved = stepArenaWorld(
      world,
      { p1: createPlayerInput({ right: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );
    expect(moved.fighters[0].transform.x).toBeGreaterThan(spawnX);
  });

  it("advances from Round 1 KO to Round 2 with energy carryover and crowns match winner after 2 round wins", () => {
    let world = createCloseKoWorld(createInitialArenaWorld({ roundsToWin: 2 }), 5);

    // Win Round 1
    world = stepArenaWorld(
      world,
      { p1: createPlayerInput({ lightAttack: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    for (let i = 0; i < 15; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.roundPhase === "ROUND_OVER") break;
    }

    expect(world.roundPhase).toBe("ROUND_OVER");
    expect(world.roundsWon).toEqual({ p1: 1, p2: 0 });
    expect(world.winnerSlot).toBeNull();
    const p1EnergyAtRoundEnd = world.fighters[0].energy;
    expect(p1EnergyAtRoundEnd).toBeGreaterThan(0);

    // Wait out hitstop + ROUND_OVER pause to reach Round 2 COUNTDOWN
    for (let i = 0; i < ROUND_OVER_PAUSE_FRAMES + 15; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.roundNumber === 2) break;
    }

    expect(world.roundNumber).toBe(2);
    expect(world.roundPhase).toBe("COUNTDOWN");
    // Health & spawn reset, energy carries over!
    expect(world.fighters[1].health).toBe(world.fighters[1].maxHealth);
    expect(world.fighters[0].energy).toBe(p1EnergyAtRoundEnd);

    // Finish Round 2 countdown
    for (let i = 0; i < ROUND_COUNTDOWN_FRAMES; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
    }
    expect(world.roundPhase).toBe("FIGHTING");

    // Win Round 2 -> MATCH_OVER
    world = createCloseKoWorld(world, 5);
    world = stepArenaWorld(
      world,
      { p1: createPlayerInput({ lightAttack: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    let matchEndEmitted = false;
    for (let i = 0; i < 15; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "match-end" && e.winnerSlot === "p1")) {
        matchEndEmitted = true;
        break;
      }
    }

    expect(matchEndEmitted).toBe(true);
    expect(world.roundsWon).toEqual({ p1: 2, p2: 0 });
    expect(world.roundPhase).toBe("MATCH_OVER");
    expect(world.winnerSlot).toBe("p1");
  });

  it("resolves Time Over by higher health percentage and awards draw when tied", () => {
    // Doran (118 HP) at 59/118 (50%) vs Aeris (90 HP) at 63/90 (70%) -> Aeris wins by %
    const base = createInitialArenaWorld({
      p1CharacterId: "doran",
      p2CharacterId: "aeris",
      roundDurationFrames: 1,
    });
    const uneven: ArenaWorldState = {
      ...base,
      fighters: [
        { ...base.fighters[0], health: 59 },
        { ...base.fighters[1], health: 63 },
      ],
    };

    const timedOut = stepArenaWorld(
      uneven,
      { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    expect(timedOut.roundPhase).toBe("ROUND_OVER");
    expect(timedOut.lastRoundWinner).toBe("p2");
    expect(timedOut.lastRoundEndReason).toBe("time-over");
    expect(timedOut.roundsWon).toEqual({ p1: 0, p2: 1 });

    // Equal percentages -> draw
    const tied = stepArenaWorld(
      createInitialArenaWorld({ roundDurationFrames: 1 }),
      { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );
    expect(tied.lastRoundWinner).toBe("draw");
    expect(tied.roundsWon).toEqual({ p1: 0, p2: 0 });
  });
});
