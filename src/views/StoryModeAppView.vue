<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Feather,
  HeartHandshake,
  Languages,
  Palette,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Undo2,
  User,
  X,
} from 'lucide-vue-next';
import StoryMixedContent from '../components/StoryMixedContent.vue';
import { useAppStore } from '../composables/useAppStore';
import type { ChatMessage, StoryUiThemeId } from '../types/models';
import {
  buildChatCompletionMessages,
  requestMessageTranslation,
  requestStoryAiReply,
} from '../utils/chatPromptEngine';
import {
  getContraceptionStatusLabel,
  getPregnancyStageLabel,
} from '../utils/islandFamilyEngine';
import {
  applyRegexScripts,
  buildMacroContext,
  evaluateStMacros,
  formatDisplayContentWithRegex,
  mergeRegexScripts,
} from '../utils/sillyTavernEngine';
import { STORY_UI_THEMES } from '../utils/storyHtmlRenderer';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  characters,
  worldBooks,
  singleChats,
  storyChats,
  memoryArchives,
  activeArchiveByChar,
  aiSettings,
  activeChatApiProfile,
  activeStoryPreset,
  stickers,
  timeSettings,
  globalRegexRules,
  tavernSettings,
  ensureActiveArchive,
  summarizeStoryChatForCharacter,
  getCharacterStoryTheme,
  setCharacterStoryTheme,
  appendStoryMessage,
  updateStoryMessage,
  updateStoryMessageTranslation,
  deleteStoryMessage,
  recallStoryMessageFrom,
  addStoryRegeneratedVariant,
  switchStoryVariant,
  resolveCharacterEffectiveMask,
  getEffectiveQuickRepliesForCharacter,
  recordTokenUsage,
  resolveEffectiveBehaviorPolicy,
  islandFamilyByChar,
  islandChildren,
  getPairFamilyState,
  getChildrenForCharacter,
  toggleTryingToConceive,
  triggerPrenatalCheckup,
  advancePregnancyOrAdoptionStage,
  characterRelations,
} = useAppStore();

const activeCharId = ref<string | null>(null);
const draftInput = ref('');
const optionTriggerMode = ref<'send' | 'fill'>('send');
const renderVersion = ref(0);
const isReplying = ref(false);
const isSummarizing = ref(false);
const replyError = ref('');
const summaryBanner = ref('');
const avatarErrorMap = ref<Record<string, boolean>>({});
const confirmingRecallId = ref<string | null>(null);
const copiedMsgId = ref<string | null>(null);
const selectedGreetingIndex = ref(0);
const translatingMsgId = ref<string | null>(null);

// Edit message modal
const editingMessage = ref<ChatMessage | null>(null);
const editDraft = ref('');

const storyScrollRef = ref<HTMLElement | null>(null);

const activeCharacter = computed(
  () => characters.value.find((c) => c.id === activeCharId.value) ?? null
);

const activeCharacterArchiveName = computed(() => {
  if (!activeCharacter.value) return '';
  const list = memoryArchives.value[activeCharacter.value.id] ?? [];
  const activeId = activeArchiveByChar.value[activeCharacter.value.id];
  return list.find((a) => a.id === activeId)?.name ?? list[0]?.name ?? '默认存档';
});

const effectiveUserMask = computed(() =>
  activeCharacter.value ? resolveCharacterEffectiveMask(activeCharacter.value.id) : null
);

const activeThemeId = computed<StoryUiThemeId>(() => {
  if (!activeCharacter.value) return 'cream_journal';
  return getCharacterStoryTheme(activeCharacter.value.id);
});

const activeTheme = computed(() => STORY_UI_THEMES[activeThemeId.value]);

const activeMessages = computed<ChatMessage[]>(() => {
  if (!activeCharacter.value) return [];
  return storyChats.value[activeCharacter.value.id] ?? [];
});

const activeQuickReplies = computed(() => {
  if (!tavernSettings.value.showQuickReplyBar || !activeCharacter.value) return [];
  return getEffectiveQuickRepliesForCharacter(activeCharacter.value.id);
});

const activeFamilyState = computed(() => {
  if (!activeCharacter.value) return null;
  // Touch reactive store refs so computed updates on changes
  void islandFamilyByChar.value;
  return getPairFamilyState(activeCharacter.value.id);
});

const activePairChildren = computed(() => {
  if (!activeCharacter.value) return [];
  void islandChildren.value;
  return getChildrenForCharacter(activeCharacter.value.id);
});

