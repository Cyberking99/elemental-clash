import Phaser from "phaser";
import type { ArenaBoundsConfig } from "@elemental-clash/shared";

export class ArenaRenderer {
  private readonly scene: Phaser.Scene;
  private readonly arena: ArenaBoundsConfig;

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig) {
    this.scene = scene;
    this.arena = arena;
  }

  renderStaticBackdrop(): void {
    const { width, height, groundY, leftBound, rightBound } = this.arena;
    const horizonY = 670;

    // Layer 0: Sky gradient
    const sky = this.scene.add.graphics().setDepth(0);
    sky.fillGradientStyle(0x090e1c, 0x0b1328, 0x1e293b, 0x172033, 1);
    sky.fillRect(0, 0, width, horizonY);

    // Subtle atmospheric sun/moon glow
    sky.fillStyle(0xf59e0b, 0.08);
    sky.fillCircle(width / 2, 340, 220);
    sky.fillStyle(0xfef3c7, 0.14);
    sky.fillCircle(width / 2, 340, 120);

    // Layer 1: Far mountain ridge
    const farMountains = this.scene.add.graphics().setDepth(5);
    farMountains.fillStyle(0x0f172a, 0.95);
    farMountains.beginPath();
    farMountains.moveTo(0, horizonY);
    farMountains.lineTo(190, 440);
    farMountains.lineTo(430, 565);
    farMountains.lineTo(710, 390);
    farMountains.lineTo(960, 520);
    farMountains.lineTo(1230, 380);
    farMountains.lineTo(1520, 540);
    farMountains.lineTo(1760, 430);
    farMountains.lineTo(width, horizonY);
    farMountains.closePath();
    farMountains.fillPath();

    // Layer 2: Midground elemental sanctuary columns
    const temple = this.scene.add.graphics().setDepth(10);
    const pillarPositions = [240, 560, 1360, 1680];
    const pillarAccents = [0xf97316, 0x84cc16, 0xe2e8f0, 0x38bdf8];

    pillarPositions.forEach((px, idx) => {
      temple.fillStyle(0x162033, 0.92);
      temple.fillRect(px - 32, 350, 64, horizonY - 350);
      temple.fillStyle(0x1e293b, 1);
      temple.fillRect(px - 42, 340, 84, 24);
      temple.fillStyle(pillarAccents[idx]!, 0.45);
      temple.fillRect(px - 6, 390, 12, 180);
    });

    // Distant temple wall ledge
    temple.fillStyle(0x1e293b, 1);
    temple.fillRect(0, horizonY - 18, width, 24);

    // Layer 3: 2.5D perspective stone floor plane
    const floor = this.scene.add.graphics().setDepth(20);
    floor.fillGradientStyle(0x1e293b, 0x1e293b, 0x0b1120, 0x0b1120, 1);
    floor.fillRect(0, horizonY, width, height - horizonY);

    // Playable floor band highlight
    const floorTopY = groundY - 95;
    const floorBottomY = groundY + 115;
    floor.fillStyle(0x273449, 0.55);
    floor.fillRect(leftBound, floorTopY, rightBound - leftBound, floorBottomY - floorTopY);

    // Perspective stone grid lines converging toward vanishing point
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

    // Horizontal depth lines + fighting lane baseline
    for (const y of [floorTopY, groundY - 48, groundY, groundY + 48, floorBottomY]) {
      const isMainLine = y === groundY;
      floor.lineStyle(isMainLine ? 2.5 : 1.2, isMainLine ? 0x64748b : 0x334155, isMainLine ? 0.7 : 0.45);
      floor.beginPath();
      floor.moveTo(leftBound, y);
      floor.lineTo(rightBound, y);
      floor.strokePath();
    }

    // Center elemental floor medallion
    floor.lineStyle(2, 0x94a3b8, 0.35);
    floor.strokeEllipse(width / 2, groundY, 210, 56);
    floor.lineStyle(2, 0xf59e0b, 0.25);
    floor.strokeEllipse(width / 2, groundY, 130, 34);

    // Layer 4: Left and right arena boundary markers
    const bounds = this.scene.add.graphics().setDepth(30);
    for (const bx of [leftBound, rightBound]) {
      bounds.fillStyle(0x0f172a, 0.9);
      bounds.fillRoundedRect(bx - 12, floorTopY - 120, 24, floorBottomY - floorTopY + 120, 6);
      bounds.lineStyle(2, 0xf59e0b, 0.65);
      bounds.strokeRoundedRect(bx - 12, floorTopY - 120, 24, floorBottomY - floorTopY + 120, 6);
    }
  }
}
