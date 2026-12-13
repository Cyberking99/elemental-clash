import Phaser from "phaser";
import type { ArenaBoundsConfig } from "@elemental-clash/shared";
import { isAttackInActiveWindow, type FighterCoreState } from "@elemental-clash/game-core";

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

  private lastPoseSignature = "";

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig, initial: FighterCoreState) {
    this.arena = arena;
    this.palette = ELEMENT_PALETTES[initial.element];

    this.shadow = scene.add
      .ellipse(
        initial.transform.x,
        arena.groundY + initial.transform.laneY,
        initial.width * 1.15,
        30,
        0x020617,
        0.55,
      )
      .setDepth(50);

    this.bodyGraphics = scene.add.graphics();

    this.nameLabel = scene.add
      .text(0, 0, `${initial.slot.toUpperCase()} · ${initial.name.toUpperCase()}`, {
        fontFamily: "system-ui, sans-serif",
        fontSize: "17px",
        fontStyle: "bold",
        color: this.palette.tagColor,
        stroke: "#020617",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1);

    this.stateLabel = scene.add
      .text(0, 0, "", {
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: "12px",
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

  sync(fighter: FighterCoreState, timeMs = 0): void {
    const floorScreenY = this.arena.groundY + fighter.transform.laneY;
    // Subtle procedural idle breath / walk stride bob (visual only — never alters game-core coordinates!)
    const bobOffset =
      fighter.state === "WALKING"
        ? Math.abs(Math.sin(timeMs * 0.015)) * 7
        : fighter.state === "IDLE"
          ? Math.sin(timeMs * 0.0045) * 3
          : 0;
    const bodyScreenY = floorScreenY - fighter.transform.jumpHeight - bobOffset;

    // Ground shadow tracks x and laneY, shrinking and fading with altitude
    this.shadow.setPosition(fighter.transform.x, floorScreenY);
    const heightRatio = Math.min(1, fighter.transform.jumpHeight / 340);
    const defeatedScaleX = fighter.state === "DEFEATED" ? 1.45 : 1;
    this.shadow.setScale(
      (1 - heightRatio * 0.48) * defeatedScaleX,
      1 - heightRatio * 0.42,
    );
    this.shadow.setAlpha(0.55 - heightRatio * 0.34);

    // Fighter body position + depth sorting along laneY
    this.container.setPosition(fighter.transform.x, bodyScreenY);
    this.container.setDepth(100 + fighter.transform.laneY);

    const attackPhase = this.getAttackPhase(fighter);
    const hitFlash = fighter.hitstunFrames > 0 && fighter.hitstunFrames % 4 >= 2;
    const ultimateAura = fighter.energy >= 100 || fighter.state === "ULTIMATE";
    const signature = `${fighter.height}|${fighter.facing}|${fighter.state}|${attackPhase}|${hitFlash}|${ultimateAura}`;

    if (signature !== this.lastPoseSignature) {
      this.redrawSilhouette(fighter, attackPhase, hitFlash, ultimateAura);
      const facingArrow = fighter.facing === "right" ? "→" : "←";
      const labelHeight = fighter.state === "DEFEATED" ? 72 : fighter.height;
      this.nameLabel.setPosition(0, -labelHeight - 24);
      this.stateLabel.setPosition(0, -labelHeight - 5);
      this.stateLabel.setText(`${fighter.state} ${facingArrow}`);
      this.lastPoseSignature = signature;
    }
  }

  destroy(): void {
    this.shadow.destroy();
    this.container.destroy(true);
  }

  private getAttackPhase(fighter: FighterCoreState): "none" | "startup" | "active" | "recovery" {
    const active = fighter.activeAttack;
    if (!active) return "none";
    if (active.frame < active.definition.startupFrames) return "startup";
    if (isAttackInActiveWindow(active.definition, active.frame)) return "active";
    return "recovery";
  }

  private redrawSilhouette(
    fighter: FighterCoreState,
    attackPhase: "none" | "startup" | "active" | "recovery",
    hitFlash: boolean,
    ultimateAura: boolean,
  ): void {
    const g = this.bodyGraphics;
    g.clear();

    const dir = fighter.facing === "right" ? 1 : -1;

    if (fighter.state === "DEFEATED") {
      // Downed horizontal silhouette on the arena floor
      g.fillStyle(0x1e293b, 0.95);
      g.lineStyle(3, this.palette.bodyStroke, 0.65);
      g.fillRoundedRect(-76, -42, 130, 36, 12);
      g.strokeRoundedRect(-76, -42, 130, 36, 12);
      g.fillStyle(this.palette.headFill, 0.85);
      g.fillCircle(-dir * 72, -26, 20);
      g.strokeCircle(-dir * 72, -26, 20);
      return;
    }

    const width = fighter.width;
    const height = fighter.height;
    const isCrouching = fighter.state === "CROUCHING";
    const isBlocking = fighter.state === "BLOCKING";
    const isHit = fighter.state === "HITSTUN" || fighter.state === "KNOCKBACK";
    const isSpecial = fighter.state === "SPECIAL_ATTACK" || fighter.state === "ULTIMATE";

    if (ultimateAura) {
      g.fillStyle(this.palette.bodyStroke, fighter.state === "ULTIMATE" ? 0.28 : 0.14);
      g.fillEllipse(0, -height * 0.5, width * 1.35, height * 1.12);
      g.lineStyle(3, 0xfef08a, fighter.state === "ULTIMATE" ? 0.9 : 0.45);
      g.strokeEllipse(0, -height * 0.5, width * 1.25, height * 1.06);
    }

    const bodyFill = hitFlash ? 0xf8fafc : this.palette.bodyFill;
    const bodyStroke = hitFlash ? 0xef4444 : this.palette.bodyStroke;
    const headFill = hitFlash ? 0xfee2e2 : this.palette.headFill;

    // Slight body lean for startup windup, active lunge, or hitstun recoil
    const leanX = isHit
      ? -dir * 14
      : attackPhase === "startup"
        ? -dir * 10
        : attackPhase === "active"
          ? dir * 14
          : 0;

    const headRadius = 24;
    const torsoHeight = Math.max(54, height - headRadius * 2 - 22);
    const torsoWidth = isCrouching ? width * 0.86 : width * 0.72;
    const torsoTopY = -height + headRadius * 2 + 6;

    // Legs / stance base
    g.fillStyle(0x0f172a, 0.95);
    g.lineStyle(2, bodyStroke, 0.85);
    const legHeight = isCrouching ? 24 : 36;
    g.fillRoundedRect(-torsoWidth * 0.45, -legHeight, torsoWidth * 0.36, legHeight, 6);
    g.strokeRoundedRect(-torsoWidth * 0.45, -legHeight, torsoWidth * 0.36, legHeight, 6);
    g.fillRoundedRect(torsoWidth * 0.09, -legHeight, torsoWidth * 0.36, legHeight, 6);
    g.strokeRoundedRect(torsoWidth * 0.09, -legHeight, torsoWidth * 0.36, legHeight, 6);

    // Torso tunic
    g.fillStyle(bodyFill, 1);
    g.lineStyle(3, bodyStroke, 1);
    g.fillRoundedRect(leanX - torsoWidth / 2, torsoTopY, torsoWidth, torsoHeight, 14);
    g.strokeRoundedRect(leanX - torsoWidth / 2, torsoTopY, torsoWidth, torsoHeight, 14);

    // Elemental sash / belt
    g.fillStyle(this.palette.accent, isSpecial ? 1 : 0.9);
    g.fillRect(leanX - torsoWidth / 2 + 4, torsoTopY + torsoHeight * 0.56, torsoWidth - 8, 10);

    // Distinct elemental silhouette accents per warrior
    if (fighter.element === "earth") {
      // Heavy beveled stone shoulder pauldrons for Doran
      g.fillStyle(0x3f6212, 1);
      g.lineStyle(2.5, 0xa3e635, 0.95);
      g.fillRoundedRect(leanX - torsoWidth * 0.68, torsoTopY - 4, 24, 30, 6);
      g.strokeRoundedRect(leanX - torsoWidth * 0.68, torsoTopY - 4, 24, 30, 6);
      g.fillRoundedRect(leanX + torsoWidth * 0.68 - 24, torsoTopY - 4, 24, 30, 6);
      g.strokeRoundedRect(leanX + torsoWidth * 0.68 - 24, torsoTopY - 4, 24, 30, 6);
    } else if (fighter.element === "air" || fighter.element === "water") {
      // Flowing elemental scarf/ribbon trailing behind Aeris & Mira
      g.fillStyle(this.palette.bodyStroke, 0.85);
      g.fillTriangle(
        leanX - dir * 12,
        torsoTopY + 6,
        leanX - dir * (fighter.element === "air" ? 66 : 48),
        torsoTopY + 18,
        leanX - dir * 14,
        torsoTopY + 26,
      );
    } else if (fighter.element === "fire") {
      // Fiery shoulder flare accents for Kael
      g.fillStyle(0xf97316, 0.85);
      g.fillTriangle(
        leanX - dir * 24,
        torsoTopY + 4,
        leanX - dir * 44,
        torsoTopY - 14,
        leanX - dir * 10,
        torsoTopY + 16,
      );
    }

    // Head
    const headCenterY = -height + headRadius + 2;
    g.fillStyle(headFill, 1);
    g.lineStyle(3, bodyStroke, 1);
    g.fillCircle(leanX, headCenterY, headRadius);
    g.strokeCircle(leanX, headCenterY, headRadius);

    // Fire flame crown crest for Kael
    if (fighter.element === "fire") {
      g.fillStyle(0xfef08a, 0.95);
      g.fillTriangle(
        leanX - 10,
        headCenterY - headRadius + 2,
        leanX,
        headCenterY - headRadius - 18,
        leanX + 10,
        headCenterY - headRadius + 2,
      );
    }

    // Directional visor
    g.fillStyle(this.palette.accent, 1);
    const visorX = leanX + (dir > 0 ? 4 : -20);
    g.fillRoundedRect(visorX, headCenterY - 6, 16, 8, 3);

    // Leading strike fist (pulls back in startup, thrusts out on active frames)
    const fistExtension =
      attackPhase === "active"
        ? isSpecial
          ? torsoWidth * 1.1
          : torsoWidth * 0.95
        : attackPhase === "startup"
          ? torsoWidth * 0.2
          : torsoWidth * 0.52;

    const fistX = leanX + dir * fistExtension;
    const fistY = torsoTopY + (attackPhase === "active" ? 26 : 30);
    const fistRadius = attackPhase === "active" ? 15 : 11;

    if (attackPhase === "active" || isSpecial) {
      g.fillStyle(bodyStroke, 0.35);
      g.fillCircle(fistX, fistY, fistRadius + 8);
    }

    g.fillStyle(this.palette.accent, 1);
    g.lineStyle(2, bodyStroke, 1);
    g.fillCircle(fistX, fistY, fistRadius);
    g.strokeCircle(fistX, fistY, fistRadius);

    // Curved elemental guard shield while blocking
    if (isBlocking) {
      const shieldX = dir * (width * 0.58);
      g.fillStyle(0x38bdf8, 0.22);
      g.fillRoundedRect(shieldX - 9, -height + 24, 18, height - 42, 8);
      g.lineStyle(4, 0x7dd3fc, 0.95);
      g.strokeRoundedRect(shieldX - 9, -height + 24, 18, height - 42, 8);
    }

    // Directional feet arrow
    g.fillStyle(bodyStroke, 0.85);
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
