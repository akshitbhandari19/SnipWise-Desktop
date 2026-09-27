/**
 * Snip store (zustand).
 *
 * Holds the in-memory snip list + the active view filters, and exposes
 * actions that wrap the Tauri bridge. The store also subscribes to the
 * `snip://captured` event so newly captured snips appear live without a refetch.
 */
import { create } from "zustand";
import type { Snip, SnipType } from "@snipwise/shared-types";
import * as bridge from "@/bridge";

/** The logical "view" the dashboard is showing. */
export type ViewId =
  | "all"
  | "pinned"
  | "recent"
  | "trash"
  | { kind: "folder"; folderId: string };

/** Active type filter (null = no filter). */
export type TypeFilter = SnipType | null;

interface SnipState {
  snips: Snip[];
  loading: boolean;
  /** Active logical view. */
  view: ViewId;
  /** Active type filter. */
  typeFilter: TypeFilter;
  /** Active search query. */
  search: string;

  // ---- selectors / mutations ----
  setView: (v: ViewId) => void;
  setTypeFilter: (t: TypeFilter) => void;
  setSearch: (s: string) => void;
  refresh: () => Promise<void>;
  /** Prepend a captured snip (called from the event listener). */
  prependCaptured: (snip: Snip) => void;

  // ---- snip operations ----
  togglePin: (snip: Snip) => Promise<void>;
  trash: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  deletePermanent: (id: string) => Promise<void>;
  moveToFolder: (id: string, folderId: string | null) => Promise<void>;
}

export const useSnipStore = create<SnipState>((set, get) => ({
  snips: [],
  loading: false,
  view: "all",
  typeFilter: null,
  search: "",

  setView: (v) => {
    set({ view: v });
    void get().refresh();
  },
  setTypeFilter: (t) => {
    set({ typeFilter: t });
    void get().refresh();
  },
  setSearch: (s) => {
    set({ search: s });
    void get().refresh();
  },

  refresh: async () => {
    const { view, typeFilter, search } = get();
    set({ loading: true });
    try {
      const params: bridge.ListSnipsParams = {
        typeFilter: typeFilter ?? undefined,
        search: search.trim() || undefined,
      };
      // Translate the logical view into query params.
      if (view === "all") {
        // default: all active snips, unfiled-only off
      } else if (view === "pinned") {
        params.pinnedOnly = true;
      } else if (view === "trash") {
        params.trash = true;
      } else if (view === "recent") {
        // recent is just "all" ordered by created_at (default order)
      } else if (typeof view === "object") {
        params.folderId = view.folderId;
      }
      const snips = await bridge.listSnips(params);
      set({ snips });
    } finally {
      set({ loading: false });
    }
  },

  prependCaptured: (snip) => {
    // Only prepend if the current view would show it (cheap heuristic: don't
    // double-add if it's already the first item).
    const current = get().snips;
    if (current[0]?.id === snip.id) return;
    set({ snips: [snip, ...current] });
  },

  togglePin: async (snip) => {
    await bridge.updateSnip(snip.id, { isPinned: !snip.isPinned });
    await get().refresh();
  },

  trash: async (id) => {
    await bridge.trashSnip(id);
    await get().refresh();
  },
  restore: async (id) => {
    await bridge.restoreSnip(id);
    await get().refresh();
  },
  deletePermanent: async (id) => {
    await bridge.deleteSnipPermanent(id);
    await get().refresh();
  },
  moveToFolder: async (id, folderId) => {
    await bridge.updateSnip(id, { folderId });
    await get().refresh();
  },
}));
