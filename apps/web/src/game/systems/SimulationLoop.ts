import { FIXED_DT, MAX_FRAME_DELTA_SECONDS } from "@elemental-clash/shared";
import {
  createInitialArenaWorld,
  stepArenaWorld,
  type ArenaInputs,
  type ArenaWorldState,
} from "@elemental-clash/game-core";

export class SimulationLoop {
  private world: ArenaWorldState;
  private accumulator = 0;

  constructor(initialWorld: ArenaWorldState = createInitialArenaWorld()) {
    this.world = initialWorld;
  }

  getWorld(): ArenaWorldState {
    return this.world;
  }

  reset(): ArenaWorldState {
    this.world = createInitialArenaWorld({
      arena: this.world.arena,
      physics: this.world.physics,
    });
    this.accumulator = 0;
    return this.world;
  }

  step(deltaMs: number, inputs: ArenaInputs): ArenaWorldState {
    const clampedSeconds = Math.min(Math.max(deltaMs, 0) / 1000, MAX_FRAME_DELTA_SECONDS);
    this.accumulator += clampedSeconds;

    while (this.accumulator >= FIXED_DT) {
      this.world = stepArenaWorld(this.world, inputs, FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    return this.world;
  }
}
