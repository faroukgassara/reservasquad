export interface PersistentStore<T> {
  get: () => T;
  getServerSnapshot: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
}

/**
 * A JSON value in localStorage, shaped for `useSyncExternalStore`: snapshots are
 * cached per raw string so unchanged data keeps the same reference, and changes
 * made in other tabs are picked up through the `storage` event.
 */
export function createPersistentStore<T>(
  key: string,
  fallback: T,
  parse: (value: unknown) => T,
): PersistentStore<T> {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null = null;
  let cachedValue = fallback;

  function get(): T {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return cachedValue;
    }
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      try {
        cachedValue = raw === null ? fallback : parse(JSON.parse(raw));
      } catch {
        cachedValue = fallback;
      }
    }
    return cachedValue;
  }

  function set(value: T) {
    cachedRaw = JSON.stringify(value);
    cachedValue = value;
    try {
      localStorage.setItem(key, cachedRaw);
    } catch {
      // Storage may be full or disabled; keep the in-memory value for this session.
    }
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener: () => void) {
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) listener();
    };
    listeners.add(listener);
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  return { get, getServerSnapshot: () => fallback, set, subscribe };
}
