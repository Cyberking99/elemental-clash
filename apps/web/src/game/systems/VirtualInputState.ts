import type { InputActionName } from "@elemental-clash/shared";
import type { PlayerInput } from "@elemental-clash/game-core";

export type TouchControlsMode = "auto" | "on" | "off";

/**
 * Multi-touch pointer-tracked virtual controller state.
 * Lives strictly outside React/Zustand so sampling inputs at 60 Hz causes zero React re-renders.
 * Keyed by PointerEvent.pointerId so simultaneous D-pad + attack presses never clobber each other
 * and pointercancel / lostpointercapture / blur always release cleanly.
 */
export class VirtualInputState {
  private readonly pointerActions = new Map<number, ReadonlySet<InputActionName>>();

  setPointerActions(pointerId: number, actions: readonly InputActionName[]): void {
    if (actions.length === 0) {
      this.pointerActions.delete(pointerId);
      return;
    }
    this.pointerActions.set(pointerId, new Set(actions));
  }

  releasePointer(pointerId: number): void {
    this.pointerActions.delete(pointerId);
  }

  clearAll(): void {
    this.pointerActions.clear();
  }

  hasActivePointers(): boolean {
    return this.pointerActions.size > 0;
  }

  isActionActive(action: InputActionName): boolean {
    for (const actions of this.pointerActions.values()) {
      if (actions.has(action)) {
        return true;
      }
    }
    return false;
  }

  sampleInput(): PlayerInput {
    return {
      left: this.isActionActive("left"),
      right: this.isActionActive("right"),
      jump: this.isActionActive("jump"),
      crouch: this.isActionActive("crouch"),
      lightAttack: this.isActionActive("lightAttack"),
      heavyAttack: this.isActionActive("heavyAttack"),
      block: this.isActionActive("block"),
      special: this.isActionActive("special"),
      ultimate: this.isActionActive("ultimate"),
    };
  }
}

export const virtualInput = new VirtualInputState();

/**
 * Maps a thumb offset from the D-pad center into fighting-game movement inputs.
 * Supports cardinal moves plus smooth diagonal jump-forward / jump-back.
 */
export function resolveDpadActions(
  dx: number,
  dy: number,
  radius: number,
): InputActionName[] {
  if (radius <= 0) return [];
  const dist = Math.hypot(dx, dy);
  if (dist < radius * 0.18) {
    return [];
  }

  const actions: InputActionName[] = [];
  if (dx < -radius * 0.24) {
    actions.push("left");
  } else if (dx > radius * 0.24) {
    actions.push("right");
  }

  if (dy < -radius * 0.34) {
    actions.push("jump");
  } else if (dy > radius * 0.34) {
    actions.push("crouch");
  }

  return actions;
}
