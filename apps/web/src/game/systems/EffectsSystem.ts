import Phaser from "phaser";
import type { ArenaBoundsConfig, ElementType } from "@elemental-clash/shared";
import { isTouchMobileDevice } from "../../platform/mobileDisplay.js";
import {
  getActiveAttackHitbox,
  getFighterHurtbox,
  getProjectileHitbox,
  isAttackInActiveWindow,
  type ArenaWorldState,
  type CombatEvent,
  type FighterCoreState,
  type ProjectileEntity,
  type RectBox,
} from "@elemental-clash/game-core";

interface ElementVisualPalette {
  readonly primary: number;
  readonly secondary: number;
  readonly core: number;
  readonly dark: number;
}

const ELEMENT_PALETTE: Record<ElementType, ElementVisualPalette> = {
  fire: {
    primary: 0xf97316,
    secondary: 0xef4444,
    core: 0xfef08a,
    dark: 0x9a3412,
  },
  water: {
    primary: 0x0ea5e9,
    secondary: 0x38bdf8,
    core: 0xe0f2fe,
    dark: 0x0369a1,
  },
  earth: {
    primary: 0x84cc16,
    secondary: 0xa16207,
    core: 0xecfccb,
    dark: 0x3f3f46,
  },
  air: {
    primary: 0xe2e8f0,
    secondary: 0xa78bfa,
    core: 0xffffff,
    dark: 0x64748b,
  },
};

type ParticleShape = "ember" | "droplet" | "rock" | "wind" | "ring";

interface ElementalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  rotation: number;
  spin: number;
  ageMs: number;
  durationMs: number;
  color: number;
  coreColor: number;
  shape: ParticleShape;
  additive: boolean;
}

interface SlashEffect {
  x: number;
  y: number;
  width: number;
  height: number;
  dir: 1 | -1;
  element: ElementType;
  isHeavy: boolean;
  isSpecialWhip: boolean;
  originX: number;
  originY: number;
  ageMs: number;
  durationMs: number;
}

interface SparkBurst {
  x: number;
  y: number;
  element: ElementType;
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

const DESKTOP_MAX_PARTICLES = 140;
const MOBILE_MAX_PARTICLES = 80;

export class EffectsSystem {
  private readonly scene: Phaser.Scene;
  private readonly arena: ArenaBoundsConfig;
  private readonly baseGraphics: Phaser.GameObjects.Graphics;
  private readonly glowGraphics: Phaser.GameObjects.Graphics;
  private readonly debugGraphics: Phaser.GameObjects.Graphics;
  private readonly maxParticles: number;

  private particles: ElementalParticle[] = [];
  private particleOverwriteIdx = 0;
  private slashes: SlashEffect[] = [];
  private bursts: SparkBurst[] = [];
  private popups: DamagePopup[] = [];
  private triggeredAttackIds = new Set<number>();
  private elapsedMs = 0;
  private debugEnabled = false;
  private hadEffectsLastFrame = false;

  constructor(scene: Phaser.Scene, arena: ArenaBoundsConfig) {
    this.scene = scene;
    this.arena = arena;
    this.maxParticles = isTouchMobileDevice() ? MOBILE_MAX_PARTICLES : DESKTOP_MAX_PARTICLES;
    this.baseGraphics = scene.add.graphics().setDepth(258);
    this.glowGraphics = scene.add.graphics().setDepth(266).setBlendMode(Phaser.BlendModes.ADD);
    this.debugGraphics = scene.add.graphics().setDepth(420);
  }

  setDebugEnabled(enabled: boolean): void {
    this.debugEnabled = enabled;
    if (!enabled) {
      this.debugGraphics.clear();
    }
  }

  reset(): void {
    this.particles = [];
    this.particleOverwriteIdx = 0;
    this.slashes = [];
    this.bursts = [];
    this.triggeredAttackIds.clear();
    for (const popup of this.popups) {
      popup.text.destroy();
    }
    this.popups = [];
    this.hadEffectsLastFrame = false;
    this.baseGraphics.clear();
    this.glowGraphics.clear();
    this.debugGraphics.clear();
  }

  update(world: ArenaWorldState, events: readonly CombatEvent[], deltaMs: number): void {
    this.elapsedMs += deltaMs;

    for (const event of events) {
      if (event.kind === "hit") {
        const screenX = event.impactX;
        const screenY = this.arena.groundY - event.impactY;

        this.bursts.push({
          x: screenX,
          y: screenY,
          element: event.element,
          ageMs: 0,
          durationMs: event.attackType === "ultimate" ? 390 : event.blocked ? 200 : 260,
          maxRadius:
            event.attackType === "ultimate"
              ? 145
              : event.attackType === "light"
                ? 52
                : 86,
          blocked: event.blocked,
        });

        this.spawnImpactParticles(
          screenX,
          screenY,
          event.element,
          event.blocked ? 6 : event.attackType === "ultimate" ? 24 : event.attackType === "light" ? 9 : 15,
          event.blocked,
        );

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
      } else if (event.kind === "ultimate-activated") {
        const caster = world.fighters.find((f) => f.slot === event.slot);
        if (caster) {
          const cx = caster.transform.x;
          const cy = this.arena.groundY - caster.transform.jumpHeight - caster.height * 0.52;
          this.spawnImpactParticles(cx, cy, event.element, 20, false);
        }
      }
    }

    this.detectFreshAttackSlashes(world);
    this.emitProjectileTrails(world);
    this.emitVictoryCelebrationParticles(world);
    this.renderEffects(world, deltaMs);
    this.renderDebugBoxes(world);
  }

