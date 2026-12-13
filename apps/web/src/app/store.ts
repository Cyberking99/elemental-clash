import { create } from "zustand";
import {
  DEFAULT_KEY_BINDINGS,
  type GameSceneKey,
  type PlayerSlot,
  type TwoPlayerKeyBindings,
} from "@elemental-clash/shared";

export interface MatchWinnerBanner {
  readonly slot: PlayerSlot;
  readonly name: string;
}

interface AppUiState {
  activeScene: GameSceneKey;
  showControls: boolean;
  debugHitboxes: boolean;
  matchWinner: MatchWinnerBanner | null;
  keyBindings: TwoPlayerKeyBindings;
  setActiveScene: (scene: GameSceneKey) => void;
  toggleControls: () => void;
  setDebugHitboxes: (enabled: boolean) => void;
  setMatchWinner: (winner: MatchWinnerBanner | null) => void;
}

/**
 * Low-frequency application UI state only.
 * Per-frame combat, health, energy, and physics state stay strictly inside Phaser / game-core.
 */
export const useAppStore = create<AppUiState>((set) => ({
  activeScene: "BootScene",
  showControls: true,
  debugHitboxes: false,
  matchWinner: null,
  keyBindings: DEFAULT_KEY_BINDINGS,
  setActiveScene: (scene) => set({ activeScene: scene, matchWinner: null }),
  toggleControls: () => set((state) => ({ showControls: !state.showControls })),
  setDebugHitboxes: (enabled) => set({ debugHitboxes: enabled }),
  setMatchWinner: (winner) => set({ matchWinner: winner }),
}));
