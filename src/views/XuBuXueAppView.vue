<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  BookOpen,
  Check,
  ChevronLeft,
  Eye,
  FileUp,
  Gamepad2,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Store,
  Trash2,
  Volume2,
  X,
} from 'lucide-vue-next';
import BaizeFloatingBuddy from '../components/BaizeFloatingBuddy.vue';
import XuBuXueMatchGame from '../components/XuBuXueMatchGame.vue';
import XuBuXueShopGame from '../components/XuBuXueShopGame.vue';
import { useAppStore } from '../composables/useAppStore';
import { useXuBuXueStore } from '../composables/useXuBuXueStore';
import type { StudyWordEntry, StudyWordLevel } from '../types/models';
import {
  askBaizeMemoryTip,
  generateStudyDeckWithAi,
  parseWordImportText,
  speakStudyWord,
  STUDY_LEVEL_LABELS,
} from '../utils/xubuxueEngine';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const appStore = useAppStore();
const study = useXuBuXueStore();

type XuBuXueTab = 'match' | 'shop' | 'library' | 'wrong';
const activeTab = ref<XuBuXueTab>('match');
const wrongOnlyMode = ref(false);

// Library Import & AI Generator UI
const showImportBox = ref(false);
const importDeckName = ref('');
const importLevel = ref<StudyWordLevel>(1);
const importRawText = ref('');
const importFileRef = ref<HTMLInputElement | null>(null);

const showAiDeckBox = ref(false);
const aiTopic = ref('');
const aiLevel = ref<StudyWordLevel>(2);
const aiCount = ref<number>(12);
const isGeneratingDeck = ref(false);

const libraryNotice = ref('');
const libraryError = ref('');

// Baize AI Memory Tip Modal
const baizeTipWord = ref<StudyWordEntry | null>(null);
const baizeTipText = ref('');
const baizeTipLoading = ref(false);
const baizeTipError = ref('');

const decksForLang = computed(() => study.decksForLanguage.value);
const activeWords = computed(() => study.activeDeckWords.value);
const wrongWords = computed(() => study.wrongWordsForLanguage.value);

function toggleLanguage() {
  wrongOnlyMode.value = false;
  study.setLanguage(study.activeLanguage.value === 'en' ? 'ja' : 'en');
}

function handlePlayWord(entry: StudyWordEntry) {
  study.currentFocusWord.value = entry;
  void speakStudyWord({
    text: entry.word,
    language: entry.language,
    preferVoiceApi: study.preferVoiceApi.value,
    voiceApiSettings: appStore.voiceApiSettings.value,
  });
}

async function openBaizeWordHelper(entry: StudyWordEntry) {
  study.currentFocusWord.value = entry;
  baizeTipWord.value = entry;
  baizeTipError.value = '';

  const cached = study.baizeTipCache.value[entry.id];
  if (cached) {
    baizeTipText.value = cached;
    baizeTipLoading.value = false;
    return;
  }

  baizeTipText.value = '';
  baizeTipLoading.value = true;
  try {
    const res = await askBaizeMemoryTip({
      entry,
      settings: appStore.aiSettings.value,
      profile: appStore.activeChatApiProfile.value,
    });
    if (!res.ok) {
      baizeTipError.value = res.error;
      return;
    }
    baizeTipText.value = res.tipText;
    study.setBaizeTipForWord(entry.id, res.tipText);
    study.setBaizeReaction('happy', `「${entry.word}」的联想记忆小贴士写好啦~`);
  } finally {
    baizeTipLoading.value = false;
  }
}

async function refreshBaizeTip() {
  const entry = baizeTipWord.value;
  if (!entry || baizeTipLoading.value) return;
  baizeTipError.value = '';
  baizeTipLoading.value = true;
  try {
    const res = await askBaizeMemoryTip({
      entry,
      settings: appStore.aiSettings.value,
      profile: appStore.activeChatApiProfile.value,
    });
    if (!res.ok) {
      baizeTipError.value = res.error;
      return;
    }
    baizeTipText.value = res.tipText;
    study.setBaizeTipForWord(entry.id, res.tipText);
  } finally {
    baizeTipLoading.value = false;
  }
}