  private emitVictoryCelebrationParticles(world: ArenaWorldState): void {
    if (world.roundPhase !== "ROUND_OVER" && world.roundPhase !== "MATCH_OVER") return;
    const victorSlot =
      world.winnerSlot ?? (world.lastRoundWinner !== "draw" ? world.lastRoundWinner : null);
    if (!victorSlot) return;

    const victor = world.fighters[victorSlot === "p1" ? 0 : 1];
    if (victor.state === "DEFEATED") return;

    const pal = ELEMENT_PALETTE[victor.element];
    if (Math.random() < 0.72) {
      this.pushParticle({
        x: victor.transform.x + (Math.random() - 0.5) * 150,
        y: this.arena.groundY - 10 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 45,
        vy: -130 - Math.random() * 140,
        gravity: -45,
        drag: 0.98,
        size: 4 + Math.random() * 5,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 8,
        ageMs: 0,
        durationMs: 560 + Math.random() * 340,
        color: Math.random() < 0.35 ? 0xfbbf24 : pal.primary,
        coreColor: 0xfef08a,
        shape: this.shapeForElement(victor.element),
        additive: victor.element !== "earth",
      });
    }
  }

  destroy(): void {
    this.reset();
    this.baseGraphics.destroy();
    this.glowGraphics.destroy();
    this.debugGraphics.destroy();
  }

  private detectFreshAttackSlashes(world: ArenaWorldState): void {
    if (world.fighters[0].activeAttack === null && world.fighters[1].activeAttack === null) {
      if (this.triggeredAttackIds.size > 0) {
        this.triggeredAttackIds.clear();
      }
      return;
    }

    // Keep Set trimmed to only active attack instances
    const activeIds = new Set<number>();
    for (const fighter of world.fighters) {
      const active = fighter.activeAttack;
      if (!active) continue;
      activeIds.add(active.instanceId);

      if (active.definition.projectile) continue;
      if (!isAttackInActiveWindow(active.definition, active.frame)) continue;
      if (this.triggeredAttackIds.has(active.instanceId)) continue;

      const hitbox = getActiveAttackHitbox(fighter);
      if (!hitbox) continue;

      this.triggeredAttackIds.add(active.instanceId);
      const dir: 1 | -1 = fighter.facing === "right" ? 1 : -1;
      const centerX = hitbox.x + hitbox.width / 2;
      const centerY = this.arena.groundY - (hitbox.y + hitbox.height / 2);
      const originX = fighter.transform.x + dir * 24;
      const originY = this.arena.groundY - fighter.transform.jumpHeight - fighter.height * 0.56;
      const id = active.definition.id;
      const isHeavy = active.definition.type === "heavy" || active.definition.type === "special";
      const isSpecialWhip = id === "water-tidal-whip";

      if (
        active.definition.type === "light" ||
        active.definition.type === "heavy" ||
        isSpecialWhip
      ) {
        this.slashes.push({
          x: centerX,
          y: centerY,
          width: hitbox.width,
          height: hitbox.height,
          dir,
          element: fighter.element,
          isHeavy,
          isSpecialWhip,
          originX,
          originY,
          ageMs: 0,
          durationMs: isSpecialWhip ? 320 : isHeavy ? 270 : 210,
        });

        this.spawnSwingParticles(
          centerX,
          centerY,
          dir,
          fighter.element,
          isSpecialWhip ? 16 : isHeavy ? 12 : 7,
        );
      } else if (id === "air-gale-dash") {
        this.spawnSwingParticles(centerX, centerY, dir, "air", 14);
      } else if (id === "fire-inferno-nova") {
        this.spawnImpactParticles(centerX, centerY, "fire", 26, false);
      } else if (id === "earth-tectonic-earthquake") {
        for (let i = 0; i < 6; i += 1) {
          const rx = hitbox.x + (hitbox.width * (i + 0.5)) / 6;
          this.spawnImpactParticles(rx, this.arena.groundY - 12, "earth", 5, false);
        }
      } else if (id === "air-tempest-cyclone") {
        this.spawnImpactParticles(centerX, centerY, "air", 22, false);
      }
    }

    for (const id of this.triggeredAttackIds) {
      if (!activeIds.has(id)) {
        this.triggeredAttackIds.delete(id);
      }
    }
  }

