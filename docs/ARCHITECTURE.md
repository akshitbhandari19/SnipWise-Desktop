# Snipwise Architecture

## Overview

```
┌──────────────────────────────────────────────┐
│              Snipwise Desktop App             │
│          Tauri v2 + React + TypeScript         │
├──────────────────────────────────────────────┤
│ Popup UI (undecorated, always-on-top)        │
│ Dashboard UI (sidebar + masonry grid)         │
│ Settings UI (7 sections)                      │
│ Onboarding (welcome + hotkey setup)          │
├──────────────────────────────────────────────┤
│ Zustand stores (snips, folders, settings)    │
│ Tauri bridge (typed invoke wrappers)         │
├──────────────────────────────────────────────┤
│ Tauri Commands (IPC)                         │
│ ├── snips: CRUD + filters + search           │
│ ├── folders: CRUD                             │
│ ├── settings: get/set key-value               │
│ ├── clipboard: read/write                     │
│ ├── hotkeys: rebind at runtime               │
│ ├── notifications: manual fire               │
│ └── storage: asset read/write + data URL     │
├──────────────────────────────────────────────┤
│ Rust Services                                │
│ ├── Clipboard watcher (poll, 600ms)          │
│ ├── Database (rusqlite + r2d2 pool)         │
│ ├── Type detector (image→color→url→code→text)│
│ ├── File storage (app-data/snip_assets/)    │
│ └── Window manager (popup toggle/center)     │
├──────────────────────────────────────────────┤
│ SQLite (bundled, WAL mode)                   │
│ App-data dir (OS-scoped, per-user)           │
└──────────────────────────────────────────────┘
```

## Data flow: clipboard capture

```
User copies content
    ↓
Clipboard watcher polls (600ms)
    ↓
arboard reads clipboard (image priority > text)
    ↓
SHA-256 content hash → dedupe (5s window)
    ↓
Type detector classifies (image / color / url / code / text)
    ↓
Insert snip row + save image asset (if image)
    ↓
Emit "snip://captured" event (popup/dashboard listen)
    ↓
Fire desktop notification (if enabled)
```

## Multi-window

- **main** window: standard decorated window hosting Dashboard, Settings, Onboarding
- **popup** window: undecorated, always-on-top, skip-taskbar, hidden by default
  - Toggled via global shortcut (Alt+V default)
  - Auto-hides on focus loss (matches Win+V behavior)

## Converter system

Pure functions in `@snipwise/converters` — no DB, no IPC, no side effects.
```
(input: string, conversionType) → output: string
```
Image conversions are an exception: they re-encode via HTML Canvas and save
to disk through a Tauri command.

## Sync (future, disabled)

The `sync_state` table exists in the schema. An adapter interface is defined
but the provider is hardcoded to "local" (no-op). When enabled later:

```
Desktop app → Sync Engine → Google Drive (appDataFolder)
```

Minimum permissions. No full Drive access. No personal file scanning.

## Security principles

- Local-first: no cloud upload unless user enables sync
- No account required for core use
- Clipboard content never leaves the machine
- No logging of snip content
- Sync payloads encrypted before upload
- OAuth tokens stored in OS keychain (future)
