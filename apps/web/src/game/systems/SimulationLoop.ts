import { FIXED_DT, MAX_FRAME_DELTA_SECONDS } from "@elemental-clash/shared";
import {
  createInitialArenaWorld,
  stepArenaWorld,
  type ArenaInputs,
  type ArenaWorldState,
  type CombatEvent,
} from "@elemental-clash/game-core";

export interface SimulationStepResult {
  readonly world: ArenaWorldState;
  readonly events: readonly CombatEvent[];
}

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

  step(deltaMs: number, inputs: ArenaInputs): SimulationStepResult {
    const clampedSeconds = Math.min(Math.max(deltaMs, 0) / 1000, MAX_FRAME_DELTA_SECONDS);
    this.accumulator += clampedSeconds;

    const frameEvents: CombatEvent[] = [];

    while (this.accumulator >= FIXED_DT) {
      this.world = stepArenaWorld(this.world, inputs, FIXED_DT);
      if (this.world.events.length > 0) {
        frameEvents.push(...this.world.events);
      }
      this.accumulator -= FIXED_DT;
    }

    return {
      world: this.world,
      events: frameEvents,
    };
  }
}
