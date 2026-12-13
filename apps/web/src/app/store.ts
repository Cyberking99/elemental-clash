import { create } from "zustand";
import {
  DEFAULT_KEY_BINDINGS,
  type GameSceneKey,
  type MatchSummaryPayload,
  type PlayerSlot,
  type TwoPlayerKeyBindings,
} from "@elemental-clash/shared";
import type { CharacterId } from "@elemental-clash/game-core";

interface AppUiState {
  activeScene: GameSceneKey;
  showControls: boolean;
  debugHitboxes: boolean;
  audioMuted: boolean;
  audioVolume: number;
  selectedCharacters: Record<PlayerSlot, CharacterId>;
  matchSummary: MatchSummaryPayload | null;
  keyBindings: TwoPlayerKeyBindings;
  setActiveScene: (scene: GameSceneKey) => void;
  toggleControls: () => void;
  setDebugHitboxes: (enabled: boolean) => void;
  toggleMute: () => void;
  setAudioVolume: (volume: number) => void;
  selectCharacter: (slot: PlayerSlot, characterId: CharacterId) => void;
  setMatchSummary: (summary: MatchSummaryPayload | null) => void;
}

/**
 * Low-frequency application UI state only.
 * Per-frame combat, health, energy, timer, and physics state stay strictly inside Phaser / game-core.
 */
export const useAppStore = create<AppUiState>((set) => ({
  activeScene: "BootScene",
  showControls: true,
  debugHitboxes: false,
  audioMuted: false,
  audioVolume: 0.7,
  selectedCharacters: {
    p1: "kael",
    p2: "mira",
  },
  matchSummary: null,
  keyBindings: DEFAULT_KEY_BINDINGS,
  setActiveScene: (scene) =>
    set((state) => ({
      activeScene: scene,
      matchSummary: scene === "ResultsScene" || scene === "ArenaScene" ? state.matchSummary : null,
    })),
  toggleControls: () => set((state) => ({ showControls: !state.showControls })),
  setDebugHitboxes: (enabled) => set({ debugHitboxes: enabled }),
  toggleMute: () => set((state) => ({ audioMuted: !state.audioMuted })),
  setAudioVolume: (volume) =>
    set({ audioVolume: Math.max(0, Math.min(1, volume)) }),
  selectCharacter: (slot, characterId) =>
    set((state) => ({
      selectedCharacters: {
        ...state.selectedCharacters,
        [slot]: characterId,
      },
    })),
  setMatchSummary: (summary) => set({ matchSummary: summary }),
}));
