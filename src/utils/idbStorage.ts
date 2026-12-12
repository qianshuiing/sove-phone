import { ref } from 'vue';

const IDB_NAME = 'mini_phone_idb_v1';
const IDB_VERSION = 1;
const IDB_STORE = 'kv_store';

// Keys smaller than this limit can also be mirrored to localStorage for instant synchronous initial paint.
// Larger keys (chats, memories, avatars, wallpapers, stickers) live authoritatively in IndexedDB.
const LOCAL_MIRROR_LIMIT_BYTES = 90 * 1024;

export interface StorageAlertState {
  message: string;
  at: number;
}

export interface StorageMetricsState {
  backend: 'indexeddb' | 'localstorage';
  usageBytes: number;
  quotaBytes: number;
  persistent: boolean;
}

export const storageAlert = ref<StorageAlertState | null>(null);
export const storageMetrics = ref<StorageMetricsState>({
  backend: typeof indexedDB !== 'undefined' ? 'indexeddb' : 'localstorage',
  usageBytes: 0,
  quotaBytes: 0,
  persistent: false,
});

export function dismissStorageAlert() {
  storageAlert.value = null;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
const writeQueueByKey = new Map<string, Promise<void>>();
let persistRequested = false;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    storageMetrics.value.backend = 'localstorage';
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        storageMetrics.value.backend = 'indexeddb';
        if (!persistRequested) {
          persistRequested = true;
          void ensurePersistentStoragePermission();
        }
        resolve(req.result);
      };
      req.onerror = () => {
        storageMetrics.value.backend = 'localstorage';
        resolve(null);
      };
    } catch {
      storageMetrics.value.backend = 'localstorage';
      resolve(null);
    }
  });

  return dbPromise;
}

export async function ensurePersistentStoragePermission(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage) return false;
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted();
      if (already) {
        storageMetrics.value.persistent = true;
        return true;
      }
    }
    if (typeof navigator.storage.persist === 'function') {
      const granted = await navigator.storage.persist();
      storageMetrics.value.persistent = granted;
      return granted;
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}

export async function refreshStorageMetrics(): Promise<StorageMetricsState> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      storageMetrics.value = {
        ...storageMetrics.value,
        usageBytes: typeof est.usage === 'number' ? est.usage : 0,
        quotaBytes: typeof est.quota === 'number' ? est.quota : 0,
      };
    }
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      storageMetrics.value.persistent = await navigator.storage.persisted();
    }
  } catch {
    // Ignore estimate failure
  }
  return storageMetrics.value;
}

export async function idbReadAllEntries(): Promise<Record<string, string>> {
  const db = await openDatabase();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const result: Record<string, string> = {};
      const cursorReq = store.openCursor();

      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            result[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(result);
        }
      };

      cursorReq.onerror = () => resolve(result);
    } catch {
      resolve({});
    }
  });
}

export async function idbWriteRaw(
  key: string,
  rawJson: string
): Promise<{ ok: boolean; error?: string }> {
  const db = await openDatabase();
  if (!db) {
    try {
      window.localStorage.setItem(key, rawJson);
      return { ok: true };
    } catch (err) {
      const msg = formatQuotaError(err);
      storageAlert.value = { message: msg, at: Date.now() };
      return { ok: false, error: msg };
    }
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(rawJson, key);

      tx.oncomplete = () => resolve({ ok: true });
      tx.onerror = () => {
        const msg = formatQuotaError(tx.error);
        storageAlert.value = { message: msg, at: Date.now() };
        resolve({ ok: false, error: msg });
      };
      tx.onabort = () => {
        const msg = formatQuotaError(tx.error);
        storageAlert.value = { message: msg, at: Date.now() };
        resolve({ ok: false, error: msg });
      };
    } catch (err) {
      const msg = formatQuotaError(err);
      storageAlert.value = { message: msg, at: Date.now() };
      resolve({ ok: false, error: msg });
    }
  });
}

export async function idbDeleteKey(key: string): Promise<void> {
  const db = await openDatabase();
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function formatQuotaError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/QuotaExceeded|NS_ERROR_DOM_QUOTA_REACHED|storage/i.test(`${name} ${msg}`)) {
    return '本地数据库存储空间已满或受限，新消息未能保存！建议先在「设置 → 数据备份与存储」导出整机备份并清理部分大图。';
  }
  return `本地数据保存失败（${msg || '未知错误'}），建议立即在「设置 → 数据备份与存储」导出备份以防丢失。`;
}

export function enqueuePersistRaw(
  key: string,
  rawJson: string,
  options?: { mirrorToLocalStorage?: boolean }
): Promise<void> {
  const allowMirror = options?.mirrorToLocalStorage !== false;

  // Keep localStorage clean: only mirror compact payloads so 5MB localStorage never fills up
  if (allowMirror && rawJson.length <= LOCAL_MIRROR_LIMIT_BYTES) {
    try {
      window.localStorage.setItem(key, rawJson);
    } catch {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
  } else {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  const prev = writeQueueByKey.get(key) ?? Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(async () => {
      await idbWriteRaw(key, rawJson);
    });

  writeQueueByKey.set(key, next);
  return next;
}

export function persistKeyValue<T>(
  key: string,
  value: T,
  options?: { mirrorToLocalStorage?: boolean }
) {
  let rawJson = '';
  try {
    rawJson = JSON.stringify(value);
  } catch (err) {
    storageAlert.value = {
      message: `数据序列化失败，未保存（${err instanceof Error ? err.message : '未知错误'}）`,
      at: Date.now(),
    };
    return;
  }

  void enqueuePersistRaw(key, rawJson, options);
}

export async function flushAllPendingWrites(): Promise<void> {
  const pending = Array.from(writeQueueByKey.values());
  if (pending.length === 0) return;
  await Promise.allSettled(pending);
}

export function pruneOversizedLocalStorageMirrors(keys: readonly string[]): number {
  let freedBytes = 0;
  for (const key of keys) {
    try {
      const val = window.localStorage.getItem(key);
      if (val && val.length > LOCAL_MIRROR_LIMIT_BYTES) {
        freedBytes += val.length * 2;
        window.localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
  }
  return freedBytes;
}
