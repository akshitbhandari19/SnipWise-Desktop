//! Error type for the Snipwise backend.
//!
//! Every fallible command returns `Result<T, String>` to the frontend so the
//! UI gets a readable message. This `SnipError` is the internal typed error
//! that converts to that string via `IntoResponse`.

use thiserror::Error;

#[derive(Debug, Error)]
pub enum SnipError {
    #[error("database error: {0}")]
    Db(#[from] rusqlite::Error),

    #[error("database pool error: {0}")]
    Pool(String),

    #[error("io error: {0}")]
    Io(#[from] std::io::Error),

    #[error("clipboard error: {0}")]
    Clipboard(#[from] arboard::Error),

    #[error("serialization error: {0}")]
    Serde(#[from] serde_json::Error),

    #[error("not found: {0}")]
    NotFound(String),

    #[error("invalid input: {0}")]
    InvalidInput(String),

    #[error("tauri error: {0}")]
    Tauri(#[from] tauri::Error),

    #[error("{0}")]
    Other(String),
}

/// Convert any SnipError into a plain string the frontend can show.
impl From<SnipError> for String {
    fn from(e: SnipError) -> String {
        e.to_string()
    }
}

impl serde::Serialize for SnipError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::ser::Serializer,
    {
        serializer.serialize_str(self.to_string().as_ref())
    }
}

/// Convenience alias used by every command.
pub type SnipResult<T> = Result<T, SnipError>;
