import Phaser from "phaser";
import type { ArenaBoundsConfig } from "@elemental-clash/shared";

interface AmbientMote {
  readonly shape: Phaser.GameObjects.Arc;
  readonly baseX: number;
  readonly baseY: number;
  readonly speedY: number;
  readonly driftX: number;
  readonly phase: number;
}

export class ArenaRenderer {
  private readonly scene: Phaser.Scene;
  private readonly arena: ArenaBoundsConfig;
  private motes: AmbientMote[] = [];

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig) {
    this.scene = scene;
    this.arena = arena;
  }

  renderStaticBackdrop(): void {
    const { width, height, groundY, leftBound, rightBound } = this.arena;
    const horizonY = 670;

    // Layer 0: Deep twilight sky (slowest parallax)
    const sky = this.scene.add.graphics().setDepth(0).setScrollFactor(0.15, 0.15);
    sky.fillGradientStyle(0x070c1a, 0x091326, 0x1e293b, 0x162238, 1);
    sky.fillRect(-200, -100, width + 400, horizonY + 140);

    // Dual-element horizon atmospheric glow (warm ember left, cool tide right)
    sky.fillStyle(0xf97316, 0.08);
    sky.fillCircle(width * 0.22, horizonY - 40, 320);
    sky.fillStyle(0x38bdf8, 0.08);
    sky.fillCircle(width * 0.78, horizonY - 40, 320);

    // Celestial moon & halo
    sky.fillStyle(0xf59e0b, 0.08);
    sky.fillCircle(width / 2, 330, 230);
    sky.fillStyle(0xfef3c7, 0.15);
    sky.fillCircle(width / 2, 330, 118);

    // Layer 1: Far mountain ridge (parallax 0.38)
    const farMountains = this.scene.add.graphics().setDepth(5).setScrollFactor(0.38, 0.45);
    farMountains.fillStyle(0x0f172a, 0.96);
    farMountains.beginPath();
    farMountains.moveTo(-180, horizonY + 40);
    farMountains.lineTo(140, 440);
    farMountains.lineTo(420, 560);
    farMountains.lineTo(710, 385);
    farMountains.lineTo(960, 515);
    farMountains.lineTo(1230, 375);
    farMountains.lineTo(1520, 535);
    farMountains.lineTo(1790, 425);
    farMountains.lineTo(width + 180, horizonY + 40);
    farMountains.closePath();
    farMountains.fillPath();

    // Layer 2: Midground elemental sanctuary columns (parallax 0.68)
    const temple = this.scene.add.graphics().setDepth(10).setScrollFactor(0.68, 0.75);
    const pillarPositions = [220, 560, 1360, 1700];
    const pillarAccents = [0xf97316, 0x84cc16, 0xe2e8f0, 0x38bdf8];

    pillarPositions.forEach((px, idx) => {
      temple.fillStyle(0x162033, 0.94);
      temple.fillRect(px - 34, 340, 68, horizonY - 330);
      temple.fillStyle(0x1e293b, 1);
      temple.fillRect(px - 44, 330, 88, 24);
      // Elemental rune glow strip
      temple.fillStyle(pillarAccents[idx]!, 0.55);
      temple.fillRect(px - 6, 388, 12, 185);
      temple.fillStyle(pillarAccents[idx]!, 0.14);
      temple.fillCircle(px, 475, 42);
    });

    temple.fillStyle(0x1e293b, 1);
    temple.fillRect(-160, horizonY - 18, width + 320, 26);

    // Layer 3: 2.5D perspective stone floor plane (scrollFactor 1.0 — world space)
    const floor = this.scene.add.graphics().setDepth(20);
    floor.fillGradientStyle(0x1e293b, 0x1e293b, 0x0b1120, 0x0b1120, 1);
    floor.fillRect(-120, horizonY, width + 240, height - horizonY + 120);

    const floorTopY = groundY - 95;
    const floorBottomY = groundY + 115;
    floor.fillStyle(0x273449, 0.58);
    floor.fillRect(leftBound, floorTopY, rightBound - leftBound, floorBottomY - floorTopY);

    // Perspective stone grid converging to vanishing point
    const vanishX = width / 2;
    const vanishY = horizonY - 240;
    floor.lineStyle(1.5, 0x475569, 0.35);

    for (let x = leftBound; x <= rightBound; x += 164) {
      const topX = vanishX + ((x - vanishX) * (floorTopY - vanishY)) / (floorBottomY - vanishY);
      floor.beginPath();
      floor.moveTo(topX, floorTopY);
      floor.lineTo(x, floorBottomY);
      floor.strokePath();
    }

    for (const y of [floorTopY, groundY - 48, groundY, groundY + 48, floorBottomY]) {
      const isMainLine = y === groundY;
      floor.lineStyle(
        isMainLine ? 2.5 : 1.2,
        isMainLine ? 0x64748b : 0x334155,
        isMainLine ? 0.72 : 0.45,
      );
      floor.beginPath();
      floor.moveTo(leftBound, y);
      floor.lineTo(rightBound, y);
      floor.strokePath();
    }

    // Center elemental medallion
    floor.lineStyle(2, 0x94a3b8, 0.38);
    floor.strokeEllipse(width / 2, groundY, 210, 56);
    floor.lineStyle(2, 0xf59e0b, 0.28);
    floor.strokeEllipse(width / 2, groundY, 130, 34);

    // Layer 4: Arena left/right boundary obelisks
    const bounds = this.scene.add.graphics().setDepth(30);
    for (const bx of [leftBound, rightBound]) {
      bounds.fillStyle(0x0f172a, 0.92);
      bounds.fillRoundedRect(bx - 12, floorTopY - 125, 24, floorBottomY - floorTopY + 125, 6);
      bounds.lineStyle(2, 0xf59e0b, 0.65);
      bounds.strokeRoundedRect(bx - 12, floorTopY - 125, 24, floorBottomY - floorTopY + 125, 6);
    }

    // Layer 5: Foreground 2.5D framing silhouettes (faster parallax > 1.0 for depth!)
    const foreground = this.scene.add.graphics().setDepth(350).setScrollFactor(1.16, 1.0);
    foreground.fillStyle(0x020617, 0.72);
    foreground.fillRoundedRect(-48, height - 210, 118, 240, 14);
    foreground.fillRoundedRect(width - 70, height - 210, 118, 240, 14);
    foreground.lineStyle(2, 0xf97316, 0.28);
    foreground.strokeRoundedRect(-48, height - 210, 118, 240, 14);
    foreground.lineStyle(2, 0x38bdf8, 0.28);
    foreground.strokeRoundedRect(width - 70, height - 210, 118, 240, 14);

    this.spawnAmbientMotes();
  }

  update(timeMs: number): void {
    const t = timeMs / 1000;
    for (const mote of this.motes) {
      const cycleY = ((t * mote.speedY + mote.phase * 60) % 420);
      mote.shape.y = mote.baseY - cycleY;
      mote.shape.x = mote.baseX + Math.sin(t * 1.4 + mote.phase) * mote.driftX;
      const alpha = Math.sin((cycleY / 420) * Math.PI) * 0.42;
      mote.shape.setAlpha(Math.max(0, alpha));
    }
  }

  destroy(): void {
    for (const mote of this.motes) {
      mote.shape.destroy();
    }
    this.motes = [];
  }

  private spawnAmbientMotes(): void {
    const palette = [0xf97316, 0xfbbf24, 0x38bdf8, 0xbae6fd];
    for (let i = 0; i < 20; i += 1) {
      const isLeft = i % 2 === 0;
      const baseX = isLeft
        ? 160 + (i * 78) % 720
        : 1040 + (i * 83) % 720;
      const baseY = 760 + (i % 4) * 28;
      const color = palette[isLeft ? i % 2 : 2 + (i % 2)]!;
      const shape = this.scene.add
        .circle(baseX, baseY, 2.5 + (i % 3), color, 0.35)
        .setDepth(15)
        .setScrollFactor(0.55, 0.6);

      this.motes.push({
        shape,
        baseX,
        baseY,
        speedY: 28 + (i % 5) * 9,
        driftX: 16 + (i % 4) * 6,
        phase: i * 0.85,
      });
    }
  }
}
