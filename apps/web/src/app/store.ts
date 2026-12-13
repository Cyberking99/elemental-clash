import { create } from "zustand";
import {
  DEFAULT_KEY_BINDINGS,
  type GameSceneKey,
  type TwoPlayerKeyBindings,
} from "@elemental-clash/shared";

interface AppUiState {
  activeScene: GameSceneKey;
  showControls: boolean;
  keyBindings: TwoPlayerKeyBindings;
  setActiveScene: (scene: GameSceneKey) => void;
  toggleControls: () => void;
}

/**
 * Low-frequency application UI state only.
 * Per-frame combat & physics state stays strictly inside Phaser / game-core.
 */
export const useAppStore = create<AppUiState>((set) => ({
  activeScene: "BootScene",
  showControls: true,
  keyBindings: DEFAULT_KEY_BINDINGS,
  setActiveScene: (scene) => set({ activeScene: scene }),
  toggleControls: () => set((state) => ({ showControls: !state.showControls })),
}));
