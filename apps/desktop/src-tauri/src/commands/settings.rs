//! Settings commands (key/value store).

use tauri::State;

use crate::error::{SnipError, SnipResult};
use crate::services::database::{now_iso, DbPool};

/// Get a single setting by key. Returns None if unset.
#[tauri::command]
pub fn get_setting(pool: State<'_, DbPool>, key: String) -> SnipResult<Option<String>> {
    let conn = pool.get().map_err(|e| SnipError::Pool(e.to_string()))?;
    let v = conn
        .query_row(
            "SELECT value FROM settings WHERE key = ?1",
            rusqlite::params![key],
            |r| r.get::<_, String>(0),
        )
        .ok();
    Ok(v)
}

/// Upsert a setting (insert or update).
#[tauri::command]
pub fn set_setting(pool: State<'_, DbPool>, key: String, value: String) -> SnipResult<()> {
    let conn = pool.get().map_err(|e| SnipError::Pool(e.to_string()))?;
    conn.execute(
        "INSERT INTO settings (key, value, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        rusqlite::params![key, value, now_iso()],
    )?;
    Ok(())
}

/// Get every setting as a { key: value } map (used to hydrate the UI).
#[tauri::command]
pub fn get_all_settings(pool: State<'_, DbPool>) -> SnipResult<std::collections::HashMap<String, String>> {
    let conn = pool.get().map_err(|e| SnipError::Pool(e.to_string()))?;
    let mut stmt = conn.prepare("SELECT key, value FROM settings")?;
    let rows = stmt.query_map([], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
    })?;
    let mut out = std::collections::HashMap::new();
    for r in rows {
        let (k, v) = r?;
        out.insert(k, v);
    }
    Ok(out)
}
