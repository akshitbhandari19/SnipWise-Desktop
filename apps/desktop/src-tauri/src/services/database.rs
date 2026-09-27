//! Database service: connection pool + migration runner.
//!
//! Uses `rusqlite` (bundled feature = no system SQLite dependency) behind an
//! `r2d2` pool so commands can grab a connection cheaply. Migrations are
//! embedded `.sql` files tracked by a `_migrations` table — no extra crate.

use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use std::path::Path;

use crate::error::{SnipError, SnipResult};

/// Alias for the pooled connection type used throughout the backend.
pub type DbConn = r2d2::PooledConnection<SqliteConnectionManager>;

/// The bundled first migration. `include_str!` bakes it into the binary.
const MIGRATION_0001: &str = include_str!("../../migrations/0001_init.sql");

/// All migrations in order. Append new tuples here as the schema evolves.
const MIGRATIONS: &[(&str, &str)] = &[("0001_init.sql", MIGRATION_0001)];

/// A wrapped pool stored in Tauri managed state.
pub type DbPool = Pool<SqliteConnectionManager>;

/// Initialize the SQLite database at `db_path`, run migrations, and return
/// a configured pool. Called once at startup from `setup`.
pub fn init_pool(db_path: &Path) -> SnipResult<DbPool> {
    // Make sure the parent dir exists (app-data dir should, but be safe).
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let manager = SqliteConnectionManager::file(db_path);
    let pool = Pool::builder()
        .max_size(8)
        // Build-time init: enable foreign keys + WAL for concurrency.
        .connection_customizer(Box::new(ConnectionCustomizer))
        .build(manager)
        .map_err(|e| SnipError::Pool(e.to_string()))?;

    // Run any pending migrations on a fresh connection.
    {
        let conn = pool
            .get()
            .map_err(|e| SnipError::Pool(e.to_string()))?;
        run_migrations(&conn)?;
    }

    Ok(pool)
}

/// Apply every embedded migration that hasn't run yet, tracked by filename
/// in the `_migrations` table.
fn run_migrations(conn: &DbConn) -> SnipResult<()> {
    // Bookkeeping table.
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS _migrations (
             name TEXT PRIMARY KEY,
             applied_at TEXT NOT NULL
         );",
    )?;

    for (name, sql) in MIGRATIONS {
        let already: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM _migrations WHERE name = ?1",
                rusqlite::params![name],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if already > 0 {
            continue;
        }

        log::info!("applying migration {name}");
        conn.execute_batch(sql)?;
        conn.execute(
            "INSERT INTO _migrations (name, applied_at) VALUES (?1, ?2)",
            rusqlite::params![name, now_iso()],
        )?;
    }
    Ok(())
}

/// Per-connection customizer: enforce foreign keys + WAL journalling.
#[derive(Debug)]
struct ConnectionCustomizer;

impl r2d2::CustomizeConnection<rusqlite::Connection, rusqlite::Error>
    for ConnectionCustomizer
{
    fn on_acquire(
        &self,
        conn: &mut rusqlite::Connection,
    ) -> Result<(), rusqlite::Error> {
        conn.pragma_update(None, "foreign_keys", "ON")?;
        // WAL keeps reads non-blocking even while a snip is being written.
        conn.pragma_update(None, "journal_mode", "WAL")?;
        Ok(())
    }
}

/// Current time as an ISO-8601 string (UTC). Used for created_at/updated_at.
pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339()
}
