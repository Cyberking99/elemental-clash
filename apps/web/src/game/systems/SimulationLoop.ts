import {
  FIXED_DT,
  MAX_FRAME_DELTA_SECONDS,
  type CpuDifficulty,
  type PlayerSlot,
} from "@elemental-clash/shared";
import {
  computeCpuInput,
  createInitialArenaWorld,
  stepArenaWorld,
  type ArenaInputs,
  type ArenaWorldState,
  type CombatEvent,
  type CreateArenaWorldOptions,
} from "@elemental-clash/game-core";

export interface CpuOpponentConfig {
  readonly slot: PlayerSlot;
  readonly difficulty: CpuDifficulty;
}

export interface SimulationStepResult {
  readonly world: ArenaWorldState;
  readonly events: readonly CombatEvent[];
  readonly ticksStepped: number;
}

export class SimulationLoop {
  private readonly initialOptions: CreateArenaWorldOptions;
  private readonly cpuOpponent?: CpuOpponentConfig;
  private world: ArenaWorldState;
  private accumulator = 0;

  constructor(
    options: CreateArenaWorldOptions = {},
    cpuOpponent?: CpuOpponentConfig,
    initialWorld?: ArenaWorldState,
  ) {
    this.initialOptions = options;
    this.cpuOpponent = cpuOpponent;
    this.world = initialWorld ?? createInitialArenaWorld(options);
  }

  getWorld(): ArenaWorldState {
    return this.world;
  }

  replaceWorld(world: ArenaWorldState, preserveAccumulator = false): void {
    this.world = world;
    if (!preserveAccumulator) {
      this.accumulator = 0;
    }
  }

  reset(): ArenaWorldState {
    this.world = createInitialArenaWorld(this.initialOptions);
    this.accumulator = 0;
    return this.world;
  }

  step(deltaMs: number, inputs: ArenaInputs): SimulationStepResult {
    const clampedSeconds = Math.min(Math.max(deltaMs, 0) / 1000, MAX_FRAME_DELTA_SECONDS);
    this.accumulator += clampedSeconds;

    const frameEvents: CombatEvent[] = [];
    let ticksStepped = 0;

    while (this.accumulator >= FIXED_DT) {
      const effectiveInputs: ArenaInputs = this.cpuOpponent
        ? {
            p1:
              this.cpuOpponent.slot === "p1"
                ? computeCpuInput(this.world, "p1", this.cpuOpponent.difficulty)
                : inputs.p1,
            p2:
              this.cpuOpponent.slot === "p2"
                ? computeCpuInput(this.world, "p2", this.cpuOpponent.difficulty)
                : inputs.p2,
          }
        : inputs;

      this.world = stepArenaWorld(this.world, effectiveInputs, FIXED_DT);
      if (this.world.events.length > 0) {
        frameEvents.push(...this.world.events);
      }
      this.accumulator -= FIXED_DT;
      ticksStepped += 1;
    }

    return {
      world: this.world,
      events: frameEvents,
      ticksStepped,
    };
  }
}
