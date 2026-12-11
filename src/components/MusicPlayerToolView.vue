<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  Check,
  Disc3,
  Link2,
  ListOrdered,
  Music,
  Pause,
  Pencil,
  Play,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next';
import { useMusicPlayer } from '../composables/useMusicPlayer';
import type { MusicTrackItem } from '../types/models';
import { formatMusicBytes, formatMusicDuration } from '../utils/musicAudioStorage';

const player = useMusicPlayer();

const fileInputRef = ref<HTMLInputElement | null>(null);
const showUrlForm = ref(false);
const urlInput = ref('');
const urlTitleInput = ref('');
const urlArtistInput = ref('');
const isImporting = ref(false);
const noticeMsg = ref('');
const errorMsg = ref('');

const editingTrackId = ref<string | null>(null);
const editTitleDraft = ref('');
const editArtistDraft = ref('');
const confirmingDeleteTrackId = ref<string | null>(null);

let noticeTimer: number | null = null;

onMounted(() => {
  player.setPlayerViewVisible(true);
});

onBeforeUnmount(() => {
  player.setPlayerViewVisible(false);
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
});

function showNotice(msg: string) {
  noticeMsg.value = msg;
  errorMsg.value = '';
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    if (noticeMsg.value === msg) noticeMsg.value = '';
  }, 2600);
}

const currentTrack = computed(() => player.currentTrack.value);
const effectiveDuration = computed(() => {
  if (player.durationSec.value > 0) return player.durationSec.value;
  return currentTrack.value?.durationSec ?? 0;
});

const sliderMax = computed(() => (effectiveDuration.value > 0 ? effectiveDuration.value : 100));
const sliderValue = computed(() => {
  if (effectiveDuration.value <= 0) return 0;
  return Math.min(player.currentTimeSec.value, effectiveDuration.value);
});
const progressPercent = computed(() => {
  if (effectiveDuration.value <= 0) return 0;
  return Math.max(0, Math.min(100, (sliderValue.value / effectiveDuration.value) * 100));
});

const playModeLabel = computed(() => {
  if (player.playMode.value === 'shuffle') return '随机播放';
  if (player.playMode.value === 'repeat_one') return '单曲循环';
  return '顺序循环';
});

const playlistSummaryText = computed(() => {
  const count = player.tracks.value.length;
  const bytes = player.totalLocalBytes.value;
  if (bytes > 0) {
    return `${count} 首 · ${formatMusicBytes(bytes)}`;
  }
  return `${count} 首`;
});

function triggerFileImport() {
  fileInputRef.value?.click();
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement | null;
  const files = input?.files;
  if (!files || files.length === 0) return;

  isImporting.value = true;
  errorMsg.value = '';
  try {
    const res = await player.importLocalFiles(files);
    if (res.errorMessage) {
      errorMsg.value = res.errorMessage;
    } else if (res.importedCount > 0) {
      const skippedHint = res.skippedCount > 0 ? `（跳过 ${res.skippedCount} 个非音频文件）` : '';
      showNotice(`已离线导入 ${res.importedCount} 首歌曲${skippedHint}`);
    } else if (res.skippedCount > 0) {
      errorMsg.value = '所选文件不是支持的音频格式（支持 MP3 / M4A / FLAC / WAV / OGG / AAC）';
    }
  } finally {
    isImporting.value = false;
    if (input) input.value = '';
  }
}

function handleAddUrlSubmit() {
  errorMsg.value = '';
  const res = player.addUrlTrack({
    url: urlInput.value,
    title: urlTitleInput.value,
    artist: urlArtistInput.value,
  });
  if (!res.ok) {
    errorMsg.value = res.error;
    return;
  }
  urlInput.value = '';
  urlTitleInput.value = '';
  urlArtistInput.value = '';
  showUrlForm.value = false;
  showNotice(`已添加「${res.track.title}」`);
}

function startEditTrack(track: MusicTrackItem) {
  editingTrackId.value = track.id;
  editTitleDraft.value = track.title;
  editArtistDraft.value = track.artist ?? '';
  confirmingDeleteTrackId.value = null;
}

function saveEditTrack(trackId: string) {
  if (!editTitleDraft.value.trim()) {
    errorMsg.value = '歌名不能为空';
    return;
  }
  player.renameTrack(trackId, editTitleDraft.value, editArtistDraft.value);
  editingTrackId.value = null;
}

function cancelEditTrack() {
  editingTrackId.value = null;
}

