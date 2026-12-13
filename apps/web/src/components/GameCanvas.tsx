import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { createPhaserConfig } from "../game/config.js";

export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);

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
    <div
      ref={containerRef}
      data-testid="phaser-canvas-container"
      className="h-full w-full flex items-center justify-center bg-slate-950"
    />
  );
}
