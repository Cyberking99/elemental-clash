import { describe, expect, it, vi } from "vitest";
import { FIXED_DT, MAX_FRAME_DELTA_SECONDS } from "@elemental-clash/shared";
import { createPlayerInput, EMPTY_PLAYER_INPUT } from "@elemental-clash/game-core";
import { SimulationLoop } from "../../apps/web/src/game/systems/SimulationLoop.js";
import { GameBridge } from "../../apps/web/src/game/bridge.js";

describe("SimulationLoop fixed-timestep runner", () => {
  it("accumulates sub-frame deltas and advances deterministically at 60 Hz", () => {
    const loop = new SimulationLoop();
    const inputs = {
      p1: createPlayerInput({ right: true }),
      p2: EMPTY_PLAYER_INPUT,
    };

    // Half a tick (~8.33ms) should not advance simulation yet
    const afterHalf = loop.step((FIXED_DT * 1000) / 2, inputs);
    expect(afterHalf.world.tick).toBe(0);
    expect(afterHalf.events).toEqual([]);

    // Second half completes 1 full fixed tick
    const afterFull = loop.step((FIXED_DT * 1000) / 2 + 0.1, inputs);
    expect(afterFull.world.tick).toBe(1);
    expect(afterFull.world.fighters[0].transform.x).toBeGreaterThan(
      afterHalf.world.fighters[0].transform.x,
    );
  });

  it("clamps oversized frame deltas (e.g. tab switch) to prevent spiral of death", () => {
    const loop = new SimulationLoop();
    const { world } = loop.step(5000, {
      p1: createPlayerInput({ right: true }),
      p2: EMPTY_PLAYER_INPUT,
    });

    const maxExpectedTicks = Math.floor(MAX_FRAME_DELTA_SECONDS / FIXED_DT);
    expect(world.tick).toBeLessThanOrEqual(maxExpectedTicks);
    expect(world.tick).toBeGreaterThan(0);
  });

  it("resets fighter positions and tick counter cleanly", () => {
    const loop = new SimulationLoop();
    const initialX = loop.getWorld().fighters[0].transform.x;

    loop.step(100, {
      p1: createPlayerInput({ right: true }),
      p2: createPlayerInput({ left: true }),
    });
    expect(loop.getWorld().tick).toBeGreaterThan(0);

    const resetWorld = loop.reset();
    expect(resetWorld.tick).toBe(0);
    expect(resetWorld.fighters[0].transform.x).toBe(initialX);
  });
});

describe("GameBridge typed React <-> Phaser event bus", () => {
  it("delivers events to subscribers and stops after unsubscribe", () => {
    const bridge = new GameBridge();
    const handler = vi.fn();
    const unsubscribe = bridge.on("scene-changed", handler);

    bridge.emit("scene-changed", { scene: "MenuScene" });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ scene: "MenuScene" });

    unsubscribe();
    bridge.emit("scene-changed", { scene: "ArenaScene" });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
