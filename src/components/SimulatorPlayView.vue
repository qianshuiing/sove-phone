<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  Archive,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  FileUp,
  FolderOpen,
  GitBranch,
  Image as ImageIcon,
  Loader2,
  Menu,
  MoreHorizontal,
  Package,
  PanelRight,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next';
import { createId, useAppStore } from '../composables/useAppStore';
import type {
  ChatApiProfile,
  ChatPreset,
  SimulatorBranchInventoryEntry,
  SimulatorDisplaySettings,
  SimulatorMemoryState,
  SimulatorSaveBranch,
  SimulatorTurnInventoryEvent,
  SimulatorTurnItem,
  SimulatorWorldData,
  StRegexScript,
  UserMask,
  WorldBook,
} from '../types/models';
import { importPresetFromJson } from '../utils/presetIO';
import { applyRegexScripts, evaluateStMacros } from '../utils/sillyTavernEngine';
import {
  applyInventoryEventsToBranch,
  applySimulatorMemoryUpdates,
  buildSimulatorMacroContext,
  createEmptyMemoryState,
  createInitialBranchInventory,
  DEFAULT_SIMULATOR_DISPLAY,
  DEFAULT_SIMULATOR_MEMORY_RULES,
  evaluateRoundInventoryUnlocks,
  normalizeDisplaySettings,
  requestSimulatorAiReply,
  syncBranchInventoryWithWorld,
} from '../utils/simulatorEngine';
import {
  isSafeMediaUrl,
  resolveSimulatorThemeVisual,
  scopeSimulatorCss,
} from '../utils/themeCssEngine';
import SimulatorTurnContent from './SimulatorTurnContent.vue';
import type { InteractiveBridgeCommand } from '../utils/interactiveSandboxEngine';

export type { SimulatorSaveBranch, SimulatorTurnItem };

type PlayMenuTab = 'core' | 'worldbooks' | 'directive' | 'memory';

const props = defineProps<{
  world: SimulatorWorldData;
  initialBranches?: SimulatorSaveBranch[];
}>();

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'edit-world'): void;
  (e: 'open-spirit'): void;
  (e: 'update-branches', branches: SimulatorSaveBranch[]): void;
  (
    e: 'update-world-selection',
    payload: {
      selectedApiId?: string;
      selectedPresetId?: string;
      selectedMaskId?: string;
      activeGreetingIndex?: number;
      regexScripts?: StRegexScript[];
      extraWorldBookIds?: string[];
      antiLeak?: boolean;
      displaySettings?: SimulatorDisplaySettings;
      customCss?: string;
    }
  ): void;
}>();

const {
  chatApiProfiles,
  activeChatApiProfile,
  presets,
  userMasks,
  worldBooks,
  timeSettings,
  aiSettings,
  tavernSettings,
  saveChatApiProfile,
  savePreset,
  saveUserMask,
  recordTokenUsage,
  simulatorThemes,
  activeGlobalSimulatorThemeId,
  simulatorThemeByWorld,
  setGlobalSimulatorTheme,
  setSimulatorWorldTheme,
  resolveEffectiveSimulatorTheme,
} = useAppStore();

// ==========================================
// 1. 分支与开场白状态
// ==========================================

const greetingList = computed<string[]>(() => {
  const list: string[] = [props.world.openingSetting || ''];
  if (Array.isArray(props.world.alternateGreetings)) {
    for (const alt of props.world.alternateGreetings) {
      if (typeof alt === 'string' && alt.trim()) {
        list.push(alt);
      }
    }
  }
  return list;
});

const activeGreetingIdx = computed<number>(() => {
  const raw = props.world.activeGreetingIndex ?? 0;
  return Math.max(0, Math.min(raw, Math.max(0, greetingList.value.length - 1)));
});

function getActiveOpeningContent(): string {
  return (greetingList.value[activeGreetingIdx.value] ?? props.world.openingSetting ?? '').trim();
}

function createInitialTurns(): SimulatorTurnItem[] {
  const opening = getActiveOpeningContent();
  if (!opening) return [];
  return [
    {
      id: `turn_open_${Date.now()}`,
      role: 'opening',
      content: opening,
      createdAt: Date.now(),
    },
  ];
}

function cloneBranch(b: SimulatorSaveBranch): SimulatorSaveBranch {
  return {
    ...b,
    turns: (b.turns || []).map((t) => ({
      ...t,
      ...(t.memUpdates
        ? {
            memUpdates: {
              short: [...(t.memUpdates.short || [])],
              nodes: [...(t.memUpdates.nodes || [])],
              ...(t.memUpdates.archive ? { archive: t.memUpdates.archive } : {}),
            },
          }
        : {}),
      ...(t.slots ? { slots: { ...t.slots } } : {}),
      ...(Array.isArray(t.inventoryEvents)
        ? { inventoryEvents: t.inventoryEvents.map((ev) => ({ ...ev })) }
        : {}),
    })),
    ...(Array.isArray(b.extraWorldBookIds)
      ? { extraWorldBookIds: [...b.extraWorldBookIds] }
      : {}),
    ...(b.memory
      ? {
          memory: {
            rules: b.memory.rules || DEFAULT_SIMULATOR_MEMORY_RULES,
            keyNodes: [...(b.memory.keyNodes || [])],
            shortTerm: [...(b.memory.shortTerm || [])],
            longTerm: (b.memory.longTerm || []).map((v) => ({ ...v })),
          },
        }
      : { memory: createEmptyMemoryState() }),
    ...(b.statusBarsSnapshot
      ? { statusBarsSnapshot: b.statusBarsSnapshot.map((s) => ({ ...s })) }
      : {}),
    inventory: Array.isArray(b.inventory)
      ? b.inventory.map((item) => ({ ...item }))
      : createInitialBranchInventory(props.world.inventoryItems),
  };
}

const branches = ref<SimulatorSaveBranch[]>(
  props.initialBranches && props.initialBranches.length > 0
    ? props.initialBranches.map((b) => {
        const cloned = cloneBranch(b);
        cloned.inventory = syncBranchInventoryWithWorld(cloned, props.world);
        return cloned;
      })
    : [
        {
          id: 'branch_main',
          name: '主线存档',
          turns: createInitialTurns(),
          memory: createEmptyMemoryState(),
          inventory: createInitialBranchInventory(props.world.inventoryItems),
          updatedAt: Date.now(),
        },
      ]
);
const activeBranchId = ref(branches.value[0]?.id ?? 'branch_main');

const activeBranch = computed<SimulatorSaveBranch>(
  () => branches.value.find((b) => b.id === activeBranchId.value) ?? branches.value[0]
);

function syncBranches() {
  emit(
    'update-branches',
    branches.value.map(cloneBranch)
  );
}

watch(
  () => [props.world.openingSetting, props.world.alternateGreetings],
  () => {
    const nextOpening = getActiveOpeningContent();
    const first = activeBranch.value?.turns[0];
    if (first && first.role === 'opening') {
      first.content = nextOpening;
      syncBranches();
    } else if (!first && nextOpening && activeBranch.value) {
      activeBranch.value.turns.unshift({
        id: `turn_open_${Date.now()}`,
        role: 'opening',
        content: nextOpening,
        createdAt: Date.now(),
      });
      syncBranches();
    }
  }
);

watch(
  () => props.world.inventoryItems,
  () => {
    for (const b of branches.value) {
      b.inventory = syncBranchInventoryWithWorld(b, props.world);
    }
    syncBranches();
  },
  { deep: true }
);

// ==========================================
// 2. 背景亮/糊/蒙版调节与自适应对比度
// ==========================================

const displayConfig = computed<SimulatorDisplaySettings>(() =>
  normalizeDisplaySettings(props.world.displaySettings)
);

const effectiveSimulatorTheme = computed(() => {
  void activeGlobalSimulatorThemeId.value;
  void simulatorThemeByWorld.value;
  void simulatorThemes.value;
  return resolveEffectiveSimulatorTheme(props.world.id);
});

const effectiveSimVisual = computed(() =>
  effectiveSimulatorTheme.value ? resolveSimulatorThemeVisual(effectiveSimulatorTheme.value) : null
);

const activeWorldThemeSelection = computed<string>(
  () => simulatorThemeByWorld.value[props.world.id] ?? ''
);

const scopedSimulatorCss = computed(() => {
  const combined = [effectiveSimulatorTheme.value?.css ?? '', props.world.customCss ?? '']
    .filter((s) => s.trim().length > 0)
    .join('\n\n');
  return scopeSimulatorCss(combined, '#simulator-room-stage');
});

const isLightBackdrop = computed(() => {
  const themeShadeColor = effectiveSimVisual.value?.shadeColor;
  const themeShadeOpacity = effectiveSimVisual.value?.shadeOpacity;
  const effShadeColor = themeShadeColor ?? displayConfig.value.shadeColor;
  const effShadeOpacity = themeShadeOpacity ?? displayConfig.value.shadeOpacity;
  if (!props.world.cover && !effectiveSimVisual.value?.wallpaperUrl) {
    return effShadeColor === 'white' && effShadeOpacity >= 35;
  }
  return effShadeColor === 'white' && effShadeOpacity >= 42;
});

function patchDisplayConfig(patch: Partial<SimulatorDisplaySettings>) {
  emit('update-world-selection', {
    displaySettings: normalizeDisplaySettings({
      ...displayConfig.value,
      ...patch,
    }),
  });
}

function resetDisplayConfig() {
  emit('update-world-selection', {
    displaySettings: { ...DEFAULT_SIMULATOR_DISPLAY },
  });
}

const resolvedSimCoverUrl = computed(() => {
  const themeWp = effectiveSimVisual.value?.wallpaperUrl;
  if (themeWp && isSafeMediaUrl(themeWp)) return themeWp;
  return props.world.cover || '';
});

const bgImageStyle = computed(() => {
  const brightnessPct = Math.max(20, 100 + displayConfig.value.brightness);
  const blurPx = effectiveSimVisual.value?.wallpaperBlur ?? displayConfig.value.blur;
  return {
    filter: `brightness(${brightnessPct}%) blur(${blurPx}px)`,
    transform: blurPx > 0 ? 'scale(1.06)' : 'scale(1)',
    opacity:
      typeof effectiveSimVisual.value?.wallpaperOpacity === 'number'
        ? effectiveSimVisual.value.wallpaperOpacity / 100
        : undefined,
  };
});

const shadeLayerStyle = computed(() => {
  const shadeColor = effectiveSimVisual.value?.shadeColor ?? displayConfig.value.shadeColor;
  const shadeOpacity = effectiveSimVisual.value?.shadeOpacity ?? displayConfig.value.shadeOpacity;
  if (shadeColor === 'none' || shadeOpacity <= 0) {
    return { backgroundColor: 'transparent' };
  }
  const alpha = Math.max(0, Math.min(1, shadeOpacity / 100));
  return {
    backgroundColor:
      shadeColor === 'white' ? `rgba(250, 249, 246, ${alpha})` : `rgba(12, 14, 20, ${alpha})`,
  };
});

const stageRootInlineStyle = computed<Record<string, string | undefined>>(() => {
  const v = effectiveSimVisual.value;
  if (!v) return {};
  return {
    fontFamily: v.fontFamily || undefined,
    color: v.textColor || undefined,
  };
});

// ==========================================
// 3. 模型 / 预设 / 面具 / 双层世界书解析
// ==========================================

const selectedApiProfile = computed<ChatApiProfile | null>(() => {
  if (props.world.selectedApiId) {
    return chatApiProfiles.value.find((a) => a.id === props.world.selectedApiId) ?? null;
  }
  return activeChatApiProfile.value ?? null;
});

const selectedPresetItem = computed<ChatPreset | null>(
  () => presets.value.find((p) => p.id === props.world.selectedPresetId) ?? null
);

const selectedMaskItem = computed<UserMask | null>(
  () => userMasks.value.find((m) => m.id === props.world.selectedMaskId) ?? null
);

const activeExtraWorldBookIds = computed<string[]>(() => {
  if (Array.isArray(activeBranch.value?.extraWorldBookIds)) {
    return activeBranch.value.extraWorldBookIds;
  }
  return Array.isArray(props.world.extraWorldBookIds) ? props.world.extraWorldBookIds : [];
});

