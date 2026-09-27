/** Hotkey settings section. */
import { useEffect, useState } from "react";
import { useSettingsStore } from "@/stores/settings";
import { setHotkey } from "@/bridge";
import { Keyboard, Save, Check } from "lucide-react";
import { Button } from "@/components/Button";
import { cn } from "@/lib/utils";

const HOTKEY_OPTIONS = [
  { value: "alt+v", label: "Alt + V" },
  { value: "ctrl+shift+v", label: "Ctrl + Shift + V" },
  { value: "ctrl+alt+v", label: "Ctrl + Alt + V" },
  { value: "win+v", label: "Win + V" },
] as const;

export function HotkeySection() {
  const { values, updateSetting } = useSettingsStore();
  const [currentHotkey, setCurrentHotkey] = useState(values?.hotkey ?? "alt+v");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (values?.hotkey) {
      setCurrentHotkey(values.hotkey);
    }
  }, [values]);

  const handleHotkeyChange = async (hotkey: string) => {
    setCurrentHotkey(hotkey);
    setSaved(false);
  };

  const handleSave = async () => {
    await setHotkey(currentHotkey);
    updateSetting("hotkey", currentHotkey);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-lg space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <h3 className="font-display text-xl font-semibold text-white border-b border-gray-800 pb-2">Hotkeys</h3>

      <div className="space-y-4">
        <label className="block text-sm font-medium text-gray-300">Open Snipwise Popup</label>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-gray-800 border border-gray-700 rounded-xl p-3 flex-1">
            <Keyboard className="h-5 w-5 text-gray-400" />
            <span className="font-mono text-white text-sm">
              {HOTKEY_OPTIONS.find((h) => h.value === currentHotkey)?.label ?? currentHotkey}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {HOTKEY_OPTIONS.map(({ value, label }) => (
            <Button
              key={value}
              variant={currentHotkey === value ? "primary" : "secondary"}
              onClick={() => handleHotkeyChange(value)}
              className="w-full justify-center"
            >
              {label}
            </Button>
          ))}
        </div>

        <p className="text-xs text-gray-500">
          This hotkey opens the Snipwise popup from anywhere in the system.
        </p>
      </div>

      <div className="pt-4">
        <Button
          variant={saved ? "secondary" : "primary"}
          onClick={handleSave}
          disabled={saved}
          className="w-full"
        >
          {saved ? (
            <>
              <Check className="w-4 h-4" />
              Hotkey Saved!
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              Save Hotkey
            </>
          )}
        </Button>
      </div>
    </div>
  );
}