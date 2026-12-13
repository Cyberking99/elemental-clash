import Phaser from "phaser";
import type { ArenaBoundsConfig } from "@elemental-clash/shared";
import type { FighterCoreState } from "@elemental-clash/game-core";

interface FighterPalette {
  bodyFill: number;
  bodyStroke: number;
  accent: number;
  headFill: number;
  tagColor: string;
}

const ELEMENT_PALETTES: Record<FighterCoreState["element"], FighterPalette> = {
  fire: {
    bodyFill: 0xc2410c,
    bodyStroke: 0xfb923c,
    accent: 0xfef08a,
    headFill: 0x9a3412,
    tagColor: "#fdba74",
  },
  water: {
    bodyFill: 0x0369a1,
    bodyStroke: 0x38bdf8,
    accent: 0xbae6fd,
    headFill: 0x075985,
    tagColor: "#7dd3fc",
  },
  earth: {
    bodyFill: 0x4d7c0f,
    bodyStroke: 0xa3e635,
    accent: 0xecfccb,
    headFill: 0x3f6212,
    tagColor: "#bef264",
  },
  air: {
    bodyFill: 0x475569,
    bodyStroke: 0xe2e8f0,
    accent: 0xffffff,
    headFill: 0x334155,
    tagColor: "#f1f5f9",
  },
};

export class PlaceholderFighterView {
  private readonly arena: ArenaBoundsConfig;
  private readonly palette: FighterPalette;

  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly container: Phaser.GameObjects.Container;
  private readonly bodyGraphics: Phaser.GameObjects.Graphics;
  private readonly nameLabel: Phaser.GameObjects.Text;
  private readonly stateLabel: Phaser.GameObjects.Text;

