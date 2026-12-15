import { create } from "zustand";
import {
  DEFAULT_KEY_BINDINGS,
  getPresetKeyBindings,
  rebindKeyAction,
  sanitizeDisplayName,
  type ControlPreset,
  type CpuDifficulty,
  type GameMode,
  type GameSceneKey,
  type InputActionName,
  type MatchSummaryPayload,
  type PlayerSlot,
  type TwoPlayerKeyBindings,
} from "@elemental-clash/shared";
import type { CharacterId } from "@elemental-clash/game-core";
import type { StageId } from "../game/rendering/stages.js";
import type { TouchControlsMode } from "../game/systems/VirtualInputState.js";
import type { PlatformPlayerInfo } from "../platform/opengame.js";

const STORAGE_KEY = "elemental-clash-settings-v1";

interface PersistedSettings {
  audioMuted?: boolean;
  audioVolume?: number;
  keyBindings?: TwoPlayerKeyBindings;
  touchControlsMode?: TouchControlsMode;
  customDisplayName?: string;
}

function loadPersistedSettings(): PersistedSettings {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PersistedSettings;
  } catch {
    return {};
  }
}

function savePersistedSettings(data: PersistedSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors in sandboxed/private browsing contexts
  }
}

const initialPersisted = loadPersistedSettings();

export type TrainingDummyMode = "stand" | "guard" | "cpu";

interface AppUiState {
  activeScene: GameSceneKey;
  paused: boolean;
  showControls: boolean;
  settingsOpen: boolean;
  debugHitboxes: boolean;
  audioMuted: boolean;
  audioVolume: number;
  gameMode: GameMode;
  cpuDifficulty: CpuDifficulty;
  trainingDummyMode: TrainingDummyMode;
  selectedStage: StageId;
  selectedCharacters: Record<PlayerSlot, CharacterId>;
  matchSummary: MatchSummaryPayload | null;
  platformPlayer: PlatformPlayerInfo | null;
  pendingRoomCode: string | null;
  touchControlsMode: TouchControlsMode;
  customDisplayName: string;
  keyBindings: TwoPlayerKeyBindings;
  setActiveScene: (scene: GameSceneKey) => void;
  setPaused: (paused: boolean) => void;
  toggleControls: () => void;
  setSettingsOpen: (open: boolean) => void;
  setDebugHitboxes: (enabled: boolean) => void;
  toggleMute: () => void;
  setAudioMuted: (muted: boolean) => void;
  setAudioVolume: (volume: number) => void;
  setGameMode: (mode: GameMode) => void;
  setCpuDifficulty: (difficulty: CpuDifficulty) => void;
  setTrainingDummyMode: (mode: TrainingDummyMode) => void;
  setSelectedStage: (stage: StageId) => void;
  rebindKey: (slot: PlayerSlot, action: InputActionName, code: string) => TwoPlayerKeyBindings;
  applyControlPreset: (preset: ControlPreset) => TwoPlayerKeyBindings;
  resetKeyBindings: () => TwoPlayerKeyBindings;
  selectCharacter: (slot: PlayerSlot, characterId: CharacterId) => void;
  setMatchSummary: (summary: MatchSummaryPayload | null) => void;
  setPlatformPlayer: (player: PlatformPlayerInfo | null) => void;
  setPendingRoomCode: (code: string | null) => void;
  setTouchControlsMode: (mode: TouchControlsMode) => void;
  setCustomDisplayName: (name: string) => void;
}

/**
 * Low-frequency application UI state only.
 * Per-frame combat, health, energy, timer, and physics state stay strictly inside Phaser / game-core.
 */
