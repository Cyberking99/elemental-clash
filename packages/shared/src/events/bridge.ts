import type { PlayerSlot } from "../constants/arena.js";

export type GameSceneKey = "BootScene" | "PreloadScene" | "MenuScene" | "ArenaScene";

export interface GameBridgeEvents {
  "scene-changed": { scene: GameSceneKey };
  "start-local-match": undefined;
  "return-to-menu": undefined;
  "reset-arena": undefined;
  "match-ended": { winnerSlot: PlayerSlot; winnerName: string };
  "toggle-debug-hitboxes": { enabled: boolean };
}

export type GameBridgeEventName = keyof GameBridgeEvents;

export type GameBridgeListener<K extends GameBridgeEventName> = (
  payload: GameBridgeEvents[K],
) => void;