function handleToggleStoryTrying() {
  if (!activeCharacter.value) return;
  const res = toggleTryingToConceive(activeCharacter.value.id);
  summaryBanner.value = res.message;
}

function handleStoryCheckup() {
  if (!activeCharacter.value) return;
  const res = triggerPrenatalCheckup(activeCharacter.value.id);
  summaryBanner.value = res.message;
}

function handleStoryAdvanceStage() {
  if (!activeCharacter.value) return;
  const res = advancePregnancyOrAdoptionStage(activeCharacter.value.id);
  summaryBanner.value = res.message;
}

const themeOptions = Object.values(STORY_UI_THEMES);

function scrollToBottom() {
  void nextTick(() => {
    if (storyScrollRef.value) {
      storyScrollRef.value.scrollTop = storyScrollRef.value.scrollHeight;
    }
  });
}

watch(
  () => activeMessages.value.length,
  () => {
    scrollToBottom();
  }
);

function openCharacterStory(charId: string) {
  ensureActiveArchive(charId);
  activeCharId.value = charId;
  draftInput.value = '';
  replyError.value = '';
  summaryBanner.value = '';
  confirmingRecallId.value = null;
  editingMessage.value = null;
  selectedGreetingIndex.value = 0;
  scrollToBottom();
}

function exitStoryRoom() {
  activeCharId.value = null;
  confirmingRecallId.value = null;
  editingMessage.value = null;
  replyError.value = '';
  summaryBanner.value = '';
}

function stripHtmlForPreview(raw: string): string {
  const withoutStyle = raw.replace(/<style[\s\S]*?<\/style>/gi, '');
  const withoutTags = withoutStyle.replace(/<[^>]+>/g, ' ');
  return withoutTags.replace(/\s+/g, ' ').trim();
}

function getLastStoryPreview(charId: string): string {
  const list = storyChats.value[charId] ?? [];
  if (list.length === 0) return '点击开始沉浸式剧情演绎';
  const last = list[list.length - 1];
  const clean = stripHtmlForPreview(last.content);
  return clean || '包含混合剧情卡片';
}

function handleThemeChange(event: Event) {
  if (!activeCharacter.value) return;
  const val = (event.target as HTMLSelectElement).value as StoryUiThemeId;
  setCharacterStoryTheme(activeCharacter.value.id, val);
}

function forceRerenderAll() {
  renderVersion.value += 1;
}

async function triggerStoryGeneration(customMessages?: ChatMessage[]) {
  if (!activeCharacter.value || isReplying.value) return;
  const char = activeCharacter.value;
  isReplying.value = true;
  replyError.value = '';

  try {
    const archive = ensureActiveArchive(char.id);
    const history = customMessages ?? (storyChats.value[char.id] ?? []);
    const payload = buildChatCompletionMessages({
      character: char,
      worldBooks: worldBooks.value,
      archive,
      messages: history,
      stickers: stickers.value,
      preset: activeStoryPreset.value,
      isStoryMode: true,
      crossChannelMessages: singleChats.value[char.id] ?? [],
      timeSettings: timeSettings.value,
      userMask: effectiveUserMask.value,
      globalRegexRules: globalRegexRules.value,
      prefixCacheOptimization: tavernSettings.value.prefixCacheOptimization,
      behaviorPolicy: resolveEffectiveBehaviorPolicy(char.id),
      familyState: getPairFamilyState(char.id),
      pairChildren: getChildrenForCharacter(char.id),
      allCharacters: characters.value,
      characterRelations: characterRelations.value,
    });

    const res = await requestStoryAiReply({
      settings: aiSettings.value,
      profile: activeChatApiProfile.value,
      preset: activeStoryPreset.value,
      messages: payload,
      character: char,
      userMask: effectiveUserMask.value,
      timeSettings: timeSettings.value,
      globalRegexRules: globalRegexRules.value,
      tavernSettings: tavernSettings.value,
      onTokenUsage: recordTokenUsage,
    });

    if (!res.ok) {
      replyError.value = res.error;
      return;
    }

    appendStoryMessage(char.id, {
      senderRole: 'character',
      senderId: char.id,
      senderName: char.name,
      content: res.content,
    });
  } finally {
    isReplying.value = false;
  }
}

async function handleSendStoryInput(overrideText?: string) {
  if (!activeCharacter.value) return;
  const text = (overrideText ?? draftInput.value).trim();
  if (!text || isReplying.value) return;

  if (!overrideText) {
    draftInput.value = '';
  }

  appendStoryMessage(activeCharacter.value.id, {
    senderRole: 'user',
    senderName: effectiveUserMask.value?.name?.trim() || '我',
    content: text,
  });

  await triggerStoryGeneration();
}

