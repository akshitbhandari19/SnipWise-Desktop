//! Snip type detection.
//!
//! Given a clipboard text payload, decide which of the five kinds it is.
//! Detection priority (PRD §10): image -> color -> url -> code -> text.
//! Image is handled by the clipboard watcher (it doesn't pass through here,
//! since an image has no text payload), so this module classifies text only.

/// The five snip kinds, as stored in the `type` column.
pub const KIND_TEXT: &str = "text";
pub const KIND_CODE: &str = "code";
pub const KIND_LINK: &str = "link";
pub const KIND_COLOR: &str = "color";
pub const KIND_IMAGE: &str = "image";

/// Classify a clipboard text payload into a snip kind.
///
/// Order matters: a string that is both a valid URL and valid JSON-ish is
/// classified by whichever rule matches first in the priority chain.
pub fn detect_text_kind(text: &str) -> &'static str {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return KIND_TEXT;
    }

    // 1. Color (very specific patterns, so test early).
    if is_color(trimmed) {
        return KIND_COLOR;
    }

    // 2. URL — must be a real http/https URL on its own (multi-word text is not).
    if is_url(trimmed) {
        return KIND_LINK;
    }

    // 3. Code — structured/programmatic content.
    if is_code(trimmed) {
        return KIND_CODE;
    }

    // 4. Fallback.
    KIND_TEXT
}

/* ------------------------------------------------------------------ *
 * Individual detectors
 * ----------------------------------------------------------------*/

/// True if the string is a recognizable color notation.
fn is_color(s: &str) -> bool {
    let lower = s.to_lowercase();

    // HEX: #rgb | #rrggbb | #rrggbbaa (with or without leading #).
    let hex = lower.trim_start_matches('#');
    let is_hex = matches!(hex.len(), 3 | 6 | 8) && hex.chars().all(|c| c.is_ascii_hexdigit());

    // rgb()/rgba() with numeric channels.
    let is_rgb = lower.starts_with("rgb(") || lower.starts_with("rgba(");

    // hsl()/hsla().
    let is_hsl = lower.starts_with("hsl(") || lower.starts_with("hsla(");

    is_hex || is_rgb || is_hsl
}

/// True if the string is a standalone http/https URL (single token).
fn is_url(s: &str) -> bool {
    if !(s.starts_with("http://") || s.starts_with("https://")) {
        return false;
    }
    // Reject multi-line/multi-word: a real URL won't contain whitespace.
    !s.chars().any(|c| c.is_whitespace())
}

/// Heuristic: does this look like code rather than prose?
fn is_code(s: &str) -> bool {
    // Strong signal: clearly JSON / YAML-ish object structure.
    if looks_like_json(s) {
        return true;
    }

    // Strong signal: contains a common code fence or shebang.
    if s.starts_with("#!") || s.contains("```") || s.starts_with("function ") {
        return true;
    }

    // Language hints: line endings with `;` or `{}` blocks across multiple lines.
    let line_count = s.lines().count();
    let has_semicolons = s.matches(';').count();
    let has_braces = s.matches('{').count() + s.matches('}').count();
    if line_count >= 3 && (has_semicolons >= 2 || has_braces >= 2) {
        return true;
    }

    false
}

/// Quick "could this be JSON" check: starts with `{`/`[` and looks structured.
fn looks_like_json(s: &str) -> bool {
    let t = s.trim_start();
    if !(t.starts_with('{') || t.starts_with('[')) {
        return false;
    }
    // Try to parse it; if it parses, it's definitely code/JSON.
    serde_json::from_str::<serde_json::Value>(s).is_ok()
}