const resolvedExtraWorldBooks = computed<WorldBook[]>(() => {
  const idSet = new Set(activeExtraWorldBookIds.value);
  return worldBooks.value.filter((b) => idSet.has(b.id));
});

function toggleBranchExtraWorldBook(bookId: string) {
  if (!activeBranch.value) return;
  const current = [...activeExtraWorldBookIds.value];
  const idx = current.indexOf(bookId);
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    current.push(bookId);
  }
  activeBranch.value.extraWorldBookIds = current;
  activeBranch.value.updatedAt = Date.now();
  syncBranches();
}

function syncExtraBooksToWorldDefault() {
  emit('update-world-selection', {
    extraWorldBookIds: [...activeExtraWorldBookIds.value],
  });
  menuFeedback.value = '已将当前分支的额外世界书挂载同步为世界卡默认配置';
}

// ==========================================
// 4. UI 交互状态
// ==========================================

const feedRef = ref<HTMLElement | null>(null);
const draftInput = ref('');
const isGenerating = ref(false);
const generationError = ref('');

const showDisplayPopover = ref(false);
const showSidebarDrawer = ref(false);
const sidebarTab = ref<'status' | 'inventory'>('status');
const showPlayMenu = ref(false);
const playMenuTab = ref<PlayMenuTab>('core');
const menuFeedback = ref('');
const authorNoteExpanded = ref(false);

function openSidebarTab(tab: 'status' | 'inventory') {
  sidebarTab.value = tab;
  showSidebarDrawer.value = true;
}

const showBranchModal = ref(false);
const branchNotice = ref('');
const branchError = ref('');
const branchFileInput = ref<HTMLInputElement | null>(null);
const renamingBranchId = ref<string | null>(null);
const renameBranchInput = ref('');
const deletingBranchId = ref<string | null>(null);

// Message menu, memory fold, edit modal
const openActionMenuTurnId = ref<string | null>(null);
const confirmingDeleteTurnId = ref<string | null>(null);
const copiedTurnId = ref<string | null>(null);
const expandedMemoryTurnIds = ref<Record<string, boolean>>({});
const editingTurn = ref<SimulatorTurnItem | null>(null);
const editTurnDraft = ref('');

// Inline add API / Preset / Mask
const showAddApiForm = ref(false);
const newApiName = ref('');
const newApiUrl = ref('');
const newApiKey = ref('');
const newApiModel = ref('');

const showAddPresetForm = ref(false);
const newPresetName = ref('');
const newPresetContent = ref('');
const presetNotice = ref('');
const presetFileInput = ref<HTMLInputElement | null>(null);

const showAddMaskForm = ref(false);
const newMaskName = ref('');
const newMaskIdentity = ref('');
const newMaskBackground = ref('');

// Memory manual editors
const newKeyNodeInput = ref('');
const newShortMemInput = ref('');

// ==========================================
// 5. 小说流渲染与槽位提取
// ==========================================

const simulatorMacroContext = computed(() =>
  buildSimulatorMacroContext({
    world: props.world,
    userMask: selectedMaskItem.value,
    timeSettings: timeSettings.value,
    turns: activeBranch.value?.turns ?? [],
  })
);

function formatTurnRawText(turn: SimulatorTurnItem, depthFromEnd: number): string {
  const ctx = simulatorMacroContext.value;
  const afterMacros = evaluateStMacros(turn.content, ctx);
  const scripts = props.world.regexScripts ?? [];
  if (scripts.length === 0) return afterMacros;
  return applyRegexScripts(afterMacros, scripts, turn.role === 'user' ? 1 : 2, {
    ctx,
    mode: 'display',
    depth: depthFromEnd,
  });
}

function hasTurnMemory(turn: SimulatorTurnItem): boolean {
  const m = turn.memUpdates;
  if (!m) return false;
  return Boolean((m.short && m.short.length) || (m.nodes && m.nodes.length) || m.archive);
}

function toggleTurnMemoryFold(turnId: string) {
  expandedMemoryTurnIds.value[turnId] = !expandedMemoryTurnIds.value[turnId];
}

const activeTopSlots = computed<string[]>(() => {
  const turns = activeBranch.value?.turns ?? [];
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const slots = turns[i].slots;
    if (slots) {
      const tops = Object.entries(slots)
        .filter(([k, v]) => /^top/i.test(k) && v.trim())
        .map(([, v]) => v);
      if (tops.length > 0) return tops;
    }
  }
  return [];
});

const activeBottomSlots = computed<string[]>(() => {
  const turns = activeBranch.value?.turns ?? [];
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const slots = turns[i].slots;
    if (slots) {
      const bottoms = Object.entries(slots)
        .filter(([k, v]) => /^bottom/i.test(k) && v.trim())
        .map(([, v]) => v);
      if (bottoms.length > 0) return bottoms;
    }
  }
  return [];
});

const activeStatusBars = computed(() => {
  if (activeBranch.value?.statusBarsSnapshot && activeBranch.value.statusBarsSnapshot.length > 0) {
    return activeBranch.value.statusBarsSnapshot;
  }
  return props.world.statusBars;
});

const branchInventory = computed<SimulatorBranchInventoryEntry[]>(
  () => activeBranch.value?.inventory ?? []
);

const unlockedInventoryItems = computed<SimulatorBranchInventoryEntry[]>(() =>
  branchInventory.value.filter((item) => item.unlocked)
);

const lockedInventoryCount = computed<number>(
  () => branchInventory.value.filter((item) => !item.unlocked).length
);

const commandPanels = computed(() => props.world.commandPanels ?? []);

const hasSidebarContent = computed(
  () =>
    activeStatusBars.value.length > 0 ||
    Boolean(activeBranch.value?.sidebarHtml?.trim()) ||
    unlockedInventoryItems.value.length > 0
);

const canRegenerate = computed(() => {
  if (isGenerating.value) return false;
  const turns = activeBranch.value?.turns ?? [];
  return turns.some((t) => t.role !== 'opening');
});

function scrollToBottom() {
  void nextTick(() => {
    if (feedRef.value) {
      feedRef.value.scrollTop = feedRef.value.scrollHeight;
    }
  });
}

// ==========================================
// 6. 真实 AI 生成与「重说」/ 发送 / 编辑 / 删除
// ==========================================

async function runAiGenerationForBranch(turnsOverride?: SimulatorTurnItem[]) {
  if (!activeBranch.value || isGenerating.value) return;
  isGenerating.value = true;
  generationError.value = '';
  const targetBranch = activeBranch.value;

  try {
    const targetTurnsBeforeAi = turnsOverride ?? targetBranch.turns;
    const currentRound = targetTurnsBeforeAi.filter((t) => t.role === 'user').length;
    const syncedInventory = syncBranchInventoryWithWorld(targetBranch, props.world);
    const roundUnlockRes = evaluateRoundInventoryUnlocks({
      inventory: syncedInventory,
      worldItems: props.world.inventoryItems,
      currentRound,
    });
    targetBranch.inventory = roundUnlockRes.nextInventory;

    const res = await requestSimulatorAiReply({
      world: props.world,
      branch: targetBranch,
      extraBooks: resolvedExtraWorldBooks.value,
      settings: aiSettings.value,
      profile: selectedApiProfile.value,
      preset: selectedPresetItem.value,
      userMask: selectedMaskItem.value,
      timeSettings: timeSettings.value,
      tavernSettings: tavernSettings.value,
      turnsOverride,
      onTokenUsage: recordTokenUsage,
    });

    if (!res.ok) {
      generationError.value = res.error;
      return;
    }

    const combinedInventoryEvents: SimulatorTurnInventoryEvent[] = [
      ...roundUnlockRes.unlockedEvents,
      ...res.inventoryEvents,
    ];
    if (combinedInventoryEvents.length > 0) {
      targetBranch.inventory = applyInventoryEventsToBranch({
        inventory: targetBranch.inventory ?? syncedInventory,
        events: combinedInventoryEvents,
        currentRound,
      });
    }

    const aiTurn: SimulatorTurnItem = {
      id: `turn_ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'character',
      content: res.displayContent,
      createdAt: Date.now(),
      memUpdates: res.memUpdates,
      slots: Object.keys(res.slots).length > 0 ? res.slots : undefined,
      ...(combinedInventoryEvents.length > 0 ? { inventoryEvents: combinedInventoryEvents } : {}),
    };

    if (turnsOverride) {
      targetBranch.turns = [...turnsOverride, aiTurn];
    } else {
      targetBranch.turns.push(aiTurn);
    }

    if (res.slots.sidebar) {
      targetBranch.sidebarHtml = res.slots.sidebar;
    }

    if (
      res.memUpdates.short.length > 0 ||
      res.memUpdates.nodes.length > 0 ||
      Boolean(res.memUpdates.archive)
    ) {
      targetBranch.memory = applySimulatorMemoryUpdates(targetBranch.memory, res.memUpdates);
    }

    targetBranch.updatedAt = Date.now();
    syncBranches();
    scrollToBottom();
  } finally {
    isGenerating.value = false;
  }
}

async function handleSendInput(overrideText?: string) {
  const text = (typeof overrideText === 'string' ? overrideText : draftInput.value).trim();
  if (!text || !activeBranch.value || isGenerating.value) return;

  openActionMenuTurnId.value = null;
  confirmingDeleteTurnId.value = null;

  activeBranch.value.turns.push({
    id: `turn_user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    role: 'user',
    content: text,
    createdAt: Date.now(),
  });
  activeBranch.value.updatedAt = Date.now();
  if (typeof overrideText !== 'string') {
    draftInput.value = '';
  }
  syncBranches();
  scrollToBottom();

  await runAiGenerationForBranch();
}

function handleBridgeCommand(cmd: InteractiveBridgeCommand, closeSidebar = false) {
  if (closeSidebar && (cmd.kind === 'send' || cmd.kind === 'option' || cmd.kind === 'trigger')) {
    showSidebarDrawer.value = false;
  }
  if (cmd.kind === 'send' || cmd.kind === 'option') {
    if (cmd.text) void handleSendInput(cmd.text);
    return;
  }
  if (cmd.kind === 'fill') {
    if (cmd.text) draftInput.value = cmd.text;
    return;
  }
  if (cmd.kind === 'trigger') {
    if (!isGenerating.value) void runAiGenerationForBranch();
    return;
  }
  if (cmd.kind === 'toast' && cmd.text) {
    menuFeedback.value = cmd.text;
    window.setTimeout(() => {
      if (menuFeedback.value === cmd.text) menuFeedback.value = '';
    }, 2600);
  }
}

async function handleRegenerateLast() {
  if (!activeBranch.value || isGenerating.value) return;
  const turns = activeBranch.value.turns;
  if (turns.length === 0) return;

  openActionMenuTurnId.value = null;
  confirmingDeleteTurnId.value = null;

  const last = turns[turns.length - 1];
  if (last.role === 'character') {
    // Regenerate last AI reply cleanly without stacking duplicate memory items if we inspect
    const sliced = turns.slice(0, -1);
    await runAiGenerationForBranch(sliced);
  } else if (last.role === 'user') {
    // Last turn is user (e.g. previous attempt failed); generate reply now
    await runAiGenerationForBranch();
  }
}

function insertDirectivePrefix() {
  if (!draftInput.value.trim()) {
    draftInput.value = '$';
  } else if (!draftInput.value.startsWith('$')) {
    draftInput.value = `$${draftInput.value}`;
  }
}

function triggerCommandShortcut(cmdText: string) {
  const clean = cmdText.trim();
  if (!clean || isGenerating.value) return;
  if (/[\[\]【】<>]/.test(clean)) {
    draftInput.value = `${clean} `;
    return;
  }
  if (draftInput.value.trim()) {
    draftInput.value = `${clean} ${draftInput.value.trim()}`;
    return;
  }
  void handleSendInput(clean);
}

function useInventoryItemInStory(item: SimulatorBranchInventoryEntry) {
  showSidebarDrawer.value = false;
  void handleSendInput(`使用物品【${item.name}】`);
}

function inventoryEventLabel(action: SimulatorTurnInventoryEvent['action']): string {
  switch (action) {
    case 'get':
      return '获得物品';
    case 'use':
      return '使用物品';
    case 'lost':
      return '失去物品';
    case 'update':
      return '物品变更';
  }
}