  private emitProjectileTrails(world: ArenaWorldState): void {
    for (const proj of world.projectiles) {
      const sx = proj.x;
      const sy = this.arena.groundY - proj.y;
      const dir: 1 | -1 = proj.velocityX >= 0 ? 1 : -1;

      if (proj.element === "fire") {
        this.pushParticle({
          x: sx - dir * 18 + (Math.random() - 0.5) * 18,
          y: sy + (Math.random() - 0.5) * 24,
          vx: -dir * (80 + Math.random() * 140),
          vy: -45 - Math.random() * 85,
          gravity: -40,
          drag: 0.94,
          size: 5 + Math.random() * 6,
          rotation: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 8,
          ageMs: 0,
          durationMs: 240 + Math.random() * 160,
          color: 0xf97316,
          coreColor: 0xfef08a,
          shape: "ember",
          additive: true,
        });
      } else if (proj.element === "earth") {
        if (Math.random() < 0.72) {
          this.pushParticle({
            x: sx - dir * 24 + (Math.random() - 0.5) * 20,
            y: sy + 8 + (Math.random() - 0.5) * 22,
            vx: -dir * (40 + Math.random() * 90),
            vy: -30 - Math.random() * 60,
            gravity: 520,
            drag: 0.96,
            size: 5 + Math.random() * 6,
            rotation: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 12,
            ageMs: 0,
            durationMs: 320 + Math.random() * 160,
            color: 0x57534e,
            coreColor: 0xa3e635,
            shape: "rock",
            additive: false,
          });
        }
      } else if (proj.element === "water") {
        for (let i = 0; i < 2; i += 1) {
          this.pushParticle({
            x: sx + (Math.random() - 0.5) * proj.width * 0.6,
            y: sy - proj.height * 0.25 + (Math.random() - 0.5) * 50,
            vx: -dir * (60 + Math.random() * 130),
            vy: -90 - Math.random() * 120,
            gravity: 480,
            drag: 0.97,
            size: 4 + Math.random() * 5,
            rotation: 0,
            spin: 0,
            ageMs: 0,
            durationMs: 340 + Math.random() * 180,
            color: 0x38bdf8,
            coreColor: 0xe0f2fe,
            shape: "droplet",
            additive: true,
          });
        }
      }
    }
  }

