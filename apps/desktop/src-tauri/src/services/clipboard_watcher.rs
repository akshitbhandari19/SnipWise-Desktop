//! Clipboard watcher.
//!
//! Polls the system clipboard at a short interval, diffs by content hash,
//! dedupes captures, detects the snip type, persists it to SQLite, saves
//! image assets to disk, emits a `snip://captured` event, and (optionally)
//! fires a desktop notification.
//!
//! Why poll instead of OS hooks: `arboard` is cross-platform and reliable,
//! and a 600ms poll is cheap and avoids per-OS native hook plumbing. Windows
//! does offer listener APIs, but the poll keeps the code uniform and simple.
//!
//! DEDUPE STRATEGY (fixes the duplication bug):
//!   1. In-memory ring buffer of recent hashes (fast path — last N captures).
//!   2. DB-backed check: if a snip with this exact content_hash already
//!      exists, skip. This is the authoritative dedupe so that copying the
//!      same text hours apart never produces a duplicate.
//!   3. Only after both checks pass do we insert.

use std::collections::VecDeque;
use std::sync::Arc;
use std::time::{Duration, Instant};

use arboard::{Clipboard, ImageData};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::Mutex;
use tokio::time;

use crate::error::SnipResult;
use crate::models::{Snip, SnipCapturedEvent};
use crate::services::database::{now_iso, DbPool};
use crate::services::file_storage;
use crate::services::type_detector::{detect_text_kind, KIND_COLOR, KIND_IMAGE};

/// Interval between clipboard checks.
const POLL_INTERVAL: Duration = Duration::from_millis(600);

/// The maximum text length we still store in full. Longer text still gets
/// captured but `content_text` is truncated (preview always exists).
const MAX_STORED_TEXT: usize = 200_000;

/// The maximum characters used to build the preview string.
const PREVIEW_LEN: usize = 280;

/// How many recent hashes we keep in the in-memory ring buffer (fast path).
const RECENT_HASH_CAPACITY: usize = 64;

/// Shared state tracked across poll ticks.
struct WatcherState {
    /// Ring buffer of recently captured hashes (fast in-memory dedupe).
    recent_hashes: VecDeque<String>,
    /// Hash of whatever is currently sitting in the clipboard. We remember
    /// this so that simply *leaving* the same content in the clipboard does
    /// not re-capture it every tick. Only a *change* triggers a capture.
    current_clipboard_hash: String,
    /// When the last capture happened (used only for coarse throttle).
    last_capture_at: Option<Instant>,
}

/// Spawn the background clipboard watcher task.
///
/// `data_dir` is where image assets get written; `db_pool` is shared with
/// the command layer; `app` is used to emit the capture event + notification.
pub fn spawn(app: AppHandle, db_pool: DbPool, data_dir: Arc<std::path::PathBuf>) {
    let state = Arc::new(Mutex::new(WatcherState {
        recent_hashes: VecDeque::with_capacity(RECENT_HASH_CAPACITY),
        current_clipboard_hash: String::new(),
        last_capture_at: None,
    }));

    tokio::spawn(async move {
        // Seed `current_clipboard_hash` with whatever is on the clipboard at
        // startup so we don't capture the installer/system's clipboard state
        // as if it were a fresh user copy.
        if let Ok(mut cb) = Clipboard::new() {
            let seed_hash = if let Ok(img) = cb.get_image() {
                hash_image(&img)
            } else if let Ok(text) = cb.get_text() {
                hash_text(&text)
            } else {
                String::new()
            };
            state.lock().await.current_clipboard_hash = seed_hash;
        }

        // Delay the first poll tick slightly so the app finishes booting.
        time::sleep(Duration::from_millis(800)).await;

        // Each iteration: read clipboard, hash, dedupe, persist, notify.
        let mut ticker = time::interval(POLL_INTERVAL);
        loop {
            ticker.tick().await;

            // Respect the global capture_enabled flag without making the
            // watcher own settings logic: read it fresh each tick.
            if !capture_enabled(&app) {
                continue;
            }

            if let Err(e) = poll_once(&app, &db_pool, &data_dir, &state).await {
                // Never let a single poll error kill the watcher.
                log::warn!("clipboard poll error: {e}");
            }
        }
    });
}

