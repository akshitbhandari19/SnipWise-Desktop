/**
 * Folder store (zustand).
 *
 * Holds the folder tree and exposes create/rename/trash actions.
 */
import { create } from "zustand";
import type { Folder } from "@snipwise/shared-types";
import * as bridge from "@/bridge";

interface FolderState {
  folders: Folder[];
  refresh: () => Promise<void>;
  create: (name: string) => Promise<Folder>;
  rename: (id: string, name: string) => Promise<void>;
  trash: (id: string) => Promise<void>;
}

export const useFolderStore = create<FolderState>((set, get) => ({
  folders: [],
  refresh: async () => {
    const folders = await bridge.listFolders();
    set({ folders });
  },
  create: async (name) => {
    const folder = await bridge.createFolder({ name });
    await get().refresh();
    return folder;
  },
  rename: async (id, name) => {
    await bridge.renameFolder(id, name);
    await get().refresh();
  },
  trash: async (id) => {
    await bridge.trashFolder(id);
    await get().refresh();
  },
}));
