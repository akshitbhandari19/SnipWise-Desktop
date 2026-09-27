//! Notification commands.
//!
//! Capture notifications fire automatically from the watcher; this module
//! exposes a manual `send_notification` the UI can use for explicit actions
//! (e.g. "hotkey rebound").

use tauri::AppHandle;

use crate::error::{SnipError, SnipResult};

/// Fire a manual desktop notification with the given title + body.
#[tauri::command]
pub fn send_notification(app: AppHandle, title: String, body: String) -> SnipResult<()> {
    use tauri_plugin_notification::NotificationExt;
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show().map_err(|e| SnipError::Other(e.to_string()))?;
    Ok(())
}
