import Phaser from "phaser";
import { GAME_DESIGN_WIDTH, type PlayerSlot } from "@elemental-clash/shared";
import type { ArenaWorldState, CombatEvent } from "@elemental-clash/game-core";

interface ComboBannerState {
  count: number;
  timerMs: number;
}

/**
 * Owns high-frequency 60 FPS fighting-game HUD inside Phaser so per-frame
 * health, trailing damage, energy, and combo state never touches React.
 */
export class HUDSystem {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly p1NameText: Phaser.GameObjects.Text;
  private readonly p2NameText: Phaser.GameObjects.Text;
  private readonly p1HpText: Phaser.GameObjects.Text;
  private readonly p2HpText: Phaser.GameObjects.Text;
  private readonly p1EnergyText: Phaser.GameObjects.Text;
  private readonly p2EnergyText: Phaser.GameObjects.Text;
  private readonly centerBadgeText: Phaser.GameObjects.Text;
  private readonly p1ComboText: Phaser.GameObjects.Text;
  private readonly p2ComboText: Phaser.GameObjects.Text;

  private p1TrailHealth = 100;
  private p2TrailHealth = 100;
  private readonly combos: Record<PlayerSlot, ComboBannerState> = {
    p1: { count: 0, timerMs: 0 },
    p2: { count: 0, timerMs: 0 },
  };

  private readonly barWidth = 680;
  private readonly barHeight = 32;
  private readonly energyWidth = 460;
  private readonly energyHeight = 14;
  private readonly barTopY = 82;
  private readonly centerX = GAME_DESIGN_WIDTH / 2;
  private readonly centerGap = 110;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(500);

    const leftStartX = this.centerX - this.centerGap - this.barWidth;
    const rightEndX = this.centerX + this.centerGap + this.barWidth;

