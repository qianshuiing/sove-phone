<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Code2,
  Feather,
  Gamepad2,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Palette,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-vue-next';
import venusBannerImg from '../assets/images/venus_atelier_banner_1797606995558.jpg';
import venusPortraitImg from '../assets/images/venus_spirit_portrait_1797606994838.jpg';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import { createId, useAppStore } from '../composables/useAppStore';
import type {
  ChatThemePreset,
  CustomWidgetTemplate,
  GlobalThemePreset,
  SimulatorThemePreset,
  SimulatorWorldData,
  SpiritChatMessage,
  StoryBeautifyPreset,
  VenusBeautifyScope,
  VenusResolvedScope,
  VenusThemeDraft,
} from '../types/models';
import { idbReadAllEntries } from '../utils/idbStorage';
import {
  BUILTIN_GLOBAL_THEMES,
  BUILTIN_SIMULATOR_THEMES,
  BUILTIN_STORY_BEAUTIFY_PRESETS,
  CHAT_BUBBLE_PRESET_TEMPLATES,
  DEFAULT_THEME_PALETTE,
  resolveThemePalette,
} from '../utils/themeCssEngine';
import {
  detectVenusDirectApplyCommand,
  requestVenusBeautifyReply,
  VENUS_QUICK_PROMPTS,
  VENUS_RESOLVED_SCOPE_LABELS,
  VENUS_SCOPE_LABELS,
} from '../utils/venusEngine';

const SIMULATOR_WORLDS_KEY = 'mini_phone_simulator_worlds_v1';

const props = defineProps<{
  initialScope?: VenusBeautifyScope;
}>();

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  characters,
  aiSettings,
  chatApiProfiles,
  activeChatApiId,
  activeChatApiProfile,
  setActiveChatApi,
  recordTokenUsage,
  globalThemes,
  activeGlobalThemeId,
  saveGlobalTheme,
  deleteGlobalTheme,
  setActiveGlobalTheme,
  chatThemes,
  saveChatTheme,
  deleteChatTheme,
  setCharacterChatTheme,
  storyBeautifyPresets,
  activeGlobalStoryBeautifyId,
  saveStoryBeautifyPreset,
  deleteStoryBeautifyPreset,
  setGlobalStoryBeautify,
  setCharacterStoryBeautify,
  simulatorThemes,
  activeGlobalSimulatorThemeId,
  saveSimulatorTheme,
  deleteSimulatorTheme,
  setGlobalSimulatorTheme,
  setSimulatorWorldTheme,
  customWidgets,
  saveCustomWidget,
  deleteCustomWidget,
  addWidgetToDesktop,
  spiritMessages,
  appendSpiritMessage,
  updateSpiritMessage,
  clearSpiritMessages,
} = useAppStore();

type SpiritTab = 'workshop' | 'vault';

const activeTab = ref<SpiritTab>('workshop');
const selectedScope = ref<VenusBeautifyScope>(props.initialScope ?? 'auto');
const autoApplyEnabled = ref(true);
const targetCharId = ref<string>('__global__');
const targetWorldId = ref<string>('__global__');
const vaultScopeFilter = ref<'all' | VenusResolvedScope>('all');

const promptInput = ref('');
const isSending = ref(false);
const notice = ref<{ ok: boolean; text: string } | null>(null);
const portraitError = ref(false);
const bannerError = ref(false);
const expandedCodeMap = ref<Record<string, boolean>>({});
const activeRefineDraft = ref<VenusThemeDraft | null>(null);
const pendingClearConfirm = ref(false);
const pendingDeleteVaultId = ref<string | null>(null);
const simulatorWorlds = ref<Array<{ id: string; name: string }>>([]);
const messagesEndRef = ref<HTMLElement | null>(null);

const builtinGlobalIds = new Set(BUILTIN_GLOBAL_THEMES.map((t) => t.id));
const builtinChatIds = new Set(CHAT_BUBBLE_PRESET_TEMPLATES.map((t) => t.id));
const builtinStoryIds = new Set(BUILTIN_STORY_BEAUTIFY_PRESETS.map((t) => t.id));
const builtinSimIds = new Set(BUILTIN_SIMULATOR_THEMES.map((t) => t.id));

watch(
  () => props.initialScope,
  (nextScope) => {
    if (nextScope) {
      selectedScope.value = nextScope;
      activeTab.value = 'workshop';
    }
  }
);

async function loadSimulatorWorldSummaries() {
  const list: Array<{ id: string; name: string }> = [];
  let raw = '';
  try {
    const idb = await idbReadAllEntries();
    if (typeof idb[SIMULATOR_WORLDS_KEY] === 'string') {
      raw = idb[SIMULATOR_WORLDS_KEY];
    }
  } catch {
    // ignore
  }
  if (!raw) {
    try {
      raw = localStorage.getItem(SIMULATOR_WORLDS_KEY) || '';
    } catch {
      raw = '';
    }
  }
  if (!raw) {
    simulatorWorlds.value = [];
    return;
  }
  try {
    const parsed = JSON.parse(raw) as SimulatorWorldData[];
    if (Array.isArray(parsed)) {
      for (const w of parsed) {
        if (w && typeof w.id === 'string' && typeof w.name === 'string') {
          list.push({ id: w.id, name: w.name });
        }
      }
    }
  } catch {
    // ignore
  }
  simulatorWorlds.value = list;
}

onMounted(() => {
  void loadSimulatorWorldSummaries();
  void scrollToBottom();
});

