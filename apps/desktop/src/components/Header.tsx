import { Settings, ClipboardCopy, LayoutDashboard } from "lucide-react";

interface HeaderProps {
  onCaptureClick?: () => void;
}

export default function Header({ onCaptureClick }: HeaderProps) {
  const openSettings = () => {
    window.__TAURI__.invoke("open_options_page");
  };

  const openDashboard = () => {
    window.__TAURI__.invoke("show_main");
  };

  return (
    <header className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-gray-900/50">
      <div className="flex items-center gap-2.5">
        <img src="/icons/icon.png" alt="Snipwise" className="w-8 h-8 rounded-lg" />
        <h1 className="font-serif text-xl font-semibold text-white">Snipwise</h1>
      </div>

      <div className="flex items-center gap-1">
        {onCaptureClick && (
          <button
            onClick={onCaptureClick}
            className="p-2 rounded-lg hover:bg-gray-800 transition-colors group"
            title="Capture clipboard"
          >
            <ClipboardCopy className="w-5 h-5 text-violet-400 group-hover:text-violet-300" />
          </button>
        )}
        <button
          onClick={openDashboard}
          className="p-2 rounded-lg hover:bg-gray-800 transition-colors"
          title="Open Dashboard"
        >
          <LayoutDashboard className="w-5 h-5 text-violet-400" />
        </button>
        <button
          onClick={openSettings}
          className="p-2 rounded-lg hover:bg-gray-800 transition-colors"
          title="Settings"
        >
          <Settings className="w-5 h-5 text-violet-400" />
        </button>
      </div>
    </header>
  );
}