  private renderEffects(world: ArenaWorldState, deltaMs: number): void {
    const base = this.baseGraphics;
    const glow = this.glowGraphics;

    const hasFighterEffect =
      world.fighters[0].activeAttack !== null || world.fighters[1].activeAttack !== null;
    const hasActiveGraphics =
      hasFighterEffect ||
      world.projectiles.length > 0 ||
      this.slashes.length > 0 ||
      this.particles.length > 0 ||
      this.bursts.length > 0;

    if (hasActiveGraphics) {
      base.clear();
      glow.clear();
      this.hadEffectsLastFrame = true;

      // 1. Startup elemental charge flares & active continuous special/ultimate effects
      if (hasFighterEffect) {
        for (const fighter of world.fighters) {
          this.renderFighterStartupCharge(fighter, base, glow);
          this.renderActiveContinuousAttack(fighter, base, glow);
        }
      }

      // 2. Lingering elemental melee slash arcs & Tidal Whip lash
      if (this.slashes.length > 0) {
        const nextSlashes: SlashEffect[] = [];
        for (const slash of this.slashes) {
          slash.ageMs += deltaMs;
          if (slash.ageMs >= slash.durationMs) continue;
          this.drawElementalSlash(slash, base, glow);
          nextSlashes.push(slash);
        }
        this.slashes = nextSlashes;
      }

      // 3. Active elemental projectiles (Flame Surge, Boulder Toss, Abyssal Tidal Wave)
      if (world.projectiles.length > 0) {
        for (const proj of world.projectiles) {
          this.drawProjectile(proj, base, glow);
        }
      }

      // 4. Elemental physics particles
      if (this.particles.length > 0) {
        this.updateAndDrawParticles(deltaMs, base, glow);
      }

      // 5. Expanding elemental hit & guard bursts
      if (this.bursts.length > 0) {
        const nextBursts: SparkBurst[] = [];
        for (const burst of this.bursts) {
          burst.ageMs += deltaMs;
          if (burst.ageMs >= burst.durationMs) continue;
          this.drawSparkBurst(burst, base, glow);
          nextBursts.push(burst);
        }
        this.bursts = nextBursts;
      }
    } else if (this.hadEffectsLastFrame) {
      base.clear();
      glow.clear();
      this.hadEffectsLastFrame = false;
    }

    // 6. Floating damage popups
    if (this.popups.length > 0) {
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
  }

  private renderFighterStartupCharge(
    fighter: FighterCoreState,
    base: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    const active = fighter.activeAttack;
    if (!active) return;
    if (active.frame >= active.definition.startupFrames) return;
    if (active.definition.type === "light") return;

    const progress = active.frame / Math.max(1, active.definition.startupFrames);
    const dir = fighter.facing === "right" ? 1 : -1;
    const pal = ELEMENT_PALETTE[fighter.element];
    const handX = fighter.transform.x + dir * 32;
    const handY = this.arena.groundY - fighter.transform.jumpHeight - fighter.height * 0.56;
    const isUlt = active.definition.type === "ultimate";
    const radius = (isUlt ? 64 : 34) * (1.2 - progress * 0.55);

    if (fighter.element === "earth") {
      // Seismic ground charge glow beneath Doran's boots
      const gy = this.arena.groundY;
      base.lineStyle(3, pal.primary, 0.55 * progress);
      base.strokeEllipse(fighter.transform.x, gy, radius * 2.8, 22);
      glow.fillStyle(pal.primary, 0.24 * progress);
      glow.fillCircle(handX, handY, radius * 0.9);
    } else if (fighter.element === "air") {
      // Converging wind spiral rings
      glow.lineStyle(2.5, pal.core, 0.7 * progress);
      const angle = this.elapsedMs * 0.015;
      glow.beginPath();
      glow.arc(handX, handY, radius, angle, angle + Math.PI * 1.35);
      glow.strokePath();
      glow.lineStyle(2, pal.secondary, 0.65 * progress);
      glow.beginPath();
      glow.arc(handX, handY, radius * 0.68, -angle, -angle + Math.PI * 1.2);
      glow.strokePath();
    } else {
      // Fire / Water gathering orb flare at hands
      glow.fillStyle(pal.primary, (isUlt ? 0.42 : 0.28) * progress);
      glow.fillCircle(handX, handY, radius);
      glow.fillStyle(pal.core, (isUlt ? 0.72 : 0.48) * progress);
      glow.fillCircle(handX, handY, radius * 0.42);
    }
  }

  private renderActiveContinuousAttack(
    fighter: FighterCoreState,
    base: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    const active = fighter.activeAttack;
    if (!active || active.definition.projectile) return;
    if (!isAttackInActiveWindow(active.definition, active.frame)) return;

    const hitbox = getActiveAttackHitbox(fighter);
    if (!hitbox) return;

    const centerX = hitbox.x + hitbox.width / 2;
    const centerY = this.arena.groundY - (hitbox.y + hitbox.height / 2);
    const id = active.definition.id;
    const dir = fighter.facing === "right" ? 1 : -1;
    const t = this.elapsedMs * 0.012;

    if (id === "air-gale-dash") {
      // Aerodynamic wind-lance cone wrapping Aeris
      const noseX = centerX + dir * (hitbox.width * 0.56);
      const tailX = centerX - dir * (hitbox.width * 0.72);
      const halfH = hitbox.height * 0.54;

      glow.fillStyle(0xa78bfa, 0.2);
      glow.fillTriangle(noseX, centerY, tailX, centerY - halfH, tailX, centerY + halfH);

      // Triple razor wind-chevrons slicing forward
      for (let i = 0; i < 3; i += 1) {
        const shift = dir * (-i * 34 + ((this.elapsedMs * 0.25) % 24));
        const tipX = noseX + shift;
        const backX = tipX - dir * (66 - i * 10);
        const spanY = halfH * (1 - i * 0.16);
        glow.lineStyle(4 - i * 0.8, i === 0 ? 0xffffff : 0xc4b5fd, 0.92 - i * 0.22);
        glow.beginPath();
        glow.moveTo(backX, centerY - spanY);
        glow.lineTo(tipX, centerY);
        glow.lineTo(backX, centerY + spanY);
        glow.strokePath();
      }

      // Spiral slipstream wind ribbons
      for (const offset of [-24, 0, 24]) {
        glow.lineStyle(2.5, 0xf8fafc, 0.72);
        glow.beginPath();
        glow.moveTo(tailX - dir * 32, centerY + offset + Math.sin(t + offset) * 6);
        glow.lineTo(noseX - dir * 12, centerY + offset * 0.35);
        glow.strokePath();
      }

      if (Math.random() < 0.85) {
        this.pushParticle({
          x: centerX - dir * 20,
          y: centerY + (Math.random() - 0.5) * hitbox.height * 0.7,
          vx: -dir * (240 + Math.random() * 180),
          vy: (Math.random() - 0.5) * 90,
          gravity: 0,
          drag: 0.92,
          size: 16 + Math.random() * 16,
          rotation: 0,
          spin: 0,
          ageMs: 0,
          durationMs: 180,
          color: 0xc4b5fd,
          coreColor: 0xffffff,
          shape: "wind",
          additive: true,
        });
      }
    } else if (id === "fire-inferno-nova") {
      // Towering solar flame nova with flickering flame tongues
      const rx = hitbox.width * 0.5;
      const ry = hitbox.height * 0.5;
      base.fillStyle(0x9a3412, 0.36);
      base.fillEllipse(centerX, centerY, hitbox.width * 1.06, hitbox.height * 1.04);

      glow.fillStyle(0xea580c, 0.45);
      glow.fillEllipse(centerX, centerY, hitbox.width, hitbox.height);
      glow.fillStyle(0xf97316, 0.58);
      glow.fillEllipse(centerX, centerY, hitbox.width * 0.74, hitbox.height * 0.74);
      glow.fillStyle(0xfef08a, 0.78);
      glow.fillEllipse(centerX, centerY, hitbox.width * 0.4, hitbox.height * 0.42);

      // Flickering flame tongues erupting radially
      const tongues = 12;
      for (let i = 0; i < tongues; i += 1) {
        const a = (Math.PI * 2 * i) / tongues + Math.sin(t + i) * 0.14;
        const reach = 1.08 + Math.sin(t * 2.4 + i * 1.9) * 0.16;
        const bx = centerX + Math.cos(a) * rx * 0.62;
        const by = centerY + Math.sin(a) * ry * 0.62;
        const tx = centerX + Math.cos(a) * rx * reach;
        const ty = centerY + Math.sin(a) * ry * reach;
        const perpX = -Math.sin(a) * 20;
        const perpY = Math.cos(a) * 18;
        glow.fillStyle(i % 2 === 0 ? 0xf97316 : 0xfde047, 0.78);
        glow.fillTriangle(bx + perpX, by + perpY, tx, ty, bx - perpX, by - perpY);
      }

      glow.lineStyle(5, 0xfef08a, 0.92);
      glow.strokeEllipse(centerX, centerY, hitbox.width * 0.96, hitbox.height * 0.9);
    } else if (id === "earth-tectonic-earthquake") {
      // Glowing emerald seismic ground fissure + jagged two-tone stone spires
      const topY = this.arena.groundY - (hitbox.y + hitbox.height);
      const groundY = this.arena.groundY;

      glow.fillStyle(0x84cc16, 0.42);
      glow.fillEllipse(centerX, groundY, hitbox.width * 1.04, 34);
      glow.lineStyle(4, 0xd9f99d, 0.9);
      glow.beginPath();
      glow.moveTo(hitbox.x, groundY);
      glow.lineTo(hitbox.x + hitbox.width, groundY);
      glow.strokePath();

      const spikes = 9;
      const spikeW = hitbox.width / spikes;
      for (let i = 0; i < spikes; i += 1) {
        const sx = hitbox.x + i * spikeW;
        const heightMod = 0.78 + ((i * 37) % 5) * 0.11;
        const peakY = groundY - (groundY - topY + 26) * heightMod;
        const lean = ((i % 2 === 0 ? 1 : -1) * spikeW) * 0.16;
        const peakX = sx + spikeW * 0.5 + lean;

        // Dark shadowed rock face
        base.fillStyle(0x292524, 0.95);
        base.fillTriangle(sx + 2, groundY + 4, peakX, peakY, sx + spikeW - 2, groundY + 4);
        // Lit olive-stone facet
        base.fillStyle(0x4d7c0f, 0.92);
        base.fillTriangle(sx + 6, groundY + 4, peakX, peakY, peakX + 4, groundY + 4);
        // Glowing emerald crystal seam along ridge
        glow.lineStyle(3, 0xbef264, 0.95);
        glow.beginPath();
        glow.moveTo(peakX, peakY);
        glow.lineTo(sx + spikeW * 0.5, groundY);
        glow.strokePath();
      }
    } else if (id === "air-tempest-cyclone") {
      // Towering animated spinning wind tornado funnel
      const baseY = this.arena.groundY - hitbox.y;
      const topY = baseY - hitbox.height;

      base.fillStyle(0x475569, 0.22);
      base.fillTriangle(
        centerX - hitbox.width * 0.52,
        topY,
        centerX + hitbox.width * 0.52,
        topY,
        centerX,
        baseY + 8,
      );

      const rings = 7;
      for (let r = 0; r < rings; r += 1) {
        const frac = r / (rings - 1);
        const ry = baseY - frac * hitbox.height;
        const rw = hitbox.width * (0.28 + frac * 0.78);
        const sway = Math.sin(t * 1.8 + r * 0.9) * 14;
        glow.lineStyle(r % 2 === 0 ? 4.5 : 3, r % 2 === 0 ? 0xffffff : 0xc4b5fd, 0.88 - frac * 0.15);
        glow.strokeEllipse(centerX + sway, ry, rw, 22 + frac * 14);
      }

      // Swirling upward wind arcs
      for (let s = 0; s < 3; s += 1) {
        const phase = t * 2.2 + s * 2.1;
        const y1 = baseY - ((phase * 48) % hitbox.height);
        const y2 = Math.max(topY, y1 - 58);
        const x1 = centerX + Math.sin(phase) * (hitbox.width * 0.34);
        const x2 = centerX + Math.sin(phase + 1.4) * (hitbox.width * 0.42);
        glow.lineStyle(3.5, 0xe0e7ff, 0.9);
        glow.beginPath();
        glow.moveTo(x1, y1);
        glow.lineTo(x2, y2);
        glow.strokePath();
      }
    }
  }

  private drawElementalSlash(
    slash: SlashEffect,
    base: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    const progress = slash.ageMs / slash.durationMs;
    const alpha = Math.max(0, 1 - progress * progress);
    const pal = ELEMENT_PALETTE[slash.element];

    if (slash.isSpecialWhip) {
      // Mira's Tidal Whip: animated undulating serpentine water ribbon lashing forward!
      const whipLength = slash.width * (0.85 + Math.min(0.25, progress * 0.5));
      const segments = 14;
      const startX = slash.originX;
      const startY = slash.originY;
      const points: Array<{ x: number; y: number }> = [];

      for (let i = 0; i <= segments; i += 1) {
        const frac = i / segments;
        const px = startX + slash.dir * (whipLength * frac);
        const wave = Math.sin(frac * Math.PI * 2.2 - progress * 9) * (24 * Math.sin(frac * Math.PI));
        const py = startY + (slash.y - startY) * frac + wave;
        points.push({ x: px, y: py });
      }

      // Deep ocean shadow body
      base.lineStyle(22 * alpha + 6, pal.dark, 0.65 * alpha);
      this.strokePolyline(base, points);
      // Translucent cyan water lash
      glow.lineStyle(14 * alpha + 4, pal.primary, 0.9 * alpha);
      this.strokePolyline(glow, points);
      // Shimmering white sea-foam spine
      glow.lineStyle(5 * alpha + 2, pal.core, 0.95 * alpha);
      this.strokePolyline(glow, points);

      // Whip tip water splash flare
      const tip = points[points.length - 1]!;
      glow.fillStyle(pal.secondary, 0.55 * alpha);
      glow.fillEllipse(tip.x, tip.y, 54 * (1 - progress * 0.3), 34 * (1 - progress * 0.3));
      glow.fillStyle(pal.core, 0.85 * alpha);
      glow.fillCircle(tip.x, tip.y, 12 * alpha);
      return;
    }

    // Sweeping crescent elemental melee arcs for Light & Heavy attacks (J/K, N/M)
    const sweepRadiusX = slash.width * (slash.isHeavy ? 0.66 : 0.58) * (0.9 + progress * 0.22);
    const sweepRadiusY = slash.height * (slash.isHeavy ? 0.72 : 0.62);
    const startAngle = slash.dir > 0 ? -Math.PI * 0.62 : Math.PI * 0.38;
    const endAngle = slash.dir > 0 ? Math.PI * 0.42 : Math.PI * 1.42;
    const steps = 12;

    const outerPts: Array<{ x: number; y: number }> = [];
    const innerPts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const angle = startAngle + (endAngle - startAngle) * u;
      const taper = Math.sin(u * Math.PI);
      const thick = (slash.isHeavy ? 28 : 18) * taper * (1 - progress * 0.45);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const ox = slash.x - slash.dir * 18 + cosA * sweepRadiusX;
      const oy = slash.y + sinA * sweepRadiusY;
      outerPts.push({ x: ox, y: oy });
      innerPts.push({
        x: ox - cosA * thick,
        y: oy - sinA * thick * 0.75,
      });
    }

    // Build filled crescent ribbon polygon
    const poly: Phaser.Types.Math.Vector2Like[] = [...outerPts, ...innerPts.reverse()];

    if (slash.element === "fire") {
      base.fillStyle(pal.secondary, 0.42 * alpha);
      base.fillPoints(poly, true);
      glow.fillStyle(pal.primary, 0.78 * alpha);
      glow.fillPoints(poly, true);
      glow.lineStyle(slash.isHeavy ? 6 : 4, pal.core, 0.95 * alpha);
      this.strokePolyline(glow, outerPts);
    } else if (slash.element === "water") {
      base.fillStyle(pal.dark, 0.4 * alpha);
      base.fillPoints(poly, true);
      glow.fillStyle(pal.primary, 0.65 * alpha);
      glow.fillPoints(poly, true);
      glow.lineStyle(slash.isHeavy ? 6 : 4, pal.core, 0.95 * alpha);
      this.strokePolyline(glow, outerPts);
      // Secondary trailing water ribbon
      glow.lineStyle(2.5, pal.secondary, 0.7 * alpha);
      this.strokePolyline(glow, innerPts);
    } else if (slash.element === "earth") {
      // Heavy faceted stone shockwave arc + glowing emerald mineral edge
      base.fillStyle(0x44403c, 0.65 * alpha);
      base.fillPoints(poly, true);
      glow.fillStyle(pal.primary, 0.55 * alpha);
      glow.fillPoints(poly, true);
      glow.lineStyle(slash.isHeavy ? 6 : 4, pal.core, 0.92 * alpha);
      this.strokePolyline(glow, outerPts);
      if (slash.isHeavy) {
        // Concussive earth impact ring for Doran's Spartan Kick
        glow.lineStyle(4, pal.primary, 0.75 * alpha);
        glow.strokeEllipse(
          slash.x + slash.dir * 16,
          slash.y,
          28 + progress * 44,
          64 + progress * 34,
        );
      }
    } else {
      // Air: twin razor silver-violet crescent wind blades
      glow.fillStyle(pal.secondary, 0.45 * alpha);
      glow.fillPoints(poly, true);
      glow.lineStyle(slash.isHeavy ? 5.5 : 3.8, pal.core, 0.96 * alpha);
      this.strokePolyline(glow, outerPts);
      // Second inner wind blade shifted slightly behind
      const shifted = outerPts.map((pt) => ({
        x: pt.x - slash.dir * 18,
        y: pt.y + 4,
      }));
      glow.lineStyle(2.5, pal.secondary, 0.8 * alpha);
      this.strokePolyline(glow, shifted);
    }
  }