// ==========================================
// 7. 单条消息操作（复制 / 编辑 / 删除）
// ==========================================

function toggleTurnMenu(turnId: string) {
  confirmingDeleteTurnId.value = null;
  openActionMenuTurnId.value = openActionMenuTurnId.value === turnId ? null : turnId;
}

async function copyTurnContent(turn: SimulatorTurnItem) {
  try {
    await navigator.clipboard.writeText(turn.content);
    copiedTurnId.value = turn.id;
    setTimeout(() => {
      if (copiedTurnId.value === turn.id) copiedTurnId.value = null;
    }, 1500);
  } catch {
    // ignore clipboard restrictions
  }
  openActionMenuTurnId.value = null;
}

function startEditTurn(turn: SimulatorTurnItem) {
  editingTurn.value = turn;
  editTurnDraft.value = turn.content;
  openActionMenuTurnId.value = null;
  confirmingDeleteTurnId.value = null;
}

function saveEditedTurn() {
  if (!editingTurn.value || !activeBranch.value) return;
  const nextText = editTurnDraft.value.trim();
  if (!nextText) return;
  const target = activeBranch.value.turns.find((t) => t.id === editingTurn.value?.id);
  if (target) {
    target.content = nextText;
    activeBranch.value.updatedAt = Date.now();
    syncBranches();
  }
  editingTurn.value = null;
  editTurnDraft.value = '';
}

function deleteTurn(turnId: string) {
  if (!activeBranch.value) return;
  activeBranch.value.turns = activeBranch.value.turns.filter((t) => t.id !== turnId);
  activeBranch.value.updatedAt = Date.now();
  openActionMenuTurnId.value = null;
  confirmingDeleteTurnId.value = null;
  syncBranches();
}

function selectGreetingIndex(nextIdx: number) {
  const total = greetingList.value.length;
  if (total === 0) return;
  const clamped = ((nextIdx % total) + total) % total;
  emit('update-world-selection', { activeGreetingIndex: clamped });
  const content = (greetingList.value[clamped] ?? '').trim();
  if (!activeBranch.value) return;
  const first = activeBranch.value.turns[0];
  if (first && first.role === 'opening') {
    first.content = content;
    syncBranches();
  } else if (content) {
    activeBranch.value.turns.unshift({
      id: `turn_open_${Date.now()}`,
      role: 'opening',
      content,
      createdAt: Date.now(),
    });
    syncBranches();
  }
}

function toggleCardRegexScript(idx: number) {
  const current = props.world.regexScripts ?? [];
  if (!current[idx]) return;
  const next = current.map((item, i) =>
    i === idx ? { ...item, disabled: !item.disabled } : item
  );
  emit('update-world-selection', { regexScripts: next });
}

// ==========================================
// 8. 记忆区手动管理
// ==========================================

function ensureBranchMemory(): SimulatorMemoryState {
  if (!activeBranch.value.memory) {
    activeBranch.value.memory = createEmptyMemoryState();
  }
  return activeBranch.value.memory;
}

function addManualKeyNode() {
  const txt = newKeyNodeInput.value.trim();
  if (!txt) return;
  const mem = ensureBranchMemory();
  mem.keyNodes.push(txt);
  newKeyNodeInput.value = '';
  syncBranches();
}

function removeKeyNode(idx: number) {
  const mem = ensureBranchMemory();
  mem.keyNodes.splice(idx, 1);
  syncBranches();
}

function addManualShortMem() {
  const txt = newShortMemInput.value.trim();
  if (!txt) return;
  const mem = ensureBranchMemory();
  mem.shortTerm.push(txt);
  newShortMemInput.value = '';
  syncBranches();
}

function removeShortMem(idx: number) {
  const mem = ensureBranchMemory();
  mem.shortTerm.splice(idx, 1);
  syncBranches();
}

function archiveShortToLongManually() {
  const mem = ensureBranchMemory();
  if (mem.shortTerm.length === 0) return;
  mem.longTerm.push({
    vol: mem.longTerm.length + 1,
    summary: mem.shortTerm.join('\n'),
  });
  mem.shortTerm = [];
  syncBranches();
}

function removeLongTermVol(idx: number) {
  const mem = ensureBranchMemory();
  mem.longTerm.splice(idx, 1);
  syncBranches();
}

// ==========================================
// 9. 分支管理
// ==========================================

function loadBranch(branchId: string) {
  activeBranchId.value = branchId;
  branchError.value = '';
  branchNotice.value = '';
  renamingBranchId.value = null;
  deletingBranchId.value = null;
  showBranchModal.value = false;
  scrollToBottom();
}

function startRenameBranch(branch: SimulatorSaveBranch) {
  renamingBranchId.value = branch.id;
  renameBranchInput.value = branch.name;
}

function commitRenameBranch(branchId: string) {
  const next = renameBranchInput.value.trim();
  if (!next) {
    renamingBranchId.value = null;
    return;
  }
  const target = branches.value.find((b) => b.id === branchId);
  if (target) {
    target.name = next;
    target.updatedAt = Date.now();
    syncBranches();
  }
  renamingBranchId.value = null;
}

function deleteBranch(branchId: string) {
  if (branches.value.length <= 1) return;
  branches.value = branches.value.filter((b) => b.id !== branchId);
  if (activeBranchId.value === branchId) {
    activeBranchId.value = branches.value[0].id;
  }
  deletingBranchId.value = null;
  syncBranches();
}

