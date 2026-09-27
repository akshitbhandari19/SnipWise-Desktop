//! Clipboard commands exposed to the frontend.
//!
//! The watcher captures automatically; these commands let the UI *write*
//! back to the clipboard (e.g. when the user clicks "copy" on an old snip).

use arboard::Clipboard;

use crate::error::SnipResult;

/// Write plain text to the clipboard (used by the "copy" action).
#[tauri::command]
pub fn copy_text(text: String) -> SnipResult<()> {
    let mut cb = Clipboard::new()?;
    cb.set_text(text)?;
    Ok(())
}

/// Read current clipboard text (used by the "capture now" button).
#[tauri::command]
pub fn read_clipboard_text() -> SnipResult<Option<String>> {
    let mut cb = Clipboard::new()?;
    match cb.get_text() {
        Ok(t) if !t.trim().is_empty() => Ok(Some(t)),
        _ => Ok(None),
    }
}
