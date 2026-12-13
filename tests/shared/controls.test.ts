import { describe, expect, it } from "vitest";
import {
  DEFAULT_KEY_BINDINGS,
  formatKeyCode,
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
});
