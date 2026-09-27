/**
 * @snipwise/shared-types
 * ----------------------------------------------------------------
 * Shared TypeScript domain types for Snipwise desktop app.
 * Mirrors the extension's types but adapted for Tauri backend.
 * ----------------------------------------------------------------
 */

/* ============================================================
 * Snip types
 * ========================================================== */

/** The five content kinds Snipwise can capture. */
export type SnipType = "text" | "code" | "link" | "color" | "image";

/** A single captured clipboard item. Mirrors the `snips` SQLite table. */
export interface Snip {
  id: string;
  type: SnipType;
  title: string | null;
  /** The raw captured text payload (empty for image-only snips). */
  contentText: string | null;
  /** Stable hash of the payload, used for dedupe (skip if seen in last 5s). */
  contentHash: string;
  /** Short human preview shown on the card. */
  preview: string | null;
  /** Best-effort source application name (nullable — not always detectable). */
  sourceApp: string | null;
  folderId: string | null;
  isPinned: boolean;
  isFavorite: boolean;
  /** ISO-8601 timestamp string. */
  createdAt: string;
  updatedAt: string;
  /** Soft-delete marker (null = active). Trash lists non-null. */
  deletedAt: string | null;
}

/** A binary asset attached to a snip — currently images, later files. */
export interface SnipAsset {
  id: string;
  snipId: string;
  /** e.g. "image" (future: "file"). */
  assetType: string;
  /** Path inside the OS app-data dir, e.g. `snip_assets/<uuid>.png`. */
  localPath: string;
  mimeType: string | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  createdAt: string;
}

/** A recorded conversion output (history). Mirrors the `conversions` SQLite table. */
export interface Conversion {
  id: string;
  snipId: string;
  conversionType: string;
  inputHash: string;
  outputText: string | null;
  outputAssetPath: string | null;
  createdAt: string;
}

/* ============================================================
 * Folders
 * ========================================================== */

/** A user-created folder for organizing snips. */
export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  /** Hex color string, optional. */
  color: string | null;
  /** lucide icon name, optional. */
  icon: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/* ============================================================
 * Settings
 * ========================================================== */

/** Known setting keys stored in the `settings` table (key/value, both strings). */
export type SettingKey =
  | "onboarding_completed" // "true" once the user finishes onboarding
  | "hotkey" // e.g. "alt+v", "ctrl+shift+v", "ctrl+alt+v", "win+v"
  | "notifications_enabled" // "true" / "false"
  | "capture_enabled" // "true" / "false" (clipboard watcher on/off)
  | "theme" // "system" | "light" | "dark" (reserved; UI is dark-first for now)
  | "sync_provider"; // "local" (only value supported in MVP)

/** A raw key/value setting row. */
export interface Setting {
  key: string;
  value: string;
  updatedAt: string;
}

/* ============================================================
 * Capture events (Rust -> frontend via Tauri events)
 * ========================================================== */

/** Payload emitted on the `snip://captured` event whenever the clipboard watcher saves a new snip. */
export interface SnipCapturedEvent {
  snip: Snip;
}

/* ============================================================
 * UI-only helpers: per-type accent identity
 * ============================================================
 * Each snip type has a dedicated color identity. These constants
 * drive type badges, card accent rails, and filter chips in the UI.
 * The actual color tokens also live in the Tailwind `@theme` (`type-*`),
 * but having the raw hex here lets non-Tailwind contexts (e.g. inline styles
 * for QR codes or canvas) reuse the exact brand values.
 * ========================================================== */

export interface TypeAccent {
  /** Primary accent hex. */
  color: string;
  /** Soft tint background (≈10% alpha over canvas) for badges/chips. */
  soft: string;
  /** Readable text color to place on top of `soft`. */
  ink: string;
  /** Human label, e.g. "Text". */
  label: string;
}

/** The type -> accent map. Tuned to sit on the dark canvas without fighting the violet primary CTA. */
export const TYPE_ACCENTS: Record<SnipType, TypeAccent> = {
  text: {
    color: "#34d399",
    soft: "rgba(52, 211, 153, 0.14)",
    ink: "#6ee7b7",
    label: "Text",
  },
  code: {
    color: "#a78bfa",
    soft: "rgba(167, 139, 250, 0.14)",
    ink: "#c4b5fd",
    label: "Code",
  },
  link: {
    color: "#60a5fa",
    soft: "rgba(96, 165, 250, 0.14)",
    ink: "#93c5fd",
    label: "Link",
  },
  color: {
    color: "#f472b6",
    soft: "rgba(244, 114, 182, 0.14)",
    ink: "#f9a8d4",
    label: "Color",
  },
  image: {
    color: "#fbbf24",
    soft: "rgba(251, 191, 36, 0.14)",
    ink: "#fcd34d",
    label: "Image",
  },
};

/* ============================================================
 * Extension-compatible types (for UI components ported from extension)
 * ========================================================== */

export type FilterType = "all" | "text" | "code" | "link" | "color" | "image";

export interface ClipboardItem {
  id: string;
  type: SnipType;
  content: string;
  timestamp: number;
  pinned: boolean;
  label?: string;
  folderId?: string;
  metadata?: {
    language?: string;
    wordCount?: number;
    imageData?: string;
    colorValue?: string;
    domain?: string;
    imageHash?: string;
  };
  useCount?: number;
  lastUsed?: number;
}

export interface Toast {
  id: string;
  message: string;
  type: "success" | "error" | "info";
  duration?: number;
  image?: string;
  previewUrl?: string;
}

/** Extension-compatible Folder type (uses optional strings instead of null) */
export interface ClipboardFolder {
  id: string;
  name: string;
  color?: string;
  icon?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  maxItems: number;
  autoDeleteDays: number;
  privacyMode: boolean;
  blacklistedUrls: string[];
  compactView: boolean;
  animationsEnabled: boolean;
}

export const defaultSettings: Settings = {
  maxItems: 500,
  autoDeleteDays: 30,
  privacyMode: false,
  blacklistedUrls: [],
  compactView: false,
  animationsEnabled: true,
};

/* ============================================================
 * Type conversion helpers
 * ========================================================== */

export function snipToClip(snip: Snip): ClipboardItem {
  return {
    id: snip.id,
    type: snip.type,
    content: snip.contentText ?? "",
    timestamp: new Date(snip.createdAt).getTime(),
    pinned: snip.isPinned,
    label: snip.title ?? undefined,
    folderId: snip.folderId ? snip.folderId : undefined,
    metadata: {
      language: undefined,
      wordCount: snip.contentText ? snip.contentText.split(/\s+/).length : undefined,
      imageData: undefined, // loaded lazily
      colorValue: snip.type === "color" ? snip.contentText ?? undefined : undefined,
      domain: snip.type === "link" ? extractDomain(snip.contentText ?? "") : undefined,
    },
    useCount: 0,
    lastUsed: undefined,
  };
}

function extractDomain(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}