import Phaser from "phaser";
import { GAME_DESIGN_WIDTH, type ElementType, type PlayerSlot } from "@elemental-clash/shared";
import {
  getRoundTimerSeconds,
  ROUND_COUNTDOWN_FRAMES,
  type ArenaWorldState,
  type CombatEvent,
} from "@elemental-clash/game-core";

interface ComboBannerState {
  count: number;
  timerMs: number;
}

interface ElementHudTheme {
  readonly barColor: number;
  readonly energyColor: number;
  readonly labelColor: string;
}

const ELEMENT_HUD_THEMES: Record<ElementType, ElementHudTheme> = {
  fire: { barColor: 0xf97316, energyColor: 0xf59e0b, labelColor: "#fdba74" },
  water: { barColor: 0x0ea5e9, energyColor: 0x38bdf8, labelColor: "#7dd3fc" },
  earth: { barColor: 0x65a30d, energyColor: 0xa3e635, labelColor: "#bef264" },
  air: { barColor: 0x94a3b8, energyColor: 0xe2e8f0, labelColor: "#f1f5f9" },
};

/**
 * Owns high-frequency 60 FPS fighting-game HUD inside Phaser so per-frame
 * health, trailing damage, energy, timer, round pips, and callout banners never touch React.
 */
export class HUDSystem {
  private readonly scene: Phaser.Scene;
  private readonly hudRoot: Phaser.GameObjects.Container;
  private readonly handleResize: () => void;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly bannerGraphics: Phaser.GameObjects.Graphics;
  private readonly p1NameText: Phaser.GameObjects.Text;
  private readonly p2NameText: Phaser.GameObjects.Text;
  private readonly p1HpText: Phaser.GameObjects.Text;
  private readonly p2HpText: Phaser.GameObjects.Text;
  private readonly p1EnergyText: Phaser.GameObjects.Text;
  private readonly p2EnergyText: Phaser.GameObjects.Text;
  private readonly timerText: Phaser.GameObjects.Text;
  private readonly roundTagText: Phaser.GameObjects.Text;
  private readonly p1ComboText: Phaser.GameObjects.Text;
  private readonly p2ComboText: Phaser.GameObjects.Text;
  private readonly centerBannerText: Phaser.GameObjects.Text;
  private readonly centerSubBannerText: Phaser.GameObjects.Text;

  private p1TrailHealth = 100;
  private p2TrailHealth = 100;
  private readonly combos: Record<PlayerSlot, ComboBannerState> = {
    p1: { count: 0, timerMs: 0 },
    p2: { count: 0, timerMs: 0 },
  };
  private fightFlashMs = 0;
  private ultimateBannerText = "";
  private ultimateBannerElement: ElementType = "fire";
  private ultimateBannerMs = 0;
  private lastBannerHeadline = "";
  private bannerPopMs = 0;

  // Dirty-check caches so Phaser Text canvas textures & bar Graphics never re-upload unchanged frames
  private lastBarsSig = "";
  private lastP1HpLabel = "";
  private lastP2HpLabel = "";
  private lastP1EnergyLabel = "";
  private lastP2EnergyLabel = "";
  private lastTimerLabel = "";
  private lastTimerColor = "";
  private lastRoundLabel = "";
  private lastBannerTextRendered = "";
  private lastBannerColorRendered = "";
  private lastSubBannerRendered = "";

  private readonly barWidth = 680;
  private readonly barHeight = 32;
  private readonly energyWidth = 460;
  private readonly energyHeight = 14;
  private readonly barTopY = 82;
  private readonly centerX = GAME_DESIGN_WIDTH / 2;
  private readonly centerGap = 110;

