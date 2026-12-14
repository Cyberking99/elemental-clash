import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_KEY_BINDINGS } from "@elemental-clash/shared";
import { InputSystem } from "../../apps/web/src/game/systems/InputSystem.js";
import {
  resolveDpadActions,
  VirtualInputState,
} from "../../apps/web/src/game/systems/VirtualInputState.js";
import {
  isTouchMobileDevice,
  requestMobileFullscreenLandscape,
} from "../../apps/web/src/platform/mobileDisplay.js";

describe("VirtualInputState multi-touch pointer tracking", () => {
  it("tracks independent pointers simultaneously without clobbering on release", () => {
    const v = new VirtualInputState();
    v.setPointerActions(1, ["right", "jump"]);
    v.setPointerActions(2, ["lightAttack"]);

    expect(v.sampleInput()).toMatchObject({
      right: true,
      jump: true,
      lightAttack: true,
      left: false,
      heavyAttack: false,
    });

    // Releasing attack finger keeps D-pad finger active
    v.releasePointer(2);
    expect(v.sampleInput()).toMatchObject({
      right: true,
      jump: true,
      lightAttack: false,
    });

    // Sliding D-pad thumb switches directions smoothly
    v.setPointerActions(1, ["left", "crouch"]);
    expect(v.sampleInput()).toMatchObject({
      left: true,
      crouch: true,
      right: false,
      jump: false,
    });

    // Clear all flushes every active touch (blur / visibilitychange / touchcancel)
    v.clearAll();
    expect(v.hasActivePointers()).toBe(false);
    expect(v.sampleInput().left).toBe(false);
    expect(v.sampleInput().crouch).toBe(false);
  });

  it("merges virtual touch state into Player 1 inside InputSystem without leaking to Player 2", () => {
    const v = new VirtualInputState();
    const inputSystem = new InputSystem(DEFAULT_KEY_BINDINGS, v);

    v.setPointerActions(10, ["special"]);
    const sampled = inputSystem.sampleInputs();
    expect(sampled.p1.special).toBe(true);
    expect(sampled.p2.special).toBe(false);

    inputSystem.destroy();
    expect(v.hasActivePointers()).toBe(false);
  });
});

describe("resolveDpadActions thumb vector mapping", () => {
  it("ignores center deadzone and resolves cardinal and diagonal fighting-game moves", () => {
    expect(resolveDpadActions(5, 5, 80)).toEqual([]);
    expect(resolveDpadActions(-60, 0, 80)).toEqual(["left"]);
    expect(resolveDpadActions(60, 0, 80)).toEqual(["right"]);
    expect(resolveDpadActions(0, -60, 80)).toEqual(["jump"]);
    expect(resolveDpadActions(0, 60, 80)).toEqual(["crouch"]);
    expect(resolveDpadActions(55, -55, 80)).toEqual(["right", "jump"]);
    expect(resolveDpadActions(-55, -55, 80)).toEqual(["left", "jump"]);
  });
});

describe("requestMobileFullscreenLandscape helper", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("requests fullscreen with hidden navigationUI and locks landscape orientation", async () => {
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    const lock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("window", { screen: { orientation: { lock } } });
    vi.stubGlobal("document", {
      fullscreenElement: null,
      documentElement: { requestFullscreen },
    });

    const result = await requestMobileFullscreenLandscape();
    expect(requestFullscreen).toHaveBeenCalledWith({ navigationUI: "hide" });
    expect(lock).toHaveBeenCalledWith("landscape");
    expect(result).toEqual({ fullscreen: true, landscapeLocked: true });
  });

  it("treats phones/tablets as touch mobile devices but not touchscreen laptops with fine mouse pointers", () => {
    // Touchscreen laptop: fine pointer + hover + maxTouchPoints=10 -> NOT mobile touch-only
    vi.stubGlobal("window", {
      matchMedia: (q: string) => ({
        matches: q === "(pointer: fine)" || q === "(hover: hover)",
      }),
    });
    expect(isTouchMobileDevice()).toBe(false);

    // Phone/tablet: coarse primary pointer, no fine pointer or hover -> mobile touch device
    vi.stubGlobal("window", {
      matchMedia: (q: string) => ({
        matches: q === "(pointer: coarse)",
      }),
    });
    expect(isTouchMobileDevice()).toBe(true);
  });

  it("degrades safely when fullscreen or orientation lock is rejected or unsupported", async () => {
    vi.stubGlobal("window", { screen: {} });
    vi.stubGlobal("document", {
      fullscreenElement: null,
      documentElement: {
        requestFullscreen: vi.fn().mockRejectedValue(new Error("NotAllowedError")),
      },
    });

    const result = await requestMobileFullscreenLandscape();
    expect(result).toEqual({ fullscreen: false, landscapeLocked: false });
  });
});
