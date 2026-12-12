import { computed, nextTick, ref, watch } from 'vue';
import type { MusicPlayMode, MusicTrackItem } from '../types/models';
import {
  deleteLocalAudioBlob,
  isSupportedAudioFile,
  loadLocalAudioBlob,
  readAudioDurationFromBlob,
  saveLocalAudioBlob,
  stripAudioExtension,
} from '../utils/musicAudioStorage';
import {
  enqueuePersistRaw,
  idbReadAllEntries,
  persistKeyValue,
  pruneOversizedLocalStorageMirrors,
} from '../utils/idbStorage';

const STORAGE_KEYS = {
  tracks: 'mini_phone_music_tracks_v1',
  currentId: 'mini_phone_music_current_id_v1',
  playMode: 'mini_phone_music_mode_v1',
  ballPos: 'mini_phone_music_ball_pos_v1',
} as const;

export const MUSIC_STORAGE_KEYS = Object.values(STORAGE_KEYS);

export interface FloatingBallPosition {
  x: number;
  y: number;
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let bootInitDone = false;
let isHydratingFromIdb = false;
const dirtyKeysDuringBoot = new Set<string>();

function writeJsonStorage<T>(key: string, value: T) {
  if (isHydratingFromIdb) return;
  if (bootInitDone) dirtyKeysDuringBoot.add(key);
  persistKeyValue(key, value);
}

const tracks = ref<MusicTrackItem[]>(
  readJsonStorage<MusicTrackItem[]>(STORAGE_KEYS.tracks, []).filter(
    (item) => item && typeof item.id === 'string' && typeof item.title === 'string'
  )
);

const initialCurrentId = readJsonStorage<string | null>(STORAGE_KEYS.currentId, null);
const currentTrackId = ref<string | null>(
  tracks.value.some((t) => t.id === initialCurrentId)
    ? initialCurrentId
    : tracks.value[0]?.id ?? null
);

const savedPlayMode = readJsonStorage<MusicPlayMode>(STORAGE_KEYS.playMode, 'sequence');
const playMode = ref<MusicPlayMode>(
  savedPlayMode === 'shuffle' || savedPlayMode === 'repeat_one' ? savedPlayMode : 'sequence'
);

const ballPosition = ref<FloatingBallPosition | null>(
  readJsonStorage<FloatingBallPosition | null>(STORAGE_KEYS.ballPos, null)
);

watch(tracks, (val) => writeJsonStorage(STORAGE_KEYS.tracks, val), { deep: true });
watch(currentTrackId, (val) => writeJsonStorage(STORAGE_KEYS.currentId, val));
watch(playMode, (val) => writeJsonStorage(STORAGE_KEYS.playMode, val));
watch(ballPosition, (val) => writeJsonStorage(STORAGE_KEYS.ballPos, val), { deep: true });
bootInitDone = true;

function safeParseMusicJson<T>(raw: string | undefined): T | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export async function hydrateMusicPlayerFromIdb(options?: { forceReload?: boolean }): Promise<void> {
  const forceReload = options?.forceReload === true;
  const entries = await idbReadAllEntries();

  if (!forceReload) {
    for (const key of MUSIC_STORAGE_KEYS) {
      if (entries[key] === undefined) {
        try {
          const legacyRaw = window.localStorage.getItem(key);
          if (legacyRaw) await enqueuePersistRaw(key, legacyRaw);
        } catch {
          // ignore
        }
      }
    }
  }

  const canApply = (key: string) => forceReload || !dirtyKeysDuringBoot.has(key);

  isHydratingFromIdb = true;
  try {
    if (canApply(STORAGE_KEYS.tracks)) {
      const parsed = safeParseMusicJson<MusicTrackItem[]>(entries[STORAGE_KEYS.tracks]);
      if (Array.isArray(parsed)) {
        tracks.value = parsed.filter(
          (item) => item && typeof item.id === 'string' && typeof item.title === 'string'
        );
      } else if (forceReload) {
        tracks.value = [];
      }
    }
    if (canApply(STORAGE_KEYS.currentId)) {
      const parsed = safeParseMusicJson<string | null>(entries[STORAGE_KEYS.currentId]);
      if (parsed !== undefined) {
        currentTrackId.value = tracks.value.some((t) => t.id === parsed)
          ? parsed
          : tracks.value[0]?.id ?? null;
      } else if (forceReload) {
        currentTrackId.value = tracks.value[0]?.id ?? null;
      }
    }
    if (canApply(STORAGE_KEYS.playMode)) {
      const parsed = safeParseMusicJson<MusicPlayMode>(entries[STORAGE_KEYS.playMode]);
      if (parsed === 'shuffle' || parsed === 'repeat_one' || parsed === 'sequence') {
        playMode.value = parsed;
      } else if (forceReload) {
        playMode.value = 'sequence';
      }
    }
    if (canApply(STORAGE_KEYS.ballPos)) {
      const parsed = safeParseMusicJson<FloatingBallPosition | null>(entries[STORAGE_KEYS.ballPos]);
      if (parsed !== undefined) ballPosition.value = parsed;
      else if (forceReload) ballPosition.value = null;
    }

    await nextTick();
  } finally {
    isHydratingFromIdb = false;
  }

  pruneOversizedLocalStorageMirrors(MUSIC_STORAGE_KEYS);
}

void hydrateMusicPlayerFromIdb();

const isPlaying = ref(false);
const hasActiveSession = ref(false);
const currentTimeSec = ref(0);
const durationSec = ref(0);
const isLoadingTrack = ref(false);
const playbackError = ref('');
const isPlayerViewVisible = ref(false);

let audioEl: HTMLAudioElement | null = null;
let loadedTrackId: string | null = null;
let activeObjectUrl: string | null = null;
let loadGeneration = 0;
let isSeeking = false;

const currentTrack = computed<MusicTrackItem | null>(
  () => tracks.value.find((t) => t.id === currentTrackId.value) ?? null
);

const totalLocalBytes = computed(() =>
  tracks.value.reduce(
    (sum, t) => sum + (t.sourceType === 'local' ? t.fileSizeBytes ?? 0 : 0),
    0
  )
);

function revokeActiveObjectUrl() {
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
}

function updateMediaSessionMetadata(track: MusicTrackItem | null) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    if (!track) {
      navigator.mediaSession.metadata = null;
      return;
    }
    if (typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist || (track.sourceType === 'local' ? '本地音乐' : '网络直链'),
        album: '小手机音乐播放器',
      });
    }
  } catch {
    // Ignore browsers with partial MediaSession support
  }
}