function triggerImportWordFile() {
  importFileRef.value?.click();
}

async function handleImportWordFileChange(event: Event) {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    importRawText.value = text;
    if (!importDeckName.value.trim()) {
      importDeckName.value = file.name.replace(/\.(txt|csv|tsv)$/i, '').slice(0, 24);
    }
  } finally {
    if (input) input.value = '';
  }
}

function handleSaveImportedDeck() {
  libraryError.value = '';
  libraryNotice.value = '';
  const deckName = importDeckName.value.trim() || '我的导入词表';
  const tempDeckId = 'temp';
  const parsed = parseWordImportText({
    rawText: importRawText.value,
    language: study.activeLanguage.value,
    level: importLevel.value,
    deckId: tempDeckId,
  });

  if (parsed.length === 0) {
    libraryError.value =
      '未能识别有效词条，请按「单词,释义」或「单词,读音,释义」每行一条填写（支持逗号/Tab/竖线/冒号分隔）';
    return;
  }

  study.addCustomDeckWithWords({
    name: deckName,
    language: study.activeLanguage.value,
    level: importLevel.value,
    category: 'custom',
    description: `手动导入 · ${parsed.length} 词`,
    words: parsed,
  });

  importRawText.value = '';
  importDeckName.value = '';
  showImportBox.value = false;
  libraryNotice.value = `已成功导入词单「${deckName}」（共 ${parsed.length} 词），并已设为当前练习词库`;
  study.setBaizeReaction('happy', `新导入了 ${parsed.length} 个词！我们随时可以开玩~`);
}

async function handleGenerateAiDeck() {
  if (isGeneratingDeck.value) return;
  libraryError.value = '';
  libraryNotice.value = '';
  isGeneratingDeck.value = true;

  try {
    const res = await generateStudyDeckWithAi({
      topic: aiTopic.value,
      language: study.activeLanguage.value,
      level: aiLevel.value,
      count: aiCount.value,
      settings: appStore.aiSettings.value,
      profile: appStore.activeChatApiProfile.value,
    });

    if (!res.ok) {
      libraryError.value = res.error;
      return;
    }

    const deck = study.addCustomDeckWithWords({
      name: res.deckName,
      language: study.activeLanguage.value,
      level: aiLevel.value,
      category: 'ai',
      description: `AI 场景生成 · ${res.words.length} 词`,
      words: res.words,
    });

    aiTopic.value = '';
    showAiDeckBox.value = false;
    libraryNotice.value = `已生成「${deck.name}」（共 ${res.words.length} 词，含例句），快去消消乐或开店试试吧`;
    study.setBaizeReaction('proud', `场景词单「${deck.name}」出炉啦，白泽已经记进词本咯！`);
  } finally {
    isGeneratingDeck.value = false;
  }
}

function launchWrongPractice(targetTab: 'match' | 'shop') {
  wrongOnlyMode.value = true;
  activeTab.value = targetTab;
}
</script>

