//! Storage commands: read/write asset files for image snips + image exports.

use std::path::PathBuf;
use std::sync::Arc;

use tauri::State;

use crate::error::SnipResult;
use crate::services::database::DbPool;
use crate::services::file_storage;

/// Read an asset file (by relative path) and return a `data:` URL.
///
/// The webview can't read files from arbitrary disk paths directly, so we
/// serve asset bytes as a data URL. Used to render image snips in the UI.
#[tauri::command]
pub fn read_asset_data_url(
    data_dir: State<'_, Arc<PathBuf>>,
    relative_path: String,
) -> SnipResult<Option<String>> {
    let bytes = match file_storage::read_asset_bytes(&data_dir, &relative_path) {
        Ok(b) => b,
        Err(_) => return Ok(None),
    };
    let mime = mime_from_ext(&relative_path);
    let b64 = base64_encode(&bytes);
    Ok(Some(format!("data:{mime};base64,{b64}")))
}

/// Write a converted image (data URL) to disk as a new asset.
/// Returns the relative path. Used by image export conversions.
#[tauri::command]
pub fn save_image_from_data_url(
    data_dir: State<'_, Arc<PathBuf>>,
    data_url: String,
    ext: String,
) -> SnipResult<String> {
    // Strip the `data:<mime>;base64,` prefix.
    let comma = data_url
        .find(',')
        .ok_or_else(|| crate::error::SnipError::InvalidInput("malformed data url".into()))?;
    let b64 = &data_url[comma + 1..];
    let bytes = base64_decode(b64)?;
    let (relative, _size) = file_storage::write_asset(&data_dir, &bytes, &ext)?;
    Ok(relative)
}

/// Return the snip asset rows for a given snip (so the UI can load images).
#[tauri::command]
pub fn list_assets_for_snip(
    pool: State<'_, DbPool>,
    snip_id: String,
) -> SnipResult<Vec<crate::models::SnipAsset>> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    let mut stmt = conn.prepare(
        "SELECT id, snip_id, asset_type, local_path, mime_type, size_bytes, width, height, created_at
         FROM snip_assets WHERE snip_id = ?1",
    )?;
    let rows = stmt.query_map(rusqlite::params![snip_id], |r| {
        Ok(crate::models::SnipAsset {
            id: r.get(0)?,
            snip_id: r.get(1)?,
            asset_type: r.get(2)?,
            local_path: r.get(3)?,
            mime_type: r.get(4)?,
            size_bytes: r.get(5)?,
            width: r.get(6)?,
            height: r.get(7)?,
            created_at: r.get(8)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

/* ---- small helpers ---- */

/// Pick a MIME type from the asset's file extension.
fn mime_from_ext(path: &str) -> &'static str {
    let lower = path.to_lowercase();
    if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        "image/jpeg"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else if lower.ends_with(".gif") {
        "image/gif"
    } else {
        "application/octet-stream"
    }
}

/// Standard base64 encode (URL-safe not needed for data URLs).
fn base64_encode(bytes: &[u8]) -> String {
    use base64::{engine::general_purpose::STANDARD, Engine};
    STANDARD.encode(bytes)
}

/// Standard base64 decode.
fn base64_decode(s: &str) -> SnipResult<Vec<u8>> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    STANDARD
        .decode(s)
        .map_err(|e| crate::error::SnipError::InvalidInput(format!("base64 decode: {e}")))
}
