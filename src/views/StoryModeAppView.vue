<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  Activity,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  Feather,
  Heart,
  HeartHandshake,
  Languages,
  MapPin,
  Maximize2,
  Minimize2,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Shirt,
  SlidersHorizontal,
  Trash2,
  Undo2,
  User,
  X,
} from 'lucide-vue-next';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import StoryMixedContent from '../components/StoryMixedContent.vue';
import VariableInspectorModal from '../components/VariableInspectorModal.vue';
import { useAppStore } from '../composables/useAppStore';
import type {
  ChatMessage,
  GlobalRegexRule,
  StoryRoomSettings,
  StoryUiThemeId,
} from '../types/models';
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
  createMufyStatusRegexTemplate,
  extractLatestStoryStatus,
  hasMufyStatusRegexInstalled,
  parseStatusBarFromText,
  type ParsedStatusBar,
} from '../utils/mufyStatusEngine';
import {
  applyRegexScripts,
  buildMacroContext,
  evaluateStMacros,
  formatDisplayContentWithRegex,
  mergeRegexScripts,
} from '../utils/sillyTavernEngine';
import { STORY_UI_THEMES } from '../utils/storyHtmlRenderer';
import type { InteractiveBridgeCommand } from '../utils/interactiveSandboxEngine';
import {
  isSafeMediaUrl,
  resolveChatVisual,
  resolveStoryBeautifyVisual,
  scopeStoryMufyCss,
} from '../utils/themeCssEngine';
import {
  formatVarValue,
  reconcileStatusBarWithVariables,
} from '../utils/variableEngine';

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'open-spirit', scope?: 'story'): void;
}>();

