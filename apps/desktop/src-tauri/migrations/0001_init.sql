-- =====================================================================
-- Snipwise initial schema (PRD §6).
-- Applied at first run by services/database.rs::run_migrations.
-- Idempotent-ish: the _migrations table tracks which files have run.
-- =====================================================================

-- folders: user-created containers for organizing snips.
CREATE TABLE IF NOT EXISTS folders (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  parent_id   TEXT,                       -- reserved for nested folders (flat in v1)
  color       TEXT,                       -- hex color, optional
  icon        TEXT,                       -- lucide icon name, optional
  sort_order  INTEGER DEFAULT 0,
  created_at  TEXT NOT NULL,              -- ISO-8601
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,                       -- soft delete (NULL = active)
  FOREIGN KEY (parent_id) REFERENCES folders(id) ON DELETE SET NULL
);

-- snips: every captured clipboard item.
CREATE TABLE IF NOT EXISTS snips (
  id            TEXT PRIMARY KEY,
  type          TEXT NOT NULL,            -- text | code | link | color | image
  title         TEXT,
  content_text  TEXT,                     -- raw captured text (NULL for image-only)
  content_hash  TEXT NOT NULL,            -- dedupe key (sha256 hex)
  preview       TEXT,                     -- short human preview
  source_app    TEXT,                     -- best-effort, nullable
  folder_id     TEXT,
  is_pinned     INTEGER DEFAULT 0,
  is_favorite   INTEGER DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  deleted_at    TEXT,
  FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE SET NULL
);

-- Hot columns for the dashboard's common queries.
CREATE INDEX IF NOT EXISTS idx_snips_created_at  ON snips (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_snips_folder      ON snips (folder_id);
CREATE INDEX IF NOT EXISTS idx_snips_pinned      ON snips (is_pinned);
CREATE INDEX IF NOT EXISTS idx_snips_deleted     ON snips (deleted_at);
CREATE INDEX IF NOT EXISTS idx_snips_hash        ON snips (content_hash);
CREATE INDEX IF NOT EXISTS idx_snips_type        ON snips (type);

-- snip_assets: binary payloads (images today, files later).
CREATE TABLE IF NOT EXISTS snip_assets (
  id          TEXT PRIMARY KEY,
  snip_id     TEXT NOT NULL,
  asset_type  TEXT NOT NULL,              -- "image" (future: "file")
  local_path  TEXT NOT NULL,              -- relative to app-data dir
  mime_type   TEXT,
  size_bytes  INTEGER,
  width       INTEGER,
  height      INTEGER,
  created_at  TEXT NOT NULL,
  FOREIGN KEY (snip_id) REFERENCES snips (id) ON DELETE CASCADE
);

-- conversions: history of conversion outputs (re-runnable from the UI).
CREATE TABLE IF NOT EXISTS conversions (
  id                TEXT PRIMARY KEY,
  snip_id           TEXT NOT NULL,
  conversion_type   TEXT NOT NULL,        -- matches ConversionId from converters pkg
  input_hash        TEXT NOT NULL,
  output_text       TEXT,
  output_asset_path TEXT,
  created_at        TEXT NOT NULL,
  FOREIGN KEY (snip_id) REFERENCES snips (id) ON DELETE CASCADE
);

-- settings: simple key/value store for app preferences.
CREATE TABLE IF NOT EXISTS settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

-- Seed sensible defaults so the app has values before the user opens Settings.
INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES
  ('onboarding_completed', 'false', datetime('now')),
  ('hotkey', 'alt+v', datetime('now')),
  ('notifications_enabled', 'true', datetime('now')),
  ('capture_enabled', 'true', datetime('now')),
  ('theme', 'system', datetime('now')),
  ('sync_provider', 'local', datetime('now'));

-- sync_state: reserved for later. Created now so the schema is stable.
CREATE TABLE IF NOT EXISTS sync_state (
  entity_type   TEXT NOT NULL,
  entity_id     TEXT NOT NULL,
  provider      TEXT NOT NULL,
  remote_id     TEXT,
  sync_status   TEXT NOT NULL,
  last_synced_at TEXT,
  error_message TEXT,
  PRIMARY KEY (entity_type, entity_id, provider)
);
