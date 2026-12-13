import Phaser from "phaser";
import { gameBridge } from "../bridge.js";
import { PlaceholderFighterView } from "../entities/PlaceholderFighterView.js";
import { ArenaRenderer } from "../rendering/ArenaRenderer.js";
import { InputSystem } from "../systems/InputSystem.js";
import { SimulationLoop } from "../systems/SimulationLoop.js";
import { useAppStore } from "../../app/store.js";

export class ArenaScene extends Phaser.Scene {
  private inputSystem: InputSystem | null = null;
  private simulation: SimulationLoop | null = null;
  private fighterViews: [PlaceholderFighterView, PlaceholderFighterView] | null = null;
  private unsubscribeMenu: (() => void) | null = null;
  private unsubscribeReset: (() => void) | null = null;
  private handleEscapeKey: ((event: KeyboardEvent) => void) | null = null;

  constructor() {
    super({ key: "ArenaScene" });
  }

  create(): void {
    const keyBindings = useAppStore.getState().keyBindings;
    this.inputSystem = new InputSystem(keyBindings);
    this.simulation = new SimulationLoop();

    const initialWorld = this.simulation.getWorld();
    const renderer = new ArenaRenderer(this, initialWorld.arena);
    renderer.renderStaticBackdrop();

    const [p1, p2] = initialWorld.fighters;
    this.fighterViews = [
      new PlaceholderFighterView(this, initialWorld.arena, p1),
      new PlaceholderFighterView(this, initialWorld.arena, p2),
    ];

    gameBridge.emit("scene-changed", { scene: "ArenaScene" });

    this.unsubscribeMenu = gameBridge.on("return-to-menu", () => {
      this.scene.start("MenuScene");
    });

    this.unsubscribeReset = gameBridge.on("reset-arena", () => {
      if (!this.simulation || !this.fighterViews) return;
      const resetWorld = this.simulation.reset();
      this.fighterViews[0].sync(resetWorld.fighters[0]);
      this.fighterViews[1].sync(resetWorld.fighters[1]);
    });

    this.handleEscapeKey = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        event.preventDefault();
        this.scene.start("MenuScene");
      }
    };
    window.addEventListener("keydown", this.handleEscapeKey);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cleanup();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.cleanup();
    });
  }

  update(_time: number, delta: number): void {
    if (!this.inputSystem || !this.simulation || !this.fighterViews) {
      return;
    }

    const inputs = this.inputSystem.sampleInputs();
    const world = this.simulation.step(delta, inputs);

    this.fighterViews[0].sync(world.fighters[0]);
    this.fighterViews[1].sync(world.fighters[1]);
  }

  private cleanup(): void {
    if (this.inputSystem) {
      this.inputSystem.destroy();
      this.inputSystem = null;
    }
    if (this.fighterViews) {
      this.fighterViews[0].destroy();
      this.fighterViews[1].destroy();
      this.fighterViews = null;
    }
    if (this.unsubscribeMenu) {
      this.unsubscribeMenu();
      this.unsubscribeMenu = null;
    }
    if (this.unsubscribeReset) {
      this.unsubscribeReset();
      this.unsubscribeReset = null;
    }
    if (this.handleEscapeKey) {
      window.removeEventListener("keydown", this.handleEscapeKey);
      this.handleEscapeKey = null;
    }
    this.simulation = null;
  }
}
