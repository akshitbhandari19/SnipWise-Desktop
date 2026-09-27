/** Privacy settings section. */
import { useEffect, useState } from "react";
import { useSettingsStore } from "@/stores/settings";
import { cn } from "@/lib/utils";

export function PrivacySection() {
  const { values, updateSetting } = useSettingsStore();
  const [privacyMode, setPrivacyMode] = useState(values?.privacyMode === "true");
  const [blacklistedUrls, setBlacklistedUrls] = useState(values?.blacklistedUrls?.join("\n") ?? "");

  useEffect(() => {
    if (values) {
      setPrivacyMode(values.privacyMode === "true");
      setBlacklistedUrls(values.blacklistedUrls?.join("\n") ?? "");
    }
  }, [values]);

  return (
    <div className="max-w-lg space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <h3 className="font-display text-xl font-semibold text-white border-b border-gray-800 pb-2">Privacy & Security</h3>

      <div className="bg-gray-800/50 p-5 rounded-2xl border border-gray-700 flex items-center justify-between">
        <div>
          <h4 className="font-semibold text-white">Privacy Mode</h4>
          <p className="text-xs text-gray-500 mt-1">Pause all clipboard collection temporarily.</p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={privacyMode}
            onChange={(e) => {
              setPrivacyMode(e.target.checked);
              updateSetting("privacyMode", e.target.checked.toString());
            }}
            className="sr-only peer"
          />
          <div className="w-12 h-7 bg-gray-600 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-violet-900 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-violet-600"></div>
        </label>
      </div>

      <div className="space-y-3">
        <label className="block text-sm font-medium text-gray-300">Blacklisted Domains</label>
        <textarea
          value={blacklistedUrls}
          onChange={(e) => {
            setBlacklistedUrls(e.target.value);
            updateSetting("blacklistedUrls", e.target.value.split("\n").filter(Boolean).join("\n"));
          }}
          placeholder="example.com&#10;bank.com"
          rows={6}
          className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-violet-500 outline-none transition-shadow text-sm font-mono text-gray-300"
        />
        <p className="text-xs text-gray-500">One domain per line. Clips from these sites won't be saved.</p>
      </div>
    </div>
  );
}