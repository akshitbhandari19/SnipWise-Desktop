/** Notification settings section. */
import { useEffect, useState } from "react";
import { useSettingsStore } from "@/stores/settings";
import { sendNotification } from "@/bridge";
import { Button } from "@/components/Button";

export function NotificationSection() {
  const { values, updateSetting } = useSettingsStore();
  const [enabled, setEnabled] = useState(values?.notifications_enabled === "true");

  useEffect(() => {
    if (values) {
      setEnabled(values.notifications_enabled === "true");
    }
  }, [values]);

  const handleToggle = (checked: boolean) => {
    setEnabled(checked);
    updateSetting("notifications_enabled", checked.toString());
  };

  const handleTest = async () => {
    await sendNotification("Snipwise", "Test notification - it works!");
  };

  return (
    <div className="max-w-lg space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <h3 className="font-display text-xl font-semibold text-white border-b border-gray-800 pb-2">Notifications</h3>

      <div className="bg-gray-800/50 p-5 rounded-2xl border border-gray-700 flex items-center justify-between">
        <div>
          <h4 className="font-semibold text-white">App Notifications</h4>
          <p className="text-xs text-gray-500 mt-1">Show notifications when clips are captured or actions complete.</p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => handleToggle(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-12 h-7 bg-gray-600 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-violet-900 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-violet-600"></div>
        </label>
      </div>

      <Button variant="secondary" onClick={handleTest} className="w-full">
        Send Test Notification
      </Button>
    </div>
  );
}