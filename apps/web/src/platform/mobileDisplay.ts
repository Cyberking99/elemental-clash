import { og } from "@opengamehq/sdk";

interface OrientationWithLock {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

/**
 * Returns true only for primary touch devices (phones/tablets where the primary
 * pointer is coarse and no fine mouse/trackpad pointer is primary).
 * Prevents touchscreen laptops/PCs with maxTouchPoints > 0 from being treated as phones.
 */
export function isTouchMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  const coarse = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  const fine = window.matchMedia?.("(pointer: fine)")?.matches ?? false;
  const hover = window.matchMedia?.("(hover: hover)")?.matches ?? false;
  return coarse && !fine && !hover;
}

export function isFullscreenActive(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as FullscreenDocument;
  if (og.env?.embedded && og.fullscreen?.active) {
    return true;
  }
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * Requests browser fullscreen (hiding mobile URL/navigation bars) and locks
 * screen orientation to landscape. Must be called from a direct user gesture
 * (tap/click) for mobile browsers to permit fullscreen and orientation lock.
 * Degrades cleanly on iOS Safari where fullscreen/orientation APIs are unavailable.
 */
export async function requestMobileFullscreenLandscape(): Promise<{
  fullscreen: boolean;
  landscapeLocked: boolean;
}> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { fullscreen: false, landscapeLocked: false };
  }

  let fullscreen = isFullscreenActive();
  let landscapeLocked = false;

  if (!fullscreen) {
    // Inside OpenGame host iframe, delegate fullscreen to the OpenGame SDK
    if (og.env?.embedded) {
      try {
        const res = og.fullscreen.request();
        fullscreen = Boolean(res?.ok || og.fullscreen.active);
      } catch {
        // Ignore if host declines
      }
    } else {
      const root = document.documentElement as FullscreenElement;
      try {
        if (typeof root.requestFullscreen === "function") {
          await root.requestFullscreen({ navigationUI: "hide" });
          fullscreen = true;
        } else if (typeof root.webkitRequestFullscreen === "function") {
          await root.webkitRequestFullscreen();
          fullscreen = true;
        }
      } catch {
        // Browsers reject if outside user gesture or unsupported (e.g., iOS Safari tabs)
      }
    }
  }

  try {
    const orientation = (window.screen as Screen & { orientation?: OrientationWithLock })
      ?.orientation;
    if (orientation && typeof orientation.lock === "function") {
      await orientation.lock("landscape");
      landscapeLocked = true;
    }
  } catch {
    // Orientation lock requires fullscreen on Android Chrome and is unsupported on iOS Safari
  }

  return { fullscreen, landscapeLocked };
}

export async function toggleMobileFullscreenLandscape(): Promise<void> {
  if (typeof document === "undefined") return;
  const doc = document as FullscreenDocument;

  if (isFullscreenActive() && !og.env?.embedded) {
    try {
      if (typeof doc.exitFullscreen === "function") {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === "function") {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore exit failure
    }
    return;
  }

  await requestMobileFullscreenLandscape();
}
