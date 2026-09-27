/**
 * Settings screen.
 *
 * Seven sections:
 *   1. General
 *   2. Hotkeys
 *   3. Notifications
 *   4. Storage
 *   5. Sync (coming soon)
 *   6. Privacy
 *   7. About
 *
 * Each section is a sub-component; this parent renders them in order with
 * clean spacing and a back button.
 */
import { useEffect, useState } from "react";
import { Settings, Keyboard, Bell, Database, Cloud, Shield, Info, Save, ArrowLeft } from "lucide-react";
import { Button } from "@/components/Button";
import { BrandMark } from "@/components/BrandMark";
import { GeneralSection } from "./GeneralSection";
import { HotkeySection } from "./HotkeySection";
import { NotificationSection } from "./NotificationSection";
import { StorageSection } from "./StorageSection";
import { SyncSection } from "./SyncSection";
import { PrivacySection } from "./PrivacySection";
import { AboutSection } from "./AboutSection";
import { useSettingsStore } from "@/stores/settings";
import { cn } from "@/lib/utils";

type Tab = "general" | "hotkey" | "notifications" | "storage" | "sync" | "privacy" | "about";

const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "general", label: "General", icon: Settings },
  { id: "hotkey", label: "Hotkeys", icon: Keyboard },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "storage", label: "Storage", icon: Database },
  { id: "sync", label: "Sync", icon: Cloud },
  { id: "privacy", label: "Privacy", icon: Shield },
  { id: "about", label: "About", icon: Info },
];

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { hydrate, values, updateSetting } = useSettingsStore();
  const [activeTab, setActiveTab] = useState<Tab>("general");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const saveSettings = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="flex h-screen flex-col bg-gray-950">
      {/* Top bar */}
      <div className="flex h-14 items-center gap-3 border-b border-gray-800 px-6">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div className="flex items-center gap-3">
          <BrandMark className="h-6 w-6 text-violet-400" />
          <div>
            <h1 className="font-display text-lg font-bold text-white">Settings</h1>
            <p className="text-xs text-gray-400 font-medium">Manage your preferences</p>
          </div>
        </div>
      </div>

      {/* Scrollable sections */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-6 py-8">
          <div className="bg-gray-900/50 rounded-2xl border border-gray-800 overflow-hidden flex flex-col md:flex-row min-h-[600px]">
            {/* Sidebar Tabs */}
            <div className="w-full md:w-64 bg-gray-900/30 border-r border-gray-800 p-4 flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-visible">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap",
                    activeTab === id
                      ? "bg-violet-600 text-white shadow-md shadow-violet-600/30"
                      : "text-gray-400 hover:bg-gray-800 hover:text-white hover:shadow-sm"
                  )}
                >
                  <Icon className={cn("w-4 h-4", activeTab === id ? "text-violet-200" : "text-gray-400")} />
                  {label}
                </button>
              ))}
            </div>

            {/* Content Area */}
            <div className="flex-1 flex flex-col">
              <div className="flex-1 p-8">
                {activeTab === "general" && <GeneralSection />}
                {activeTab === "hotkey" && <HotkeySection />}
                {activeTab === "notifications" && <NotificationSection />}
                {activeTab === "storage" && <StorageSection />}
                {activeTab === "sync" && <SyncSection />}
                {activeTab === "privacy" && <PrivacySection />}
                {activeTab === "about" && <AboutSection />}
              </div>

              {/* Sticky Save Footer */}
              {activeTab !== "storage" && activeTab !== "about" && (
                <div className="px-8 py-5 bg-gray-900/30 border-t border-gray-800 flex justify-end sticky bottom-0 z-10">
                  <Button
                    variant="primary"
                    onClick={saveSettings}
                    disabled={saved}
                    className={cn(
                      "px-8 py-3 rounded-xl flex items-center gap-2 font-semibold shadow-lg transition-all active:scale-95",
                      saved
                        ? "bg-green-600 text-white shadow-green-500/30 cursor-default"
                        : "bg-violet-600 text-white hover:bg-violet-700 shadow-violet-500/30"
                    )}
                  >
                    <Save className="w-4 h-4" />
                    {saved ? "Settings Saved!" : "Save Changes"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}