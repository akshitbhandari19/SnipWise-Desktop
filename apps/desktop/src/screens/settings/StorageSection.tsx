/** Storage section. */
import { useState, useEffect } from "react";
import { Download, Trash2, AlertTriangle } from "lucide-react";
import { useClipboardStore } from "@/stores/clipboardStore";
import { useSettingsStore } from "@/stores/settings";
import { formatBytes } from "@/lib/utils";
import { Button } from "@/components/Button";
import { cn } from "@/lib/utils";

export function StorageSection() {
  const { values } = useSettingsStore();
  const { itemCount, storageSize, stats } = useClipboardStore();
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const count = stats?.count ?? itemCount;
  const size = stats?.size ?? storageSize;

  const exportData = async () => {
    // In the Tauri app, we'd invoke a command to export all data
    // For now, we'll use the clipboard store items
    const response = await window.__TAURI__.invoke("export_data", {});
    if (response?.items) {
      const blob = new Blob([JSON.stringify(response.items, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `snipwise-backup-${new Date().toISOString().split("T")[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleClearAll = async () => {
    await window.__TAURI__.invoke("clear_all_data", {});
    setShowClearConfirm(false);
  };

  return (
    <div className="max-w-lg space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <h3 className="font-display text-xl font-semibold text-white border-b border-gray-800 pb-2">Data Management</h3>

      <div className="grid grid-cols-2 gap-4">
        <div className="p-5 bg-violet-900/20 rounded-2xl border border-violet-800">
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-400 mb-1">Total Items</p>
          <p className="text-3xl font-bold text-violet-300">{count}</p>
        </div>
        <div className="p-5 bg-pink-900/20 rounded-2xl border border-pink-800">
          <p className="text-xs font-semibold uppercase tracking-wider text-pink-400 mb-1">Storage Used</p>
          <p className="text-3xl font-bold text-pink-300">{formatBytes(size)}</p>
        </div>
      </div>

      <div className="space-y-4 pt-4">
        <Button variant="secondary" onClick={exportData} className="w-full flex items-center justify-center gap-2">
          <Download className="w-4 h-4" />
          Export Backup (JSON)
        </Button>

        {showClearConfirm ? (
          <div className="p-5 bg-red-900/20 border border-red-800 rounded-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-2 text-red-400 mb-3">
              <AlertTriangle className="w-5 h-5" />
              <span className="font-bold">Irreversible Action</span>
            </div>
            <p className="text-sm text-red-300/90 mb-5 leading-relaxed">
              Are you sure you want to delete <strong>{count} items</strong>? This cannot be undone.
            </p>
            <div className="flex gap-3">
              <Button
                variant="secondary"
                onClick={() => setShowClearConfirm(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleClearAll}
                className="flex-1 bg-red-600 hover:bg-red-700 shadow-red-500/30"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Yes, Delete All
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="secondary"
            onClick={() => setShowClearConfirm(true)}
            className="w-full flex items-center justify-center gap-2 border-red-800 text-red-400 hover:bg-red-900/20"
          >
            <Trash2 className="w-4 h-4" />
            Clear All Data
          </Button>
        )}
      </div>
    </div>
  );
}