  constructor(
    scene: Phaser.Scene,
    initialWorld: ArenaWorldState,
    p2LabelTag: string = "P2",
    p1LabelTag: string = "P1",
  ) {
    this.scene = scene;
    this.hudRoot = scene.add.container(0, 0).setDepth(500).setScrollFactor(0);
    this.graphics = scene.add.graphics();
    this.bannerGraphics = scene.add.graphics();
    const [p1, p2] = initialWorld.fighters;
    this.p1TrailHealth = p1.maxHealth;
    this.p2TrailHealth = p2.maxHealth;

    const p1Theme = ELEMENT_HUD_THEMES[p1.element];
    const p2Theme = ELEMENT_HUD_THEMES[p2.element];

    const leftStartX = this.centerX - this.centerGap - this.barWidth;
    const rightEndX = this.centerX + this.centerGap + this.barWidth;

    this.p1NameText = scene.add.text(
      leftStartX,
      this.barTopY - 30,
      `${p1LabelTag} · ${p1.name.toUpperCase()}  [${p1.element.toUpperCase()}]`,
      {
        fontFamily: "system-ui, sans-serif",
        fontSize: "20px",
        fontStyle: "bold",
        color: p1Theme.labelColor,
        stroke: "#020617",
        strokeThickness: 4,
      },
    );

    this.p2NameText = scene.add
      .text(
        rightEndX,
        this.barTopY - 30,
        `[${p2.element.toUpperCase()}]  ${p2.name.toUpperCase()} · ${p2LabelTag}`,
        {
          fontFamily: "system-ui, sans-serif",
          fontSize: "20px",
          fontStyle: "bold",
          color: p2Theme.labelColor,
          stroke: "#020617",
          strokeThickness: 4,
        },
      )
      .setOrigin(1, 0);

    this.p1HpText = scene.add
      .text(leftStartX + this.barWidth - 10, this.barTopY + 5, `${p1.health}`, {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "18px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: "#020617",
        strokeThickness: 3,
      })
      .setOrigin(1, 0);

    this.p2HpText = scene.add.text(
      this.centerX + this.centerGap + 10,
      this.barTopY + 5,
      `${p2.health}`,
      {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "18px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: "#020617",
        strokeThickness: 3,
      },
    );

    this.p1EnergyText = scene.add.text(leftStartX, this.barTopY + this.barHeight + 28, "ENERGY 0", {
      fontFamily: "ui-monospace, SFMono-Regular, monospace",
      fontSize: "13px",
      fontStyle: "bold",
      color: p1Theme.labelColor,
      stroke: "#020617",
      strokeThickness: 3,
    });

    this.p2EnergyText = scene.add
      .text(rightEndX, this.barTopY + this.barHeight + 28, "0 ENERGY", {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: p2Theme.labelColor,
        stroke: "#020617",
        strokeThickness: 3,
      })
      .setOrigin(1, 0);

    this.timerText = scene.add
      .text(this.centerX, this.barTopY + this.barHeight / 2 - 2, "99", {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "38px",
        fontStyle: "900",
        color: "#f8fafc",
        stroke: "#020617",
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.roundTagText = scene.add
      .text(this.centerX, this.barTopY + 52, "ROUND 1", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#cbd5e1",
        letterSpacing: 3,
        stroke: "#020617",
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.p1ComboText = scene.add
      .text(leftStartX, this.barTopY + 115, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "34px",
        fontStyle: "900",
        color: p1Theme.labelColor,
        stroke: "#020617",
        strokeThickness: 6,
      })
      .setAlpha(0);

    this.p2ComboText = scene.add
      .text(rightEndX, this.barTopY + 115, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "34px",
        fontStyle: "900",
        color: p2Theme.labelColor,
        stroke: "#020617",
        strokeThickness: 6,
      })
      .setOrigin(1, 0)
      .setAlpha(0);

    this.centerBannerText = scene.add
      .text(this.centerX, 340, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "84px",
        fontStyle: "900",
        color: "#fef08a",
        stroke: "#020617",
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.centerSubBannerText = scene.add
      .text(this.centerX, 412, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "26px",
        fontStyle: "bold",
        color: "#f8fafc",
        stroke: "#020617",
        strokeThickness: 6,
        letterSpacing: 4,
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.hudRoot.add([
      this.graphics,
      this.p1NameText,
      this.p2NameText,
      this.p1HpText,
      this.p2HpText,
      this.p1EnergyText,
      this.p2EnergyText,
      this.timerText,
      this.roundTagText,
      this.p1ComboText,
      this.p2ComboText,
      this.bannerGraphics,
      this.centerBannerText,
      this.centerSubBannerText,
    ]);

    this.handleResize = () => {
      this.hudRoot.setPosition((this.scene.scale.width - GAME_DESIGN_WIDTH) / 2, 0);
    };
    this.handleResize();
    this.scene.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize);
  }

  reset(world: ArenaWorldState): void {
    this.p1TrailHealth = world.fighters[0].maxHealth;
    this.p2TrailHealth = world.fighters[1].maxHealth;
    this.combos.p1 = { count: 0, timerMs: 0 };
    this.combos.p2 = { count: 0, timerMs: 0 };
    this.fightFlashMs = 0;
    this.ultimateBannerMs = 0;
    this.lastBannerHeadline = "";
    this.bannerPopMs = 0;
    this.lastBarsSig = "";
    this.lastP1HpLabel = "";
    this.lastP2HpLabel = "";
    this.lastP1EnergyLabel = "";
    this.lastP2EnergyLabel = "";
    this.lastTimerLabel = "";
    this.lastTimerColor = "";
    this.lastRoundLabel = "";
    this.lastBannerTextRendered = "";
    this.lastBannerColorRendered = "";
    this.lastSubBannerRendered = "";
    this.bannerGraphics.clear();
    this.p1ComboText.setAlpha(0);
    this.p2ComboText.setAlpha(0);
    this.centerBannerText.setAlpha(0);
    this.centerSubBannerText.setAlpha(0);
  }

  update(world: ArenaWorldState, events: readonly CombatEvent[], deltaMs: number): void {
    const [p1, p2] = world.fighters;

    for (const event of events) {
      if (event.kind === "hit" && !event.blocked && event.comboCount >= 2) {
        this.combos[event.attackerSlot] = {
          count: event.comboCount,
          timerMs: 1450,
        };
      } else if (event.kind === "round-start") {
        this.fightFlashMs = 700;
      } else if (event.kind === "ultimate-activated") {
        this.ultimateBannerText = `${event.attackName.toUpperCase()}!`;
        this.ultimateBannerElement = event.element;
        this.ultimateBannerMs = 1050;
      }
    }

    const trailRate = (deltaMs / 1000) * 52;
    this.p1TrailHealth =
      this.p1TrailHealth > p1.health
        ? Math.max(p1.health, this.p1TrailHealth - trailRate)
        : p1.health;
    this.p2TrailHealth =
      this.p2TrailHealth > p2.health
        ? Math.max(p2.health, this.p2TrailHealth - trailRate)
        : p2.health;

    const barsSig = `${p1.health}|${Math.round(this.p1TrailHealth * 2)}|${p1.energy}|${p2.health}|${Math.round(this.p2TrailHealth * 2)}|${p2.energy}|${world.roundsWon.p1}|${world.roundsWon.p2}|${world.winnerSlot ?? ""}`;
    if (barsSig !== this.lastBarsSig) {
      this.lastBarsSig = barsSig;
      this.drawBarsAndPips(world);
    }

    const p1HpLabel = `${p1.health}`;
    if (p1HpLabel !== this.lastP1HpLabel) {
      this.lastP1HpLabel = p1HpLabel;
      this.p1HpText.setText(p1HpLabel);
    }

    const p2HpLabel = `${p2.health}`;
    if (p2HpLabel !== this.lastP2HpLabel) {
      this.lastP2HpLabel = p2HpLabel;
      this.p2HpText.setText(p2HpLabel);
    }

    const p1EnergyLabel =
      p1.energy >= 100
        ? "ENERGY 100 · ★ ULTIMATE READY ★"
        : p1.energy >= 20
          ? `ENERGY ${p1.energy} · SPECIAL READY`
          : `ENERGY ${p1.energy}`;
    if (p1EnergyLabel !== this.lastP1EnergyLabel) {
      this.lastP1EnergyLabel = p1EnergyLabel;
      this.p1EnergyText.setText(p1EnergyLabel);
    }

    const p2EnergyLabel =
      p2.energy >= 100
        ? "★ ULTIMATE READY ★ · 100 ENERGY"
        : p2.energy >= 20
          ? `SPECIAL READY · ${p2.energy} ENERGY`
          : `${p2.energy} ENERGY`;
    if (p2EnergyLabel !== this.lastP2EnergyLabel) {
      this.lastP2EnergyLabel = p2EnergyLabel;
      this.p2EnergyText.setText(p2EnergyLabel);
    }

    const seconds = getRoundTimerSeconds(world);
    const timerLabel = String(seconds).padStart(2, "0");
    if (timerLabel !== this.lastTimerLabel) {
      this.lastTimerLabel = timerLabel;
      this.timerText.setText(timerLabel);
    }
    const timerColor = seconds <= 15 && world.roundPhase === "FIGHTING" ? "#f87171" : "#f8fafc";
    if (timerColor !== this.lastTimerColor) {
      this.lastTimerColor = timerColor;
      this.timerText.setColor(timerColor);
    }
    const roundLabel = `ROUND ${world.roundNumber}`;
    if (roundLabel !== this.lastRoundLabel) {
      this.lastRoundLabel = roundLabel;
      this.roundTagText.setText(roundLabel);
    }

    this.updateComboLabel(this.p1ComboText, this.combos.p1, deltaMs);
    this.updateComboLabel(this.p2ComboText, this.combos.p2, deltaMs);
    this.updateCenterBanner(world, deltaMs);
  }

  destroy(): void {
    this.scene.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize);
    this.hudRoot.destroy(true);
  }

  private updateCenterBanner(world: ArenaWorldState, deltaMs: number): void {
    if (this.fightFlashMs > 0) {
      this.fightFlashMs = Math.max(0, this.fightFlashMs - deltaMs);
    }
    if (this.ultimateBannerMs > 0) {
      this.ultimateBannerMs = Math.max(0, this.ultimateBannerMs - deltaMs);
    }
    if (this.bannerPopMs > 0) {
      this.bannerPopMs = Math.max(0, this.bannerPopMs - deltaMs);
    }

    let headline = "";
    let subline = "";
    let headlineColor = "#fef08a";
    let accentColor = 0xf59e0b;
    let alpha = 0;

    if (world.roundPhase === "COUNTDOWN") {
      const elapsed = ROUND_COUNTDOWN_FRAMES - world.roundPhaseFrames;
      const showReady = elapsed >= ROUND_COUNTDOWN_FRAMES * 0.55;
      const isFinalRound =
        world.roundsWon.p1 === world.roundsToWin - 1 &&
        world.roundsWon.p2 === world.roundsToWin - 1;
      headline = showReady ? "READY..." : isFinalRound ? "FINAL ROUND" : `ROUND ${world.roundNumber}`;
      subline = isFinalRound ? "DECIDING CLASH · WINNER TAKES ALL" : "FIRST TO 2 ROUNDS";
      headlineColor = isFinalRound && !showReady ? "#fb923c" : "#fef08a";
      accentColor = isFinalRound ? 0xf97316 : 0xfbbf24;
      alpha = 1;
    } else if (world.roundPhase === "ROUND_OVER" || world.roundPhase === "MATCH_OVER") {
      if (world.roundPhase === "MATCH_OVER" && world.winnerSlot) {
        const winner = world.fighters[world.winnerSlot === "p1" ? 0 : 1];
        const isPerfect = winner.health === winner.maxHealth;
        headline = `${winner.name.toUpperCase()} WINS!`;
        subline = isPerfect
          ? `★ PERFECT VICTORY · ${world.roundsWon.p1}–${world.roundsWon.p2} ★`
          : `MATCH VICTORY · ${world.roundsWon.p1}–${world.roundsWon.p2}`;
        accentColor = ELEMENT_HUD_THEMES[winner.element].barColor;
      } else {
        headline =
          world.lastRoundEndReason === "time-over"
            ? "TIME OVER!"
            : world.lastRoundEndReason === "double-ko"
              ? "DOUBLE K.O.!"
              : "K.O.!";

        if (world.lastRoundWinner === "draw") {
          subline = `ROUND ${world.roundNumber} DRAW`;
          accentColor = 0x94a3b8;
        } else {
          const winner = world.fighters[world.lastRoundWinner === "p1" ? 0 : 1];
          const isPerfect = winner.health === winner.maxHealth;
          const winPhrase = `${winner.name.toUpperCase()} WINS ROUND ${world.roundNumber}`;
          subline = isPerfect ? `★ PERFECT! · ${winPhrase} ★` : winPhrase;
          accentColor = ELEMENT_HUD_THEMES[winner.element].barColor;
        }
      }
      headlineColor = "#fde047";
      alpha = 1;
    } else if (this.ultimateBannerMs > 0) {
      headline = this.ultimateBannerText;
      subline = "★ ELEMENTAL ULTIMATE ★";
      const theme = ELEMENT_HUD_THEMES[this.ultimateBannerElement];
      headlineColor = theme.labelColor;
      accentColor = theme.barColor;
      alpha = Math.min(1, this.ultimateBannerMs / 300);
    } else if (this.fightFlashMs > 0) {
      headline = "FIGHT!";
      subline = "";
      headlineColor = "#fb923c";
      accentColor = 0xf97316;
      alpha = Math.min(1, this.fightFlashMs / 280);
    }

    this.bannerGraphics.clear();

    if (!headline || alpha <= 0.01) {
      this.lastBannerHeadline = "";
      this.centerBannerText.setAlpha(0);
      this.centerSubBannerText.setAlpha(0);
      return;
    }

    // Trigger snappy punch-in scale whenever the banner headline changes
    if (headline !== this.lastBannerHeadline) {
      this.lastBannerHeadline = headline;
      this.bannerPopMs = 210;
    }

    const popProgress = this.bannerPopMs / 210; // 1 -> 0
    const punchScale = 1 + popProgress * popProgress * 0.52;
    const ribbonHeight = subline ? 156 : 118;
    const ribbonCenterY = subline ? 368 : 344;
    const ribbonTop = ribbonCenterY - ribbonHeight / 2;

    // Cinematic full-width translucent arcade ribbon with glowing elemental accent edges
    this.bannerGraphics.fillStyle(0x020617, 0.72 * alpha);
    this.bannerGraphics.fillRect(-1600, ribbonTop, GAME_DESIGN_WIDTH + 3200, ribbonHeight);
    this.bannerGraphics.fillStyle(accentColor, 0.14 * alpha);
    this.bannerGraphics.fillRect(-1600, ribbonTop, GAME_DESIGN_WIDTH + 3200, ribbonHeight);
    this.bannerGraphics.fillStyle(accentColor, 0.92 * alpha);
    this.bannerGraphics.fillRect(-1600, ribbonTop, GAME_DESIGN_WIDTH + 3200, 4);
    this.bannerGraphics.fillRect(-1600, ribbonTop + ribbonHeight - 4, GAME_DESIGN_WIDTH + 3200, 4);

    // Subtle glowing center diamond flare behind headline
    this.bannerGraphics.fillStyle(accentColor, 0.16 * alpha);
    this.bannerGraphics.fillEllipse(this.centerX, ribbonCenterY, 560, ribbonHeight * 0.9);

    if (headline !== this.lastBannerTextRendered) {
      this.lastBannerTextRendered = headline;
      this.centerBannerText.setText(headline);
    }
    if (headlineColor !== this.lastBannerColorRendered) {
      this.lastBannerColorRendered = headlineColor;
      this.centerBannerText.setColor(headlineColor);
    }
    this.centerBannerText.setScale(punchScale);
    this.centerBannerText.setAlpha(alpha);

    if (subline) {
      if (subline !== this.lastSubBannerRendered) {
        this.lastSubBannerRendered = subline;
        this.centerSubBannerText.setText(subline);
      }
      this.centerSubBannerText.setAlpha(alpha * 0.95);
    } else {
      this.centerSubBannerText.setAlpha(0);
    }
  }

  private drawBarsAndPips(world: ArenaWorldState): void {
    const [p1, p2] = world.fighters;
    const p1Theme = ELEMENT_HUD_THEMES[p1.element];
    const p2Theme = ELEMENT_HUD_THEMES[p2.element];
    const g = this.graphics;
    g.clear();

    const p1LeftX = this.centerX - this.centerGap - this.barWidth;
    const p2LeftX = this.centerX + this.centerGap;

    this.drawHealthBar({
      x: p1LeftX,
      y: this.barTopY,
      width: this.barWidth,
      height: this.barHeight,
      ratio: p1.health / p1.maxHealth,
      trailRatio: this.p1TrailHealth / p1.maxHealth,
      fillColor: p1.health / p1.maxHealth <= 0.25 ? 0xef4444 : p1Theme.barColor,
      alignRight: true,
    });

    this.drawHealthBar({
      x: p2LeftX,
      y: this.barTopY,
      width: this.barWidth,
      height: this.barHeight,
      ratio: p2.health / p2.maxHealth,
      trailRatio: this.p2TrailHealth / p2.maxHealth,
      fillColor: p2.health / p2.maxHealth <= 0.25 ? 0xef4444 : p2Theme.barColor,
      alignRight: false,
    });

    // Center timer crest
    g.fillStyle(0x0f172a, 0.94);
    g.lineStyle(2.5, world.winnerSlot ? 0xf59e0b : 0x64748b, 1);
    g.fillRoundedRect(this.centerX - 66, this.barTopY - 12, 132, 56, 12);
    g.strokeRoundedRect(this.centerX - 66, this.barTopY - 12, 132, 56, 12);

    // Best-of-three round win pips next to center crest
    const pipY = this.barTopY + this.barHeight + 17;
    for (let i = 0; i < world.roundsToWin; i += 1) {
      const p1PipX = this.centerX - this.centerGap - 18 - i * 28;
      const p1Won = i < world.roundsWon.p1;
      g.fillStyle(p1Won ? 0xfbbf24 : 0x1e293b, 1);
      g.lineStyle(2, p1Won ? 0xfef08a : 0x64748b, 1);
      g.fillCircle(p1PipX, pipY, 9);
      g.strokeCircle(p1PipX, pipY, 9);

      const p2PipX = this.centerX + this.centerGap + 18 + i * 28;
      const p2Won = i < world.roundsWon.p2;
      g.fillStyle(p2Won ? 0xfbbf24 : 0x1e293b, 1);
      g.lineStyle(2, p2Won ? 0xfef08a : 0x64748b, 1);
      g.fillCircle(p2PipX, pipY, 9);
      g.strokeCircle(p2PipX, pipY, 9);
    }

    // Energy bars
    const energyY = this.barTopY + this.barHeight + 10;
    this.drawEnergyBar(p1LeftX, energyY, p1.energy / p1.maxEnergy, p1Theme.energyColor, false);
    this.drawEnergyBar(
      p2LeftX + this.barWidth - this.energyWidth,
      energyY,
      p2.energy / p2.maxEnergy,
      p2Theme.energyColor,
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

    g.fillStyle(0x090e1a, 0.9);
    g.fillRoundedRect(x, y, width, height, 6);

    const innerW = width - 6;
    const innerH = height - 6;
    const clampedTrail = Math.max(0, Math.min(1, trailRatio));
    const clampedFill = Math.max(0, Math.min(1, ratio));

    if (clampedTrail > 0) {
      const tw = innerW * clampedTrail;
      const tx = alignRight ? x + 3 + (innerW - tw) : x + 3;
      g.fillStyle(0xfef08a, 0.78);
      g.fillRoundedRect(tx, y + 3, tw, innerH, 4);
    }

    if (clampedFill > 0) {
      const fw = innerW * clampedFill;
      const fx = alignRight ? x + 3 + (innerW - fw) : x + 3;
      g.fillStyle(fillColor, 1);
      g.fillRoundedRect(fx, y + 3, fw, innerH, 4);
    }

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
    const isFull = ratio >= 1;

    g.fillStyle(0x090e1a, 0.88);
    g.fillRoundedRect(x, y, w, h, 4);

    const clamped = Math.max(0, Math.min(1, ratio));
    if (clamped > 0) {
      const fillW = (w - 4) * clamped;
      const fx = alignRight ? x + 2 + (w - 4 - fillW) : x + 2;
      g.fillStyle(isFull ? 0xfef08a : color, clamped >= 0.2 ? 1 : 0.65);
      g.fillRoundedRect(fx, y + 2, fillW, h - 4, 3);
    }

    g.lineStyle(1.5, 0x020617, 0.9);
    for (let i = 1; i < 5; i += 1) {
      const tickX = x + (w * i) / 5;
      g.beginPath();
      g.moveTo(tickX, y + 1);
      g.lineTo(tickX, y + h - 1);
      g.strokePath();
    }

    g.lineStyle(isFull ? 2 : 1.5, isFull ? 0xfef08a : 0x475569, 0.95);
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
    const label = `${combo.count} HIT COMBO!`;
    if (text.text !== label) {
      text.setText(label);
    }
    const fade = Math.min(1, combo.timerMs / 350);
    text.setAlpha(fade);
  }
}