const {
  characters,
  worldBooks,
  singleChats,
  storyChats,
  memoryArchives,
  activeArchiveByChar,
  aiSettings,
  chatApiProfiles,
  activeChatApiId,
  setActiveChatApi,
  activeChatApiProfile,
  activeStoryPreset,
  stickers,
  timeSettings,
  globalRegexRules,
  saveGlobalRegexRule,
  tavernSettings,
  ensureActiveArchive,
  summarizeStoryChatForCharacter,
  getCharacterStoryTheme,
  setCharacterStoryTheme,
  storyRoomSettingsByChar,
  getStoryRoomSettings,
  updateStoryRoomSettings,
  chatThemes,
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
  characterVariableStates,
  resolveCharacterVarValues,
  applyAiVariableUpdates,
  storyBeautifyPresets,
  activeGlobalStoryBeautifyId,
  storyBeautifyByChar,
  setGlobalStoryBeautify,
  setCharacterStoryBeautify,
  resolveEffectiveStoryBeautifyPreset,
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

// Top collapsible panels
const isSettingsDrawerOpen = ref(false);
const isStatusExpanded = ref(false);
const showVariableInspector = ref(false);

// Edit message modal
const editingMessage = ref<ChatMessage | null>(null);
const editDraft = ref('');

const storyScrollRef = ref<HTMLElement | null>(null);

const activeCharacter = computed(
  () => characters.value.find((c) => c.id === activeCharId.value) ?? null
);

const activeVarDefs = computed(() => activeCharacter.value?.variables ?? []);

const activeVarValues = computed(() => {
  void characterVariableStates.value;
  if (!activeCharacter.value) return {};
  return resolveCharacterVarValues(activeCharacter.value.id, 'story');
});

const activeHudVarSummaries = computed(() =>
  activeVarDefs.value
    .filter((d) => d.showInStatusBar !== false)
    .map((d) => `${d.label} ${formatVarValue(d, activeVarValues.value[d.key])}`)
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

const activeRoomSettings = computed<StoryRoomSettings>(() => {
  void storyRoomSettingsByChar.value;
  if (!activeCharacter.value) {
    return {
      statusBarProtocolEnabled: false,
      dialogueHighlightEnabled: true,
      hideInlineStatusBar: true,
      customCss: '',
      immersiveMode: false,
      syncedChatThemeId: '',
    };
  }
  return getStoryRoomSettings(activeCharacter.value.id);
});

const syncedChatTheme = computed(() => {
  const id = activeRoomSettings.value.syncedChatThemeId;
  if (!id) return null;
  return chatThemes.value.find((t) => t.id === id) ?? null;
});

const effectiveStoryBeautify = computed(() => {
  void activeGlobalStoryBeautifyId.value;
  void storyBeautifyByChar.value;
  void storyBeautifyPresets.value;
  if (!activeCharacter.value) return null;
  return resolveEffectiveStoryBeautifyPreset(activeCharacter.value.id);
});

const effectiveStoryBeautifyVisual = computed(() =>
  effectiveStoryBeautify.value ? resolveStoryBeautifyVisual(effectiveStoryBeautify.value) : null
);

const activeCharStoryBeautifySelection = computed<string>(() => {
  if (!activeCharacter.value) return '';
  return storyBeautifyByChar.value[activeCharacter.value.id] ?? '';
});

const syncedChatVisual = computed(() =>
  syncedChatTheme.value ? resolveChatVisual(syncedChatTheme.value) : null
);

const storyBackdropWallpaperStyle = computed(() => {
  const visual =
    syncedChatVisual.value && isSafeMediaUrl(syncedChatVisual.value.wallpaperUrl)
      ? syncedChatVisual.value
      : effectiveStoryBeautifyVisual.value &&
          isSafeMediaUrl(effectiveStoryBeautifyVisual.value.wallpaperUrl)
        ? effectiveStoryBeautifyVisual.value
        : null;
  if (!visual) return undefined;
  return {
    backgroundImage: `url("${visual.wallpaperUrl.replace(/"/g, '%22')}")`,
    opacity: visual.wallpaperOpacity / 100,
    filter: visual.wallpaperBlur > 0 ? `blur(${visual.wallpaperBlur}px)` : undefined,
    transform: visual.wallpaperBlur > 0 ? 'scale(1.06)' : undefined,
  };
});

const scopedMufyRoomCss = computed(() => {
  const combined = [
    effectiveStoryBeautify.value?.css ?? '',
    syncedChatTheme.value?.css ?? '',
    activeRoomSettings.value.customCss,
  ]
    .filter((part) => part.trim().length > 0)
    .join('\n\n');
  return scopeStoryMufyCss(combined, '#story-room-stage');
});

function getStoryCardStyle(role: 'user' | 'character'): Record<string, string | undefined> {
  const customCss = scopedMufyRoomCss.value;
  const hasCustomCardBg =
    role === 'user'
      ? /(?:\.story-card-user|\.story-card\b)[^}]*background(?:-color|-image)?\s*:/i.test(customCss)
      : /(?:\.story-card-ai|\.story-card\b)[^}]*background(?:-color|-image)?\s*:/i.test(customCss);
  const hasCustomCardBorder =
    role === 'user'
      ? /(?:\.story-card-user|\.story-card\b)[^}]*border(?:-color)?\s*:/i.test(customCss)
      : /(?:\.story-card-ai|\.story-card\b)[^}]*border(?:-color)?\s*:/i.test(customCss);

  const storyVis = effectiveStoryBeautifyVisual.value;
  const visualBg =
    role === 'user'
      ? syncedChatVisual.value?.userBubbleBg || storyVis?.userCardBg
      : syncedChatVisual.value?.charBubbleBg || storyVis?.cardBg;
  const visualText =
    role === 'user'
      ? syncedChatVisual.value?.userBubbleText || storyVis?.userCardText
      : syncedChatVisual.value?.charBubbleText || storyVis?.cardText;
  const fallbackBg = role === 'user' ? activeTheme.value.accentSoft : activeTheme.value.bg;
  const resolvedBg = visualBg || fallbackBg;
  const isTranslucent = /rgba?\(|hsla?\(/i.test(resolvedBg);

  return {
    backgroundColor: hasCustomCardBg ? undefined : resolvedBg,
    borderColor: hasCustomCardBorder
      ? undefined
      : syncedChatVisual.value?.borderColor || storyVis?.borderColor || activeTheme.value.border,
    color: visualText || activeTheme.value.text,
    borderRadius: syncedChatVisual.value
      ? `${syncedChatVisual.value.bubbleRadius}px`
      : storyVis
        ? `${storyVis.cardRadius}px`
        : undefined,
    fontFamily: syncedChatVisual.value?.fontFamily || storyVis?.fontFamily || undefined,
    backdropFilter: isTranslucent ? 'blur(10px)' : undefined,
    WebkitBackdropFilter: isTranslucent ? 'blur(10px)' : undefined,
  };
}

const activeMessages = computed<ChatMessage[]>(() => {
  if (!activeCharacter.value) return [];
  return storyChats.value[activeCharacter.value.id] ?? [];
});

const latestStatusBar = computed<ParsedStatusBar | null>(() => {
  if (!activeCharacter.value) return null;
  let rawStatusBar: ParsedStatusBar | null = null;
  if (activeMessages.value.length > 0) {
    rawStatusBar = extractLatestStoryStatus(activeMessages.value);
    if (!rawStatusBar) {
      for (let i = activeMessages.value.length - 1; i >= 0; i -= 1) {
        const msg = activeMessages.value[i];
        if (msg.senderRole !== 'character') continue;
        const formatted = renderStoryDisplayContent(msg, i);
        const parsed = parseStatusBarFromText(formatted);
        if (parsed) {
          rawStatusBar = parsed;
          break;
        }
      }
    }
  }
  return reconcileStatusBarWithVariables(rawStatusBar, activeVarDefs.value, activeVarValues.value);
});

const applicableRegexRules = computed<GlobalRegexRule[]>(() => {
  const charId = activeCharacter.value?.id;
  if (!charId) return [];
  return [...globalRegexRules.value]
    .filter((r) => r.scope === 'global' || r.characterIds.includes(charId))
    .sort((a, b) => a.order - b.order);
});

const mufyStatusRegexInstalled = computed(() =>
  hasMufyStatusRegexInstalled(globalRegexRules.value)
);

const activeQuickReplies = computed(() => {
  if (!tavernSettings.value.showQuickReplyBar || !activeCharacter.value) return [];
  return getEffectiveQuickRepliesForCharacter(activeCharacter.value.id);
});

const activeFamilyState = computed(() => {
  if (!activeCharacter.value) return null;
  void islandFamilyByChar.value;
  return getPairFamilyState(activeCharacter.value.id);
});

const activePairChildren = computed(() => {
  if (!activeCharacter.value) return [];
  void islandChildren.value;
  return getChildrenForCharacter(activeCharacter.value.id);
});

function patchRoomSettings(patch: Partial<StoryRoomSettings>) {
  if (!activeCharacter.value) return;
  updateStoryRoomSettings(activeCharacter.value.id, patch);
}

function handleToggleRegexRule(rule: GlobalRegexRule) {
  saveGlobalRegexRule({
    ...rule,
    disabled: !rule.disabled,
  });
  renderVersion.value += 1;
}

function handleInstallMufyStatusRegex() {
  if (mufyStatusRegexInstalled.value) return;
  const minOrder = globalRegexRules.value.reduce((m, r) => Math.min(m, r.order), 1);
  saveGlobalRegexRule(createMufyStatusRegexTemplate(minOrder - 1));
  summaryBanner.value = '已添加「Mufy 状态栏组件渲染」模板到正则工坊';
  renderVersion.value += 1;
}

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
  isSettingsDrawerOpen.value = false;
  isStatusExpanded.value = false;
  showVariableInspector.value = false;
  scrollToBottom();
}

