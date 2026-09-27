/**
 * Tauri bridge.
 *
 * Thin typed wrappers around `@tauri-apps/api`'s `invoke` so the rest of the
 * React code never calls `invoke` with magic strings. Every command name and
 * argument is typed to match the Rust `#[tauri::command]` signatures.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  Folder,
  Setting,
  Snip,
  SnipAsset,
  SnipCapturedEvent,
} from "@snipwise/shared-types";

/* ------------------------------------------------------------------ *
 * Snips
 * ----------------------------------------------------------------*/

export interface ListSnipsParams {
  folderId?: string | null;
  includeUnfiledOnly?: boolean;
  typeFilter?: string;
  pinnedOnly?: boolean;
  trash?: boolean;
  search?: string;
}

/** List snips with filters (mirrors commands/snips.rs::list_snips). */
export function listSnips(params: ListSnipsParams = {}): Promise<Snip[]> {
  return invoke<Snip[]>("list_snips", {
    folderId: params.folderId ?? null,
    includeUnfiledOnly: params.includeUnfiledOnly ?? false,
    typeFilter: params.typeFilter ?? null,
    pinnedOnly: params.pinnedOnly ?? false,
    trash: params.trash ?? false,
    search: params.search ?? null,
  });
}

export function getSnip(id: string): Promise<Snip | null> {
  return invoke<Snip | null>("get_snip", { id });
}

export interface UpdateSnipInput {
  title?: string;
  folderId?: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
}

export function updateSnip(id: string, input: UpdateSnipInput): Promise<Snip> {
  return invoke<Snip>("update_snip", { id, input });
}

export function trashSnip(id: string): Promise<void> {
  return invoke<void>("trash_snip", { id });
}
export function restoreSnip(id: string): Promise<void> {
  return invoke<void>("restore_snip", { id });
}
export function deleteSnipPermanent(id: string): Promise<void> {
  return invoke<void>("delete_snip_permanent", { id });
}

export function togglePin(id: string): Promise<void> {
  return invoke<void>("toggle_pin", { id });
}

/* ------------------------------------------------------------------ *
 * Folders
 * ----------------------------------------------------------------*/

export function listFolders(): Promise<Folder[]> {
  return invoke<Folder[]>("list_folders");
}

export interface CreateFolderInput {
  name: string;
  parentId?: string | null;
  color?: string | null;
  icon?: string | null;
}

export function createFolder(input: CreateFolderInput): Promise<Folder> {
  return invoke<Folder>("create_folder", { input });
}

export function renameFolder(id: string, name: string): Promise<void> {
  return invoke<void>("rename_folder", { id, name });
}

export function trashFolder(id: string): Promise<void> {
  return invoke<void>("trash_folder", { id });
}

/* ------------------------------------------------------------------ *
 * Settings
 * ----------------------------------------------------------------*/

export function getSetting(key: string): Promise<string | null> {
  return invoke<string | null>("get_setting", { key });
}
export function setSetting(key: string, value: string): Promise<void> {
  return invoke<void>("set_setting", { key, value });
}
export function getAllSettings(): Promise<Record<string, string>> {
  return invoke<Record<string, string>>("get_all_settings");
}

/* ------------------------------------------------------------------ *
 * Clipboard
 * ----------------------------------------------------------------*/

export function copyText(text: string): Promise<void> {
  return invoke<void>("copy_text", { text });
}
export function readClipboardText(): Promise<string | null> {
  return invoke<string | null>("read_clipboard_text");
}

/* ------------------------------------------------------------------ *
 * Hotkeys / notifications / windows
 * ----------------------------------------------------------------*/

export function setHotkey(accelerator: string): Promise<void> {
  return invoke<void>("set_hotkey", { accelerator });
}
export function sendNotification(title: string, body: string): Promise<void> {
  return invoke<void>("send_notification", { title, body });
}
export function togglePopup(): Promise<void> {
  return invoke<void>("toggle_popup_command");
}
export function hidePopup(): Promise<void> {
  return invoke<void>("hide_popup_command");
}
export function showMain(): Promise<void> {
  return invoke<void>("show_main_command");
}
export function openOptionsPage(): Promise<void> {
  return invoke<void>("open_options_page");
}

/* ------------------------------------------------------------------ *
 * Storage / assets
 * ----------------------------------------------------------------*/

/** Read an on-disk asset and return a `data:` URL the webview can render. */
export function readAssetDataUrl(relativePath: string): Promise<string | null> {
  return invoke<string | null>("read_asset_data_url", { relativePath });
}

/** Save an image (data URL) to disk; returns the relative path. */
export function saveImageFromDataUrl(
  dataUrl: string,
  ext: string,
): Promise<string> {
  return invoke<string>("save_image_from_data_url", { dataUrl, ext });
}

export function listAssetsForSnip(snipId: string): Promise<SnipAsset[]> {
  return invoke<SnipAsset[]>("list_assets_for_snip", { snipId });
}

/* ------------------------------------------------------------------ *
 * Events (Rust -> frontend)
 * ----------------------------------------------------------------*/

/**
 * Subscribe to `snip://captured` events emitted by the clipboard watcher.
 * Returns an unsubscribe function (call it in useEffect cleanup).
 */
export function onSnipCaptured(
  cb: (e: SnipCapturedEvent) => void,
): Promise<UnlistenFn> {
  return listen<SnipCapturedEvent>("snip://captured", (event) => {
    cb(event.payload);
  });
}

/** Re-export the Setting type for the settings store. */
export type { Setting };