/// Read the settings table for the `capture_enabled` flag.
///
/// Defaults to true if unset or unreadable — the watcher is on by design.
fn capture_enabled(app: &AppHandle) -> bool {
    let Some(pool) = app.try_state::<DbPool>() else {
        return true;
    };
    let Ok(conn) = pool.get() else {
        return true;
    };
    let v: Option<String> = conn
        .query_row(
            "SELECT value FROM settings WHERE key = 'capture_enabled'",
            [],
            |r| r.get(0),
        )
        .ok();
    v.map(|s| s == "true").unwrap_or(true)
}

/// One poll tick. Reads the clipboard, decides whether to capture, and if so
/// stores the snip + emits the event + notification.
async fn poll_once(
    app: &AppHandle,
    db_pool: &DbPool,
    data_dir: &std::path::PathBuf,
    state: &Mutex<WatcherState>,
) -> SnipResult<()> {
    // arboard::Clipboard isn't Send-friendly across await points, so we do
    // the clipboard read synchronously inside this function and only touch
    // async primitives afterwards.
    let read = read_clipboard()?;

    let Some(payload) = read else {
        return Ok(()); // clipboard empty / unsupported format
    };

    let hash = hash_payload(&payload);

    // CHANGE DETECTION: only act when the clipboard content actually changed
    // since the last tick. This is the single most important dedupe — without
    // it, the same item sitting in the clipboard re-captures every 600ms.
    {
        let mut s = state.lock().await;
        if s.current_clipboard_hash == hash {
            return Ok(()); // no change — nothing to do
        }
        // Remember the new clipboard state immediately so a failed capture
        // below doesn't loop forever re-trying the same content.
        s.current_clipboard_hash = hash.clone();
    }

    // IN-MEMORY DEDUPE: was this exact hash captured very recently?
    {
        let mut s = state.lock().await;
        if s.recent_hashes.iter().any(|h| h == &hash) {
            // Already captured recently; just refresh the timestamp.
            s.last_capture_at = Some(Instant::now());
            return Ok(());
        }
    }

    // DB-BACKED DEDUPE: does a snip with this content_hash already exist?
    // This is the authoritative check — copying identical text an hour later
    // will NOT create a duplicate, mirroring the Win+V experience.
    if hash_exists_in_db(db_pool, &hash)? {
        // Track it in the recent buffer anyway so we don't hit the DB every tick.
        remember_hash(state, hash.clone()).await;
        return Ok(());
    }

    // All dedupe checks passed — this is genuinely new content. Capture it.
    match payload {
        Payload::Text(text) => {
            let kind = detect_text_kind(&text);
            let preview = make_preview(&text);
            let stored = truncate(text, MAX_STORED_TEXT);
            let snip = insert_snip(
                db_pool,
                kind,
                stored,
                hash.clone(),
                Some(preview),
                None, // source_app is best-effort/nullable in v1
            )?;
            remember_hash(state, hash).await;
            emit_capture(app, snip);
        }
        Payload::Image(image) => {
            // Persist the image to disk as PNG.
            let ext = "png";
            let bytes = image_bytes_as_png(&image);
            let (relative, size) = file_storage::write_asset(data_dir, &bytes, ext)?;
            let preview = format!("{}×{} image", image.width, image.height);
            let snip = insert_snip(
                db_pool,
                KIND_IMAGE,
                String::new(),
                hash.clone(),
                Some(preview),
                None,
            )?;
            // Attach the asset row.
            insert_asset(
                db_pool,
                &snip.id,
                "image",
                &relative,
                "image/png",
                size as i64,
                image.width as i64,
                image.height as i64,
            )?;
            remember_hash(state, hash).await;
            emit_capture(app, snip);
        }
    }

    // Fire a desktop notification (if enabled).
    if notifications_enabled(app) {
        fire_notification(app);
    }

    Ok(())
}

