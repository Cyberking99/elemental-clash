import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import type { ArenaWorldState, CombatEvent } from "@elemental-clash/game-core";

export class CameraSystem {
  private readonly scene: Phaser.Scene;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly handleResize: () => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.camera = scene.cameras.main;
    this.handleResize = () => {
      this.syncBounds();
    };
    this.syncBounds();
    this.camera.centerOn(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2);
    this.scene.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    this.scene.events.once(Phaser.Scenes.Events.DESTROY, () => this.destroy());
  }

  private syncBounds(): void {
    const viewW = Math.max(GAME_DESIGN_WIDTH, this.scene.scale.width);
    const viewH = Math.max(GAME_DESIGN_HEIGHT, this.scene.scale.height);
    const padX = (viewW - GAME_DESIGN_WIDTH) / 2;
    const padY = (viewH - GAME_DESIGN_HEIGHT) / 2;
    this.camera.setBounds(-padX, -padY, viewW, viewH);
  }

  destroy(): void {
    this.scene.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize);
  }

  reset(): void {
    this.syncBounds();
    this.camera.setZoom(1);
    this.camera.centerOn(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2);
  }

  updateFraming(world: ArenaWorldState, deltaMs: number): void {
    const [p1, p2] = world.fighters;
    const isVictory = world.roundPhase === "ROUND_OVER" || world.roundPhase === "MATCH_OVER";
    const victorSlot = isVictory
      ? (world.winnerSlot ?? (world.lastRoundWinner !== "draw" ? world.lastRoundWinner : null))
      : null;

    let targetZoom: number;
    let desiredCenterX: number;
    let desiredCenterY: number;

    if (victorSlot) {
      // Dramatic victory spotlight zoom toward the round/match victor
      const victor = world.fighters[victorSlot === "p1" ? 0 : 1];
      targetZoom = 1.12;
      desiredCenterX = Phaser.Math.Linear(GAME_DESIGN_WIDTH / 2, victor.transform.x, 0.55);
      desiredCenterY = GAME_DESIGN_HEIGHT / 2 + 12;
    } else {
      const midX = (p1.transform.x + p2.transform.x) / 2;
      const maxJump = Math.max(p1.transform.jumpHeight, p2.transform.jumpHeight);
      const separation = Math.abs(p2.transform.x - p1.transform.x);

      // Subtle dynamic 2.5D zoom: zooms in slightly for intense close clashes, pulls back at full range
      const normalizedDist = Phaser.Math.Clamp((separation - 260) / 920, 0, 1);
      targetZoom = Phaser.Math.Linear(1.075, 1.0, normalizedDist);

      desiredCenterX = Phaser.Math.Linear(GAME_DESIGN_WIDTH / 2, midX, 0.45);
      desiredCenterY = GAME_DESIGN_HEIGHT / 2 - Math.min(34, maxJump * 0.11);
    }

    const lerp = Math.min(1, (deltaMs / 1000) * (victorSlot ? 4.5 : 6.5));
    const nextZoom = Phaser.Math.Linear(this.camera.zoom, targetZoom, lerp);
    this.camera.setZoom(nextZoom);

    const currentCenterX = this.camera.scrollX + this.camera.width / 2;
    const currentCenterY = this.camera.scrollY + this.camera.height / 2;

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
