import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import type { ArenaWorldState, CombatEvent } from "@elemental-clash/game-core";

export class CameraSystem {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;

  constructor(scene: Phaser.Scene) {
    this.camera = scene.cameras.main;
    this.camera.setBounds(0, 0, GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT);
  }

  reset(): void {
    this.camera.setZoom(1);
    this.camera.centerOn(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2);
  }

  updateFraming(world: ArenaWorldState, deltaMs: number): void {
    const [p1, p2] = world.fighters;
    const midX = (p1.transform.x + p2.transform.x) / 2;
    const maxJump = Math.max(p1.transform.jumpHeight, p2.transform.jumpHeight);
    const separation = Math.abs(p2.transform.x - p1.transform.x);

    // Subtle dynamic 2.5D zoom: zooms in slightly for intense close clashes, pulls back at full range
    const normalizedDist = Phaser.Math.Clamp((separation - 260) / 920, 0, 1);
    const targetZoom = Phaser.Math.Linear(1.075, 1.0, normalizedDist);

    const lerp = Math.min(1, (deltaMs / 1000) * 6.5);
    const nextZoom = Phaser.Math.Linear(this.camera.zoom, targetZoom, lerp);
    this.camera.setZoom(nextZoom);

    // Subtle pan toward midpoint while staying safely inside logical bounds
    const desiredCenterX = Phaser.Math.Linear(GAME_DESIGN_WIDTH / 2, midX, 0.45);
    const desiredCenterY = GAME_DESIGN_HEIGHT / 2 - Math.min(34, maxJump * 0.11);

    const currentCenterX = this.camera.scrollX + GAME_DESIGN_WIDTH / 2;
    const currentCenterY = this.camera.scrollY + GAME_DESIGN_HEIGHT / 2;

    this.camera.centerOn(
      Phaser.Math.Linear(currentCenterX, desiredCenterX, lerp),
      Phaser.Math.Linear(currentCenterY, desiredCenterY, lerp),
    );
  }

  handleCombatEvents(events: readonly CombatEvent[]): void {
    for (const event of events) {
      if (event.kind === "ultimate-activated") {
        this.camera.shake(200, 0.008);
        const rgb =
          event.element === "fire"
            ? [255, 160, 80]
            : event.element === "water"
              ? [100, 210, 255]
              : event.element === "earth"
                ? [180, 230, 110]
                : [235, 245, 255];
        this.camera.flash(240, rgb[0]!, rgb[1]!, rgb[2]!, false);
        continue;
      }
      if (event.kind === "ko") {
        this.camera.shake(280, 0.013);
        this.camera.flash(240, 255, 240, 210, false);
        return;
      }
      if (event.kind === "hit") {
        if (event.blocked) {
          this.camera.shake(70, 0.0025);
        } else if (event.attackType === "ultimate") {
          this.camera.shake(220, 0.011);
        } else if (event.attackType === "special" || event.attackType === "heavy") {
          this.camera.shake(130, 0.0065);
        } else {
          this.camera.shake(65, 0.0025);
        }
      }
    }
  }
}
