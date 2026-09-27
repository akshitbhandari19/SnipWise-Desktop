/**
 * Unified clipboard store (zustand).
 *
 * This is the single source of truth for the popup + dashboard. It mirrors
 * the extension's store API (so the cards/components port cleanly) but
 * routes every backend call through the Tauri bridge instead of
 * chrome.runtime.sendMessage.
 *
 * Key behaviors ported from the extension:
 *  - togglePin: optimistic local update + immediate re-sort (pinned first).
 *  - copyItem: writes to the OS clipboard via the bridge, bumps useCount.
 *  - captureClipboard: manual capture, with duplicate guard.
 *  - moveItemToFolder / updateItemLabel / deleteItem: persistent + local sync.
 *  - addToast/removeToast: transient toasts with auto-dismiss.
 */
import { create } from "zustand";
import type { Clip, FilterType, Toast, Folder, SnipType } from "@/types";
import { snipToClip } from "@/types";
import * as bridge from "@/bridge";

interface ClipboardState {
  // Items
  items: Clip[];
  isLoading: boolean;

  // Folders
  folders: Folder[];
  selectedFolderId: string | null;

  // Filters
  filterType: FilterType;
  searchQuery: string;

  // UI State
  selectedItem: Clip | null;
  showConversionModal: boolean;

  // Toasts
  toasts: Toast[];

  // Stats
  itemCount: number;
  storageSize: number;

  // ---- actions ----
  setItems: (items: Clip[]) => void;
  addItem: (item: Clip) => void;
  removeItem: (id: string) => void;
  updateItem: (id: string, updates: Partial<Clip>) => void;
  togglePin: (id: string) => void;

  setFilterType: (type: FilterType) => void;
  setSearchQuery: (query: string) => void;
  setSelectedFolderId: (id: string | null) => void;

  setSelectedItem: (item: Clip | null) => void;
  setShowConversionModal: (show: boolean) => void;

  addToast: (toast: Omit<Toast, "id">) => void;
  removeToast: (id: string) => void;

  setStats: (count: number, size: number) => void;
  setLoading: (loading: boolean) => void;

  // ---- async actions (Tauri-backed) ----
  fetchItems: () => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  copyItem: (id: string) => Promise<void>;
  captureClipboard: (content: string) => Promise<void>;
  searchItems: (query: string) => Promise<void>;
  refreshStats: () => Promise<void>;

  // Folder Actions
  fetchFolders: () => Promise<void>;
  createFolder: (name: string) => Promise<Folder | null>;
  updateFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;

  // Item Label/Folder Actions
  updateItemLabel: (id: string, label: string) => Promise<void>;
  moveItemToFolder: (id: string, folderId: string | null) => Promise<void>;
  /** Load an image snip's asset as a data URL into its metadata. */
  loadImageData: (id: string) => Promise<void>;
}

