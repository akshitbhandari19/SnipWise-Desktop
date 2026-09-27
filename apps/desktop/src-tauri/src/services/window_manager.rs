//! Window manager.
//!
//! Owns the multi-window UX:
//!  - the **main** window (onboarding / dashboard / settings)
//!  - the **popup** window (the Win+V-style quick clipboard)
//!
//! The popup is created hidden at startup; the global shortcut toggles its
//! visibility so it feels instant.

use tauri::{AppHandle, Manager, WebviewWindow};

use crate::error::{SnipError, SnipResult};

/// Label constants — must match `tauri.conf.json` window `label` values.
pub const MAIN_WINDOW: &str = "main";
pub const POPUP_WINDOW: &str = "popup";

/// Toggle the popup window: show + focus if hidden, hide if visible.
///
/// When showing, the popup is re-centered on the primary monitor so it
/// always opens where the user expects (like the native Win+V panel).
pub fn toggle_popup(app: &AppHandle) -> SnipResult<()> {
    let Some(window) = app.get_webview_window(POPUP_WINDOW) else {
        return Err(SnipError::NotFound("popup window".into()));
    };

    if window.is_visible().unwrap_or(false) {
        // Hide + drop focus back to whatever the user was doing.
        let _ = window.hide();
    } else {
        position_popup(&window)?;
        window.show().map_err(SnipError::from)?;
        window.set_focus().map_err(SnipError::from)?;
    }
    Ok(())
}

/// Ensure the popup is hidden (used when it loses focus / on Escape).
pub fn hide_popup(app: &AppHandle) -> SnipResult<()> {
    if let Some(window) = app.get_webview_window(POPUP_WINDOW) {
        let _ = window.hide();
    }
    Ok(())
}

/// Open (or focus) the main dashboard window.
pub fn show_main(app: &AppHandle) -> SnipResult<()> {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        window.show().map_err(SnipError::from)?;
        window.set_focus().map_err(SnipError::from)?;
    }
    Ok(())
}

/// Center the popup on the primary monitor and nudge it toward the top so it
/// doesn't obscure what the user just copied.
fn position_popup(window: &WebviewWindow) -> SnipResult<()> {
    use tauri::PhysicalPosition;

    if let Ok(Some(monitor)) = window.current_monitor() {
        let mon_size = monitor.size();
        let mon_pos = monitor.position();
        let win_size = window.outer_size().unwrap_or_default();

        // Horizontal center; vertically bias to upper third.
        let x = mon_pos.x + ((mon_size.width as i64 - win_size.width as i64) / 2) as i32;
        let y = mon_pos.y + ((mon_size.height as i64 / 4) as i32).max(40);

        let _ = window.set_position(PhysicalPosition { x, y });
    }
    Ok(())
}
