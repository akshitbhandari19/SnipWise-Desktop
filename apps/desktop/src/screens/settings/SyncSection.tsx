/** Sync section (placeholder for future). */
import { Cloud, Lock, AlertCircle } from "lucide-react";

export function SyncSection() {
  return (
    <div className="max-w-lg animate-in fade-in slide-in-from-bottom-4 duration-500">
      <h3 className="font-display text-xl font-semibold text-white border-b border-gray-800 pb-2">Sync</h3>

      <div className="space-y-4">
        <div className="bg-gray-800/50 p-5 rounded-2xl border border-gray-700">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-violet-900/30 rounded-lg text-violet-400">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-semibold text-white">Cloud Sync (Coming Soon)</h4>
              <p className="text-xs text-gray-500">Sync your clips across devices securely</p>
            </div>
          </div>
          <p className="text-sm text-gray-400">
            We're working on end-to-end encrypted sync using your own cloud storage
            (iCloud, Google Drive, Dropbox). Your data stays private — we never see it.
          </p>
        </div>

        <div className="bg-gray-800/50 p-5 rounded-2xl border border-gray-700">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-green-900/30 rounded-lg text-green-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-semibold text-white">Local-First</h4>
              <p className="text-xs text-gray-500">Your clips never leave your device</p>
            </div>
          </div>
          <p className="text-sm text-gray-400">
            All clips are stored locally in an encrypted SQLite database. No cloud
            account required for the core experience.
          </p>
        </div>

        <div className="bg-gray-800/50 p-5 rounded-2xl border border-gray-700">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-amber-900/30 rounded-lg text-amber-400">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-semibold text-white">Privacy by Design</h4>
              <p className="text-xs text-gray-500">Blacklist domains, auto-delete, privacy mode</p>
            </div>
          </div>
          <p className="text-sm text-gray-400">
            Configure domain blacklists to prevent sensitive data (banking, passwords)
            from ever being captured. Set auto-delete rules and enable privacy mode
            to pause collection instantly.
          </p>
        </div>
      </div>
    </div>
  );
}