function ensureAudioElement(): HTMLAudioElement {
  if (audioEl) return audioEl;
  const el = new Audio();
  el.preload = 'metadata';

  el.addEventListener('timeupdate', () => {
    if (!isSeeking) {
      currentTimeSec.value = Number.isFinite(el.currentTime) ? el.currentTime : 0;
    }
  });

  el.addEventListener('loadedmetadata', () => {
    const d = el.duration;
    if (Number.isFinite(d) && d > 0) {
      durationSec.value = d;
      if (loadedTrackId) {
        const target = tracks.value.find((t) => t.id === loadedTrackId);
        if (target && !target.durationSec) {
          target.durationSec = Math.round(d);
        }
      }
    }
  });

  el.addEventListener('durationchange', () => {
    const d = el.duration;
    if (Number.isFinite(d) && d > 0) {
      durationSec.value = d;
    }
  });

  el.addEventListener('play', () => {
    isPlaying.value = true;
    hasActiveSession.value = true;
    playbackError.value = '';
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // Ignore
      }
    }
  });

  el.addEventListener('pause', () => {
    isPlaying.value = false;
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'paused';
      } catch {
        // Ignore
      }
    }
  });

  el.addEventListener('ended', () => {
    if (playMode.value === 'repeat_one' && currentTrack.value) {
      el.currentTime = 0;
      currentTimeSec.value = 0;
      void el.play().catch(() => {
        isPlaying.value = false;
      });
      return;
    }
    void nextTrack(true);
  });

  el.addEventListener('error', () => {
    isLoadingTrack.value = false;
    isPlaying.value = false;
    if (el.src) {
      playbackError.value =
        '音频加载失败，请确认文件未损坏或直链可直接访问（部分链接可能受防盗链/跨域限制）';
    }
  });

  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        void togglePlayPause();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        void togglePlayPause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        void prevTrack();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        void nextTrack(false);
      });
    } catch {
      // Ignore unsupported mediaSession actions
    }
  }

  audioEl = el;
  return el;
}

async function loadAndOptionallyPlay(track: MusicTrackItem, autoplay: boolean) {
  const gen = ++loadGeneration;
  const el = ensureAudioElement();

  playbackError.value = '';
  isLoadingTrack.value = true;
  currentTrackId.value = track.id;
  currentTimeSec.value = 0;
  durationSec.value = track.durationSec ?? 0;

  try {
    let resolvedSrc = '';
    if (track.sourceType === 'local') {
      const blob = await loadLocalAudioBlob(track.id);
      if (gen !== loadGeneration) return;
      if (!blob) {
        isLoadingTrack.value = false;
        isPlaying.value = false;
        playbackError.value = '本地音频缓存已缺失，请重新导入该歌曲';
        return;
      }
      revokeActiveObjectUrl();
      activeObjectUrl = URL.createObjectURL(blob);
      resolvedSrc = activeObjectUrl;
    } else {
      const url = track.audioUrl?.trim() ?? '';
      if (!url) {
        isLoadingTrack.value = false;
        isPlaying.value = false;
        playbackError.value = '直链地址为空';
        return;
      }
      revokeActiveObjectUrl();
      resolvedSrc = url;
    }

    if (gen !== loadGeneration) return;
    loadedTrackId = track.id;
    el.src = resolvedSrc;
    el.load();
    updateMediaSessionMetadata(track);

    if (autoplay) {
      hasActiveSession.value = true;
      await el.play();
    }
  } catch (err) {
    if (gen !== loadGeneration) return;
    isPlaying.value = false;
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      playbackError.value = '浏览器拦截了自动播放，请再点一次播放按钮';
    } else if (!playbackError.value) {
      playbackError.value = '无法播放该音频，请检查文件格式或直链是否有效';
    }
  } finally {
    if (gen === loadGeneration) {
      isLoadingTrack.value = false;
    }
  }
}