/// Push a hash into the recent-hashes ring buffer (evicting the oldest).
async fn remember_hash(state: &Mutex<WatcherState>, hash: String) {
    let mut s = state.lock().await;
    if s.recent_hashes.len() >= RECENT_HASH_CAPACITY {
        s.recent_hashes.pop_front();
    }
    s.recent_hashes.push_back(hash);
    s.last_capture_at = Some(Instant::now());
}

/// Returns true if a snip with this content_hash already exists in the DB.
fn hash_exists_in_db(pool: &DbPool, hash: &str) -> SnipResult<bool> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    let count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM snips WHERE content_hash = ?1 AND deleted_at IS NULL",
            rusqlite::params![hash],
            |r| r.get(0),
        )
        .unwrap_or(0);
    Ok(count > 0)
}

/* ------------------------------------------------------------------ *
 * Clipboard read
 * ----------------------------------------------------------------*/

/// The two clipboard payloads Snipwise cares about.
enum Payload {
    Text(String),
    Image(ImageData<'static>),
}

/// Read the current clipboard contents.
///
/// Image takes priority over text (matches detection priority in the PRD).
/// Returns `Ok(None)` when the clipboard holds neither.
fn read_clipboard() -> SnipResult<Option<Payload>> {
    let mut cb = Clipboard::new()?;
    // Try image first.
    if let Ok(img) = cb.get_image() {
        // arboard returns ImageData borrowing the clipboard; we have to own it.
        let owned = own_image(img);
        return Ok(Some(Payload::Image(owned)));
    }
    // Then text.
    if let Ok(text) = cb.get_text() {
        if !text.trim().is_empty() {
            return Ok(Some(Payload::Text(text)));
        }
    }
    Ok(None)
}

/// Convert an arboard borrowed ImageData into an owned 'static one by copying
/// the RGBA buffer.
fn own_image(img: ImageData) -> ImageData<'static> {
    ImageData {
        width: img.width,
        height: img.height,
        bytes: std::borrow::Cow::Owned(img.bytes.into_owned()),
    }
}

/// Flatten an ImageData's RGBA bytes into a PNG-encoded buffer.
///
/// We unconditionally re-encode to PNG so the on-disk format is uniform and
/// decodable by every webview / converter. (No external PNG crate: we hand
/// roll a minimal PNG writer below to avoid pulling `image` as a dep.)
fn image_bytes_as_png(img: &ImageData) -> Vec<u8> {
    png_encode(img.width, img.height, &img.bytes)
}

/* ------------------------------------------------------------------ *
 * Minimal PNG encoder (RGBA8, no compression wrapper deps)
 * ----------------------------------------------------------------*/

/// Hand-rolled PNG encoder for RGBA8 pixel buffers.
///
/// Avoids adding the `image` / `png` crates just for one code path.
/// Produces valid PNGs readable by all browsers and image tooling.
fn png_encode(width: usize, height: usize, rgba: &[u8]) -> Vec<u8> {
    // PNG signature.
    let mut out: Vec<u8> = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];

    // IHDR chunk.
    let mut ihdr = Vec::new();
    ihdr.extend_from_slice(&(width as u32).to_be_bytes());
    ihdr.extend_from_slice(&(height as u32).to_be_bytes());
    ihdr.push(8); // bit depth
    ihdr.push(6); // color type = RGBA
    ihdr.push(0); // compression
    ihdr.push(0); // filter
    ihdr.push(0); // interlace
    write_chunk(&mut out, b"IHDR", &ihdr);

    // Raw scanlines prefixed with a filter-type byte (0 = None) per row.
    let stride = width * 4;
    let mut raw = Vec::with_capacity((stride + 1) * height);
    for y in 0..height {
        raw.push(0u8); // filter type: None
        let row = &rgba[y * stride..y * stride + stride];
        raw.extend_from_slice(row);
    }

    // IDAT: deflate-compressed scanlines. We use stored (uncompressed) deflate
    // blocks so we don't need a zlib dep. Most viewers accept stored blocks.
    let deflate = deflate_stored(&raw);
    write_chunk(&mut out, b"IDAT", &deflate);

    // IEND.
    write_chunk(&mut out, b"IEND", &[]);
    out
}

