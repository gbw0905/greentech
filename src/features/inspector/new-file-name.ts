import { clearDraft } from "./use-draft";

/** The name typed in the "New file" box, kept for the setup page. It stays out of the address. */
const KEY = "inspector-new-file-name";

export const readNewFileName = () => sessionStorage.getItem(KEY) ?? "";
export const clearNewFileName = () => sessionStorage.removeItem(KEY);
export function startNewFile(name: string) {
  // Details typed for another plant must not end up in this one.
  if (name !== readNewFileName()) clearDraft("setup:new");
  sessionStorage.setItem(KEY, name);
}
