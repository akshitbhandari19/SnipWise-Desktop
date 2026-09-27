# Snipwise

A **local-first desktop clipboard manager** built with Tauri v2, React, TypeScript, and SQLite.

Snipwise automatically captures copied text, code, links, colors, and images — stores everything locally — and helps you organize, search, and convert them.

## Features (MVP)

- **Automatic capture** — copy anything and Snipwise saves it locally
- **Desktop notifications** — get a toast when a snip is captured
- **Global hotkey** — press `Alt+V` (default) to open the quick-access popup
- **Type detection** — text, code, link, color, image (auto-detected)
- **Per-type colors** — each snip kind has a distinct accent (blue/purple/green/orange/pink)
- **Dashboard** — Pinterest-style masonry grid with folders, pinning, search, and filters
- **Conversions** — 30+ built-in converters (case, encoding, JSON↔YAML, color formats, QR codes, image export)
- **Fully offline** — no account, no internet, no cloud. Your data stays on your machine.

## Prerequisites

- [Node.js](https://nodejs.org/) ≥ 20
- [pnpm](https://pnpm.io/) ≥ 9
- [Rust](https://rustup.rs/) stable (MSVC toolchain on Windows)
- Microsoft Visual Studio Build Tools (C++ linker — needed by Tauri on Windows)
- WebView2 runtime (pre-installed on Windows 11)

## Quick start

```bash
# Install all workspace dependencies
pnpm install

# Run the desktop app in dev mode (opens Tauri + Vite)
pnpm dev

# Run converter unit tests
pnpm test
```

## Project structure

```
snipwise/
├─ apps/desktop/           ← Tauri v2 app (React + Rust)
│   ├─ src/                 ← React frontend
│   │   ├─ bridge.ts        ← typed Tauri IPC wrappers
│   │   ├─ components/      ← shared UI (SnipCard, TypeBadge, Button…)
│   │   ├─ stores/          ← zustand state (snips, folders, settings)
│   │   ├─ screens/         ← onboarding, dashboard, settings
│   │   ├─ windows/         ← popup + main window roots
│   │   └─ styles/           ← Tailwind v4 design tokens
│   └─ src-tauri/           ← Rust backend
│       ├─ commands/         ← Tauri IPC commands
│       ├─ services/         ← DB, clipboard, hotkey, storage
│       ├─ migrations/       ← SQL schema
│       └─ lib.rs           ← app entry + plugin wiring
├─ packages/
│   ├─ converters/           ← pure TS conversion functions
│   ├─ shared-types/         ← domain types (TS ↔ Rust)
│   └─ ui/                  ← placeholder
├─ services/                 ← auth, sync, drive (placeholders)
├─ infra/docker/            ← postgres + redis + floci
└─ docs/
```

## Build

```bash
# Production build (creates .msi / .exe installer)
pnpm build
```

## Docker (for later backend testing)

```bash
docker compose -f infra/docker/docker-compose.yml up -d
```

## License

MIT
