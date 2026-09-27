/**
 * Snip-type icon + accent utilities.
 *
 * Each snip kind (text/code/link/color/image) has:
 *  - a lucide icon (concise, consistent iconography)
 *  - a three-step accent palette (solid / soft tint / readable ink)
 *
 * The accent tokens also exist in Tailwind (`type-*`), but we expose the raw
 * hex here for contexts where Tailwind utilities don't apply (inline styles
 * for QR codes or canvas).
 */
import {
  Code2,
  FileText,
  Image as ImageIcon,
  Link2,
  Palette,
  type LucideIcon,
} from "lucide-react";
import type { SnipType } from "@snipwise/shared-types";

/** The icon component for each snip kind. */
export const TYPE_ICONS: Record<SnipType, LucideIcon> = {
  text: FileText,
  code: Code2,
  link: Link2,
  color: Palette,
  image: ImageIcon,
};

/**
 * Tailwind class fragments per snip kind.
 *
 * `accent`  -> solid type color (icons, rails)
 * `badge`   -> soft tint background + readable ink (TypeBadge, chips)
 */
export const TYPE_CLASSES: Record<
  SnipType,
  { accent: string; badge: string }
> = {
  text: { accent: "text-type-text", badge: "bg-type-text-soft text-type-text-ink" },
  code: { accent: "text-type-code", badge: "bg-type-code-soft text-type-code-ink" },
  link: { accent: "text-type-link", badge: "bg-type-link-soft text-type-link-ink" },
  color: { accent: "text-type-color", badge: "bg-type-color-soft text-type-color-ink" },
  image: { accent: "text-type-image", badge: "bg-type-image-soft text-type-image-ink" },
};

/** Raw accent values for inline styles. */
export const TYPE_ACCENT_VALUES: Record<SnipType, { color: string; soft: string; ink: string }> = {
  text: { color: "#34d399", soft: "rgba(52, 211, 153, 0.14)", ink: "#6ee7b7" },
  code: { color: "#a78bfa", soft: "rgba(167, 139, 250, 0.14)", ink: "#c4b5fd" },
  link: { color: "#60a5fa", soft: "rgba(96, 165, 250, 0.14)", ink: "#93c5fd" },
  color: { color: "#f472b6", soft: "rgba(244, 114, 182, 0.14)", ink: "#f9a8d4" },
  image: { color: "#fbbf24", soft: "rgba(251, 191, 36, 0.14)", ink: "#fcd34d" },
};