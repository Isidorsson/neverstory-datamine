// Hooks that bridge to systems outside React: localStorage, the tab title and global key presses.
import { useCallback, useEffect, useEffectEvent, useState } from "react";

const STORAGE_PREFIX = "neverstory-datamine:";

/** State mirrored to localStorage. The key is fixed for the component's lifetime: remount with `key` to switch. */
export function usePersistentState<T>(key: string, initial: T, accept: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_PREFIX + key) ?? "null");
      return accept(stored) ? stored : initial;
    } catch {
      return initial; // corrupt or missing entry: start fresh
    }
  });
  const update = useCallback(
    (next: T | ((previous: T) => T)) => {
      setValue((previous) => {
        const resolved = typeof next === "function" ? (next as (p: T) => T)(previous) : next;
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(resolved));
        return resolved;
      });
    },
    [key],
  );
  return [value, update] as const;
}

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/** allowInInput: true for every input, or a predicate to allow it only in some (e.g. one search box). */
export type Hotkey = {
  key: string;
  ctrl?: boolean;
  allowInInput?: boolean | ((target: HTMLElement) => boolean);
  handler: (event: KeyboardEvent) => void;
};

/** Window-level shortcuts. Callers can pass inline handlers: the latest ones always run. */
export function useHotkeys(hotkeys: Hotkey[]): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
    // A modal dialog (search, the menu drawer) keeps the keyboard: only Ctrl shortcuts still reach the page under it.
    const modalOpen = document.querySelector("dialog:modal") !== null;
    for (const hotkey of hotkeys) {
      const ctrlMatches = !!hotkey.ctrl === (event.ctrlKey || event.metaKey);
      if (event.key.toLowerCase() !== hotkey.key.toLowerCase() || !ctrlMatches) continue;
      if (typing && !allowsInput(hotkey, target)) continue;
      if (modalOpen && !hotkey.ctrl) continue;
      event.preventDefault();
      hotkey.handler(event);
      return;
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function allowsInput(hotkey: Hotkey, target: HTMLElement): boolean {
  const allow = hotkey.allowInInput;
  return typeof allow === "function" ? allow(target) : !!allow;
}

export const isStringArray =(value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === "string");

export const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";
