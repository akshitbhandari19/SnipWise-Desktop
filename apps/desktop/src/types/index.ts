/**
 * @snipwise/types
 * ----------------------------------------------------------------
 * Frontend types for the desktop app.
 * Mirrors the extension's types for easy component porting.
 * ----------------------------------------------------------------
 */

import type { Snip, SnipType, Folder as SharedFolder } from "@snipwise/shared-types";

/** Clipboard item — mirrors the extension's ClipboardItem interface. */
export interface Clip {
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
  assetPath?: string;
}

export type FilterType = "all" | "text" | "code" | "url" | "color" | "image";

export interface Toast {
  id: string;
  message: string;
  type: "success" | "error" | "info";
  duration?: number;
  image?: string;
  previewUrl?: string;
}

export interface Folder {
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

/**
 * Convert a backend Snip to a frontend Clip.
 */
export function snipToClip(snip: Snip): Clip {
  return {
    id: snip.id,
    type: snip.type,
    content: snip.contentText ?? "",
    timestamp: new Date(snip.createdAt).getTime(),
    pinned: snip.isPinned,
    label: snip.title ?? undefined,
    folderId: snip.folderId ?? undefined,
    metadata: {
      language: undefined,
      wordCount: snip.contentText ? snip.contentText.split(/\s+/).length : undefined,
      imageData: undefined, // loaded lazily
      colorValue: snip.type === "color" ? snip.contentText : undefined,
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