async function playTrack(trackId: string) {
  const target = tracks.value.find((t) => t.id === trackId);
  if (!target) return;
  if (loadedTrackId === target.id && audioEl?.src) {
    playbackError.value = '';
    hasActiveSession.value = true;
    try {
      await audioEl.play();
    } catch {
      playbackError.value = '无法继续播放，请尝试重新点击';
    }
    return;
  }
  await loadAndOptionallyPlay(target, true);
}

async function togglePlayPause() {
  if (tracks.value.length === 0) return;
  const target = currentTrack.value ?? tracks.value[0];
  if (!target) return;

  if (loadedTrackId !== target.id || !audioEl?.src) {
    await loadAndOptionallyPlay(target, true);
    return;
  }

  if (audioEl.paused) {
    hasActiveSession.value = true;
    try {
      await audioEl.play();
    } catch {
      playbackError.value = '播放失败，请重试';
    }
  } else {
    audioEl.pause();
  }
}

function pickRandomTrackIndex(excludeIdx: number, len: number): number {
  if (len <= 1) return 0;
  let nextIdx = Math.floor(Math.random() * len);
  if (nextIdx === excludeIdx) {
    nextIdx = (excludeIdx + 1 + Math.floor(Math.random() * (len - 1))) % len;
  }
  return nextIdx;
}

async function nextTrack(fromEnded = false) {
  const list = tracks.value;
  if (list.length === 0) return;

  const curIdx = list.findIndex((t) => t.id === currentTrackId.value);
  let targetIdx = 0;

  if (playMode.value === 'shuffle') {
    targetIdx = pickRandomTrackIndex(curIdx, list.length);
  } else {
    targetIdx = curIdx >= 0 ? (curIdx + 1) % list.length : 0;
  }

  const next = list[targetIdx];
  if (!next) return;

  if (next.id === loadedTrackId && audioEl?.src && fromEnded) {
    audioEl.currentTime = 0;
    currentTimeSec.value = 0;
    await audioEl.play().catch(() => {
      isPlaying.value = false;
    });
    return;
  }

  await loadAndOptionallyPlay(next, true);
}

async function prevTrack() {
  const list = tracks.value;
  if (list.length === 0) return;

  if (audioEl && audioEl.currentTime > 4 && loadedTrackId === currentTrackId.value) {
    audioEl.currentTime = 0;
    currentTimeSec.value = 0;
    return;
  }

  const curIdx = list.findIndex((t) => t.id === currentTrackId.value);
  const targetIdx =
    playMode.value === 'shuffle'
      ? pickRandomTrackIndex(curIdx, list.length)
      : curIdx > 0
        ? curIdx - 1
        : list.length - 1;

  const prev = list[targetIdx];
  if (!prev) return;
  await loadAndOptionallyPlay(prev, true);
}

function cyclePlayMode() {
  if (playMode.value === 'sequence') {
    playMode.value = 'shuffle';
  } else if (playMode.value === 'shuffle') {
    playMode.value = 'repeat_one';
  } else {
    playMode.value = 'sequence';
  }
}

function beginSeek() {
  isSeeking = true;
}

function previewSeek(sec: number) {
  currentTimeSec.value = Math.max(0, sec);
}

function commitSeek(sec: number) {
  isSeeking = false;
  const clamped = Math.max(0, Number.isFinite(sec) ? sec : 0);
  currentTimeSec.value = clamped;
  if (audioEl && audioEl.src) {
    try {
      const maxD = Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : clamped;
      audioEl.currentTime = Math.min(clamped, maxD);
    } catch {
      // Ignore seek errors before metadata is ready
    }
  }
}

function seekTo(sec: number) {
  commitSeek(sec);
}

function stopAndDismissSession() {
  loadGeneration += 1;
  if (audioEl) {
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
  }
  loadedTrackId = null;
  revokeActiveObjectUrl();
  isPlaying.value = false;
  hasActiveSession.value = false;
  isLoadingTrack.value = false;
  currentTimeSec.value = 0;
  playbackError.value = '';
  updateMediaSessionMetadata(null);
}

