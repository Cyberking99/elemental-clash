import type { ArenaBoundsConfig, FighterPhysicsConfig, PlayerSlot } from "@elemental-clash/shared";
import type { CombatEvent, ProjectileEntity } from "./combat.js";
import type { FighterCoreState } from "./fighter.js";

export type RoundPhase = "COUNTDOWN" | "FIGHTING" | "ROUND_OVER" | "MATCH_OVER";

export interface RoundScore {
  readonly p1: number;
  readonly p2: number;
}

export interface ArenaWorldState {
  readonly tick: number;
  readonly arena: ArenaBoundsConfig;
  readonly physics: FighterPhysicsConfig;
  readonly fighters: readonly [FighterCoreState, FighterCoreState];
  readonly projectiles: readonly ProjectileEntity[];
  readonly events: readonly CombatEvent[];
  readonly hitstopFrames: number;
  readonly nextAttackInstanceId: number;
  readonly roundsToWin: number;
  readonly roundNumber: number;
  readonly roundPhase: RoundPhase;
  readonly roundPhaseFrames: number;
  readonly roundTimeRemainingFrames: number;
  readonly roundsWon: RoundScore;
  readonly lastRoundWinner: PlayerSlot | "draw" | null;
  readonly lastRoundEndReason: "ko" | "double-ko" | "time-over" | null;
  readonly winnerSlot: PlayerSlot | null;
}
