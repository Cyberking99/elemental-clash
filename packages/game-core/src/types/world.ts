import type { ArenaBoundsConfig, FighterPhysicsConfig } from "@elemental-clash/shared";
import type { FighterCoreState } from "./fighter.js";

export interface ArenaWorldState {
  readonly tick: number;
  readonly arena: ArenaBoundsConfig;
  readonly physics: FighterPhysicsConfig;
  readonly fighters: readonly [FighterCoreState, FighterCoreState];
}
