/**
 * Empty state shown when there are no clips to display.
 */
import { ClipboardCopy } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

interface EmptyStateProps {
  onCapture: () => void;
}

export function EmptyState({ onCapture }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center h-50 text-center">
      <div className="w-16 h-16 mb-4 rounded-full bg-gradient-to-br from-violet-900/30 to-pink-900/30 flex items-center justify-center">
        <BrandMark className="w-8 h-8 text-violet-400" />
      </div>
      <h3 className="font-serif text-lg text-gray-200 mb-1">No clips yet</h3>
      <p className="text-sm text-gray-500 max-w-[200px] mb-4">
        Copy something and click the button below to capture it
      </p>
      <button
        onClick={onCapture}
        className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-pink-600 text-white rounded-lg hover:opacity-90 transition-opacity"
      >
        <ClipboardCopy className="w-4 h-4" />
        Capture Clipboard
      </button>
    </div>
  );
}