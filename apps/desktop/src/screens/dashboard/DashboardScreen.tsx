/**
 * Dashboard screen.
 *
 * The full management interface with:
 *   - Left sidebar: navigation (All / Pinned / Recent / Trash), folder tree,
 *     type filters, and search
 *   - Main area: Pinterest-style masonry grid of ClipboardCards
 *   - Top bar: actions (new folder, snip count, settings gear)
 *
 * Layout: the sidebar is a fixed 280px column, the grid fills the rest.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Settings,
  Plus,
  FolderPlus,
  Trash2,
  RefreshCw,
  Wand2,
  LayoutGrid,
  List,
  Menu,
} from "lucide-react";
import { useSnipStore } from "@/stores/snips";
import { useFolderStore } from "@/stores/folders";
import { onSnipCaptured } from "@/bridge";
import ClipboardCard from "@/components/ClipboardCard";
import { Button, IconButton } from "@/components/Button";
import { BrandMark } from "@/components/BrandMark";
import FilterTabs from "@/components/FilterTabs";
import { ConversionPanel } from "./ConversionPanel";
import type { Snip } from "@snipwise/shared-types";
import { snipToClip } from "@/types";

export function DashboardScreen({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}) {
  const snipStore = useSnipStore();
  const folderStore = useFolderStore();
  const gridRef = useRef<HTMLDivElement>(null);
  const [gridCols, setGridCols] = useState(3);

  // Hydrate stores on mount + subscribe to live captures.
  useEffect(() => {
    void snipStore.refresh();
    void folderStore.refresh();
    const unsub = onSnipCaptured((e) => snipStore.prependCaptured(e.snip));
    return () => {
      void unsub.then((f) => f());
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Responsive masonry column count: scale to container width.
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        if (w < 500) setGridCols(1);
        else if (w < 780) setGridCols(2);
        else if (w < 1100) setGridCols(3);
        else setGridCols(4);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The conversion panel needs a selected snip to operate on.
  const [convertSnip, setConvertSnip] = useState<Snip | null>(null);

  // Create folder inline (prompt).
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await folderStore.create(newFolderName.trim());
    setNewFolderName("");
    setCreatingFolder(false);
  };

  // Convert snips to clips for the ClipboardCard component
  const clips = useMemo(() => snipStore.snips.map(snipToClip), [snipStore.snips]);

  return (
    <div className="flex h-screen bg-gray-950">
      {/* ---------- Sidebar ---------- */}
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-gray-800 bg-gray-900">
        {/* Brand */}
        <div className="flex h-14 items-center gap-2.5 border-b border-gray-800 px-4">
          <BrandMark className="h-5 w-5 text-violet-400" />
          <span className="font-display text-lg text-white">Snipwise</span>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-3">
          <SectionLabel>Library</SectionLabel>
          <NavItem
            active={snipStore.view === "all"}
            onClick={() => snipStore.setView("all")}
          >
            All Clips
          </NavItem>
          <NavItem
            active={snipStore.view === "pinned"}
            onClick={() => snipStore.setView("pinned")}
          >
            📌 Pinned
          </NavItem>
          <NavItem
            active={snipStore.view === "recent"}
            onClick={() => snipStore.setView("recent")}
          >
            🕐 Recent
          </NavItem>
          <NavItem
            active={snipStore.view === "trash"}
            onClick={() => snipStore.setView("trash")}
          >
            <Trash2 className="h-4 w-4" />
            Trash
          </NavItem>

          {/* Folder tree */}
          <SectionLabel className="mt-5">Folders</SectionLabel>
          {folderStore.folders.map((folder) => (
            <NavItem
              key={folder.id}
              active={
                typeof snipStore.view === "object" &&
                snipStore.view.folderId === folder.id
              }
              onClick={() =>
                snipStore.setView({ kind: "folder", folderId: folder.id })
              }
            >
              <span
                className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: folder.color ?? "#6c6a64" }}
              />
              {folder.name}
            </NavItem>
          ))}

          {/* Create folder */}
          {creatingFolder ? (
            <div className="mt-2 flex gap-1.5">
              <input
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleCreateFolder();
                  if (e.key === "Escape") setCreatingFolder(false);
                }}
                placeholder="Folder name"
                className="input !h-8 text-[13px]"
              />
              <IconButton
                label="Create folder"
                onClick={() => void handleCreateFolder()}
              >
                <Plus className="h-4 w-4" />
              </IconButton>
            </div>
          ) : (
            <button
              className="mt-2 flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-[13px] text-gray-400 transition-colors hover:bg-gray-800 hover:text-white"
              onClick={() => setCreatingFolder(true)}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              New Folder
            </button>
          )}

          {/* Type filters */}
          <SectionLabel className="mt-5">Filter by type</SectionLabel>
          <FilterTabs
            active={snipStore.typeFilter}
            onChange={(t) => snipStore.setTypeFilter(t as typeof snipStore.typeFilter)}
          />
        </nav>

        {/* Sidebar footer */}
        <div className="flex items-center gap-1.5 border-t border-gray-800 p-3">
          <IconButton
            label="Settings"
            className="!h-8 !w-8"
            onClick={onOpenSettings}
          >
            <Settings className="h-4 w-4" />
          </IconButton>
          <IconButton
            label="Refresh"
            className="!h-8 !w-8"
            onClick={() => void snipStore.refresh()}
          >
            <RefreshCw className="h-4 w-4" />
          </IconButton>
          <div className="ml-auto text-[12px] text-gray-500">
            {snipStore.snips.length} clips
          </div>
        </div>
      </aside>

      {/* ---------- Main area ---------- */}
      <main className="flex flex-1 flex-col">
        {/* Top bar with search */}
        <div className="flex h-14 items-center gap-3 border-b border-gray-800 px-6">
          <input
            value={snipStore.search}
            onChange={(e) => snipStore.setSearch(e.target.value)}
            placeholder="Search clips…"
            className="input max-w-xs"
          />
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" className="!px-2.5" disabled>
              <Wand2 className="h-4 w-4" />
              <span className="text-[13px]">Convert</span>
            </Button>
          </div>
        </div>

        {/* Masonry grid */}
        <div ref={gridRef} className="flex-1 overflow-y-auto p-6">
          {snipStore.snips.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="masonry" style={{ ["--cols" as string]: gridCols }}>
              {clips.map((clip) => (
                <ClipboardCard
                  key={clip.id}
                  item={clip}
                  onPin={(s) => void snipStore.togglePin(snipStore.snips.find((sn) => sn.id === s.id)!)}
                  onDelete={(s) => void snipStore.trash(s.id)}
                  onConvert={(s) => setConvertSnip(snipStore.snips.find((sn) => sn.id === s.id)!)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Conversion slide-over panel (conditionally mounted). */}
      {convertSnip && (
        <ConversionPanel
          snip={convertSnip}
          onClose={() => setConvertSnip(null)}
        />
      )}
    </div>
  );
}

/* ---- Small sidebar helpers ---- */

function SectionLabel({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <p className={`mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-widest text-gray-500 ${className}`}>
      {children}
    </p>
  );
}

function NavItem({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[14px] font-medium transition-colors ${
        active
          ? "bg-gray-800 text-white"
          : "text-gray-400 hover:bg-gray-800 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center text-center">
      <BrandMark className="mb-4 h-10 w-10 text-gray-700" />
      <h2 className="font-display text-xl text-gray-500">No clips here</h2>
      <p className="mt-2 max-w-xs text-[14px] text-gray-500">
        Copy text, code, links, colors, or images anywhere — Snipwise captures
        them automatically.
      </p>
    </div>
  );
}