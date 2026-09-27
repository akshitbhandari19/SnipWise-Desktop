//! Serde models that mirror the SQLite schema.
//!
//! IMPORTANT: every struct uses `rename_all = "camelCase"` so the JSON the
//! frontend receives matches the TypeScript types in `@snipwise/shared-types`
//! field-for-field. Keep these in sync with packages/shared-types/src/index.ts.

use serde::{Deserialize, Serialize};

/// A captured clipboard item (snips table).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Snip {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String, // text | code | link | color | image
    pub title: Option<String>,
    pub content_text: Option<String>,
    pub content_hash: String,
    pub preview: Option<String>,
    pub source_app: Option<String>,
    pub folder_id: Option<String>,
    pub is_pinned: bool,
    pub is_favorite: bool,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

/// A binary asset attached to a snip (snip_assets table).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnipAsset {
    pub id: String,
    pub snip_id: String,
    pub asset_type: String,
    pub local_path: String,
    pub mime_type: Option<String>,
    pub size_bytes: Option<i64>,
    pub width: Option<i64>,
    pub height: Option<i64>,
    pub created_at: String,
}

/// A user-created folder (folders table).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub color: Option<String>,
    pub icon: Option<String>,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

/// A key/value setting row (settings table).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Setting {
    pub key: String,
    pub value: String,
    pub updated_at: String,
}

/// Payload emitted on the `snip://captured` event.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnipCapturedEvent {
    pub snip: Snip,
}

/* ------------------------------------------------------------------
 * Input shapes for write commands
 * ----------------------------------------------------------------*/

/// Payload for creating a folder.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateFolderInput {
    pub name: String,
    pub parent_id: Option<String>,
    pub color: Option<String>,
    pub icon: Option<String>,
}

/// Payload for updating a snip (only the mutable, user-facing fields).
#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSnipInput {
    pub title: Option<String>,
    pub folder_id: Option<Option<String>>, // double-Option to distinguish "unset" from "clear"
    pub is_pinned: Option<bool>,
    pub is_favorite: Option<bool>,
}
