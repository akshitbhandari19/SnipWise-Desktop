/**
 * Onboarding screen.
 *
 * Shown once after installation (PRD §4.1). Walks the user through:
 *   1. Welcome — explains what Snipwise does
 *   2. Hotkey choice — pick a shortcut for the popup
 *   3. Done — save settings, mark onboarding as complete
 *
 * Each step is a sub-component; this parent manages the step index.
 */
import { useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { WelcomeStep } from "./WelcomeStep";
import { HotkeyStep } from "./HotkeyStep";
import { useSettingsStore } from "@/stores/settings";

type Step = "welcome" | "hotkey" | "done";

export function OnboardingScreen({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState<Step>("welcome");
  const { set } = useSettingsStore();

  const handleFinish = async () => {
    // Persist: onboarding complete, hotkey saved (by HotkeyStep).
    await set("onboarding_completed", "true");
    onComplete();
  };

  return (
    <div className="flex h-screen items-center justify-center bg-canvas">
      <div className="w-full max-w-lg px-8">
        {/* Brand header */}
        <div className="mb-8 flex items-center gap-3">
          <BrandMark className="h-6 w-6 text-primary" />
          <h1 className="font-display text-3xl text-ink">Snipwise</h1>
        </div>

        {/* Step content */}
        {step === "welcome" && <WelcomeStep onContinue={() => setStep("hotkey")} />}
        {step === "hotkey" && (
          <HotkeyStep onBack={() => setStep("welcome")} onDone={handleFinish} />
        )}

      </div>
    </div>
  );
}