async function importLocalFiles(
  fileList: FileList | File[]
): Promise<{ importedCount: number; skippedCount: number; errorMessage?: string }> {
  const files = Array.from(fileList);
  let importedCount = 0;
  let skippedCount = 0;
  let lastError: string | undefined;

  for (const file of files) {
    if (!isSupportedAudioFile(file)) {
      skippedCount += 1;
      continue;
    }

    const id = `trk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const saveRes = await saveLocalAudioBlob(id, file);
    if (!saveRes.ok) {
      lastError = saveRes.error;
      break;
    }

    const duration = await readAudioDurationFromBlob(file);
    const item: MusicTrackItem = {
      id,
      title: stripAudioExtension(file.name),
      sourceType: 'local',
      mimeType: file.type || 'audio/mpeg',
      fileSizeBytes: file.size,
      durationSec: duration,
      addedAt: Date.now(),
    };
    tracks.value.push(item);
    importedCount += 1;

    if (!currentTrackId.value) {
      currentTrackId.value = item.id;
    }
  }

  return { importedCount, skippedCount, errorMessage: lastError };
}

function addUrlTrack(input: {
  url: string;
  title?: string;
  artist?: string;
}): { ok: true; track: MusicTrackItem } | { ok: false; error: string } {
  const trimmedUrl = input.url.trim();
  if (!trimmedUrl) {
    return { ok: false, error: '请输入音频直链地址' };
  }
  if (!/^https?:\/\/\S+/i.test(trimmedUrl)) {
    return { ok: false, error: '直链需以 http:// 或 https:// 开头' };
  }

  let fallbackTitle = '在线音频';
  try {
    const parsed = new URL(trimmedUrl);
    const lastSeg = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() ?? '');
    if (lastSeg) {
      fallbackTitle = stripAudioExtension(lastSeg);
    }
  } catch {
    return { ok: false, error: '音频链接格式无效，请检查后重试' };
  }

  const track: MusicTrackItem = {
    id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: input.title?.trim() || fallbackTitle,
    artist: input.artist?.trim() || undefined,
    sourceType: 'url',
    audioUrl: trimmedUrl,
    addedAt: Date.now(),
  };

  tracks.value.push(track);
  if (!currentTrackId.value) {
    currentTrackId.value = track.id;
  }
  return { ok: true, track };
}

function renameTrack(trackId: string, title: string, artist?: string) {
  const target = tracks.value.find((t) => t.id === trackId);
  if (!target) return;
  const nextTitle = title.trim();
  if (!nextTitle) return;
  target.title = nextTitle;
  target.artist = artist?.trim() || undefined;
  if (currentTrackId.value === trackId) {
    updateMediaSessionMetadata(target);
  }
}

async function removeTrack(trackId: string) {
  const idx = tracks.value.findIndex((t) => t.id === trackId);
  if (idx < 0) return;
  const removed = tracks.value[idx];
  const wasCurrent = currentTrackId.value === trackId;
  const wasPlaying = isPlaying.value;

  tracks.value.splice(idx, 1);
  if (removed.sourceType === 'local') {
    await deleteLocalAudioBlob(trackId);
  }

  if (wasCurrent) {
    if (tracks.value.length === 0) {
      currentTrackId.value = null;
      stopAndDismissSession();
    } else {
      const nextIdx = Math.min(idx, tracks.value.length - 1);
      const next = tracks.value[nextIdx];
      currentTrackId.value = next.id;
      if (wasPlaying) {
        await loadAndOptionallyPlay(next, true);
      } else {
        loadedTrackId = null;
        if (audioEl) {
          audioEl.pause();
          audioEl.removeAttribute('src');
          audioEl.load();
        }
        revokeActiveObjectUrl();
        currentTimeSec.value = 0;
        durationSec.value = next.durationSec ?? 0;
      }
    }
  }
}

function setPlayerViewVisible(visible: boolean) {
  isPlayerViewVisible.value = visible;
}

function setBallPosition(pos: FloatingBallPosition) {
  ballPosition.value = { x: pos.x, y: pos.y };
}

export function useMusicPlayer() {
  return {
    tracks,
    currentTrackId,
    currentTrack,
    playMode,
    isPlaying,
    hasActiveSession,
    currentTimeSec,
    durationSec,
    isLoadingTrack,
    playbackError,
    isPlayerViewVisible,
    ballPosition,
    totalLocalBytes,
    playTrack,
    togglePlayPause,
    nextTrack,
    prevTrack,
    cyclePlayMode,
    beginSeek,
    previewSeek,
    commitSeek,
    seekTo,
    stopAndDismissSession,
    importLocalFiles,
    addUrlTrack,
    renameTrack,
    removeTrack,
    setPlayerViewVisible,
    setBallPosition,
  };
}
