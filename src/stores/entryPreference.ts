import { create } from 'zustand';
export type EntryMode = 'manual' | 'text';
export const entryModeKey = 'xiaozhangben.entry-mode';
export function readEntryMode(): EntryMode {
  try { return localStorage.getItem(entryModeKey) === 'text' ? 'text' : 'manual'; } catch { return 'manual'; }
}
export const useEntryPreference = create<{mode: EntryMode; setMode: (mode: EntryMode) => void}>((set) => ({
  mode: readEntryMode(),
  setMode(mode) {
    try { localStorage.setItem(entryModeKey, mode); } catch { /* Session remains usable without persistent preferences. */ }
    set({mode});
  },
}));
