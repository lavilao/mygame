# Walls of Hope: 16 Voices

A cozy-dark 2D life-sim and action RPG where you live a 365-day countdown to a demon invasion across **16 interconnected professions** — leaving a permanent legacy for every future run.

The village of *Muros de la Esperanza* faces the same crisis again and again. Each life begins on Day 1, but the Chronicle never forgets: discoveries, institutions, relationships, and testimony from past lives reshape the world for the next protagonist. There is no single correct way to play — combat, crafting, gathering, commerce, and civic work all produce meaningful progression and world consequences.

## Gameplay Overview

- **16 playable professions** across four categories:
  - ⚔️ **Combat** — Hero, Soldier, Rogue, Mage
  - 🌾 **Gathering** — Farmer, Fisher, Lumberjack, Miner
  - 🔨 **Crafting** — Blacksmith, Alchemist, Cook, Tailor
  - 👑 **Power & Lore** — Merchant, Bard, Noble, Cultivator
- **Shared 365-day campaign clock** in four phases: Calm (1–90), Escalation (91–180), War (181–270), End (271–365). The first 90 days are for falling in love with the village before the invasion dominates.
- **Meaningful time advancement**: crafting, travel, expeditions, farming, and resting consume days; menus and planning do not. Missing deadlines changes the story — it never makes the campaign unwinnable.
- **The Keeper's Loom (legacy system)**: campaign state (calendar, inventory, quests) resets between lives, but Chronicle legacy persists and unlocks perks, conditions, and new options in future runs.
- **Living world**: zones including the plaza, smithy, farm, tavern, market, forest, mine, and tower, with NPCs, seasonal events, a bestiary, tasks, items, and recipes.

Full design vision and guardrails: see [`GAME_SPEC.md`](./GAME_SPEC.md).

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI | React 19 + TypeScript |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Build / Dev server | Vite |
| Icons | lucide-react |
| Game logic | Custom engine (`src/game/engine`) — canvas-style sprite & world rendering, deterministic simulation |
| Fonts | Cinzel, JetBrains Mono, Plus Jakarta Sans (Google Fonts) |

## Project Structure

```
├── GAME_SPEC.md              # Design vision, systems & guardrails
├── index.html                # App shell
├── metadata.json             # AI Studio app metadata
├── .env.example              # Environment variable template
├── scripts/
│   └── runJobBots.ts         # Automated 16-life bot audit runner
├── src/
│   ├── App.tsx               # Root component / screen flow
│   ├── main.tsx              # Entry point
│   ├── components/           # Title screen, HUD, modals (character creator,
│   │                         # task board & calendar, journal & map, interaction
│   │                         # panels, pause & summary)
│   └── game/
│       ├── types.ts          # Profession, zone, and core game types
│       ├── data/             # Content: professions, npcs, items/recipes,
│       │                     # bestiary, taskBoard, calendarEvents, maps,
│       │                     # legacyPerks, jobClimaxes
│       ├── engine/           # GameEngine, spriteRenderer, worldRenderer
│       ├── systems/          # legacy (Chronicle), ranks
│       ├── audio/            # soundEngine
│       └── testing/          # jobBots headless simulation harness
└── public/assets/            # Static assets
```

## Getting Started

### Prerequisites

- Node.js 18+ (LTS recommended)
- npm

### Installation

```bash
npm install
```

### Run the Development Server

```bash
npm run dev
```

The app is served at `http://localhost:3000` (bound to `0.0.0.0`).

### Environment Variables

Copy `.env.example` to `.env` and fill in values as needed:

| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Required for Gemini AI API calls. AI Studio injects this automatically at runtime from user secrets. |
| `APP_URL` | URL where the applet is hosted. Injected at runtime by AI Studio; used for self-referential links and callbacks. |

> Note: when running inside Google AI Studio, both variables are injected automatically — no manual configuration required.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server on port 3000 |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npm run test:bots` / `npm run bots` | Run the automated 16-life bot audit |
| `npm run clean` | Remove `dist/` and generated `server.js` |

## Testing — 16-Life Bot Audit

The project ships with a headless simulation harness that plays through **all 16 professions** end-to-end and verifies world checks, legacy persistence, day progression, skill growth, economy, and zone coverage:

```bash
npm run test:bots
```

Example output:

```
=== WALLS OF HOPE · AUTOMATED 16-LIFE BOT AUDIT ===

[PASS] World Check ...
[PASS] Legacy Check ...

--- Job Bot Simulation Reports (All 16 Professions) ---
[PASS] Blacksmith  | Day 365 | PLv 24 | Smithing Lv.10 | Gold 812g | Kills 14 | Zones 8 | ...
```

Source: [`src/game/testing/jobBots.ts`](./src/game/testing/jobBots.ts) · Runner: [`scripts/runJobBots.ts`](./scripts/runJobBots.ts)

## Deployment

```bash
npm run build
```

The static bundle in `dist/` can be served by any static host or containerized service (e.g., Cloud Run via AI Studio). The Vite config includes a post-build step that copies unbundled `src/assets` into `dist/` so root-relative asset URLs keep resolving in production — do not remove it.

## Design Principles (North Star)

> The player is not merely following a story about a hero. They are creating their own story by deciding what kind of person they want to become.

- No profession is the world's sole protagonist; each is the protagonist of its own perspective.
- Consequences from one life become conditions, tools, stories, or complications in another.
- Specializing deeply and playing as a generalist are both supported.
- Combat is approachable and rewarding — but never the only path through the game.

## License

Private / unpublished prototype (`"private": true` in `package.json`). All content is original to this project.
