import type { PlayerSlot } from "@elemental-clash/shared";

export interface PlayerInput {
  readonly left: boolean;
  readonly right: boolean;
  readonly jump: boolean;
  readonly crouch: boolean;
  readonly lightAttack: boolean;
  readonly heavyAttack: boolean;
  readonly block: boolean;
  readonly special: boolean;
  readonly ultimate: boolean;
}

export type ArenaInputs = Record<PlayerSlot, PlayerInput>;

export const EMPTY_PLAYER_INPUT: PlayerInput = {
  left: false,
  right: false,
  jump: false,
  crouch: false,
  lightAttack: false,
  heavyAttack: false,
  block: false,
  special: false,
  ultimate: false,
};

export function createPlayerInput(partial: Partial<PlayerInput> = {}): PlayerInput {
  return {
    ...EMPTY_PLAYER_INPUT,
    ...partial,
  };
}
