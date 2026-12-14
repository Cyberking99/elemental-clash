import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import { BootScene } from "./scenes/BootScene.js";
import { PreloadScene } from "./scenes/PreloadScene.js";
import { MenuScene } from "./scenes/MenuScene.js";
import { CharacterSelectScene } from "./scenes/CharacterSelectScene.js";
import { OnlineLobbyScene } from "./scenes/OnlineLobbyScene.js";
import { ArenaScene } from "./scenes/ArenaScene.js";
import { ResultsScene } from "./scenes/ResultsScene.js";

export function createPhaserConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: GAME_DESIGN_WIDTH,
    height: GAME_DESIGN_HEIGHT,
    backgroundColor: "#070b14",
    scale: {
      mode: Phaser.Scale.EXPAND,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_DESIGN_WIDTH,
      height: GAME_DESIGN_HEIGHT,
    },
    render: {
      antialias: true,
      pixelArt: false,
      powerPreference: "high-performance",
    },
    fps: {
      smoothStep: true,
    },
    scene: [
      BootScene,
      PreloadScene,
      MenuScene,
      CharacterSelectScene,
      OnlineLobbyScene,
      ArenaScene,
      ResultsScene,
    ],
  };
}
