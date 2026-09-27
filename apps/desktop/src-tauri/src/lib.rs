//! Snipwise desktop backend entry point.
//!
//! Wires together everything the app needs at startup:
//!  - the SQLite pool + migrations
//!  - the app-data directory path
//!  - the clipboard watcher background task
//!  - the global hotkey (default Alt+V)
//!  - all Tauri commands
//!
//! This is the single source of truth for the app's runtime graph.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod error;
mod models;
mod services;

use std::sync::Arc;

use commands::{
    clipboard::{copy_text, read_clipboard_text},
    folders::{create_folder, list_folders, rename_folder, trash_folder},
    hotkeys::{rebind_hotkey, ActiveShortcut, set_hotkey},
    notifications::send_notification,
    settings::{get_all_settings, get_setting, set_setting},
    snips::{
        delete_snip_permanent, get_snip, list_snips, restore_snip, trash_snip, update_snip,
    },
    storage::{list_assets_for_snip, read_asset_data_url, save_image_from_data_url},
};
use services::database::init_pool;
use services::window_manager::{hide_popup, show_main, toggle_popup, MAIN_WINDOW, POPUP_WINDOW};
use tauri::Manager;

/// The name of the subdirectory we create under the OS app-data dir.
const DATA_DIR_NAME: &str = "snipwise";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info"))
        // Default format is fine; we never log clipboard content anywhere.
        .format_timestamp_secs()
        .init();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            // --- Resolve the app-data directory (per-OS, user-scoped). ---
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("app_data_dir should resolve")
                .join(DATA_DIR_NAME);
            std::fs::create_dir_all(&data_dir).expect("create app data dir");

            // --- Initialize SQLite + run migrations. ---
            let db_path = data_dir.join("snipwise.db");
            let pool = init_pool(&db_path).expect("init database pool");

            // --- Read the persisted hotkey (default alt+v). ---
            let hotkey = {
                let conn = pool.get().expect("db conn for settings read");
                conn.query_row(
                    "SELECT value FROM settings WHERE key = 'hotkey'",
                    [],
                    |r| r.get::<_, String>(0),
                )
                .unwrap_or_else(|_| "alt+v".to_string())
            };

            // --- Managed state shared with commands. ---
            // (Must be set BEFORE register_hotkey, which reads ActiveShortcut.)
            app.manage(pool.clone());
            app.manage(Arc::new(data_dir.clone()));
            app.manage(ActiveShortcut::new(String::new())); // filled by rebind

            // --- Register the global shortcut -> toggle popup. ---
            // Best-effort: if the OS rejects it (rare), we log + continue so the
            // app still starts; the user can pick another hotkey in Settings.
            if let Err(e) = rebind_hotkey(app.handle(), &hotkey) {
                log::error!("failed to register hotkey {hotkey}: {e}");
            }

            // --- Request notification permission upfront so the first
            //     capture's toast actually shows (Windows can otherwise
            //     silently drop the very first notification). ---
            //     Done in a detached task so it never blocks app boot.
            {
                let app_handle = app.handle().clone();
                tokio::spawn(async move {
                    use tauri_plugin_notification::NotificationExt;
                    let _ = app_handle.notification().request_permission();
                });
            }

            // --- Start the clipboard watcher background task. ---
            services::clipboard_watcher::spawn(
                app.handle().clone(),
                pool,
                Arc::new(data_dir),
            );

            Ok(())
        })
        // ---- Command registrations (the frontend invokes these by name) ----
        .invoke_handler(tauri::generate_handler![
            // snips
            list_snips,
            get_snip,
            update_snip,
            trash_snip,
            restore_snip,
            delete_snip_permanent,
            // folders
            list_folders,
            create_folder,
            rename_folder,
            trash_folder,
            // settings
            get_setting,
            set_setting,
            get_all_settings,
            // clipboard
            copy_text,
            read_clipboard_text,
            // hotkeys
            set_hotkey,
            // notifications
            send_notification,
            // storage / assets
            read_asset_data_url,
            save_image_from_data_url,
            list_assets_for_snip,
            // window helpers (invoked from frontend when needed)
            toggle_popup_command,
            hide_popup_command,
            show_main_command,
        ])
        .on_window_event(|window, event| {
            // When the popup loses focus, auto-hide it (matches Win+V behavior).
            if window.label() == POPUP_WINDOW {
                if let tauri::WindowEvent::Focused(false) = event {
                    let _ = hide_popup(window.app_handle());
                }
            }
            // When the main window is closed, hide instead of exit so the
            // tray/background watcher keeps running. (For MVP we DO exit on
            // main close — revisit when we add a tray icon.)
            let _ = MAIN_WINDOW;
        })
        .run(tauri::generate_context!())
        .expect("error while running Snipwise");
}

/* ------------------------------------------------------------------ *
 * Thin command wrappers around window_manager so the frontend can call
 * them via invoke(). The window_manager functions are also used directly
 * from Rust (hotkey, window event), so we keep them separate from commands.
 * ----------------------------------------------------------------*/

#[tauri::command]
fn toggle_popup_command(app: tauri::AppHandle) -> Result<(), String> {
    toggle_popup(&app).map_err(|e| e.to_string())
}

#[tauri::command]
fn hide_popup_command(app: tauri::AppHandle) -> Result<(), String> {
    hide_popup(&app).map_err(|e| e.to_string())
}

#[tauri::command]
fn show_main_command(app: tauri::AppHandle) -> Result<(), String> {
    show_main(&app).map_err(|e| e.to_string())
}
