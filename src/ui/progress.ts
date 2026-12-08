// Progress kept in this browser (localStorage): no accounts in v1.
import { useSyncExternalStore } from 'react';

const KEY = 'molecule-lab-progress-v1';
type Progress = Record<string, Record<string, boolean>>;

let cache: Progress = load();
const listeners = new Set<() => void>();

function load(): Progress {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Progress;
  } catch {
    return {};
  }
}

export function record(module: string, item: string, right = true) {
  cache = { ...cache, [module]: { ...(cache[module] ?? {}), [item]: right || !!cache[module]?.[item] } };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}

export function resetProgress() {
  cache = {};
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => cache,
  );
}

const NOTES = 'molecule-lab-answers-v1';
export function loadAnswer(id: string): string {
  try {
    return (JSON.parse(localStorage.getItem(NOTES) ?? '{}') as Record<string, string>)[id] ?? '';
  } catch {
    return '';
  }
}
export function saveAnswer(id: string, text: string) {
  try {
    const all = JSON.parse(localStorage.getItem(NOTES) ?? '{}') as Record<string, string>;
    all[id] = text;
    localStorage.setItem(NOTES, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}