  private drawProjectile(
    proj: ProjectileEntity,
    base: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    const sx = proj.x;
    const sy = this.arena.groundY - proj.y;
    const dir: 1 | -1 = proj.velocityX >= 0 ? 1 : -1;
    const t = this.elapsedMs * 0.018;

    if (proj.element === "earth") {
      // Spinning jagged faceted stone boulder with glowing moss-emerald fissures
      const radius = proj.width * 0.52;
      const spinAngle = this.elapsedMs * 0.014 * dir;
      const sides = 8;
      const outerPoly: Phaser.Types.Math.Vector2Like[] = [];
      const innerPoly: Phaser.Types.Math.Vector2Like[] = [];

      for (let i = 0; i < sides; i += 1) {
        const a = spinAngle + (Math.PI * 2 * i) / sides;
        const jag = i % 2 === 0 ? 1.08 : 0.88;
        outerPoly.push({
          x: sx + Math.cos(a) * radius * jag,
          y: sy + Math.sin(a) * radius * jag,
        });
        innerPoly.push({
          x: sx + Math.cos(a + 0.2) * radius * 0.58,
          y: sy + Math.sin(a + 0.2) * radius * 0.58,
        });
      }

      // Dust wake behind boulder
      base.fillStyle(0x57534e, 0.32);
      base.fillEllipse(sx - dir * 36, sy + 6, proj.width * 1.15, proj.height * 0.58);

      // Solid rocky boulder mass
      base.fillStyle(0x292524, 1);
      base.fillPoints(outerPoly, true);
      base.fillStyle(0x57534e, 0.92);
      base.fillPoints(innerPoly, true);
      base.lineStyle(3.5, 0x84cc16, 0.95);
      base.strokePoints(outerPoly, true);

      // Glowing elemental rune cracks across the stone
      glow.lineStyle(2.5, 0xbef264, 0.92);
      glow.beginPath();
      glow.moveTo(sx + Math.cos(spinAngle) * radius * 0.75, sy + Math.sin(spinAngle) * radius * 0.75);
      glow.lineTo(sx, sy);
      glow.lineTo(
        sx + Math.cos(spinAngle + 2.3) * radius * 0.7,
        sy + Math.sin(spinAngle + 2.3) * radius * 0.7,
      );
      glow.strokePath();
      glow.fillStyle(0x84cc16, 0.26);
      glow.fillCircle(sx, sy, radius * 1.25);
    } else if (proj.element === "water" && proj.isUltimate) {
      // Giant Abyssal Tidal Wave curling tsunami wall
      const left = sx - proj.width * 0.5;
      const bottom = sy + proj.height * 0.5;
      const top = sy - proj.height * 0.5;

      // Deep ocean water wall
      base.fillStyle(0x0369a1, 0.78);
      base.fillRoundedRect(left, top + 18, proj.width, proj.height - 18, 22);

      // Curling translucent turquoise crest
      glow.fillStyle(0x0ea5e9, 0.65);
      glow.fillEllipse(sx + dir * 18, top + 40, proj.width * 1.12, proj.height * 0.58);
      glow.fillStyle(0x38bdf8, 0.72);
      glow.fillEllipse(sx + dir * 28, top + 24, proj.width * 0.82, proj.height * 0.36);

      // Animated breaking white surf curls
      for (let i = 0; i < 3; i += 1) {
        const waveY = top + 20 + i * 38 + Math.sin(t + i * 1.6) * 5;
        glow.lineStyle(5 - i, 0xe0f2fe, 0.95 - i * 0.2);
        glow.beginPath();
        glow.arc(
          sx + dir * (28 - i * 12),
          waveY,
          30 - i * 5,
          dir > 0 ? -Math.PI * 0.75 : Math.PI * 0.25,
          dir > 0 ? Math.PI * 0.25 : Math.PI * 1.25,
        );
        glow.strokePath();
      }

      // Ground foam surge under base of wave
      glow.fillStyle(0xbae6fd, 0.55);
      glow.fillEllipse(sx, bottom - 6, proj.width * 1.28, 24);
    } else {
      // Kael's Flame Surge: roaring multi-layered comet fireball with flickering flame tail
      const tailFlicker = Math.sin(t * 1.7) * 10;

      // Outer crimson-orange flame tail
      base.fillStyle(0x9a3412, 0.5);
      base.fillTriangle(
        sx - dir * (94 + tailFlicker),
        sy,
        sx - dir * 4,
        sy - proj.height * 0.58,
        sx - dir * 4,
        sy + proj.height * 0.58,
      );

      // Additive blazing flame streaks
      glow.fillStyle(0xea580c, 0.62);
      glow.fillTriangle(
        sx - dir * (82 - tailFlicker * 0.6),
        sy - 6,
        sx,
        sy - proj.height * 0.52,
        sx,
        sy + proj.height * 0.52,
      );
      glow.fillStyle(0xf97316, 0.85);
      glow.fillEllipse(sx, sy, proj.width * 1.15, proj.height * 1.05);

      // Flickering flame licks around the fireball rim
      for (let i = 0; i < 4; i += 1) {
        const offset = (i - 1.5) * 14;
        const len = 34 + Math.sin(t * 2.1 + i * 2) * 12;
        glow.fillStyle(0xfbbf24, 0.72);
        glow.fillTriangle(
          sx - dir * len,
          sy + offset,
          sx + dir * 4,
          sy + offset - 7,
          sx + dir * 4,
          sy + offset + 7,
        );
      }

      // Incandescent white-gold solar core
      glow.fillStyle(0xfef08a, 0.96);
      glow.fillEllipse(sx + dir * 8, sy, proj.width * 0.54, proj.height * 0.52);
      glow.fillStyle(0xffffff, 0.9);
      glow.fillCircle(sx + dir * 12, sy, proj.height * 0.22);
    }
  }

