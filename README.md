# Elemental Clash

Browser-based 2.5D elemental 1v1 fighting game built with **Phaser 3**, **React**, **Vite**, **TypeScript**, **Tailwind CSS**, and **Zustand** in a `pnpm` workspace.

## Workspace Layout

- `apps/web` — React UI shell + Phaser 3 2.5D game client
- `packages/game-core` — Deterministic, framework-independent game logic (no Phaser/React/DOM)
- `packages/shared` — Shared arena constants, configurable keybindings, and bridge event types
- `packages/config` — Shared TypeScript base configuration
- `tests/` — Vitest unit test suites

## Commands

```bash
pnpm install      # Install workspace dependencies
pnpm dev          # Start local Vite dev server (apps/web)
pnpm typecheck    # Run TypeScript checks across all packages
pnpm test         # Run Vitest unit tests
pnpm build        # Build production static bundle (apps/web/dist)
```

## Milestone 1 Controls (Local Prototype)

- **Player 1:** `A` / `D` move, `W` jump, `S` crouch
- **Player 2:** `Left` / `Right` move, `Up` jump, `Down` crouch