function handleSelectOption(optionText: string) {
  if (!optionText) return;
  if (optionTriggerMode.value === 'fill') {
    draftInput.value = optionText;
    return;
  }
  void handleSendStoryInput(optionText);
}

const availableStoryGreetings = computed<string[]>(() => {
  if (!activeCharacter.value) return [];
  const data = activeCharacter.value.card?.data;
  return [
    data?.first_mes?.trim() || '',
    ...(Array.isArray(data?.alternate_greetings) ? data.alternate_greetings.map((g) => g.trim()) : []),
  ].filter(Boolean);
});

function cycleStoryGreeting(delta: -1 | 1) {
  const len = availableStoryGreetings.value.length;
  if (len <= 1) return;
  selectedGreetingIndex.value = (selectedGreetingIndex.value + delta + len) % len;
}

function handleLoadFirstMes() {
  if (!activeCharacter.value) return;
  const list = availableStoryGreetings.value;
  const rawGreeting = list[selectedGreetingIndex.value] ?? list[0] ?? '';
  if (!rawGreeting) return;
  const ctx = buildMacroContext({
    character: activeCharacter.value,
    userMask: effectiveUserMask.value,
    timeSettings: timeSettings.value,
  });
  const scripts = mergeRegexScripts(activeCharacter.value, globalRegexRules.value);
  const resolved = applyRegexScripts(
    evaluateStMacros(rawGreeting, ctx),
    scripts,
    2,
    { ctx, mode: 'display', depth: 0 }
  ).trim();

  appendStoryMessage(activeCharacter.value.id, {
    senderRole: 'character',
    senderId: activeCharacter.value.id,
    senderName: activeCharacter.value.name,
    content: resolved || rawGreeting,
  });
}

async function handleRegenerateMessage(msg: ChatMessage) {
  if (!activeCharacter.value || msg.senderRole !== 'character' || isReplying.value) return;
  const char = activeCharacter.value;
  const list = storyChats.value[char.id] ?? [];
  const idx = list.findIndex((m) => m.id === msg.id);
  if (idx < 0) return;

  isReplying.value = true;
  replyError.value = '';
  try {
    const archive = ensureActiveArchive(char.id);
    const contextBefore = list.slice(0, idx);
    const payload = buildChatCompletionMessages({
      character: char,
      worldBooks: worldBooks.value,
      archive,
      messages: contextBefore,
      stickers: stickers.value,
      preset: activeStoryPreset.value,
      isStoryMode: true,
      crossChannelMessages: singleChats.value[char.id] ?? [],
      timeSettings: timeSettings.value,
      userMask: effectiveUserMask.value,
      globalRegexRules: globalRegexRules.value,
      prefixCacheOptimization: tavernSettings.value.prefixCacheOptimization,
      behaviorPolicy: resolveEffectiveBehaviorPolicy(char.id),
      familyState: getPairFamilyState(char.id),
      pairChildren: getChildrenForCharacter(char.id),
      allCharacters: characters.value,
      characterRelations: characterRelations.value,
    });

    const res = await requestStoryAiReply({
      settings: aiSettings.value,
      profile: activeChatApiProfile.value,
      preset: activeStoryPreset.value,
      messages: payload,
      character: char,
      userMask: effectiveUserMask.value,
      timeSettings: timeSettings.value,
      globalRegexRules: globalRegexRules.value,
      tavernSettings: tavernSettings.value,
      onTokenUsage: recordTokenUsage,
    });

    if (!res.ok) {
      replyError.value = res.error;
      return;
    }

    addStoryRegeneratedVariant(char.id, msg.id, res.content);
  } finally {
    isReplying.value = false;
  }
}

function handleStartEdit(msg: ChatMessage) {
  editingMessage.value = msg;
  editDraft.value = msg.content;
  confirmingRecallId.value = null;
}

function handleSaveEdit() {
  if (!activeCharacter.value || !editingMessage.value) return;
  const trimmed = editDraft.value.trim();
  if (!trimmed) return;
  updateStoryMessage(activeCharacter.value.id, editingMessage.value.id, trimmed);
  editingMessage.value = null;
  editDraft.value = '';
  renderVersion.value += 1;
}