    this.p1NameText = scene.add
      .text(leftStartX, this.barTopY - 30, "P1 · KAEL  [FIRE]", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "20px",
        fontStyle: "bold",
        color: "#fdba74",
        stroke: "#020617",
        strokeThickness: 4,
      })
      .setDepth(510);

    this.p2NameText = scene.add
      .text(rightEndX, this.barTopY - 30, "[WATER]  MIRA · P2", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "20px",
        fontStyle: "bold",
        color: "#7dd3fc",
        stroke: "#020617",
        strokeThickness: 4,
      })
      .setOrigin(1, 0)
      .setDepth(510);

    this.p1HpText = scene.add
      .text(leftStartX + this.barWidth - 10, this.barTopY + 5, "100", {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "18px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: "#020617",
        strokeThickness: 3,
      })
      .setOrigin(1, 0)
      .setDepth(510);

    this.p2HpText = scene.add
      .text(this.centerX + this.centerGap + 10, this.barTopY + 5, "100", {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "18px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: "#020617",
        strokeThickness: 3,
      })
      .setDepth(510);

    this.p1EnergyText = scene.add
      .text(leftStartX, this.barTopY + this.barHeight + 28, "ENERGY 0", {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#fbbf24",
        stroke: "#020617",
        strokeThickness: 3,
      })
      .setDepth(510);

    this.p2EnergyText = scene.add
      .text(rightEndX, this.barTopY + this.barHeight + 28, "0 ENERGY", {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#38bdf8",
        stroke: "#020617",
        strokeThickness: 3,
      })
      .setOrigin(1, 0)
      .setDepth(510);

    this.centerBadgeText = scene.add
      .text(this.centerX, this.barTopY + this.barHeight / 2, "VS", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "30px",
        fontStyle: "900",
        color: "#f8fafc",
        stroke: "#020617",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(510);

    this.p1ComboText = scene.add
      .text(leftStartX, this.barTopY + 115, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "34px",
        fontStyle: "900",
        color: "#fb923c",
        stroke: "#020617",
        strokeThickness: 6,
      })
      .setDepth(510)
      .setAlpha(0);

    this.p2ComboText = scene.add
      .text(rightEndX, this.barTopY + 115, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "34px",
        fontStyle: "900",
        color: "#38bdf8",
        stroke: "#020617",
        strokeThickness: 6,
      })
      .setOrigin(1, 0)
      .setDepth(510)
      .setAlpha(0);
  }

  reset(): void {
    this.p1TrailHealth = 100;
    this.p2TrailHealth = 100;
    this.combos.p1 = { count: 0, timerMs: 0 };
    this.combos.p2 = { count: 0, timerMs: 0 };
    this.p1ComboText.setAlpha(0);
    this.p2ComboText.setAlpha(0);
  }

  update(world: ArenaWorldState, events: readonly CombatEvent[], deltaMs: number): void {
    const [p1, p2] = world.fighters;

    // Update combo callouts from discrete hit events
    for (const event of events) {
      if (event.kind === "hit" && !event.blocked && event.comboCount >= 2) {
        this.combos[event.attackerSlot] = {
          count: event.comboCount,
          timerMs: 1450,
        };
      }
    }

    // Smooth trailing damage bars
    const trailRate = (deltaMs / 1000) * 48;
    if (this.p1TrailHealth > p1.health) {
      this.p1TrailHealth = Math.max(p1.health, this.p1TrailHealth - trailRate);
    } else {
      this.p1TrailHealth = p1.health;
    }

    if (this.p2TrailHealth > p2.health) {
      this.p2TrailHealth = Math.max(p2.health, this.p2TrailHealth - trailRate);
    } else {
      this.p2TrailHealth = p2.health;
    }

    this.drawBars(world);

    this.p1HpText.setText(`${p1.health}`);
    this.p2HpText.setText(`${p2.health}`);
    this.p1EnergyText.setText(
      p1.energy >= 20 ? `ENERGY ${p1.energy} · SPECIAL READY` : `ENERGY ${p1.energy}`,
    );
    this.p2EnergyText.setText(
      p2.energy >= 20 ? `SPECIAL READY · ${p2.energy} ENERGY` : `${p2.energy} ENERGY`,
    );
    this.centerBadgeText.setText(world.winnerSlot ? "KO!" : "VS");
    this.centerBadgeText.setColor(world.winnerSlot ? "#fbbf24" : "#f8fafc");

    this.updateComboLabel(this.p1ComboText, this.combos.p1, deltaMs);
    this.updateComboLabel(this.p2ComboText, this.combos.p2, deltaMs);
  }

  destroy(): void {
    this.graphics.destroy();
    this.p1NameText.destroy();
    this.p2NameText.destroy();
    this.p1HpText.destroy();
    this.p2HpText.destroy();
    this.p1EnergyText.destroy();
    this.p2EnergyText.destroy();
    this.centerBadgeText.destroy();
    this.p1ComboText.destroy();
    this.p2ComboText.destroy();
  }

  private drawBars(world: ArenaWorldState): void {
    const [p1, p2] = world.fighters;
    const g = this.graphics;
    g.clear();

    const p1LeftX = this.centerX - this.centerGap - this.barWidth;
    const p2LeftX = this.centerX + this.centerGap;

    // P1 Health Bar (drains left -> right toward center)
    this.drawHealthBar({
      x: p1LeftX,
      y: this.barTopY,
      width: this.barWidth,
      height: this.barHeight,
      ratio: p1.health / p1.maxHealth,
      trailRatio: this.p1TrailHealth / p1.maxHealth,
      fillColor: p1.health <= 25 ? 0xef4444 : 0xf97316,
      alignRight: true,
    });

    // P2 Health Bar (drains right -> left toward center)
    this.drawHealthBar({
      x: p2LeftX,
      y: this.barTopY,
      width: this.barWidth,
      height: this.barHeight,
      ratio: p2.health / p2.maxHealth,
      trailRatio: this.p2TrailHealth / p2.maxHealth,
      fillColor: p2.health <= 25 ? 0xef4444 : 0x0ea5e9,
      alignRight: false,
    });

    // Center crest frame
    g.fillStyle(0x0f172a, 0.92);
    g.lineStyle(2, world.winnerSlot ? 0xf59e0b : 0x475569, 1);
    g.fillRoundedRect(this.centerX - 58, this.barTopY - 10, 116, 52, 12);
    g.strokeRoundedRect(this.centerX - 58, this.barTopY - 10, 116, 52, 12);

    // Energy bars (5 segments x 20 energy each)
    const energyY = this.barTopY + this.barHeight + 10;
    this.drawEnergyBar(p1LeftX, energyY, p1.energy / p1.maxEnergy, 0xf59e0b, false);
    this.drawEnergyBar(
      p2LeftX + this.barWidth - this.energyWidth,
      energyY,
      p2.energy / p2.maxEnergy,
      0x38bdf8,
      true,
    );
  }

  private drawHealthBar(params: {
    x: number;
    y: number;
    width: number;
    height: number;
    ratio: number;
    trailRatio: number;
    fillColor: number;
    alignRight: boolean;
  }): void {
    const g = this.graphics;
    const { x, y, width, height, ratio, trailRatio, fillColor, alignRight } = params;

    // Frame background
    g.fillStyle(0x090e1a, 0.9);
    g.fillRoundedRect(x, y, width, height, 6);

    const innerW = width - 6;
    const innerH = height - 6;
    const clampedTrail = Math.max(0, Math.min(1, trailRatio));
    const clampedFill = Math.max(0, Math.min(1, ratio));

    // Trailing damage bar
    if (clampedTrail > 0) {
      const tw = innerW * clampedTrail;
      const tx = alignRight ? x + 3 + (innerW - tw) : x + 3;
      g.fillStyle(0xfef08a, 0.78);
      g.fillRoundedRect(tx, y + 3, tw, innerH, 4);
    }

    // Current health bar
    if (clampedFill > 0) {
      const fw = innerW * clampedFill;
      const fx = alignRight ? x + 3 + (innerW - fw) : x + 3;
      g.fillStyle(fillColor, 1);
      g.fillRoundedRect(fx, y + 3, fw, innerH, 4);
    }

    // Border
    g.lineStyle(2, 0x64748b, 0.9);
    g.strokeRoundedRect(x, y, width, height, 6);
  }

  private drawEnergyBar(
    x: number,
    y: number,
    ratio: number,
    color: number,
    alignRight: boolean,
  ): void {
    const g = this.graphics;
    const w = this.energyWidth;
    const h = this.energyHeight;

    g.fillStyle(0x090e1a, 0.88);
    g.fillRoundedRect(x, y, w, h, 4);

    const clamped = Math.max(0, Math.min(1, ratio));
    if (clamped > 0) {
      const fillW = (w - 4) * clamped;
      const fx = alignRight ? x + 2 + (w - 4 - fillW) : x + 2;
      g.fillStyle(color, clamped >= 0.2 ? 1 : 0.65);
      g.fillRoundedRect(fx, y + 2, fillW, h - 4, 3);
    }

    // Segment ticks every 20 energy
    g.lineStyle(1.5, 0x020617, 0.9);
    for (let i = 1; i < 5; i += 1) {
      const tickX = x + (w * i) / 5;
      g.beginPath();
      g.moveTo(tickX, y + 1);
      g.lineTo(tickX, y + h - 1);
      g.strokePath();
    }

    g.lineStyle(1.5, 0x475569, 0.85);
    g.strokeRoundedRect(x, y, w, h, 4);
  }

  private updateComboLabel(
    text: Phaser.GameObjects.Text,
    combo: ComboBannerState,
    deltaMs: number,
  ): void {
    if (combo.timerMs <= 0) {
      text.setAlpha(0);
      return;
    }

    combo.timerMs = Math.max(0, combo.timerMs - deltaMs);
    text.setText(`${combo.count} HIT COMBO!`);
    const fade = Math.min(1, combo.timerMs / 350);
    text.setAlpha(fade);
  }
}