<template>
  <section
    aria-label="学不学外语小游戏"
    class="relative flex h-full flex-col overflow-hidden bg-theme-bg text-theme-ink"
  >
    <input
      ref="importFileRef"
      type="file"
      accept=".txt,.csv,.tsv,text/plain,text/csv"
      class="hidden"
      @change="handleImportWordFileChange"
    />

    <!-- Top Header -->
    <header class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
      <button
        type="button"
        class="flex min-h-[44px] items-center gap-1 rounded-xl px-1.5 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
        @click="emit('back')"
      >
        <ChevronLeft :size="18" :stroke-width="2" />
        <span class="whitespace-nowrap">返回</span>
      </button>

      <h1 class="min-w-0 px-2 text-center text-base font-semibold text-theme-ink truncate">
        学不学
      </h1>

      <div class="flex shrink-0 items-center gap-1.5">
        <button
          v-if="!study.baizePrefs.value.visible"
          type="button"
          title="召唤白泽学习精灵"
          class="flex min-h-[32px] items-center gap-1 rounded-xl border border-[#F0CCD7] bg-[#FFF5F8] px-2 text-[11px] font-medium text-[#8E4960]"
          @click="study.baizePrefs.value.visible = true"
        >
          <Eye :size="12" />
          <span>白泽</span>
        </button>

        <button
          type="button"
          class="flex min-h-[32px] items-center rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-semibold text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
          @click="toggleLanguage"
        >
          <span class="whitespace-nowrap">
            {{ study.activeLanguage.value === 'ja' ? '日语 · 切英语' : '英语 · 切日语' }}
          </span>
        </button>
      </div>
    </header>

    <!-- 4-Tab Bar -->
    <div class="shrink-0 px-4 pt-2.5">
      <div class="grid grid-cols-4 gap-1 rounded-2xl bg-theme-surface-muted p-1">
        <button
          type="button"
          class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl text-xs font-medium transition-all"
          :class="
            activeTab === 'match'
              ? 'bg-theme-bg text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="activeTab = 'match'"
        >
          <Gamepad2 :size="13" />
          <span class="whitespace-nowrap">消消乐</span>
        </button>

        <button
          type="button"
          class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl text-xs font-medium transition-all"
          :class="
            activeTab === 'shop'
              ? 'bg-theme-bg text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="activeTab = 'shop'"
        >
          <Store :size="13" />
          <span class="whitespace-nowrap">开店</span>
        </button>

        <button
          type="button"
          class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl text-xs font-medium transition-all"
          :class="
            activeTab === 'library'
              ? 'bg-theme-bg text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="activeTab = 'library'"
        >
          <BookOpen :size="13" />
          <span class="whitespace-nowrap">词库</span>
        </button>

        <button
          type="button"
          class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl text-xs font-medium transition-all"
          :class="
            activeTab === 'wrong'
              ? 'bg-theme-bg text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="activeTab = 'wrong'"
        >
          <ListChecks :size="13" />
          <span class="whitespace-nowrap tabular-nums">
            错题{{ wrongWords.length > 0 ? `(${wrongWords.length})` : '' }}
          </span>
        </button>
      </div>

      <!-- Compact Active Deck Selector for Game Tabs -->
      <div
        v-if="activeTab === 'match' || activeTab === 'shop'"
        class="mt-2.5 flex items-center gap-2"
      >
        <select
          v-model="study.activeDeckId.value"
          aria-label="选择当前练习词库"
          class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
        >
          <option value="all">
            全部{{ study.activeLanguage.value === 'ja' ? '日语' : '英语' }}词库（{{ study.wordsForLanguage.value.length }} 词）
          </option>
          <option v-for="deck in decksForLang" :key="deck.id" :value="deck.id">
            {{ deck.name }}
          </option>
        </select>

        <button
          v-if="wrongWords.length > 0"
          type="button"
          class="min-h-[36px] shrink-0 rounded-xl border px-2.5 text-xs font-medium transition-colors"
          :class="
            wrongOnlyMode
              ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
              : 'border-theme-border bg-theme-surface text-theme-ink-muted hover:text-theme-ink'
          "
          @click="wrongOnlyMode = !wrongOnlyMode"
        >
          <span class="whitespace-nowrap">{{ wrongOnlyMode ? '仅刷错题中' : '只刷错题' }}</span>
        </button>
      </div>
    </div>

    <!-- Main Scrollable Content -->
    <div class="flex-1 overflow-y-auto overscroll-contain px-4 pb-16 pt-3">
      <!-- TAB 1: Match Game -->
      <XuBuXueMatchGame
        v-if="activeTab === 'match'"
        :wrong-only-mode="wrongOnlyMode"
        @ask-baize="openBaizeWordHelper"
        @exit-wrong-mode="wrongOnlyMode = false"
      />

      <!-- TAB 2: Food Shop Simulation -->
      <XuBuXueShopGame
        v-else-if="activeTab === 'shop'"
        :wrong-only-mode="wrongOnlyMode"
        @ask-baize="openBaizeWordHelper"
      />

      <!-- TAB 3: Vocabulary Decks, Import & AI Generation -->
      <div v-else-if="activeTab === 'library'" class="space-y-3">
        <div
          v-if="libraryNotice"
          class="rounded-2xl border border-[#B9DBC5] bg-[#EEF7F1] px-3.5 py-2 text-xs text-[#2D6142]"
        >
          {{ libraryNotice }}
        </div>
        <div
          v-if="libraryError"
          class="flex items-center justify-between gap-2 rounded-2xl border border-[#E8D6D3] bg-[#F7ECEA] px-3.5 py-2 text-xs text-[#8C453E]"
        >
          <span class="min-w-0 flex-1">{{ libraryError }}</span>
          <button type="button" class="shrink-0 p-1" @click="libraryError = ''">
            <X :size="13" />
          </button>
        </div>

        <!-- Import & AI Create Actions -->
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            class="flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-medium transition-colors"
            :class="
              showImportBox
                ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
                : 'border-theme-border bg-theme-surface text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="
              showImportBox = !showImportBox;
              showAiDeckBox = false;
            "
          >
            <FileUp :size="15" />
            <span class="whitespace-nowrap">导入词表</span>
          </button>

          <button
            type="button"
            class="flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-medium transition-colors"
            :class="
              showAiDeckBox
                ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
                : 'border-theme-border bg-theme-accent text-theme-on-accent hover:bg-theme-accent-deep'
            "
            @click="
              showAiDeckBox = !showAiDeckBox;
              showImportBox = false;
            "
          >
            <Sparkles :size="15" />
            <span class="whitespace-nowrap">AI 场景生词</span>
          </button>
        </div>

        <!-- Import Panel -->
        <div
          v-if="showImportBox"
          class="space-y-2.5 rounded-2xl border border-theme-border bg-theme-surface p-3.5"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-theme-ink">
              导入 {{ study.activeLanguage.value === 'ja' ? '日语' : '英语' }} 词表 (.txt / .csv)
            </span>
            <button
              type="button"
              class="min-h-[30px] rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-[11px] font-medium text-theme-accent-deep"
              @click="triggerImportWordFile"
            >
              选本地文件
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <input
              v-model="importDeckName"
              type="text"
              placeholder="词单名称（如：考研词汇）"
              class="min-h-[38px] rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
            />
            <select
              v-model.number="importLevel"
              class="min-h-[38px] rounded-xl border border-theme-border bg-theme-bg px-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
            >
              <option :value="1">Lv.1 基础入门</option>
              <option :value="2">Lv.2 日常常用</option>
              <option :value="3">Lv.3 核心进阶</option>
              <option :value="4">Lv.4 高阶精选</option>
            </select>
          </div>

          <textarea
            v-model="importRawText"
            rows="4"
            placeholder="每行一条，支持格式：&#10;serendipity,意外的惊喜&#10;桜,さくら (sakura),樱花"
            class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />

          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="min-h-[34px] rounded-xl border border-theme-border px-3 text-xs text-theme-ink-muted"
              @click="showImportBox = false"
            >
              取消
            </button>
            <button
              type="button"
              class="min-h-[34px] rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent"
              @click="handleSaveImportedDeck"
            >
              保存词单
            </button>
          </div>
        </div>

        <!-- AI Scene Generator Panel -->
        <div
          v-if="showAiDeckBox"
          class="space-y-2.5 rounded-2xl border border-theme-border bg-theme-surface p-3.5"
        >
          <p class="text-xs font-semibold text-theme-ink">
            AI 按场景生成{{ study.activeLanguage.value === 'ja' ? '日语' : '英语' }}词单与例句
          </p>
          <input
            v-model="aiTopic"
            type="text"
            placeholder="输入场景主题（如：咖啡店点餐 / 出国旅游 / 商务会议）"
            class="min-h-[40px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
          />
          <div class="grid grid-cols-2 gap-2">
            <select
              v-model.number="aiLevel"
              class="min-h-[38px] rounded-xl border border-theme-border bg-theme-bg px-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
            >
              <option :value="1">Lv.1 基础入门</option>
              <option :value="2">Lv.2 日常常用</option>
              <option :value="3">Lv.3 核心进阶</option>
              <option :value="4">Lv.4 高阶精选</option>
            </select>
            <select
              v-model.number="aiCount"
              class="min-h-[38px] rounded-xl border border-theme-border bg-theme-bg px-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
            >
              <option :value="8">生成 8 词</option>
              <option :value="12">生成 12 词</option>
              <option :value="18">生成 18 词</option>
            </select>
          </div>

          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="min-h-[34px] rounded-xl border border-theme-border px-3 text-xs text-theme-ink-muted"
              @click="showAiDeckBox = false"
            >
              取消
            </button>
            <button
              type="button"
              :disabled="isGeneratingDeck"
              class="flex min-h-[34px] items-center gap-1 rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent disabled:opacity-50"
              @click="handleGenerateAiDeck"
            >
              <RefreshCw v-if="isGeneratingDeck" :size="13" class="animate-spin" />
              <span>{{ isGeneratingDeck ? '生成中...' : '立即生成' }}</span>
            </button>
          </div>
        </div>

        <!-- Optional Voice API Preference -->
        <label
          v-if="appStore.voiceApiSettings.value.enabled"
          class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft px-3.5 py-2.5 text-xs"
        >
          <span class="text-theme-ink">优先使用「设置」语音 API 朗读单词</span>
          <input
            v-model="study.preferVoiceApi.value"
            type="checkbox"
            class="h-4 w-4 accent-theme-accent"
          />
        </label>

        <!-- Deck List Selector -->
        <div class="space-y-1.5">
          <div class="flex items-baseline justify-between px-0.5">
            <h2 class="text-xs font-semibold text-theme-accent-deep">词库列表</h2>
            <span class="text-[11px] text-theme-ink-muted">点选设为当前练习库</span>
          </div>

          <button
            type="button"
            class="flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors"
            :class="
              study.activeDeckId.value === 'all'
                ? 'border-theme-accent bg-theme-tint/75'
                : 'border-theme-border bg-theme-surface-soft'
            "
            @click="study.activeDeckId.value = 'all'"
          >
            <div class="min-w-0">
              <p class="text-xs font-semibold text-theme-ink">
                全部{{ study.activeLanguage.value === 'ja' ? '日语' : '英语' }}词汇
              </p>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted tabular-nums">
                合并内置与自定义词库 · 共 {{ study.wordsForLanguage.value.length }} 词
              </p>
            </div>
            <Check v-if="study.activeDeckId.value === 'all'" :size="15" class="shrink-0 text-theme-accent-deep" />
          </button>

          <div
            v-for="deck in decksForLang"
            :key="deck.id"
            class="flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 transition-colors"
            :class="
              study.activeDeckId.value === deck.id
                ? 'border-theme-accent bg-theme-tint/75'
                : 'border-theme-border bg-theme-surface-soft'
            "
          >
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="study.activeDeckId.value = deck.id"
            >
              <p class="truncate text-xs font-semibold text-theme-ink">{{ deck.name }}</p>
              <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted">
                {{ STUDY_LEVEL_LABELS[deck.level] }}
                <template v-if="deck.description"> · {{ deck.description }}</template>
              </p>
            </button>

            <Check
              v-if="study.activeDeckId.value === deck.id"
              :size="15"
              class="shrink-0 text-theme-accent-deep"
            />
            <button
              v-if="deck.category !== 'builtin'"
              type="button"
              title="删除自定义词单"
              aria-label="删除自定义词单"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#B4534B] hover:bg-[#F7ECEA]"
              @click="study.deleteCustomDeck(deck.id)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>

        <!-- Word Preview Cards -->
        <div class="space-y-2 pt-1">
          <div class="flex items-baseline justify-between px-0.5">
            <h2 class="text-xs font-semibold text-theme-accent-deep">词条预览</h2>
            <span class="text-[11px] text-theme-ink-muted tabular-nums">
              {{ activeWords.length }} 词
            </span>
          </div>

          <div
            v-for="entry in activeWords"
            :key="entry.id"
            class="rounded-2xl border border-theme-border bg-theme-surface p-3"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-baseline gap-2">
                  <span class="text-sm font-bold text-theme-ink">{{ entry.word }}</span>
                  <span v-if="entry.reading" class="text-[11px] text-theme-ink-muted">
                    {{ entry.reading }}
                  </span>
                </div>
                <p class="mt-1 text-xs text-theme-ink">{{ entry.meaning }}</p>
                <p v-if="entry.example" class="mt-1 text-[11px] leading-relaxed text-theme-ink-muted">
                  {{ entry.example }}
                  <span v-if="entry.exampleMeaning"> · {{ entry.exampleMeaning }}</span>
                </p>
              </div>

              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  title="朗读"
                  aria-label="朗读单词"
                  class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-surface-soft text-theme-accent-deep hover:bg-theme-tint-hover"
                  @click="handlePlayWord(entry)"
                >
                  <Volume2 :size="15" />
                </button>
                <button
                  type="button"
                  title="白泽记忆法"
                  aria-label="让白泽帮我记这个词"
                  class="flex h-9 items-center gap-1 rounded-xl border border-[#F0CCD7] bg-[#FFF5F8] px-2.5 text-[11px] font-medium text-[#8E4960] hover:bg-[#FCEBF0]"
                  @click="openBaizeWordHelper(entry)"
                >
                  <Sparkles :size="12" />
                  <span>记忆法</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 4: Wrong Book -->
      <div v-else class="space-y-3">
        <div class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface p-3.5">
          <div>
            <h2 class="text-sm font-semibold text-theme-ink">错题复习本</h2>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted tabular-nums">
              当前{{ study.activeLanguage.value === 'ja' ? '日语' : '英语' }}错题：{{ wrongWords.length }} 词
            </p>
          </div>
          <button
            v-if="wrongWords.length > 0"
            type="button"
            class="min-h-[34px] rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-[11px] font-medium text-theme-ink-muted hover:text-[#B4534B]"
            @click="study.clearAllWrongForLanguage()"
          >
            清空全部
          </button>
        </div>

        <div v-if="wrongWords.length > 0" class="grid grid-cols-2 gap-2">
          <button
            type="button"
            class="flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl bg-theme-accent text-xs font-semibold text-theme-on-accent hover:bg-theme-accent-deep"
            @click="launchWrongPractice('match')"
          >
            <Gamepad2 :size="14" />
            <span>错题消消乐</span>
          </button>
          <button
            type="button"
            class="flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-theme-border bg-theme-surface text-xs font-semibold text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="launchWrongPractice('shop')"
          >
            <Store :size="14" />
            <span>错题开店营业</span>
          </button>
        </div>

        <div
          v-if="wrongWords.length === 0"
          class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border py-12 text-center"
        >
          <ListChecks :size="24" class="text-theme-ink-muted" />
          <p class="mt-2.5 text-sm font-medium text-theme-ink">暂无错题</p>
          <p class="mt-1 max-w-[230px] text-xs leading-relaxed text-theme-ink-muted">
            在消消乐或开店营业中答错的词会自动收录到这里，方便重点消灭
          </p>
        </div>

        <div v-else class="space-y-2">
          <div
            v-for="entry in wrongWords"
            :key="entry.id"
            class="rounded-2xl border border-theme-border bg-theme-surface p-3"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-baseline gap-2">
                  <span class="text-sm font-bold text-theme-ink">{{ entry.word }}</span>
                  <span v-if="entry.reading" class="text-[11px] text-theme-ink-muted">
                    {{ entry.reading }}
                  </span>
                  <span class="text-[11px] text-[#B4534B] tabular-nums">
                    错 {{ entry.wrongCount }} 次
                  </span>
                </div>
                <p class="mt-1 text-xs text-theme-ink">{{ entry.meaning }}</p>
              </div>

              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label="朗读"
                  class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-surface-soft text-theme-accent-deep"
                  @click="handlePlayWord(entry)"
                >
                  <Volume2 :size="15" />
                </button>
                <button
                  type="button"
                  class="flex h-9 items-center gap-1 rounded-xl border border-[#F0CCD7] bg-[#FFF5F8] px-2 text-[11px] font-medium text-[#8E4960]"
                  @click="openBaizeWordHelper(entry)"
                >
                  <Sparkles :size="12" />
                  <span>记忆</span>
                </button>
                <button
                  type="button"
                  title="标记已掌握"
                  aria-label="标记已掌握"
                  class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-surface-soft text-[#4D8A62] hover:bg-[#EEF7F1]"
                  @click="study.clearWordWrong(entry.id)"
                >
                  <Check :size="15" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Draggable Baize Floating Sprite -->
    <BaizeFloatingBuddy @ask-baize-word="openBaizeWordHelper" />

    <!-- Baize AI Memory Tip Sheet -->
    <div
      v-if="baizeTipWord"
      class="absolute inset-0 z-40 flex items-end justify-center bg-black/35 p-3 backdrop-blur-[2px] sm:items-center"
      @click.self="baizeTipWord = null"
    >
      <div class="w-full max-w-[360px] rounded-3xl border border-[#F0CCD7] bg-[#FFF9FB] p-4 text-theme-ink shadow-xl">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-semibold text-[#9E4F6A]">白泽记忆小锦囊</p>
            <h3 class="mt-0.5 text-base font-bold text-theme-ink">
              {{ baizeTipWord.word }}
              <span v-if="baizeTipWord.reading" class="ml-1 text-xs font-normal text-theme-ink-muted">
                {{ baizeTipWord.reading }}
              </span>
            </h3>
            <p class="text-xs text-theme-ink-muted">{{ baizeTipWord.meaning }}</p>
          </div>

          <button
            type="button"
            aria-label="关闭锦囊"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-[#FCECF1]"
            @click="baizeTipWord = null"
          >
            <X :size="16" />
          </button>
        </div>

        <div class="mt-3 rounded-2xl border border-[#F3D8E0] bg-white p-3 text-xs leading-relaxed text-theme-ink">
          <div v-if="baizeTipLoading" class="flex items-center gap-2 text-[#8E4960]">
            <RefreshCw :size="14" class="animate-spin" />
            <span>白泽正在翻小本本想一个好记的联想方法...</span>
          </div>
          <p v-else-if="baizeTipError" class="text-[#B44A4A]">
            {{ baizeTipError }}
          </p>
          <p v-else class="whitespace-pre-line">
            {{ baizeTipText }}
          </p>
        </div>

        <div class="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-white px-3 text-xs font-medium text-theme-accent-deep"
            @click="handlePlayWord(baizeTipWord)"
          >
            <Volume2 :size="14" />
            <span>听发音</span>
          </button>

          <button
            type="button"
            :disabled="baizeTipLoading"
            class="flex min-h-[36px] items-center gap-1 rounded-xl bg-[#E488A5] px-3.5 text-xs font-medium text-white hover:bg-[#D17291] disabled:opacity-50"
            @click="refreshBaizeTip"
          >
            <RotateCcw :size="13" />
            <span>换个记法</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
