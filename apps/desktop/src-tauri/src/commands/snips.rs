//! Snip commands (the IPC bridge between React and the DB).
//!
//! Every `#[tauri::command]` here is exposed to the frontend via
//! `invoke("command_name", args)`. Returns `Result<T, String>` so the UI
//! receives readable error messages.

use std::path::PathBuf;

use tauri::State;

use crate::error::SnipResult;
use crate::models::{Snip, UpdateSnipInput};
use crate::services::database::{now_iso, DbPool};

/// List snips with optional filters.
///
/// - `folder_id`: when Some, restrict to that folder; when None with
///   `include_unfiled_only=true`, restrict to unfiled snips.
/// - `type_filter`: restrict to a single snip kind.
/// - `pinned_only`: only pinned snips.
/// - `trash`: include soft-deleted snips only (for the Trash view).
#[tauri::command]
pub fn list_snips(
    pool: State<'_, DbPool>,
    folder_id: Option<String>,
    include_unfiled_only: Option<bool>,
    type_filter: Option<String>,
    pinned_only: Option<bool>,
    trash: Option<bool>,
    search: Option<String>,
) -> SnipResult<Vec<Snip>> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;

    // Build the query dynamically. We use a Vec of (sql fragment, param) and
    // a 1-based placeholder index so the WHERE clause composes safely.
    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

    if trash.unwrap_or(false) {
        where_clauses.push("deleted_at IS NOT NULL".to_string());
    } else {
        where_clauses.push("deleted_at IS NULL".to_string());
        if let Some(fid) = folder_id {
            where_clauses.push(format!("folder_id = ?{}", params.len() + 1));
            params.push(Box::new(fid));
        } else if include_unfiled_only.unwrap_or(false) {
            where_clauses.push("folder_id IS NULL".to_string());
        }
        if let Some(t) = type_filter {
            where_clauses.push(format!("type = ?{}", params.len() + 1));
            params.push(Box::new(t));
        }
        if pinned_only.unwrap_or(false) {
            where_clauses.push("is_pinned = 1".to_string());
        }
        if let Some(q) = search {
            where_clauses.push(format!(
                "(content_text LIKE ?{} OR preview LIKE ?{} OR title LIKE ?{})",
                params.len() + 1,
                params.len() + 2,
                params.len() + 3
            ));
            let like = format!("%{q}%");
            params.push(Box::new(like.clone()));
            params.push(Box::new(like.clone()));
            params.push(Box::new(like));
        }
    }

    let sql = format!(
        "SELECT id, type, title, content_text, content_hash, preview, source_app,
                folder_id, is_pinned, is_favorite, created_at, updated_at, deleted_at
         FROM snips
         WHERE {}
         ORDER BY is_pinned DESC, created_at DESC",
        where_clauses.join(" AND ")
    );

    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_ref.as_slice(), map_snip_row)?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

/// Fetch a single snip by id (used by the conversion panel + detail views).
#[tauri::command]
pub fn get_snip(pool: State<'_, DbPool>, id: String) -> SnipResult<Option<Snip>> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    let mut stmt = conn.prepare(
        "SELECT id, type, title, content_text, content_hash, preview, source_app,
                folder_id, is_pinned, is_favorite, created_at, updated_at, deleted_at
         FROM snips WHERE id = ?1",
    )?;
    let mut rows = stmt.query_map(rusqlite::params![id], map_snip_row)?;
    Ok(rows.next().transpose()?)
}

/// Update mutable fields on a snip (title / folder / pinned / favorite).
#[tauri::command]
pub fn update_snip(
    pool: State<'_, DbPool>,
    id: String,
    input: UpdateSnipInput,
) -> SnipResult<Snip> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    let now = now_iso();

    // Build a targeted UPDATE so we only touch fields the caller supplied.
    let mut sets: Vec<&str> = Vec::new();
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    if let Some(t) = input.title {
        sets.push("title = ?");
        params.push(Box::new(t));
    }
    if let Some(fid) = input.folder_id {
        sets.push("folder_id = ?");
        params.push(Box::new(fid)); // Option<Option<String>> -> None clears
    }
    if let Some(p) = input.is_pinned {
        sets.push("is_pinned = ?");
        params.push(Box::new(p));
    }
    if let Some(f) = input.is_favorite {
        sets.push("is_favorite = ?");
        params.push(Box::new(f));
    }
    if sets.is_empty() {
        // Nothing to update — just return the current row.
        return crate::commands::snips::get_snip(pool, id.clone())?.ok_or_else(|| {
            crate::error::SnipError::NotFound(format!("snip {id}"))
        });
    }
    sets.push("updated_at = ?");
    params.push(Box::new(now.clone()));
    params.push(Box::new(id.clone()));

    let sql = format!("UPDATE snips SET {} WHERE id = ?", sets.join(", "));
    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let changed = conn.execute(&sql, params_ref.as_slice())?;
    if changed == 0 {
        return Err(crate::error::SnipError::NotFound(format!("snip {id}")));
    }
    drop(conn);
    crate::commands::snips::get_snip(pool, id.clone())?.ok_or_else(|| {
        crate::error::SnipError::NotFound(format!("snip {id}"))
    })
}

/// Soft-delete a snip (moves it to Trash). Hard delete is a separate command.
#[tauri::command]
pub fn trash_snip(pool: State<'_, DbPool>, id: String) -> SnipResult<()> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    conn.execute(
        "UPDATE snips SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
        rusqlite::params![now_iso(), id],
    )?;
    Ok(())
}

/// Restore a snip from the Trash.
#[tauri::command]
pub fn restore_snip(pool: State<'_, DbPool>, id: String) -> SnipResult<()> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    conn.execute(
        "UPDATE snips SET deleted_at = NULL, updated_at = ?1 WHERE id = ?2",
        rusqlite::params![now_iso(), id],
    )?;
    Ok(())
}

/// Permanently delete a snip and its assets.
#[tauri::command]
pub fn delete_snip_permanent(
    pool: State<'_, DbPool>,
    data_dir: State<'_, std::sync::Arc<PathBuf>>,
    id: String,
) -> SnipResult<()> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    // Best-effort: remove any linked asset files from disk.
    let mut stmt = conn.prepare("SELECT local_path FROM snip_assets WHERE snip_id = ?1")?;
    let paths: Vec<String> = stmt
        .query_map(rusqlite::params![id], |r| r.get::<_, String>(0))?
        .filter_map(|r| r.ok())
        .collect();
    drop(stmt);
    for p in paths {
        let _ = crate::services::file_storage::delete_asset(&data_dir, &p);
    }
    conn.execute("DELETE FROM snips WHERE id = ?1", rusqlite::params![id])?;
    Ok(())
}

/// Map a SELECT row into a Snip model (DRY across list/get).
pub(crate) fn map_snip_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Snip> {
    Ok(Snip {
        id: row.get("id")?,
        kind: row.get("type")?,
        title: row.get("title")?,
        content_text: row.get("content_text")?,
        content_hash: row.get("content_hash")?,
        preview: row.get("preview")?,
        source_app: row.get("source_app")?,
        folder_id: row.get("folder_id")?,
        is_pinned: row.get::<_, i64>("is_pinned")? != 0,
        is_favorite: row.get::<_, i64>("is_favorite")? != 0,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: row.get("deleted_at")?,
    })
}