export const useClipboardStore = create<ClipboardState>((set, get) => ({
  items: [],
  isLoading: false,
  folders: [],
  selectedFolderId: null,
  filterType: "all",
  searchQuery: "",
  selectedItem: null,
  showConversionModal: false,
  toasts: [],
  itemCount: 0,
  storageSize: 0,

  setItems: (items) => set({ items }),

  addItem: (item) =>
    set((state) => ({ items: [item, ...state.items] })),

  removeItem: (id) =>
    set((state) => ({ items: state.items.filter((i) => i.id !== id) })),

  updateItem: (id, updates) =>
    set((state) => ({
      items: state.items.map((i) => (i.id === id ? { ...i, ...updates } : i)),
    })),

  togglePin: (id) =>
    set((state) => {
      const newItems = state.items.map((i) =>
        i.id === id ? { ...i, pinned: !i.pinned } : i,
      );
      // Re-sort immediately: Pinned first, then by date
      newItems.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.timestamp - a.timestamp;
      });
      return { items: newItems };
    }),

  setFilterType: (type) => set({ filterType: type }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setSelectedFolderId: (id) => set({ selectedFolderId: id }),

  setSelectedItem: (item) => set({ selectedItem: item }),
  setShowConversionModal: (show) => set({ showConversionModal: show }),

  addToast: (toast) => {
    const id = crypto.randomUUID();
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));

    // Auto-remove after duration
    setTimeout(() => {
      get().removeToast(id);
    }, toast.duration ?? 2800);
  },
  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  setStats: (count, size) => set({ itemCount: count, storageSize: size }),
  setLoading: (loading) => set({ isLoading: loading }),

  /* ---------------- async actions ---------------- */

  fetchItems: async () => {
    const { items, filterType } = get();
    // Only show the spinner on the very first load (avoids scroll reset).
    if (items.length === 0) set({ isLoading: true });
    try {
      const typeFilter: SnipType | undefined =
        filterType === "all" ? undefined : filterType;
      const snips = await bridge.listSnips({ typeFilter });
      const clips = snips.map(snipToClip);
      set({ items: clips, isLoading: false });
      // Lazy-load image data for any image snips in the background.
      for (const c of clips) {
        if (c.type === "image") void get().loadImageData(c.id);
      }
    } catch (e) {
      console.error("fetchItems failed", e);
      set({ isLoading: false });
    }
  },

  loadImageData: async (id) => {
    // Resolve the snip's asset path, then fetch the data URL.
    const item = get().items.find((i) => i.id === id);
    if (!item || item.metadata.imageData) return;
    try {
      const assets = await bridge.listAssetsForSnip(id);
      const first = assets[0];
      if (!first) return;
      const dataUrl = await bridge.readAssetDataUrl(first.localPath);
      if (dataUrl) {
        get().updateItem(id, {
          metadata: { ...item.metadata, imageData: dataUrl },
          assetPath: first.localPath,
        });
      }
    } catch (e) {
      console.error("loadImageData failed", e);
    }
  },

  deleteItem: async (id) => {
    try {
      await bridge.trashSnip(id); // soft-delete -> Trash
      get().removeItem(id);
      get().addToast({ message: "Moved to trash", type: "success" });
    } catch (e) {
      console.error("deleteItem failed", e);
      get().addToast({ message: "Failed to delete", type: "error" });
    }
  },

  copyItem: async (id) => {
    const item = get().items.find((i) => i.id === id);
    if (!item) return;
    try {
      await bridge.copyText(item.content);
      get().addToast({ message: "Copied to clipboard", type: "success" });
    } catch (e) {
      console.error("copyItem failed", e);
      get().addToast({ message: "Failed to copy", type: "error" });
    }
  },

  captureClipboard: async (content) => {
    // The backend watcher auto-captures; this is the manual path (button).
    // Dedupe locally first so the toast is honest.
    const trimmed = content.trim();
    if (!trimmed) return;
    const exists = get().items.some((i) => i.content.trim() === trimmed);
    if (exists) {
      get().addToast({ message: "Already in your library", type: "info" });
      return;
    }
    // Write to clipboard so the watcher picks it up + persists it.
    try {
      await bridge.copyText(trimmed);
      get().addToast({ message: "Captured", type: "success" });
    } catch (e) {
      console.error("captureClipboard failed", e);
      get().addToast({ message: "Failed to capture", type: "error" });
    }
  },

  fetchFolders: async () => {
    try {
      const folders = await bridge.listFolders();
      set({ folders });
    } catch (e) {
      console.error("fetchFolders failed", e);
    }
  },

  createFolder: async (name) => {
    try {
      const folder = await bridge.createFolder({ name });
      set((state) => ({ folders: [folder, ...state.folders] }));
      get().addToast({ message: `Folder "${name}" created`, type: "success" });
      return folder;
    } catch (e) {
      console.error("createFolder failed", e);
      get().addToast({ message: "Failed to create folder", type: "error" });
      return null;
    }
  },

  deleteFolder: async (id) => {
    try {
      await bridge.trashFolder(id);
      set((state) => ({
        folders: state.folders.filter((f) => f.id !== id),
        selectedFolderId:
          state.selectedFolderId === id ? null : state.selectedFolderId,
        items: state.items.map((i) =>
          i.folderId === id ? { ...i, folderId: undefined } : i,
        ),
      }));
      get().addToast({ message: "Folder deleted", type: "success" });
    } catch (e) {
      console.error("deleteFolder failed", e);
      get().addToast({ message: "Failed to delete folder", type: "error" });
    }
  },

  updateItemLabel: async (id, label) => {
    try {
      await bridge.updateSnip(id, { title: label || null });
      get().updateItem(id, { label: label || undefined });
    } catch (e) {
      console.error("updateItemLabel failed", e);
    }
  },

  moveItemToFolder: async (id, folderId) => {
    try {
      await bridge.updateSnip(id, { folderId });
      get().updateItem(id, { folderId: folderId ?? undefined });
      const name = folderId
        ? get().folders.find((f) => f.id === folderId)?.name ?? "folder"
        : "All Clips";
      get().addToast({ message: `Moved to ${name}`, type: "success" });
    } catch (e) {
      console.error("moveItemToFolder failed", e);
      get().addToast({ message: "Failed to move", type: "error" });
    }
  },
}));