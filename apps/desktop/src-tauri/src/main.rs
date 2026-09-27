// Binary entry point for Tauri. Delegates everything to lib.rs::run().
// This separation lets the app be built as both a binary and a cdylib (for
// the mobile targets Tauri supports).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    snipwise_desktop_lib::run()
}
