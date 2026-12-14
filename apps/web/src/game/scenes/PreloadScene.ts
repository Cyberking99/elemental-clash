import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import type { CharacterId } from "@elemental-clash/game-core";
import { gameBridge } from "../bridge.js";
import {
  BAKED_FIGHTER_SPRITES,
  getFighterAnimKey,
  getFighterTextureKey,
  type FighterSpriteManifest,
} from "../rendering/fighterSprites.js";
import { ARENA_STAGE_LIST } from "../rendering/stages.js";
import { attachCenteredDesignCamera } from "../rendering/viewport.js";
import { getSharedAudio } from "../systems/AudioSystem.js";

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super({ key: "PreloadScene" });
  }

  preload(): void {
    attachCenteredDesignCamera(this);
    gameBridge.emit("scene-changed", { scene: "PreloadScene" });
    getSharedAudio().preloadAssets();

    const centerX = GAME_DESIGN_WIDTH / 2;
    const centerY = GAME_DESIGN_HEIGHT / 2;
    const barWidth = 460;
    const barHeight = 16;

    const frame = this.add.graphics();
    frame.lineStyle(2, 0x475569, 1);
    frame.strokeRoundedRect(centerX - barWidth / 2, centerY - barHeight / 2, barWidth, barHeight, 8);

    const fill = this.add.graphics();

    this.add
      .text(centerX, centerY - 38, "LOADING ELEMENTAL CLASH...", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "20px",
        color: "#cbd5e1",
        letterSpacing: 4,
      })
      .setOrigin(0.5);

    this.load.on("progress", (value: number) => {
      fill.clear();
      fill.fillStyle(0xf59e0b, 1);
      fill.fillRoundedRect(
        centerX - barWidth / 2 + 2,
        centerY - barHeight / 2 + 2,
        Math.max(8, (barWidth - 4) * value),
        barHeight - 4,
        6,
      );
    });

    // Load all selectable 2.5D arena backdrops & Meshy 3D shrine props
    for (const stage of ARENA_STAGE_LIST) {
      if (!this.textures.exists(stage.bgTextureKey)) {
        this.load.image(stage.bgTextureKey, stage.bgAssetPath);
      }
      if (!this.textures.exists(stage.leftProp.textureKey)) {
        this.load.image(stage.leftProp.textureKey, stage.leftProp.assetPath);
      }
      if (!this.textures.exists(stage.rightProp.textureKey)) {
        this.load.image(stage.rightProp.textureKey, stage.rightProp.assetPath);
      }
    }

    // Load all baked Meshy 2.5D fighter sprite sheets
    for (const [charId, manifest] of Object.entries(BAKED_FIGHTER_SPRITES) as Array<
      [CharacterId, FighterSpriteManifest]
    >) {
      const textureKey = getFighterTextureKey(charId);
      if (!this.textures.exists(textureKey)) {
        this.load.spritesheet(
          textureKey,
          `./assets/characters/${charId}/spritesheet.webp`,
          {
            frameWidth: manifest.frameWidth,
            frameHeight: manifest.frameHeight,
          },
        );
      }
    }
  }

  create(): void {
    this.registerFighterAnimations();
    this.scene.start("MenuScene");
  }

  private registerFighterAnimations(): void {
    for (const [charId, manifest] of Object.entries(BAKED_FIGHTER_SPRITES) as Array<
      [CharacterId, FighterSpriteManifest]
    >) {
      const textureKey = getFighterTextureKey(charId);
      if (!this.textures.exists(textureKey)) continue;

      for (const [clipName, spec] of Object.entries(manifest.clips) as Array<
        [keyof FighterSpriteManifest["clips"], FighterSpriteManifest["clips"]["idle"]]
      >) {
        const animKey = getFighterAnimKey(charId, clipName);
        if (this.anims.exists(animKey)) continue;

        this.anims.create({
          key: animKey,
          frames: this.anims.generateFrameNumbers(textureKey, {
            start: spec.start,
            end: spec.end,
          }),
          frameRate: spec.fps,
          repeat: spec.repeat,
        });
      }
    }
  }
}