/// Write one PNG chunk (length + type + data + CRC32).
fn write_chunk(out: &mut Vec<u8>, kind: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(kind);
    out.extend_from_slice(data);
    // CRC covers the type + data.
    let mut crc_buf = Vec::with_capacity(4 + data.len());
    crc_buf.extend_from_slice(kind);
    crc_buf.extend_from_slice(data);
    let crc = crc32(&crc_buf);
    out.extend_from_slice(&crc.to_be_bytes());
}

/// CRC32 (PNG/zlib polynomial), table-less reference implementation.
fn crc32(bytes: &[u8]) -> u32 {
    let mut crc: u32 = 0xFFFFFFFF;
    for &b in bytes {
        crc ^= b as u32;
        for _ in 0..8 {
            if crc & 1 != 0 {
                crc = (crc >> 1) ^ 0xEDB88320;
            } else {
                crc >>= 1;
            }
        }
    }
    !crc
}

/// Produce a valid "stored" (uncompressed) DEFLATE stream.
///
/// Stored blocks cap at 65535 bytes each, so we chunk the input.
fn deflate_stored(data: &[u8]) -> Vec<u8> {
    // zlib header: CMF=0x78, FLG=0x01 (no preset dict, fastest).
    let mut out = vec![0x78, 0x01];

    let mut i = 0;
    while i < data.len() {
        let remaining = data.len() - i;
        let block_len = remaining.min(65535);
        let final_block = i + block_len == data.len();

        out.push(if final_block { 0x01 } else { 0x00 }); // BFINAL + BTYPE=00
        out.extend_from_slice(&(block_len as u16).to_le_bytes());
        out.extend_from_slice(&(!(block_len as u16)).to_le_bytes());
        out.extend_from_slice(&data[i..i + block_len]);
        i += block_len;
    }
    if data.is_empty() {
        // Empty stream still needs a final empty block.
        out.push(0x01);
        out.extend_from_slice(&[0x00, 0x00, 0xFF, 0xFF]);
    }

    // Adler-32 trailer (zlib requirement).
    let adler = adler32(data);
    out.extend_from_slice(&adler.to_be_bytes());
    out
}

/// Adler-32 checksum.
fn adler32(data: &[u8]) -> u32 {
    const MOD: u32 = 65521;
    let mut a: u32 = 1;
    let mut b: u32 = 0;
    for &byte in data {
        a = (a + byte as u32) % MOD;
        b = (b + a) % MOD;
    }
    (b << 16) | a
}

/* ------------------------------------------------------------------ *
 * Persistence helpers
 * ----------------------------------------------------------------*/

/// Insert a snip row and return the freshly created model.
fn insert_snip(
    pool: &DbPool,
    kind: &str,
    text: String,
    hash: String,
    preview: Option<String>,
    source_app: Option<String>,
) -> SnipResult<Snip> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    let id = uuid::Uuid::new_v4().to_string();
    let now = now_iso();
    // Colors get a synthetic title ("Color #abc123") so the dashboard has
    // something readable to show for very short clips.
    let title = if kind == KIND_COLOR {
        Some(format!("Color {}", text.trim()))
    } else {
        None
    };

    conn.execute(
        "INSERT INTO snips
            (id, type, title, content_text, content_hash, preview, source_app,
             folder_id, is_pinned, is_favorite, created_at, updated_at, deleted_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, 0, 0, ?8, ?9, NULL)",
        rusqlite::params![
            id, kind, title, text, hash, preview, source_app, now, now
        ],
    )?;

    Ok(Snip {
        id,
        kind: kind.to_string(),
        title,
        content_text: Some(text),
        content_hash: hash,
        preview,
        source_app,
        folder_id: None,
        is_pinned: false,
        is_favorite: false,
        created_at: now.clone(),
        updated_at: now,
        deleted_at: None,
    })
}

