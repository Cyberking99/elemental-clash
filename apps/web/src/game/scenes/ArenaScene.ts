import Phaser from "phaser";
import { gameBridge } from "../bridge.js";
import { PlaceholderFighterView } from "../entities/PlaceholderFighterView.js";
import { ArenaRenderer } from "../rendering/ArenaRenderer.js";
import { CameraSystem } from "../systems/CameraSystem.js";
import { EffectsSystem } from "../systems/EffectsSystem.js";
import { HUDSystem } from "../systems/HUDSystem.js";
import { InputSystem } from "../systems/InputSystem.js";
import { SimulationLoop } from "../systems/SimulationLoop.js";
import { useAppStore } from "../../app/store.js";

export class ArenaScene extends Phaser.Scene {
  private inputSystem: InputSystem | null = null;
  private simulation: SimulationLoop | null = null;
  private hudSystem: HUDSystem | null = null;
  private effectsSystem: EffectsSystem | null = null;
  private cameraSystem: CameraSystem | null = null;
  private fighterViews: [PlaceholderFighterView, PlaceholderFighterView] | null = null;

  private unsubscribeMenu: (() => void) | null = null;
  private unsubscribeReset: (() => void) | null = null;
  private unsubscribeDebug: (() => void) | null = null;
  private handleUtilityKey: ((event: KeyboardEvent) => void) | null = null;
  private announcedKo = false;

  constructor() {
    super({ key: "ArenaScene" });
  }

  create(): void {
    const { keyBindings, debugHitboxes } = useAppStore.getState();
    this.announcedKo = false;

    this.inputSystem = new InputSystem(keyBindings);
    this.simulation = new SimulationLoop();

    const initialWorld = this.simulation.getWorld();
    const renderer = new ArenaRenderer(this, initialWorld.arena);
    renderer.renderStaticBackdrop();

    this.hudSystem = new HUDSystem(this);
    this.effectsSystem = new EffectsSystem(this, initialWorld.arena);
    this.effectsSystem.setDebugEnabled(debugHitboxes);
    this.cameraSystem = new CameraSystem(this);

    const [p1, p2] = initialWorld.fighters;
    this.fighterViews = [
      new PlaceholderFighterView(this, initialWorld.arena, p1),
      new PlaceholderFighterView(this, initialWorld.arena, p2),
    ];

    this.hudSystem.update(initialWorld, [], 0);
    gameBridge.emit("scene-changed", { scene: "ArenaScene" });

    this.unsubscribeMenu = gameBridge.on("return-to-menu", () => {
      this.scene.start("MenuScene");
    });

    this.unsubscribeReset = gameBridge.on("reset-arena", () => {
      this.resetArena();
    });

    this.unsubscribeDebug = gameBridge.on("toggle-debug-hitboxes", ({ enabled }) => {
      this.effectsSystem?.setDebugEnabled(enabled);
    });

    this.handleUtilityKey = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        event.preventDefault();
        this.scene.start("MenuScene");
      } else if (event.code === "KeyR" && this.announcedKo) {
        event.preventDefault();
        gameBridge.emit("reset-arena", undefined);
      } else if (event.code === "F1") {
        event.preventDefault();
        const next = !useAppStore.getState().debugHitboxes;
        useAppStore.getState().setDebugHitboxes(next);
        gameBridge.emit("toggle-debug-hitboxes", { enabled: next });
      }
    };
    window.addEventListener("keydown", this.handleUtilityKey);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cleanup();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.cleanup();
    });
  }

  update(_time: number, delta: number): void {
    if (
      !this.inputSystem ||
      !this.simulation ||
      !this.fighterViews ||
      !this.hudSystem ||
      !this.effectsSystem ||
      !this.cameraSystem
    ) {
      return;
    }

    const inputs = this.inputSystem.sampleInputs();
    const { world, events } = this.simulation.step(delta, inputs);

    this.fighterViews[0].sync(world.fighters[0]);
    this.fighterViews[1].sync(world.fighters[1]);
    this.hudSystem.update(world, events, delta);
    this.effectsSystem.update(world, events, delta);
    this.cameraSystem.handleCombatEvents(events);

    if (!this.announcedKo && world.winnerSlot !== null) {
      this.announcedKo = true;
      const winner = world.fighters[world.winnerSlot === "p1" ? 0 : 1];
      gameBridge.emit("match-ended", {
        winnerSlot: world.winnerSlot,
        winnerName: winner.name,
      });
    }
  }

  private resetArena(): void {
    if (!this.simulation || !this.fighterViews || !this.hudSystem || !this.effectsSystem) {
      return;
    }
    this.announcedKo = false;
    const resetWorld = this.simulation.reset();
    this.hudSystem.reset();
    this.effectsSystem.reset();
    this.fighterViews[0].sync(resetWorld.fighters[0]);
    this.fighterViews[1].sync(resetWorld.fighters[1]);
    this.hudSystem.update(resetWorld, [], 0);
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
    if (this.hudSystem) {
      this.hudSystem.destroy();
      this.hudSystem = null;
    }
    if (this.effectsSystem) {
      this.effectsSystem.destroy();
      this.effectsSystem = null;
    }
    if (this.unsubscribeMenu) {
      this.unsubscribeMenu();
      this.unsubscribeMenu = null;
    }
    if (this.unsubscribeReset) {
      this.unsubscribeReset();
      this.unsubscribeReset = null;
    }
    if (this.unsubscribeDebug) {
      this.unsubscribeDebug();
      this.unsubscribeDebug = null;
    }
    if (this.handleUtilityKey) {
      window.removeEventListener("keydown", this.handleUtilityKey);
      this.handleUtilityKey = null;
    }
    this.cameraSystem = null;
    this.simulation = null;
  }
}