  private drawSparkBurst(
    burst: SparkBurst,
    base: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    const t = burst.ageMs / burst.durationMs;
    const radius = 14 + burst.maxRadius * t;
    const alpha = Math.max(0, 1 - t);
    const pal = ELEMENT_PALETTE[burst.element];

    if (burst.blocked) {
      // Crisp elemental guard shock ring
      glow.lineStyle(5, pal.secondary, alpha);
      glow.strokeCircle(burst.x, burst.y, radius);
      glow.lineStyle(2.5, 0xffffff, alpha * 0.85);
      glow.strokeCircle(burst.x, burst.y, radius * 0.72);
      return;
    }

    // Outer elemental shockwave ring
    glow.lineStyle(5 * alpha + 1.5, pal.primary, alpha);
    glow.strokeCircle(burst.x, burst.y, radius);
    glow.fillStyle(pal.core, alpha * 0.24);
    glow.fillCircle(burst.x, burst.y, radius * 0.42);

    // Element-styled impact rays
    const rayCount = burst.element === "earth" ? 5 : 8;
    const targetG = burst.element === "earth" ? base : glow;
    targetG.lineStyle(3.5, burst.element === "earth" ? pal.primary : pal.core, alpha);
    for (let i = 0; i < rayCount; i += 1) {
      const angle = (Math.PI * 2 * i) / rayCount + t * (burst.element === "air" ? 1.6 : 0.4);
      const r1 = radius * 0.42;
      const r2 = radius * 1.18;
      targetG.beginPath();
      targetG.moveTo(burst.x + Math.cos(angle) * r1, burst.y + Math.sin(angle) * r1);
      targetG.lineTo(burst.x + Math.cos(angle) * r2, burst.y + Math.sin(angle) * r2);
      targetG.strokePath();
    }
  }

