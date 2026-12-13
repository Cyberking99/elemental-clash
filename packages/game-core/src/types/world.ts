import type { ArenaBoundsConfig, FighterPhysicsConfig, PlayerSlot } from "@elemental-clash/shared";
import type { CombatEvent, ProjectileEntity } from "./combat.js";
import type { FighterCoreState } from "./fighter.js";

export interface ArenaWorldState {
  readonly tick: number;
  readonly arena: ArenaBoundsConfig;
  readonly physics: FighterPhysicsConfig;
  readonly fighters: readonly [FighterCoreState, FighterCoreState];
  readonly projectiles: readonly ProjectileEntity[];
  readonly events: readonly CombatEvent[];
  readonly hitstopFrames: number;
  readonly nextAttackInstanceId: number;
  readonly winnerSlot: PlayerSlot | null;
}
