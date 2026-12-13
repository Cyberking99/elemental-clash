import { GameCanvas } from "../components/GameCanvas.js";
import { HudOverlay } from "../components/HudOverlay.js";
import { useGameBridge } from "../hooks/useGameBridge.js";

export function App() {
  useGameBridge();

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <GameCanvas />
      <HudOverlay />
    </main>
  );
}
