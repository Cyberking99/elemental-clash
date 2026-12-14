import {
  collectBoundKeyCodes,
  DEFAULT_KEY_BINDINGS,
  type KeyBindings,
  type TwoPlayerKeyBindings,
} from "@elemental-clash/shared";
import type { ArenaInputs, PlayerInput } from "@elemental-clash/game-core";
import { virtualInput, type VirtualInputState } from "./VirtualInputState.js";

export class InputSystem {
  private readonly pressedCodes = new Set<string>();
  private readonly virtualInputSource: VirtualInputState;
  private bindings: TwoPlayerKeyBindings;
  private boundCodes: Set<string>;

  private readonly handleKeyDown: (event: KeyboardEvent) => void;
  private readonly handleKeyUp: (event: KeyboardEvent) => void;
  private readonly handleBlur: () => void;
  private readonly handleVisibilityChange: () => void;

  constructor(
    bindings: TwoPlayerKeyBindings = DEFAULT_KEY_BINDINGS,
    virtualInputSource: VirtualInputState = virtualInput,
  ) {
    this.bindings = bindings;
    this.virtualInputSource = virtualInputSource;
    this.boundCodes = collectBoundKeyCodes(bindings);

    this.handleKeyDown = (event: KeyboardEvent) => {
      if (this.boundCodes.has(event.code)) {
        event.preventDefault();
        this.pressedCodes.add(event.code);
      }
    };

    this.handleKeyUp = (event: KeyboardEvent) => {
      if (this.boundCodes.has(event.code)) {
        event.preventDefault();
        this.pressedCodes.delete(event.code);
      }
    };

    this.handleBlur = () => {
      this.pressedCodes.clear();
      this.virtualInputSource.clearAll();
    };

    this.handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.hidden) {
        this.pressedCodes.clear();
        this.virtualInputSource.clearAll();
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this.handleKeyDown);
      window.addEventListener("keyup", this.handleKeyUp);
      window.addEventListener("blur", this.handleBlur);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  setBindings(bindings: TwoPlayerKeyBindings): void {
    this.bindings = bindings;
    this.boundCodes = collectBoundKeyCodes(bindings);
    this.pressedCodes.clear();
  }

  sampleInputs(): ArenaInputs {
    return {
      p1: this.sampleSlot(this.bindings.p1, true),
      p2: this.sampleSlot(this.bindings.p2, false),
    };
  }

  destroy(): void {
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", this.handleKeyDown);
      window.removeEventListener("keyup", this.handleKeyUp);
      window.removeEventListener("blur", this.handleBlur);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
    this.pressedCodes.clear();
    this.virtualInputSource.clearAll();
  }

  private sampleSlot(slotBindings: KeyBindings, includeVirtual: boolean): PlayerInput {
    const v = includeVirtual ? this.virtualInputSource : null;
    return {
      left: this.pressedCodes.has(slotBindings.left) || Boolean(v?.isActionActive("left")),
      right: this.pressedCodes.has(slotBindings.right) || Boolean(v?.isActionActive("right")),
      jump: this.pressedCodes.has(slotBindings.jump) || Boolean(v?.isActionActive("jump")),
      crouch: this.pressedCodes.has(slotBindings.crouch) || Boolean(v?.isActionActive("crouch")),
      lightAttack:
        this.pressedCodes.has(slotBindings.lightAttack) ||
        Boolean(v?.isActionActive("lightAttack")),
      heavyAttack:
        this.pressedCodes.has(slotBindings.heavyAttack) ||
        Boolean(v?.isActionActive("heavyAttack")),
      block: this.pressedCodes.has(slotBindings.block) || Boolean(v?.isActionActive("block")),
      special: this.pressedCodes.has(slotBindings.special) || Boolean(v?.isActionActive("special")),
      ultimate:
        this.pressedCodes.has(slotBindings.ultimate) || Boolean(v?.isActionActive("ultimate")),
    };
  }
}
