import { useEffect, useState } from "react";

const PREFIX = "draft:";

function readDraft(key: string, fallback: string): string {
  try {
    return sessionStorage.getItem(PREFIX + key) ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Like useState for a text field, but the value is also kept in sessionStorage
 * so it survives the component remounting or the page being re-rendered after
 * the user switches tabs. sessionStorage is scoped to the tab and cleared when
 * the tab closes, so drafts never outlive the browsing session.
 *
 * Do not use it for passwords or other secrets.
 */
export function usePersistedDraft(key: string, initial = "") {
  const [value, setValue] = useState(() => readDraft(key, initial));

  useEffect(() => {
    try {
      if (value === "") sessionStorage.removeItem(PREFIX + key);
      else sessionStorage.setItem(PREFIX + key, value);
    } catch {
      // Storage blocked (private mode, quota): the field still works, it just
      // will not survive a remount.
    }
  }, [key, value]);

  return [value, setValue] as const;
}
