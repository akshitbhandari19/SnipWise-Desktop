/**
 * Type filter row for the popup.
 * Renders one chip per snip type; clicking toggles the active filter.
 */
import { Check } from "lucide-react";
import type { SnipType } from "@snipwise/shared-types";
import { TYPE_ACCENTS } from "@snipwise/shared-types";
import { TYPE_ICONS } from "@/components/TypeIcon";

const TYPES: SnipType[] = ["text", "code", "link", "color", "image"];

export function TypeFilterRow({
  active,
  onChange,
}: {
  active: string | null;
  onChange: (t: string | null) => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      <FilterChip
        label="All"
        active={active === null}
        onClick={() => onChange(null)}
      />
      {TYPES.map((t) => {
        const Icon = TYPE_ICONS[t];
        const accent = TYPE_ACCENTS[t].color;
        return (
          <FilterChip
            key={t}
            label={TYPE_ACCENTS[t].label}
            icon={<Icon className="h-3.5 w-3.5" style={{ color: accent }} />}
            active={active === t}
            onClick={() => onChange(active === t ? null : t)}
          />
        );
      })}
    </div>
  );
}

function FilterChip({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon?: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button className="chip" data-active={active} onClick={onClick}>
      {icon}
      <span>{label}</span>
      {active && <Check className="h-3 w-3" />}
    </button>
  );
}
