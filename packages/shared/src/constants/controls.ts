import type { PlayerSlot } from "./arena.js";

export type InputActionName =
  | "left"
  | "right"
  | "jump"
  | "crouch"
  | "lightAttack"
  | "heavyAttack"
  | "block"
  | "special"
  | "ultimate";

export type KeyBindings = Record<InputActionName, string>;

export type TwoPlayerKeyBindings = Record<PlayerSlot, KeyBindings>;

/**
 * Physical KeyboardEvent.code bindings so ShiftLeft/ShiftRight and
 * non-QWERTY layouts map predictably without browser ambiguity.
 */
export const DEFAULT_KEY_BINDINGS: TwoPlayerKeyBindings = {
  p1: {
    left: "KeyA",
    right: "KeyD",
    jump: "KeyW",
    crouch: "KeyS",
    lightAttack: "KeyJ",
    heavyAttack: "KeyK",
    special: "KeyL",
    block: "ShiftLeft",
    ultimate: "Space",
  },
  p2: {
    left: "ArrowLeft",
    right: "ArrowRight",
    jump: "ArrowUp",
    crouch: "ArrowDown",
    lightAttack: "KeyN",
    heavyAttack: "KeyM",
    special: "Comma",
    block: "ShiftRight",
    ultimate: "ControlRight",
  },
};

export function collectBoundKeyCodes(bindings: TwoPlayerKeyBindings): Set<string> {
  const codes = new Set<string>();
  for (const slot of ["p1", "p2"] as const) {
    for (const code of Object.values(bindings[slot])) {
      codes.add(code);
    }
  }
  return codes;
}