  private lastRenderedHeight = -1;
  private lastRenderedFacing: FighterCoreState["facing"] | null = null;
  private lastRenderedState: FighterCoreState["state"] | null = null;

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig, initial: FighterCoreState) {
    this.arena = arena;
    this.palette = ELEMENT_PALETTES[initial.element];

    this.shadow = scene.add
      .ellipse(initial.transform.x, arena.groundY + initial.transform.laneY, initial.width * 1.15, 30, 0x020617, 0.55)
      .setDepth(50);

    this.bodyGraphics = scene.add.graphics();

    this.nameLabel = scene.add
      .text(0, 0, `${initial.slot.toUpperCase()} · ${initial.name.toUpperCase()}`, {
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
        fontStyle: "bold",
        color: this.palette.tagColor,
        stroke: "#020617",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1);

    this.stateLabel = scene.add
      .text(0, 0, "", {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "13px",
        color: "#cbd5e1",
        stroke: "#020617",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);

    this.container = scene.add.container(
      initial.transform.x,
      arena.groundY + initial.transform.laneY - initial.transform.jumpHeight,
      [this.bodyGraphics, this.nameLabel, this.stateLabel],
    );

    this.sync(initial);
  }

  sync(fighter: FighterCoreState): void {
    const floorScreenY = this.arena.groundY + fighter.transform.laneY;
    const bodyScreenY = floorScreenY - fighter.transform.jumpHeight;

    // Ground shadow tracks x and laneY, shrinking and fading with altitude
    this.shadow.setPosition(fighter.transform.x, floorScreenY);
    const heightRatio = Math.min(1, fighter.transform.jumpHeight / 340);
    this.shadow.setScale(1 - heightRatio * 0.48, 1 - heightRatio * 0.42);
    this.shadow.setAlpha(0.55 - heightRatio * 0.34);

    // Fighter body position + depth sorting along laneY
    this.container.setPosition(fighter.transform.x, bodyScreenY);
    this.container.setDepth(100 + fighter.transform.laneY);

    if (
      this.lastRenderedHeight !== fighter.height ||
      this.lastRenderedFacing !== fighter.facing ||
      this.lastRenderedState !== fighter.state
    ) {
      this.redrawSilhouette(fighter);
      const facingArrow = fighter.facing === "right" ? "→" : "←";
      this.nameLabel.setPosition(0, -fighter.height - 26);
      this.stateLabel.setPosition(0, -fighter.height - 6);
      this.stateLabel.setText(`${fighter.state} ${facingArrow}`);

      this.lastRenderedHeight = fighter.height;
      this.lastRenderedFacing = fighter.facing;
      this.lastRenderedState = fighter.state;
    }
  }

  destroy(): void {
    this.shadow.destroy();
    this.container.destroy(true);
  }

  private redrawSilhouette(fighter: FighterCoreState): void {
    const g = this.bodyGraphics;
    g.clear();

    const dir = fighter.facing === "right" ? 1 : -1;
    const width = fighter.width;
    const height = fighter.height;
    const isCrouching = fighter.state === "CROUCHING";
    const isJumping = fighter.state === "JUMPING";

    const headRadius = 24;
    const torsoHeight = Math.max(54, height - headRadius * 2 - 22);
    const torsoWidth = isCrouching ? width * 0.86 : width * 0.72;
    const torsoTopY = -height + headRadius * 2 + 6;

    // Legs / stance base
    g.fillStyle(0x0f172a, 0.95);
    g.lineStyle(2, this.palette.bodyStroke, 0.85);
    const legHeight = isCrouching ? 24 : 36;
    g.fillRoundedRect(-torsoWidth * 0.45, -legHeight, torsoWidth * 0.36, legHeight, 6);
    g.strokeRoundedRect(-torsoWidth * 0.45, -legHeight, torsoWidth * 0.36, legHeight, 6);
    g.fillRoundedRect(torsoWidth * 0.09, -legHeight, torsoWidth * 0.36, legHeight, 6);
    g.strokeRoundedRect(torsoWidth * 0.09, -legHeight, torsoWidth * 0.36, legHeight, 6);

    // Torso tunic
    g.fillStyle(this.palette.bodyFill, 1);
    g.lineStyle(3, this.palette.bodyStroke, 1);
    g.fillRoundedRect(-torsoWidth / 2, torsoTopY, torsoWidth, torsoHeight, 14);
    g.strokeRoundedRect(-torsoWidth / 2, torsoTopY, torsoWidth, torsoHeight, 14);

    // Elemental sash / belt
    g.fillStyle(this.palette.accent, 0.9);
    g.fillRect(-torsoWidth / 2 + 4, torsoTopY + torsoHeight * 0.56, torsoWidth - 8, 10);

    // Head
    const headCenterY = -height + headRadius + 2;
    g.fillStyle(this.palette.headFill, 1);
    g.lineStyle(3, this.palette.bodyStroke, 1);
    g.fillCircle(0, headCenterY, headRadius);
    g.strokeCircle(0, headCenterY, headRadius);

    // Directional visor & headband tail so facing direction is immediately obvious
    g.fillStyle(this.palette.accent, 1);
    const visorX = dir > 0 ? 4 : -20;
    g.fillRoundedRect(visorX, headCenterY - 6, 16, 8, 3);

    // Leading martial-arts guard fist protruding in the facing direction
    const fistX = dir * (torsoWidth * 0.52);
    const fistY = torsoTopY + (isJumping ? 18 : 28);
    g.fillStyle(this.palette.accent, 1);
    g.lineStyle(2, this.palette.bodyStroke, 1);
    g.fillCircle(fistX, fistY, 11);
    g.strokeCircle(fistX, fistY, 11);

    // Directional arrow indicator at feet level for unmistakable facing feedback
    g.fillStyle(this.palette.bodyStroke, 0.85);
    g.beginPath();
    const arrowBaseX = dir * (width * 0.52);
    const arrowTipX = dir * (width * 0.68);
    g.moveTo(arrowTipX, -10);
    g.lineTo(arrowBaseX, -18);
    g.lineTo(arrowBaseX, -2);
    g.closePath();
    g.fillPath();
  }
}
