import { FIXED_FPS, type PlayerSlot } from "@elemental-clash/shared";
import type { CombatEvent } from "../types/combat.js";
import type { FighterCoreState } from "../types/fighter.js";
import type { ArenaWorldState, RoundPhase, RoundScore } from "../types/world.js";

export const DEFAULT_ROUNDS_TO_WIN = 2;
export const ROUND_COUNTDOWN_FRAMES = 120; // 2.0s countdown so Round 1 & Fight callouts breathe cleanly
export const ROUND_OVER_PAUSE_FRAMES = 140; // ~2.3s between rounds for winner banner & announcement
export const DEFAULT_ROUND_DURATION_FRAMES = 99 * FIXED_FPS;

export function getRoundTimerSeconds(world: ArenaWorldState): number {
  return Math.max(0, Math.ceil(world.roundTimeRemainingFrames / FIXED_FPS));
}

export interface RoundResolution {
  readonly roundsWon: RoundScore;
  readonly roundPhase: RoundPhase;
  readonly roundPhaseFrames: number;
  readonly lastRoundWinner: PlayerSlot | "draw";
  readonly lastRoundEndReason: "ko" | "double-ko" | "time-over";
  readonly winnerSlot: PlayerSlot | null;
  readonly events: CombatEvent[];
}

export function resolveRoundOutcome(
  world: ArenaWorldState,
  p1: FighterCoreState,
  p2: FighterCoreState,
  timeExpired: boolean,
): RoundResolution | null {
  const p1Defeated = p1.health <= 0 || p1.state === "DEFEATED";
  const p2Defeated = p2.health <= 0 || p2.state === "DEFEATED";

  if (!p1Defeated && !p2Defeated && !timeExpired) {
    return null;
  }

  let winner: PlayerSlot | "draw";
  let reason: "ko" | "double-ko" | "time-over";

  if (p1Defeated && p2Defeated) {
    winner = "draw";
    reason = "double-ko";
  } else if (p1Defeated) {
    winner = "p2";
    reason = "ko";
  } else if (p2Defeated) {
    winner = "p1";
    reason = "ko";
  } else {
    reason = "time-over";
    const p1Ratio = p1.health / p1.maxHealth;
    const p2Ratio = p2.health / p2.maxHealth;
    if (p1Ratio > p2Ratio) {
      winner = "p1";
    } else if (p2Ratio > p1Ratio) {
      winner = "p2";
    } else {
      winner = "draw";
    }
  }

  const nextRoundsWon: RoundScore = {
    p1: world.roundsWon.p1 + (winner === "p1" ? 1 : 0),
    p2: world.roundsWon.p2 + (winner === "p2" ? 1 : 0),
  };

  const matchWinner: PlayerSlot | null =
    nextRoundsWon.p1 >= world.roundsToWin
      ? "p1"
      : nextRoundsWon.p2 >= world.roundsToWin
        ? "p2"
        : null;

  const events: CombatEvent[] = [
    {
      kind: "round-end",
      roundNumber: world.roundNumber,
      winner,
      reason,
    },
  ];

  if (matchWinner !== null) {
    events.push({
      kind: "match-end",
      winnerSlot: matchWinner,
      score: nextRoundsWon,
    });
  }

  return {
    roundsWon: nextRoundsWon,
    roundPhase: matchWinner !== null ? "MATCH_OVER" : "ROUND_OVER",
    roundPhaseFrames: matchWinner !== null ? 0 : ROUND_OVER_PAUSE_FRAMES,
    lastRoundWinner: winner,
    lastRoundEndReason: reason,
    winnerSlot: matchWinner,
    events,
  };
}