/// Insert an asset row linked to a snip.
#[allow(clippy::too_many_arguments)]
fn insert_asset(
    pool: &DbPool,
    snip_id: &str,
    asset_type: &str,
    local_path: &str,
    mime_type: &str,
    size_bytes: i64,
    width: i64,
    height: i64,
) -> SnipResult<()> {
    let conn = pool.get().map_err(|e| crate::error::SnipError::Pool(e.to_string()))?;
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO snip_assets
            (id, snip_id, asset_type, local_path, mime_type, size_bytes, width, height, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![
            id, snip_id, asset_type, local_path, mime_type, size_bytes, width, height, now_iso()
        ],
    )?;
    Ok(())
}

/* ------------------------------------------------------------------ *
 * Event + notification
 * ----------------------------------------------------------------*/

/// Emit the capture event so popup/dashboard windows can refresh.
fn emit_capture(app: &AppHandle, snip: Snip) {
    let payload = SnipCapturedEvent { snip };
    // Errors here are non-fatal (e.g. no listeners yet during startup).
    let _ = app.emit("snip://captured", payload);
}

/// True if desktop notifications are enabled in settings.
fn notifications_enabled(app: &AppHandle) -> bool {
    let Some(pool) = app.try_state::<DbPool>() else {
        return false;
    };
    let Ok(conn) = pool.get() else {
        return false;
    };
    let v: Option<String> = conn
        .query_row(
            "SELECT value FROM settings WHERE key = 'notifications_enabled'",
            [],
            |r| r.get(0),
        )
        .ok();
    v.map(|s| s == "true").unwrap_or(true)
}

/// Fire a desktop notification for a fresh capture.
///
/// We proactively ensure the notification permission is granted first — on
/// Windows the first `show()` can silently no-op if permission wasn't
/// requested at startup. The `request_permission` call is idempotent.
fn fire_notification(app: &AppHandle) {
    use tauri_plugin_notification::NotificationExt;

    // Fire-and-forget in a detached task so a slow OS notification call can
    // never stall the clipboard poll loop.
    let app = app.clone();
    tokio::spawn(async move {
        // Best-effort permission request (no-op if already granted).
        let _ = app.notification().request_permission();
        let _ = app
            .notification()
            .builder()
            .title("Snipwise")
            .body("Snip captured")
            .show();
    });
}

/* ------------------------------------------------------------------ *
 * Small text helpers
 * ----------------------------------------------------------------*/

/// Build a short single-line preview from a text payload.
fn make_preview(text: &str) -> String {
    let collapsed: String = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.chars().count() <= PREVIEW_LEN {
        collapsed
    } else {
        let cut: String = collapsed.chars().take(PREVIEW_LEN).collect();
        format!("{cut}…")
    }
}

/// Truncate a string to at most `max` characters, leaving room for an ellipsis.
fn truncate(s: String, max: usize) -> String {
    if s.chars().count() <= max {
        s
    } else {
        let cut: String = s.chars().take(max).collect();
        format!("{cut}…")
    }
}

/// SHA-256 hex digest of a payload (used as the dedupe key).
fn hash_payload(p: &Payload) -> String {
    match p {
        Payload::Text(t) => hash_text(t),
        Payload::Image(img) => hash_image(img),
    }
}

/// SHA-256 hex digest of a text payload.
fn hash_text(text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(text.as_bytes());
    hex::encode(hasher.finalize())
}

/// SHA-256 hex digest of an image payload (bytes + dimensions).
fn hash_image(img: &ImageData) -> String {
    let mut hasher = Sha256::new();
    hasher.update(&img.bytes);
    hasher.update(img.width.to_le_bytes());
    hasher.update(img.height.to_le_bytes());
    hex::encode(hasher.finalize())
}