async function scrollToBottom() {
  await nextTick();
  messagesEndRef.value?.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

watch(
  () => spiritMessages.value.length,
  () => {
    void scrollToBottom();
  }
);

function resolveTargetNameHint(scope: VenusBeautifyScope): string | undefined {
  if ((scope === 'chat' || scope === 'story') && targetCharId.value !== '__global__') {
    const char = characters.value.find((c) => c.id === targetCharId.value);
    if (char) return `指定角色：${char.name}`;
  }
  if (scope === 'simulator' && targetWorldId.value !== '__global__') {
    const w = simulatorWorlds.value.find((item) => item.id === targetWorldId.value);
    if (w) return `指定模拟器卡：${w.name}`;
  }
  if (scope === 'simulator') return '模拟器全部卡片（全局）';
  if (scope === 'story') return '剧情模式全局美化';
  return undefined;
}

function getDraftSwatches(draft: VenusThemeDraft): string[] {
  const colors: string[] = [];
  if (draft.palette) {
    const p = draft.palette;
    for (const c of [p.bg, p.surface, p.accent, p.accentDeep, p.ink]) {
      if (c && !colors.includes(c)) colors.push(c);
    }
  }
  if (draft.chatVisual) {
    const cv = draft.chatVisual;
    for (const c of [cv.userBubbleBg, cv.charBubbleBg, cv.quoteTextColor, cv.borderColor]) {
      if (c && !colors.includes(c)) colors.push(c);
    }
  }
  if (draft.storyVisual) {
    const sv = draft.storyVisual;
    for (const c of [sv.cardBg, sv.userCardBg, sv.accentColor, sv.borderColor]) {
      if (c && !colors.includes(c)) colors.push(c);
    }
  }
  if (draft.simVisual) {
    const mv = draft.simVisual;
    for (const c of [mv.headerBg, mv.cardBg, mv.userBubbleBg, mv.accentColor, mv.textColor]) {
      if (c && !colors.includes(c)) colors.push(c);
    }
  }
  if (colors.length === 0) {
    colors.push('#F9F7F2', '#98AFC7', '#536D88', '#2E3A46');
  }
  return colors.slice(0, 5);
}

function parseWidgetSizeNumbers(sizeStr?: string): { cols: number; rows: number } {
  const m = String(sizeStr || '2x2').match(/(\d)\s*[xX×]\s*(\d)/);
  if (!m) return { cols: 2, rows: 2 };
  return {
    cols: Math.max(1, Math.min(4, Number(m[1]) || 2)),
    rows: Math.max(1, Math.min(4, Number(m[2]) || 2)),
  };
}

function persistAndOptionallyApplyDraft(
  draft: VenusThemeDraft,
  applyNow: boolean,
  sourceMsgId?: string
): { savedId: string; appliedText: string } {
  const now = Date.now();
  const baseId =
    sourceMsgId
      ? spiritMessages.value.find((m) => m.id === sourceMsgId)?.savedPresetId
      : undefined;

  if (draft.scope === 'global') {
    const id = baseId && !builtinGlobalIds.has(baseId) ? baseId : createId('vglobal');
    const mergedPalette = resolveThemePalette({
      id,
      name: draft.name,
      description: draft.description,
      wallpaperUrl: draft.wallpaperUrl || '',
      css: draft.css,
      palette: {
        ...DEFAULT_THEME_PALETTE,
        ...(draft.palette ?? {}),
      },
      updatedAt: now,
    });
    const preset: GlobalThemePreset = {
      id,
      name: draft.name,
      description: draft.description,
      wallpaperUrl: draft.wallpaperUrl || '',
      css: draft.css,
      palette: mergedPalette,
      visual: draft.globalVisual,
      updatedAt: now,
    };
    saveGlobalTheme(preset);
    let appliedText = '已保存至「全局桌面」可选美化';
    if (applyNow) {
      setActiveGlobalTheme(id);
      appliedText = '已保存并应用为全局桌面主题';
    }
    if (sourceMsgId) {
      updateSpiritMessage(sourceMsgId, {
        savedPresetId: id,
        savedScope: 'global',
        appliedLabel: appliedText,
      });
    }
    return { savedId: id, appliedText };
  }

  if (draft.scope === 'chat') {
    const id = baseId && !builtinChatIds.has(baseId) ? baseId : createId('vchat');
    const preset: ChatThemePreset = {
      id,
      name: draft.name,
      description: draft.description,
      css: draft.css,
      visual: draft.chatVisual,
      updatedAt: now,
    };
    saveChatTheme(preset);
    let appliedText = '已保存至「聊天皮肤」可选方案';
    if (applyNow) {
      if (targetCharId.value !== '__global__') {
        setCharacterChatTheme(targetCharId.value, id);
        const charName = characters.value.find((c) => c.id === targetCharId.value)?.name || '角色';
        appliedText = `已保存并应用于「${charName}」聊天`;
      } else if (characters.value.length > 0) {
        for (const char of characters.value) {
          setCharacterChatTheme(char.id, id);
        }
        appliedText = '已保存并应用到全部单聊角色';
      } else {
        appliedText = '已保存皮肤（添加角色后即可在聊天中选用）';
      }
    }
    if (sourceMsgId) {
      updateSpiritMessage(sourceMsgId, {
        savedPresetId: id,
        savedScope: 'chat',
        appliedLabel: appliedText,
      });
    }
    return { savedId: id, appliedText };
  }

  if (draft.scope === 'story') {
    const id = baseId && !builtinStoryIds.has(baseId) ? baseId : createId('vstory');
    const preset: StoryBeautifyPreset = {
      id,
      name: draft.name,
      description: draft.description,
      css: draft.css,
      visual: draft.storyVisual,
      updatedAt: now,
    };
    saveStoryBeautifyPreset(preset);
    let appliedText = '已保存至「剧情模式」可选美化';
    if (applyNow) {
      if (targetCharId.value !== '__global__') {
        setCharacterStoryBeautify(targetCharId.value, id);
        const charName = characters.value.find((c) => c.id === targetCharId.value)?.name || '角色';
        appliedText = `已保存并应用到「${charName}」剧情模式`;
      } else {
        setGlobalStoryBeautify(id);
        appliedText = '已保存并设为剧情模式全局美化';
      }
    }
    if (sourceMsgId) {
      updateSpiritMessage(sourceMsgId, {
        savedPresetId: id,
        savedScope: 'story',
        appliedLabel: appliedText,
      });
    }
    return { savedId: id, appliedText };
  }

  if (draft.scope === 'simulator') {
    const id = baseId && !builtinSimIds.has(baseId) ? baseId : createId('vsim');
    const preset: SimulatorThemePreset = {
      id,
      name: draft.name,
      description: draft.description,
      css: draft.css,
      visual: draft.simVisual,
      updatedAt: now,
    };
    saveSimulatorTheme(preset);
    let appliedText = '已保存至「模拟器」可选全局美化';
    if (applyNow) {
      if (targetWorldId.value !== '__global__') {
        setSimulatorWorldTheme(targetWorldId.value, id);
        const worldName =
          simulatorWorlds.value.find((w) => w.id === targetWorldId.value)?.name || '当前模拟器卡';
        appliedText = `已保存并应用于「${worldName}」`;
      } else {
        setGlobalSimulatorTheme(id);
        appliedText = '已保存并设为模拟器全局美化（全部卡片生效）';
      }
    }
    if (sourceMsgId) {
      updateSpiritMessage(sourceMsgId, {
        savedPresetId: id,
        savedScope: 'simulator',
        appliedLabel: appliedText,
      });
    }
    return { savedId: id, appliedText };
  }

  // widget
  const id = baseId || createId('vwidget');
  const spans = parseWidgetSizeNumbers(draft.widgetConfig?.size);
  const tpl: CustomWidgetTemplate = {
    id,
    name: draft.name,
    size: `${spans.cols}x${spans.rows}`,
    spanCols: spans.cols,
    spanRows: spans.rows,
    title: draft.widgetConfig?.title || draft.name,
    subtitle: draft.widgetConfig?.subtitle || draft.description,
    imageUrl: '',
    html:
      draft.widgetConfig?.html ||
      `<div class="v-card"><div class="v-title">{{title}}</div><div class="v-sub">{{subtitle}}</div></div>`,
    css: draft.css,
    frameless: true,
    autoScale: true,
    updatedAt: now,
  };
  saveCustomWidget(tpl);
  let appliedText = '已保存至桌面小组件库';
  if (applyNow) {
    const pageIdx = addWidgetToDesktop(id, 0);
    appliedText = `已保存并放到桌面第 ${pageIdx + 1} 页`;
  }
  if (sourceMsgId) {
    updateSpiritMessage(sourceMsgId, {
      savedPresetId: id,
      savedScope: 'widget',
      appliedLabel: appliedText,
    });
  }
  return { savedId: id, appliedText };
}

function handleDraftSaveAction(msg: SpiritChatMessage, applyNow: boolean) {
  if (!msg.draft) return;
  const res = persistAndOptionallyApplyDraft(msg.draft, applyNow, msg.id);
  notice.value = { ok: true, text: `「${msg.draft.name}」${res.appliedText}` };
}

function handleLoadDraftToRefine(draft: VenusThemeDraft) {
  activeRefineDraft.value = draft;
  selectedScope.value = draft.scope;
  activeTab.value = 'workshop';
  promptInput.value = `在「${draft.name}」基础上调整：`;
  notice.value = { ok: true, text: `已载入「${draft.name}」作为微调参考` };
}

async function handleSendPrompt(overrideText?: string, overrideScope?: VenusBeautifyScope) {
  const text = (overrideText ?? promptInput.value).trim();
  if (!text || isSending.value) return;

  const useScope = overrideScope ?? selectedScope.value;
  if (overrideScope) selectedScope.value = overrideScope;

  if (!overrideText) {
    promptInput.value = '';
  }
  notice.value = null;

  const historySnapshot = [...spiritMessages.value];
  appendSpiritMessage({
    spiritId: 'venus',
    role: 'user',
    content: text,
    requestedScope: useScope,
  });

  isSending.value = true;
  try {
    const result = await requestVenusBeautifyReply({
      prompt: text,
      requestedScope: useScope,
      history: historySnapshot,
      aiSettings: aiSettings.value,
      activeProfile: activeChatApiProfile.value,
      targetNameHint: resolveTargetNameHint(useScope),
      activeDraftContext: activeRefineDraft.value,
      onTokenUsage: recordTokenUsage,
    });

    if (!result.ok) {
      appendSpiritMessage({
        spiritId: 'venus',
        role: 'spirit',
        content: result.error,
      });
      notice.value = { ok: false, text: result.error };
      return;
    }

    const appended = appendSpiritMessage({
      spiritId: 'venus',
      role: 'spirit',
      content: result.conversationalText,
      draft: result.draft ?? undefined,
    });

    if (result.draft) {
      activeRefineDraft.value = result.draft;
      const shouldAutoApply =
        autoApplyEnabled.value ||
        result.autoApplyRequested ||
        detectVenusDirectApplyCommand(text);
      const res = persistAndOptionallyApplyDraft(result.draft, shouldAutoApply, appended.id);
      notice.value = {
        ok: true,
        text: `维纳斯已完成「${result.draft.name}」，${res.appliedText}`,
      };
    }
  } finally {
    isSending.value = false;
    await scrollToBottom();
  }
}

function handleQuickPrompt(item: (typeof VENUS_QUICK_PROMPTS)[number]) {
  void handleSendPrompt(item.prompt, item.scope);
}

function handleClearConversation() {
  if (!pendingClearConfirm.value) {
    pendingClearConfirm.value = true;
    return;
  }
  pendingClearConfirm.value = false;
  clearSpiritMessages();
  activeRefineDraft.value = null;
  notice.value = { ok: true, text: '已重置与维纳斯的工坊对话' };
}

interface UnifiedVaultItem {
  key: string;
  id: string;
  scope: VenusResolvedScope;
  name: string;
  description: string;
  isBuiltin: boolean;
  isActiveGlobal: boolean;
  swatches: string[];
  draftPayload: VenusThemeDraft;
}

const vaultItems = computed<UnifiedVaultItem[]>(() => {
  const items: UnifiedVaultItem[] = [];

  for (const t of globalThemes.value) {
    const p = resolveThemePalette(t);
    items.push({
      key: `global_${t.id}`,
      id: t.id,
      scope: 'global',
      name: t.name,
      description: t.description || '全局桌面主题',
      isBuiltin: builtinGlobalIds.has(t.id),
      isActiveGlobal: activeGlobalThemeId.value === t.id,
      swatches: [p.bg, p.surface, p.accent, p.accentDeep, p.ink],
      draftPayload: {
        scope: 'global',
        name: t.name,
        description: t.description,
        css: t.css,
        palette: t.palette,
        globalVisual: t.visual,
        wallpaperUrl: t.wallpaperUrl,
      },
    });
  }

  for (const t of storyBeautifyPresets.value) {
    items.push({
      key: `story_${t.id}`,
      id: t.id,
      scope: 'story',
      name: t.name,
      description: t.description || '剧情模式美化方案',
      isBuiltin: builtinStoryIds.has(t.id),
      isActiveGlobal: activeGlobalStoryBeautifyId.value === t.id,
      swatches: [
        t.visual?.cardBg || '#FCFBF8',
        t.visual?.userCardBg || '#98AFC7',
        t.visual?.accentColor || '#536D88',
        t.visual?.borderColor || '#DFDBD0',
      ],
      draftPayload: {
        scope: 'story',
        name: t.name,
        description: t.description,
        css: t.css,
        storyVisual: t.visual,
      },
    });
  }

  for (const t of simulatorThemes.value) {
    items.push({
      key: `simulator_${t.id}`,
      id: t.id,
      scope: 'simulator',
      name: t.name,
      description: t.description || '模拟器全局美化',
      isBuiltin: builtinSimIds.has(t.id),
      isActiveGlobal: activeGlobalSimulatorThemeId.value === t.id,
      swatches: [
        t.visual?.headerBg || '#18181B',
        t.visual?.cardBg || '#27272A',
        t.visual?.userBubbleBg || '#719AE0',
        t.visual?.accentColor || '#A1B9E8',
      ],
      draftPayload: {
        scope: 'simulator',
        name: t.name,
        description: t.description,
        css: t.css,
        simVisual: t.visual,
      },
    });
  }

  for (const t of chatThemes.value) {
    items.push({
      key: `chat_${t.id}`,
      id: t.id,
      scope: 'chat',
      name: t.name,
      description: t.description || '聊天气泡皮肤',
      isBuiltin: builtinChatIds.has(t.id),
      isActiveGlobal: false,
      swatches: [
        t.visual?.userBubbleBg || '#98AFC7',
        t.visual?.charBubbleBg || '#FCFBF8',
        t.visual?.quoteTextColor || '#536D88',
        t.visual?.borderColor || '#DFDBD0',
      ],
      draftPayload: {
        scope: 'chat',
        name: t.name,
        description: t.description,
        css: t.css,
        chatVisual: t.visual,
      },
    });
  }

  for (const w of customWidgets.value) {
    items.push({
      key: `widget_${w.id}`,
      id: w.id,
      scope: 'widget',
      name: w.name,
      description: `${w.size || '2x2'} · ${w.title || w.subtitle || '桌面小组件'}`,
      isBuiltin: false,
      isActiveGlobal: false,
      swatches: ['#F9F7F2', '#98AFC7', '#536D88'],
      draftPayload: {
        scope: 'widget',
        name: w.name,
        description: w.subtitle || '桌面小组件',
        css: w.css,
        widgetConfig: {
          size: w.size || '2x2',
          title: w.title,
          subtitle: w.subtitle,
          html: w.html,
        },
      },
    });
  }

  if (vaultScopeFilter.value === 'all') return items;
  return items.filter((item) => item.scope === vaultScopeFilter.value);
});

function handleApplyVaultItem(item: UnifiedVaultItem) {
  if (item.scope === 'global') {
    setActiveGlobalTheme(item.id);
    notice.value = { ok: true, text: `已启用全局桌面主题「${item.name}」` };
    return;
  }
  if (item.scope === 'story') {
    if (targetCharId.value !== '__global__') {
      setCharacterStoryBeautify(targetCharId.value, item.id);
      const charName = characters.value.find((c) => c.id === targetCharId.value)?.name || '角色';
      notice.value = { ok: true, text: `已将「${item.name}」应用于「${charName}」剧情模式` };
    } else {
      setGlobalStoryBeautify(item.id);
      notice.value = { ok: true, text: `已将「${item.name}」设为剧情模式全局美化` };
    }
    return;
  }
  if (item.scope === 'simulator') {
    if (targetWorldId.value !== '__global__') {
      setSimulatorWorldTheme(targetWorldId.value, item.id);
      const wName =
        simulatorWorlds.value.find((w) => w.id === targetWorldId.value)?.name || '当前模拟器卡';
      notice.value = { ok: true, text: `已将「${item.name}」应用于「${wName}」` };
    } else {
      setGlobalSimulatorTheme(item.id);
      notice.value = { ok: true, text: `已将「${item.name}」设为模拟器全局美化` };
    }
    return;
  }
  if (item.scope === 'chat') {
    if (targetCharId.value !== '__global__') {
      setCharacterChatTheme(targetCharId.value, item.id);
      const charName = characters.value.find((c) => c.id === targetCharId.value)?.name || '角色';
      notice.value = { ok: true, text: `已为「${charName}」换上皮肤「${item.name}」` };
    } else {
      for (const char of characters.value) {
        setCharacterChatTheme(char.id, item.id);
      }
      notice.value = {
        ok: true,
        text:
          characters.value.length > 0
            ? `已为全部角色启用聊天皮肤「${item.name}」`
            : `请先在通讯录添加角色，或在上方选择具体角色应用`,
      };
    }
    return;
  }
  const pageIdx = addWidgetToDesktop(item.id, 0);
  notice.value = { ok: true, text: `已将小组件「${item.name}」放到桌面第 ${pageIdx + 1} 页` };
}

function handleDeleteVaultItem(item: UnifiedVaultItem) {
  if (item.isBuiltin) return;
  if (pendingDeleteVaultId.value !== item.key) {
    pendingDeleteVaultId.value = item.key;
    return;
  }
  pendingDeleteVaultId.value = null;
  if (item.scope === 'global') deleteGlobalTheme(item.id);
  else if (item.scope === 'story') deleteStoryBeautifyPreset(item.id);
  else if (item.scope === 'simulator') deleteSimulatorTheme(item.id);
  else if (item.scope === 'chat') deleteChatTheme(item.id);
  else deleteCustomWidget(item.id);
  notice.value = { ok: true, text: `已删除美化方案「${item.name}」` };
}

function toggleCodePreview(msgId: string) {
  expandedCodeMap.value = {
    ...expandedCodeMap.value,
    [msgId]: !expandedCodeMap.value[msgId],
  };
}
</script>

<template>
  <section aria-label="精灵美学工坊" class="flex h-full flex-col bg-theme-bg text-theme-ink">
    <!-- Header -->
    <header class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border bg-theme-surface/95 px-2.5 backdrop-blur-sm">
      <button
        type="button"
        class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint active:scale-95"
        @click="emit('back')"
      >
        <ChevronLeft :size="18" />
        <span class="whitespace-nowrap">返回</span>
      </button>

      <div class="flex min-w-0 items-center gap-1.5">
        <Sparkles :size="15" class="shrink-0 text-theme-accent-deep" />
        <h1 class="truncate text-sm font-semibold text-theme-ink">精灵 · 维纳斯</h1>
      </div>

      <button
        v-if="activeTab === 'workshop'"
        type="button"
        class="flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-[11px] font-medium text-theme-ink-muted hover:text-theme-ink"
        @click="handleClearConversation"
      >
        <RotateCcw :size="12" />
        <span class="whitespace-nowrap">{{ pendingClearConfirm ? '确认重置' : '新对话' }}</span>
      </button>
      <div v-else class="w-[68px]" aria-hidden="true" />
    </header>

    <!-- Sub-Navigation Tabs -->
    <div class="shrink-0 border-b border-theme-border/80 bg-theme-surface/75 px-3 py-2">
      <div class="grid grid-cols-2 gap-1.5 rounded-2xl border border-theme-border bg-theme-surface-soft p-1">
        <button
          type="button"
          class="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors"
          :class="
            activeTab === 'workshop'
              ? 'bg-theme-surface text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="activeTab = 'workshop'"
        >
          <Wand2 :size="13" />
          <span class="whitespace-nowrap">维纳斯工坊</span>
        </button>

        <button
          type="button"
          class="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors"
          :class="
            activeTab === 'vault'
              ? 'bg-theme-surface text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="activeTab = 'vault'"
        >
          <Palette :size="13" />
          <span class="whitespace-nowrap tabular-nums">可选美化库 ({{ vaultItems.length }})</span>
        </button>
      </div>
    </div>

    <!-- Notice Banner -->
    <div
      v-if="notice"
      class="mx-3 mt-2 shrink-0 rounded-xl border px-3 py-2 text-xs"
      :class="
        notice.ok
          ? 'border-theme-accent-border bg-theme-tint text-theme-accent-deep'
          : 'border-[#E5C9C5] bg-[#FAF0EE] text-[#8C453E]'
      "
    >
      {{ notice.text }}
    </div>

    <!-- ========================================== -->
    <!-- TAB 1: 维纳斯对话工坊 -->
    <!-- ========================================== -->
    <template v-if="activeTab === 'workshop'">
      <div class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3">
        <!-- Venus Identity Card (Editorial Atelier Banner) -->
        <div class="overflow-hidden rounded-3xl border border-theme-border bg-theme-surface shadow-xs">
          <div class="relative h-24 w-full overflow-hidden bg-theme-surface-soft">
            <img
              v-if="!bannerError"
              :src="venusBannerImg"
              alt="维纳斯美学工坊"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover opacity-90"
              @error="bannerError = true"
            />
            <div
              class="absolute inset-0 bg-gradient-to-t from-theme-surface via-theme-surface/35 to-transparent"
            />
          </div>

          <div class="-mt-9 relative px-3.5 pb-3.5">
            <div class="flex items-end gap-3">
              <div class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-theme-surface bg-theme-tint shadow-sm">
                <img
                  v-if="!portraitError"
                  :src="venusPortraitImg"
                  alt="美化小精灵维纳斯"
                  referrerPolicy="no-referrer"
                  class="h-full w-full object-cover"
                  @error="portraitError = true"
                />
                <Sparkles v-else :size="24" class="text-theme-accent-deep" />
              </div>

              <div class="min-w-0 flex-1 pb-0.5">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="truncate text-sm font-semibold text-theme-ink">
                    维纳斯 · 美化小精灵
                  </h2>
                  <span class="shrink-0 text-[11px] font-medium text-theme-accent-deep">
                    金发蓝眼 · Atelier
                  </span>
                </div>
                <p class="mt-0.5 text-[11px] leading-snug text-theme-ink-muted">
                  说出颜色、质感或页面部位，我会为你编写美化代码并保存为可选方案，随时一键切换。
                </p>
              </div>
            </div>

            <!-- Controls: API profile & Auto-apply switch -->
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-theme-border/80 pt-2.5">
              <div v-if="chatApiProfiles.length > 0" class="flex min-w-0 flex-1 items-center gap-1.5">
                <SlidersHorizontal :size="12" class="shrink-0 text-theme-ink-muted" />
                <select
                  :value="activeChatApiId"
                  aria-label="选择工坊 API 配置"
                  class="min-h-[30px] min-w-0 flex-1 rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] text-theme-ink focus:outline-none"
                  @change="setActiveChatApi(($event.target as HTMLSelectElement).value)"
                >
                  <option v-for="p in chatApiProfiles" :key="p.id" :value="p.id">
                    API：{{ p.name }} ({{ p.model }})
                  </option>
                </select>
              </div>
              <div v-else class="text-[11px] text-theme-ink-muted">
                使用设置中的默认模型
              </div>

              <div class="flex items-center gap-2">
                <span class="text-[11px] text-theme-ink-muted whitespace-nowrap">生成后自动启用</span>
                <ElasticSwitch
                  :model-value="autoApplyEnabled"
                  size="sm"
                  aria-label="生成后自动启用"
                  @update:model-value="autoApplyEnabled = $event"
                />
              </div>
            </div>

            <!-- Scope Selector -->
            <div class="mt-2.5 space-y-2">
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="scopeKey in (['auto', 'global', 'story', 'simulator', 'chat', 'widget'] as VenusBeautifyScope[])"
                  :key="scopeKey"
                  type="button"
                  class="min-h-[30px] rounded-xl border px-2.5 text-[11px] font-medium transition-colors"
                  :class="
                    selectedScope === scopeKey
                      ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                      : 'border-theme-border bg-theme-surface-soft text-theme-ink hover:bg-theme-tint'
                  "
                  @click="selectedScope = scopeKey"
                >
                  {{ VENUS_SCOPE_LABELS[scopeKey] }}
                </button>
              </div>

              <!-- Optional Target Binding (for Chat / Story / Simulator) -->
              <div
                v-if="selectedScope === 'story' || selectedScope === 'chat'"
                class="flex items-center gap-2 rounded-xl border border-theme-border/80 bg-theme-bg/70 px-2.5 py-1.5"
              >
                <span class="shrink-0 text-[11px] text-theme-ink-muted">
                  {{ selectedScope === 'story' ? '应用范围' : '绑定角色' }}
                </span>
                <select
                  v-model="targetCharId"
                  aria-label="选择应用目标角色"
                  class="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-theme-ink focus:outline-none"
                >
                  <option value="__global__">
                    {{ selectedScope === 'story' ? '全部剧情模式（全局默认）' : '全部单聊角色' }}
                  </option>
                  <option v-for="char in characters" :key="char.id" :value="char.id">
                    仅「{{ char.name }}」
                  </option>
                </select>
              </div>

              <div
                v-else-if="selectedScope === 'simulator'"
                class="flex items-center gap-2 rounded-xl border border-theme-border/80 bg-theme-bg/70 px-2.5 py-1.5"
              >
                <span class="shrink-0 text-[11px] text-theme-ink-muted">模拟器卡</span>
                <select
                  v-model="targetWorldId"
                  aria-label="选择应用模拟器范围"
                  class="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-theme-ink focus:outline-none"
                >
                  <option value="__global__">全部模拟器卡（全局统一美化）</option>
                  <option v-for="w in simulatorWorlds" :key="w.id" :value="w.id">
                    仅「{{ w.name }}」
                  </option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <!-- Quick Starters when conversation is short or clean -->
        <div
          v-if="spiritMessages.length <= 1"
          class="space-y-1.5 rounded-2xl border border-theme-border bg-theme-surface/90 p-3"
        >
          <p class="text-[11px] font-semibold text-theme-accent-deep">
            快捷创作灵感（点选立即请维纳斯生成并保存）
          </p>
          <div class="space-y-1.5">
            <button
              v-for="item in VENUS_QUICK_PROMPTS"
              :key="item.id"
              type="button"
              :disabled="isSending"
              class="flex w-full items-center justify-between gap-2 rounded-xl border border-theme-border bg-theme-bg/85 px-3 py-2 text-left transition hover:border-theme-accent hover:bg-theme-tint/40 active:scale-[0.99] disabled:opacity-50"
              @click="handleQuickPrompt(item)"
            >
              <div class="min-w-0 flex-1">
                <p class="truncate text-xs font-medium text-theme-ink">{{ item.title }}</p>
                <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted">{{ item.subtitle }}</p>
              </div>
              <span class="shrink-0 text-[11px] font-medium text-theme-accent-deep">
                {{ VENUS_RESOLVED_SCOPE_LABELS[item.scope] }}
              </span>
            </button>
          </div>
        </div>

        <!-- Conversation Messages -->
        <div class="space-y-3 pb-2">
          <div
            v-for="msg in spiritMessages"
            :key="msg.id"
            class="flex flex-col gap-1.5"
            :class="msg.role === 'user' ? 'items-end' : 'items-start'"
          >
            <div
              class="max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed"
              :class="
                msg.role === 'user'
                  ? 'bg-theme-accent text-theme-on-accent'
                  : 'border border-theme-border bg-theme-surface text-theme-ink'
              "
            >
              <div v-if="msg.role === 'spirit'" class="mb-1 flex items-center gap-1.5">
                <span class="text-[11px] font-semibold text-theme-accent-deep">维纳斯</span>
                <span class="text-[10px] text-theme-ink-muted">· 美学小精灵</span>
              </div>
              <p class="whitespace-pre-wrap break-words">{{ msg.content }}</p>
            </div>

            <!-- Generated Beautification Code & Preset Card -->
            <div
              v-if="msg.draft"
              class="w-full max-w-[96%] overflow-hidden rounded-2xl border border-theme-accent-border bg-theme-surface shadow-xs"
            >
              <div class="flex items-start justify-between gap-2 border-b border-theme-border/80 bg-theme-surface-soft/75 px-3 py-2.5">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span class="truncate text-xs font-semibold text-theme-ink">
                      {{ msg.draft.name }}
                    </span>
                    <span class="shrink-0 text-[10px] font-medium text-theme-accent-deep">
                      {{ VENUS_RESOLVED_SCOPE_LABELS[msg.draft.scope] }}
                    </span>
                  </div>
                  <p class="mt-0.5 text-[11px] text-theme-ink-muted">
                    {{ msg.draft.description }}
                  </p>
                </div>

                <!-- Color Swatch Bar -->
                <div class="flex shrink-0 items-center -space-x-1 pt-0.5">
                  <span
                    v-for="(hex, sIdx) in getDraftSwatches(msg.draft)"
                    :key="`${msg.id}_sw_${sIdx}`"
                    class="h-4 w-4 rounded-full border border-white shadow-xs"
                    :style="{ backgroundColor: hex }"
                  />
                </div>
              </div>

              <!-- Applied status strip -->
              <div
                v-if="msg.appliedLabel"
                class="flex items-center gap-1.5 border-b border-theme-border/60 bg-theme-tint/60 px-3 py-1.5 text-[11px] font-medium text-theme-accent-deep"
              >
                <Check :size="12" class="shrink-0" />
                <span class="truncate">{{ msg.appliedLabel }}</span>
              </div>

              <!-- Expandable Editable CSS / HTML -->
              <div class="px-3 py-2">
                <button
                  type="button"
                  class="flex w-full items-center justify-between py-1 text-[11px] font-medium text-theme-ink-muted hover:text-theme-ink"
                  @click="toggleCodePreview(msg.id)"
                >
                  <span class="inline-flex items-center gap-1">
                    <Code2 :size="12" />
                    <span>查看 / 编辑美化代码</span>
                  </span>
                  <ChevronUp v-if="expandedCodeMap[msg.id]" :size="14" />
                  <ChevronDown v-else :size="14" />
                </button>

                <div v-if="expandedCodeMap[msg.id]" class="mt-2 space-y-2">
                  <div>
                    <label class="block text-[10px] font-medium text-theme-ink-muted">
                      方案名称（可修改后重新保存）
                    </label>
                    <input
                      v-model="msg.draft.name"
                      type="text"
                      class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                    />
                  </div>
                  <div v-if="msg.draft.widgetConfig">
                    <label class="block text-[10px] font-medium text-theme-ink-muted">
                      小组件 HTML 结构（{{ msg.draft.widgetConfig.size }}）
                    </label>
                    <textarea
                      v-model="msg.draft.widgetConfig.html"
                      rows="4"
                      class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg p-2 font-mono text-[11px] text-theme-ink focus:border-theme-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] font-medium text-theme-ink-muted">
                      CSS 美化代码
                    </label>
                    <textarea
                      v-model="msg.draft.css"
                      rows="5"
                      class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg p-2 font-mono text-[11px] text-theme-ink focus:border-theme-accent focus:outline-none"
                    />
                  </div>
                </div>

                <!-- Action Buttons -->
                <div class="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    class="min-h-[36px] flex-1 rounded-xl bg-theme-accent px-3 text-[11px] font-medium text-theme-on-accent active:scale-[0.98]"
                    @click="handleDraftSaveAction(msg, true)"
                  >
                    {{ msg.draft.scope === 'widget' ? '保存并放到桌面' : '保存并立即运用' }}
                  </button>
                  <button
                    type="button"
                    class="min-h-[36px] rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-[11px] font-medium text-theme-ink hover:bg-theme-tint"
                    @click="handleDraftSaveAction(msg, false)"
                  >
                    仅保存方案
                  </button>
                  <button
                    type="button"
                    class="min-h-[36px] rounded-xl border border-theme-border bg-theme-bg px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint/50"
                    @click="handleLoadDraftToRefine(msg.draft!)"
                  >
                    继续微调
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-if="isSending" class="flex items-center gap-2 px-2 py-2 text-xs text-theme-ink-muted">
            <Loader2 :size="14" class="animate-spin text-theme-accent-deep" />
            <span>维纳斯正在为你调色并编写美化代码…</span>
          </div>

          <div ref="messagesEndRef" />
        </div>
      </div>

      <!-- Prompt Composer -->
      <div class="shrink-0 border-t border-theme-border bg-theme-surface/95 px-3 pb-14 pt-2 backdrop-blur-sm">
        <div
          v-if="activeRefineDraft"
          class="mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-theme-border bg-theme-tint/50 px-2.5 py-1 text-[11px]"
        >
          <span class="truncate text-theme-accent-deep">
            正在参考微调：{{ activeRefineDraft.name }}（{{ VENUS_RESOLVED_SCOPE_LABELS[activeRefineDraft.scope] }}）
          </span>
          <button
            type="button"
            class="shrink-0 text-[10px] text-theme-ink-muted hover:text-theme-ink"
            @click="activeRefineDraft = null"
          >
            取消参考
          </button>
        </div>

        <form class="flex items-end gap-2" @submit.prevent="handleSendPrompt()">
          <textarea
            v-model="promptInput"
            rows="2"
            placeholder="告诉维纳斯想要的颜色、质感或页面（如：帮我把剧情模式改成雾蓝羊皮纸并直接应用）"
            class="min-h-[44px] max-h-[104px] min-w-0 flex-1 resize-none rounded-2xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            @keydown.enter.exact.prevent="handleSendPrompt()"
          />
          <button
            type="submit"
            :disabled="isSending || !promptInput.trim()"
            aria-label="发送给维纳斯"
            class="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-2xl bg-theme-accent text-theme-on-accent transition hover:opacity-95 active:scale-95 disabled:opacity-45"
          >
            <Send :size="17" />
          </button>
        </form>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- TAB 2: 可选美化库（五大作用域统一管理与切换） -->
    <!-- ========================================== -->
    <div v-else class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pb-16 pt-3">
      <!-- Scope Filter Bar -->
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="f in ([
            { id: 'all', label: '全部' },
            { id: 'global', label: '全局桌面' },
            { id: 'story', label: '剧情模式' },
            { id: 'simulator', label: '模拟器全局' },
            { id: 'chat', label: '聊天皮肤' },
            { id: 'widget', label: '小组件' },
          ] as Array<{ id: 'all' | VenusResolvedScope; label: string }>)"
          :key="f.id"
          type="button"
          class="min-h-[32px] rounded-xl border px-2.5 text-[11px] font-medium transition-colors"
          :class="
            vaultScopeFilter === f.id
              ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
              : 'border-theme-border bg-theme-surface text-theme-ink hover:bg-theme-tint'
          "
          @click="vaultScopeFilter = f.id"
        >
          {{ f.label }}
        </button>
      </div>

      <!-- Target Selector for Story/Chat/Simulator -->
      <div
        v-if="vaultScopeFilter === 'story' || vaultScopeFilter === 'chat' || vaultScopeFilter === 'all'"
        class="flex items-center gap-2 rounded-2xl border border-theme-border bg-theme-surface px-3 py-2"
      >
        <span class="shrink-0 text-[11px] text-theme-ink-muted">剧情/聊天运用对象</span>
        <select
          v-model="targetCharId"
          aria-label="选择剧情或聊天运用对象"
          class="min-w-0 flex-1 bg-transparent text-xs font-medium text-theme-ink focus:outline-none"
        >
          <option value="__global__">全局 / 全部角色</option>
          <option v-for="char in characters" :key="char.id" :value="char.id">
            仅「{{ char.name }}」
          </option>
        </select>
      </div>

      <div
        v-if="vaultScopeFilter === 'simulator' || vaultScopeFilter === 'all'"
        class="flex items-center gap-2 rounded-2xl border border-theme-border bg-theme-surface px-3 py-2"
      >
        <span class="shrink-0 text-[11px] text-theme-ink-muted">模拟器运用对象</span>
        <select
          v-model="targetWorldId"
          aria-label="选择模拟器运用对象"
          class="min-w-0 flex-1 bg-transparent text-xs font-medium text-theme-ink focus:outline-none"
        >
          <option value="__global__">全部模拟器卡（全局）</option>
          <option v-for="w in simulatorWorlds" :key="w.id" :value="w.id">
            仅「{{ w.name }}」
          </option>
        </select>
      </div>

      <!-- Empty State -->
      <div
        v-if="vaultItems.length === 0"
        class="rounded-3xl border border-dashed border-theme-border bg-theme-surface/80 px-5 py-10 text-center"
      >
        <p class="text-sm font-medium text-theme-ink">暂无此类可选美化</p>
        <p class="mt-1 text-xs text-theme-ink-muted">
          切回「维纳斯工坊」描述你的需求，维纳斯会立刻生成并保存到这里。
        </p>
      </div>

      <!-- Vault Preset Cards -->
      <div class="space-y-2.5">
        <div
          v-for="item in vaultItems"
          :key="item.key"
          class="rounded-2xl border bg-theme-surface p-3 transition-colors"
          :class="
            item.isActiveGlobal
              ? 'border-theme-accent ring-1 ring-theme-accent/35'
              : 'border-theme-border'
          "
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <Palette v-if="item.scope === 'global'" :size="13" class="shrink-0 text-theme-accent-deep" />
                <Feather v-else-if="item.scope === 'story'" :size="13" class="shrink-0 text-theme-accent-deep" />
                <Gamepad2 v-else-if="item.scope === 'simulator'" :size="13" class="shrink-0 text-theme-accent-deep" />
                <MessageSquare v-else-if="item.scope === 'chat'" :size="13" class="shrink-0 text-theme-accent-deep" />
                <LayoutGrid v-else :size="13" class="shrink-0 text-theme-accent-deep" />

                <span class="truncate text-sm font-semibold text-theme-ink">{{ item.name }}</span>
                <span
                  v-if="item.isActiveGlobal"
                  class="shrink-0 text-[10px] font-semibold text-theme-accent-deep"
                >
                  · 全局使用中
                </span>
              </div>
              <p class="mt-0.5 text-xs text-theme-ink-muted">
                {{ VENUS_RESOLVED_SCOPE_LABELS[item.scope] }} · {{ item.description }}
              </p>
            </div>

            <div class="flex shrink-0 items-center -space-x-1 pt-0.5">
              <span
                v-for="(hex, idx) in item.swatches"
                :key="`${item.key}_s_${idx}`"
                class="h-4 w-4 rounded-full border border-white shadow-xs"
                :style="{ backgroundColor: hex }"
              />
            </div>
          </div>

          <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="min-h-[34px] flex-1 rounded-xl px-3 text-xs font-medium transition active:scale-[0.98]"
              :class="
                item.isActiveGlobal
                  ? 'border border-theme-accent-border bg-theme-tint text-theme-accent-deep'
                  : 'bg-theme-accent text-theme-on-accent'
              "
              @click="handleApplyVaultItem(item)"
            >
              {{
                item.scope === 'widget'
                  ? '放到桌面'
                  : item.isActiveGlobal
                    ? '当前全局已启用'
                    : '立即运用'
              }}
            </button>

            <button
              type="button"
              class="min-h-[34px] rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs font-medium text-theme-ink hover:bg-theme-tint"
              @click="handleLoadDraftToRefine(item.draftPayload)"
            >
              让维纳斯微调
            </button>

            <button
              v-if="!item.isBuiltin"
              type="button"
              :aria-label="`删除 ${item.name}`"
              class="flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-theme-border px-2.5 text-xs text-theme-ink-muted hover:border-[#E5C9C5] hover:bg-[#FAF0EE] hover:text-[#A44A42]"
              @click="handleDeleteVaultItem(item)"
            >
              <Trash2 :size="13" />
              <span v-if="pendingDeleteVaultId === item.key">确认删除</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
