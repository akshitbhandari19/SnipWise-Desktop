//! Hotkey commands.
//!
//! The actual global shortcut is registered by `app.rs` (using the
//! tauri-plugin-global-shortcut). These commands let the frontend rebind
//! the hotkey at runtime by updating settings + re-registering.

use std::sync::Mutex;

use tauri::{AppHandle, State, Manager};
use tauri_plugin_global_shortcut::GlobalShortcutExt;

use crate::error::{SnipError, SnipResult};
use crate::services::database::DbPool;
use crate::services::window_manager::toggle_popup;

/// The currently registered shortcut accelerator string (e.g. "alt+v").
/// Stored in Mutex so rebinds don't race.
pub type ActiveShortcut = Mutex<String>;

/// Re-register the global shortcut.
///
/// 1. Unregister the previous accelerator (if any).
/// 2. Persist the new value to settings.
/// 3. Register the new accelerator to toggle the popup.
pub fn rebind_hotkey(app: &AppHandle, accelerator: &str) -> SnipResult<()> {
    // Validate before applying.
    validate_accelerator(accelerator)?;

    // Unregister whatever is currently active.
    let prev = app.try_state::<ActiveShortcut>();
    if let Some(prev) = prev {
        let p = prev.lock().map_err(|_| SnipError::Other("mutex poisoned".into()))?;
        if !p.is_empty() {
            let _ = app.global_shortcut().unregister(p.as_str());
        }
    }

    app.global_shortcut()
        .on_shortcut(accelerator, move |app, _shortcut, event| {
            if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                let _ = toggle_popup(app);
            }
        })
        .map_err(|e| SnipError::Other(format!("register shortcut: {e}")))?;

    // Remember it for the next rebind.
    if let Some(active) = app.try_state::<ActiveShortcut>() {
        let mut a = active.lock().map_err(|_| SnipError::Other("mutex poisoned".into()))?;
        *a = accelerator.to_string();
    }

    // Persist to settings so it survives restart.
    if let Some(pool) = app.try_state::<DbPool>() {
        if let Ok(conn) = pool.get() {
            let _ = conn.execute(
                "INSERT INTO settings (key, value, updated_at)
                 VALUES ('hotkey', ?1, datetime('now'))
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                rusqlite::params![accelerator],
            );
        }
    }
    Ok(())
}

/// Frontend-facing command: rebind the hotkey and persist the choice.
#[tauri::command]
pub fn set_hotkey(app: AppHandle, accelerator: String) -> SnipResult<()> {
    rebind_hotkey(&app, &accelerator)
}

/// Validate that an accelerator string looks plausible.
///
/// We don't try to be exhaustive — Tauri will reject truly invalid combos at
/// register time — but we catch obviously bad input early with a clear msg.
fn validate_accelerator(s: &str) -> SnipResult<()> {
    let lower = s.to_lowercase();
    if lower.is_empty() {
        return Err(SnipError::InvalidInput("empty accelerator".into()));
    }
    // Must contain at least one modifier + one key, or be a function key.
    let has_modifier =
        lower.contains("ctrl") || lower.contains("alt") || lower.contains("super");
    let last = lower.split('+').last().unwrap_or("");
    let is_function_key = last.starts_with('f') && last.len() <= 3;
    if !has_modifier && !is_function_key {
        return Err(SnipError::InvalidInput(format!(
            "hotkey must include a modifier (ctrl/alt/super): \"{s}\""
        )));
    }
    Ok(())
}
