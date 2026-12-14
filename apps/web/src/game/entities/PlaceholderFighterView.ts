import Phaser from "phaser";
import type { ArenaBoundsConfig } from "@elemental-clash/shared";
import { isAttackInActiveWindow, type FighterCoreState } from "@elemental-clash/game-core";
import {
  BAKED_FIGHTER_SPRITES,
  getFighterAnimKey,
  getFighterTextureKey,
  type FighterSpriteManifest,
} from "../rendering/fighterSprites.js";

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
  private readonly spriteManifest: FighterSpriteManifest | null;

  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly container: Phaser.GameObjects.Container;
  private readonly bodyGraphics: Phaser.GameObjects.Graphics;
  private readonly overlayGraphics: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Sprite | null;
  private readonly nameLabel: Phaser.GameObjects.Text;
  private readonly stateLabel: Phaser.GameObjects.Text;

  private lastPoseSignature = "";
  private lastPlayedAnimKey = "";
  private lastAttackInstanceId: number | null = null;

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig, initial: FighterCoreState) {
    this.arena = arena;
    this.palette = ELEMENT_PALETTES[initial.element];

    const manifest = BAKED_FIGHTER_SPRITES[initial.characterId] ?? null;
    const textureKey = getFighterTextureKey(initial.characterId);
    const hasTexture = manifest !== null && scene.textures.exists(textureKey);
    this.spriteManifest = hasTexture ? manifest : null;

    this.shadow = scene.add
      .ellipse(
        initial.transform.x,
        arena.groundY + initial.transform.laneY,
        initial.width * 1.25,
        30,
        0x020617,
        0.55,
      )
      .setDepth(50);

    this.bodyGraphics = scene.add.graphics();
    this.overlayGraphics = scene.add.graphics();

    if (this.spriteManifest) {
      this.sprite = scene.add
        .sprite(0, 0, textureKey, 0)
        .setOrigin(this.spriteManifest.originX, this.spriteManifest.originY)
        .setScale(this.spriteManifest.displayScale);
    } else {
      this.sprite = null;
    }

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

    const children: Phaser.GameObjects.GameObject[] = [this.bodyGraphics];
    if (this.sprite) {
      children.push(this.sprite);
    }
    children.push(this.overlayGraphics, this.nameLabel, this.stateLabel);

    this.container = scene.add.container(
      initial.transform.x,
      arena.groundY + initial.transform.laneY - initial.transform.jumpHeight,
      children,
    );

    this.sync(initial, 0);
  }

  sync(fighter: FighterCoreState, timeMs = 0, isVictoryCelebration = false): void {
    const floorScreenY = this.arena.groundY + fighter.transform.laneY;
    // Celebratory subtle pulse or procedural bob for fallback silhouettes
    const victoryBob = isVictoryCelebration ? Math.abs(Math.sin(timeMs * 0.0055)) * 6 : 0;
    const bobOffset = this.sprite
      ? victoryBob
      : fighter.state === "WALKING"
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
    this.container.setDepth(100 + fighter.transform.laneY + (isVictoryCelebration ? 20 : 0));

    const attackPhase = this.getAttackPhase(fighter);
    const hitFlash = fighter.hitstunFrames > 0 && fighter.hitstunFrames % 4 >= 2;
    const ultimateAura = fighter.energy >= 100 || fighter.state === "ULTIMATE";
    const facingArrow = fighter.facing === "right" ? "→" : "←";

    if (this.sprite && this.spriteManifest) {
      this.syncBakedSprite(fighter, hitFlash, ultimateAura, facingArrow, isVictoryCelebration);
      return;
    }

    const signature = `${fighter.height}|${fighter.facing}|${fighter.state}|${attackPhase}|${hitFlash}|${ultimateAura}`;
    if (signature !== this.lastPoseSignature) {
      this.redrawSilhouette(fighter, attackPhase, hitFlash, ultimateAura);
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

  private syncBakedSprite(
    fighter: FighterCoreState,
    hitFlash: boolean,
    ultimateAura: boolean,
    facingArrow: string,
    isVictoryCelebration: boolean,
  ): void {
    const sprite = this.sprite!;
    const manifest = this.spriteManifest!;

    sprite.setFlipX(fighter.facing === "left");

    // Subtle visual crouch squash while grounded & crouching, or heroic swell on victory
    const victoryScaleBoost = isVictoryCelebration ? 1.05 : 1.0;
    const scaleY =
      fighter.state === "CROUCHING"
        ? manifest.displayScale * 0.72
        : manifest.displayScale * victoryScaleBoost;
    const scaleX =
      fighter.state === "CROUCHING"
        ? manifest.displayScale * 1.08
        : manifest.displayScale * victoryScaleBoost;
    sprite.setScale(scaleX, scaleY);

    // Crisp hit flash / elemental attack illumination / victory glow tint
    if (hitFlash) {
      sprite.setTintFill(0xfef2f2);
    } else if (isVictoryCelebration) {
      sprite.setTint(0xfef9c3);
    } else if (fighter.state === "ULTIMATE") {
      sprite.setTint(this.palette.accent);
    } else if (fighter.state === "SPECIAL_ATTACK") {
      sprite.setTint(this.palette.bodyStroke);
    } else {
      sprite.clearTint();
    }

    const desiredClip = isVictoryCelebration ? "special" : this.resolveSpriteClip(fighter);
    const animKey = getFighterAnimKey(fighter.characterId, desiredClip);
    const attackId = fighter.activeAttack?.instanceId ?? null;
    if (attackId === null) {
      this.lastAttackInstanceId = null;
    }
    const isNewAttack = attackId !== null && attackId !== this.lastAttackInstanceId;

    if (animKey !== this.lastPlayedAnimKey || isNewAttack) {
      if (sprite.anims.animationManager.exists(animKey)) {
        sprite.play(animKey, !isNewAttack);
      }
      this.lastPlayedAnimKey = animKey;
      this.lastAttackInstanceId = attackId;
    }

    // Aura behind sprite & element-colored guard shield in front of sprite
    const isAttacking =
      fighter.state === "ATTACKING" ||
      fighter.state === "SPECIAL_ATTACK" ||
      fighter.state === "ULTIMATE";
    const overlaySig = `${fighter.facing}|${fighter.state}|${ultimateAura}|${fighter.height}|${isAttacking}|${isVictoryCelebration}`;
    if (overlaySig !== this.lastPoseSignature) {
      this.bodyGraphics.clear();
      this.overlayGraphics.clear();

      const dir = fighter.facing === "right" ? 1 : -1;
      const height = fighter.height;
      const width = fighter.width;

      // Soaring Elemental Victory Light Pillar & Golden Crown Rings
      if (isVictoryCelebration && fighter.state !== "DEFEATED") {
        this.bodyGraphics.fillStyle(this.palette.bodyStroke, 0.22);
        this.bodyGraphics.fillRect(-width * 0.95, -height * 2.4, width * 1.9, height * 2.45);
        this.bodyGraphics.fillStyle(0xfef08a, 0.16);
        this.bodyGraphics.fillRect(-width * 0.52, -height * 2.4, width * 1.04, height * 2.45);
        this.bodyGraphics.lineStyle(4, 0xfef08a, 0.92);
        this.bodyGraphics.strokeEllipse(0, -4, width * 1.9, 36);
        this.bodyGraphics.lineStyle(2.5, this.palette.bodyStroke, 0.85);
        this.bodyGraphics.strokeEllipse(0, -4, width * 2.35, 48);
      }

      // Subtle elemental ground ring under feet during attacks & specials
      if (isAttacking) {
        const ringAlpha =
          fighter.state === "ULTIMATE" ? 0.85 : fighter.state === "SPECIAL_ATTACK" ? 0.65 : 0.36;
        this.bodyGraphics.lineStyle(3, this.palette.bodyStroke, ringAlpha);
        this.bodyGraphics.strokeEllipse(0, -4, width * 1.45, 28);
        this.bodyGraphics.fillStyle(this.palette.bodyStroke, ringAlpha * 0.28);
        this.bodyGraphics.fillEllipse(0, -height * 0.52, width * 1.32, height * 1.02);
      }

      if (ultimateAura && fighter.state !== "DEFEATED") {
        this.bodyGraphics.fillStyle(
          this.palette.bodyStroke,
          fighter.state === "ULTIMATE" ? 0.34 : 0.16,
        );
        this.bodyGraphics.fillEllipse(0, -height * 0.54, width * 1.58, height * 1.2);
        this.bodyGraphics.lineStyle(3, this.palette.accent, fighter.state === "ULTIMATE" ? 0.95 : 0.55);
        this.bodyGraphics.strokeEllipse(0, -height * 0.54, width * 1.44, height * 1.12);
      }

      if (fighter.state === "BLOCKING") {
        const shieldX = dir * (width * 0.68);
        this.overlayGraphics.fillStyle(this.palette.bodyStroke, 0.26);
        this.overlayGraphics.fillRoundedRect(shieldX - 10, -height + 16, 20, height - 32, 9);
        this.overlayGraphics.lineStyle(4, this.palette.accent, 0.95);
        this.overlayGraphics.strokeRoundedRect(shieldX - 10, -height + 16, 20, height - 32, 9);
      }

      const labelHeight = fighter.state === "DEFEATED" ? 84 : height + 26;
      this.nameLabel.setPosition(0, -labelHeight - 24);
      this.stateLabel.setPosition(0, -labelHeight - 5);
      this.stateLabel.setText(isVictoryCelebration ? "★ VICTORY ★" : `${fighter.state} ${facingArrow}`);
      this.stateLabel.setColor(isVictoryCelebration ? "#fde047" : "#cbd5e1");
      this.lastPoseSignature = overlaySig;
    }
  }

  private resolveSpriteClip(
    fighter: FighterCoreState,
  ): keyof FighterSpriteManifest["clips"] {
    switch (fighter.state) {
      case "DEFEATED":
        return "ko";
      case "HITSTUN":
      case "KNOCKBACK":
        return "hit";
      case "BLOCKING":
        return "block";
      case "ULTIMATE":
      case "SPECIAL_ATTACK":
        return "special";
      case "ATTACKING":
        return fighter.activeAttack?.definition.type === "heavy" ? "heavy" : "light";
      case "JUMPING":
        return "jump";
      case "WALKING":
        return "walk";
      case "CROUCHING":
        return "block";
      case "IDLE":
      default:
        return "idle";
    }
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
      g.fillStyle(0x3f6212, 1);
      g.lineStyle(2.5, 0xa3e635, 0.95);
      g.fillRoundedRect(leanX - torsoWidth * 0.68, torsoTopY - 4, 24, 30, 6);
      g.strokeRoundedRect(leanX - torsoWidth * 0.68, torsoTopY - 4, 24, 30, 6);
      g.fillRoundedRect(leanX + torsoWidth * 0.68 - 24, torsoTopY - 4, 24, 30, 6);
      g.strokeRoundedRect(leanX + torsoWidth * 0.68 - 24, torsoTopY - 4, 24, 30, 6);
    } else if (fighter.element === "air" || fighter.element === "water") {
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

    // Leading strike fist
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