export const useAppStore = create<AppUiState>((set, get) => ({
  activeScene: "BootScene",
  paused: false,
  showControls: false,
  settingsOpen: false,
  debugHitboxes: false,
  audioMuted: initialPersisted.audioMuted ?? false,
  audioVolume: initialPersisted.audioVolume ?? 0.7,
  gameMode: "solo",
  cpuDifficulty: "normal",
  trainingDummyMode: "stand",
  selectedStage: "sanctuary",
  selectedCharacters: {
    p1: "kael",
    p2: "mira",
  },
  matchSummary: null,
  platformPlayer: null,
  pendingRoomCode: null,
  touchControlsMode: initialPersisted.touchControlsMode ?? "auto",
  customDisplayName: initialPersisted.customDisplayName ?? "",
  keyBindings: initialPersisted.keyBindings ?? DEFAULT_KEY_BINDINGS,
  setActiveScene: (scene) =>
    set((state) => ({
      activeScene: scene,
      paused: false,
      settingsOpen: false,
      matchSummary: scene === "ResultsScene" || scene === "ArenaScene" ? state.matchSummary : null,
    })),
  setPaused: (paused) => set({ paused }),
  toggleControls: () => set((state) => ({ showControls: !state.showControls })),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setDebugHitboxes: (enabled) => set({ debugHitboxes: enabled }),
  toggleMute: () =>
    set((state) => {
      const audioMuted = !state.audioMuted;
      savePersistedSettings({
        audioMuted,
        audioVolume: state.audioVolume,
        keyBindings: state.keyBindings,
        touchControlsMode: state.touchControlsMode,
        customDisplayName: state.customDisplayName,
      });
      return { audioMuted };
    }),
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setGameMode: (gameMode) => set({ gameMode }),
  setCpuDifficulty: (cpuDifficulty) => set({ cpuDifficulty }),
  setTrainingDummyMode: (trainingDummyMode) => set({ trainingDummyMode }),
  setSelectedStage: (selectedStage) => set({ selectedStage }),
  setAudioVolume: (volume) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(1, volume));
      savePersistedSettings({
        audioMuted: state.audioMuted,
        audioVolume: clamped,
        keyBindings: state.keyBindings,
        touchControlsMode: state.touchControlsMode,
        customDisplayName: state.customDisplayName,
      });
      return { audioVolume: clamped };
    }),
  rebindKey: (slot, action, code) => {
    const next = rebindKeyAction(get().keyBindings, slot, action, code);
    set({ keyBindings: next });
    savePersistedSettings({
      audioMuted: get().audioMuted,
      audioVolume: get().audioVolume,
      keyBindings: next,
      touchControlsMode: get().touchControlsMode,
      customDisplayName: get().customDisplayName,
    });
    return next;
  },
  applyControlPreset: (preset) => {
    const next = getPresetKeyBindings(preset);
    set({ keyBindings: next });
    savePersistedSettings({
      audioMuted: get().audioMuted,
      audioVolume: get().audioVolume,
      keyBindings: next,
      touchControlsMode: get().touchControlsMode,
      customDisplayName: get().customDisplayName,
    });
    return next;
  },
  resetKeyBindings: () => {
    const defaults: TwoPlayerKeyBindings = {
      p1: { ...DEFAULT_KEY_BINDINGS.p1 },
      p2: { ...DEFAULT_KEY_BINDINGS.p2 },
    };
    set({ keyBindings: defaults });
    savePersistedSettings({
      audioMuted: get().audioMuted,
      audioVolume: get().audioVolume,
      keyBindings: defaults,
      touchControlsMode: get().touchControlsMode,
      customDisplayName: get().customDisplayName,
    });
    return defaults;
  },
  selectCharacter: (slot, characterId) =>
    set((state) => ({
      selectedCharacters: {
        ...state.selectedCharacters,
        [slot]: characterId,
      },
    })),
  setMatchSummary: (summary) => set({ matchSummary: summary }),
  setPlatformPlayer: (player) => set({ platformPlayer: player }),
  setPendingRoomCode: (pendingRoomCode) => set({ pendingRoomCode }),
  setTouchControlsMode: (touchControlsMode) =>
    set((state) => {
      savePersistedSettings({
        audioMuted: state.audioMuted,
        audioVolume: state.audioVolume,
        keyBindings: state.keyBindings,
        touchControlsMode,
        customDisplayName: state.customDisplayName,
      });
      return { touchControlsMode };
    }),
  setCustomDisplayName: (raw) =>
    set((state) => {
      const customDisplayName = sanitizeDisplayName(raw);
      savePersistedSettings({
        audioMuted: state.audioMuted,
        audioVolume: state.audioVolume,
        keyBindings: state.keyBindings,
        touchControlsMode: state.touchControlsMode,
        customDisplayName,
      });
      return { customDisplayName };
    }),
}));
