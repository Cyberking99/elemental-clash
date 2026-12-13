import Phaser from "phaser";
import type { ArenaBoundsConfig } from "@elemental-clash/shared";
import {
  getArenaStage,
  type ArenaStageDefinition,
  type StageId,
  type StagePropSpec,
} from "./stages.js";

interface AmbientMote {
  readonly shape: Phaser.GameObjects.Arc;
  readonly baseX: number;
  readonly baseY: number;
  readonly speedY: number;
  readonly driftX: number;
  readonly phase: number;
  readonly maxTravel: number;
}

interface PulsingGlow {
  readonly shape: Phaser.GameObjects.Arc;
  readonly baseAlpha: number;
  readonly amplitude: number;
  readonly baseScale: number;
  readonly scaleAmp: number;
  readonly speed: number;
  readonly phase: number;
}

export class ArenaRenderer {
  private readonly scene: Phaser.Scene;
  private readonly arena: ArenaBoundsConfig;
  private readonly stage: ArenaStageDefinition;
  private motes: AmbientMote[] = [];
  private glows: PulsingGlow[] = [];

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig, stageId: StageId = "sanctuary") {
    this.scene = scene;
    this.arena = arena;
    this.stage = getArenaStage(stageId);
  }

  renderStaticBackdrop(): void {
    const { width, height, groundY, leftBound, rightBound } = this.arena;
    const hasArtBg = this.scene.textures.exists(this.stage.bgTextureKey);

    if (hasArtBg) {
      this.renderPaintedStage(width, height, groundY, leftBound, rightBound);
    } else {
      this.renderProceduralFallback(width, height, groundY, leftBound, rightBound);
    }

    // Layer 4: Stage-specific Meshy 3D Elemental Props anchored at courtyard boundaries
    this.renderShrineProps(groundY, leftBound, rightBound);

    // Layer 5: Foreground 2.5D framing silhouettes (faster parallax > 1.0 for crisp depth)
    const foreground = this.scene.add.graphics().setDepth(350).setScrollFactor(1.16, 1.0);
    foreground.fillStyle(0x020617, 0.72);
    foreground.fillRoundedRect(-56, height - 195, 112, 230, 14);
    foreground.fillRoundedRect(width - 56, height - 195, 112, 230, 14);
    foreground.lineStyle(2, this.stage.foregroundLeftAccent, 0.28);
    foreground.strokeRoundedRect(-56, height - 195, 112, 230, 14);
    foreground.lineStyle(2, this.stage.foregroundRightAccent, 0.28);
    foreground.strokeRoundedRect(width - 56, height - 195, 112, 230, 14);

    this.spawnAmbientMotes(groundY, leftBound, rightBound);
  }

  update(timeMs: number): void {
    const t = timeMs / 1000;
    for (const mote of this.motes) {
      const cycleY = (t * mote.speedY + mote.phase * 60) % mote.maxTravel;
      mote.shape.y = mote.baseY - cycleY;
      mote.shape.x = mote.baseX + Math.sin(t * 1.5 + mote.phase) * mote.driftX;
      const alpha = Math.sin((cycleY / mote.maxTravel) * Math.PI) * 0.55;
      mote.shape.setAlpha(Math.max(0, alpha));
    }

    for (const glow of this.glows) {
      const wave = Math.sin(t * glow.speed + glow.phase);
      glow.shape.setAlpha(glow.baseAlpha + wave * glow.amplitude);
      glow.shape.setScale(glow.baseScale + wave * glow.scaleAmp);
    }
  }

  destroy(): void {
    for (const mote of this.motes) {
      mote.shape.destroy();
    }
    for (const glow of this.glows) {
      glow.shape.destroy();
    }
    this.motes = [];
    this.glows = [];
  }

  private renderPaintedStage(
    width: number,
    height: number,
    groundY: number,
    leftBound: number,
    rightBound: number,
  ): void {
    // Full-bleed painted 2.5D stage locked to world floor (zero foot sliding!)
    this.scene.add
      .image(width / 2, height / 2, this.stage.bgTextureKey)
      .setDisplaySize(width * 1.05, height * 1.05)
      .setDepth(0);

    // Subtle atmospheric contrast glaze so fighters pop cleanly in the foreground
    const atmosphere = this.scene.add.graphics().setDepth(8);
    atmosphere.fillGradientStyle(
      0x020617,
      0x020617,
      0x0f172a,
      0x0f172a,
      this.stage.topScrimAlpha,
      this.stage.topScrimAlpha,
      0.08,
      0.08,
    );
    atmosphere.fillRect(-100, -80, width + 200, groundY - 40);

    // Subtle parallax mist drifting across the distant valley
    const valleyMist = this.scene.add
      .circle(width / 2, 460, 420, 0xf8fafc, 0.05)
      .setDepth(10)
      .setScrollFactor(0.5, 0.55);
    this.glows.push({
      shape: valleyMist,
      baseAlpha: 0.055,
      amplitude: 0.02,
      baseScale: 1,
      scaleAmp: 0.04,
      speed: 0.8,
      phase: 0,
    });

    // Translucent 2.5D spatial grounding accents right over the painted stone floor
    const floorAccents = this.scene.add.graphics().setDepth(20);
    floorAccents.fillStyle(0x020617, 0.22);
    floorAccents.fillEllipse(width / 2, groundY + 4, rightBound - leftBound + 60, 48);

    floorAccents.lineStyle(2, this.stage.centerRingPrimary, 0.25);
    floorAccents.strokeEllipse(width / 2, groundY + 2, 220, 48);
    floorAccents.lineStyle(1.5, this.stage.centerRingSecondary, 0.22);
    floorAccents.strokeEllipse(width / 2, groundY + 2, 138, 30);
  }

  private renderShrineProps(groundY: number, leftBound: number, rightBound: number): void {
    const leftOk = this.placeProp(this.stage.leftProp, leftBound - 38, groundY + 18, 0.4);
    const rightOk = this.placeProp(this.stage.rightProp, rightBound + 38, groundY + 18, 2.0);

    if (!leftOk && !rightOk) {
      const floorTopY = groundY - 95;
      const floorBottomY = groundY + 115;
      const bounds = this.scene.add.graphics().setDepth(30);
      for (const bx of [leftBound, rightBound]) {
        bounds.fillStyle(0x0f172a, 0.92);
        bounds.fillRoundedRect(bx - 12, floorTopY - 125, 24, floorBottomY - floorTopY + 125, 6);
        bounds.lineStyle(2, 0xf59e0b, 0.65);
        bounds.strokeRoundedRect(bx - 12, floorTopY - 125, 24, floorBottomY - floorTopY + 125, 6);
      }
    }
  }

  private placeProp(spec: StagePropSpec, x: number, y: number, phaseOffset: number): boolean {
    if (!this.scene.textures.exists(spec.textureKey)) return false;

    this.scene.add.ellipse(x, y - 2, 114, 24, 0x020617, 0.52).setDepth(24);

    const outerGlow = this.scene.add
      .circle(x, y - spec.glowOffsetY, 106, spec.outerGlowColor, 0.16)
      .setDepth(25)
      .setBlendMode(Phaser.BlendModes.ADD);
    const innerGlow = this.scene.add
      .circle(x, y - spec.glowOffsetY, 44, spec.innerGlowColor, 0.22)
      .setDepth(32)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.scene.add
      .image(x, y, spec.textureKey)
      .setOrigin(0.5, 0.96)
      .setScale(spec.scale)
      .setDepth(28);

    this.glows.push(
      {
        shape: outerGlow,
        baseAlpha: 0.16,
        amplitude: 0.05,
        baseScale: 1,
        scaleAmp: 0.08,
        speed: spec.glowSpeed,
        phase: phaseOffset,
      },
      {
        shape: innerGlow,
        baseAlpha: 0.22,
        amplitude: 0.075,
        baseScale: 1,
        scaleAmp: 0.12,
        speed: spec.glowSpeed * 1.35,
        phase: phaseOffset + 0.7,
      },
    );
    return true;
  }

  private renderProceduralFallback(
    width: number,
    height: number,
    groundY: number,
    leftBound: number,
    rightBound: number,
  ): void {
    const horizonY = 670;
    const sky = this.scene.add.graphics().setDepth(0).setScrollFactor(0.15, 0.15);
    sky.fillGradientStyle(0x070c1a, 0x091326, 0x1e293b, 0x162238, 1);
    sky.fillRect(-200, -100, width + 400, horizonY + 140);

    const floor = this.scene.add.graphics().setDepth(20);
    floor.fillGradientStyle(0x1e293b, 0x1e293b, 0x0b1120, 0x0b1120, 1);
    floor.fillRect(-120, horizonY, width + 240, height - horizonY + 120);

    floor.lineStyle(2, 0x64748b, 0.6);
    floor.beginPath();
    floor.moveTo(leftBound, groundY);
    floor.lineTo(rightBound, groundY);
    floor.strokePath();
  }

  private spawnAmbientMotes(groundY: number, leftBound: number, rightBound: number): void {
    const leftPalette = this.stage.leftMoteColors;
    const rightPalette = this.stage.rightMoteColors;

    for (let i = 0; i < 24; i += 1) {
      const isLeft = i % 2 === 0;
      const isPropSpark = i < 10;
      const baseX = isPropSpark
        ? isLeft
          ? leftBound - 38 + ((i * 19) % 48) - 24
          : rightBound + 38 + ((i * 23) % 48) - 24
        : isLeft
          ? 140 + ((i * 82) % 720)
          : 1060 + ((i * 87) % 720);
      const baseY = isPropSpark ? groundY - 172 : 740 + (i % 4) * 26;
      const color = isLeft
        ? leftPalette[i % leftPalette.length]!
        : rightPalette[i % rightPalette.length]!;

      const shape = this.scene.add
        .circle(baseX, baseY, isPropSpark ? 2.6 + (i % 2) : 2.2 + (i % 3), color, 0.45)
        .setDepth(isPropSpark ? 34 : 15)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScrollFactor(isPropSpark ? 1.0 : 0.65, isPropSpark ? 1.0 : 0.65);

      this.motes.push({
        shape,
        baseX,
        baseY,
        speedY: isPropSpark ? 48 + (i % 4) * 14 : 26 + (i % 5) * 9,
        driftX: isPropSpark ? 12 + (i % 3) * 5 : 18 + (i % 4) * 6,
        phase: i * 0.78,
        maxTravel: isPropSpark ? 210 : 410,
      });
    }
  }
}