async function handleCopyMessage(msg: ChatMessage) {
  try {
    await navigator.clipboard.writeText(msg.content);
    copiedMsgId.value = msg.id;
    setTimeout(() => {
      if (copiedMsgId.value === msg.id) copiedMsgId.value = null;
    }, 1500);
  } catch {
    replyError.value = '浏览器拒绝剪贴板写入，请尝试点击编辑手动复制';
  }
}

function handleRecallConfirm(msgId: string) {
  if (!activeCharacter.value) return;
  if (confirmingRecallId.value === msgId) {
    recallStoryMessageFrom(activeCharacter.value.id, msgId);
    confirmingRecallId.value = null;
  } else {
    confirmingRecallId.value = msgId;
  }
}

function handleDeleteMessage(msgId: string) {
  if (!activeCharacter.value) return;
  deleteStoryMessage(activeCharacter.value.id, msgId);
  if (confirmingRecallId.value === msgId) confirmingRecallId.value = null;
}

function renderStoryDisplayContent(msg: ChatMessage, msgIdx: number): string {
  const depth = Math.max(0, activeMessages.value.length - 1 - msgIdx);
  return formatDisplayContentWithRegex({
    text: msg.content,
    senderRole: msg.senderRole,
    character: activeCharacter.value,
    globalRegexRules: globalRegexRules.value,
    userMask: effectiveUserMask.value,
    timeSettings: timeSettings.value,
    depth,
  });
}

async function handleQuickReplyTap(qr: { message: string; autoSend: boolean }) {
  if (!activeCharacter.value || isReplying.value) return;
  const resolved = evaluateStMacros(
    qr.message,
    buildMacroContext({
      character: activeCharacter.value,
      userMask: effectiveUserMask.value,
      timeSettings: timeSettings.value,
      messages: activeMessages.value,
    })
  );
  if (!resolved.trim()) return;
  if (qr.autoSend) {
    await handleSendStoryInput(resolved);
  } else {
    draftInput.value = resolved;
  }
}

async function handleTranslateStoryMessage(msg: ChatMessage) {
  if (!activeCharacter.value || translatingMsgId.value) return;
  translatingMsgId.value = msg.id;
  replyError.value = '';
  try {
    const cleanForTranslate =
      msg.content
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim() || msg.content;
    const res = await requestMessageTranslation({
      text: cleanForTranslate,
      targetLang: tavernSettings.value.translationTargetLang,
      settings: aiSettings.value,
      profile: activeChatApiProfile.value,
      characterId: activeCharacter.value.id,
      characterName: activeCharacter.value.name,
      onTokenUsage: recordTokenUsage,
    });
    if (!res.ok) {
      replyError.value = res.error;
      return;
    }
    updateStoryMessageTranslation(activeCharacter.value.id, msg.id, res.translated);
  } finally {
    translatingMsgId.value = null;
  }
}

function clearStoryTranslation(msgId: string) {
  if (!activeCharacter.value) return;
  updateStoryMessageTranslation(activeCharacter.value.id, msgId, undefined);
}

async function handleSummarizeNow() {
  if (!activeCharacter.value || isSummarizing.value) return;
  isSummarizing.value = true;
  summaryBanner.value = '';
  try {
    const res = await summarizeStoryChatForCharacter(activeCharacter.value.id, {
      force: true,
    });
    summaryBanner.value = res.summarized
      ? `已将 ${res.count} 段剧情总结并写入「${activeCharacterArchiveName.value}」`
      : '当前暂无新增剧情需要总结';
  } finally {
    isSummarizing.value = false;
  }
}
</script>