async function confirmRemoveTrack(trackId: string) {
  confirmingDeleteTrackId.value = null;
  await player.removeTrack(trackId);
}

function handleSeekStart() {
  player.beginSeek();
}

function handleSeekInput(event: Event) {
  const val = Number((event.target as HTMLInputElement).value);
  player.previewSeek(val);
}

function handleSeekCommit(event: Event) {
  const val = Number((event.target as HTMLInputElement).value);
  player.commitSeek(val);
}
</script>

<template>
  <div class="flex h-full flex-col bg-theme-bg text-theme-ink">
    <input
      ref="fileInputRef"
      type="file"
      multiple
      accept=".mp3,.m4a,.flac,.wav,.ogg,.aac,.opus,audio/*"
      class="hidden"
      @change="handleFileChange"
    />

    <!-- Status Banners -->
    <div
      v-if="noticeMsg"
      class="shrink-0 border-b border-theme-border bg-theme-tint/85 px-4 py-1.5 text-center text-xs text-theme-accent-deep"
    >
      {{ noticeMsg }}
    </div>
    <div
      v-if="errorMsg || player.playbackError.value"
      class="flex shrink-0 items-center justify-between gap-2 border-b border-[#E8D6D3] bg-[#F7ECEA] px-3.5 py-2 text-xs text-[#8C453E]"
    >
      <span class="min-w-0 flex-1 leading-snug">
        {{ errorMsg || player.playbackError.value }}
      </span>
      <button
        type="button"
        aria-label="关闭提示"
        class="shrink-0 p-1"
        @click="
          errorMsg = '';
          player.playbackError.value = '';
        "
      >
        <X :size="14" />
      </button>
    </div>

    <div class="flex-1 overflow-y-auto overscroll-contain px-4 pb-16 pt-3">
      <!-- Now Playing Card -->
      <section
        aria-label="当前播放"
        class="rounded-3xl border border-theme-border bg-theme-surface p-4"
      >
        <div class="flex items-center gap-3.5">
          <div
            class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep"
          >
            <Disc3
              :size="28"
              :stroke-width="1.8"
              :class="player.isPlaying.value ? 'animate-spin [animation-duration:6s]' : ''"
            />
          </div>

          <div class="min-w-0 flex-1">
            <h2 class="truncate text-base font-semibold text-theme-ink">
              {{ currentTrack ? currentTrack.title : '尚未选择歌曲' }}
            </h2>
            <p class="mt-0.5 truncate text-xs text-theme-ink-muted">
              <template v-if="currentTrack">
                <span>{{ currentTrack.artist || (currentTrack.sourceType === 'local' ? '本地离线音乐' : '在线直链') }}</span>
                <span aria-hidden="true"> · </span>
                <span>{{ currentTrack.sourceType === 'local' ? '本地存储' : '直链' }}</span>
                <template v-if="player.isLoadingTrack.value">
                  <span aria-hidden="true"> · </span>
                  <span>加载中...</span>
                </template>
              </template>
              <template v-else>
                导入本地音频或添加直链即可播放，退出可后台续播
              </template>
            </p>
          </div>
        </div>

        <!-- Progress Slider -->
        <div class="mt-4">
          <div class="relative flex h-6 items-center">
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-theme-surface-muted">
              <div
                class="h-full bg-theme-accent transition-[width] duration-75"
                :style="{ width: `${progressPercent}%` }"
              />
            </div>
            <input
              type="range"
              aria-label="播放进度"
              min="0"
              :max="sliderMax"
              step="0.5"
              :value="sliderValue"
              :disabled="!currentTrack || effectiveDuration <= 0"
              class="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              @pointerdown="handleSeekStart"
              @input="handleSeekInput"
              @change="handleSeekCommit"
            />
          </div>
          <div class="flex items-center justify-between text-[11px] text-theme-ink-muted tabular-nums">
            <span>{{ formatMusicDuration(sliderValue) }}</span>
            <span>{{ formatMusicDuration(effectiveDuration) }}</span>
          </div>
        </div>

        <!-- Transport Controls -->
        <div class="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            :title="`切换播放模式（当前：${playModeLabel}）`"
            :aria-label="`切换播放模式，当前${playModeLabel}`"
            class="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs font-medium text-theme-ink-muted transition-colors hover:text-theme-ink active:scale-95"
            @click="player.cyclePlayMode()"
          >
            <Shuffle v-if="player.playMode.value === 'shuffle'" :size="15" class="text-theme-accent-deep" />
            <Repeat1 v-else-if="player.playMode.value === 'repeat_one'" :size="15" class="text-theme-accent-deep" />
            <ListOrdered v-else :size="15" class="text-theme-accent-deep" />
            <span class="whitespace-nowrap">{{ playModeLabel }}</span>
          </button>

          <div class="flex items-center gap-2">
            <button
              type="button"
              aria-label="上一首"
              :disabled="player.tracks.value.length === 0"
              class="flex h-11 w-11 items-center justify-center rounded-2xl border border-theme-border bg-theme-surface-soft text-theme-ink transition-colors hover:bg-theme-tint-hover active:scale-95 disabled:opacity-40"
              @click="player.prevTrack()"
            >
              <SkipBack :size="18" />
            </button>

            <button
              type="button"
              :aria-label="player.isPlaying.value ? '暂停' : '播放'"
              :disabled="player.tracks.value.length === 0"
              class="flex h-12 w-12 items-center justify-center rounded-2xl bg-theme-accent text-theme-on-accent shadow-xs transition-colors hover:bg-theme-accent-deep active:scale-95 disabled:opacity-40"
              @click="player.togglePlayPause()"
            >
              <Pause v-if="player.isPlaying.value" :size="21" />
              <Play v-else :size="21" class="translate-x-0.5" />
            </button>

            <button
              type="button"
              aria-label="下一首"
              :disabled="player.tracks.value.length === 0"
              class="flex h-11 w-11 items-center justify-center rounded-2xl border border-theme-border bg-theme-surface-soft text-theme-ink transition-colors hover:bg-theme-tint-hover active:scale-95 disabled:opacity-40"
              @click="player.nextTrack(false)"
            >
              <SkipForward :size="18" />
            </button>
          </div>
        </div>
      </section>

      <!-- Import Actions -->
      <div class="mt-3 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          :disabled="isImporting"
          class="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-theme-border bg-theme-surface px-3 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-98 disabled:opacity-50"
          @click="triggerFileImport"
        >
          <Upload :size="15" />
          <span class="whitespace-nowrap">{{ isImporting ? '导入中...' : '导入本地音频' }}</span>
        </button>

        <button
          type="button"
          class="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-medium transition-colors active:scale-98"
          :class="
            showUrlForm
              ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
              : 'border-theme-border bg-theme-surface text-theme-accent-deep hover:bg-theme-tint-hover'
          "
          @click="showUrlForm = !showUrlForm"
        >
          <Link2 :size="15" />
          <span class="whitespace-nowrap">添加直链</span>
        </button>
      </div>

      <!-- Inline Add URL Form -->
      <form
        v-if="showUrlForm"
        class="mt-2.5 space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft p-3"
        @submit.prevent="handleAddUrlSubmit"
      >
        <input
          v-model="urlInput"
          type="url"
          required
          placeholder="音频直链（例如：https://.../song.mp3）"
          class="min-h-[40px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
        />
        <div class="grid grid-cols-2 gap-2">
          <input
            v-model="urlTitleInput"
            type="text"
            placeholder="歌名（可留空自动识别）"
            class="min-h-[40px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
          <input
            v-model="urlArtistInput"
            type="text"
            placeholder="歌手/备注（可选）"
            class="min-h-[40px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>
        <div class="flex justify-end gap-2 pt-0.5">
          <button
            type="button"
            class="min-h-[36px] rounded-xl border border-theme-border bg-theme-surface px-3 text-xs font-medium text-theme-ink-muted hover:text-theme-ink"
            @click="showUrlForm = false"
          >
            取消
          </button>
          <button
            type="submit"
            class="min-h-[36px] rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
          >
            加入歌单
          </button>
        </div>
      </form>

      <!-- Playlist Section -->
      <section aria-label="播放列表" class="mt-4">
        <div class="mb-2 flex items-baseline justify-between px-0.5">
          <h3 class="text-xs font-semibold text-theme-accent-deep">播放列表</h3>
          <span class="text-[11px] text-theme-ink-muted tabular-nums">
            {{ playlistSummaryText }}
          </span>
        </div>

        <div
          v-if="player.tracks.value.length === 0"
          class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-theme-border py-10 text-center"
        >
          <Music :size="24" :stroke-width="1.8" class="text-theme-ink-muted" />
          <p class="mt-2.5 text-sm font-medium text-theme-ink">歌单还是空的</p>
          <p class="mt-1 max-w-[240px] text-xs leading-relaxed text-theme-ink-muted">
            导入本地 MP3 / M4A / FLAC / WAV，或添加音频直链；点播后切去聊天或小岛也会继续后台播放
          </p>
        </div>

        <div v-else class="space-y-2">
          <div
            v-for="(track, idx) in player.tracks.value"
            :key="track.id"
            class="rounded-2xl border transition-colors"
            :class="
              currentTrack?.id === track.id
                ? 'border-theme-accent/55 bg-theme-tint/75'
                : 'border-theme-border bg-theme-surface-soft/85'
            "
          >
            <!-- Edit Track Inline -->
            <div v-if="editingTrackId === track.id" class="space-y-2 p-3">
              <div class="grid grid-cols-2 gap-2">
                <input
                  v-model="editTitleDraft"
                  type="text"
                  placeholder="歌曲名称"
                  class="min-h-[36px] rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                />
                <input
                  v-model="editArtistDraft"
                  type="text"
                  placeholder="歌手/备注"
                  class="min-h-[36px] rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                />
              </div>
              <div class="flex justify-end gap-1.5">
                <button
                  type="button"
                  class="flex min-h-[32px] items-center gap-1 rounded-lg border border-theme-border bg-theme-surface px-2.5 text-xs text-theme-ink-muted"
                  @click="cancelEditTrack"
                >
                  <X :size="13" />
                  <span>取消</span>
                </button>
                <button
                  type="button"
                  class="flex min-h-[32px] items-center gap-1 rounded-lg bg-theme-accent px-2.5 text-xs font-medium text-theme-on-accent"
                  @click="saveEditTrack(track.id)"
                >
                  <Check :size="13" />
                  <span>保存</span>
                </button>
              </div>
            </div>

            <!-- Standard Row -->
            <div v-else class="flex min-h-[54px] items-center gap-2.5 px-3 py-2">
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-3 text-left"
                @click="player.playTrack(track.id)"
              >
                <span
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-medium tabular-nums"
                  :class="
                    currentTrack?.id === track.id
                      ? 'bg-theme-accent text-theme-on-accent'
                      : 'bg-theme-surface text-theme-ink-muted'
                  "
                >
                  <Pause
                    v-if="currentTrack?.id === track.id && player.isPlaying.value"
                    :size="14"
                  />
                  <Play
                    v-else-if="currentTrack?.id === track.id"
                    :size="14"
                    class="translate-x-0.5"
                  />
                  <template v-else>{{ idx + 1 }}</template>
                </span>

                <div class="min-w-0 flex-1">
                  <div
                    class="truncate text-sm font-medium"
                    :class="
                      currentTrack?.id === track.id
                        ? 'text-theme-accent-deep'
                        : 'text-theme-ink'
                    "
                  >
                    {{ track.title }}
                  </div>
                  <div class="mt-0.5 truncate text-[11px] text-theme-ink-muted tabular-nums">
                    <template v-if="track.artist">
                      <span>{{ track.artist }}</span>
                      <span aria-hidden="true"> · </span>
                    </template>
                    <span>{{ track.sourceType === 'local' ? '本地' : '直链' }}</span>
                    <template v-if="track.fileSizeBytes">
                      <span aria-hidden="true"> · </span>
                      <span>{{ formatMusicBytes(track.fileSizeBytes) }}</span>
                    </template>
                    <template v-if="track.durationSec">
                      <span aria-hidden="true"> · </span>
                      <span>{{ formatMusicDuration(track.durationSec) }}</span>
                    </template>
                  </div>
                </div>
              </button>

              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  title="修改名称"
                  aria-label="修改歌曲名称"
                  class="flex h-9 w-9 items-center justify-center rounded-xl text-theme-ink-muted transition-colors hover:bg-theme-surface hover:text-theme-ink"
                  @click.stop="startEditTrack(track)"
                >
                  <Pencil :size="14" />
                </button>

                <button
                  v-if="confirmingDeleteTrackId !== track.id"
                  type="button"
                  title="移除歌曲"
                  aria-label="移除歌曲"
                  class="flex h-9 w-9 items-center justify-center rounded-xl text-[#B4534B] transition-colors hover:bg-[#F7ECEA]"
                  @click.stop="confirmingDeleteTrackId = track.id"
                >
                  <Trash2 :size="14" />
                </button>
                <button
                  v-else
                  type="button"
                  class="flex min-h-[34px] items-center gap-1 rounded-xl bg-[#B4534B] px-2 text-[11px] font-medium text-white"
                  @click.stop="confirmRemoveTrack(track.id)"
                >
                  <Check :size="12" />
                  <span>删</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
