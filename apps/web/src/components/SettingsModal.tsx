import { useEffect, useState } from "react";
import {
  detectControlPreset,
  formatKeyCode,
  INPUT_ACTION_LABELS,
  INPUT_ACTION_ORDER,
  RESERVED_SYSTEM_KEY_CODES,
  type ControlPreset,
  type InputActionName,
  type PlayerSlot,
} from "@elemental-clash/shared";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";

export function SettingsModal() {
  const settingsOpen = useAppStore((state) => state.settingsOpen);
  const setSettingsOpen = useAppStore((state) => state.setSettingsOpen);
  const audioMuted = useAppStore((state) => state.audioMuted);
  const audioVolume = useAppStore((state) => state.audioVolume);
  const touchControlsMode = useAppStore((state) => state.touchControlsMode);
  const toggleMute = useAppStore((state) => state.toggleMute);
  const setAudioVolume = useAppStore((state) => state.setAudioVolume);
  const setTouchControlsMode = useAppStore((state) => state.setTouchControlsMode);
  const keyBindings = useAppStore((state) => state.keyBindings);
  const rebindKey = useAppStore((state) => state.rebindKey);
  const applyControlPreset = useAppStore((state) => state.applyControlPreset);
  const resetKeyBindings = useAppStore((state) => state.resetKeyBindings);
  const activePreset = detectControlPreset(keyBindings);

  const selectPreset = (preset: ControlPreset) => {
    setListening(null);
    const updated = applyControlPreset(preset);
    gameBridge.emit("keybindings-updated", { bindings: updated });
  };

  const [listening, setListening] = useState<{
    slot: PlayerSlot;
    action: InputActionName;
  } | null>(null);

  useEffect(() => {
    if (!listening) return;

    const handleCapture = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.code === "Escape") {
        setListening(null);
        return;
      }

      if (RESERVED_SYSTEM_KEY_CODES.has(event.code)) {
        return;
      }

      const updated = rebindKey(listening.slot, listening.action, event.code);
      gameBridge.emit("keybindings-updated", { bindings: updated });
      setListening(null);
    };

    window.addEventListener("keydown", handleCapture, { capture: true });
    return () => window.removeEventListener("keydown", handleCapture, { capture: true });
  }, [listening, rebindKey]);

  if (!settingsOpen) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center overflow-y-auto overscroll-contain bg-slate-950/80 p-3 touch-pan-y sm:p-4">
      <div className="my-auto flex w-full max-w-3xl shrink-0 flex-col gap-5 rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-xl font-black uppercase tracking-wider text-white">
              Settings & Controls
            </h3>
            <p className="text-xs text-slate-400">
              Click any keybinding to remap using physical key positions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setListening(null);
              setSettingsOpen(false);
            }}
            className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold uppercase text-slate-200 hover:bg-slate-700"
          >
            Close
          </button>
        </div>

        {/* Audio Section */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Sound Effects
            </span>
            <button
              type="button"
              onClick={() => {
                const nextMuted = !audioMuted;
                toggleMute();
                gameBridge.emit("audio-settings-changed", {
                  muted: nextMuted,
                  volume: audioVolume,
                });
              }}
              className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-bold ${
                audioMuted
                  ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                  : "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
              }`}
            >
              {audioMuted ? "Muted" : "Enabled"}
            </button>
          </div>

          <label className="flex items-center gap-3 text-xs text-slate-300">
            <span>Volume ({Math.round(audioVolume * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(audioVolume * 100)}
              onChange={(e) => {
                const nextVolume = Number(e.target.value) / 100;
                setAudioVolume(nextVolume);
                gameBridge.emit("audio-settings-changed", {
                  muted: audioMuted,
                  volume: nextVolume,
                });
              }}
              className="w-36 accent-amber-400"
            />
          </label>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Touch Pad
            </span>
            {(["auto", "on", "off"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTouchControlsMode(mode)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-bold uppercase transition ${
                  touchControlsMode === mode
                    ? "border-amber-400 bg-amber-400/20 text-amber-200"
                    : "border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* PC Keyboard Control Scheme Preset */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-slate-950/75 p-4">
          <div>
            <div className="text-xs font-black uppercase tracking-wider text-amber-300">
              PC Keyboard Layout (Solo & Online)
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Switch P1 movement between WASD and Arrow Keys (D-Pad), or remap any key below.
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectPreset("wasd")}
              className={`cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-black uppercase tracking-wider transition ${
                activePreset === "wasd"
                  ? "border-amber-400 bg-amber-400/20 text-amber-200"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
              }`}
            >
              WASD + J/K/L
            </button>
            <button
              type="button"
              onClick={() => selectPreset("dpad")}
              className={`cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-black uppercase tracking-wider transition ${
                activePreset === "dpad"
                  ? "border-amber-400 bg-amber-400/20 text-amber-200"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
              }`}
            >
              D-Pad (Arrows) + Z/X/C
            </button>
          </div>
        </div>

        {/* P1 & P2 Keybindings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(["p1", "p2"] as const).map((slot) => (
            <div
              key={slot}
              className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
            >
              <div
                className={`mb-2.5 text-xs font-black uppercase tracking-widest ${
                  slot === "p1" ? "text-orange-400" : "text-sky-400"
                }`}
              >
                {slot === "p1" ? "Player 1 Keybindings" : "Player 2 Keybindings"}
              </div>
              <div className="flex flex-col gap-1.5">
                {INPUT_ACTION_ORDER.map((action) => {
                  const isActive =
                    listening?.slot === slot && listening?.action === action;
                  return (
                    <div
                      key={action}
                      className="flex items-center justify-between rounded-lg bg-slate-900/90 px-3 py-1.5 text-xs"
                    >
                      <span className="text-slate-300">{INPUT_ACTION_LABELS[action]}</span>
                      <button
                        type="button"
                        onClick={() => setListening({ slot, action })}
                        className={`min-w-[76px] cursor-pointer rounded-md border px-2.5 py-1 text-center font-mono text-xs font-bold transition ${
                          isActive
                            ? "border-amber-400 bg-amber-400/20 text-amber-200 animate-pulse"
                            : "border-slate-700 bg-slate-800 text-slate-100 hover:border-slate-500"
                        }`}
                      >
                        {isActive ? "Press key…" : formatKeyCode(keyBindings[slot][action])}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={() => {
              setListening(null);
              const defaults = resetKeyBindings();
              gameBridge.emit("keybindings-updated", { bindings: defaults });
            }}
            className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:bg-slate-700"
          >
            Reset Defaults
          </button>
          <span className="text-[11px] text-slate-500">
            Conflicting keys automatically swap to avoid duplicate bindings.
          </span>
        </div>
      </div>
    </div>
  );
}
