//! Folder commands.

use tauri::State;

use crate::error::SnipResult;
use crate::models::{CreateFolderInput, Folder};
use crate::services::database::{now_iso, DbPool};

/// List all active (non-deleted) folders, ordered by sort_order then name.
#[tauri::command]
pub fn list_folders(pool: State<'_, DbPool>) -> SnipResult<Vec<Folder>> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    let mut stmt = conn.prepare(
        "SELECT id, name, parent_id, color, icon, sort_order, created_at, updated_at, deleted_at
         FROM folders
         WHERE deleted_at IS NULL
         ORDER BY sort_order ASC, name ASC",
    )?;
    let rows = stmt.query_map([], map_folder_row)?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

/// Create a new folder.
#[tauri::command]
pub fn create_folder(pool: State<'_, DbPool>, input: CreateFolderInput) -> SnipResult<Folder> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    let id = uuid::Uuid::new_v4().to_string();
    let now = now_iso();
    conn.execute(
        "INSERT INTO folders (id, name, parent_id, color, icon, sort_order, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?6)",
        rusqlite::params![id, input.name, input.parent_id, input.color, input.icon, now],
    )?;
    Ok(Folder {
        id,
        name: input.name,
        parent_id: input.parent_id,
        color: input.color,
        icon: input.icon,
        sort_order: 0,
        created_at: now.clone(),
        updated_at: now,
        deleted_at: None,
    })
}

/// Rename a folder.
#[tauri::command]
pub fn rename_folder(pool: State<'_, DbPool>, id: String, name: String) -> SnipResult<()> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    conn.execute(
        "UPDATE folders SET name = ?1, updated_at = ?2 WHERE id = ?3",
        rusqlite::params![name, now_iso(), id],
    )?;
    Ok(())
}

/// Soft-delete a folder. Snips inside keep their folder_id (shown as unfiled).
#[tauri::command]
pub fn trash_folder(pool: State<'_, DbPool>, id: String) -> SnipResult<()> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    conn.execute(
        "UPDATE folders SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
        rusqlite::params![now_iso(), id],
    )?;
    Ok(())
}

fn map_folder_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Folder> {
    Ok(Folder {
        id: row.get("id")?,
        name: row.get("name")?,
        parent_id: row.get("parent_id")?,
        color: row.get("color")?,
        icon: row.get("icon")?,
        sort_order: row.get("sort_order")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: row.get("deleted_at")?,
    })
}