  private updateAndDrawParticles(
    deltaMs: number,
    base: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    const dt = deltaMs / 1000;
    const next: ElementalParticle[] = [];

    for (const p of this.particles) {
      p.ageMs += deltaMs;
      if (p.ageMs >= p.durationMs) continue;

      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;

      const t = p.ageMs / p.durationMs;
      const alpha = Math.max(0, 1 - t);
      const sz = p.size * (1 - t * 0.45);
      const g = p.additive ? glow : base;

      if (p.shape === "ember") {
        g.fillStyle(p.color, alpha * 0.85);
        g.fillCircle(p.x, p.y, sz);
        g.fillStyle(p.coreColor, alpha);
        g.fillCircle(p.x, p.y, sz * 0.48);
      } else if (p.shape === "droplet") {
        const angle = Math.atan2(p.vy, p.vx);
        const tailX = p.x - Math.cos(angle) * sz * 2.1;
        const tailY = p.y - Math.sin(angle) * sz * 2.1;
        g.lineStyle(Math.max(1.5, sz * 0.75), p.color, alpha * 0.85);
        g.beginPath();
        g.moveTo(tailX, tailY);
        g.lineTo(p.x, p.y);
        g.strokePath();
        g.fillStyle(p.coreColor, alpha);
        g.fillCircle(p.x, p.y, sz * 0.55);
      } else if (p.shape === "rock") {
        const pts: Phaser.Types.Math.Vector2Like[] = [];
        for (let k = 0; k < 5; k += 1) {
          const a = p.rotation + (Math.PI * 2 * k) / 5;
          const r = sz * (k % 2 === 0 ? 1.1 : 0.78);
          pts.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r });
        }
        base.fillStyle(p.color, alpha);
        base.fillPoints(pts, true);
        base.lineStyle(1.8, p.coreColor, alpha * 0.85);
        base.strokePoints(pts, true);
      } else if (p.shape === "wind") {
        const angle = Math.atan2(p.vy, p.vx);
        const len = sz * 1.4;
        glow.lineStyle(2.4 * alpha + 1, p.coreColor, alpha * 0.9);
        glow.beginPath();
        glow.moveTo(p.x - Math.cos(angle) * len, p.y - Math.sin(angle) * len);
        glow.lineTo(p.x + Math.cos(angle) * len * 0.5, p.y + Math.sin(angle) * len * 0.5);
        glow.strokePath();
      }

