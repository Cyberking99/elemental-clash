import { describe, expect, it } from "vitest";
import {
  collectBoundKeyCodes,
  DEFAULT_KEY_BINDINGS,
  detectControlPreset,
  formatKeyCode,
  getPresetKeyBindings,
  INPUT_ACTION_ORDER,
  rebindKeyAction,
} from "@elemental-clash/shared";

describe("Configurable keybindings utilities", () => {
  it("formats physical KeyboardEvent.code labels cleanly", () => {
    expect(formatKeyCode("KeyA")).toBe("A");
    expect(formatKeyCode("ArrowLeft")).toBe("←");
    expect(formatKeyCode("ShiftLeft")).toBe("LShift");
    expect(formatKeyCode("ControlRight")).toBe("RCtrl");
    expect(formatKeyCode("Comma")).toBe(",");
  });

  it("rebinds an action cleanly and swaps conflicting keys across players", () => {
    // Rebind P1 lightAttack to KeyU (unused)
    const updated = rebindKeyAction(DEFAULT_KEY_BINDINGS, "p1", "lightAttack", "KeyU");
    expect(updated.p1.lightAttack).toBe("KeyU");
    expect(DEFAULT_KEY_BINDINGS.p1.lightAttack).toBe("KeyJ"); // immutable

    // Rebind P1 lightAttack to P2's lightAttack (KeyN) -> swaps instead of duplicating
    const swapped = rebindKeyAction(DEFAULT_KEY_BINDINGS, "p1", "lightAttack", "KeyN");
    expect(swapped.p1.lightAttack).toBe("KeyN");
    expect(swapped.p2.lightAttack).toBe("KeyJ");
  });

  it("ignores reserved browser/system keys like Escape or F1", () => {
    const unchanged = rebindKeyAction(DEFAULT_KEY_BINDINGS, "p1", "jump", "Escape");
    expect(unchanged).toBe(DEFAULT_KEY_BINDINGS);
  });

  it("provides collision-free WASD and D-Pad (Arrow Keys) presets and detects active preset", () => {
    const wasd = getPresetKeyBindings("wasd");
    const dpad = getPresetKeyBindings("dpad");

    expect(detectControlPreset(wasd)).toBe("wasd");
    expect(detectControlPreset(dpad)).toBe("dpad");
    expect(dpad.p1.left).toBe("ArrowLeft");
    expect(dpad.p1.lightAttack).toBe("KeyZ");

    // 9 actions x 2 players = 18 unique non-colliding key codes per preset
    expect(collectBoundKeyCodes(wasd).size).toBe(INPUT_ACTION_ORDER.length * 2);
    expect(collectBoundKeyCodes(dpad).size).toBe(INPUT_ACTION_ORDER.length * 2);

    const custom = rebindKeyAction(dpad, "p1", "special", "KeyV");
    expect(detectControlPreset(custom)).toBe("custom");
  });
});
