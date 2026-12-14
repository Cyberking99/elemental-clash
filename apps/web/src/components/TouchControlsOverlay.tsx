import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { InputActionName } from "@elemental-clash/shared";
import { useAppStore } from "../app/store.js";
import { resolveDpadActions, virtualInput } from "../game/systems/VirtualInputState.js";
import {
  isTouchMobileDevice,
  requestMobileFullscreenLandscape,
} from "../platform/mobileDisplay.js";

function detectInitialTouchDevice(): boolean {
  return isTouchMobileDevice();
}

interface ActionButtonSpec {
  readonly action: InputActionName;
  readonly shortLabel: string;
  readonly subLabel: string;
  readonly baseClass: string;
  readonly activeClass: string;
  readonly sizeClass: string;
}

const TOP_ARC_BUTTONS: readonly ActionButtonSpec[] = [
  {
    action: "special",
    shortLabel: "SP",
    subLabel: "Element",
    baseClass: "border-emerald-400/70 bg-zinc-950/75 text-emerald-200",
    activeClass: "border-emerald-300 bg-emerald-500/45 text-white scale-95",
    sizeClass: "h-14 w-14 sm:h-16 sm:w-16",
  },
  {
    action: "ultimate",
    shortLabel: "ULT",
    subLabel: "100%",
    baseClass: "border-amber-300/80 bg-zinc-950/80 text-amber-200",
    activeClass: "border-amber-200 bg-amber-500/55 text-white scale-95",
    sizeClass: "h-15 w-15 sm:h-[68px] sm:w-[68px]",
  },
];

const BOTTOM_ARC_BUTTONS: readonly ActionButtonSpec[] = [
  {
    action: "block",
    shortLabel: "BLK",
    subLabel: "Guard",
    baseClass: "border-sky-400/70 bg-zinc-950/75 text-sky-200",
    activeClass: "border-sky-300 bg-sky-500/45 text-white scale-95",
    sizeClass: "h-14 w-14 sm:h-15 sm:w-15",
  },
  {
    action: "lightAttack",
    shortLabel: "L",
    subLabel: "Light",
    baseClass: "border-amber-400/75 bg-zinc-950/75 text-amber-100",
    activeClass: "border-amber-200 bg-amber-500/50 text-white scale-95",
    sizeClass: "h-15 w-15 sm:h-16 sm:w-16",
  },
  {
    action: "heavyAttack",
    shortLabel: "H",
    subLabel: "Heavy",
    baseClass: "border-orange-500/80 bg-zinc-950/75 text-orange-200",
    activeClass: "border-orange-300 bg-orange-600/55 text-white scale-95",
    sizeClass: "h-15 w-15 sm:h-16 sm:w-16",
  },
];

