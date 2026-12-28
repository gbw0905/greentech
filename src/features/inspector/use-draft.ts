import { useState } from "react";

/** Typed but unsaved forms, kept in memory so changing step or document loses nothing. */
const drafts = new Map<string, unknown>();

export const hasDraft = (key: string) => drafts.has(key);
export const readDraft = <T>(key: string) => drafts.get(key) as T | undefined;
export const clearDraft = (key: string) => void drafts.delete(key);

/** Form state that survives leaving the screen. A null key keeps no draft. */
export function useDraft<T extends object>(key: string | null, initial: () => T) {
  const saved = key === null ? undefined : (drafts.get(key) as T | undefined);
  const [value, setValue] = useState<T>(() => saved ?? initial());
  const [unsaved, setUnsaved] = useState(saved !== undefined);
  return {
    value,
    unsaved,
    set(patch: Partial<T> | ((current: T) => Partial<T>)) {
      setUnsaved(true);
      setValue((current) => {
        const next = { ...current, ...(typeof patch === "function" ? patch(current) : patch) };
        if (key !== null) drafts.set(key, next);
        return next;
      });
    },
    clear() {
      if (key !== null) clearDraft(key);
      setUnsaved(false);
    },
  };
}
