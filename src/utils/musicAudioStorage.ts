const MUSIC_DB_NAME = 'mini_phone_music_db_v1';
const MUSIC_STORE_NAME = 'audio_blobs';
const MUSIC_DB_VERSION = 1;

function openMusicDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('当前浏览器环境不支持离线音频存储'));
      return;
    }
    const req = window.indexedDB.open(MUSIC_DB_NAME, MUSIC_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MUSIC_STORE_NAME)) {
        db.createObjectStore(MUSIC_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('打开本地音频库失败'));
  });
}

export async function saveLocalAudioBlob(
  trackId: string,
  blob: Blob
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const db = await openMusicDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MUSIC_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MUSIC_STORE_NAME);
      const putReq = store.put(blob, trackId);
      putReq.onerror = () => reject(putReq.error ?? new Error('写入失败'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('写入事务失败'));
      tx.onabort = () => reject(tx.error ?? new Error('写入被中止'));
    });
    db.close();
    return { ok: true };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'QuotaExceededError') {
      return {
        ok: false,
        error: '浏览器离线存储空间不足，请删除部分占用较大的歌曲后重试',
      };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : '保存本地音频失败',
    };
  }
}

export async function loadLocalAudioBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openMusicDb();
    const result = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(MUSIC_STORE_NAME, 'readonly');
      const store = tx.objectStore(MUSIC_STORE_NAME);
      const getReq = store.get(trackId);
      getReq.onsuccess = () => {
        const val = getReq.result;
        resolve(val instanceof Blob ? val : null);
      };
      getReq.onerror = () => reject(getReq.error ?? new Error('读取失败'));
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteLocalAudioBlob(trackId: string): Promise<void> {
  try {
    const db = await openMusicDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MUSIC_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MUSIC_STORE_NAME);
      store.delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('删除失败'));
    });
    db.close();
  } catch {
    // Ignore cleanup failures
  }
}

export async function clearAllLocalAudioBlobs(): Promise<void> {
  try {
    const db = await openMusicDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MUSIC_STORE_NAME, 'readwrite');
      tx.objectStore(MUSIC_STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('清空失败'));
    });
    db.close();
  } catch {
    // Ignore cleanup failures
  }
}

const AUDIO_EXT_RE = /\.(mp3|m4a|flac|wav|ogg|aac|opus|webm)$/i;

export function isSupportedAudioFile(file: File): boolean {
  if (file.type && file.type.startsWith('audio/')) return true;
  return AUDIO_EXT_RE.test(file.name);
}

export function stripAudioExtension(filename: string): string {
  const trimmed = filename.trim();
  if (!trimmed) return '未命名音频';
  const stripped = trimmed.replace(AUDIO_EXT_RE, '').trim();
  return stripped || trimmed;
}

export function readAudioDurationFromBlob(blob: Blob): Promise<number | undefined> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(undefined);
      return;
    }
    const audio = document.createElement('audio');
    const url = URL.createObjectURL(blob);
    let settled = false;

    const finish = (duration?: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('error', onErr);
      audio.src = '';
      URL.revokeObjectURL(url);
      resolve(duration);
    };

    const onMeta = () => {
      const d = audio.duration;
      finish(Number.isFinite(d) && d > 0 ? Math.round(d) : undefined);
    };

    const onErr = () => finish(undefined);

    const timer = window.setTimeout(() => finish(undefined), 3000);
    audio.preload = 'metadata';
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('error', onErr);
    audio.src = url;
  });
}

export function formatMusicDuration(sec?: number): string {
  if (sec === undefined || !Number.isFinite(sec) || sec <= 0) return '--:--';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function formatMusicBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