      next.push(p);
    }

    this.particles = next;
  }

  private spawnSwingParticles(
    x: number,
    y: number,
    dir: 1 | -1,
    element: ElementType,
    count: number,
  ): void {
    const pal = ELEMENT_PALETTE[element];
    for (let i = 0; i < count; i += 1) {
      const spreadAngle = (Math.random() - 0.5) * 1.3;
      const speed = 130 + Math.random() * 230;
      this.pushParticle({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 28,
        vx: dir * Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - (element === "fire" ? 55 : 25),
        gravity: element === "fire" ? -90 : element === "air" ? 0 : 460,
        drag: element === "air" ? 0.93 : 0.96,
        size: element === "air" ? 12 + Math.random() * 12 : 4 + Math.random() * 5,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 10,
        ageMs: 0,
        durationMs: 220 + Math.random() * 180,
        color: element === "earth" ? 0x57534e : pal.primary,
        coreColor: pal.core,
        shape: this.shapeForElement(element),
        additive: element !== "earth",
      });
    }
  }

  private spawnImpactParticles(
    x: number,
    y: number,
    element: ElementType,
    count: number,
    blocked: boolean,
  ): void {
    const pal = ELEMENT_PALETTE[element];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = (blocked ? 110 : 160) + Math.random() * (blocked ? 150 : 280);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (element === "earth" || element === "water" ? 90 : 30),
        gravity: element === "fire" ? -110 : element === "air" ? 0 : 620,
        drag: element === "air" ? 0.92 : 0.96,
        size: element === "air" ? 13 + Math.random() * 14 : 4.5 + Math.random() * 6,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14,
        ageMs: 0,
        durationMs: 240 + Math.random() * 220,
        color: element === "earth" && !blocked ? 0x57534e : pal.primary,
        coreColor: pal.core,
        shape: blocked ? "ember" : this.shapeForElement(element),
        additive: blocked || element !== "earth",
      });
    }
  }

  private shapeForElement(element: ElementType): ParticleShape {
    switch (element) {
      case "fire":
        return "ember";
      case "water":
        return "droplet";
      case "earth":
        return "rock";
      case "air":
        return "wind";
    }
  }

  private pushParticle(particle: ElementalParticle): void {
    if (this.particles.length >= this.maxParticles) {
      this.particles[this.particleOverwriteIdx % this.maxParticles] = particle;
      this.particleOverwriteIdx = (this.particleOverwriteIdx + 1) % this.maxParticles;
      return;
    }
    this.particles.push(particle);
  }

  private strokePolyline(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<{ x: number; y: number }>,
  ): void {
    if (points.length < 2) return;
    g.beginPath();
    g.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i += 1) {
      g.lineTo(points[i]!.x, points[i]!.y);
    }
    g.strokePath();
  }

  private renderDebugBoxes(world: ArenaWorldState): void {
    if (!this.debugEnabled) return;
    const dg = this.debugGraphics;
    dg.clear();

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
