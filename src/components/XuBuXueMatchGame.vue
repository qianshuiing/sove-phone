<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import {
  Coins,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import { useXuBuXueStore } from '../composables/useXuBuXueStore';
import type { StudyWordEntry } from '../types/models';
import { speakStudyWord } from '../utils/xubuxueEngine';

const props = defineProps<{
  wrongOnlyMode?: boolean;
}>();

const emit = defineEmits<{
  (e: 'ask-baize', entry: StudyWordEntry): void;
  (e: 'exit-wrong-mode'): void;
}>();

const appStore = useAppStore();
const study = useXuBuXueStore();

interface MatchTile {
  uid: string;
  wordId: string;
  side: 'foreign' | 'meaning';
  label: string;
  subLabel?: string;
  entry: StudyWordEntry;
  cleared: boolean;
}

const tiles = ref<MatchTile[]>([]);
const selectedForeignUid = ref<string | null>(null);
const selectedMeaningUid = ref<string | null>(null);
const mismatchPair = ref<[string, string] | null>(null);
const autoSpeak = ref(true);

const combo = ref(0);
const maxCombo = ref(0);
const attempts = ref(0);
const mistakes = ref(0);
const elapsedSec = ref(0);
const roundFinished = ref(false);
const lastEarnedCoins = ref(0);
const lastMissedEntry = ref<StudyWordEntry | null>(null);
const speakHint = ref('');

let elapsedTimer: number | null = null;
let mismatchTimer: number | null = null;

const sourcePool = computed<StudyWordEntry[]>(() => {
  if (props.wrongOnlyMode) {
    return study.wrongWordsForLanguage.value;
  }
  return study.activeDeckWords.value;
});

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function stopTimer() {
  if (elapsedTimer !== null) {
    window.clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
}

function startNewRound() {
  stopTimer();
  if (mismatchTimer !== null) {
    window.clearTimeout(mismatchTimer);
    mismatchTimer = null;
  }

  selectedForeignUid.value = null;
  selectedMeaningUid.value = null;
  mismatchPair.value = null;
  combo.value = 0;
  maxCombo.value = 0;
  attempts.value = 0;
  mistakes.value = 0;
  elapsedSec.value = 0;
  roundFinished.value = false;
  lastEarnedCoins.value = 0;
  lastMissedEntry.value = null;
  speakHint.value = '';

  const pool = sourcePool.value;
  if (pool.length === 0) {
    tiles.value = [];
    return;
  }

  // Prioritize words that appeared in wrong book for a gentle spaced review
  const wrongMap = study.wrongCounts.value;
  const weighted = [...pool].sort((a, b) => {
    const wa = (wrongMap[a.id] ?? 0) > 0 ? 1 : 0;
    const wb = (wrongMap[b.id] ?? 0) > 0 ? 1 : 0;
    if (wa !== wb && Math.random() < 0.6) return wb - wa;
    return Math.random() - 0.5;
  });

  const picked = weighted.slice(0, Math.min(6, weighted.length));
  const foreignTiles = shuffleArray(
    picked.map((entry) => ({
      uid: `f_${entry.id}_${Math.random().toString(36).slice(2, 5)}`,
      wordId: entry.id,
      side: 'foreign' as const,
      label: entry.word,
      subLabel:
        entry.deckId === 'deck_ja_gojuon'
          ? undefined
          : entry.reading,
      entry,
      cleared: false,
    }))
  );
  const meaningTiles = shuffleArray(
    picked.map((entry) => ({
      uid: `m_${entry.id}_${Math.random().toString(36).slice(2, 5)}`,
      wordId: entry.id,
      side: 'meaning' as const,
      label: entry.meaning,
      entry,
      cleared: false,
    }))
  );

  // Interleave or show two neat aligned columns (left: foreign, right: meaning)
  const combined: MatchTile[] = [];
  for (let i = 0; i < foreignTiles.length; i += 1) {
    combined.push(foreignTiles[i], meaningTiles[i]);
  }
  tiles.value = combined;

  study.currentFocusWord.value = picked[0] ?? null;

  elapsedTimer = window.setInterval(() => {
    if (!roundFinished.value) {
      elapsedSec.value += 1;
    }
  }, 1000);
}

watch(
  [() => study.activeLanguage.value, () => study.activeDeckId.value, () => props.wrongOnlyMode],
  () => {
    startNewRound();
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  stopTimer();
  if (mismatchTimer !== null) window.clearTimeout(mismatchTimer);
});

const foreignColumn = computed(() => tiles.value.filter((t) => t.side === 'foreign'));
const meaningColumn = computed(() => tiles.value.filter((t) => t.side === 'meaning'));
const remainingPairs = computed(() => foreignColumn.value.filter((t) => !t.cleared).length);

async function triggerSpeak(entry: StudyWordEntry) {
  const res = await speakStudyWord({
    text: entry.word,
    language: entry.language,
    preferVoiceApi: study.preferVoiceApi.value,
    voiceApiSettings: appStore.voiceApiSettings.value,
  });
  if (res.notice) {
    speakHint.value = res.notice;
  }
}

function handleTileClick(tile: MatchTile) {
  if (tile.cleared || roundFinished.value || mismatchPair.value) return;

  study.currentFocusWord.value = tile.entry;

  if (tile.side === 'foreign') {
    if (selectedForeignUid.value === tile.uid) {
      selectedForeignUid.value = null;
      return;
    }
    selectedForeignUid.value = tile.uid;
    if (autoSpeak.value) {
      void triggerSpeak(tile.entry);
    }
  } else {
    if (selectedMeaningUid.value === tile.uid) {
      selectedMeaningUid.value = null;
      return;
    }
    selectedMeaningUid.value = tile.uid;
  }

  if (selectedForeignUid.value && selectedMeaningUid.value) {
    evaluatePair(selectedForeignUid.value, selectedMeaningUid.value);
  }
}

function evaluatePair(fUid: string, mUid: string) {
  const fTile = tiles.value.find((t) => t.uid === fUid);
  const mTile = tiles.value.find((t) => t.uid === mUid);
  if (!fTile || !mTile) return;

  attempts.value += 1;

  if (fTile.wordId === mTile.wordId) {
    fTile.cleared = true;
    mTile.cleared = true;
    selectedForeignUid.value = null;
    selectedMeaningUid.value = null;
    combo.value += 1;
    if (combo.value > maxCombo.value) maxCombo.value = combo.value;

    if (props.wrongOnlyMode) {
      study.clearWordWrong(fTile.wordId);
    }

    if (combo.value >= 3) {
      study.setBaizeReaction(
        'proud',
        `哇！已经 ${combo.value} 连击啦，本精灵都要为你鼓掌了~`
      );
    } else {
      study.setBaizeReaction('happy', `配对成功！「${fTile.entry.word}」记稳啦~`);
    }

    if (remainingPairs.value === 0) {
      finishRound();
    }
    return;
  }

  // Mismatch
  mistakes.value += 1;
  combo.value = 0;
  study.recordWordWrong(fTile.wordId);
  lastMissedEntry.value = fTile.entry;
  mismatchPair.value = [fUid, mUid];
  study.setBaizeReaction(
    'encourage',
    `差点就对啦，「${fTile.entry.word}」其实是「${fTile.entry.meaning}」哦，加油！`
  );

  mismatchTimer = window.setTimeout(() => {
    mismatchPair.value = null;
    selectedForeignUid.value = null;
    selectedMeaningUid.value = null;
  }, 520);
}

function finishRound() {
  roundFinished.value = true;
  stopTimer();
  const baseCoins = 12 + Math.max(0, 8 - mistakes.value * 2) + maxCombo.value * 2;
  lastEarnedCoins.value = baseCoins;
  study.addShopCoins(baseCoins);
  study.setBaizeReaction(
    'proud',
    `本局全消达成！赚到 ${baseCoins} 店铺金币，手气真棒！`,
    4500
  );
}

const accuracyPercent = computed(() => {
  if (attempts.value === 0) return 100;
  const correctCount = Math.max(0, attempts.value - mistakes.value);
  return Math.round((correctCount / attempts.value) * 100);
});
</script>

<template>
  <div class="flex min-h-full flex-col gap-3">
    <!-- Top Compact Status Bar -->
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface px-3.5 py-2.5">
      <div class="flex items-center gap-2 text-xs text-theme-ink-muted tabular-nums">
        <span class="font-semibold text-theme-ink">
          {{ wrongOnlyMode ? '错题消除' : '词义消消乐' }}
        </span>
        <span aria-hidden="true">·</span>
        <span>剩 {{ remainingPairs }} 组</span>
        <span aria-hidden="true">·</span>
        <span>{{ elapsedSec }}s</span>
        <template v-if="combo > 1">
          <span aria-hidden="true">·</span>
          <span class="font-semibold text-theme-accent-deep">{{ combo }} 连击</span>
        </template>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          :title="autoSpeak ? '点击外语词自动读音（已开）' : '点击外语词自动读音（已关）'"
          class="flex h-8 w-8 items-center justify-center rounded-xl border border-theme-border bg-theme-surface-soft text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="autoSpeak = !autoSpeak"
        >
          <Volume2 v-if="autoSpeak" :size="15" />
          <VolumeX v-else :size="15" class="text-theme-ink-muted" />
        </button>

        <button
          type="button"
          title="换一组新词"
          class="flex min-h-[32px] items-center gap-1 rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="startNewRound"
        >
          <RotateCcw :size="13" />
          <span>换一组</span>
        </button>
      </div>
    </div>

    <div
      v-if="speakHint"
      class="rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-1.5 text-[11px] text-theme-ink-muted"
    >
      {{ speakHint }}
    </div>

    <!-- Empty State -->
    <div
      v-if="sourcePool.length === 0"
      class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-surface/60 px-5 py-12 text-center"
    >
      <Sparkles :size="24" class="text-theme-accent-deep" />
      <p class="mt-2.5 text-sm font-semibold text-theme-ink">
        {{ wrongOnlyMode ? '当前语言暂无待复习错题' : '当前词库里还没有单词' }}
      </p>
      <p class="mt-1 text-xs leading-relaxed text-theme-ink-muted">
        {{ wrongOnlyMode ? '错题已全部清零，可以切回全部词库继续练习' : '请切换到有词条的词库或先导入词表' }}
      </p>
      <button
        v-if="wrongOnlyMode"
        type="button"
        class="mt-4 min-h-[40px] rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent"
        @click="emit('exit-wrong-mode')"
      >
        返回全部词库
      </button>
    </div>

    <!-- Round Complete Card -->
    <div
      v-else-if="roundFinished"
      class="rounded-3xl border border-theme-border bg-theme-surface p-5 text-center"
    >
      <p class="text-xs font-medium text-theme-accent-deep">本轮配对完成</p>
      <h2 class="mt-1 text-xl font-bold text-theme-ink tabular-nums">
        准确率 {{ accuracyPercent }}%
      </h2>
      <p class="mt-1.5 text-xs text-theme-ink-muted tabular-nums">
        用时 {{ elapsedSec }} 秒 · 最高 {{ maxCombo }} 连击 · 店铺资金 +{{ lastEarnedCoins }} 金币
      </p>

      <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          class="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-theme-accent px-4 text-xs font-semibold text-theme-on-accent hover:bg-theme-accent-deep active:scale-95"
          @click="startNewRound"
        >
          <RotateCcw :size="14" />
          <span>再来一局</span>
        </button>
        <button
          v-if="lastMissedEntry"
          type="button"
          class="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-theme-border bg-theme-tint px-3.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="emit('ask-baize', lastMissedEntry)"
        >
          <Sparkles :size="14" />
          <span>问白泽记错词</span>
        </button>
      </div>
    </div>

    <!-- Matching Board -->
    <div v-else class="grid flex-1 grid-cols-2 content-start gap-2.5">
      <!-- Left: Foreign Words -->
      <div class="space-y-2">
        <p class="px-1 text-[11px] font-medium text-theme-ink-muted">
          {{ study.activeLanguage.value === 'ja' ? '日语词 / 假名' : '外语词汇' }}
        </p>
        <button
          v-for="tile in foreignColumn"
          :key="tile.uid"
          type="button"
          :disabled="tile.cleared"
          class="flex min-h-[58px] w-full flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left transition-all duration-150"
          :class="[
            tile.cleared
              ? 'pointer-events-none scale-95 border-transparent bg-theme-surface-muted/40 opacity-25'
              : mismatchPair && mismatchPair[0] === tile.uid
                ? 'border-[#C85A52] bg-[#FAF0EE] text-[#8C3D36]'
                : selectedForeignUid === tile.uid
                  ? 'border-theme-accent bg-theme-tint text-theme-accent-deep shadow-xs'
                  : 'border-theme-border bg-theme-surface text-theme-ink hover:bg-theme-surface-soft active:scale-[0.98]',
          ]"
          @click="handleTileClick(tile)"
        >
          <span class="w-full break-words text-sm font-semibold leading-snug">
            {{ tile.label }}
          </span>
          <span
            v-if="tile.subLabel"
            class="mt-0.5 w-full truncate text-[10px] text-theme-ink-muted"
          >
            {{ tile.subLabel }}
          </span>
        </button>
      </div>

      <!-- Right: Chinese Meanings -->
      <div class="space-y-2">
        <p class="px-1 text-[11px] font-medium text-theme-ink-muted">对应释义</p>
        <button
          v-for="tile in meaningColumn"
          :key="tile.uid"
          type="button"
          :disabled="tile.cleared"
          class="flex min-h-[58px] w-full items-center rounded-2xl border px-3 py-2 text-left transition-all duration-150"
          :class="[
            tile.cleared
              ? 'pointer-events-none scale-95 border-transparent bg-theme-surface-muted/40 opacity-25'
              : mismatchPair && mismatchPair[1] === tile.uid
                ? 'border-[#C85A52] bg-[#FAF0EE] text-[#8C3D36]'
                : selectedMeaningUid === tile.uid
                  ? 'border-theme-accent bg-theme-tint text-theme-accent-deep shadow-xs'
                  : 'border-theme-border bg-theme-surface text-theme-ink hover:bg-theme-surface-soft active:scale-[0.98]',
          ]"
          @click="handleTileClick(tile)"
        >
          <span class="line-clamp-2 w-full text-xs font-medium leading-snug">
            {{ tile.label }}
          </span>
        </button>
      </div>
    </div>

    <!-- Last Missed Quick Tip Strip -->
    <div
      v-if="lastMissedEntry && !roundFinished"
      class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft px-3.5 py-2.5"
    >
      <div class="min-w-0 flex-1 text-xs">
        <span class="font-semibold text-theme-ink">{{ lastMissedEntry.word }}</span>
        <span class="text-theme-ink-muted"> · {{ lastMissedEntry.meaning }}</span>
      </div>
      <button
        type="button"
        class="flex min-h-[32px] shrink-0 items-center gap-1 rounded-xl bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
        @click="emit('ask-baize', lastMissedEntry)"
      >
        <Sparkles :size="12" />
        <span>白泽帮我记</span>
      </button>
    </div>

    <!-- Bottom Coin Indicator -->
    <div class="mt-auto flex items-center justify-center gap-1.5 pt-2 text-[11px] text-theme-ink-muted tabular-nums">
      <Coins :size="13" class="text-theme-accent-deep" />
      <span>当前美食店资金：{{ study.shopState.value.coins }} 金币</span>
    </div>
  </div>
</template>