function exportBranch(branch: SimulatorSaveBranch) {
  branchError.value = '';
  const payload = {
    type: 'simulator_branch',
    version: 2,
    worldId: props.world.id,
    worldName: props.world.name,
    branch,
    exportedAt: Date.now(),
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeWorld = (props.world.name || 'world').replace(/[\\/:*?"<>|]/g, '_');
  const safeBranch = (branch.name || 'branch').replace(/[\\/:*?"<>|]/g, '_');
  link.href = url;
  link.download = `${safeWorld}_${safeBranch}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  branchNotice.value = `已导出分支「${branch.name}」`;
}

function normalizeImportedTurns(rawTurns: unknown): SimulatorTurnItem[] {
  if (!Array.isArray(rawTurns)) return [];
  return rawTurns
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const normalizedRole: SimulatorTurnItem['role'] =
        item.role === 'user'
          ? 'user'
          : item.role === 'character' || item.role === 'assistant' || item.role === 'model'
            ? 'character'
            : 'opening';
      return {
        id: typeof item.id === 'string' && item.id ? item.id : `turn_imp_${Date.now()}_${idx}`,
        role: normalizedRole,
        content: String(item.content ?? ''),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      };
    });
}

async function handleImportBranchFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  branchError.value = '';
  branchNotice.value = '';
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const rawBranch = (
      parsed.branch && typeof parsed.branch === 'object' ? parsed.branch : parsed
    ) as Record<string, unknown>;

    if (!Array.isArray(rawBranch.turns)) {
      throw new Error('文件中未包含有效的分支存档内容（turns）');
    }

    const importedTurns = normalizeImportedTurns(rawBranch.turns);
    const importedName =
      typeof rawBranch.name === 'string' && rawBranch.name.trim()
        ? rawBranch.name.trim()
        : file.name.replace(/\.json$/i, '') || '导入分支';

    const newBranch: SimulatorSaveBranch = {
      id: `branch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: importedName,
      turns: importedTurns,
      extraWorldBookIds: Array.isArray(rawBranch.extraWorldBookIds)
        ? rawBranch.extraWorldBookIds.map(String)
        : undefined,
      userExtraPrompt:
        typeof rawBranch.userExtraPrompt === 'string' ? rawBranch.userExtraPrompt : undefined,
      memory:
        rawBranch.memory && typeof rawBranch.memory === 'object'
          ? (rawBranch.memory as SimulatorMemoryState)
          : createEmptyMemoryState(),
      sidebarHtml: typeof rawBranch.sidebarHtml === 'string' ? rawBranch.sidebarHtml : undefined,
      inventory: Array.isArray(rawBranch.inventory)
        ? (rawBranch.inventory as SimulatorBranchInventoryEntry[])
        : createInitialBranchInventory(props.world.inventoryItems),
      updatedAt: Date.now(),
    };
    newBranch.inventory = syncBranchInventoryWithWorld(newBranch, props.world);
    branches.value.push(newBranch);
    activeBranchId.value = newBranch.id;
    branchNotice.value = `已导入分支「${newBranch.name}」`;
    syncBranches();
    scrollToBottom();
  } catch (err) {
    branchError.value = err instanceof Error ? err.message : '导入分支文件解析失败';
  } finally {
    input.value = '';
  }
}

function duplicateCurrentBranch() {
  if (!activeBranch.value) return;
  const copy = cloneBranch(activeBranch.value);
  const newId = `branch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const copyIndex = branches.value.length + 1;
  copy.id = newId;
  copy.name = `分路存档 ${copyIndex}`;
  copy.updatedAt = Date.now();
  branches.value.push(copy);
  activeBranchId.value = newId;
  syncBranches();
  branchNotice.value = `已开辟「${copy.name}」`;
}

// ==========================================
// 10. 共享 API / 预设 / 面具快捷添加
// ==========================================

function handleAddSharedApi() {
  const name = newApiName.value.trim();
  const apiUrl = newApiUrl.value.trim();
  const model = newApiModel.value.trim();
  if (!name && !apiUrl && !model) return;
  const newProfile: ChatApiProfile = {
    id: createId('api'),
    name: name || model || '模拟器 API',
    apiUrl,
    apiKey: newApiKey.value.trim(),
    model,
    temperature: 0.85,
    maxTokens: 1600,
    topP: 1,
    availableModels: model ? [model] : [],
    updatedAt: Date.now(),
  };
  saveChatApiProfile(newProfile, { activate: false });
  emit('update-world-selection', { selectedApiId: newProfile.id });
  newApiName.value = '';
  newApiUrl.value = '';
  newApiKey.value = '';
  newApiModel.value = '';
  showAddApiForm.value = false;
}

function handleAddSharedPreset() {
  const name = newPresetName.value.trim();
  const content = newPresetContent.value.trim();
  if (!name && !content) return;
  const newPreset: ChatPreset = {
    id: createId('preset'),
    mode: 'story',
    name: name || '模拟器预设',
    description: '',
    temperature: 0.85,
    topP: 1,
    maxTokens: 1800,
    presencePenalty: 0,
    frequencyPenalty: 0,
    entries: content
      ? [
          {
            id: createId('p_entry'),
            name: '系统提示词',
            role: 'system',
            content,
            enabled: true,
            order: 100,
          },
        ]
      : [],
    updatedAt: Date.now(),
  };
  savePreset(newPreset, { activate: false });
  emit('update-world-selection', { selectedPresetId: newPreset.id });
  newPresetName.value = '';
  newPresetContent.value = '';
  showAddPresetForm.value = false;
  presetNotice.value = `已添加预设「${newPreset.name}」并同步至共享库`;
}

function handleImportSharedPresetFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  presetNotice.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const imported = importPresetFromJson(
        text,
        file.name.replace(/\.json$/i, '') || '导入预设',
        'story'
      );
      savePreset(imported, { activate: false });
      emit('update-world-selection', { selectedPresetId: imported.id });
      presetNotice.value = `已导入预设「${imported.name}」并同步至共享库`;
    } catch {
      presetNotice.value = '预设 JSON 格式解析失败';
    }
  };
  reader.readAsText(file, 'utf-8');
  input.value = '';
}

function handleAddSharedMask() {
  const name = newMaskName.value.trim();
  if (!name) return;
  const newMask: UserMask = {
    id: createId('mask'),
    name,
    avatar: '',
    gender: '',
    age: '',
    identity: newMaskIdentity.value.trim(),
    appearance: '',
    personality: '',
    background: newMaskBackground.value.trim(),
    isGlobal: false,
    boundRoomIds: [],
    updatedAt: Date.now(),
  };
  saveUserMask(newMask);
  emit('update-world-selection', { selectedMaskId: newMask.id });
  newMaskName.value = '';
  newMaskIdentity.value = '';
  newMaskBackground.value = '';
  showAddMaskForm.value = false;
}

function openApiSettingsMenu() {
  playMenuTab.value = 'core';
  showPlayMenu.value = true;
}
</script>

<template>
  <section
    id="simulator-room-stage"
    :aria-label="`${world.name || '模拟器'}游玩界面`"
    :style="stageRootInlineStyle"
    class="absolute inset-0 z-40 flex flex-col overflow-hidden"
    :class="isLightBackdrop ? 'text-[#1E242B]' : 'text-[#F3F4F6]'"
  >
    <component :is="'style'" v-if="scopedSimulatorCss" v-text="scopedSimulatorCss" />

    <!-- Full-Screen Cover Backdrop & Shade Layer -->
    <div class="sim-backdrop-layer pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#131720]">
      <img
        v-if="resolvedSimCoverUrl"
        :src="resolvedSimCoverUrl"
        :alt="world.name"
        :style="bgImageStyle"
        class="h-full w-full object-cover transition-[filter,transform] duration-200"
      />
      <div
        v-else
        :style="bgImageStyle"
        class="h-full w-full bg-[radial-gradient(ellipse_at_top,#2a3548_0%,#151924_60%,#0c0f16_100%)]"
      />
      <div
        :style="shadeLayerStyle"
        class="sim-shade-layer absolute inset-0 transition-colors duration-200"
      />
    </div>

    <!-- Top Translucent Header -->
    <header
      class="sim-header relative z-20 flex h-12 shrink-0 items-center justify-between gap-1.5 border-b px-2 backdrop-blur-md"
      :class="
        isLightBackdrop
          ? 'border-black/10 bg-white/70 text-[#1E242B]'
          : 'border-white/10 bg-black/45 text-white'
      "
    >
      <button
        type="button"
        aria-label="返回"
        class="flex min-h-[40px] shrink-0 items-center gap-0.5 rounded-xl px-2 text-xs font-medium transition-colors active:scale-95"
        :class="isLightBackdrop ? 'hover:bg-black/8' : 'hover:bg-white/10'"
        @click="emit('back')"
      >
        <ChevronLeft :size="17" />
        <span>返回</span>
      </button>

      <div class="min-w-0 flex-1 text-center">
        <h1 class="truncate text-xs font-semibold">
          {{ world.name || '未命名世界' }}
        </h1>
        <p class="truncate text-[10px] opacity-65 tabular-nums">
          {{ activeBranch?.name }} · {{ Math.max(0, (activeBranch?.turns.length ?? 0) - 1) }} 轮
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          aria-label="分支存档"
          title="分支存档"
          class="flex h-10 w-9 items-center justify-center rounded-xl transition-colors active:scale-95"
          :class="isLightBackdrop ? 'hover:bg-black/8' : 'hover:bg-white/10'"
          @click="branchNotice = ''; branchError = ''; showBranchModal = true"
        >
          <GitBranch :size="15" />
        </button>

        <button
          type="button"
          aria-label="背景显示调节"
          title="背景显示调节"
          class="flex h-10 w-9 items-center justify-center rounded-xl transition-colors active:scale-95"
          :class="[
            showDisplayPopover
              ? isLightBackdrop ? 'bg-black/12' : 'bg-white/20'
              : isLightBackdrop ? 'hover:bg-black/8' : 'hover:bg-white/10',
          ]"
          @click="showDisplayPopover = !showDisplayPopover"
        >
          <ImageIcon :size="15" />
        </button>

        <button
          type="button"
          aria-label="状态与物品栏"
          title="状态与物品栏"
          class="relative flex h-10 w-9 items-center justify-center rounded-xl transition-colors active:scale-95"
          :class="isLightBackdrop ? 'hover:bg-black/8' : 'hover:bg-white/10'"
          @click="showSidebarDrawer = true"
        >
          <PanelRight :size="15" />
        </button>

        <button
          type="button"
          aria-label="游玩菜单"
          title="游玩菜单"
          class="flex h-10 w-9 items-center justify-center rounded-xl transition-colors active:scale-95"
          :class="isLightBackdrop ? 'hover:bg-black/8' : 'hover:bg-white/10'"
          @click="showDisplayPopover = false; showPlayMenu = true"
        >
          <Menu :size="16" />
        </button>
      </div>
    </header>

    <!-- Background Display Control Popover -->
    <div
      v-if="showDisplayPopover"
      class="relative z-20 shrink-0 border-b px-4 py-3 backdrop-blur-xl"
      :class="
        isLightBackdrop
          ? 'border-black/10 bg-white/90 text-[#1E242B]'
          : 'border-white/12 bg-[#141720]/90 text-white'
      "
    >
      <div class="flex items-center justify-between">
        <span class="text-xs font-semibold">封面底图与阅读氛围调节</span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="text-[11px] underline opacity-75 hover:opacity-100"
            @click="resetDisplayConfig"
          >
            恢复默认
          </button>
          <button
            type="button"
            aria-label="关闭调节面板"
            class="flex h-7 w-7 items-center justify-center rounded-lg opacity-75 hover:opacity-100"
            @click="showDisplayPopover = false"
          >
            <X :size="14" />
          </button>
        </div>
      </div>

      <div class="mt-2.5 grid grid-cols-2 gap-3 text-[11px]">
        <div>
          <div class="flex justify-between tabular-nums">
            <span class="opacity-75">底图亮度</span>
            <span>{{ displayConfig.brightness > 0 ? `+${displayConfig.brightness}` : displayConfig.brightness }}%</span>
          </div>
          <input
            type="range"
            min="-80"
            max="80"
            step="5"
            :value="displayConfig.brightness"
            class="mt-1 w-full accent-theme-accent"
            @input="patchDisplayConfig({ brightness: Number(($event.target as HTMLInputElement).value) })"
          />
        </div>

        <div>
          <div class="flex justify-between tabular-nums">
            <span class="opacity-75">背景模糊</span>
            <span>{{ displayConfig.blur }}px</span>
          </div>
          <input
            type="range"
            min="0"
            max="24"
            step="1"
            :value="displayConfig.blur"
            class="mt-1 w-full accent-theme-accent"
            @input="patchDisplayConfig({ blur: Number(($event.target as HTMLInputElement).value) })"
          />
        </div>
      </div>

      <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="flex items-center gap-1.5">
          <span class="opacity-75">遮罩色：</span>
          <button
            v-for="opt in [
              { id: 'black', label: '深黑' },
              { id: 'white', label: '柔白' },
              { id: 'none', label: '透明' },
            ]"
            :key="opt.id"
            type="button"
            class="min-h-[28px] rounded-lg border px-2.5 text-[11px] font-medium transition-colors"
            :class="
              displayConfig.shadeColor === opt.id
                ? isLightBackdrop
                  ? 'border-[#1E242B] bg-[#1E242B] text-white'
                  : 'border-white bg-white text-[#151821]'
                : isLightBackdrop
                  ? 'border-black/15 bg-black/5'
                  : 'border-white/15 bg-white/5'
            "
            @click="patchDisplayConfig({ shadeColor: opt.id as SimulatorDisplaySettings['shadeColor'] })"
          >
            {{ opt.label }}
          </button>
        </div>

        <div v-if="displayConfig.shadeColor !== 'none'" class="flex min-w-[140px] flex-1 items-center gap-2">
          <span class="shrink-0 opacity-75">浓度</span>
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            :value="displayConfig.shadeOpacity"
            class="w-full accent-theme-accent"
            @input="patchDisplayConfig({ shadeOpacity: Number(($event.target as HTMLInputElement).value) })"
          />
          <span class="w-8 text-right tabular-nums">{{ displayConfig.shadeOpacity }}%</span>
        </div>
      </div>

      <!-- Simulator Global & Per-Card Beautification Selector -->
      <div
        class="mt-3 space-y-2 border-t pt-2.5 text-[11px]"
        :class="isLightBackdrop ? 'border-black/10' : 'border-white/12'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold">模拟器全局与单卡美化</span>
          <button
            type="button"
            class="rounded-md px-2 py-0.5 text-[10.5px] font-medium underline opacity-85 hover:opacity-100"
            @click="emit('open-spirit')"
          >
            让维纳斯写美化
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="opacity-70">全模拟器卡全局</span>
            <select
              :value="activeGlobalSimulatorThemeId"
              aria-label="模拟器全局美化方案"
              class="w-full rounded-lg border px-2 py-1 text-[11px] focus:outline-none"
              :class="
                isLightBackdrop
                  ? 'border-black/15 bg-white text-[#1E242B]'
                  : 'border-white/20 bg-black/40 text-white'
              "
              @change="setGlobalSimulatorTheme(($event.target as HTMLSelectElement).value)"
            >
              <option v-for="t in simulatorThemes" :key="t.id" :value="t.id">
                {{ t.name }}
              </option>
            </select>
          </label>

          <label class="block space-y-1">
            <span class="opacity-70">仅本卡单独选用</span>
            <select
              :value="activeWorldThemeSelection"
              aria-label="当前模拟器卡美化方案"
              class="w-full rounded-lg border px-2 py-1 text-[11px] focus:outline-none"
              :class="
                isLightBackdrop
                  ? 'border-black/15 bg-white text-[#1E242B]'
                  : 'border-white/20 bg-black/40 text-white'
              "
              @change="setSimulatorWorldTheme(world.id, ($event.target as HTMLSelectElement).value)"
            >
              <option value="">跟随全卡全局</option>
              <option value="__none__">关闭皮肤（仅封面）</option>
              <option v-for="t in simulatorThemes" :key="t.id" :value="t.id">
                {{ t.name }}
              </option>
            </select>
          </label>
        </div>

        <div>
          <div class="flex items-center justify-between">
            <span class="opacity-70">本卡独立补充 CSS（可选）</span>
            <button
              v-if="world.customCss?.trim()"
              type="button"
              class="opacity-70 hover:opacity-100"
              @click="emit('update-world-selection', { customCss: '' })"
            >
              清空
            </button>
          </div>
          <textarea
            :value="world.customCss || ''"
            rows="2"
            placeholder="支持 .sim-header / .sim-user-bubble / .sim-ai-turn / .sim-slot-box / .sim-input-bar"
            class="mt-1 w-full rounded-lg border p-2 font-mono text-[10.5px] focus:outline-none"
            :class="
              isLightBackdrop
                ? 'border-black/15 bg-white/90 text-[#1E242B]'
                : 'border-white/15 bg-black/35 text-white'
            "
            @input="emit('update-world-selection', { customCss: ($event.target as HTMLTextAreaElement).value })"
          />
        </div>
      </div>
    </div>

    <!-- Main Novel-Flow Narrative Viewport -->
    <div
      ref="feedRef"
      class="sim-feed relative z-10 flex-1 space-y-5 overflow-y-auto px-4 pb-6 pt-4"
      @click="openActionMenuTurnId = null"
    >
      <!-- Collapsible Author Note -->
      <div
        v-if="world.authorNote?.trim()"
        class="sim-author-note rounded-2xl border px-3.5 py-2.5 backdrop-blur-md"
        :class="
          isLightBackdrop
            ? 'border-black/10 bg-white/55 text-[#1E242B]'
            : 'border-white/12 bg-black/35 text-white/90'
        "
      >
        <button
          type="button"
          class="flex w-full items-center justify-between text-left text-xs font-medium"
          @click="authorNoteExpanded = !authorNoteExpanded"
        >
          <span class="flex items-center gap-1.5">
            <Sparkles :size="13" />
            <span>作者寄语 / 游玩提示</span>
          </span>
          <ChevronUp v-if="authorNoteExpanded" :size="14" />
          <ChevronDown v-else :size="14" />
        </button>
        <p
          v-if="authorNoteExpanded"
          class="mt-2 whitespace-pre-wrap text-xs leading-relaxed opacity-85"
        >
          {{ world.authorNote.trim() }}
        </p>
      </div>

      <!-- <SLOT:top*> Area -->
      <div
        v-for="(slotHtml, sIdx) in activeTopSlots"
        :key="`top_slot_${sIdx}`"
        class="sim-slot-box overflow-x-auto rounded-2xl border px-3.5 py-2.5 text-xs backdrop-blur-md"
        :class="
          isLightBackdrop
            ? 'border-black/10 bg-white/60 text-[#1E242B]'
            : 'border-white/12 bg-black/40 text-white/90'
        "
      >
        <SimulatorTurnContent
          :raw-text="slotHtml"
          :scope-id="`sim_slot_top_${sIdx}`"
          :is-light-backdrop="isLightBackdrop"
          :char-name="world.characters[0]?.name || world.name || '角色'"
          :user-name="selectedMaskItem?.name?.trim() || '我'"
          @bridge-command="handleBridgeCommand"
        />
      </div>

      <!-- Empty State -->
      <div
        v-if="!activeBranch || activeBranch.turns.length === 0"
        class="flex min-h-[200px] flex-col items-center justify-center rounded-2xl border border-dashed px-4 text-center text-xs"
        :class="
          isLightBackdrop
            ? 'border-black/20 bg-white/40 text-[#3F4B58]'
            : 'border-white/20 bg-black/25 text-white/70'
        "
      >
        暂无开场白，可点击右上角菜单「编辑世界设定」补充，或直接在下方输入你的开局行动。
      </div>

      <!-- Narrative Turns -->
      <article
        v-for="(turn, tIdx) in activeBranch?.turns ?? []"
        :key="turn.id"
        class="group relative"
      >
        <!-- User Turn: Clean Right-Aligned Translucent Bubble -->
        <div v-if="turn.role === 'user'" class="flex flex-col items-end">
          <div
            class="sim-user-bubble max-w-[85%] rounded-2xl rounded-tr-sm border px-3.5 py-2.5 text-[14px] leading-relaxed backdrop-blur-md"
            :class="
              isLightBackdrop
                ? 'border-[#1E242B]/15 bg-[#1E242B]/88 text-white shadow-sm'
                : 'border-white/18 bg-white/16 text-white shadow-sm'
            "
          >
            <p class="whitespace-pre-wrap break-words">
              {{ formatTurnRawText(turn, (activeBranch?.turns.length ?? 1) - 1 - tIdx) }}
            </p>
          </div>

          <div class="relative mt-1 flex items-center gap-1.5">
            <span v-if="copiedTurnId === turn.id" class="text-[10px] opacity-75">已复制</span>
            <button
              type="button"
              aria-label="消息操作"
              class="flex h-7 w-7 items-center justify-center rounded-lg opacity-60 transition-opacity hover:opacity-100"
              @click.stop="toggleTurnMenu(turn.id)"
            >
              <MoreHorizontal :size="14" />
            </button>

            <div
              v-if="openActionMenuTurnId === turn.id"
              class="absolute right-0 top-7 z-30 flex items-center gap-1 rounded-xl border p-1 shadow-lg backdrop-blur-xl"
              :class="
                isLightBackdrop
                  ? 'border-black/15 bg-white/95 text-[#1E242B]'
                  : 'border-white/15 bg-[#1A1E29]/95 text-white'
              "
              @click.stop
            >
              <button
                type="button"
                class="min-h-[28px] whitespace-nowrap rounded-lg px-2.5 text-[11px] hover:bg-black/10"
                @click="copyTurnContent(turn)"
              >
                复制
              </button>
              <button
                type="button"
                class="min-h-[28px] whitespace-nowrap rounded-lg px-2.5 text-[11px] hover:bg-black/10"
                @click="startEditTurn(turn)"
              >
                编辑
              </button>
              <button
                v-if="confirmingDeleteTurnId !== turn.id"
                type="button"
                class="min-h-[28px] whitespace-nowrap rounded-lg px-2.5 text-[11px] text-[#E06C65] hover:bg-[#E06C65]/15"
                @click="confirmingDeleteTurnId = turn.id"
              >
                删除
              </button>
              <button
                v-else
                type="button"
                class="min-h-[28px] whitespace-nowrap rounded-lg bg-[#C94A43] px-2.5 text-[11px] font-medium text-white"
                @click="deleteTurn(turn.id)"
              >
                确认删
              </button>
            </div>
          </div>
        </div>

        <!-- Opening & AI Novel Flow Turn: Borderless Prose Stream -->
        <div v-else class="sim-ai-turn space-y-2.5">
          <!-- Subtle Turn Header (Speaker + Opening Greeting Switcher) -->
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium tracking-wide opacity-60">
              {{ turn.role === 'opening' ? '序章 / 开场' : (world.characters[0]?.name || world.name || '叙事') }}
            </span>

            <div
              v-if="turn.role === 'opening' && greetingList.length > 1"
              class="flex items-center gap-1"
            >
              <button
                type="button"
                aria-label="上一个开场白"
                class="flex h-6 w-6 items-center justify-center rounded-md border text-xs transition-colors"
                :class="
                  isLightBackdrop
                    ? 'border-black/15 bg-white/60 hover:bg-white'
                    : 'border-white/15 bg-black/30 hover:bg-white/15'
                "
                @click="selectGreetingIndex(activeGreetingIdx - 1)"
              >
                ‹
              </button>
              <span class="px-1 text-[10px] tabular-nums opacity-70">
                {{ activeGreetingIdx + 1 }}/{{ greetingList.length }}
              </span>
              <button
                type="button"
                aria-label="下一个开场白"
                class="flex h-6 w-6 items-center justify-center rounded-md border text-xs transition-colors"
                :class="
                  isLightBackdrop
                    ? 'border-black/15 bg-white/60 hover:bg-white'
                    : 'border-white/15 bg-black/30 hover:bg-white/15'
                "
                @click="selectGreetingIndex(activeGreetingIdx + 1)"
              >
                ›
              </button>
            </div>
          </div>

          <!-- Rich Mixed Narrative Flow (<scenario>/<message>/<system>/HTML/SVG/Scoped CSS + Prose) -->
          <SimulatorTurnContent
            :raw-text="formatTurnRawText(turn, (activeBranch?.turns.length ?? 1) - 1 - tIdx)"
            :scope-id="`sim_turn_${turn.id}`"
            :is-light-backdrop="isLightBackdrop"
            :char-name="world.characters[0]?.name || world.name || '角色'"
            :user-name="selectedMaskItem?.name?.trim() || '我'"
            @bridge-command="handleBridgeCommand"
          />

          <!-- Turn Inventory Changes -->
          <div
            v-if="turn.inventoryEvents && turn.inventoryEvents.length > 0"
            class="space-y-1.5 pt-0.5"
          >
            <div
              v-for="(ev, evIdx) in turn.inventoryEvents"
              :key="`inv_ev_${turn.id}_${evIdx}`"
              class="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs backdrop-blur-md"
              :class="
                isLightBackdrop
                  ? 'border-black/10 bg-white/75 text-[#1E242B]'
                  : 'border-white/14 bg-black/40 text-white/90'
              "
            >
              <Package :size="14" class="mt-0.5 shrink-0 opacity-80" />
              <div class="min-w-0 flex-1">
                <p class="font-semibold">
                  {{ inventoryEventLabel(ev.action) }} · {{ ev.name }}
                </p>
                <p v-if="ev.detail" class="mt-0.5 text-[11px] leading-relaxed opacity-80">
                  {{ ev.detail }}
                </p>
              </div>
            </div>
          </div>

          <!-- Turn Footer Actions Row (··· Menu + Collapsible <MEMORY>) -->
          <div class="relative flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              aria-label="该回合操作"
              class="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] opacity-60 transition-opacity hover:opacity-100"
              :class="isLightBackdrop ? 'hover:bg-black/8' : 'hover:bg-white/10'"
              @click.stop="toggleTurnMenu(turn.id)"
            >
              <MoreHorizontal :size="14" />
              <span v-if="copiedTurnId === turn.id" class="text-[10px]">已复制</span>
            </button>

            <button
              v-if="hasTurnMemory(turn)"
              type="button"
              class="inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors"
              :class="
                expandedMemoryTurnIds[turn.id]
                  ? isLightBackdrop
                    ? 'border-black/20 bg-black/10 text-[#1E242B]'
                    : 'border-white/25 bg-white/15 text-white'
                  : isLightBackdrop
                    ? 'border-black/10 bg-white/50 text-[#485665]'
                    : 'border-white/12 bg-black/25 text-white/75'
              "
              @click="toggleTurnMemoryFold(turn.id)"
            >
              <Brain :size="12" />
              <span>记忆</span>
              <ChevronUp v-if="expandedMemoryTurnIds[turn.id]" :size="12" />
              <ChevronDown v-else :size="12" />
            </button>

            <!-- Dropdown Action Menu -->
            <div
              v-if="openActionMenuTurnId === turn.id"
              class="absolute left-0 top-8 z-30 flex items-center gap-1 rounded-xl border p-1 shadow-lg backdrop-blur-xl"
              :class="
                isLightBackdrop
                  ? 'border-black/15 bg-white/95 text-[#1E242B]'
                  : 'border-white/15 bg-[#1A1E29]/95 text-white'
              "
              @click.stop
            >
              <button
                type="button"
                class="min-h-[28px] whitespace-nowrap rounded-lg px-2.5 text-[11px] hover:bg-black/10"
                @click="copyTurnContent(turn)"
              >
                复制
              </button>
              <button
                type="button"
                class="min-h-[28px] whitespace-nowrap rounded-lg px-2.5 text-[11px] hover:bg-black/10"
                @click="startEditTurn(turn)"
              >
                编辑
              </button>
              <button
                v-if="confirmingDeleteTurnId !== turn.id"
                type="button"
                class="min-h-[28px] whitespace-nowrap rounded-lg px-2.5 text-[11px] text-[#E06C65] hover:bg-[#E06C65]/15"
                @click="confirmingDeleteTurnId = turn.id"
              >
                删除
              </button>
              <button
                v-else
                type="button"
                class="min-h-[28px] whitespace-nowrap rounded-lg bg-[#C94A43] px-2.5 text-[11px] font-medium text-white"
                @click="deleteTurn(turn.id)"
              >
                确认删
              </button>
            </div>
          </div>

          <!-- Expanded Turn Memory Block -->
          <div
            v-if="hasTurnMemory(turn) && expandedMemoryTurnIds[turn.id]"
            class="space-y-2 rounded-xl border px-3 py-2.5 text-xs backdrop-blur-md"
            :class="
              isLightBackdrop
                ? 'border-black/10 bg-white/75 text-[#2E3842]'
                : 'border-white/12 bg-black/40 text-white/85'
            "
          >
            <div v-if="turn.memUpdates?.short?.length">
              <p class="text-[10.5px] font-semibold opacity-65">短期记忆</p>
              <p v-for="(s, sI) in turn.memUpdates.short" :key="`ms_${sI}`" class="mt-0.5 leading-relaxed">
                · {{ s }}
              </p>
            </div>
            <div v-if="turn.memUpdates?.nodes?.length">
              <p class="text-[10.5px] font-semibold text-amber-400">重要节点</p>
              <p v-for="(n, nI) in turn.memUpdates.nodes" :key="`mn_${nI}`" class="mt-0.5 leading-relaxed">
                ★ {{ n }}
              </p>
            </div>
            <div v-if="turn.memUpdates?.archive">
              <p class="text-[10.5px] font-semibold text-emerald-400">已归档总结</p>
              <p class="mt-0.5 whitespace-pre-wrap leading-relaxed">
                {{ turn.memUpdates.archive }}
              </p>
            </div>
          </div>
        </div>
      </article>

      <!-- <SLOT:bottom*> Area -->
      <div
        v-for="(slotHtml, bIdx) in activeBottomSlots"
        :key="`bot_slot_${bIdx}`"
        class="sim-slot-box overflow-x-auto rounded-2xl border px-3.5 py-2.5 text-xs backdrop-blur-md"
        :class="
          isLightBackdrop
            ? 'border-black/10 bg-white/60 text-[#1E242B]'
            : 'border-white/12 bg-black/40 text-white/90'
        "
      >
        <SimulatorTurnContent
          :raw-text="slotHtml"
          :scope-id="`sim_slot_bot_${bIdx}`"
          :is-light-backdrop="isLightBackdrop"
          :char-name="world.characters[0]?.name || world.name || '角色'"
          :user-name="selectedMaskItem?.name?.trim() || '我'"
          @bridge-command="handleBridgeCommand"
        />
      </div>

      <!-- Generating Indicator -->
      <div
        v-if="isGenerating"
        class="flex items-center gap-2 py-2 text-xs opacity-80"
      >
        <Loader2 :size="15" class="animate-spin" />
        <span>正在演绎下一幕...</span>
      </div>

      <!-- Error Banner -->
      <div
        v-if="generationError"
        class="flex flex-col gap-2 rounded-2xl border border-red-400/40 bg-red-950/75 px-3.5 py-2.5 text-xs text-red-100 backdrop-blur-md"
      >
        <p>{{ generationError }}</p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="min-h-[28px] rounded-lg bg-white/15 px-2.5 text-[11px] font-medium hover:bg-white/25"
            @click="openApiSettingsMenu"
          >
            选择 / 配置 API
          </button>
          <button
            type="button"
            class="min-h-[28px] rounded-lg px-2 text-[11px] opacity-75 hover:opacity-100"
            @click="generationError = ''"
          >
            关闭
          </button>
        </div>
      </div>
    </div>

    <!-- Bottom Input Bar with「重说」&「$指令」Shortcut -->
    <div
      class="sim-input-bar relative z-20 shrink-0 border-t px-3 pb-14 pt-2 backdrop-blur-xl"
      :class="
        isLightBackdrop
          ? 'border-black/10 bg-white/80 text-[#1E242B]'
          : 'border-white/10 bg-black/55 text-white'
      "
    >
      <div class="mb-1.5 flex items-center justify-between gap-2">
        <div class="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            class="sim-command-btn inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-[11px] transition-colors"
            :class="
              isLightBackdrop
                ? 'border-black/12 bg-black/5 text-[#3F4B58] hover:bg-black/10'
                : 'border-white/15 bg-white/8 text-white/80 hover:bg-white/15'
            "
            @click="insertDirectivePrefix"
          >
            <span class="font-mono font-bold">$</span>
            <span>即时指令</span>
          </button>

          <button
            v-for="cmd in commandPanels"
            :key="cmd.id"
            type="button"
            :title="cmd.description + (cmd.timePause ? '（时间静止）' : '')"
            class="sim-command-btn inline-flex min-h-[28px] shrink-0 items-center whitespace-nowrap rounded-lg border px-2 font-mono text-[11px] transition-colors active:scale-95"
            :class="
              isLightBackdrop
                ? 'border-black/12 bg-white/75 text-[#1E242B] hover:bg-white'
                : 'border-white/18 bg-white/10 text-amber-200 hover:bg-white/20'
            "
            @click="triggerCommandShortcut(cmd.command)"
          >
            {{ cmd.command }}
          </button>

          <button
            v-if="branchInventory.length > 0"
            type="button"
            class="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-[11px] tabular-nums transition-colors"
            :class="
              isLightBackdrop
                ? 'border-black/12 bg-white/75 text-[#1E242B] hover:bg-white'
                : 'border-white/15 bg-white/8 text-white/85 hover:bg-white/15'
            "
            @click="openSidebarTab('inventory')"
          >
            <Package :size="11" />
            <span>背包 {{ unlockedInventoryItems.length }}</span>
          </button>
        </div>

        <button
          v-if="canRegenerate"
          type="button"
          class="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-medium transition-colors active:scale-95"
          :class="
            isLightBackdrop
              ? 'border-black/15 bg-white/80 text-[#1E242B] hover:bg-white'
              : 'border-white/18 bg-white/12 text-white hover:bg-white/20'
          "
          @click="handleRegenerateLast"
        >
          <RotateCcw :size="12" />
          <span>重说</span>
        </button>
      </div>

      <form class="flex items-end gap-2" @submit.prevent="handleSendInput()">
        <textarea
          v-model="draftInput"
          rows="2"
          placeholder="输入行动、对话或以 $指令 调度剧情..."
          class="min-h-[42px] max-h-24 flex-1 resize-none rounded-2xl border px-3 py-2 text-xs leading-relaxed focus:outline-none"
          :class="
            isLightBackdrop
              ? 'border-black/15 bg-white/90 text-[#1E242B] placeholder:text-[#6B7682]'
              : 'border-white/15 bg-white/10 text-white placeholder:text-white/45'
          "
          @keydown.enter.exact.prevent="handleSendInput()"
        />

        <button
          type="submit"
          :disabled="!draftInput.trim() || isGenerating"
          aria-label="发送"
          class="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-2xl bg-theme-accent-deep text-theme-on-accent transition-transform active:scale-95 disabled:opacity-40"
        >
          <Loader2 v-if="isGenerating" :size="16" class="animate-spin" />
          <Send v-else :size="16" />
        </button>
      </form>
    </div>

    <!-- Right Slide-Over Sidebar Drawer (状态面板 + 物品栏) -->
    <div
      v-if="showSidebarDrawer"
      class="absolute inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      @click.self="showSidebarDrawer = false"
    >
      <aside
        aria-label="状态与物品侧边栏"
        class="sim-sidebar-drawer flex h-full w-[84%] max-w-xs flex-col border-l border-theme-border bg-theme-bg text-theme-ink shadow-2xl"
      >
        <div class="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-theme-border px-3">
          <div class="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-theme-surface-soft p-1 text-xs">
            <button
              type="button"
              class="min-h-[30px] whitespace-nowrap rounded-lg font-medium transition-colors"
              :class="
                sidebarTab === 'status'
                  ? 'bg-theme-accent-deep text-theme-on-accent'
                  : 'text-theme-ink-muted hover:text-theme-ink'
              "
              @click="sidebarTab = 'status'"
            >
              状态面板
            </button>
            <button
              type="button"
              class="min-h-[30px] whitespace-nowrap rounded-lg font-medium tabular-nums transition-colors"
              :class="
                sidebarTab === 'inventory'
                  ? 'bg-theme-accent-deep text-theme-on-accent'
                  : 'text-theme-ink-muted hover:text-theme-ink'
              "
              @click="sidebarTab = 'inventory'"
            >
              物品栏 ({{ unlockedInventoryItems.length }})
            </button>
          </div>
          <button
            type="button"
            aria-label="关闭侧边栏"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
            @click="showSidebarDrawer = false"
          >
            <X :size="16" />
          </button>
        </div>

        <div v-if="sidebarTab === 'status'" class="flex-1 space-y-4 overflow-y-auto p-4">
          <div
            v-if="activeBranch?.sidebarHtml?.trim()"
            class="sim-slot-box overflow-x-auto rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-xs leading-relaxed"
          >
            <SimulatorTurnContent
              :raw-text="activeBranch.sidebarHtml"
              scope-id="sim_slot_sidebar"
              :is-light-backdrop="true"
              :char-name="world.characters[0]?.name || world.name || '角色'"
              :user-name="selectedMaskItem?.name?.trim() || '我'"
              @bridge-command="handleBridgeCommand($event, true)"
            />
          </div>

          <div v-if="activeStatusBars.length > 0" class="space-y-2">
            <p class="text-[11px] font-semibold text-theme-accent-deep">设定状态栏</p>
            <div class="space-y-1.5">
              <div
                v-for="item in activeStatusBars"
                :key="item.id"
                class="flex items-center justify-between gap-2 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2 text-xs"
              >
                <span class="text-theme-ink-muted">{{ item.label || '状态项' }}</span>
                <span class="font-medium text-theme-ink">{{ item.value || '—' }}</span>
              </div>
            </div>
          </div>

          <div
            v-if="!activeBranch?.sidebarHtml?.trim() && activeStatusBars.length === 0"
            class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-8 text-center text-xs text-theme-ink-muted"
          >
            暂无状态栏数据；当 AI 在对话中更新状态面板或卡片预设了状态项时，会实时显示在这里。
          </div>
        </div>

        <div v-else class="flex-1 space-y-3 overflow-y-auto p-4">
          <div
            v-if="unlockedInventoryItems.length === 0"
            class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-8 text-center text-xs text-theme-ink-muted"
          >
            背包空空如也；推进剧情、探索场景或触发条件后获得的物品会展示在这里。
          </div>

          <div v-else class="space-y-2.5">
            <div
              v-for="item in unlockedInventoryItems"
              :key="item.itemId"
              class="space-y-1.5 rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-xs"
              :class="item.lost ? 'opacity-65' : ''"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-semibold text-theme-ink">
                  {{ item.name }}
                  <span v-if="(item.count ?? 1) > 1" class="ml-1 text-[11px] font-normal text-theme-accent-deep tabular-nums">
                    ×{{ item.count }}
                  </span>
                </span>
                <span class="shrink-0 text-[10.5px] text-theme-ink-muted tabular-nums">
                  {{
                    item.lost
                      ? '已消耗/遗失'
                      : item.unlockedAtRound && item.unlockedAtRound > 0
                        ? `第 ${item.unlockedAtRound} 轮解锁`
                        : '初始携带'
                  }}
                </span>
              </div>
              <p v-if="item.category" class="text-[10.5px] text-theme-accent-deep">
                {{ item.category }}
              </p>
              <p v-if="item.description" class="leading-relaxed text-theme-ink-muted">
                {{ item.description }}
              </p>
              <p
                v-if="item.unlockDescription"
                class="rounded-lg bg-theme-bg/80 px-2 py-1 text-[11px] leading-relaxed text-theme-ink"
              >
                {{ item.unlockDescription }}
              </p>
              <p v-if="item.lost && item.lostReason" class="text-[11px] text-[#A44A42]">
                状态说明：{{ item.lostReason }}
              </p>
              <button
                v-if="!item.lost"
                type="button"
                class="mt-1 flex min-h-[34px] w-full items-center justify-center rounded-lg border border-theme-border bg-theme-tint text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
                @click="useInventoryItemInStory(item)"
              >
                在剧情中使用
              </button>
            </div>
          </div>

          <p
            v-if="lockedInventoryCount > 0"
            class="rounded-xl border border-dashed border-theme-border px-3 py-2 text-center text-[11px] text-theme-ink-muted tabular-nums"
          >
            尚有 {{ lockedInventoryCount }} 件隐藏物品待探索解锁
          </p>
        </div>
      </aside>
    </div>

    <!-- Play Menu Drawer (模型/预设/面具 + 额外世界书多选 + $指令/P0+ + 记忆区) -->
    <div
      v-if="showPlayMenu"
      class="absolute inset-0 z-50 flex flex-col bg-theme-bg text-theme-ink"
    >
      <header class="flex h-12 shrink-0 items-center justify-between border-b border-theme-border px-3">
        <span class="text-sm font-semibold">游玩设置与控制台</span>
        <button
          type="button"
          aria-label="关闭游玩菜单"
          class="flex h-9 w-9 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint-hover"
          @click="showPlayMenu = false; menuFeedback = ''"
        >
          <X :size="18" />
        </button>
      </header>

      <nav class="grid shrink-0 grid-cols-4 gap-1 border-b border-theme-border bg-theme-surface-soft px-2.5 py-1.5 text-xs">
        <button
          v-for="t in [
            { id: 'core', label: '模型/面具' },
            { id: 'worldbooks', label: '世界书' },
            { id: 'directive', label: '$指令/追加' },
            { id: 'memory', label: '记忆区' },
          ]"
          :key="t.id"
          type="button"
          class="min-h-[34px] rounded-xl font-medium transition-colors"
          :class="
            playMenuTab === t.id
              ? 'bg-theme-accent-deep text-theme-on-accent'
              : 'text-theme-accent-deep hover:bg-theme-tint-hover'
          "
          @click="playMenuTab = t.id as PlayMenuTab"
        >
          {{ t.label }}
        </button>
      </nav>

      <p
        v-if="menuFeedback"
        class="mx-4 mt-3 rounded-xl border border-[#C6D8CA] bg-[#EDF4EE] px-3 py-2 text-xs text-[#2E5138]"
      >
        {{ menuFeedback }}
      </p>

      <div class="flex-1 space-y-5 overflow-y-auto px-4 pb-8 pt-4">
        <!-- Tab 1: API / Preset / Mask / Anti-Leak / Edit World -->
        <template v-if="playMenuTab === 'core'">
          <!-- Quick Actions: Edit World & Anti-Leak -->
          <div class="space-y-2.5">
            <button
              type="button"
              class="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-tint text-xs font-semibold text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="showPlayMenu = false; emit('edit-world')"
            >
              <Edit3 :size="14" />
              <span>打开完整世界编辑器</span>
            </button>

            <div class="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2">
              <div class="flex items-center gap-2">
                <ShieldCheck :size="15" class="shrink-0 text-theme-accent-deep" />
                <div>
                  <p class="text-xs font-medium text-theme-ink">防套取设定保护（P7）</p>
                  <p class="text-[11px] text-theme-ink-muted">拒绝输出设定与世界书内容</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="world.antiLeak !== false"
                class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors"
                :class="world.antiLeak !== false ? 'bg-theme-accent' : 'bg-theme-border'"
                @click="emit('update-world-selection', { antiLeak: world.antiLeak === false })"
              >
                <span
                  class="pointer-events-none inline-block h-5 w-5 rounded-full bg-theme-bg shadow-xs transition-transform"
                  :class="world.antiLeak !== false ? 'translate-x-5' : 'translate-x-0'"
                />
              </button>
            </div>
          </div>

          <!-- API Selection -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-theme-accent-deep">API 方案</span>
              <button
                type="button"
                class="flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] text-theme-accent-deep"
                @click="showAddApiForm = !showAddApiForm"
              >
                <Plus :size="12" />
                <span>{{ showAddApiForm ? '收起' : '添加 API' }}</span>
              </button>
            </div>

            <div class="space-y-1.5">
              <button
                type="button"
                class="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs"
                :class="
                  !world.selectedApiId
                    ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                    : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'
                "
                @click="emit('update-world-selection', { selectedApiId: '' })"
              >
                <span class="truncate">
                  跟随小手机当前激活 API{{ activeChatApiProfile ? `（${activeChatApiProfile.name || activeChatApiProfile.model}）` : '' }}
                </span>
                <Check v-if="!world.selectedApiId" :size="13" class="shrink-0 text-theme-accent-deep" />
              </button>

              <button
                v-for="api in chatApiProfiles"
                :key="api.id"
                type="button"
                class="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs"
                :class="
                  world.selectedApiId === api.id
                    ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                    : 'border-theme-border bg-theme-surface-soft text-theme-ink'
                "
                @click="emit('update-world-selection', { selectedApiId: api.id })"
              >
                <span class="truncate font-medium">
                  {{ api.name || '未命名 API' }}{{ api.model ? ` · ${api.model}` : '' }}
                </span>
                <Check v-if="world.selectedApiId === api.id" :size="13" class="shrink-0 text-theme-accent-deep" />
              </button>
            </div>

            <div v-if="showAddApiForm" class="space-y-1.5 rounded-xl border border-theme-border bg-theme-surface-soft p-2.5">
              <input v-model="newApiName" type="text" placeholder="方案名称..." class="min-h-[34px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs focus:outline-none" />
              <input v-model="newApiUrl" type="url" placeholder="API 地址..." class="min-h-[34px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs focus:outline-none" />
              <input v-model="newApiKey" type="password" placeholder="API Key..." class="min-h-[34px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs focus:outline-none" />
              <input v-model="newApiModel" type="text" placeholder="模型名称..." class="min-h-[34px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs focus:outline-none" />
              <button type="button" class="min-h-[34px] w-full rounded-lg bg-theme-accent-deep text-xs font-medium text-theme-on-accent" @click="handleAddSharedApi">
                保存并使用
              </button>
            </div>
          </div>

          <!-- Preset Selection -->
          <div class="space-y-2 border-t border-theme-border pt-4">
            <input ref="presetFileInput" type="file" accept=".json" class="hidden" @change="handleImportSharedPresetFile" />
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-theme-accent-deep">提示词预设</span>
              <div class="flex items-center gap-1">
                <button type="button" class="flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] text-theme-accent-deep" @click="presetFileInput?.click()">
                  <FileUp :size="12" />
                  <span>导入</span>
                </button>
                <button type="button" class="flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] text-theme-accent-deep" @click="showAddPresetForm = !showAddPresetForm">
                  <Plus :size="12" />
                  <span>添加</span>
                </button>
              </div>
            </div>

            <div class="space-y-1.5">
              <button
                type="button"
                class="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs"
                :class="!world.selectedPresetId ? 'border-theme-accent-deep bg-theme-tint text-theme-ink' : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'"
                @click="emit('update-world-selection', { selectedPresetId: '' })"
              >
                <span>暂不附加预设（仅使用卡片设定）</span>
                <Check v-if="!world.selectedPresetId" :size="13" class="shrink-0 text-theme-accent-deep" />
              </button>
              <button
                v-for="preset in presets"
                :key="preset.id"
                type="button"
                class="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs"
                :class="world.selectedPresetId === preset.id ? 'border-theme-accent-deep bg-theme-tint text-theme-ink' : 'border-theme-border bg-theme-surface-soft text-theme-ink'"
                @click="emit('update-world-selection', { selectedPresetId: preset.id })"
              >
                <span class="truncate font-medium">{{ preset.name || '未命名预设' }}</span>
                <Check v-if="world.selectedPresetId === preset.id" :size="13" class="shrink-0 text-theme-accent-deep" />
              </button>
            </div>

            <p v-if="presetNotice" class="text-[11px] text-theme-accent-deep">{{ presetNotice }}</p>
            <div v-if="showAddPresetForm" class="space-y-1.5 rounded-xl border border-theme-border bg-theme-surface-soft p-2.5">
              <input v-model="newPresetName" type="text" placeholder="预设名称..." class="min-h-[34px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs focus:outline-none" />
              <textarea v-model="newPresetContent" rows="2" placeholder="系统提示词..." class="w-full rounded-lg border border-theme-border bg-theme-bg p-2 text-xs focus:outline-none" />
              <button type="button" class="min-h-[34px] w-full rounded-lg bg-theme-accent-deep text-xs font-medium text-theme-on-accent" @click="handleAddSharedPreset">
                保存并使用
              </button>
            </div>
          </div>

          <!-- Mask Selection -->
          <div class="space-y-2 border-t border-theme-border pt-4">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-theme-accent-deep">玩家面具（P5）</span>
              <button type="button" class="flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] text-theme-accent-deep" @click="showAddMaskForm = !showAddMaskForm">
                <Plus :size="12" />
                <span>添加面具</span>
              </button>
            </div>

            <div class="space-y-1.5">
              <button
                type="button"
                class="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs"
                :class="!world.selectedMaskId ? 'border-theme-accent-deep bg-theme-tint text-theme-ink' : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'"
                @click="emit('update-world-selection', { selectedMaskId: '' })"
              >
                <span>{{ world.defaultPlayerCognition?.trim() ? '不使用面具（沿用卡内默认认知）' : '不使用面具' }}</span>
                <Check v-if="!world.selectedMaskId" :size="13" class="shrink-0 text-theme-accent-deep" />
              </button>
              <p
                v-if="!world.selectedMaskId && world.defaultPlayerCognition?.trim()"
                class="rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2 text-[11px] leading-relaxed text-theme-ink-muted"
              >
                当前默认玩家认知：{{ world.defaultPlayerCognition.trim() }}
              </p>
              <button
                v-for="mask in userMasks"
                :key="mask.id"
                type="button"
                class="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs"
                :class="world.selectedMaskId === mask.id ? 'border-theme-accent-deep bg-theme-tint text-theme-ink' : 'border-theme-border bg-theme-surface-soft text-theme-ink'"
                @click="emit('update-world-selection', { selectedMaskId: mask.id })"
              >
                <span class="truncate font-medium">{{ mask.name }}{{ mask.identity ? ` · ${mask.identity}` : '' }}</span>
                <Check v-if="world.selectedMaskId === mask.id" :size="13" class="shrink-0 text-theme-accent-deep" />
              </button>
            </div>

            <div v-if="showAddMaskForm" class="space-y-1.5 rounded-xl border border-theme-border bg-theme-surface-soft p-2.5">
              <input v-model="newMaskName" type="text" placeholder="面具名称..." class="min-h-[34px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs focus:outline-none" />
              <input v-model="newMaskIdentity" type="text" placeholder="身份标签..." class="min-h-[34px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs focus:outline-none" />
              <textarea v-model="newMaskBackground" rows="2" placeholder="面具背景设定..." class="w-full rounded-lg border border-theme-border bg-theme-bg p-2 text-xs focus:outline-none" />
              <button type="button" class="min-h-[34px] w-full rounded-lg bg-theme-accent-deep text-xs font-medium text-theme-on-accent" @click="handleAddSharedMask">
                保存并使用
              </button>
            </div>
          </div>

          <!-- Card-scoped Regex -->
          <div v-if="world.regexScripts && world.regexScripts.length > 0" class="space-y-2 border-t border-theme-border pt-4">
            <p class="text-xs font-semibold text-theme-accent-deep">卡内独立正则</p>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="(rx, rIdx) in world.regexScripts"
                :key="rx.id || `rx_${rIdx}`"
                type="button"
                class="min-h-[30px] rounded-lg border px-2.5 text-xs font-medium"
                :class="!rx.disabled ? 'border-theme-accent-deep bg-theme-tint text-theme-accent-deep' : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'"
                @click="toggleCardRegexScript(rIdx)"
              >
                {{ rx.scriptName || `正则 ${rIdx + 1}` }}
              </button>
            </div>
          </div>
        </template>

        <!-- Tab 2: Dual-Layer WorldBook (Built-in + Branch Extra Mounts) -->
        <template v-else-if="playMenuTab === 'worldbooks'">
          <div class="rounded-2xl border border-theme-border bg-theme-surface-soft p-3.5">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-ink">
              <BookOpen :size="14" class="text-theme-accent-deep" />
              <span>卡内自带世界书（随卡生效）</span>
            </div>
            <p class="mt-1 text-xs text-theme-ink-muted tabular-nums">
              {{ world.worldBook?.name || '卡内设定' }} · 共 {{ world.worldBook?.entries?.length ?? 0 }} 条目
            </p>
          </div>

          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div>
                <p class="text-xs font-semibold text-theme-accent-deep">
                  本分支额外挂载公共世界书（多选）
                </p>
                <p class="text-[11px] text-theme-ink-muted">
                  当前已挂载 {{ activeExtraWorldBookIds.length }} 本，可随时勾选增减。
                </p>
              </div>
              <button
                type="button"
                class="shrink-0 rounded-lg border border-theme-border bg-theme-tint px-2.5 py-1.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="syncExtraBooksToWorldDefault"
              >
                同步到卡片默认
              </button>
            </div>

            <div
              v-if="worldBooks.length === 0"
              class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-6 text-center text-xs text-theme-ink-muted"
            >
              公共世界书库暂无世界书，请先到小手机「世界书」创建或导入（支持 .json / .txt）。
            </div>

            <div v-else class="space-y-1.5">
              <label
                v-for="wb in worldBooks"
                :key="wb.id"
                class="flex min-h-[42px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors"
                :class="
                  activeExtraWorldBookIds.includes(wb.id)
                    ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                    : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'
                "
              >
                <span class="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    :checked="activeExtraWorldBookIds.includes(wb.id)"
                    class="h-4 w-4 rounded border-theme-border accent-theme-accent-deep"
                    @change="toggleBranchExtraWorldBook(wb.id)"
                  />
                  <span class="truncate font-medium">{{ wb.name || '未命名世界书' }}</span>
                </span>
                <span class="shrink-0 text-[11px] tabular-nums opacity-75">
                  {{ wb.entries.length }} 条
                </span>
              </label>
            </div>
          </div>
        </template>

        <!-- Tab 3: $ Directive Guide + Branch User Extra Prompt (P0+) -->
        <template v-else-if="playMenuTab === 'directive'">
          <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft p-3.5 text-xs">
            <p class="font-semibold text-theme-accent-deep">$ 即时指令用法（P0）</p>
            <p class="leading-relaxed text-theme-ink-muted">
              在聊天输入内容中附带 <code class="font-mono font-semibold text-theme-ink">$指令内容</code>（例如 <code class="font-mono">$切换夜景</code> 或 <code class="font-mono">$状态</code>），系统会自动将其归入最高优先级 P0 层，在不推翻角色核心人设的前提下即时控制剧情走向或生成交互面板。
            </p>
          </div>

          <div v-if="commandPanels.length > 0" class="space-y-2">
            <p class="text-xs font-semibold text-theme-accent-deep">
              本卡预设 $指令（点击快速触发）
            </p>
            <div class="space-y-1.5">
              <button
                v-for="cmd in commandPanels"
                :key="cmd.id"
                type="button"
                class="flex w-full items-start justify-between gap-2 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2 text-left text-xs transition-colors hover:bg-theme-tint-hover"
                @click="showPlayMenu = false; triggerCommandShortcut(cmd.command)"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span class="font-mono font-semibold text-theme-accent-deep">{{ cmd.command }}</span>
                    <span v-if="cmd.timePause" class="text-[10px] text-theme-ink-muted">· 时间静止</span>
                  </div>
                  <p v-if="cmd.description" class="mt-0.5 text-[11px] text-theme-ink-muted">
                    {{ cmd.description }}
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-semibold text-theme-accent-deep">
              会话级追加指令（P0+ · 仅当前分支长期生效）
            </label>
            <textarea
              :value="activeBranch?.userExtraPrompt || ''"
              rows="6"
              placeholder="例如：希望本分支偏重轻松日常互动，减少刀片；或补充当前阶段自定义约定..."
              class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              @input="activeBranch.userExtraPrompt = ($event.target as HTMLTextAreaElement).value; syncBranches()"
            />
          </div>
        </template>

        <!-- Tab 4: Memory Zone (P6) -->
        <template v-else>
          <div class="space-y-4">
            <div class="space-y-1.5">
              <label class="block text-xs font-semibold text-theme-accent-deep">
                记忆维护规则
              </label>
              <textarea
                :value="activeBranch?.memory?.rules ?? DEFAULT_SIMULATOR_MEMORY_RULES"
                rows="3"
                class="w-full rounded-xl border border-theme-border bg-theme-surface-soft p-2.5 text-xs leading-relaxed text-theme-ink focus:outline-none"
                @input="ensureBranchMemory().rules = ($event.target as HTMLTextAreaElement).value; syncBranches()"
              />
            </div>

            <!-- Key Nodes -->
            <div class="space-y-2">
              <p class="text-xs font-semibold text-theme-accent-deep">
                重要节点（{{ activeBranch?.memory?.keyNodes?.length ?? 0 }}）
              </p>
              <div class="flex gap-2">
                <input
                  v-model="newKeyNodeInput"
                  type="text"
                  placeholder="手动添加关键节点..."
                  class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs focus:outline-none"
                  @keydown.enter.prevent="addManualKeyNode"
                />
                <button
                  type="button"
                  class="min-h-[36px] shrink-0 rounded-xl bg-theme-accent-deep px-3 text-xs font-medium text-theme-on-accent"
                  @click="addManualKeyNode"
                >
                  添加
                </button>
              </div>
              <div class="space-y-1.5">
                <div
                  v-for="(node, idx) in activeBranch?.memory?.keyNodes ?? []"
                  :key="`kn_${idx}`"
                  class="flex items-start justify-between gap-2 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2 text-xs"
                >
                  <span class="leading-relaxed">★ {{ node }}</span>
                  <button type="button" class="shrink-0 text-theme-ink-muted hover:text-[#A44A42]" @click="removeKeyNode(idx)">
                    <Trash2 :size="13" />
                  </button>
                </div>
              </div>
            </div>

            <!-- Short Term Memory -->
            <div class="space-y-2 border-t border-theme-border pt-3">
              <div class="flex items-center justify-between gap-2">
                <p class="text-xs font-semibold text-theme-accent-deep tabular-nums">
                  短期记忆（{{ activeBranch?.memory?.shortTerm?.length ?? 0 }}/10）
                </p>
                <button
                  v-if="(activeBranch?.memory?.shortTerm?.length ?? 0) > 0"
                  type="button"
                  class="flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep"
                  @click="archiveShortToLongManually"
                >
                  <Archive :size="12" />
                  <span>归档到长期记忆</span>
                </button>
              </div>
              <div class="flex gap-2">
                <input
                  v-model="newShortMemInput"
                  type="text"
                  placeholder="手动补录一条短期记忆..."
                  class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs focus:outline-none"
                  @keydown.enter.prevent="addManualShortMem"
                />
                <button
                  type="button"
                  class="min-h-[36px] shrink-0 rounded-xl bg-theme-accent-deep px-3 text-xs font-medium text-theme-on-accent"
                  @click="addManualShortMem"
                >
                  添加
                </button>
              </div>
              <div class="space-y-1.5">
                <div
                  v-for="(sm, idx) in activeBranch?.memory?.shortTerm ?? []"
                  :key="`sm_${idx}`"
                  class="flex items-start justify-between gap-2 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2 text-xs"
                >
                  <span class="leading-relaxed">· {{ sm }}</span>
                  <button type="button" class="shrink-0 text-theme-ink-muted hover:text-[#A44A42]" @click="removeShortMem(idx)">
                    <Trash2 :size="13" />
                  </button>
                </div>
              </div>
            </div>

            <!-- Long Term Memory -->
            <div class="space-y-2 border-t border-theme-border pt-3">
              <p class="text-xs font-semibold text-theme-accent-deep tabular-nums">
                长期记忆归档卷（{{ activeBranch?.memory?.longTerm?.length ?? 0 }}）
              </p>
              <div
                v-if="!(activeBranch?.memory?.longTerm?.length)"
                class="rounded-xl border border-dashed border-theme-border bg-theme-surface-soft px-3 py-4 text-center text-xs text-theme-ink-muted"
              >
                短期记忆满 10 条后会自动凝练归档为一卷长期记忆。
              </div>
              <div v-else class="space-y-2">
                <div
                  v-for="(vol, idx) in activeBranch?.memory?.longTerm ?? []"
                  :key="`lt_${idx}`"
                  class="rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-xs"
                >
                  <div class="flex items-center justify-between">
                    <span class="font-semibold text-theme-accent-deep">第 {{ vol.vol }} 卷</span>
                    <button type="button" class="text-theme-ink-muted hover:text-[#A44A42]" @click="removeLongTermVol(idx)">
                      <Trash2 :size="13" />
                    </button>
                  </div>
                  <p class="mt-1 whitespace-pre-wrap leading-relaxed text-theme-ink-muted">
                    {{ vol.summary }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>

    <!-- Turn Edit Modal -->
    <div
      v-if="editingTurn"
      class="absolute inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      @click.self="editingTurn = null"
    >
      <div class="w-full max-w-sm rounded-2xl border border-theme-border bg-theme-bg p-4 text-theme-ink shadow-xl">
        <div class="flex items-center justify-between border-b border-theme-border pb-2.5">
          <h2 class="text-sm font-semibold">编辑消息内容</h2>
          <button type="button" class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted" @click="editingTurn = null">
            <X :size="15" />
          </button>
        </div>
        <textarea
          v-model="editTurnDraft"
          rows="8"
          class="mt-3 w-full rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-xs leading-relaxed text-theme-ink focus:border-theme-accent focus:outline-none"
        />
        <div class="mt-3 flex justify-end gap-2">
          <button
            type="button"
            class="min-h-[36px] rounded-xl border border-theme-border px-3.5 text-xs font-medium text-theme-ink"
            @click="editingTurn = null"
          >
            取消
          </button>
          <button
            type="button"
            class="min-h-[36px] rounded-xl bg-theme-accent-deep px-4 text-xs font-semibold text-theme-on-accent"
            @click="saveEditedTurn"
          >
            保存修改
          </button>
        </div>
      </div>
    </div>

    <!-- Save Archive / Branch Switcher Modal -->
    <div
      v-if="showBranchModal"
      class="absolute inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      @click.self="showBranchModal = false"
    >
      <div
        role="dialog"
        aria-label="存档与分支"
        class="flex max-h-[82%] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-theme-border bg-theme-bg p-4 text-theme-ink shadow-xl"
      >
        <input
          ref="branchFileInput"
          type="file"
          accept=".json"
          class="hidden"
          @change="handleImportBranchFile"
        />

        <div class="flex shrink-0 items-center justify-between border-b border-theme-border pb-2.5">
          <h2 class="text-sm font-semibold">存档与分支</h2>
          <button
            type="button"
            aria-label="关闭"
            class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
            @click="showBranchModal = false"
          >
            <X :size="15" />
          </button>
        </div>

        <p
          v-if="branchNotice"
          class="mt-2.5 shrink-0 rounded-xl border border-[#C6D8CA] bg-[#EDF4EE] px-2.5 py-1.5 text-[11px] text-[#2E5138]"
        >
          {{ branchNotice }}
        </p>
        <p
          v-if="branchError"
          class="mt-2.5 shrink-0 rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-2.5 py-1.5 text-[11px] text-[#A44A42]"
        >
          {{ branchError }}
        </p>

        <div class="mt-3 flex-1 space-y-2.5 overflow-y-auto">
          <div
            v-for="branch in branches"
            :key="branch.id"
            class="rounded-xl border p-2.5"
            :class="
              branch.id === activeBranchId
                ? 'border-theme-accent-deep bg-theme-tint/70'
                : 'border-theme-border bg-theme-surface-soft'
            "
          >
            <div class="flex items-center justify-between gap-2">
              <div v-if="renamingBranchId === branch.id" class="flex min-w-0 flex-1 items-center gap-1.5">
                <input
                  v-model="renameBranchInput"
                  type="text"
                  class="min-h-[28px] min-w-0 flex-1 rounded-lg border border-theme-border bg-theme-bg px-2 text-xs focus:outline-none"
                  @keydown.enter.prevent="commitRenameBranch(branch.id)"
                />
                <button
                  type="button"
                  class="min-h-[28px] rounded-lg bg-theme-accent-deep px-2 text-[11px] text-theme-on-accent"
                  @click="commitRenameBranch(branch.id)"
                >
                  保存
                </button>
              </div>
              <div v-else class="flex min-w-0 items-center gap-1.5">
                <span class="truncate text-xs font-semibold text-theme-ink">
                  {{ branch.name }}
                </span>
                <span
                  v-if="branch.id === activeBranchId"
                  class="shrink-0 rounded-md bg-theme-accent-deep px-1.5 py-0.5 text-[10px] text-theme-on-accent"
                >
                  当前
                </span>
              </div>
              <span class="shrink-0 text-[11px] text-theme-ink-muted tabular-nums">
                {{ branch.turns.length }} 条
              </span>
            </div>

            <div class="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                class="flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="loadBranch(branch.id)"
              >
                <FolderOpen :size="12" />
                <span>读取</span>
              </button>

              <button
                type="button"
                class="flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="exportBranch(branch)"
              >
                <Download :size="12" />
                <span>导出</span>
              </button>

              <button
                type="button"
                aria-label="重命名分支"
                class="flex min-h-[30px] items-center justify-center rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] text-theme-ink-muted hover:bg-theme-tint-hover"
                @click="startRenameBranch(branch)"
              >
                <Edit3 :size="12" />
              </button>

              <template v-if="branches.length > 1">
                <button
                  v-if="deletingBranchId !== branch.id"
                  type="button"
                  aria-label="删除分支"
                  class="flex min-h-[30px] items-center justify-center rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] text-[#A44A42] hover:bg-[#FAF0EE]"
                  @click="deletingBranchId = branch.id"
                >
                  <Trash2 :size="12" />
                </button>
                <button
                  v-else
                  type="button"
                  class="min-h-[30px] whitespace-nowrap rounded-lg bg-[#A44A42] px-2 text-[11px] font-medium text-white"
                  @click="deleteBranch(branch.id)"
                >
                  确认删
                </button>
              </template>
            </div>
          </div>
        </div>

        <div class="mt-3 grid shrink-0 grid-cols-2 gap-2 border-t border-theme-border pt-3">
          <button
            type="button"
            class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="branchFileInput?.click()"
          >
            <Upload :size="12" />
            <span>导入分支</span>
          </button>

          <button
            type="button"
            class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-theme-accent-deep px-2 text-[11px] font-medium text-theme-on-accent"
            @click="duplicateCurrentBranch"
          >
            <Plus :size="12" />
            <span>开辟新分支</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
