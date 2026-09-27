# Snipwise

A **local-first clipboard manager** for Windows and macOS. It captures what you
copy, classifies it, stores it on your machine, and gives you a `Win+V`-quality
way to search, organise and **convert** it — fully offline, with end-to-end
encrypted sync into storage you own.

- **[`PROJECT.md`](PROJECT.md)** — the vision, the architecture, and the
  decisions behind them. Read this first.
- **[`AGENTS.md`](AGENTS.md)** — the rules for anyone (human or AI) changing
  this repository.
- **[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)** — a map into `PROJECT.md`.

## What is built

Phase 0 (foundation). There is no working clipboard capture yet.

| Piece | State |
|---|---|
| `pkg/op` | **Real.** Op format, deterministic canonical encoding, Ed25519 signing, per-field LWW merge, Lamport clocks, drop detection. 56 tests. |
| `pkg/snipmodel` | **Real.** Domain types shared by the agent and the services. |
| `agent/` | Skeleton. Tray/hotkey/webview interfaces defined; no implementations yet (phase 1). |
| `services/api` | Skeleton. `/healthz`, `/readyz`, `/version`. No product endpoints (phase 4). |
| `services/worker` | Skeleton. Job supervisor, no jobs registered yet. |
| `services/sync-gw` | Phase 3 placeholder. |
| `packages/converters` | 31 converters, carried over from the previous implementation. 16 tests. |
| `infra/` | Postgres 16 + Redis + MinIO compose, Dockerfiles, Atlas schema and initial migration. |

## Requirements

| Tool | Version | Why |
|---|---|---|
| [Go](https://go.dev/dl/) | 1.25+ | The agent and the services |
| [Bun](https://bun.sh) | 1.4+ | TypeScript, tests, dependency management |
| [Task](https://taskfile.dev) | 3.x | The task runner (`task --list`) |
| [Docker](https://docs.docker.com/get-docker/) | any recent | The local service stack |
| [golangci-lint](https://golangci-lint.run) | latest | `task lint:go` |
| [Atlas](https://atlasgo.sh) | latest | `task migrate` |

## Quick start

```bash
# TypeScript dependencies
bun install

# Local service stack: postgres, redis, minio
task up

# Run the api and worker
task dev
```

## Commands

```bash
task test       # go test across all modules + bun test
task lint       # golangci-lint + TypeScript typecheck
task build      # build every Go module
task migrate    # apply Atlas migrations
task fmt        # gofmt the tree
task --list     # everything else
```

Go modules are listed explicitly in `Taskfile.yml` because the repository root is
not itself a Go module. Adding a module means adding it there too.

## Layout

```
agent/          desktop process (Go) — tray, hotkey, capture, sync, E2EE
services/       control plane (Go) — api, worker, sync-gw
pkg/            shared by agent and services — op format, domain model
proto/          protobuf contracts for the *service* API (not for sync)
packages/       TypeScript — converters, design system, generated client
infra/          compose, Dockerfiles, Atlas schema
docs/           architecture map
```

## Two things to understand before reading any code

**The server is a control plane, not a data plane.** Ops and blobs move device →
object store → device. The server only answers "is this user allowed to do
this?" That is what makes the free tier cost us nothing, and it is not
negotiable. See `PROJECT.md` §4.2.

**Sync ops are signed, and signing is byte-exact.** `pkg/op` uses a
hand-rolled fixed-order binary encoding rather than protobuf or JSON, because
Ed25519 covers exact bytes and Go randomises map iteration order. Read the header
comment in `pkg/op/canonical.go` before changing anything in that package.

## License

MIT
