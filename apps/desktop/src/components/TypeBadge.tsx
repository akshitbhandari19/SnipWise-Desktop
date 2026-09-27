/**
 * TypeBadge — the small pill that labels a snip's kind.
 *
 * Uses the per-type soft tint + ink from the design system. Designed to sit
 * on the dark canvas without competing with the violet primary CTA.
 */
import { TYPE_CLASSES, TYPE_ICONS } from "./TypeIcon";
import { TYPE_ACCENTS } from "@snipwise/shared-types";
import type { SnipType } from "@snipwise/shared-types";

export function TypeBadge({
  type,
  withLabel = true,
  className = "",
}: {
  type: SnipType;
  withLabel?: boolean;
  className?: string;
}) {
  const Icon = TYPE_ICONS[type];
  const classes = TYPE_CLASSES[type];
  const label = TYPE_ACCENTS[type].label;
  return (
    <span
      className={`badge-pill ${classes.badge} ${className}`}
      title={label}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
      {withLabel && <span>{label}</span>}
    </span>
  );
}