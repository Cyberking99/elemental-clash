import Phaser from "phaser";
import type { CombatEvent } from "@elemental-clash/game-core";

export class CameraSystem {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;

  constructor(scene: Phaser.Scene) {
    this.camera = scene.cameras.main;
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
