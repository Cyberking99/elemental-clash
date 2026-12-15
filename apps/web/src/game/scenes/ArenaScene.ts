import Phaser from "phaser";
import {
  computeCpuInput,
  EMPTY_PLAYER_INPUT,
  type ArenaWorldState,
  type CombatEvent,
} from "@elemental-clash/game-core";
import type { NetPlayerInput } from "@elemental-clash/shared";
import { gameBridge } from "../bridge.js";
import { PlaceholderFighterView } from "../entities/PlaceholderFighterView.js";
import { ArenaRenderer } from "../rendering/ArenaRenderer.js";
import { getSharedAudio, type AudioSystem } from "../systems/AudioSystem.js";
import { CameraSystem } from "../systems/CameraSystem.js";
import { EffectsSystem } from "../systems/EffectsSystem.js";
import { HUDSystem } from "../systems/HUDSystem.js";
import { InputSystem } from "../systems/InputSystem.js";
import { SimulationLoop } from "../systems/SimulationLoop.js";
import { useAppStore } from "../../app/store.js";
import { onlineClient, type ServerStateSnapshot } from "../../net/onlineClient.js";
import { OnlineReconciler } from "../../net/onlineReconciler.js";
import { unlockAchievement } from "../../platform/opengame.js";

const RESULTS_TRANSITION_DELAY_MS = 2550;

export class ArenaScene extends Phaser.Scene {
  private inputSystem: InputSystem | null = null;
  private simulation: SimulationLoop | null = null;
  private arenaRenderer: ArenaRenderer | null = null;
  private hudSystem: HUDSystem | null = null;
  private effectsSystem: EffectsSystem | null = null;
  private cameraSystem: CameraSystem | null = null;
  private audioSystem: AudioSystem | null = null;
  private fighterViews: [PlaceholderFighterView, PlaceholderFighterView] | null = null;

  private unsubscribeMenu: (() => void) | null = null;
  private unsubscribeSelect: (() => void) | null = null;
  private unsubscribeReset: (() => void) | null = null;
  private unsubscribeDebug: (() => void) | null = null;
  private unsubscribePause: (() => void) | null = null;
  private unsubscribeAudio: (() => void) | null = null;
  private unsubscribeBindings: (() => void) | null = null;
  private unsubscribeOnlineState: (() => void) | null = null;
  private unsubscribeOnlineLeft: (() => void) | null = null;
  private unsubscribeOnlineLobby: (() => void) | null = null;
  private handleUtilityKey: ((event: KeyboardEvent) => void) | null = null;
  private paused = false;
  private isOnlineMode = false;
  private isTrainingMode = false;
  private trainingDummyIdleFrames = 0;
  private readonly onlineReconciler = new OnlineReconciler();
  private pendingOnlineSnapshot: ServerStateSnapshot | null = null;
  private pendingOnlineEvents: CombatEvent[] = [];
  private announcedMatchEnd = false;
  private resultsCountdownMs: number | null = null;
  private prevFighterStates: [string, string] = ["IDLE", "IDLE"];
  private prevGrounded: [boolean, boolean] = [true, true];
  private lastCountdownSec = 0;
  private announcedRoundNum = 0;
  private announcedEndKey = "";

  constructor() {
    super({ key: "ArenaScene" });
  }

