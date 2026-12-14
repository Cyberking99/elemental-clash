import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { useAppStore } from "../app/store.js";
import { createPhaserConfig } from "../game/config.js";
import { getArenaStage } from "../game/rendering/stages.js";

export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selectedStage = useAppStore((state) => state.selectedStage);
  const stage = getArenaStage(selectedStage);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const game = new Phaser.Game(createPhaserConfig(container));

    return () => {
      game.destroy(true);
    };
  }, []);

  return (
    <div className="relative z-0 h-full w-full overflow-hidden bg-[#070b14]">
      {/* Full-bleed stage extension behind the 16:9 arena so ultrawide desktops & 20:9 phones have no flat black bars */}
      <img
        src={stage.bgAssetPath}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover object-center opacity-70 brightness-75 select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(4,7,15,0.78)_100%)]"
      />
      <div
        ref={containerRef}
        data-testid="phaser-canvas-container"
        className="relative flex h-full w-full items-center justify-center bg-transparent"
      />
    </div>
  );
}
