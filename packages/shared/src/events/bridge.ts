import type {
  CpuDifficulty,
  ElementType,
  GameMode,
  PlayerSlot,
} from "../constants/arena.js";
import type { TwoPlayerKeyBindings } from "../constants/controls.js";

export type GameSceneKey =
  | "BootScene"
  | "PreloadScene"
  | "MenuScene"
  | "CharacterSelectScene"
  | "OnlineLobbyScene"
  | "ArenaScene"
  | "ResultsScene";

export interface MatchSummaryPayload {
  readonly winnerSlot: PlayerSlot;
  readonly winnerName: string;
  readonly winnerElement: ElementType;
  readonly p1Name: string;
  readonly p2Name: string;
  readonly score: { readonly p1: number; readonly p2: number };
  readonly mode?: GameMode;
  readonly cpuDifficulty?: CpuDifficulty;
}

export interface GameBridgeEvents {
  "scene-changed": { scene: GameSceneKey };
  "open-character-select": undefined;
  "open-online-lobby": undefined;
  "start-local-match": undefined;
  "start-online-match": undefined;
  "return-to-menu": undefined;
  "reset-arena": undefined;
  "match-ended": MatchSummaryPayload;
  "toggle-debug-hitboxes": { enabled: boolean };
  "set-paused": { paused: boolean };
  "audio-settings-changed": { muted: boolean; volume: number };
  "keybindings-updated": { bindings: TwoPlayerKeyBindings };
}

export type GameBridgeEventName = keyof GameBridgeEvents;

export type GameBridgeListener<K extends GameBridgeEventName> = (
  payload: GameBridgeEvents[K],
) => void;
