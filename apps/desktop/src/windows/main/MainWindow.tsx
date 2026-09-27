/**
 * Main window root.
 *
 * The main window hosts three "screens" switched via a simple state router
 * (no react-router — the app is small enough that an enum + match does the
 * job cleanly and avoids a heavy router dependency).
 *
 * Screen flow:
 *   - First launch -> Onboarding (hotkey setup, permissions)
 *   - After onboarding -> Dashboard (default)
 *   - Settings (reachable from dashboard sidebar)
 *
 * The onboarding-completed flag lives in the settings table, so it persists
 * across restarts.
 */
import { useEffect, useState } from "react";
import { useSettingsStore } from "@/stores/settings";
import { OnboardingScreen } from "@/screens/onboarding/OnboardingScreen";
import { DashboardScreen } from "@/screens/dashboard/DashboardScreen";
import { SettingsScreen } from "@/screens/settings/SettingsScreen";

/** The three top-level screens the main window can show. */
export type Screen = "onboarding" | "dashboard" | "settings";

export function MainWindow() {
  const { hydrate, loaded, onboardingDone } = useSettingsStore();
  const [screen, setScreen] = useState<Screen>("onboarding");

  // Hydrate settings from the DB on mount.
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Once settings are loaded, decide which screen to show.
  useEffect(() => {
    if (loaded) {
      setScreen(onboardingDone() ? "dashboard" : "onboarding");
    }
  }, [loaded, onboardingDone]);

  // Called by Onboarding when the user finishes setup.
  const handleOnboardingComplete = () => {
    setScreen("dashboard");
  };

  // Called by Dashboard -> Settings.
  const openSettings = () => setScreen("settings");

  // Called by Settings -> back to Dashboard.
  const backToDashboard = () => setScreen("dashboard");

  return (
    <div className="flex h-screen flex-col">
      {screen === "onboarding" && (
        <OnboardingScreen onComplete={handleOnboardingComplete} />
      )}
      {screen === "dashboard" && (
        <DashboardScreen onOpenSettings={openSettings} />
      )}
      {screen === "settings" && (
        <SettingsScreen onBack={backToDashboard} />
      )}
    </div>
  );
}