  create(): void {
    const {
      keyBindings,
      debugHitboxes,
      selectedCharacters,
      selectedStage,
      audioMuted,
      audioVolume,
      gameMode,
      cpuDifficulty,
    } = useAppStore.getState();
    this.paused = false;
    this.isOnlineMode = gameMode === "online";
    this.isTrainingMode = gameMode === "training";
    this.trainingDummyIdleFrames = 0;
    this.onlineReconciler.reset();
    this.pendingOnlineSnapshot = null;
    this.pendingOnlineEvents = [];
    this.announcedMatchEnd = false;
    this.resultsCountdownMs = null;

    const onlineWorld = this.isOnlineMode ? onlineClient.getActiveWorld() : null;
    if (this.isOnlineMode && !onlineWorld) {
      this.scene.start("OnlineLobbyScene");
      return;
    }

    this.inputSystem = new InputSystem(keyBindings);
    this.simulation = new SimulationLoop(
      {
        p1CharacterId: selectedCharacters.p1,
        p2CharacterId: selectedCharacters.p2,
        roundsToWin: 2,
        startInCountdown: !this.isTrainingMode,
      },
      gameMode === "solo" ? { slot: "p2", difficulty: cpuDifficulty } : undefined,
      onlineWorld ?? undefined,
    );

    const initialWorld = this.simulation.getWorld();
    this.arenaRenderer = new ArenaRenderer(this, initialWorld.arena, selectedStage);
    this.arenaRenderer.renderStaticBackdrop();

    const onlineSnap = onlineClient.getSnapshot();
    const mySlot = onlineSnap.mySlot;
    const p1Tag = this.isOnlineMode
      ? (onlineSnap.players.p1?.name ?? (mySlot === "p1" ? "YOU · P1" : "P1")).toUpperCase()
      : "P1";
    const p2Tag = this.isOnlineMode
      ? (onlineSnap.players.p2?.name ?? (mySlot === "p2" ? "YOU · P2" : "ONLINE · P2")).toUpperCase()
      : this.isTrainingMode
        ? "TRAINING DUMMY"
        : gameMode === "solo"
          ? `CPU (${cpuDifficulty.toUpperCase()})`
          : "P2";
    this.hudSystem = new HUDSystem(this, initialWorld, p2Tag, p1Tag);
    this.effectsSystem = new EffectsSystem(this, initialWorld.arena);
    this.effectsSystem.setDebugEnabled(debugHitboxes);
    this.cameraSystem = new CameraSystem(this);
    this.audioSystem = getSharedAudio({ muted: audioMuted, volume: audioVolume });
    this.audioSystem.setMusicDucked(false);
    this.audioSystem.setBattleIntensity(false);
    this.audioSystem.startMusic("battle");
    this.prevFighterStates = ["IDLE", "IDLE"];
    this.prevGrounded = [true, true];
    this.lastCountdownSec = 0;
    this.announcedRoundNum = 0;
    this.announcedEndKey = "";

    const [p1, p2] = initialWorld.fighters;
    this.fighterViews = [
      new PlaceholderFighterView(this, initialWorld.arena, p1),
      new PlaceholderFighterView(this, initialWorld.arena, p2),
    ];

    this.hudSystem.update(initialWorld, [], 0);
    gameBridge.emit("scene-changed", { scene: "ArenaScene" });

    this.unsubscribeMenu = gameBridge.on("return-to-menu", () => {
      if (this.isOnlineMode) {
        onlineClient.disconnect();
      }
      this.scene.start("MenuScene");
    });

    if (this.isOnlineMode) {
      this.unsubscribeOnlineState = onlineClient.onServerState((snapshot) => {
        this.pendingOnlineSnapshot = snapshot;
        if (snapshot.events.length > 0) {
          this.pendingOnlineEvents.push(...snapshot.events);
        }
      });
      this.unsubscribeOnlineLeft = onlineClient.onOpponentLeft(() => {
        this.scene.start("OnlineLobbyScene");
      });
      this.unsubscribeOnlineLobby = gameBridge.on("open-online-lobby", () => {
        this.scene.start("OnlineLobbyScene");
      });
    }

    this.unsubscribeSelect = gameBridge.on("open-character-select", () => {
      this.scene.start("CharacterSelectScene");
    });

    this.unsubscribeReset = gameBridge.on("reset-arena", () => {
      this.resetArena();
    });

    this.unsubscribeDebug = gameBridge.on("toggle-debug-hitboxes", ({ enabled }) => {
      this.effectsSystem?.setDebugEnabled(enabled);
    });

    this.unsubscribePause = gameBridge.on("set-paused", ({ paused }) => {
      this.paused = paused;
      this.audioSystem?.setMusicDucked(paused);
      if (paused) {
        this.audioSystem?.playUiSelect();
      }
    });

    this.unsubscribeAudio = gameBridge.on("audio-settings-changed", (settings) => {
      this.audioSystem?.setSettings(settings);
    });

    this.unsubscribeBindings = gameBridge.on("keybindings-updated", ({ bindings }) => {
      this.inputSystem?.setBindings(bindings);
    });

    this.handleUtilityKey = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        event.preventDefault();
        const store = useAppStore.getState();
        if (store.settingsOpen) {
          store.setSettingsOpen(false);
          return;
        }
        const nextPaused = !this.paused;
        this.paused = nextPaused;
        store.setPaused(nextPaused);
        this.audioSystem?.setMusicDucked(nextPaused);
        this.audioSystem?.playUiSelect();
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

  update(time: number, delta: number): void {
    if (
      (this.paused && !this.isOnlineMode) ||
      !this.inputSystem ||
      !this.simulation ||
      !this.fighterViews ||
      !this.hudSystem ||
      !this.effectsSystem ||
      !this.cameraSystem
    ) {
      return;
    }

    let world: ArenaWorldState;
    let events: CombatEvent[];
    let canEmitMatchEnd = true;

    if (this.isOnlineMode) {
      const mySlot = onlineClient.getSnapshot().mySlot ?? "p1";
      const myInput: NetPlayerInput = this.paused
        ? EMPTY_PLAYER_INPUT
        : this.inputSystem.sampleInputs().p1;
      const inputSeq = onlineClient.sendInput(myInput);

      if (this.pendingOnlineSnapshot) {
        const reconciled = this.onlineReconciler.reconcile(
          this.pendingOnlineSnapshot,
          mySlot,
          this.simulation.getWorld(),
        );
        const isFighting = reconciled.roundPhase === "FIGHTING";
        this.simulation.replaceWorld(reconciled, isFighting);
        this.pendingOnlineSnapshot = null;
        events = this.pendingOnlineEvents.splice(0);
        if (isFighting) {
          const oppInput = this.onlineReconciler.getOpponentPredictedInput(mySlot);
          const predicted = this.simulation.step(delta, {
            p1: mySlot === "p1" ? myInput : oppInput,
            p2: mySlot === "p2" ? myInput : oppInput,
          });
          this.onlineReconciler.recordPredictedTicks(inputSeq, myInput, predicted.ticksStepped);
          world = predicted.world;
        } else {
          world = reconciled;
        }
      } else {
        const oppInput = this.onlineReconciler.getOpponentPredictedInput(mySlot);
        const predicted = this.simulation.step(delta, {
          p1: mySlot === "p1" ? myInput : oppInput,
          p2: mySlot === "p2" ? myInput : oppInput,
        });
        this.onlineReconciler.recordPredictedTicks(inputSeq, myInput, predicted.ticksStepped);
        world = predicted.world;
        // Authoritative combat events come strictly from server snapshots.
        events = [];
        canEmitMatchEnd = false;
      }
      this.onlineReconciler.decayVisualOffsets(delta);
    } else if (this.isTrainingMode) {
      const sampled = this.inputSystem.sampleInputs();
      const dummyMode = useAppStore.getState().trainingDummyMode;
      const dummyInput =
        dummyMode === "guard"
          ? { ...EMPTY_PLAYER_INPUT, block: true }
          : dummyMode === "cpu"
            ? computeCpuInput(this.simulation.getWorld(), "p2", "normal")
            : EMPTY_PLAYER_INPUT;
      const stepped = this.simulation.step(delta, { p1: sampled.p1, p2: dummyInput });
      const adjusted = this.applyTrainingRules(stepped.world, stepped.ticksStepped);
      if (adjusted !== stepped.world) {
        this.simulation.replaceWorld(adjusted, true);
      }
      world = adjusted;
      events = [...stepped.events];
      canEmitMatchEnd = false;
    } else {
      const inputs = this.inputSystem.sampleInputs();
      const stepped = this.simulation.step(delta, inputs);
      world = stepped.world;
      events = [...stepped.events];
    }

    const displayWorld = this.isOnlineMode
      ? this.onlineReconciler.applyVisualSmoothing(world)
      : world;

    const isVictoryPhase =
      world.roundPhase === "ROUND_OVER" || world.roundPhase === "MATCH_OVER";
    const victorSlot = isVictoryPhase
      ? (world.winnerSlot ?? (world.lastRoundWinner !== "draw" ? world.lastRoundWinner : null))
      : null;

    this.arenaRenderer?.update(time);
    this.fighterViews[0].sync(displayWorld.fighters[0], time, victorSlot === "p1");
    this.fighterViews[1].sync(displayWorld.fighters[1], time, victorSlot === "p2");
    this.hudSystem.update(world, events, delta);
    this.effectsSystem.update(displayWorld, events, delta);
    this.cameraSystem.updateFraming(displayWorld, delta);
    this.cameraSystem.handleCombatEvents(events);
    this.audioSystem?.handleCombatEvents(events, world.arena.width);
    this.updateDynamicAudioCues(world);
    if (!this.isTrainingMode) {
      this.checkCombatAchievements(world, events);
    }

    if (
      canEmitMatchEnd &&
      !this.announcedMatchEnd &&
      world.roundPhase === "MATCH_OVER" &&
      world.winnerSlot !== null
    ) {
      this.announcedMatchEnd = true;
      this.resultsCountdownMs = RESULTS_TRANSITION_DELAY_MS;
      const winner = world.fighters[world.winnerSlot === "p1" ? 0 : 1];
      const { gameMode, cpuDifficulty } = useAppStore.getState();
      if (gameMode === "online") {
        void unlockAchievement("online_challenger");
        const mySlot = onlineClient.getSnapshot().mySlot;
        if (mySlot && world.winnerSlot === mySlot) {
          void unlockAchievement("first_victory");
        }
      } else if (gameMode === "local" || (gameMode === "solo" && world.winnerSlot === "p1")) {
        void unlockAchievement("first_victory");
      }
      gameBridge.emit("match-ended", {
        winnerSlot: world.winnerSlot,
        winnerName: winner.name,
        winnerElement: winner.element,
        p1Name: world.fighters[0].name,
        p2Name: world.fighters[1].name,
        score: world.roundsWon,
        mode: gameMode,
        cpuDifficulty: gameMode === "solo" ? cpuDifficulty : undefined,
      });
    }

    if (this.resultsCountdownMs !== null) {
      this.resultsCountdownMs -= delta;
      if (this.resultsCountdownMs <= 0) {
        this.resultsCountdownMs = null;
        this.scene.start("ResultsScene");
      }
    }
  }

  private applyTrainingRules(world: ArenaWorldState, ticksStepped: number): ArenaWorldState {
    const [p1, p2] = world.fighters;
    if (p2.hitstunFrames === 0 && p2.state !== "HITSTUN" && p2.state !== "KNOCKBACK") {
      this.trainingDummyIdleFrames += ticksStepped;
    } else {
      this.trainingDummyIdleFrames = 0;
    }

    const nextP1Energy =
      p1.activeAttack === null && p1.energy < 100 ? 100 : p1.energy;
    const nextP1Health = Math.max(1, p1.health < p1.maxHealth && p1.hitstunFrames === 0 ? p1.maxHealth : p1.health);
    const shouldRegenDummy = this.trainingDummyIdleFrames >= 90 && p2.health < p2.maxHealth;
    const nextP2Health = shouldRegenDummy ? p2.maxHealth : Math.max(1, p2.health);
    const nextP2State = p2.state === "DEFEATED" ? "IDLE" : p2.state;
    const nextP1State = p1.state === "DEFEATED" ? "IDLE" : p1.state;

    const TRAINING_TIMER_FRAMES = 99 * 60;
    if (
      world.roundTimeRemainingFrames === TRAINING_TIMER_FRAMES &&
      world.roundPhase === "FIGHTING" &&
      nextP1Energy === p1.energy &&
      nextP1Health === p1.health &&
      nextP2Health === p2.health &&
      nextP1State === p1.state &&
      nextP2State === p2.state
    ) {
      return world;
    }

    return {
      ...world,
      roundPhase: "FIGHTING",
      roundTimeRemainingFrames: TRAINING_TIMER_FRAMES,
      winnerSlot: null,
      fighters: [
        { ...p1, health: nextP1Health, energy: nextP1Energy, state: nextP1State },
        { ...p2, health: nextP2Health, state: nextP2State },
      ],
    };
  }

  private checkCombatAchievements(world: ArenaWorldState, events: readonly CombatEvent[]): void {
    const mySlot = this.isOnlineMode ? (onlineClient.getSnapshot().mySlot ?? "p1") : "p1";
    for (const event of events) {
      if (
        event.kind === "hit" &&
        event.attackType === "ultimate" &&
        !event.blocked &&
        event.attackerSlot === mySlot
      ) {
        void unlockAchievement("ultimate_finisher");
      }
    }
    if (world.roundPhase === "ROUND_OVER" || world.roundPhase === "MATCH_OVER") {
      const roundWinner = world.lastRoundWinner;
      if (roundWinner === mySlot) {
        const fighter = world.fighters[mySlot === "p1" ? 0 : 1];
        if (fighter.health >= fighter.maxHealth) {
          void unlockAchievement("flawless_round");
        }
      }
    }
  }

  private updateDynamicAudioCues(world: ArenaWorldState): void {
    if (!this.audioSystem) return;

    // 1. Countdown ticks, BGM ducking & Round Name Announcer ("Round 1!" / "Final round!")
    if (world.roundPhase === "COUNTDOWN") {
      this.audioSystem.setMusicDucked(true);
      if (world.roundNumber !== this.announcedRoundNum) {
        this.announcedRoundNum = world.roundNumber;
        const isFinalRound =
          world.roundsWon.p1 === world.roundsToWin - 1 &&
          world.roundsWon.p2 === world.roundsToWin - 1;
        this.audioSystem.announce(isFinalRound ? "Final round!" : `Round ${world.roundNumber}!`);
      }
      const countdownSec = Math.ceil(world.roundPhaseFrames / 60);
      if (countdownSec > 0 && countdownSec !== this.lastCountdownSec) {
        this.lastCountdownSec = countdownSec;
        this.audioSystem.playCountdownTick(false);
      }
    } else {
      this.lastCountdownSec = 0;
      if (world.roundPhase === "FIGHTING" && !this.paused) {
        this.audioSystem.setMusicDucked(false);
      }
    }

    // 2. Round Winner & Match Winner Announcer ("Mira wins Round 1!", "Mira wins the match!")
    if (world.roundPhase === "ROUND_OVER" || world.roundPhase === "MATCH_OVER") {
      this.audioSystem.setMusicDucked(true);
      const endKey = `${world.roundNumber}-${world.roundPhase}`;
      if (endKey !== this.announcedEndKey) {
        this.announcedEndKey = endKey;
        const isMatchOver = world.roundPhase === "MATCH_OVER";
        const winnerSlot =
          world.winnerSlot ?? (world.lastRoundWinner !== "draw" ? world.lastRoundWinner : null);

        if (winnerSlot) {
          const winner = world.fighters[winnerSlot === "p1" ? 0 : 1];
          const isPerfect = winner.health === winner.maxHealth;
          const prefix =
            world.lastRoundEndReason === "time-over"
              ? "Time over!"
              : isPerfect
                ? "Perfect!"
                : "Knockout!";
          const outcome = isMatchOver
            ? `${winner.name} wins the match!`
            : `${winner.name} wins Round ${world.roundNumber}!`;
          this.audioSystem.announce(`${prefix} ${outcome}`);
        } else if (world.lastRoundEndReason === "time-over") {
          this.audioSystem.announce("Time over! Round draw!");
        } else {
          this.audioSystem.announce("Double knockout! Round draw!");
        }
      }
    }

    // 3. Swing whooshes & jump takeoff cues with stereo panning
    for (let i = 0; i < 2; i += 1) {
      const fighter = world.fighters[i]!;
      const pan = Math.max(
        -0.48,
        Math.min(0.48, ((fighter.transform.x / world.arena.width) * 2 - 1) * 0.48),
      );
      if (this.prevGrounded[i] && !fighter.grounded) {
        this.audioSystem.playJump();
      }
      if (
        this.prevFighterStates[i] !== fighter.state &&
        (fighter.state === "ATTACKING" || fighter.state === "SPECIAL_ATTACK")
      ) {
        const def = fighter.activeAttack?.definition;
        if (fighter.state === "SPECIAL_ATTACK" && def && !def.projectile) {
          this.audioSystem.playElementalCast(fighter.element, pan);
        } else {
          this.audioSystem.playSwing(def?.type === "heavy" || def?.type === "special", pan);
        }
      }
      this.prevFighterStates[i] = fighter.state;
      this.prevGrounded[i] = fighter.grounded;
    }

    // 4. Dynamic battle BGM climax escalation on Final Round or low HP (<30%)
    const lowHp = world.fighters.some((f) => f.health > 0 && f.health / f.maxHealth <= 0.3);
    const isFinalRound = world.roundNumber >= world.roundsToWin * 2 - 1;
    this.audioSystem.setBattleIntensity(isFinalRound || lowHp);
  }

  private resetArena(): void {
    if (!this.simulation || !this.fighterViews || !this.hudSystem || !this.effectsSystem) {
      return;
    }
    this.paused = false;
    useAppStore.getState().setPaused(false);
    this.audioSystem?.setMusicDucked(false);
    this.announcedRoundNum = 0;
    this.announcedEndKey = "";
    this.announcedMatchEnd = false;
    this.resultsCountdownMs = null;
    const resetWorld = this.simulation.reset();
    this.hudSystem.reset(resetWorld);
    this.effectsSystem.reset();
    this.cameraSystem?.reset();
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
    if (this.unsubscribeSelect) {
      this.unsubscribeSelect();
      this.unsubscribeSelect = null;
    }
    if (this.unsubscribeReset) {
      this.unsubscribeReset();
      this.unsubscribeReset = null;
    }
    if (this.unsubscribeDebug) {
      this.unsubscribeDebug();
      this.unsubscribeDebug = null;
    }
    if (this.unsubscribePause) {
      this.unsubscribePause();
      this.unsubscribePause = null;
    }
    if (this.arenaRenderer) {
      this.arenaRenderer.destroy();
      this.arenaRenderer = null;
    }
    this.audioSystem?.setMusicDucked(false);
    this.audioSystem = null;
    if (this.unsubscribeAudio) {
      this.unsubscribeAudio();
      this.unsubscribeAudio = null;
    }
    if (this.unsubscribeBindings) {
      this.unsubscribeBindings();
      this.unsubscribeBindings = null;
    }
    if (this.unsubscribeOnlineState) {
      this.unsubscribeOnlineState();
      this.unsubscribeOnlineState = null;
    }
    if (this.unsubscribeOnlineLeft) {
      this.unsubscribeOnlineLeft();
      this.unsubscribeOnlineLeft = null;
    }
    if (this.unsubscribeOnlineLobby) {
      this.unsubscribeOnlineLobby();
      this.unsubscribeOnlineLobby = null;
    }
    this.pendingOnlineSnapshot = null;
    this.pendingOnlineEvents = [];
    if (this.handleUtilityKey) {
      window.removeEventListener("keydown", this.handleUtilityKey);
      this.handleUtilityKey = null;
    }
    this.cameraSystem = null;
    this.simulation = null;
  }
}
