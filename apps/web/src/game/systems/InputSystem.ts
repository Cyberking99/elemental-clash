import {
  collectBoundKeyCodes,
  DEFAULT_KEY_BINDINGS,
  type KeyBindings,
  type TwoPlayerKeyBindings,
} from "@elemental-clash/shared";
import type { ArenaInputs, PlayerInput } from "@elemental-clash/game-core";

export class InputSystem {
  private readonly pressedCodes = new Set<string>();
  private bindings: TwoPlayerKeyBindings;
  private boundCodes: Set<string>;

  private readonly handleKeyDown: (event: KeyboardEvent) => void;
  private readonly handleKeyUp: (event: KeyboardEvent) => void;
  private readonly handleBlur: () => void;

  constructor(bindings: TwoPlayerKeyBindings = DEFAULT_KEY_BINDINGS) {
    this.bindings = bindings;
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
    };

    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
  }

  setBindings(bindings: TwoPlayerKeyBindings): void {
    this.bindings = bindings;
    this.boundCodes = collectBoundKeyCodes(bindings);
    this.pressedCodes.clear();
  }

  sampleInputs(): ArenaInputs {
    return {
      p1: this.sampleSlot(this.bindings.p1),
      p2: this.sampleSlot(this.bindings.p2),
    };
  }

  destroy(): void {
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    this.pressedCodes.clear();
  }

  private sampleSlot(slotBindings: KeyBindings): PlayerInput {
    return {
      left: this.pressedCodes.has(slotBindings.left),
      right: this.pressedCodes.has(slotBindings.right),
      jump: this.pressedCodes.has(slotBindings.jump),
      crouch: this.pressedCodes.has(slotBindings.crouch),
      lightAttack: this.pressedCodes.has(slotBindings.lightAttack),
      heavyAttack: this.pressedCodes.has(slotBindings.heavyAttack),
      block: this.pressedCodes.has(slotBindings.block),
      special: this.pressedCodes.has(slotBindings.special),
      ultimate: this.pressedCodes.has(slotBindings.ultimate),
    };
  }
}
