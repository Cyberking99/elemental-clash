# Elemental Clash

Browser-based 2.5D elemental 1v1 fighting game built with **Phaser 3**, **React**, **Vite**, **TypeScript**, **Tailwind CSS**, **Zustand**, and **Cloudflare Workers + Durable Objects** in a `pnpm` workspace.

## Modes

- **Solo Tower · vs CPU** — Adaptive AI across Easy, Normal & Hard tiers (100% offline)
- **Online Versus · Live 1v1** — Authoritative 60 Hz rooms on Cloudflare Edge via Quick Match or 4-letter Room Code / `?room=CODE` invite link
- **Local Versus · 2P** — Shared keyboard head-to-head Best-of-Three clash (100% offline)

## Workspace Layout

- `apps/web` — React UI shell + Phaser 3 2.5D game client
- `apps/server` — Authoritative Cloudflare Worker (`MatchmakerDO` + `MatchRoomDO` SQLite Durable Objects with Hibernation WebSockets)
- `packages/game-core` — Deterministic, framework-independent game logic (shared by both browser & Worker server)
- `packages/shared` — Shared arena constants, configurable keybindings, bridge events, and multiplayer wire protocol
- `packages/config` — Shared TypeScript base configuration
- `tests/` — Vitest unit test suites (`game-core`, `shared`, `web`)

## Commands

```bash
pnpm install                                  # Install workspace dependencies
pnpm dev                                      # Start local Vite dev server (apps/web)
pnpm --filter @elemental-clash/server dev     # Start local Cloudflare Worker & Durable Objects (port 8787)
pnpm typecheck                                # Run TypeScript checks across all packages
pnpm test                                     # Run Vitest unit tests
pnpm build                                    # Build production static bundle (apps/web/dist)
pnpm validate:build                           # Validate OpenGame bundle manifest, paths, and <50 MB payload
```

## Default Controls

- **Player 1 (also used for both players in Online 1v1):** `A` / `D` move, `W` jump, `S` crouch, `J` light, `K` heavy, `L` block, `U` elemental special, `I` ultimate
- **Player 2 (Local 2P):** `Left` / `Right` move, `Up` jump, `Down` crouch, `Numpad 1 / N` light, `Numpad 2 / M` heavy, `Numpad 3 / Comma` block, `Numpad 4 / Period` special, `Numpad 5 / Slash` ultimate
- Press `Esc` in match for Pause / Options, Controls guide, Keybindings & Audio settings.
