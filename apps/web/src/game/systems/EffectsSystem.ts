import Phaser from "phaser";
import type { ArenaBoundsConfig, ElementType } from "@elemental-clash/shared";
import {
  getActiveAttackHitbox,
  getFighterHurtbox,
  getProjectileHitbox,
  isAttackInActiveWindow,
  type ArenaWorldState,
  type CombatEvent,
  type RectBox,
} from "@elemental-clash/game-core";

interface SparkBurst {
  x: number;
  y: number;
  color: number;
  ageMs: number;
  durationMs: number;
  maxRadius: number;
  blocked: boolean;
}

interface DamagePopup {
  text: Phaser.GameObjects.Text;
  ageMs: number;
  durationMs: number;
  velocityY: number;
}

const ELEMENT_VFX_COLOR: Record<ElementType, number> = {
  fire: 0xf97316,
  water: 0x38bdf8,
  earth: 0x84cc16,
  air: 0xe2e8f0,
};

export class EffectsSystem {
  private readonly scene: Phaser.Scene;
  private readonly arena: ArenaBoundsConfig;
  private readonly vfxGraphics: Phaser.GameObjects.Graphics;
  private readonly debugGraphics: Phaser.GameObjects.Graphics;

  private bursts: SparkBurst[] = [];
  private popups: DamagePopup[] = [];
  private debugEnabled = false;

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig) {
    this.scene = scene;
    this.arena = arena;
    this.vfxGraphics = scene.add.graphics().setDepth(260);
    this.debugGraphics = scene.add.graphics().setDepth(420);
  }

  setDebugEnabled(enabled: boolean): void {
    this.debugEnabled = enabled;
    if (!enabled) {
      this.debugGraphics.clear();
    }
  }

  reset(): void {
    this.bursts = [];
    for (const popup of this.popups) {
      popup.text.destroy();
    }
    this.popups = [];
    this.vfxGraphics.clear();
    this.debugGraphics.clear();
  }

  update(world: ArenaWorldState, events: readonly CombatEvent[], deltaMs: number): void {
    for (const event of events) {
      if (event.kind === "hit") {
        const screenX = event.impactX;
        const screenY = this.arena.groundY - event.impactY;
        const color = event.blocked ? 0x38bdf8 : ELEMENT_VFX_COLOR[event.element];

        this.bursts.push({
          x: screenX,
          y: screenY,
          color,
          ageMs: 0,
          durationMs: event.attackType === "ultimate" ? 360 : event.blocked ? 180 : 240,
          maxRadius:
            event.attackType === "ultimate"
              ? 125
              : event.attackType === "light"
                ? 46
                : 74,
          blocked: event.blocked,
        });

        const label = event.blocked
          ? event.damage > 0
            ? `BLOCK -${event.damage}`
            : "BLOCK"
          : `-${event.damage}`;

        const text = this.scene.add
          .text(screenX, screenY - 18, label, {
            fontFamily: "system-ui, sans-serif",
            fontSize: event.blocked
              ? "18px"
              : event.attackType === "ultimate"
                ? "40px"
                : event.attackType === "light"
                  ? "24px"
                  : "30px",
            fontStyle: "900",
            color: event.blocked ? "#7dd3fc" : "#fef08a",
            stroke: "#020617",
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setDepth(320);

        this.popups.push({
          text,
          ageMs: 0,
          durationMs: 680,
          velocityY: -88,
        });
      }
    }

    this.renderEffects(world, deltaMs);
    this.renderDebugBoxes(world);
  }

  destroy(): void {
    this.reset();
    this.vfxGraphics.destroy();
    this.debugGraphics.destroy();
  }

  private renderEffects(world: ArenaWorldState, deltaMs: number): void {
    const g = this.vfxGraphics;
    g.clear();

    // 1. Active melee, elemental special, and ultimate area VFX
    for (const fighter of world.fighters) {
      const active = fighter.activeAttack;
      if (!active || active.definition.projectile) continue;
      if (!isAttackInActiveWindow(active.definition, active.frame)) continue;

      const hitbox = getActiveAttackHitbox(fighter);
      if (!hitbox) continue;

      const centerX = hitbox.x + hitbox.width / 2;
      const centerY = this.arena.groundY - (hitbox.y + hitbox.height / 2);
      const id = active.definition.id;

      if (id === "water-tidal-whip") {
        g.fillStyle(0x0ea5e9, 0.34);
        g.fillEllipse(centerX, centerY, hitbox.width, hitbox.height * 0.85);
        g.lineStyle(5, 0x7dd3fc, 0.95);
        g.strokeEllipse(centerX, centerY, hitbox.width * 0.95, hitbox.height * 0.55);
      } else if (id === "air-gale-dash") {
        const dir = fighter.facing === "right" ? 1 : -1;
        g.fillStyle(0xe2e8f0, 0.25);
        g.fillEllipse(centerX, centerY, hitbox.width * 1.1, hitbox.height * 0.8);
        g.lineStyle(4, 0xffffff, 0.9);
        for (const offsetY of [-22, 0, 22]) {
          g.beginPath();
          g.moveTo(centerX - dir * 72, centerY + offsetY);
          g.lineTo(centerX + dir * 58, centerY + offsetY * 0.5);
          g.strokePath();
        }
      } else if (id === "fire-inferno-nova") {
        g.fillStyle(0xea580c, 0.36);
        g.fillEllipse(centerX, centerY, hitbox.width, hitbox.height);
        g.fillStyle(0xf97316, 0.5);
        g.fillEllipse(centerX, centerY, hitbox.width * 0.72, hitbox.height * 0.72);
        g.fillStyle(0xfef08a, 0.7);
        g.fillEllipse(centerX, centerY, hitbox.width * 0.42, hitbox.height * 0.42);
        g.lineStyle(6, 0xfef08a, 0.95);
        g.strokeEllipse(centerX, centerY, hitbox.width * 0.96, hitbox.height * 0.92);
      } else if (id === "earth-tectonic-earthquake") {
        const topY = this.arena.groundY - (hitbox.y + hitbox.height);
        g.fillStyle(0x65a30d, 0.32);
        g.fillRect(hitbox.x, topY, hitbox.width, hitbox.height);
        g.fillStyle(0xa3e635, 0.82);
        const spikes = 7;
        const spikeW = hitbox.width / spikes;
        for (let i = 0; i < spikes; i += 1) {
          const sx = hitbox.x + i * spikeW;
          g.fillTriangle(
            sx + 4,
            this.arena.groundY,
            sx + spikeW / 2,
            topY - 12,
            sx + spikeW - 4,
            this.arena.groundY,
          );
        }
      } else if (id === "air-tempest-cyclone") {
        g.fillStyle(0x94a3b8, 0.24);
        g.fillEllipse(centerX, centerY, hitbox.width, hitbox.height);
        g.lineStyle(4, 0xf8fafc, 0.9);
        for (let ring = 0; ring < 5; ring += 1) {
          const ringY = this.arena.groundY - (hitbox.y + 28 + ring * 55);
          const ringW = hitbox.width * (0.45 + ring * 0.13);
          g.strokeEllipse(centerX, ringY, ringW, 24);
        }
      } else {
        const slashColor = ELEMENT_VFX_COLOR[fighter.element];
        g.fillStyle(slashColor, 0.28);
        g.fillEllipse(centerX, centerY, hitbox.width, hitbox.height);
        g.lineStyle(4, 0xfef08a, 0.85);
        g.strokeEllipse(centerX, centerY, hitbox.width * 0.85, hitbox.height * 0.72);
      }
    }

    // 2. Active elemental projectiles (Flame Surge, Boulder Toss, Abyssal Tidal Wave)
    for (const proj of world.projectiles) {
      const sx = proj.x;
      const sy = this.arena.groundY - proj.y;
      const dir = proj.velocityX >= 0 ? 1 : -1;

      if (proj.element === "earth") {
        // Spinning jagged earth boulder
        g.fillStyle(0x3f6212, 0.35);
        g.fillEllipse(sx - dir * 32, sy + 6, proj.width * 1.1, proj.height * 0.65);
        g.fillStyle(0x4d7c0f, 1);
        g.lineStyle(4, 0xa3e635, 0.95);
        g.fillCircle(sx, sy, proj.width * 0.48);
        g.strokeCircle(sx, sy, proj.width * 0.48);
        g.fillStyle(0xd9f99d, 0.7);
        g.fillCircle(sx + dir * 10, sy - 8, 10);
      } else if (proj.element === "water" && proj.isUltimate) {
        // Giant Abyssal Tidal Wave crest
        g.fillStyle(0x0284c7, 0.55);
        g.fillRoundedRect(
          sx - proj.width / 2,
          sy - proj.height / 2,
          proj.width,
          proj.height,
          28,
        );
        g.fillStyle(0x38bdf8, 0.85);
        g.fillEllipse(sx + dir * 16, sy - 22, proj.width * 0.92, proj.height * 0.65);
        g.lineStyle(6, 0xe0f2fe, 0.95);
        g.strokeEllipse(sx + dir * 20, sy - 34, proj.width * 0.75, proj.height * 0.35);
      } else {
        // Fire Flame Surge fireball
        g.fillStyle(0xea580c, 0.38);
        g.fillTriangle(
          sx - dir * 74,
          sy,
          sx - dir * 10,
          sy - proj.height * 0.46,
          sx - dir * 10,
          sy + proj.height * 0.46,
        );
        g.fillStyle(0xf97316, 0.9);
        g.fillEllipse(sx, sy, proj.width, proj.height);
        g.fillStyle(0xfef08a, 1);
        g.fillEllipse(sx + dir * 6, sy, proj.width * 0.52, proj.height * 0.52);
      }
    }

    // 3. Expanding hit & block sparks
    const nextBursts: SparkBurst[] = [];
    for (const burst of this.bursts) {
      burst.ageMs += deltaMs;
      if (burst.ageMs >= burst.durationMs) continue;

      const t = burst.ageMs / burst.durationMs;
      const radius = 12 + burst.maxRadius * t;
      const alpha = 1 - t;

      g.lineStyle(burst.blocked ? 5 : 4, burst.color, alpha);
      g.strokeCircle(burst.x, burst.y, radius);

      if (!burst.blocked) {
        g.lineStyle(3, 0xffffff, alpha);
        for (let i = 0; i < 6; i += 1) {
          const angle = (Math.PI * 2 * i) / 6 + t * 0.4;
          const r1 = radius * 0.45;
          const r2 = radius * 1.15;
          g.beginPath();
          g.moveTo(burst.x + Math.cos(angle) * r1, burst.y + Math.sin(angle) * r1);
          g.lineTo(burst.x + Math.cos(angle) * r2, burst.y + Math.sin(angle) * r2);
          g.strokePath();
        }
      }

      nextBursts.push(burst);
    }
    this.bursts = nextBursts;

    // 4. Floating damage popups
    const nextPopups: DamagePopup[] = [];
    for (const popup of this.popups) {
      popup.ageMs += deltaMs;
      if (popup.ageMs >= popup.durationMs) {
        popup.text.destroy();
        continue;
      }
      const dtSec = deltaMs / 1000;
      popup.text.y += popup.velocityY * dtSec;
      popup.text.setAlpha(1 - popup.ageMs / popup.durationMs);
      nextPopups.push(popup);
    }
    this.popups = nextPopups;
  }

  private renderDebugBoxes(world: ArenaWorldState): void {
    const dg = this.debugGraphics;
    dg.clear();
    if (!this.debugEnabled) return;

    const drawArenaBox = (box: RectBox, strokeColor: number, fillAlpha: number) => {
      const topScreenY = this.arena.groundY - (box.y + box.height);
      dg.fillStyle(strokeColor, fillAlpha);
      dg.fillRect(box.x, topScreenY, box.width, box.height);
      dg.lineStyle(2, strokeColor, 0.95);
      dg.strokeRect(box.x, topScreenY, box.width, box.height);
    };

    for (const fighter of world.fighters) {
      drawArenaBox(getFighterHurtbox(fighter), 0x22c55e, 0.14);
      const hitbox = getActiveAttackHitbox(fighter);
      if (hitbox) {
        drawArenaBox(hitbox, 0xef4444, 0.28);
      }
    }

    for (const proj of world.projectiles) {
      drawArenaBox(getProjectileHitbox(proj), 0xf59e0b, 0.28);
    }
  }
}
