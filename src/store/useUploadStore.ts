import { create } from 'zustand';

interface UploadStore {
  pendingFiles: File[];
  isWorkspaceActive: boolean;
  setPendingFiles: (files: File[]) => void;
  clearPendingFiles: () => void;
  setIsWorkspaceActive: (active: boolean) => void;
  resetAll: () => void;
}

export const useUploadStore = create<UploadStore>((set) => ({
  pendingFiles: [],
  isWorkspaceActive: false,
  setPendingFiles: (files) => set({ pendingFiles: files }),
  clearPendingFiles: () => set({ pendingFiles: [] }),
  setIsWorkspaceActive: (active) => set({ isWorkspaceActive: active }),
  resetAll: () => set({ pendingFiles: [], isWorkspaceActive: false }),
}));
