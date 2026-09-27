//! File storage service.
//!
//! Owns the on-disk layout for binary assets (images today, files later)
//! inside the OS app-data directory. Layout:
//!
//!   <app_data>/snipwise/
//!   ├── snipwise.db
//!   └── snip_assets/
//!       └── <uuid>.png
//!
//! All paths returned to the frontend are RELATIVE to the app-data dir so
//! they remain portable (and so we never leak absolute OS paths in sync).

use std::path::{Path, PathBuf};

use crate::error::{SnipError, SnipResult};

/// The subdirectory under app-data where image/file assets are written.
pub const ASSETS_DIR: &str = "snip_assets";

/// Ensure the asset directory exists under `data_dir` and return its path.
pub fn ensure_assets_dir(data_dir: &Path) -> SnipResult<PathBuf> {
    let dir = data_dir.join(ASSETS_DIR);
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}

/// Persist raw bytes as a new asset file and return (relative_path, size).
///
/// `ext` should already be without a dot (e.g. "png").
pub fn write_asset(
    data_dir: &Path,
    bytes: &[u8],
    ext: &str,
) -> SnipResult<(String, u64)> {
    let dir = ensure_assets_dir(data_dir)?;
    let id = uuid::Uuid::new_v4();
    let filename = format!("{id}.{ext}");
    let path = dir.join(&filename);

    std::fs::write(&path, bytes)?;

    // Store a forward-slash relative path so it's portable across OSes.
    let relative = format!("{ASSETS_DIR}/{filename}");
    Ok((relative, bytes.len() as u64))
}

/// Resolve a stored relative asset path to an absolute filesystem path.
///
/// Returns an error if the path tries to escape the assets dir (defends
/// against any malformed stored value).
pub fn resolve_asset(data_dir: &Path, relative: &str) -> SnipResult<PathBuf> {
    let path = data_dir.join(relative);
    // Canonicalize and confirm it lives under the assets dir.
    let canon = path.canonicalize().map_err(|e| {
        SnipError::InvalidInput(format!("asset path invalid: {e}"))
    })?;
    let assets_root = data_dir.join(ASSETS_DIR);
    if !canon.starts_with(&assets_root) {
        return Err(SnipError::InvalidInput(
            "asset path escapes assets dir".into(),
        ));
    }
    Ok(canon)
}

/// Delete an asset file by its relative path (best-effort: ignores missing).
pub fn delete_asset(data_dir: &Path, relative: &str) -> SnipResult<()> {
    if let Ok(path) = resolve_asset(data_dir, relative) {
        let _ = std::fs::remove_file(path);
    }
    Ok(())
}

/// Read an asset file as bytes (used to serve images to the webview).
pub fn read_asset_bytes(data_dir: &Path, relative: &str) -> SnipResult<Vec<u8>> {
    let path = resolve_asset(data_dir, relative)?;
    Ok(std::fs::read(path)?)
}