export function TouchControlsOverlay() {
  const activeScene = useAppStore((state) => state.activeScene);
  const paused = useAppStore((state) => state.paused);
  const settingsOpen = useAppStore((state) => state.settingsOpen);
  const touchControlsMode = useAppStore((state) => state.touchControlsMode);

  const [detectedTouch, setDetectedTouch] = useState<boolean>(detectInitialTouchDevice);
  const [isPortrait, setIsPortrait] = useState<boolean>(
    () => typeof window !== "undefined" && window.innerHeight > window.innerWidth,
  );
  const [dismissedPortraitHint, setDismissedPortraitHint] = useState(false);

  // Visual feedback state (updated only on press/release/direction change — never per-frame)
  const [dpadActive, setDpadActive] = useState<readonly InputActionName[]>([]);
  const [dpadThumb, setDpadThumb] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [pressedButtons, setPressedButtons] = useState<ReadonlySet<InputActionName>>(new Set());

  const dpadRef = useRef<HTMLDivElement | null>(null);
  const dpadPointerIdRef = useRef<number | null>(null);
  const buttonPointersRef = useRef<Map<number, InputActionName>>(new Map());

  const visible =
    activeScene === "ArenaScene" &&
    !paused &&
    !settingsOpen &&
    (touchControlsMode === "on" || (touchControlsMode === "auto" && detectedTouch));

  // Auto-enable on touch tap; auto-hide again on keyboard press for hybrid touchscreen laptops
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onTouchPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        setDetectedTouch(true);
      }
    };
    const onKeyboardUse = (event: KeyboardEvent) => {
      if (!isTouchMobileDevice() && !event.metaKey && !event.ctrlKey && !event.altKey) {
        setDetectedTouch(false);
      }
    };
    const onResize = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    window.addEventListener("pointerdown", onTouchPointer, { passive: true });
    window.addEventListener("keydown", onKeyboardUse, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("pointerdown", onTouchPointer);
      window.removeEventListener("keydown", onKeyboardUse);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  const syncPressedButtonsVisual = () => {
    setPressedButtons(new Set(buttonPointersRef.current.values()));
  };

  const resetAllTouchState = () => {
    dpadPointerIdRef.current = null;
    buttonPointersRef.current.clear();
    virtualInput.clearAll();
    setDpadActive([]);
    setDpadThumb({ x: 0, y: 0 });
    setPressedButtons(new Set());
  };

  // Guarantee zero stuck touches on hide, pause, blur, visibility change, or OS touch cancel
  useEffect(() => {
    if (!visible) {
      resetAllTouchState();
      return;
    }

    const onWindowRelease = (event: PointerEvent) => {
      if (dpadPointerIdRef.current === event.pointerId) {
        dpadPointerIdRef.current = null;
        virtualInput.releasePointer(event.pointerId);
        setDpadActive([]);
        setDpadThumb({ x: 0, y: 0 });
      }
      if (buttonPointersRef.current.has(event.pointerId)) {
        buttonPointersRef.current.delete(event.pointerId);
        virtualInput.releasePointer(event.pointerId);
        syncPressedButtonsVisual();
      }
    };

    const onWindowClear = () => {
      resetAllTouchState();
    };

    const onVisibility = () => {
      if (document.hidden) {
        resetAllTouchState();
      }
    };

    window.addEventListener("pointerup", onWindowRelease);
    window.addEventListener("pointercancel", onWindowRelease);
    window.addEventListener("touchcancel", onWindowClear);
    window.addEventListener("blur", onWindowClear);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("pointerup", onWindowRelease);
      window.removeEventListener("pointercancel", onWindowRelease);
      window.removeEventListener("touchcancel", onWindowClear);
      window.removeEventListener("blur", onWindowClear);
      document.removeEventListener("visibilitychange", onVisibility);
      resetAllTouchState();
    };
  }, [visible]);

  if (!visible) {
    return null;
  }

  const updateDpadFromPointer = (clientX: number, clientY: number, pointerId: number) => {
    const el = dpadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;

    const actions = resolveDpadActions(rawDx, rawDy, radius);
    virtualInput.setPointerActions(pointerId, actions);
    setDpadActive(actions);

    const maxTravel = radius * 0.42;
    const dist = Math.hypot(rawDx, rawDy);
    const scale = dist > maxTravel && dist > 0 ? maxTravel / dist : 1;
    setDpadThumb({ x: rawDx * scale, y: rawDy * scale });
  };

  const handleDpadDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dpadPointerIdRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic/unsupported capture environments
    }
    updateDpadFromPointer(event.clientX, event.clientY, event.pointerId);
  };

  const handleDpadMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== event.pointerId) return;
    event.preventDefault();
    updateDpadFromPointer(event.clientX, event.clientY, event.pointerId);
  };

  const handleDpadRelease = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== event.pointerId) return;
    event.preventDefault();
    dpadPointerIdRef.current = null;
    virtualInput.releasePointer(event.pointerId);
    setDpadActive([]);
    setDpadThumb({ x: 0, y: 0 });
  };

  const handleButtonDown = (
    action: InputActionName,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic/unsupported capture environments
    }
    buttonPointersRef.current.set(event.pointerId, action);
    virtualInput.setPointerActions(event.pointerId, [action]);
    syncPressedButtonsVisual();
  };

  const handleButtonRelease = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!buttonPointersRef.current.has(event.pointerId)) return;
    event.preventDefault();
    buttonPointersRef.current.delete(event.pointerId);
    virtualInput.releasePointer(event.pointerId);
    syncPressedButtonsVisual();
  };

  const isDirActive = (dir: InputActionName) => dpadActive.includes(dir);

  return (
    <div
      aria-label="Touch Controls"
      className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between select-none touch-none"
      style={{
        paddingLeft: "max(14px, env(safe-area-inset-left))",
        paddingRight: "max(14px, env(safe-area-inset-right))",
        paddingBottom: "max(14px, env(safe-area-inset-bottom))",
      }}
    >
      {/* Subtle non-blocking portrait prompt with one-tap Fullscreen + Landscape switch */}
      <div className="flex justify-center pt-12">
        {detectedTouch && isPortrait && !dismissedPortraitHint && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-amber-400/60 bg-zinc-950/92 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200 shadow-lg">
            <button
              type="button"
              onClick={() => {
                void requestMobileFullscreenLandscape();
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-amber-500/25 px-2.5 py-1 text-amber-100 transition hover:bg-amber-500/40"
            >
              <span aria-hidden="true">⛶</span>
              <span>Switch to Fullscreen Landscape</span>
            </button>
            <button
              type="button"
              aria-label="Dismiss rotate hint"
              onClick={() => setDismissedPortraitHint(true)}
              className="rounded px-1.5 py-0.5 text-zinc-400 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Bottom Left D-Pad & Bottom Right Combat Arc (zero backdrop-blur for mobile GPU performance) */}
      <div className="flex items-end justify-between gap-4">
        {/* Left Thumb Slide D-Pad */}
        <div
          ref={dpadRef}
          role="application"
          aria-label="Movement D-Pad"
          onPointerDown={handleDpadDown}
          onPointerMove={handleDpadMove}
          onPointerUp={handleDpadRelease}
          onPointerCancel={handleDpadRelease}
          onLostPointerCapture={handleDpadRelease}
          className="pointer-events-auto relative flex h-36 w-36 items-center justify-center rounded-full border-2 border-amber-400/40 bg-zinc-950/65 shadow-xl touch-none sm:h-42 sm:w-42"
        >
          {/* Directional Indicators */}
          <span
            className={`absolute top-2.5 text-xs font-black tracking-wider transition ${
              isDirActive("jump") ? "scale-125 text-amber-300" : "text-zinc-400"
            }`}
          >
            ▲
          </span>
          <span
            className={`absolute bottom-2.5 text-xs font-black tracking-wider transition ${
              isDirActive("crouch") ? "scale-125 text-amber-300" : "text-zinc-400"
            }`}
          >
            ▼
          </span>
          <span
            className={`absolute left-3 text-xs font-black tracking-wider transition ${
              isDirActive("left") ? "scale-125 text-amber-300" : "text-zinc-400"
            }`}
          >
            ◀
          </span>
          <span
            className={`absolute right-3 text-xs font-black tracking-wider transition ${
              isDirActive("right") ? "scale-125 text-amber-300" : "text-zinc-400"
            }`}
          >
            ▶
          </span>

          {/* Crosshair guide */}
          <div className="h-20 w-px bg-zinc-700/40" />
          <div className="absolute h-px w-20 bg-zinc-700/40" />

          {/* Moving Thumb Puck */}
          <div
            className={`absolute flex h-14 w-14 items-center justify-center rounded-full border-2 transition-colors ${
              dpadActive.length > 0
                ? "border-amber-300 bg-amber-500/45 shadow-[0_0_18px_rgba(251,191,36,0.45)]"
                : "border-zinc-500/70 bg-zinc-800/80"
            }`}
            style={{
              transform: `translate(${dpadThumb.x}px, ${dpadThumb.y}px)`,
            }}
          >
            <div className="h-3 w-3 rounded-full bg-amber-200/80" />
          </div>
        </div>

        {/* Right Thumb Combat Cluster */}
        <div className="pointer-events-none flex flex-col items-end gap-2.5">
          {/* Upper Row: Special & Ultimate */}
          <div className="flex items-end gap-2.5 pr-1">
            {TOP_ARC_BUTTONS.map((btn) => {
              const active = pressedButtons.has(btn.action);
              return (
                <button
                  key={btn.action}
                  type="button"
                  aria-label={`${btn.subLabel} (${btn.shortLabel})`}
                  onPointerDown={(e) => handleButtonDown(btn.action, e)}
                  onPointerUp={handleButtonRelease}
                  onPointerCancel={handleButtonRelease}
                  onLostPointerCapture={handleButtonRelease}
                  className={`pointer-events-auto flex flex-col items-center justify-center rounded-full border-2 font-black uppercase shadow-lg transition-transform touch-none ${btn.sizeClass} ${
                    active ? btn.activeClass : btn.baseClass
                  }`}
                >
                  <span className="text-sm leading-none tracking-wider">{btn.shortLabel}</span>
                  <span className="mt-0.5 text-[9px] font-bold tracking-wider opacity-80">
                    {btn.subLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Lower Row: Block, Light, Heavy */}
          <div className="flex items-end gap-2.5">
            {BOTTOM_ARC_BUTTONS.map((btn) => {
              const active = pressedButtons.has(btn.action);
              return (
                <button
                  key={btn.action}
                  type="button"
                  aria-label={`${btn.subLabel} (${btn.shortLabel})`}
                  onPointerDown={(e) => handleButtonDown(btn.action, e)}
                  onPointerUp={handleButtonRelease}
                  onPointerCancel={handleButtonRelease}
                  onLostPointerCapture={handleButtonRelease}
                  className={`pointer-events-auto flex flex-col items-center justify-center rounded-full border-2 font-black uppercase shadow-lg transition-transform touch-none ${btn.sizeClass} ${
                    active ? btn.activeClass : btn.baseClass
                  }`}
                >
                  <span className="text-base leading-none tracking-wider">{btn.shortLabel}</span>
                  <span className="mt-0.5 text-[9px] font-bold tracking-wider opacity-80">
                    {btn.subLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