<template>
  <section aria-label="剧情模式应用" class="flex h-full flex-col">
    <!-- ========================================== -->
    <!-- LEVEL 1: 剧情角色入口列表                   -->
    <!-- ========================================== -->
    <template v-if="!activeCharacter">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
          @click="emit('back')"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">剧情模式</h1>

        <div class="w-[68px]" aria-hidden="true" />
      </div>

      <div class="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div
          v-if="characters.length === 0"
          class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-surface/80 px-6 py-12 text-center"
        >
          <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-theme-tint text-theme-accent-deep">
            <Feather :size="22" />
          </div>
          <p class="mt-3 text-sm font-medium text-theme-ink">暂无可演绎的角色</p>
          <p class="mt-1 text-xs leading-relaxed text-theme-ink-muted">
            请先前往「通讯录」创建或导入角色卡
          </p>
        </div>

        <div v-else class="space-y-2.5">
          <button
            v-for="char in characters"
            :key="char.id"
            type="button"
            class="flex min-h-[76px] w-full items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-3.5 text-left shadow-[0_4px_14px_rgba(46,58,70,0.04)] transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
            @click="openCharacterStory(char.id)"
          >
            <div class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
              <img
                v-if="char.avatar && !avatarErrorMap[char.id]"
                :src="char.avatar"
                :alt="char.name"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover"
                @error="avatarErrorMap[char.id] = true"
              />
              <User v-else :size="20" />
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-sm font-semibold text-theme-ink truncate">
                  {{ char.name || '未命名角色' }}
                </h2>
                <span class="shrink-0 text-[11px] font-medium text-theme-ink-muted">
                  {{ STORY_UI_THEMES[getCharacterStoryTheme(char.id)].label }}
                </span>
              </div>
              <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
                {{ getLastStoryPreview(char.id) }}
              </p>
            </div>

            <ChevronRight :size="17" class="shrink-0 text-theme-ink-muted" />
          </button>
        </div>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2: 沉浸式长文 + 混合 HTML/CSS 剧场     -->
    <!-- ========================================== -->
    <template v-else>
      <!-- Top Header -->
      <div class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-theme-border bg-theme-bg px-2 sm:px-3">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-0.5 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="exitStoryRoom"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <div class="min-w-0 flex-1 text-center">
          <h1 class="text-sm font-semibold text-theme-ink truncate">
            {{ activeCharacter.name }}
          </h1>
          <p class="text-[11px] text-theme-ink-muted truncate">
            剧情模式 · {{ activeCharacterArchiveName }}{{ effectiveUserMask ? ` · 面具：${effectiveUserMask.name}` : '' }}
          </p>
        </div>

        <button
          type="button"
          :disabled="isSummarizing || activeMessages.length === 0"
          class="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-45"
          @click="handleSummarizeNow"
        >
          <BookOpen :size="13" />
          <span class="whitespace-nowrap shrink-0">
            {{ isSummarizing ? '总结中' : '一键总结' }}
          </span>
        </button>
      </div>

      <!-- Compact Story Control Strip: 角色专属UI风格 / 选项模式 / 重渲染 -->
      <div class="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-theme-border bg-theme-surface-soft px-3 py-1.5">
        <label class="flex items-center gap-1 text-[11px] font-medium text-theme-accent-deep">
          <Palette :size="13" class="shrink-0 text-theme-accent" />
          <select
            :value="activeThemeId"
            aria-label="角色专属界面风格"
            class="rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-[11px] font-medium text-theme-ink focus:outline-none"
            @change="handleThemeChange"
          >
            <option v-for="t in themeOptions" :key="t.id" :value="t.id">
              {{ t.label }}
            </option>
          </select>
        </label>

        <div class="flex items-center gap-1.5">
          <button
            v-if="activeFamilyState && (activeFamilyState.contraceptionStatus === 'contraception' || activeFamilyState.contraceptionStatus === 'trying')"
            type="button"
            class="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors"
            :class="
              activeFamilyState.contraceptionStatus === 'trying'
                ? 'border-[#D99B9B] bg-[#FDF0F3] text-[#9B4C58]'
                : 'border-theme-border bg-theme-surface text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="handleToggleStoryTrying"
          >
            <HeartHandshake :size="11" />
            <span>
              {{
                activeFamilyState.contraceptionStatus === 'trying'
                  ? activeFamilyState.conceptionMode === 'bg_pregnancy'
                    ? '备孕中'
                    : '收养意向中'
                  : '开启备孕'
              }}
            </span>
          </button>

          <button
            type="button"
            class="rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
            @click="optionTriggerMode = optionTriggerMode === 'send' ? 'fill' : 'send'"
          >
            选项：{{ optionTriggerMode === 'send' ? '直接发送' : '填入输入框' }}
          </button>

          <button
            type="button"
            title="重新解析并渲染历史消息"
            class="flex items-center gap-1 rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="forceRerenderAll"
          >
            <RefreshCw :size="11" />
            <span>重渲染</span>
          </button>
        </div>
      </div>

      <!-- Pregnancy / Adoption / Kids Status Strip when active -->
      <div
        v-if="
          activeFamilyState &&
          (activeFamilyState.contraceptionStatus === 'pregnant' ||
            activeFamilyState.contraceptionStatus === 'adopting' ||
            activePairChildren.length > 0)
        "
        class="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-theme-border bg-[#FDF7F5] px-3 py-1.5 text-[11px] text-[#7D4B4E]"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <HeartHandshake :size="12" class="shrink-0 text-[#B4666E]" />
          <span class="truncate font-medium">
            <template
              v-if="
                activeFamilyState.contraceptionStatus === 'pregnant' ||
                activeFamilyState.contraceptionStatus === 'adopting'
              "
            >
              {{ getContraceptionStatusLabel(activeFamilyState) }} ·
              {{ getPregnancyStageLabel(activeFamilyState.stage, activeFamilyState.conceptionMode) }}
              ({{ activeFamilyState.stageProgress }}%)
            </template>
            <template v-else>
              共同养育中：{{ activePairChildren.map((k) => k.name).join('、') }}
            </template>
          </span>
        </div>

        <div
          v-if="
            activeFamilyState.contraceptionStatus === 'pregnant' ||
            activeFamilyState.contraceptionStatus === 'adopting'
          "
          class="flex shrink-0 items-center gap-1"
        >
          <button
            type="button"
            class="rounded-md border border-[#E5C5C8] bg-white px-2 py-0.5 text-[10px] font-medium text-[#8C454B] hover:bg-[#FDF0F3]"
            @click="handleStoryCheckup"
          >
            {{ activeFamilyState.conceptionMode === 'bg_pregnancy' ? '陪产检' : '筹备照料' }}
          </button>
          <button
            type="button"
            class="rounded-md bg-[#B86E74] px-2 py-0.5 text-[10px] font-medium text-white hover:bg-[#9D575D]"
            @click="handleStoryAdvanceStage"
          >
            推进阶段
          </button>
        </div>
      </div>

      <!-- Notices -->
      <div
        v-if="summaryBanner || replyError"
        class="shrink-0 border-b border-theme-border px-3 py-2 text-xs"
        :class="replyError ? 'bg-[#F7ECEA] text-[#8C453E]' : 'bg-theme-tint text-theme-accent-deep'"
      >
        {{ replyError || summaryBanner }}
      </div>

      <!-- Immersive Long-Form Narrative Stage -->
      <div
        ref="storyScrollRef"
        class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-3.5 py-4 transition-colors duration-200"
        :style="{ backgroundColor: activeTheme.surface }"
      >
        <!-- Empty State -->
        <div
          v-if="activeMessages.length === 0"
          class="rounded-3xl border p-5 text-center shadow-xs"
          :style="{
            backgroundColor: activeTheme.bg,
            borderColor: activeTheme.border,
            color: activeTheme.text,
          }"
        >
          <p class="text-sm font-semibold">
            {{ activeCharacter.name }} 的剧情序幕
          </p>
          <p class="mt-1.5 text-xs leading-relaxed" :style="{ color: activeTheme.muted }">
            支持长文叙事与混合 HTML/CSS 卡片（信件、日记、状态面板、好感度条与互动剧情选项）。
          </p>
          <div class="mt-4 flex flex-wrap justify-center gap-2">
            <template v-if="availableStoryGreetings.length > 0">
              <button
                type="button"
                class="min-h-[40px] rounded-xl border px-3.5 text-xs font-medium"
                :style="{
                  backgroundColor: activeTheme.accentSoft,
                  borderColor: activeTheme.border,
                  color: activeTheme.text,
                }"
                @click="handleLoadFirstMes"
              >
                载入角色开场白{{ availableStoryGreetings.length > 1 ? ` (${selectedGreetingIndex + 1}/${availableStoryGreetings.length})` : '' }}
              </button>
              <button
                v-if="availableStoryGreetings.length > 1"
                type="button"
                class="min-h-[40px] rounded-xl border px-2.5 text-xs"
                :style="{
                  backgroundColor: activeTheme.surface,
                  borderColor: activeTheme.border,
                  color: activeTheme.muted,
                }"
                @click="cycleStoryGreeting(1)"
              >
                切换备选
              </button>
            </template>
            <button
              type="button"
              :disabled="isReplying"
              class="min-h-[40px] rounded-xl px-4 text-xs font-medium disabled:opacity-50"
              :style="{
                backgroundColor: activeTheme.accent,
                color: '#F9F7F2',
              }"
              @click="triggerStoryGeneration([])"
            >
              {{ isReplying ? '正在生成序章...' : '由角色开启剧情' }}
            </button>
          </div>
        </div>

        <!-- Story Turns (Full-Width Narrative Cards) -->
        <article
          v-for="(msg, msgIdx) in activeMessages"
          :key="msg.id"
          class="rounded-3xl border p-4 shadow-[0_4px_16px_rgba(47,58,68,0.05)] transition-colors"
          :style="
            msg.senderRole === 'user'
              ? {
                  backgroundColor: activeTheme.accentSoft,
                  borderColor: activeTheme.border,
                  color: activeTheme.text,
                }
              : {
                  backgroundColor: activeTheme.bg,
                  borderColor: activeTheme.border,
                  color: activeTheme.text,
                }
          "
        >
          <!-- Card Header -->
          <div class="mb-2.5 flex items-center justify-between gap-2 border-b pb-2" :style="{ borderColor: activeTheme.border }">
            <div class="flex min-w-0 items-center gap-2">
              <span
                class="text-xs font-semibold truncate"
                :style="{ color: activeTheme.accent }"
              >
                {{ msg.senderRole === 'user' ? '我的行动 / 话语' : msg.senderName }}
              </span>
              <span class="text-[11px]" :style="{ color: activeTheme.muted }">
                · {{ new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }}
              </span>
            </div>

            <!-- Regenerate Version Switcher -->
            <div
              v-if="msg.variants && msg.variants.length > 1"
              class="flex shrink-0 items-center gap-1 text-[11px] tabular-nums"
              :style="{ color: activeTheme.muted }"
            >
              <button
                type="button"
                aria-label="上一版本"
                class="flex h-6 w-6 items-center justify-center rounded-lg hover:opacity-80"
                @click="switchStoryVariant(activeCharacter.id, msg.id, -1)"
              >
                <ChevronLeft :size="13" />
              </button>
              <span>{{ (msg.activeVariantIndex ?? 0) + 1 }} / {{ msg.variants.length }}</span>
              <button
                type="button"
                aria-label="下一版本"
                class="flex h-6 w-6 items-center justify-center rounded-lg hover:opacity-80"
                @click="switchStoryVariant(activeCharacter.id, msg.id, 1)"
              >
                <ChevronRight :size="13" />
              </button>
            </div>
          </div>

          <!-- Content: User prose vs Character Mixed HTML/CSS -->
          <p
            v-if="msg.senderRole === 'user'"
            class="whitespace-pre-wrap text-[14px] leading-[1.75]"
          >
            {{ renderStoryDisplayContent(msg, msgIdx) }}
          </p>
          <StoryMixedContent
            v-else
            :raw-content="renderStoryDisplayContent(msg, msgIdx)"
            :scope-id="`story-msg-${msg.id}`"
            :theme-id="activeThemeId"
            :render-version="renderVersion"
            @select-option="handleSelectOption"
          />

          <!-- Optional Translated Prose -->
          <div
            v-if="msg.translatedContent"
            class="mt-3 rounded-2xl border p-3 text-xs leading-relaxed"
            :style="{
              backgroundColor: activeTheme.surface,
              borderColor: activeTheme.border,
              color: activeTheme.text,
            }"
          >
            <div
              class="mb-1 flex items-center justify-between text-[11px]"
              :style="{ color: activeTheme.muted }"
            >
              <span class="flex items-center gap-1 font-medium" :style="{ color: activeTheme.accent }">
                <Languages :size="12" />
                译文
              </span>
              <button
                type="button"
                class="rounded px-1.5 py-0.5 hover:opacity-80"
                @click="clearStoryTranslation(msg.id)"
              >
                收起
              </button>
            </div>
            <p class="whitespace-pre-wrap break-words">{{ msg.translatedContent }}</p>
          </div>

          <!-- Message Action Bar: 编辑 / 复制 / 翻译 / 重新生成 / 撤销 / 删除 -->
          <div
            class="mt-3 flex flex-wrap items-center justify-end gap-1.5 border-t pt-2.5 text-[11px]"
            :style="{ borderColor: activeTheme.border, color: activeTheme.muted }"
          >
            <button
              type="button"
              class="flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 hover:opacity-80"
              @click="handleStartEdit(msg)"
            >
              <Edit3 :size="12" />
              <span>编辑</span>
            </button>

            <button
              type="button"
              class="flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 hover:opacity-80"
              @click="handleCopyMessage(msg)"
            >
              <Check v-if="copiedMsgId === msg.id" :size="12" />
              <Copy v-else :size="12" />
              <span>{{ copiedMsgId === msg.id ? '已复制' : '复制' }}</span>
            </button>

            <button
              type="button"
              :disabled="translatingMsgId === msg.id"
              class="flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 hover:opacity-80 disabled:opacity-45"
              @click="handleTranslateStoryMessage(msg)"
            >
              <Languages :size="12" />
              <span>{{ translatingMsgId === msg.id ? '翻译中' : '翻译' }}</span>
            </button>

            <button
              v-if="msg.senderRole === 'character'"
              type="button"
              :disabled="isReplying"
              class="flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 hover:opacity-80 disabled:opacity-45"
              @click="handleRegenerateMessage(msg)"
            >
              <RotateCcw :size="12" />
              <span>重新生成</span>
            </button>

            <button
              type="button"
              class="flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 transition-colors"
              :class="confirmingRecallId === msg.id ? 'bg-[#8C453E] text-theme-on-accent' : 'hover:opacity-80'"
              @click="handleRecallConfirm(msg.id)"
            >
              <Undo2 :size="12" />
              <span>{{ confirmingRecallId === msg.id ? '确认撤回(清后续)' : '撤销' }}</span>
            </button>

            <button
              type="button"
              class="flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 hover:text-[#B4534B]"
              @click="handleDeleteMessage(msg.id)"
            >
              <Trash2 :size="12" />
              <span>删除</span>
            </button>
          </div>
        </article>

        <div
          v-if="isReplying"
          class="rounded-2xl border px-4 py-3 text-xs"
          :style="{
            backgroundColor: activeTheme.bg,
            borderColor: activeTheme.border,
            color: activeTheme.muted,
          }"
        >
          {{ activeCharacter.name }} 正在演绎剧情...
        </div>
      </div>

      <!-- Quick Reply Strip -->
      <div
        v-if="activeQuickReplies.length > 0"
        class="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-theme-border bg-theme-surface-soft/85 px-3 py-1.5"
      >
        <button
          v-for="qr in activeQuickReplies"
          :key="qr.id"
          type="button"
          :disabled="isReplying"
          class="min-h-[30px] shrink-0 whitespace-nowrap rounded-xl border border-theme-border bg-theme-surface px-2.5 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95 disabled:opacity-45"
          @click="handleQuickReplyTap(qr)"
        >
          {{ qr.label }}
        </button>
      </div>

      <!-- Bottom Narrative Input Bar (No Stickers / No Voice / No Transfers) -->
      <div class="shrink-0 border-t border-theme-border bg-theme-bg px-3 pb-14 pt-2">
        <div class="flex items-end gap-2">
          <textarea
            v-model="draftInput"
            rows="2"
            placeholder="输入你的行动、对白或剧情走向..."
            class="min-h-[44px] max-h-28 flex-1 resize-none rounded-2xl border border-theme-border bg-theme-surface px-3 py-2 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />

          <div class="flex shrink-0 flex-col gap-1.5">
            <button
              type="button"
              :disabled="isReplying || !draftInput.trim()"
              class="flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent transition-opacity disabled:opacity-45"
              @click="handleSendStoryInput()"
            >
              <Send :size="14" />
              <span>发送</span>
            </button>

            <button
              type="button"
              :disabled="isReplying"
              title="不输入内容，直接让角色继续推进下一段剧情"
              class="flex min-h-[30px] items-center justify-center rounded-lg border border-theme-border bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep disabled:opacity-45"
              @click="triggerStoryGeneration()"
            >
              推进
            </button>
          </div>
        </div>
      </div>

      <!-- Edit Message Sheet -->
      <div
        v-if="editingMessage"
        class="absolute inset-0 z-30 flex items-end justify-center bg-theme-ink/35 p-3 sm:items-center"
      >
        <div class="w-full max-w-[380px] rounded-3xl border border-theme-border bg-theme-surface p-4 shadow-xl">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-sm font-semibold text-theme-ink">编辑剧情内容</h2>
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint-hover"
              @click="editingMessage = null"
            >
              <X :size="16" />
            </button>
          </div>

          <textarea
            v-model="editDraft"
            rows="8"
            class="w-full rounded-2xl border border-theme-border bg-theme-bg p-3 font-mono text-xs leading-relaxed text-theme-ink focus:border-theme-accent focus:outline-none"
          />

          <div class="mt-3 flex justify-end gap-2">
            <button
              type="button"
              class="min-h-[38px] rounded-xl border border-theme-border px-3.5 text-xs font-medium text-theme-ink-muted"
              @click="editingMessage = null"
            >
              取消
            </button>
            <button
              type="button"
              class="min-h-[38px] rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent"
              @click="handleSaveEdit"
            >
              保存并重新渲染
            </button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
