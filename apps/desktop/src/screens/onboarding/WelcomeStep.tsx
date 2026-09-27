/**
 * Welcome step — the first screen in onboarding.
 *
 * Explains what Snipwise does, reassures about local-first privacy, and
 * asks for notification permission (best-effort — no permission API in
 * Tauri; the plugin handles it).
 */
import { Button } from "@/components/Button";

export function WelcomeStep({ onContinue }: { onContinue: () => void }) {
  return (
    <div>
      <h2 className="mb-4 font-display text-2xl text-ink">
        Welcome to Snipwise
      </h2>

      <div className="space-y-3 text-[15px] leading-relaxed text-body">
        <p>
          Snipwise saves your copied <strong className="text-body-strong">text, code, links, colors,</strong> and{" "}
          <strong className="text-body-strong">images</strong> locally on this device
          so you can find, organize, and convert them later.
        </p>
        <p className="text-muted">
          Your snips stay on this computer unless you enable sync. We never
          upload your clipboard content to any server.
        </p>
      </div>

      {/* Privacy assurance callout */}
      <div className="card mt-6 p-4">
        <h3 className="mb-2 text-[14px] font-semibold text-body-strong">
          🛡️ Privacy first
        </h3>
        <ul className="space-y-1 text-[13px] text-muted">
          <li>• No account required for basic use</li>
          <li>• Clipboard data never leaves this machine</li>
          <li>• Desktop notifications are optional</li>
          <li>• Full control: delete any snip anytime</li>
        </ul>
      </div>

      <div className="mt-8 flex justify-end">
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </div>
  );
}
