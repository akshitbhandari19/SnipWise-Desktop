/**
 * Hotkey setup step — pick a global shortcut for the popup.
 *
 * Default: Alt+V (safe, never conflicts with Windows built-ins).
 * Options: Ctrl+Shift+V, Ctrl+Alt+V, custom, or try replacing Win+V.
 *
 * PRD §4.2: "The first stable release should default to Alt+V because Win+V
 * can conflict with Windows Clipboard History."
 */
import { useState } from "react";
import { Check, ArrowLeft, AlertTriangle } from "lucide-react";
import { Button } from "@/components/Button";
import * as bridge from "@/bridge";
import { useSettingsStore } from "@/stores/settings";

/** Predefined hotkey options shown as radio-like cards. */
const HOTKEY_OPTIONS = [
  { accelerator: "alt+v", label: "Alt + V", recommended: true },
  { accelerator: "ctrl+shift+v", label: "Ctrl + Shift + V", recommended: false },
  { accelerator: "ctrl+alt+v", label: "Ctrl + Alt + V", recommended: false },
] as const;

interface HotkeyStepProps {
  onBack: () => void;
  onDone: () => void;
}

export function HotkeyStep({ onBack, onDone }: HotkeyStepProps) {
  const { set, values } = useSettingsStore();
  const [selected, setSelected] = useState<string>(
    values["hotkey"] ?? "alt+v",
  );
  const [custom, setCustom] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [status, setStatus] = useState<"idle" | "applying" | "error" | "ok">(
    "idle",
  );

  const handleSelect = (accel: string) => {
    setSelected(accel);
    setShowCustom(false);
    setStatus("idle");
  };

  const handleDone = async () => {
    const accel = showCustom ? custom.trim().toLowerCase() : selected;
    if (!accel) return;
    setStatus("applying");
    try {
      // Register the shortcut on the Rust side (persists to DB).
      await bridge.setHotkey(accel);
      setStatus("ok");
      onDone();
    } catch {
      setStatus("error");
    }
  };

  return (
    <div>
      <h2 className="mb-4 font-display text-2xl text-ink">
        Choose your hotkey
      </h2>
      <p className="mb-6 text-[15px] text-body">
        Pick the shortcut that opens the Snipwise popup. You can always change
        this later in Settings.
      </p>

      {/* Predefined options */}
      <div className="space-y-2">
        {HOTKEY_OPTIONS.map((opt) => (
          <OptionCard
            key={opt.accelerator}
            label={opt.label}
            recommended={opt.recommended}
            active={selected === opt.accelerator && !showCustom}
            onClick={() => handleSelect(opt.accelerator)}
          />
        ))}

        {/* Custom hotkey */}
        <OptionCard
          label="Custom"
          active={showCustom}
          onClick={() => setShowCustom(true)}
        />
      </div>

      {/* Custom input (shown when "Custom" is selected) */}
      {showCustom && (
        <input
          autoFocus
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="e.g. ctrl+shift+s"
          className="input mt-3"
          onKeyDown={(e) => {
            if (e.key === "Enter") void handleDone();
          }}
        />
      )}

      {/* Win+V warning */}
      {selected === "win+v" && (
        <div className="mt-3 flex items-start gap-2 rounded-md bg-warning/10 p-3 text-[13px] text-body">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span>
            <strong>Win+V may conflict with Windows Clipboard History.</strong>{" "}
            If it doesn't work, Snipwise will fall back to Alt+V.
          </span>
        </div>
      )}

      {/* Status message */}
      {status === "error" && (
        <p className="mt-3 text-[13px] text-error">
          Could not register that shortcut. Try a different combination.
        </p>
      )}

      {/* Actions */}
      <div className="mt-8 flex items-center justify-between">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Button onClick={() => void handleDone()} disabled={status === "applying"}>
          {status === "applying" ? "Applying…" : "Done"}
        </Button>
      </div>
    </div>
  );
}

/** A selectable option card (radio-style). */
function OptionCard({
  label,
  recommended,
  active,
  onClick,
}: {
  label: string;
  recommended?: boolean;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-[15px] transition-colors ${
        active
          ? "border-primary bg-primary/5 text-ink"
          : "border-hairline bg-canvas text-body hover:border-hairline-soft hover:bg-surface-card"
      }`}
    >
      <div
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
          active ? "border-primary bg-primary" : "border-hairline"
        }`}
      >
        {active && <Check className="h-3 w-3 text-on-primary" />}
      </div>
      <span className="flex-1 font-medium">{label}</span>
      {recommended && (
        <span className="badge-coral rounded-pill bg-primary px-2.5 py-0.5 text-[11px] font-semibold uppercase text-on-primary">
          Recommended
        </span>
      )}
    </button>
  );
}