function exitStoryRoom() {
  activeCharId.value = null;
  confirmingRecallId.value = null;
  editingMessage.value = null;
  replyError.value = '';
  summaryBanner.value = '';
  isSettingsDrawerOpen.value = false;
  isStatusExpanded.value = false;
  showVariableInspector.value = false;
}

function stripHtmlForPreview(raw: string): string {
  const withoutStyle = raw.replace(/<style[\s\S]*?<\/style>/gi, '');
  const withoutStatus = withoutStyle.replace(/<StatusBar\b[^>]*>[\s\S]*?<\/StatusBar>/gi, '');
  const withoutTags = withoutStatus.replace(/<[^>]+>/g, ' ');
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
    const turnVarValues = resolveCharacterVarValues(char.id, 'story');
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
      storyStatusBarProtocol: activeRoomSettings.value.statusBarProtocolEnabled,
      variableDefs: char.variables,
      variableValues: turnVarValues,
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
      variableValues: turnVarValues,
      onTokenUsage: recordTokenUsage,
    });

    if (!res.ok) {
      const profLabel = activeChatApiProfile.value?.name || '当前方案';
      const modelLabel = activeChatApiProfile.value?.model || '未填模型';
      replyError.value = `【${profLabel} · ${modelLabel}】${res.error}`;
      return;
    }

    const savedMsg = appendStoryMessage(char.id, {
      senderRole: 'character',
      senderId: char.id,
      senderName: char.name,
      content: res.content,
    });
    applyAiVariableUpdates(char.id, 'story', savedMsg.id, res.varUpdateSourceText, {
      variantIndex: 0,
      allowStatusBarFallback: true,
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

function handleBridgeCommand(cmd: InteractiveBridgeCommand) {
  if (cmd.kind === 'send') {
    if (cmd.text) void handleSendStoryInput(cmd.text);
    return;
  }
  if (cmd.kind === 'fill') {
    if (cmd.text) draftInput.value = cmd.text;
    return;
  }
  if (cmd.kind === 'trigger') {
    void triggerStoryGeneration();
    return;
  }
  if (cmd.kind === 'option') {
    handleSelectOption(cmd.text);
    return;
  }
  if (cmd.kind === 'toast' && cmd.text) {
    summaryBanner.value = cmd.text;
    window.setTimeout(() => {
      if (summaryBanner.value === cmd.text) summaryBanner.value = '';
    }, 2600);
  }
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
    variables: activeVarValues.value,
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
    const regenVarValues = resolveCharacterVarValues(char.id, 'story', {
      beforeMessageId: msg.id,
    });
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
      storyStatusBarProtocol: activeRoomSettings.value.statusBarProtocolEnabled,
      variableDefs: char.variables,
      variableValues: regenVarValues,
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
      variableValues: regenVarValues,
      onTokenUsage: recordTokenUsage,
    });

    if (!res.ok) {
      const profLabel = activeChatApiProfile.value?.name || '当前方案';
      const modelLabel = activeChatApiProfile.value?.model || '未填模型';
      replyError.value = `【${profLabel} · ${modelLabel}】${res.error}`;
      return;
    }

    addStoryRegeneratedVariant(char.id, msg.id, res.content);
    const updatedMsg = (storyChats.value[char.id] ?? []).find((m) => m.id === msg.id);
    applyAiVariableUpdates(char.id, 'story', msg.id, res.varUpdateSourceText, {
      variantIndex: updatedMsg?.activeVariantIndex ?? (msg.variants?.length ?? 1),
      baseFromMessageSnapshot: true,
      allowStatusBarFallback: true,
    });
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

const copiedErrorNotice = ref(false);

async function handleCopyErrorText() {
  if (!replyError.value) return;
  try {
    await navigator.clipboard.writeText(replyError.value);
    copiedErrorNotice.value = true;
    setTimeout(() => {
      copiedErrorNotice.value = false;
    }, 1500);
  } catch {
    // Ignore clipboard failure
  }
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
    variables: activeVarValues.value,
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
      variables: activeVarValues.value,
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
      targetLang: tavernSettings.value.translateTargetLang,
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
  <section aria-label="剧情模式应用" class="relative flex h-full flex-col overflow-hidden">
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
    <!-- LEVEL 2: Mufy 风格沉浸式长文 + 混合剧场     -->
    <!-- ========================================== -->
    <div
      v-else
      id="story-room-stage"
      class="relative flex h-full flex-col overflow-hidden"
    >
      <component :is="'style'" v-if="scopedMufyRoomCss" v-text="scopedMufyRoomCss" />

      <!-- Mufy & SillyTavern CSS hookable background & overlay layers -->
      <div
        class="story-backdrop-img pointer-events-none absolute inset-0 z-0 bg-cover bg-center transition-all duration-200"
        :style="storyBackdropWallpaperStyle"
        aria-hidden="true"
      />
      <div class="story-backdrop-overlay pointer-events-none absolute inset-0 z-0" aria-hidden="true" />

      <!-- Immersive Floating Exit Pill -->
      <button
        v-if="activeRoomSettings.immersiveMode"
        type="button"
        title="退出沉浸阅读"
        class="absolute right-3 top-2.5 z-20 flex items-center gap-1 rounded-full border border-theme-border/80 bg-theme-surface/85 px-2.5 py-1 text-[11px] font-medium text-theme-ink shadow-sm backdrop-blur-md transition-opacity hover:bg-theme-surface"
        @click="patchRoomSettings({ immersiveMode: false })"
      >
        <Minimize2 :size="12" />
        <span>退出沉浸</span>
      </button>

      <!-- Top Header -->
      <div
        v-if="!activeRoomSettings.immersiveMode"
        class="story-header relative z-10 flex h-11 shrink-0 items-center justify-between gap-1.5 border-b border-theme-border bg-theme-bg px-2 sm:px-3"
      >
        <button
          type="button"
          class="flex min-h-[40px] min-w-[40px] shrink-0 items-center gap-0.5 rounded-xl px-1.5 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="exitStoryRoom"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap">返回</span>
        </button>

        <div class="min-w-0 flex-1 text-center">
          <h1 class="text-sm font-semibold text-theme-ink truncate">
            {{ activeCharacter.name }}
          </h1>
          <p class="text-[10.5px] text-theme-ink-muted truncate">
            {{ activeCharacterArchiveName }} · {{ activeChatApiProfile?.name || '默认配置' }} ({{ activeChatApiProfile?.model || '未填模型' }})
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="沉浸阅读（收起工具栏）"
            class="flex h-8 items-center gap-1 rounded-lg border border-theme-border bg-theme-surface px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="patchRoomSettings({ immersiveMode: true })"
          >
            <Maximize2 :size="12" />
            <span class="hidden sm:inline">沉浸</span>
          </button>

          <button
            type="button"
            title="角色变量与数值防跑偏控制台"
            class="flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-[11px] font-medium transition-colors"
            :class="
              showVariableInspector
                ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                : 'border-theme-border bg-theme-surface text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="showVariableInspector = true"
          >
            <Activity :size="12" />
            <span>变量{{ activeVarDefs.length > 0 ? `(${activeVarDefs.length})` : '' }}</span>
          </button>

          <button
            type="button"
            title="展开剧情设置、正则关联与局部美化 CSS"
            class="relative flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors"
            :class="
              isSettingsDrawerOpen
                ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                : 'border-theme-border bg-theme-surface text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="isSettingsDrawerOpen = !isSettingsDrawerOpen"
          >
            <SlidersHorizontal :size="12" />
            <span>设置</span>
          </button>

          <button
            type="button"
            :disabled="isSummarizing || activeMessages.length === 0"
            class="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-45"
            @click="handleSummarizeNow"
          >
            <BookOpen :size="12" />
            <span class="whitespace-nowrap">
              {{ isSummarizing ? '总结中' : '总结' }}
            </span>
          </button>
        </div>
      </div>

      <!-- Top Collapsible Settings / Regex Workshop / Mufy CSS Drawer -->
      <div
        v-if="!activeRoomSettings.immersiveMode && isSettingsDrawerOpen"
        class="relative z-10 max-h-[62%] shrink-0 space-y-3 overflow-y-auto overscroll-contain border-b border-theme-border bg-theme-surface px-3.5 py-3 text-xs shadow-sm"
      >
        <!-- Theme & Mode Controls -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label class="flex items-center gap-1.5 font-medium text-theme-accent-deep">
            <Palette :size="13" class="shrink-0 text-theme-accent" />
            <select
              :value="activeThemeId"
              aria-label="角色专属界面风格"
              class="rounded-lg border border-theme-border bg-theme-bg px-2 py-1 text-xs font-medium text-theme-ink focus:outline-none"
              @change="handleThemeChange"
            >
              <option v-for="t in themeOptions" :key="t.id" :value="t.id">
                {{ t.label }}
              </option>
            </select>
          </label>

          <div class="flex flex-wrap items-center gap-1.5">
            <button
              v-if="activeFamilyState && (activeFamilyState.contraceptionStatus === 'contraception' || activeFamilyState.contraceptionStatus === 'trying')"
              type="button"
              class="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors"
              :class="
                activeFamilyState.contraceptionStatus === 'trying'
                  ? 'border-[#D99B9B] bg-[#FDF0F3] text-[#9B4C58]'
                  : 'border-theme-border bg-theme-bg text-theme-accent-deep hover:bg-theme-tint-hover'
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
              class="rounded-lg border border-theme-border bg-theme-bg px-2 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="optionTriggerMode = optionTriggerMode === 'send' ? 'fill' : 'send'"
            >
              选项：{{ optionTriggerMode === 'send' ? '直接发送' : '填入输入框' }}
            </button>

            <button
              type="button"
              class="flex items-center gap-1 rounded-lg border border-theme-border bg-theme-bg px-2 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="forceRerenderAll"
            >
              <RefreshCw :size="11" />
              <span>重渲染</span>
            </button>
          </div>
        </div>

        <!-- Quick Switch Active Chat API Scheme -->
        <div class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-bg/80 p-2.5">
          <div class="min-w-0">
            <p class="font-medium text-theme-ink">当前剧情 API 方案</p>
            <p class="text-[10.5px] text-theme-ink-muted truncate">
              模型：{{ activeChatApiProfile?.model || '未填模型' }}
            </p>
          </div>
          <select
            :value="activeChatApiId"
            aria-label="切换剧情 API 方案"
            class="max-w-[156px] shrink-0 rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-xs font-medium text-theme-ink focus:outline-none"
            @change="setActiveChatApi(($event.target as HTMLSelectElement).value); replyError = ''"
          >
            <option v-for="prof in chatApiProfiles" :key="prof.id" :value="prof.id">
              {{ prof.name }} ({{ prof.model || '未填' }})
            </option>
          </select>
        </div>

        <!-- Selectable Story Beautification (Global + Per-Char Override) -->
        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-bg/80 p-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="font-medium text-theme-ink">剧情美化方案（全局 / 本角可选）</p>
              <p class="text-[10.5px] text-theme-ink-muted">
                维纳斯创作或内置的剧情美化可直接全局套用或单角绑定
              </p>
            </div>
            <button
              type="button"
              class="shrink-0 rounded-lg border border-theme-border bg-theme-tint px-2 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="emit('open-spirit', 'story')"
            >
              找维纳斯写代码
            </button>
          </div>

          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label class="block space-y-1">
              <span class="text-[10.5px] text-theme-ink-muted">全部剧情全局默认</span>
              <select
                :value="activeGlobalStoryBeautifyId"
                aria-label="全部剧情全局美化方案"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-xs font-medium text-theme-ink focus:outline-none"
                @change="setGlobalStoryBeautify(($event.target as HTMLSelectElement).value)"
              >
                <option v-for="p in storyBeautifyPresets" :key="p.id" :value="p.id">
                  {{ p.name }}
                </option>
              </select>
            </label>

            <label class="block space-y-1">
              <span class="text-[10.5px] text-theme-ink-muted">当前角色单独选用</span>
              <select
                :value="activeCharStoryBeautifySelection"
                aria-label="当前角色剧情美化方案"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-xs font-medium text-theme-ink focus:outline-none"
                @change="activeCharacter && setCharacterStoryBeautify(activeCharacter.id, ($event.target as HTMLSelectElement).value)"
              >
                <option value="">跟随全局剧情美化</option>
                <option value="__none__">关闭美化（仅原生配色）</option>
                <option v-for="p in storyBeautifyPresets" :key="p.id" :value="p.id">
                  {{ p.name }}
                </option>
              </select>
            </label>
          </div>
        </div>

        <!-- Optional Synced Chat/SillyTavern Skin -->
        <div class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-bg/80 p-2.5">
          <div class="min-w-0">
            <p class="font-medium text-theme-ink">同步聊天/酒馆皮肤</p>
            <p class="text-[10.5px] text-theme-ink-muted">继承该皮肤的背景、气泡配色及引号/斜体台词高亮</p>
          </div>
          <select
            :value="activeRoomSettings.syncedChatThemeId || ''"
            aria-label="同步聊天或酒馆皮肤"
            class="max-w-[146px] shrink-0 rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-xs font-medium text-theme-ink focus:outline-none"
            @change="patchRoomSettings({ syncedChatThemeId: ($event.target as HTMLSelectElement).value })"
          >
            <option value="">不同步（原生）</option>
            <option v-for="skin in chatThemes" :key="skin.id" :value="skin.id">
              {{ skin.name }}
            </option>
          </select>
        </div>

        <!-- Mufy Protocol & Typography Switches -->
        <div class="grid grid-cols-1 gap-2 rounded-2xl border border-theme-border bg-theme-bg/80 p-2.5 sm:grid-cols-2">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="font-medium text-theme-ink">Mufy 实时状态栏协议</p>
              <p class="text-[10.5px] text-theme-ink-muted">仅在顶部折叠栏显示，正文隐藏原始状态块</p>
            </div>
            <ElasticSwitch
              :model-value="activeRoomSettings.statusBarProtocolEnabled"
              size="sm"
              aria-label="Mufy 实时状态栏协议"
              @update:model-value="patchRoomSettings({ statusBarProtocolEnabled: $event })"
            />
          </div>

          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="font-medium text-theme-ink">台词高亮与旁白排版</p>
              <p class="text-[10.5px] text-theme-ink-muted">区分对白高亮、动作旁白与分隔符</p>
            </div>
            <ElasticSwitch
              :model-value="activeRoomSettings.dialogueHighlightEnabled"
              size="sm"
              aria-label="台词高亮与旁白排版"
              @update:model-value="patchRoomSettings({ dialogueHighlightEnabled: $event })"
            />
          </div>
        </div>

        <!-- Linked Regex Workshop Rules -->
        <div class="rounded-2xl border border-theme-border bg-theme-bg/80 p-2.5">
          <div class="mb-2 flex items-center justify-between gap-2">
            <span class="font-semibold text-theme-ink">关联「正则工坊」规则</span>
            <button
              v-if="!mufyStatusRegexInstalled"
              type="button"
              class="flex items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="handleInstallMufyStatusRegex"
            >
              <Plus :size="11" />
              <span>添加 Mufy 状态栏正则模板</span>
            </button>
            <span v-else class="text-[10.5px] text-theme-accent-deep">
              已含 Mufy 状态栏模板
            </span>
          </div>

          <div v-if="applicableRegexRules.length === 0" class="py-1 text-[11px] text-theme-ink-muted">
            暂无适用于当前角色的正则规则，可前往「正则工坊」创建或点击上方一键添加模板。
          </div>

          <div v-else class="max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
            <label
              v-for="rule in applicableRegexRules"
              :key="rule.id"
              class="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-theme-border bg-theme-surface px-2.5 py-1.5"
            >
              <div class="min-w-0 flex-1">
                <p class="truncate text-[11.5px] font-medium text-theme-ink">
                  {{ rule.scriptName }}
                </p>
                <p class="text-[10px] text-theme-ink-muted">
                  {{ rule.scope === 'global' ? '全局生效' : '当前角色专属' }} · 仅显示{{ rule.markdownOnly ? '开启' : '关闭' }}
                </p>
              </div>
              <input
                type="checkbox"
                :checked="!rule.disabled"
                class="h-4 w-4 shrink-0 accent-[var(--phone-accent,#6E859B)]"
                @change="handleToggleRegexRule(rule)"
              />
            </label>
          </div>
        </div>

        <!-- Local Mufy CSS Editor -->
        <div class="rounded-2xl border border-theme-border bg-theme-bg/80 p-2.5">
          <div class="mb-1 flex items-center justify-between gap-2">
            <span class="font-semibold text-theme-ink">房间局部美化 CSS（自动兼容 Mufy 选择器）</span>
            <button
              v-if="activeRoomSettings.customCss.trim()"
              type="button"
              class="text-[11px] text-theme-ink-muted hover:text-theme-ink"
              @click="patchRoomSettings({ customCss: '' })"
            >
              清空
            </button>
          </div>
          <p class="mb-1.5 text-[10.5px] leading-relaxed text-theme-ink-muted">
            支持直接粘贴 #mufy_chat_header、.mufy_ai_message_bubble、#mufy_chat_input_container、#mufy_background_image 等 Mufy 美化代码，仅作用于本角色房间。
          </p>
          <textarea
            :value="activeRoomSettings.customCss"
            rows="4"
            placeholder="/* 粘贴 Mufy 美化 CSS，如：&#10;.mufy_ai_message_bubble { border-radius: 20px; } */"
            class="w-full rounded-xl border border-theme-border bg-theme-surface p-2 font-mono text-[11px] text-theme-ink focus:border-theme-accent focus:outline-none"
            @input="patchRoomSettings({ customCss: ($event.target as HTMLTextAreaElement).value })"
          />
        </div>
      </div>

      <!-- Top Collapsible Live StatusBar HUD (Shown ONLY at top; raw StatusBar hidden from narrative body) -->
      <div
        v-if="!activeRoomSettings.immersiveMode && (latestStatusBar || activeRoomSettings.statusBarProtocolEnabled || activeVarDefs.length > 0)"
        class="story-statusbar-drawer relative z-10 shrink-0 border-b border-theme-border bg-theme-surface-soft/95 px-3 py-1.5 text-xs backdrop-blur-xs"
      >
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-2 text-left"
            @click="isStatusExpanded = !isStatusExpanded"
          >
            <span class="flex shrink-0 items-center gap-1 rounded-md bg-theme-tint px-1.5 py-0.5 text-[10.5px] font-semibold text-theme-accent-deep">
              <Activity :size="11" />
              <span>实时状态</span>
            </span>

            <span v-if="latestStatusBar" class="truncate text-[11.5px] text-theme-ink tabular-nums">
              {{
                [
                  latestStatusBar.mood ? `心情 ${latestStatusBar.mood}` : '',
                  latestStatusBar.location || latestStatusBar.scene || '',
                  latestStatusBar.affection ? `好感 ${latestStatusBar.affection}` : '',
                  ...activeHudVarSummaries.filter(
                    (s) =>
                      !s.startsWith('当前心情') &&
                      !s.startsWith('当前地点') &&
                      !s.startsWith('好感度') &&
                      !s.startsWith('当前衣着')
                  ),
                ]
                  .filter(Boolean)
                  .join(' · ') || '点击展开查看当前角色状态'
              }}
            </span>
            <span v-else-if="activeHudVarSummaries.length > 0" class="truncate text-[11.5px] text-theme-ink tabular-nums">
              {{ activeHudVarSummaries.join(' · ') }}
            </span>
            <span v-else class="truncate text-[11px] text-theme-ink-muted">
              已启用状态栏协议，下一次角色回复将同步最新状态
            </span>

            <ChevronUp v-if="isStatusExpanded" :size="14" class="shrink-0 text-theme-ink-muted" />
            <ChevronDown v-else :size="14" class="shrink-0 text-theme-ink-muted" />
          </button>

          <button
            type="button"
            class="shrink-0 whitespace-nowrap rounded-md border border-theme-border bg-theme-surface px-1.5 py-0.5 text-[10.5px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click.stop="showVariableInspector = true"
          >
            校准变量
          </button>
        </div>

        <div
          v-if="isStatusExpanded && latestStatusBar"
          class="mt-2 space-y-2 rounded-2xl border border-theme-border bg-theme-bg p-2.5 text-[11.5px]"
        >
          <div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <div v-if="latestStatusBar.time" class="flex items-start gap-1.5">
              <Clock :size="12" class="mt-0.5 shrink-0 text-theme-accent" />
              <span class="text-theme-ink"><strong class="text-theme-ink-muted">时间：</strong>{{ latestStatusBar.time }}</span>
            </div>
            <div v-if="latestStatusBar.location || latestStatusBar.scene" class="flex items-start gap-1.5">
              <MapPin :size="12" class="mt-0.5 shrink-0 text-theme-accent" />
              <span class="text-theme-ink"><strong class="text-theme-ink-muted">场景：</strong>{{ latestStatusBar.location || latestStatusBar.scene }}</span>
            </div>
            <div v-if="latestStatusBar.mood" class="flex items-start gap-1.5">
              <Activity :size="12" class="mt-0.5 shrink-0 text-theme-accent" />
              <span class="text-theme-ink"><strong class="text-theme-ink-muted">心情：</strong>{{ latestStatusBar.mood }}</span>
            </div>
            <div v-if="latestStatusBar.outfit" class="flex items-start gap-1.5">
              <Shirt :size="12" class="mt-0.5 shrink-0 text-theme-accent" />
              <span class="text-theme-ink"><strong class="text-theme-ink-muted">衣着：</strong>{{ latestStatusBar.outfit }}</span>
            </div>
          </div>

          <div v-if="latestStatusBar.affection" class="space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-1 text-theme-ink-muted">
                <Heart :size="12" class="text-theme-accent" />
                <span>好感羁绊</span>
              </span>
              <span class="font-medium text-theme-ink">{{ latestStatusBar.affection }}</span>
            </div>
            <div
              v-if="typeof latestStatusBar.affectionPercent === 'number'"
              class="h-1.5 w-full overflow-hidden rounded-full bg-theme-border"
            >
              <div
                class="h-full rounded-full transition-all duration-300"
                :style="{
                  width: `${latestStatusBar.affectionPercent}%`,
                  background: `linear-gradient(90deg, ${activeTheme.accent}, ${activeTheme.accentSoft})`,
                }"
              />
            </div>
          </div>

          <div
            v-for="(extra, eIdx) in latestStatusBar.fields"
            :key="eIdx"
            class="flex items-baseline justify-between gap-2 border-t border-dashed border-theme-border pt-1"
          >
            <span class="text-theme-ink-muted">{{ extra.label }}</span>
            <span class="text-right text-theme-ink">{{ extra.value }}</span>
          </div>

          <blockquote
            v-if="latestStatusBar.innerThought"
            class="rounded-xl border-l-2 border-theme-accent bg-theme-surface px-2.5 py-1.5 text-[11px] italic text-theme-ink-muted"
          >
            “{{ latestStatusBar.innerThought }}”
          </blockquote>
        </div>
      </div>

      <!-- Pregnancy / Adoption / Kids Status Strip when active -->
      <div
        v-if="
          !activeRoomSettings.immersiveMode &&
          activeFamilyState &&
          (activeFamilyState.contraceptionStatus === 'pregnant' ||
            activeFamilyState.contraceptionStatus === 'adopting' ||
            activePairChildren.length > 0)
        "
        class="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-theme-border bg-[#FDF7F5] px-3 py-1.5 text-[11px] text-[#7D4B4E]"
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
        class="relative z-10 shrink-0 border-b border-theme-border px-3 py-2 text-xs"
        :class="replyError ? 'bg-[#F7ECEA] text-[#8C453E]' : 'bg-theme-tint text-theme-accent-deep'"
      >
        <p class="break-words leading-relaxed">{{ replyError || summaryBanner }}</p>
        <div v-if="replyError" class="mt-1.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            class="rounded-lg border border-[#D8B4AE] bg-white/80 px-2 py-0.5 text-[11px] font-medium text-[#8C453E] hover:bg-white"
            @click="triggerStoryGeneration()"
          >
            重试一次
          </button>
          <button
            type="button"
            class="rounded-lg border border-[#D8B4AE] bg-white/80 px-2 py-0.5 text-[11px] font-medium text-[#8C453E] hover:bg-white"
            @click="handleCopyErrorText"
          >
            {{ copiedErrorNotice ? '已复制错误' : '复制报错详情' }}
          </button>
          <button
            type="button"
            class="rounded-lg px-2 py-0.5 text-[11px] text-[#8C453E]/80 hover:text-[#8C453E]"
            @click="replyError = ''"
          >
            关闭
          </button>
        </div>
      </div>

      <!-- Immersive Long-Form Narrative Stage -->
      <div
        ref="storyScrollRef"
        class="story-scroll-stage relative z-10 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3.5 py-4 transition-colors duration-200"
        :class="activeRoomSettings.immersiveMode ? 'pt-10' : ''"
        :style="{
          backgroundColor:
            scopedMufyRoomCss || (syncedChatVisual && isSafeMediaUrl(syncedChatVisual.wallpaperUrl))
              ? undefined
              : activeTheme.surface,
        }"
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
            支持长文叙事与混合 HTML/CSS/SVG 组件、顶部实时状态栏同步与 Mufy 局部美化样式。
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
          class="story-card rounded-3xl border p-4 shadow-[0_4px_16px_rgba(47,58,68,0.05)] transition-colors"
          :class="msg.senderRole === 'user' ? 'story-card-user' : 'story-card-ai'"
          :style="getStoryCardStyle(msg.senderRole)"
        >
          <!-- Card Header -->
          <div
            class="mb-2.5 flex items-center justify-between gap-2 border-b pb-2"
            :style="{ borderColor: syncedChatVisual?.borderColor || activeTheme.border }"
          >
            <div class="flex min-w-0 items-center gap-2">
              <span
                class="story-sender-name text-xs font-semibold truncate"
                :style="{ color: syncedChatVisual?.quoteTextColor || activeTheme.accent }"
              >
                {{ msg.senderRole === 'user' ? (effectiveUserMask?.name?.trim() || '我的行动 / 话语') : msg.senderName }}
              </span>
              <span
                class="text-[11px] opacity-65"
                :style="syncedChatVisual?.charBubbleText ? undefined : { color: activeTheme.muted }"
              >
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

          <!-- Content: User prose vs Character Mixed HTML/CSS/Typography -->
          <p
            v-if="msg.senderRole === 'user'"
            class="whitespace-pre-wrap text-[14px] leading-[1.8]"
          >
            {{ renderStoryDisplayContent(msg, msgIdx) }}
          </p>
          <StoryMixedContent
            v-else
            :raw-content="renderStoryDisplayContent(msg, msgIdx)"
            :scope-id="`story-msg-${msg.id}`"
            :theme-id="activeThemeId"
            :char-name="activeCharacter.name"
            :user-name="effectiveUserMask?.name?.trim() || '我'"
            :render-version="renderVersion"
            :hide-status-bar="activeRoomSettings.hideInlineStatusBar"
            :dialogue-highlight="activeRoomSettings.dialogueHighlightEnabled"
            :quote-color="syncedChatVisual?.quoteTextColor || ''"
            :italics-color="syncedChatVisual?.italicsTextColor || ''"
            @bridge-command="handleBridgeCommand"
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

          <!-- Variable Change Audit Note -->
          <div
            v-if="msg.senderRole === 'character' && msg.varChanges && msg.varChanges.length > 0"
            class="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-theme-ink-muted tabular-nums"
          >
            <span class="font-medium text-theme-accent-deep">数值变动：</span>
            <span>
              {{
                msg.varChanges
                  .map((ch) =>
                    ch.blockedByLock
                      ? `${ch.label} ${ch.oldValue}(已锁拦截)`
                      : `${ch.label} ${ch.oldValue}→${ch.newValue}${typeof ch.delta === 'number' && ch.delta !== 0 ? `(${ch.delta > 0 ? `+${ch.delta}` : ch.delta})` : ''}`
                  )
                  .join(' · ')
              }}
            </span>
          </div>

          <!-- Message Action Bar (Compact in Immersive Mode) -->
          <div
            v-if="!activeRoomSettings.immersiveMode"
            class="mt-3 flex flex-wrap items-center justify-end gap-1.5 border-t pt-2.5 text-[11px] opacity-80"
            :style="{
              borderColor: syncedChatVisual?.borderColor || activeTheme.border,
              color: syncedChatVisual?.charBubbleText ? undefined : activeTheme.muted,
            }"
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
              class="flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors disabled:opacity-45"
              :style="
                msgIdx === activeMessages.length - 1
                  ? { backgroundColor: activeTheme.accentSoft, color: activeTheme.accent }
                  : {}
              "
              @click="handleRegenerateMessage(msg)"
            >
              <RotateCcw :size="12" />
              <span>{{ msgIdx === activeMessages.length - 1 ? '重Roll' : '重新生成' }}</span>
            </button>

            <button
              type="button"
              class="flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 transition-colors"
              :class="confirmingRecallId === msg.id ? 'bg-[#8C453E] text-theme-on-accent' : 'hover:opacity-80'"
              @click="handleRecallConfirm(msg.id)"
            >
              <Undo2 :size="12" />
              <span>{{ confirmingRecallId === msg.id ? '确认回溯(清后续)' : '回溯到此楼' }}</span>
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

          <div
            v-else-if="msgIdx === activeMessages.length - 1 && msg.senderRole === 'character'"
            class="mt-2 flex justify-end gap-2 text-[11px]"
            :style="{ color: activeTheme.muted }"
          >
            <button
              type="button"
              :disabled="isReplying"
              class="flex min-h-[28px] items-center gap-1 rounded-lg border px-2.5 py-0.5 font-medium disabled:opacity-45"
              :style="{
                borderColor: activeTheme.border,
                backgroundColor: activeTheme.accentSoft,
                color: activeTheme.accent,
              }"
              @click="handleRegenerateMessage(msg)"
            >
              <RotateCcw :size="11" />
              <span>重Roll</span>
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
        v-if="!activeRoomSettings.immersiveMode && activeQuickReplies.length > 0"
        class="relative z-10 flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-theme-border bg-theme-surface-soft/85 px-3 py-1.5"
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

      <!-- Bottom Narrative Input Bar -->
      <div class="story-input-bar relative z-10 shrink-0 border-t border-theme-border bg-theme-bg px-3 pb-14 pt-2">
        <div class="flex items-end gap-2">
          <textarea
            v-model="draftInput"
            rows="2"
            placeholder="输入你的行动、对白或剧情走向..."
            class="story-input-field min-h-[44px] max-h-28 flex-1 resize-none rounded-2xl border border-theme-border bg-theme-surface px-3 py-2 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />

          <div class="flex shrink-0 flex-col gap-1.5">
            <button
              type="button"
              :disabled="isReplying || !draftInput.trim()"
              class="story-send-btn flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent transition-opacity disabled:opacity-45"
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

      <!-- Live Variable Inspector Modal -->
      <VariableInspectorModal
        :open="showVariableInspector"
        :character-id="activeCharacter?.id || ''"
        scope="story"
        @close="showVariableInspector = false"
      />
    </div>
  </section>
</template>
