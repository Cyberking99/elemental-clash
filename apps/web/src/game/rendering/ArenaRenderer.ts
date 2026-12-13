import Phaser from "phaser";
import type { ArenaBoundsConfig } from "@elemental-clash/shared";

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
  private motes: AmbientMote[] = [];
  private glows: PulsingGlow[] = [];

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig) {
    this.scene = scene;
    this.arena = arena;
  }

  renderStaticBackdrop(): void {
    const { width, height, groundY, leftBound, rightBound } = this.arena;
    const hasArtBg = this.scene.textures.exists("arena-sanctuary-bg");

    if (hasArtBg) {
      this.renderPaintedSanctuary(width, height, groundY, leftBound, rightBound);
    } else {
      this.renderProceduralFallback(width, height, groundY, leftBound, rightBound);
    }

    // Layer 4: Meshy 3D Elemental Shrine Props anchored at courtyard boundaries
    this.renderShrineProps(groundY, leftBound, rightBound);

    // Layer 5: Foreground 2.5D framing silhouettes (faster parallax > 1.0 for crisp depth)
    const foreground = this.scene.add.graphics().setDepth(350).setScrollFactor(1.16, 1.0);
    foreground.fillStyle(0x020617, 0.72);
    foreground.fillRoundedRect(-56, height - 195, 112, 230, 14);
    foreground.fillRoundedRect(width - 56, height - 195, 112, 230, 14);
    foreground.lineStyle(2, 0xf97316, 0.25);
    foreground.strokeRoundedRect(-56, height - 195, 112, 230, 14);
    foreground.lineStyle(2, 0x38bdf8, 0.25);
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

  private renderPaintedSanctuary(
    width: number,
    height: number,
    groundY: number,
    leftBound: number,
    rightBound: number,
  ): void {
    // Full-bleed painted 2.5D Elemental Sanctuary courtyard locked to world floor (zero foot sliding!)
    // Slight overscan (1.05x) guarantees camera shake never exposes black margins.
    this.scene.add
      .image(width / 2, height / 2, "arena-sanctuary-bg")
      .setDisplaySize(width * 1.05, height * 1.05)
      .setDepth(0);

    // Subtle atmospheric contrast glaze so brightly lit fighters pop cleanly in the foreground
    const atmosphere = this.scene.add.graphics().setDepth(8);
    atmosphere.fillGradientStyle(0x020617, 0x020617, 0x0f172a, 0x0f172a, 0.28, 0.28, 0.08, 0.08);
    atmosphere.fillRect(-100, -80, width + 200, groundY - 40);

    // Subtle parallax moonlit mist drifting across the mountain valley
    const valleyMist = this.scene.add
      .circle(width / 2, 460, 420, 0x94a3b8, 0.05)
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

    // Translucent 2.5D spatial grounding accents right over the painted stone tiles
    const floorAccents = this.scene.add.graphics().setDepth(20);
    // Subtle dark shadow band along the fighting line for razor-sharp foot grounding
    floorAccents.fillStyle(0x020617, 0.22);
    floorAccents.fillEllipse(width / 2, groundY + 4, rightBound - leftBound + 60, 48);

    // Delicate engraved center medallion ring
    floorAccents.lineStyle(2, 0xfbbf24, 0.24);
    floorAccents.strokeEllipse(width / 2, groundY + 2, 220, 48);
    floorAccents.lineStyle(1.5, 0x38bdf8, 0.2);
    floorAccents.strokeEllipse(width / 2, groundY + 2, 138, 30);
  }

  private renderShrineProps(groundY: number, leftBound: number, rightBound: number): void {
    const hasFireProp = this.scene.textures.exists("arena-prop-fire");
    const hasWaterProp = this.scene.textures.exists("arena-prop-water");

    // Left boundary: Meshy 3D Obsidian & Bronze Fire Brazier
    const fireX = leftBound - 38;
    const fireY = groundY + 18;
    if (hasFireProp) {
      // Ground contact shadow
      this.scene.add.ellipse(fireX, fireY - 2, 118, 24, 0x020617, 0.52).setDepth(24);
      // Warm ambient firelight aura behind brazier bowl
      const outerFireGlow = this.scene.add
        .circle(fireX, fireY - 196, 108, 0xf97316, 0.16)
        .setDepth(25)
        .setBlendMode(Phaser.BlendModes.ADD);
      const innerFireGlow = this.scene.add
        .circle(fireX, fireY - 196, 48, 0xfde047, 0.22)
        .setDepth(32)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.scene.add
        .image(fireX, fireY, "arena-prop-fire")
        .setOrigin(0.5, 0.96)
        .setScale(0.48)
        .setDepth(28);

      this.glows.push(
        {
          shape: outerFireGlow,
          baseAlpha: 0.16,
          amplitude: 0.055,
          baseScale: 1,
          scaleAmp: 0.09,
          speed: 5.2,
          phase: 0.4,
        },
        {
          shape: innerFireGlow,
          baseAlpha: 0.22,
          amplitude: 0.08,
          baseScale: 1,
          scaleAmp: 0.14,
          speed: 7.4,
          phase: 1.1,
        },
      );
    }

    // Right boundary: Meshy 3D Slate & Crystal Water Shrine Lantern Pillar
    const waterX = rightBound + 38;
    const waterY = groundY + 18;
    if (hasWaterProp) {
      this.scene.add.ellipse(waterX, waterY - 2, 108, 22, 0x020617, 0.52).setDepth(24);
      const outerWaterGlow = this.scene.add
        .circle(waterX, waterY - 188, 104, 0x38bdf8, 0.16)
        .setDepth(25)
        .setBlendMode(Phaser.BlendModes.ADD);
      const innerWaterGlow = this.scene.add
        .circle(waterX, waterY - 188, 42, 0xa5f3fc, 0.24)
        .setDepth(32)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.scene.add
        .image(waterX, waterY, "arena-prop-water")
        .setOrigin(0.5, 0.96)
        .setScale(0.5)
        .setDepth(28);

      this.glows.push(
        {
          shape: outerWaterGlow,
          baseAlpha: 0.15,
          amplitude: 0.045,
          baseScale: 1,
          scaleAmp: 0.07,
          speed: 3.1,
          phase: 2.0,
        },
        {
          shape: innerWaterGlow,
          baseAlpha: 0.23,
          amplitude: 0.07,
          baseScale: 1,
          scaleAmp: 0.1,
          speed: 4.0,
          phase: 2.8,
        },
      );
    }

    // Fallback boundary obelisks only if 3D prop textures are unavailable
    if (!hasFireProp && !hasWaterProp) {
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
    const firePalette = [0xf97316, 0xfbbf24, 0xfef08a];
    const waterPalette = [0x38bdf8, 0x67e8f9, 0xbae6fd];

    // Rising brazier embers on the left + sanctuary mist motes on the right
    for (let i = 0; i < 24; i += 1) {
      const isLeft = i % 2 === 0;
      const isBrazierSpark = i < 10;
      const baseX = isBrazierSpark
        ? isLeft
          ? leftBound - 38 + ((i * 19) % 48) - 24
          : rightBound + 38 + ((i * 23) % 48) - 24
        : isLeft
          ? 140 + ((i * 82) % 720)
          : 1060 + ((i * 87) % 720);
      const baseY = isBrazierSpark ? groundY - 175 : 740 + (i % 4) * 26;
      const color = isLeft
        ? firePalette[i % firePalette.length]!
        : waterPalette[i % waterPalette.length]!;

      const shape = this.scene.add
        .circle(baseX, baseY, isBrazierSpark ? 2.6 + (i % 2) : 2.2 + (i % 3), color, 0.45)
        .setDepth(isBrazierSpark ? 34 : 15)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScrollFactor(isBrazierSpark ? 1.0 : 0.65, isBrazierSpark ? 1.0 : 0.65);

      this.motes.push({
        shape,
        baseX,
        baseY,
        speedY: isBrazierSpark ? 48 + (i % 4) * 14 : 26 + (i % 5) * 9,
        driftX: isBrazierSpark ? 12 + (i % 3) * 5 : 18 + (i % 4) * 6,
        phase: i * 0.78,
        maxTravel: isBrazierSpark ? 210 : 410,
      });
    }
  }
}
