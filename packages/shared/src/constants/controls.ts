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

export const INPUT_ACTION_ORDER: readonly InputActionName[] = [
  "left",
  "right",
  "jump",
  "crouch",
  "lightAttack",
  "heavyAttack",
  "special",
  "block",
  "ultimate",
];

export const INPUT_ACTION_LABELS: Record<InputActionName, string> = {
  left: "Move Left",
  right: "Move Right",
  jump: "Jump",
  crouch: "Crouch",
  lightAttack: "Light Attack",
  heavyAttack: "Heavy Attack",
  special: "Elemental Special",
  block: "Block",
  ultimate: "Ultimate",
};

export type KeyBindings = Record<InputActionName, string>;

export type TwoPlayerKeyBindings = Record<PlayerSlot, KeyBindings>;

export const RESERVED_SYSTEM_KEY_CODES = new Set<string>([
  "Escape",
  "F1",
  "F5",
  "F11",
  "F12",
  "Tab",
  "MetaLeft",
  "MetaRight",
]);

export type ControlPreset = "wasd" | "dpad";

/**
 * Physical KeyboardEvent.code bindings so ShiftLeft/ShiftRight and
 * non-QWERTY layouts map predictably without browser ambiguity.
 */
export const KEY_BINDING_PRESETS: Record<ControlPreset, TwoPlayerKeyBindings> = {
  wasd: {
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
  },
  dpad: {
    p1: {
      left: "ArrowLeft",
      right: "ArrowRight",
      jump: "ArrowUp",
      crouch: "ArrowDown",
      lightAttack: "KeyZ",
      heavyAttack: "KeyX",
      special: "KeyC",
      block: "ShiftLeft",
      ultimate: "Space",
    },
    p2: {
      left: "KeyA",
      right: "KeyD",
      jump: "KeyW",
      crouch: "KeyS",
      lightAttack: "KeyJ",
      heavyAttack: "KeyK",
      special: "KeyL",
      block: "ShiftRight",
      ultimate: "ControlRight",
    },
  },
};

export const DEFAULT_KEY_BINDINGS: TwoPlayerKeyBindings = KEY_BINDING_PRESETS.wasd;

export function getPresetKeyBindings(preset: ControlPreset): TwoPlayerKeyBindings {
  const source = KEY_BINDING_PRESETS[preset];
  return {
    p1: { ...source.p1 },
    p2: { ...source.p2 },
  };
}

export function detectControlPreset(bindings: TwoPlayerKeyBindings): ControlPreset | "custom" {
  for (const preset of ["wasd", "dpad"] as const) {
    const candidate = KEY_BINDING_PRESETS[preset];
    const matchesP1 = INPUT_ACTION_ORDER.every((action) => bindings.p1[action] === candidate.p1[action]);
    const matchesP2 = INPUT_ACTION_ORDER.every((action) => bindings.p2[action] === candidate.p2[action]);
    if (matchesP1 && matchesP2) {
      return preset;
    }
  }
  return "custom";
}

export function collectBoundKeyCodes(bindings: TwoPlayerKeyBindings): Set<string> {
  const codes = new Set<string>();
  for (const slot of ["p1", "p2"] as const) {
    for (const code of Object.values(bindings[slot])) {
      codes.add(code);
    }
  }
  return codes;
}

/**
 * Updates a single action binding and swaps keys if the target code is already
 * bound elsewhere so two actions never silently collide.
 */
export function rebindKeyAction(
  bindings: TwoPlayerKeyBindings,
  slot: PlayerSlot,
  action: InputActionName,
  newCode: string,
): TwoPlayerKeyBindings {
  if (RESERVED_SYSTEM_KEY_CODES.has(newCode)) {
    return bindings;
  }

  const previousCode = bindings[slot][action];
  if (previousCode === newCode) {
    return bindings;
  }

  const next: Record<PlayerSlot, KeyBindings> = {
    p1: { ...bindings.p1 },
    p2: { ...bindings.p2 },
  };

  for (const otherSlot of ["p1", "p2"] as const) {
    for (const otherAction of INPUT_ACTION_ORDER) {
      if (next[otherSlot][otherAction] === newCode) {
        next[otherSlot][otherAction] = previousCode;
      }
    }
  }

  next[slot][action] = newCode;
  return next;
}

export function formatKeyCode(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  switch (code) {
    case "ArrowLeft":
      return "←";
    case "ArrowRight":
      return "→";
    case "ArrowUp":
      return "↑";
    case "ArrowDown":
      return "↓";
    case "ShiftLeft":
      return "LShift";
    case "ShiftRight":
      return "RShift";
    case "ControlLeft":
      return "LCtrl";
    case "ControlRight":
      return "RCtrl";
    case "Comma":
      return ",";
    case "Period":
      return ".";
    case "Slash":
      return "/";
    case "Semicolon":
      return ";";
    case "Space":
      return "Space";
    default:
      return code;
  }
}
