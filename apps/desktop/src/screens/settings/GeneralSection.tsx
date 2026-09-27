/** General settings section. */
import { useEffect } from "react";
import { useSettingsStore } from "@/stores/settings";
import { cn } from "@/lib/utils";

export function GeneralSection() {
  const { values, updateSetting } = useSettingsStore();

  useEffect(() => {
    // Settings are loaded by the store
  }, []);

  return (
    <div className="max-w-lg space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="space-y-4">
        <h3 className="font-display text-xl font-semibold text-white border-b border-gray-800 pb-2">Storage</h3>

        <div className="space-y-3">
          <label className="block text-sm font-medium text-gray-300">History Limit</label>
          <div className="relative">
            <select
              value={values?.maxItems ?? 500}
              onChange={(e) => updateSetting("maxItems", e.target.value)}
              className="w-full pl-4 pr-10 py-3 bg-gray-800 border border-gray-700 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-violet-500 outline-none appearance-none transition-shadow cursor-pointer text-sm font-medium"
            >
              <option value="100">100 items</option>
              <option value="250">250 items</option>
              <option value="500">500 items</option>
              <option value="1000">1000 items</option>
            </select>
            <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-gray-500">
              <span className="text-sm">items</span>
            </div>
          </div>
          <p className="text-xs text-gray-500">Maximum number of clips to keep in history.</p>
        </div>

        <div className="space-y-3">
          <label className="block text-sm font-medium text-gray-300">Auto-delete</label>
          <div className="relative">
            <select
              value={values?.autoDeleteDays ?? 30}
              onChange={(e) => updateSetting("autoDeleteDays", e.target.value)}
              className="w-full pl-4 pr-10 py-3 bg-gray-800 border border-gray-700 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-violet-500 outline-none appearance-none transition-shadow cursor-pointer text-sm font-medium"
            >
              <option value="7">After 1 week</option>
              <option value="14">After 2 weeks</option>
              <option value="30">After 1 month</option>
              <option value="90">After 3 months</option>
              <option value="0">Never delete</option>
            </select>
            <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-gray-500">
              <span className="text-sm">🗑️</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}