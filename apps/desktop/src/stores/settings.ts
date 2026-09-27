/**
 * Settings store (zustand).
 *
 * Hydrates from the Rust settings table on first load and exposes typed
 * setters that persist through the bridge.
 */
import { create } from "zustand";
import * as bridge from "@/bridge";

interface SettingsState {
  /** Raw key/value map as stored in the DB. */
  values: Record<string, string>;
  loaded: boolean;
  hydrate: () => Promise<void>;
  /** Set a value (persists immediately). */
  set: (key: string, value: string) => Promise<void>;
  /** Convenience: is onboarding done? */
  onboardingDone: () => boolean;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  values: {},
  loaded: false,
  hydrate: async () => {
    const values = await bridge.getAllSettings();
    set({ values, loaded: true });
  },
  set: async (key, value) => {
    await bridge.setSetting(key, value);
    set({ values: { ...get().values, [key]: value } });
  },
  onboardingDone: () => get().values["onboarding_completed"] === "true",
}));
