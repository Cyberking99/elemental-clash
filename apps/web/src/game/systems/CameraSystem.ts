import Phaser from "phaser";
import type { CombatEvent } from "@elemental-clash/game-core";

export class CameraSystem {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;

  constructor(scene: Phaser.Scene) {
    this.camera = scene.cameras.main;
  }

  handleCombatEvents(events: readonly CombatEvent[]): void {
    for (const event of events) {
      if (event.kind === "ko") {
        this.camera.shake(260, 0.012);
        this.camera.flash(220, 255, 240, 210, false);
        return;
      }
      if (event.kind === "hit") {
        if (event.blocked) {
          this.camera.shake(70, 0.0025);
        } else if (event.attackType === "special" || event.attackType === "heavy") {
          this.camera.shake(130, 0.0065);
        } else {
          this.camera.shake(65, 0.0025);
        }
      }
    }
  }
}
