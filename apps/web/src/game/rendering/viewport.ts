import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";

/**
 * Keeps the 1920x1080 design coordinates centered inside a Phaser.Scale.EXPAND
 * canvas across ultrawide desktops, 16:10 laptops, 20:9 phones, and portrait screens.
 */
export function attachCenteredDesignCamera(scene: Phaser.Scene): () => void {
  const center = () => {
    const cam = scene.cameras?.main;
    if (!cam) return;
    cam.centerOn(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2);
  };

  center();
  scene.scale.on(Phaser.Scale.Events.RESIZE, center);

  const detach = () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, center);
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
  scene.events.once(Phaser.Scenes.Events.DESTROY, detach);
  return detach;
}

/**
 * Scales a backdrop image proportionally to cover the full expanded Phaser viewport
 * (preserving aspect ratio, zero stretching, zero pillarboxes/letterboxes) and updates on resize.
 */
export function fitCoverBackdrop(
  scene: Phaser.Scene,
  image: Phaser.GameObjects.Image,
  overscan = 1.04,
): () => void {
  const apply = () => {
    if (!image.scene || !image.active) return;
    const viewW = Math.max(scene.scale.width, GAME_DESIGN_WIDTH) * overscan;
    const viewH = Math.max(scene.scale.height, GAME_DESIGN_HEIGHT) * overscan;
    const srcW = image.width || GAME_DESIGN_WIDTH;
    const srcH = image.height || GAME_DESIGN_HEIGHT;
    const scale = Math.max(viewW / srcW, viewH / srcH);
    image.setPosition(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2);
    image.setScale(scale);
  };

  apply();
  scene.scale.on(Phaser.Scale.Events.RESIZE, apply);

  const detach = () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, apply);
  };
  image.once(Phaser.GameObjects.Events.DESTROY, detach);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
  scene.events.once(Phaser.Scenes.Events.DESTROY, detach);
  return detach;
}
