<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  FileUp,
  ImagePlus,
  Package,
  Plus,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-vue-next';
import { createId, useAppStore } from '../composables/useAppStore';
import type {
  SimulatorCommandPreset,
  SimulatorInventoryItem,
  SimulatorStatusItem,
  SimulatorWorldData,
  SimulatorWorldNpc,
  StRegexScript,
  WorldBookEntry,
} from '../types/models';
import { importSillyTavernWorldBookFile } from '../utils/characterCardIO';
import {
  estimateApproximateTokens,
  MUFY_CHARACTER_TEMPLATES,
  MUFY_DEFAULT_COMMANDS,
  MUFY_HTML_PANEL_TEMPLATES,
  MUFY_OPENING_SNIPPETS,
  MUFY_PLOT_TEMPLATES,
  MUFY_PRESET_REGEX_SCRIPTS,
} from '../utils/mufySimulatorTemplates';
import { parseRegexImportJson } from '../utils/sillyTavernEngine';

export type { SimulatorStatusItem, SimulatorWorldData, SimulatorWorldNpc };

type EditorSectionId =
  | 'basic'
  | 'characters'
  | 'opening'
  | 'status'
  | 'inventory'
  | 'instruction'
  | 'worldbook'
  | 'rules';

const props = defineProps<{
  initialWorld: SimulatorWorldData;
}>();

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'save', world: SimulatorWorldData): void;
}>();

const { worldBooks, globalRegexRules } = useAppStore();

function cloneRegexScript(script: StRegexScript): StRegexScript {
  return {
    ...script,
    trimStrings: Array.isArray(script.trimStrings) ? [...script.trimStrings] : [],
    placement: Array.isArray(script.placement) ? [...script.placement] : [2],
  };
}

function cloneWorld(source: SimulatorWorldData): SimulatorWorldData {
  return {
    id: source.id,
    name: source.name,
    summary: source.summary,
    authorNote: source.authorNote || '',
    defaultPlayerCognition: source.defaultPlayerCognition || '',
    ageRating: source.ageRating === '18+' ? '18+' : 'all',
    styleOutputNote: source.styleOutputNote || '',
    cover: source.cover,
    tags: [...source.tags],
    characters: source.characters.map((c) => ({ ...c })),
    openingSetting: source.openingSetting,
    alternateGreetings: Array.isArray(source.alternateGreetings)
      ? [...source.alternateGreetings]
      : [],
    activeGreetingIndex: typeof source.activeGreetingIndex === 'number' ? source.activeGreetingIndex : 0,
    statusBars: source.statusBars.map((s) => ({ ...s })),
    commandPanels: Array.isArray(source.commandPanels)
      ? source.commandPanels.map((p) => ({ ...p }))
      : [],
    inventoryItems: Array.isArray(source.inventoryItems)
      ? source.inventoryItems.map((i) => ({ ...i }))
      : [],
    systemInstruction: source.systemInstruction,
    worldBook: {
      id: source.worldBook.id,
      name: source.worldBook.name,
      description: source.worldBook.description,
      isGlobal: source.worldBook.isGlobal,
      tags: [...source.worldBook.tags],
      entries: source.worldBook.entries.map((entry) => ({
        ...entry,
        keys: [...entry.keys],
        secondaryKeys: [...entry.secondaryKeys],
      })),
      updatedAt: source.worldBook.updatedAt,
    },
    extraWorldBookIds: Array.isArray(source.extraWorldBookIds)
      ? [...source.extraWorldBookIds]
      : [],
    regexScripts: Array.isArray(source.regexScripts)
      ? source.regexScripts.map(cloneRegexScript)
      : [],
    winLossRules: source.winLossRules,
    antiLeak: source.antiLeak !== false,
    ...(source.displaySettings ? { displaySettings: { ...source.displaySettings } } : {}),
    ...(typeof source.customCss === 'string' && source.customCss ? { customCss: source.customCss } : {}),
    selectedApiId: source.selectedApiId || '',
    selectedPresetId: source.selectedPresetId || '',
    selectedMaskId: source.selectedMaskId || '',
    ...(source.sourceCard ? { sourceCard: JSON.parse(JSON.stringify(source.sourceCard)) } : {}),
  };
}

const draft = ref<SimulatorWorldData>(cloneWorld(props.initialWorld));
const activeSection = ref<EditorSectionId>('basic');
const newTagInput = ref('');
const tagErrorMsg = ref('');
const newWbTagInput = ref('');
const wbKeyInputs = ref<Record<string, string>>({});
const wbSecondaryInputs = ref<Record<string, string>>({});
const wbImportError = ref('');
const wbImportNotice = ref('');
const coverFileInput = ref<HTMLInputElement | null>(null);
const wbFileInput = ref<HTMLInputElement | null>(null);
const regexFileInput = ref<HTMLInputElement | null>(null);
const codeSnippetFileInput = ref<HTMLInputElement | null>(null);
const codeSnippetTarget = ref<'opening' | string>('opening');
const regexImportNotice = ref('');
const regexImportError = ref('');
const codeSnippetNotice = ref('');
const expandedCommandTemplates = ref<Record<string, boolean>>({});
const editingRegexIds = ref<Record<string, boolean>>({});

const SECTIONS: { id: EditorSectionId; label: string; secondary?: boolean }[] = [
  { id: 'basic', label: '基本信息' },
  { id: 'characters', label: '角色' },
  { id: 'opening', label: '开局设定' },
  { id: 'status', label: '状态与指令' },
  { id: 'inventory', label: '物品栏' },
  { id: 'instruction', label: '文风与情节' },
  { id: 'worldbook', label: '资料库/世界书' },
  { id: 'rules', label: '输赢规则', secondary: true },
];

// Mufy 5000-Token Budget Estimation
const estimatedCoreAndWorldTokens = computed(() => {
  const parts = [
    draft.value.name,
    draft.value.summary,
    draft.value.defaultPlayerCognition || '',
    draft.value.styleOutputNote || '',
    draft.value.systemInstruction,
    draft.value.winLossRules,
    ...draft.value.characters.map((c) => `${c.name}\n${c.description}`),
    ...draft.value.worldBook.entries
      .filter((e) => e.enabled)
      .map((e) => `${e.title}\n${e.content}`),
  ];
  return estimateApproximateTokens(parts.join('\n'));
});

function createUid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyWorldBookEntry(): WorldBookEntry {
  return {
    id: createId('entry'),
    title: '',
    keys: [],
    secondaryKeys: [],
    triggerMode: 'selective',
    position: 'before_char',
    depth: 4,
    order: 100,
    enabled: true,
    content: '',
  };
}

function handleCoverFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      draft.value.cover = reader.result;
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function addTag() {
  tagErrorMsg.value = '';
  const value = newTagInput.value.trim();
  if (!value) return;
  if (/[\/／,，、。!！?？;；]/.test(value)) {
    tagErrorMsg.value = '标签中建议不要包含斜杠或标点符号，以免影响筛选匹配';
  }
  if (draft.value.tags.length >= 6) {
    tagErrorMsg.value = 'Mufy 规范建议最多保留 6 个核心标签';
    return;
  }
  if (!draft.value.tags.includes(value)) {
    draft.value.tags.push(value);
  }
  newTagInput.value = '';
}

function removeTag(tag: string) {
  tagErrorMsg.value = '';
  draft.value.tags = draft.value.tags.filter((t) => t !== tag);
}

// ==========================================
// 角色 & Mufy 角色骨架插入
// ==========================================
function addCharacter() {
  draft.value.characters.push({
    id: createUid('npc'),
    name: '',
    description: '',
  });
}

function removeCharacter(id: string) {
  draft.value.characters = draft.value.characters.filter((c) => c.id !== id);
}

function appendCharacterTemplate(npc: SimulatorWorldNpc, templateContent: string) {
  const cur = npc.description.trim();
  npc.description = cur ? `${cur}\n\n${templateContent}` : templateContent;
}

// ==========================================
// 开局语法 & HTML 模板快捷插入
// ==========================================
function appendToOpening(snippet: string) {
  const cur = draft.value.openingSetting.trim();
  draft.value.openingSetting = cur ? `${cur}\n\n${snippet}` : snippet;
}

function addAlternateGreeting() {
  if (!Array.isArray(draft.value.alternateGreetings)) {
    draft.value.alternateGreetings = [];
  }
  draft.value.alternateGreetings.push('');
}

function removeAlternateGreeting(idx: number) {
  if (!Array.isArray(draft.value.alternateGreetings)) return;
  draft.value.alternateGreetings.splice(idx, 1);
  if ((draft.value.activeGreetingIndex ?? 0) > draft.value.alternateGreetings.length) {
    draft.value.activeGreetingIndex = 0;
  }
}

// ==========================================
// 状态栏 & $指令面板
// ==========================================
function addStatusItem() {
  draft.value.statusBars.push({
    id: createUid('stat'),
    label: '',
    value: '',
  });
}

function removeStatusItem(id: string) {
  draft.value.statusBars = draft.value.statusBars.filter((s) => s.id !== id);
}

function ensureCommandPanels(): SimulatorCommandPreset[] {
  if (!Array.isArray(draft.value.commandPanels)) {
    draft.value.commandPanels = [];
  }
  return draft.value.commandPanels;
}

function addEmptyCommandPanel() {
  const list = ensureCommandPanels();
  const id = createUid('cmd');
  list.push({
    id,
    command: '$新指令',
    description: '',
    timePause: false,
    outputTemplate: '',
  });
  expandedCommandTemplates.value[id] = true;
}

function addDefaultCommandPreset(preset: Omit<SimulatorCommandPreset, 'id'>) {
  const list = ensureCommandPanels();
  const exists = list.some(
    (c) => c.command.trim().toLowerCase() === preset.command.trim().toLowerCase()
  );
  if (exists) return;
  list.push({
    id: createUid('cmd'),
    ...preset,
  });
}

function removeCommandPanel(id: string) {
  draft.value.commandPanels = ensureCommandPanels().filter((c) => c.id !== id);
}

function applyHtmlTemplateToCommand(cmd: SimulatorCommandPreset, htmlTpl: string) {
  cmd.outputTemplate = htmlTpl;
  expandedCommandTemplates.value[cmd.id] = true;
}

// ==========================================
// 物品栏管理
// ==========================================
function ensureInventoryItems(): SimulatorInventoryItem[] {
  if (!Array.isArray(draft.value.inventoryItems)) {
    draft.value.inventoryItems = [];
  }
  return draft.value.inventoryItems;
}

function addInventoryItem() {
  ensureInventoryItems().push({
    id: createUid('item'),
    name: '',
    category: '信物',
    description: '',
    unlockDescription: '',
    unlockType: 'initial',
    unlockRound: 3,
    unlockCondition: '',
  });
}

function removeInventoryItem(id: string) {
  draft.value.inventoryItems = ensureInventoryItems().filter((i) => i.id !== id);
}

// ==========================================
// 文风 / 情节指令 / 正则管理
// ==========================================
function appendStyleTemplate(snippet: string) {
  const cur = (draft.value.styleOutputNote || '').trim();
  draft.value.styleOutputNote = cur ? `${cur}\n\n${snippet}` : snippet;
}

function appendPlotTemplate(snippet: string) {
  const cur = draft.value.systemInstruction.trim();
  draft.value.systemInstruction = cur ? `${cur}\n\n${snippet}` : snippet;
}

function ensureRegexList(): StRegexScript[] {
  if (!Array.isArray(draft.value.regexScripts)) {
    draft.value.regexScripts = [];
  }
  return draft.value.regexScripts;
}

function addCustomRegexScript() {
  const list = ensureRegexList();
  const id = createUid('rx');
  list.push({
    id,
    scriptName: '自定义美化规则',
    findRegex: '',
    replaceString: '',
    trimStrings: [],
    placement: [2],
    disabled: false,
    markdownOnly: false,
    promptOnly: false,
    runOnEdit: false,
    substituteRegex: 0,
  });
  editingRegexIds.value[id] = true;
}

function addMufyRegexPresets() {
  const list = ensureRegexList();
  for (const preset of MUFY_PRESET_REGEX_SCRIPTS) {
    if (!list.some((r) => r.scriptName === preset.scriptName)) {
      list.push({
        id: createUid('rx'),
        ...preset,
        trimStrings: [...preset.trimStrings],
        placement: [...preset.placement],
      });
    }
  }
}

function toggleRegexScript(idx: number) {
  const list = draft.value.regexScripts;
  if (!list || !list[idx]) return;
  list[idx].disabled = !list[idx].disabled;
}

function removeRegexScript(idx: number) {
  if (!Array.isArray(draft.value.regexScripts)) return;
  draft.value.regexScripts.splice(idx, 1);
}

async function handleImportRegexFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  regexImportNotice.value = '';
  regexImportError.value = '';
  if (!file) return;

  try {
    const rawText = await file.text();
    const parsedJson = JSON.parse(rawText) as Record<string, any> | unknown[];
    let rawScriptsInput = rawText;
    if (parsedJson && !Array.isArray(parsedJson) && typeof parsedJson === 'object') {
      const cardExt =
        (parsedJson.data &&
          typeof parsedJson.data === 'object' &&
          parsedJson.data.extensions?.regex_scripts) ||
        parsedJson.extensions?.regex_scripts;
      if (Array.isArray(cardExt)) {
        rawScriptsInput = JSON.stringify(cardExt);
      }
    }

    const imported = parseRegexImportJson(rawScriptsInput);
    if (imported.length === 0) {
      throw new Error('文件中未找到有效的 findRegex 美化正则规则');
    }

    const list = ensureRegexList();
    for (const rule of imported) {
      list.push({
        id: createUid('rx'),
        scriptName: rule.scriptName,
        findRegex: rule.findRegex,
        replaceString: rule.replaceString,
        trimStrings: [...rule.trimStrings],
        placement: [...rule.placement],
        disabled: Boolean(rule.disabled),
        markdownOnly: Boolean(rule.markdownOnly),
        promptOnly: Boolean(rule.promptOnly),
        runOnEdit: Boolean(rule.runOnEdit),
        substituteRegex: rule.substituteRegex,
        minDepth: rule.minDepth ?? null,
        maxDepth: rule.maxDepth ?? null,
      });
    }
    regexImportNotice.value = `已导入 ${imported.length} 条卡内正则美化规则`;
  } catch (err) {
    regexImportError.value = err instanceof Error ? err.message : '导入正则 JSON 失败';
  } finally {
    input.value = '';
  }
}

function importFromPublicRegexWorkshop() {
  regexImportNotice.value = '';
  regexImportError.value = '';
  const list = ensureRegexList();
  let addedCount = 0;
  for (const rule of globalRegexRules.value) {
    if (!list.some((r) => r.scriptName === rule.scriptName && r.findRegex === rule.findRegex)) {
      list.push({
        id: createUid('rx'),
        scriptName: rule.scriptName,
        findRegex: rule.findRegex,
        replaceString: rule.replaceString,
        trimStrings: [...(rule.trimStrings ?? [])],
        placement: [...(rule.placement ?? [2])],
        disabled: Boolean(rule.disabled),
        markdownOnly: Boolean(rule.markdownOnly),
        promptOnly: Boolean(rule.promptOnly),
        runOnEdit: Boolean(rule.runOnEdit),
        substituteRegex: rule.substituteRegex ?? 0,
        minDepth: rule.minDepth ?? null,
        maxDepth: rule.maxDepth ?? null,
      });
      addedCount += 1;
    }
  }
  regexImportNotice.value =
    addedCount > 0 ? `已从「正则工坊」同步 ${addedCount} 条规则到当前世界卡` : '正则工坊规则已全部在当前卡片中';
}

function triggerCodeSnippetImport(target: 'opening' | string) {
  codeSnippetTarget.value = target;
  codeSnippetNotice.value = '';
  codeSnippetFileInput.value?.click();
}

async function handleImportCodeSnippetFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  try {
    const raw = (await file.text()).trim();
    if (!raw) return;
    const lower = file.name.toLowerCase();
    let formatted = raw;
    if (lower.endsWith('.css') && !/<style/i.test(raw)) {
      formatted = `\`\`\`html\n<style>\n${raw}\n</style>\n\`\`\``;
    } else if (lower.endsWith('.svg') && !/```svg/i.test(raw)) {
      formatted = `\`\`\`svg\n${raw}\n\`\`\``;
    } else if (lower.endsWith('.html') || lower.endsWith('.htm')) {
      if (!/```html/i.test(raw)) {
        formatted = `\`\`\`html\n${raw}\n\`\`\``;
      }
    }

    if (codeSnippetTarget.value === 'opening') {
      appendToOpening(formatted);
      codeSnippetNotice.value = `已将「${file.name}」代码美化插入默认开场白`;
    } else {
      const targetCmd = (draft.value.commandPanels || []).find(
        (c) => c.id === codeSnippetTarget.value
      );
      if (targetCmd) {
        targetCmd.outputTemplate = formatted;
        expandedCommandTemplates.value[targetCmd.id] = true;
      }
    }
  } finally {
    input.value = '';
  }
}

// ==========================================
// 世界书操作
// ==========================================
function addWorldBookTag() {
  const value = newWbTagInput.value.trim();
  if (!value) return;
  if (!draft.value.worldBook.tags.includes(value)) {
    draft.value.worldBook.tags.push(value);
  }
  newWbTagInput.value = '';
}

function removeWorldBookTag(tag: string) {
  draft.value.worldBook.tags = draft.value.worldBook.tags.filter((t) => t !== tag);
}

function addWorldBookEntry() {
  draft.value.worldBook.entries.push(createEmptyWorldBookEntry());
}

function removeWorldBookEntry(id: string) {
  draft.value.worldBook.entries = draft.value.worldBook.entries.filter((e) => e.id !== id);
}

function addEntryKey(entry: WorldBookEntry, type: 'keys' | 'secondaryKeys') {
  const map = type === 'keys' ? wbKeyInputs : wbSecondaryInputs;
  const raw = (map.value[entry.id] ?? '').trim();
  if (!raw) return;
  const parts = raw
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (!entry[type].includes(part)) {
      entry[type].push(part);
    }
  }
  map.value[entry.id] = '';
}

function removeEntryKey(entry: WorldBookEntry, type: 'keys' | 'secondaryKeys', key: string) {
  entry[type] = entry[type].filter((k) => k !== key);
}

function toggleExtraWorldBook(bookId: string) {
  if (!Array.isArray(draft.value.extraWorldBookIds)) {
    draft.value.extraWorldBookIds = [];
  }
  const idx = draft.value.extraWorldBookIds.indexOf(bookId);
  if (idx >= 0) {
    draft.value.extraWorldBookIds.splice(idx, 1);
  } else {
    draft.value.extraWorldBookIds.push(bookId);
  }
}

async function handleImportWorldBookFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  wbImportError.value = '';
  wbImportNotice.value = '';
  if (!file) return;

  try {
    const imported = await importSillyTavernWorldBookFile(file);
    if (!draft.value.worldBook.name.trim() && imported.name) {
      draft.value.worldBook.name = imported.name;
    }
    if (!draft.value.worldBook.description.trim() && imported.description) {
      draft.value.worldBook.description = imported.description;
    }
    for (const tag of imported.tags) {
      if (!draft.value.worldBook.tags.includes(tag)) {
        draft.value.worldBook.tags.push(tag);
      }
    }
    draft.value.worldBook.entries.push(...imported.entries);
    draft.value.worldBook.updatedAt = Date.now();
    wbImportNotice.value = `已导入 ${imported.entries.length} 条世界书条目（仅保存在当前世界卡内）`;
  } catch (err) {
    wbImportError.value = err instanceof Error ? err.message : '导入世界书失败';
  } finally {
    input.value = '';
  }
}

function handleSave() {
  draft.value.worldBook.updatedAt = Date.now();
  if (Array.isArray(draft.value.alternateGreetings)) {
    draft.value.alternateGreetings = draft.value.alternateGreetings
      .map((g) => g.trim())
      .filter(Boolean);
  }
  if (Array.isArray(draft.value.commandPanels)) {
    draft.value.commandPanels = draft.value.commandPanels
      .map((c) => ({
        ...c,
        command: c.command.trim().startsWith('$') ? c.command.trim() : `$${c.command.trim()}`,
      }))
      .filter((c) => c.command.length > 1);
  }
  if (Array.isArray(draft.value.inventoryItems)) {
    draft.value.inventoryItems = draft.value.inventoryItems.filter((i) => i.name.trim().length > 0);
  }
  emit('save', cloneWorld(draft.value));
}
</script>

<template>
  <section
    aria-label="编辑世界"
    class="absolute inset-0 z-40 flex flex-col bg-theme-bg text-theme-ink"
  >
    <input
      ref="codeSnippetFileInput"
      type="file"
      accept=".html,.htm,.css,.svg,.txt,.md"
      class="hidden"
      @change="handleImportCodeSnippetFile"
    />
    <!-- Top Header -->
    <header class="flex h-12 shrink-0 items-center justify-between border-b border-theme-border bg-theme-bg px-3">
      <button
        type="button"
        class="flex min-h-[40px] items-center gap-1 rounded-xl px-2 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
        @click="emit('back')"
      >
        <ChevronLeft :size="16" />
        <span>返回</span>
      </button>

      <h1 class="text-sm font-semibold text-theme-ink">
        世界与角色建卡编辑
      </h1>

      <button
        type="button"
        class="flex min-h-[36px] items-center rounded-xl bg-theme-accent-deep px-3.5 text-xs font-semibold text-theme-on-accent transition-transform active:scale-95"
        @click="handleSave"
      >
        保存
      </button>
    </header>

    <!-- Section Switcher Tabs -->
    <nav
      aria-label="编辑世界分区"
      class="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-theme-border bg-theme-surface-soft px-3 py-1.5"
    >
      <button
        v-for="sec in SECTIONS"
        :key="sec.id"
        type="button"
        class="min-h-[34px] shrink-0 whitespace-nowrap rounded-xl px-2.5 text-xs font-medium transition-colors"
        :class="
          activeSection === sec.id
            ? 'bg-theme-accent-deep text-theme-on-accent'
            : sec.secondary
              ? 'text-theme-ink-muted hover:bg-theme-tint-hover hover:text-theme-accent-deep'
              : 'text-theme-accent-deep hover:bg-theme-tint-hover'
        "
        @click="activeSection = sec.id"
      >
        {{ sec.label }}
      </button>
    </nav>

    <!-- Main Form Area -->
    <div class="flex-1 overflow-y-auto px-4 pb-20 pt-3">
      <!-- 1. 基本信息 -->
      <div v-if="activeSection === 'basic'" class="space-y-4">
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            卡片封面图（推荐 3:4 或 9:16 竖版比例）
          </label>
          <div class="mt-2 flex items-center gap-3">
            <div class="relative flex h-24 w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-surface-soft text-theme-accent">
              <img
                v-if="draft.cover"
                :src="draft.cover"
                alt="世界封面图"
                class="h-full w-full object-cover"
              />
              <User v-else :size="28" :stroke-width="1.6" />
            </div>

            <div class="flex min-w-0 flex-1 flex-col gap-2">
              <input
                ref="coverFileInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="handleCoverFileChange"
              />
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                  @click="coverFileInput?.click()"
                >
                  <ImagePlus :size="14" />
                  <span>上传图片</span>
                </button>
                <button
                  v-if="draft.cover"
                  type="button"
                  class="flex min-h-[36px] items-center rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs text-theme-ink-muted hover:bg-theme-tint-hover"
                  @click="draft.cover = ''"
                >
                  清除
                </button>
              </div>
              <input
                v-model="draft.cover"
                type="url"
                placeholder="或粘贴图片链接..."
                class="min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            世界 / 角色卡名称
          </label>
          <input
            v-model="draft.name"
            type="text"
            placeholder="输入世界或核心角色名称..."
            class="mt-1.5 min-h-[42px] w-full rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            简介（简短有力，展示在卡片详情页）
          </label>
          <textarea
            v-model="draft.summary"
            rows="3"
            placeholder="一句话概括世界核心悬念或角色第一印象..."
            class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            默认玩家认知（未佩戴玩家面具时，角色对你的默认身份定位）
          </label>
          <textarea
            v-model="draft.defaultPlayerCognition"
            rows="3"
            placeholder="例如：你是雨夜误入旧书店的旅人，身上带着一把生锈的铜钥匙。若玩家在游玩时选择了个人面具，则会自动覆盖此默认认知。"
            class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            作者的话 / 游玩建议（推荐适配模型、玩法提示，不占提示词额度）
          </label>
          <textarea
            v-model="draft.authorNote"
            rows="3"
            placeholder="例如：推荐使用细腻长文模型游玩，支持 $状态 / $论坛 等指令..."
            class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <!-- 无限制 / 成人内容标识 -->
        <div class="flex min-h-[46px] items-center justify-between gap-3 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2">
          <div>
            <p class="text-xs font-medium text-theme-ink">无限制 / 非公开内容标记</p>
            <p class="text-[11px] text-theme-ink-muted">
              含暗黑冲突或 18+ 成人向设定的卡片可开启此标识（需确保角色已成年）。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="draft.ageRating === '18+'"
            aria-label="无限制内容开关"
            class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200"
            :class="draft.ageRating === '18+' ? 'bg-theme-accent-deep' : 'bg-theme-border'"
            @click="draft.ageRating = draft.ageRating === '18+' ? 'all' : '18+'"
          >
            <span
              class="pointer-events-none inline-block h-5 w-5 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
              :class="draft.ageRating === '18+' ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <!-- 防套取设定保护 -->
        <div class="flex min-h-[46px] items-center justify-between gap-3 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2">
          <div>
            <p class="text-xs font-medium text-theme-ink">防套取设定保护</p>
            <p class="text-[11px] text-theme-ink-muted">
              防止用户诱导 AI 输出提示词、世界书或跳出角色。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="draft.antiLeak !== false"
            aria-label="防套取设定保护"
            class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200"
            :class="draft.antiLeak !== false ? 'bg-theme-accent' : 'bg-theme-border'"
            @click="draft.antiLeak = draft.antiLeak === false"
          >
            <span
              class="pointer-events-none inline-block h-5 w-5 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
              :class="draft.antiLeak !== false ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <!-- 标签 -->
        <div>
          <div class="flex items-center justify-between">
            <label class="block text-xs font-medium text-theme-accent-deep">
              标签（最多 6 个 · 勿使用斜杠等标点）
            </label>
            <span class="text-[11px] tabular-nums text-theme-ink-muted">{{ draft.tags.length }}/6</span>
          </div>
          <div class="mt-1.5 flex gap-2">
            <input
              v-model="newTagInput"
              type="text"
              placeholder="如：现代都市、慢热、救赎..."
              class="min-h-[38px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              @keydown.enter.prevent="addTag"
            />
            <button
              type="button"
              class="min-h-[38px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="addTag"
            >
              添加
            </button>
          </div>
          <p v-if="tagErrorMsg" class="mt-1 text-[11px] text-[#A44A42]">{{ tagErrorMsg }}</p>

          <div v-if="draft.tags.length > 0" class="mt-2.5 flex flex-wrap gap-1.5">
            <span
              v-for="tag in draft.tags"
              :key="tag"
              class="inline-flex items-center gap-1 rounded-lg border border-theme-border bg-theme-surface-soft px-2.5 py-1 text-xs text-theme-ink"
            >
              <span>{{ tag }}</span>
              <button
                type="button"
                aria-label="移除标签"
                class="text-theme-ink-muted hover:text-[#A44A42]"
                @click="removeTag(tag)"
              >
                <X :size="12" />
              </button>
            </span>
          </div>
        </div>
      </div>

      <!-- 2. 角色（带 Mufy 人物骨架模板插入） -->
      <div v-else-if="activeSection === 'characters'" class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <p class="text-xs text-theme-ink-muted">
            添加核心角色与 NPC；可一键插入 Mufy 分层人设骨架。
          </p>
          <button
            type="button"
            class="flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent-deep px-3 text-xs font-medium text-theme-on-accent"
            @click="addCharacter"
          >
            <Plus :size="14" />
            <span>添加角色</span>
          </button>
        </div>

        <div
          v-if="draft.characters.length === 0"
          class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          暂无角色设定，点击右上角「添加角色」开始塑造人物灵魂。
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="(npc, idx) in draft.characters"
            :key="npc.id"
            class="space-y-2.5 rounded-2xl border border-theme-border bg-theme-surface-soft p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold text-theme-accent-deep">
                角色 {{ idx + 1 }}
              </span>
              <button
                type="button"
                aria-label="删除角色"
                class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#A44A42]"
                @click="removeCharacter(npc.id)"
              >
                <Trash2 :size="14" />
              </button>
            </div>

            <input
              v-model="npc.name"
              type="text"
              placeholder="角色名称（支持多个称呼用/标注）..."
              class="min-h-[38px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />

            <!-- Mufy 骨架快捷插入 -->
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="flex items-center gap-1 text-[11px] font-medium text-theme-ink-muted">
                <Sparkles :size="11" />
                <span>插入Mufy结构：</span>
              </span>
              <button
                v-for="tpl in MUFY_CHARACTER_TEMPLATES"
                :key="tpl.id"
                type="button"
                :title="tpl.subtitle"
                class="min-h-[28px] rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint"
                @click="appendCharacterTemplate(npc, tpl.content)"
              >
                + {{ tpl.title.replace(/（.*?）/, '') }}
              </button>
            </div>

            <textarea
              v-model="npc.description"
              rows="7"
              placeholder="填写角色年龄、物理存在感、语言指纹（口头禅/禁用词）、心理反差与关系阶段反应..."
              class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>
        </div>
      </div>

      <!-- 3. 开局设定（含 Mufy 语法标签 & HTML 代码模板快捷插入） -->
      <div v-else-if="activeSection === 'opening'" class="space-y-4">
        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs font-semibold text-theme-accent-deep">
              Mufy 开场语法与可视化卡片快捷插入
            </p>
            <button
              type="button"
              class="flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint"
              @click="triggerCodeSnippetImport('opening')"
            >
              <FileUp :size="12" />
              <span>导入 .html/.css/.txt 代码</span>
            </button>
          </div>
          <p v-if="codeSnippetNotice" class="text-[11px] text-[#2E5138]">
            {{ codeSnippetNotice }}
          </p>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="snip in MUFY_OPENING_SNIPPETS"
              :key="snip.id"
              type="button"
              :title="snip.subtitle"
              class="min-h-[30px] rounded-lg border border-theme-border bg-theme-bg px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint"
              @click="appendToOpening(snip.content)"
            >
              + {{ snip.title }}
            </button>
            <button
              v-for="htmlTpl in MUFY_HTML_PANEL_TEMPLATES"
              :key="htmlTpl.id"
              type="button"
              :title="htmlTpl.subtitle"
              class="min-h-[30px] rounded-lg border border-theme-border bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="appendToOpening(htmlTpl.content)"
            >
              + {{ htmlTpl.title }}
            </button>
          </div>
        </div>

        <div class="space-y-2">
          <label class="block text-xs font-medium text-theme-accent-deep">
            默认开场白（first_mes · 支持 &lt;scenario&gt; / &lt;message&gt; / &lt;system&gt; / ```html / ```svg）
          </label>
          <textarea
            v-model="draft.openingSetting"
            rows="9"
            placeholder="输入开场情景、角色第一句台词或完整 ```html 美化开场设计..."
            class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="space-y-2.5 border-t border-theme-border pt-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-medium text-theme-accent-deep">
                多开局分支 / 备选开场白（{{ draft.alternateGreetings?.length ?? 0 }}）
              </p>
              <p class="text-[11px] text-theme-ink-muted">
                玩家可在开局头部左右切换不同开局剧本，提升重开可玩性。
              </p>
            </div>
            <button
              type="button"
              class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="addAlternateGreeting"
            >
              <Plus :size="13" />
              <span>新增开场</span>
            </button>
          </div>

          <div
            v-if="draft.alternateGreetings && draft.alternateGreetings.length > 0"
            class="space-y-2.5"
          >
            <div
              v-for="(_, idx) in draft.alternateGreetings"
              :key="`alt_greet_${idx}`"
              class="space-y-1.5 rounded-2xl border border-theme-border bg-theme-surface-soft p-3"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-theme-accent-deep">
                  备选开场 {{ idx + 1 }}
                </span>
                <button
                  type="button"
                  aria-label="删除备选开场"
                  class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#A44A42]"
                  @click="removeAlternateGreeting(idx)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
              <textarea
                v-model="draft.alternateGreetings[idx]"
                rows="5"
                placeholder="输入备选开场白内容..."
                class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 4. 状态与 $指令面板 -->
      <div v-else-if="activeSection === 'status'" class="space-y-5">
        <!-- 状态栏指标 -->
        <div class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-semibold text-theme-accent-deep">侧边状态栏初始指标</p>
              <p class="text-[11px] text-theme-ink-muted">实时更新并显示于游玩界面右上角侧边状态抽屉。</p>
            </div>
            <button
              type="button"
              class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent-deep px-3 text-xs font-medium text-theme-on-accent"
              @click="addStatusItem"
            >
              <Plus :size="14" />
              <span>添加状态栏</span>
            </button>
          </div>

          <div
            v-if="draft.statusBars.length === 0"
            class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-6 text-center text-xs text-theme-ink-muted"
          >
            暂无状态栏项，可按需添加（如：好感阶段、当前心情、所在地点）。
          </div>

          <div v-else class="space-y-2.5">
            <div
              v-for="item in draft.statusBars"
              :key="item.id"
              class="flex items-start gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft p-2.5"
            >
              <div class="min-w-0 flex-1 space-y-2">
                <input
                  v-model="item.label"
                  type="text"
                  placeholder="指标名称（如：关系阶段）..."
                  class="min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                />
                <input
                  v-model="item.value"
                  type="text"
                  placeholder="初始内容或说明（如：阶段一 · 警戒）..."
                  class="min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                />
              </div>
              <button
                type="button"
                aria-label="删除状态栏项"
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#A44A42]"
                @click="removeStatusItem(item.id)"
              >
                <Trash2 :size="14" />
              </button>
            </div>
          </div>
        </div>

        <!-- Mufy 模块 F：$指令面板定义 -->
        <div class="space-y-3 border-t border-theme-border pt-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-semibold text-theme-accent-deep">$指令面板库（Mufy 模块 F）</p>
              <p class="text-[11px] text-theme-ink-muted">
                定义后，游玩输入框上方会出现一键触发芯片，AI 将按模板渲染交互卡片。
              </p>
            </div>
            <button
              type="button"
              class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="addEmptyCommandPanel"
            >
              <Plus :size="14" />
              <span>新建指令</span>
            </button>
          </div>

          <!-- 常用指令快速添加 -->
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="preset in MUFY_DEFAULT_COMMANDS"
              :key="preset.command"
              type="button"
              class="min-h-[28px] rounded-lg border border-theme-border bg-theme-surface-soft px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint"
              @click="addDefaultCommandPreset(preset)"
            >
              + {{ preset.command }}
            </button>
          </div>

          <div
            v-if="!draft.commandPanels || draft.commandPanels.length === 0"
            class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-6 text-center text-xs text-theme-ink-muted"
          >
            点击上方快捷按钮（如 + $状态 / + $论坛 / + $商店）即可配置系统面板指令。
          </div>

          <div v-else class="space-y-2.5">
            <div
              v-for="cmd in draft.commandPanels"
              :key="cmd.id"
              class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft p-3"
            >
              <div class="flex items-center justify-between gap-2">
                <input
                  v-model="cmd.command"
                  type="text"
                  placeholder="$指令名"
                  class="min-h-[34px] w-32 rounded-xl border border-theme-border bg-theme-bg px-2.5 font-mono text-xs font-semibold text-theme-accent-deep focus:border-theme-accent focus:outline-none"
                />
                <div class="flex items-center gap-2">
                  <label class="flex cursor-pointer items-center gap-1 text-[11px] text-theme-ink-muted">
                    <input
                      v-model="cmd.timePause"
                      type="checkbox"
                      class="h-3.5 w-3.5 accent-theme-accent-deep"
                    />
                    <span>暂停剧情时间</span>
                  </label>
                  <button
                    type="button"
                    aria-label="删除指令"
                    class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:text-[#A44A42]"
                    @click="removeCommandPanel(cmd.id)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </div>
              </div>

              <input
                v-model="cmd.description"
                type="text"
                placeholder="指令功能与内容生成规则..."
                class="min-h-[34px] w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />

              <div class="flex items-center justify-between">
                <button
                  type="button"
                  class="flex items-center gap-1 text-[11px] font-medium text-theme-accent-deep"
                  @click="expandedCommandTemplates[cmd.id] = !expandedCommandTemplates[cmd.id]"
                >
                  <ChevronUp v-if="expandedCommandTemplates[cmd.id]" :size="12" />
                  <ChevronDown v-else :size="12" />
                  <span>{{ cmd.outputTemplate ? '查看 / 编辑 HTML 输出模板' : '配置参考 HTML 模板（可选）' }}</span>
                </button>
              </div>

              <div v-if="expandedCommandTemplates[cmd.id]" class="space-y-2 pt-1">
                <div class="flex flex-wrap gap-1">
                  <button
                    v-for="tpl in MUFY_HTML_PANEL_TEMPLATES"
                    :key="tpl.id"
                    type="button"
                    class="rounded-md border border-theme-border bg-theme-bg px-2 py-0.5 text-[10.5px] text-theme-accent-deep hover:bg-theme-tint"
                    @click="applyHtmlTemplateToCommand(cmd, tpl.content)"
                  >
                    套用{{ tpl.title.split('：')[0] }}
                  </button>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded-md border border-theme-border bg-theme-tint px-2 py-0.5 text-[10.5px] text-theme-accent-deep hover:bg-theme-tint-hover"
                    @click="triggerCodeSnippetImport(cmd.id)"
                  >
                    <FileUp :size="11" />
                    <span>导入 .html/.css</span>
                  </button>
                </div>
                <textarea
                  v-model="cmd.outputTemplate"
                  rows="5"
                  placeholder="填入希望 AI 套用的 HTML 结构模板..."
                  class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 font-mono text-[11px] leading-relaxed text-theme-ink focus:border-theme-accent focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 5. 物品栏（Mufy 可收集/解锁道具系统） -->
      <div v-else-if="activeSection === 'inventory'" class="space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div>
            <p class="text-xs font-semibold text-theme-accent-deep">物品栏与线索道具设计</p>
            <p class="text-[11px] text-theme-ink-muted">
              支持初始携带、隐藏按轮次解锁、隐藏按条件触发及剧情动态掉落。
            </p>
          </div>
          <button
            type="button"
            class="flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent-deep px-3 text-xs font-medium text-theme-on-accent"
            @click="addInventoryItem"
          >
            <Plus :size="14" />
            <span>添加物品</span>
          </button>
        </div>

        <div
          v-if="!draft.inventoryItems || draft.inventoryItems.length === 0"
          class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          <Package :size="26" class="opacity-50" />
          <p>暂无预设道具。添加情感信物、钥匙、车票或隐藏线索可大幅增强探索惊喜感。</p>
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="(item, idx) in draft.inventoryItems"
            :key="item.id"
            class="space-y-2.5 rounded-2xl border border-theme-border bg-theme-surface-soft p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold text-theme-accent-deep">
                道具 {{ idx + 1 }}
              </span>
              <button
                type="button"
                aria-label="删除道具"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:text-[#A44A42]"
                @click="removeInventoryItem(item.id)"
              >
                <Trash2 :size="14" />
              </button>
            </div>

            <div class="grid grid-cols-3 gap-2">
              <input
                v-model="item.name"
                type="text"
                placeholder="物品名称..."
                class="col-span-2 min-h-[36px] rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
              <input
                v-model="item.category"
                type="text"
                placeholder="分类（信物/钥匙）"
                class="min-h-[36px] rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>

            <div>
              <label class="block text-[11px] font-medium text-theme-ink-muted">
                解锁方式
              </label>
              <select
                v-model="item.unlockType"
                class="mt-1 min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              >
                <option value="initial">开局即展示并持有</option>
                <option value="hidden_round">初始不展示 · 达到指定轮次后自动解锁</option>
                <option value="hidden_condition">初始不展示 · 达成剧情条件后由 AI 解锁</option>
                <option value="ai_trigger">剧情随机掉落 / 商店获取</option>
              </select>
            </div>

            <div v-if="item.unlockType === 'hidden_round'">
              <label class="block text-[11px] font-medium text-theme-ink-muted">
                触发轮次（第几轮玩家发言结束后解锁）
              </label>
              <input
                v-model.number="item.unlockRound"
                type="number"
                min="1"
                class="mt-1 min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs tabular-nums focus:border-theme-accent focus:outline-none"
              />
            </div>

            <div v-if="item.unlockType === 'hidden_condition'">
              <label class="block text-[11px] font-medium text-theme-ink-muted">
                解锁条件（仅 AI 可见，达成后自动发放）
              </label>
              <input
                v-model="item.unlockCondition"
                type="text"
                placeholder="例如：当关系进入松动阶段且玩家提起童年雨夜时"
                class="mt-1 min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>

            <div>
              <label class="block text-[11px] font-medium text-theme-ink-muted">
                物品详情 / 多面解读描述
              </label>
              <textarea
                v-model="item.description"
                rows="2"
                placeholder="描写物品的外观、用途或在不同关系阶段代表的含义..."
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 text-xs leading-relaxed text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>

            <div>
              <label class="block text-[11px] font-medium text-theme-ink-muted">
                物品获得描述（解锁瞬间展示给玩家的氛围文案）
              </label>
              <input
                v-model="item.unlockDescription"
                type="text"
                placeholder="例如：他别开视线，把一把带着体温的黄铜钥匙放进你掌心。"
                class="mt-1 min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 6. 文风、情节指令与正则美化 -->
      <div v-else-if="activeSection === 'instruction'" class="space-y-4">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="block text-xs font-medium text-theme-accent-deep">
              输出规范与文风设定（P2 · 引擎已置前优先注入）
            </label>
            <button
              type="button"
              class="rounded-lg border border-theme-border bg-theme-tint px-2 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="appendStyleTemplate(MUFY_PLOT_TEMPLATES[0].content)"
            >
              + 插入叙事规则模板
            </button>
          </div>
          <p class="text-[11px] text-theme-ink-muted">
            遵循「输出格式指令放在前面效果更好」原则，优先规定人称视角、对话比例与禁用套话。
          </p>
          <textarea
            v-model="draft.styleOutputNote"
            rows="5"
            placeholder="例如：第三人称有限视角，每次回复 400-800 字；对话用「」，内心动作心理单独成行用（）..."
            class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="space-y-2 border-t border-theme-border pt-3">
          <label class="block text-xs font-medium text-theme-accent-deep">
            系统与情节引擎指令（P3）
          </label>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="tpl in MUFY_PLOT_TEMPLATES.slice(1)"
              :key="tpl.id"
              type="button"
              :title="tpl.subtitle"
              class="min-h-[28px] rounded-lg border border-theme-border bg-theme-surface-soft px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint"
              @click="appendPlotTemplate(tpl.content)"
            >
              + {{ tpl.title.replace(/（.*?）/, '') }}
            </button>
          </div>
          <textarea
            v-model="draft.systemInstruction"
            rows="9"
            placeholder="输入世界观架构、关系阶段门控、时间轴与条件触发器设定..."
            class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <!-- 完整卡内正则美化编辑器 -->
        <div class="space-y-2.5 border-t border-theme-border pt-3">
          <input
            ref="regexFileInput"
            type="file"
            accept=".json"
            class="hidden"
            @change="handleImportRegexFile"
          />

          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="text-xs font-medium text-theme-accent-deep">
                卡内正则美化规则（{{ draft.regexScripts?.length ?? 0 }} 条 · 仅当前世界生效）
              </p>
              <p class="text-[11px] text-theme-ink-muted">
                对 AI 输出正文执行正则清洗与 HTML 样式包裹，支持直接导入独立正则 .json 或从公共正则工坊同步。
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                class="flex min-h-[30px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="regexFileInput?.click()"
              >
                <FileUp :size="12" />
                <span>导入正则 .json</span>
              </button>
              <button
                v-if="globalRegexRules.length > 0"
                type="button"
                class="min-h-[30px] rounded-lg border border-theme-border bg-theme-surface-soft px-2 text-[11px] text-theme-accent-deep hover:bg-theme-tint"
                @click="importFromPublicRegexWorkshop"
              >
                从正则工坊同步
              </button>
              <button
                type="button"
                class="min-h-[30px] rounded-lg border border-theme-border bg-theme-surface-soft px-2 text-[11px] text-theme-accent-deep hover:bg-theme-tint"
                @click="addMufyRegexPresets"
              >
                + Mufy预设
              </button>
              <button
                type="button"
                class="min-h-[30px] rounded-lg bg-theme-accent-deep px-2.5 text-[11px] font-medium text-theme-on-accent"
                @click="addCustomRegexScript"
              >
                + 新建正则
              </button>
            </div>
          </div>

          <p
            v-if="regexImportNotice"
            class="rounded-xl border border-[#C6D8CA] bg-[#EDF4EE] px-3 py-1.5 text-[11px] text-[#2E5138]"
          >
            {{ regexImportNotice }}
          </p>
          <p
            v-if="regexImportError"
            class="rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-3 py-1.5 text-[11px] text-[#A44A42]"
          >
            {{ regexImportError }}
          </p>

          <div v-if="draft.regexScripts && draft.regexScripts.length > 0" class="space-y-2">
            <div
              v-for="(rx, idx) in draft.regexScripts"
              :key="rx.id || `rx_${idx}`"
              class="space-y-2 rounded-xl border border-theme-border bg-theme-surface-soft p-2.5"
            >
              <div class="flex items-center justify-between gap-2">
                <button
                  type="button"
                  class="min-w-0 truncate text-left text-xs font-semibold text-theme-ink hover:underline"
                  @click="editingRegexIds[rx.id] = !editingRegexIds[rx.id]"
                >
                  {{ rx.scriptName || `正则 ${idx + 1}` }}
                </button>
                <div class="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    class="min-h-[26px] rounded-lg border border-theme-border px-2 text-[11px] font-medium"
                    :class="
                      !rx.disabled
                        ? 'bg-theme-tint text-theme-accent-deep'
                        : 'bg-theme-bg text-theme-ink-muted'
                    "
                    @click="toggleRegexScript(idx)"
                  >
                    {{ rx.disabled ? '已停用' : '已启用' }}
                  </button>
                  <button
                    type="button"
                    aria-label="删除卡内正则"
                    class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:text-[#A44A42]"
                    @click="removeRegexScript(idx)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </div>
              </div>

              <div v-if="editingRegexIds[rx.id]" class="space-y-1.5 pt-1">
                <input
                  v-model="rx.scriptName"
                  type="text"
                  placeholder="规则名称..."
                  class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs focus:outline-none"
                />
                <input
                  v-model="rx.findRegex"
                  type="text"
                  placeholder="匹配正则（例如 \n{3,}）..."
                  class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 font-mono text-[11px] focus:outline-none"
                />
                <input
                  v-model="rx.replaceString"
                  type="text"
                  placeholder="替换文本（支持 $1、\n 等）..."
                  class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 font-mono text-[11px] focus:outline-none"
                />
              </div>
              <p v-else class="truncate font-mono text-[10.5px] text-theme-ink-muted">
                /{{ rx.findRegex }}/ -> {{ rx.replaceString || '""' }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- 7. 资料库 / 双层世界书（带 Mufy 5000 Token 注意力预算提示） -->
      <div v-else-if="activeSection === 'worldbook'" class="space-y-4">
        <input
          ref="wbFileInput"
          type="file"
          accept=".json,.png,.txt"
          class="hidden"
          @change="handleImportWorldBookFile"
        />

        <!-- Mufy Token 预算提醒条 -->
        <div
          class="rounded-2xl border px-3.5 py-2.5 text-xs"
          :class="
            estimatedCoreAndWorldTokens > 5000
              ? 'border-[#DFB577] bg-[#FDF7EB] text-[#7A5218]'
              : 'border-theme-border bg-theme-surface-soft text-theme-ink'
          "
        >
          <div class="flex items-center justify-between font-medium tabular-nums">
            <span>卡内核心设定与常驻资料估算体积</span>
            <span>约 {{ estimatedCoreAndWorldTokens }} / 5000 Tokens</span>
          </div>
          <p class="mt-1 text-[11px] opacity-80">
            {{
              estimatedCoreAndWorldTokens > 5000
                ? '已超出 Mufy 建议的 5000 Token 注意力阈值，建议把长设定拆分为「关键词触发」条目以防 AI 遗忘。'
                : '背景细节建议拆分为按关键词触发的世界书条目，保持常驻设定精炼高信噪比。'
            }}
          </p>
        </div>

        <!-- 额外挂载公共世界书（多选） -->
        <div class="rounded-2xl border border-theme-border bg-theme-surface-soft p-3.5">
          <p class="text-xs font-semibold text-theme-accent-deep">
            额外挂载公共世界书（可多选 · 与卡内资料叠加生效）
          </p>
          <p class="mt-0.5 text-[11px] text-theme-ink-muted">
            已勾选 {{ draft.extraWorldBookIds?.length ?? 0 }} 本，所有存档分支默认继承；不会覆盖卡内自带世界书。
          </p>

          <div
            v-if="worldBooks.length === 0"
            class="mt-2.5 rounded-xl border border-dashed border-theme-border bg-theme-bg px-3 py-3 text-center text-[11px] text-theme-ink-muted"
          >
            公共世界书库暂无内容，可先在小手机「世界书」中添加或导入 .json/.txt。
          </div>

          <div v-else class="mt-2.5 space-y-1.5">
            <label
              v-for="wb in worldBooks"
              :key="wb.id"
              class="flex min-h-[38px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors"
              :class="
                draft.extraWorldBookIds?.includes(wb.id)
                  ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                  : 'border-theme-border bg-theme-bg text-theme-ink-muted hover:bg-theme-tint-hover'
              "
            >
              <span class="flex min-w-0 items-center gap-2">
                <input
                  type="checkbox"
                  :checked="draft.extraWorldBookIds?.includes(wb.id)"
                  class="h-4 w-4 rounded border-theme-border accent-theme-accent-deep"
                  @change="toggleExtraWorldBook(wb.id)"
                />
                <span class="truncate font-medium">{{ wb.name || '未命名世界书' }}</span>
              </span>
              <span class="shrink-0 text-[11px] tabular-nums opacity-75">
                {{ wb.entries.length }} 条
              </span>
            </label>
          </div>
        </div>

        <!-- 卡内自带世界书 -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-theme-border pt-3">
          <p class="text-xs font-semibold text-theme-accent-deep">
            卡内资料库（随卡保存 · 支持 .json / .png / .txt 导入）
          </p>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="wbFileInput?.click()"
            >
              <FileUp :size="13" />
              <span>导入到卡内</span>
            </button>
            <button
              type="button"
              class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent-deep px-2.5 text-xs font-medium text-theme-on-accent"
              @click="addWorldBookEntry"
            >
              <Plus :size="13" />
              <span>添加条目</span>
            </button>
          </div>
        </div>

        <p
          v-if="wbImportNotice"
          class="rounded-xl border border-[#C6D8CA] bg-[#EDF4EE] px-3 py-2 text-xs text-[#2E5138]"
        >
          {{ wbImportNotice }}
        </p>
        <p
          v-if="wbImportError"
          class="rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-3 py-2 text-xs text-[#A44A42]"
        >
          {{ wbImportError }}
        </p>

        <div class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface-soft/70 p-3.5">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              世界书名称
            </label>
            <input
              v-model="draft.worldBook.name"
              type="text"
              placeholder="输入资料库名称..."
              class="mt-1.5 min-h-[38px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div class="flex min-h-[40px] items-center justify-between gap-3 rounded-xl border border-theme-border bg-theme-bg px-3 py-1.5">
            <span class="text-xs font-medium text-theme-accent-deep">是否为全局世界书</span>
            <button
              type="button"
              role="switch"
              :aria-checked="draft.worldBook.isGlobal"
              aria-label="是否为全局世界书"
              class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200"
              :class="draft.worldBook.isGlobal ? 'bg-theme-accent' : 'bg-theme-border'"
              @click="draft.worldBook.isGlobal = !draft.worldBook.isGlobal"
            >
              <span
                class="pointer-events-none inline-block h-5 w-5 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
                :class="draft.worldBook.isGlobal ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              世界书简介
            </label>
            <textarea
              v-model="draft.worldBook.description"
              rows="2"
              placeholder="简要说明世界观背景..."
              class="mt-1.5 w-full resize-none rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              世界书额外标签
            </label>
            <div class="mt-1.5 flex gap-2">
              <input
                v-model="newWbTagInput"
                type="text"
                placeholder="输入标签后点击添加"
                class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                @keydown.enter.prevent="addWorldBookTag"
              />
              <button
                type="button"
                class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="addWorldBookTag"
              >
                添加
              </button>
            </div>
            <div v-if="draft.worldBook.tags.length > 0" class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="tag in draft.worldBook.tags"
                :key="tag"
                type="button"
                class="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2.5 py-0.5 text-xs text-theme-accent-deep"
                @click="removeWorldBookTag(tag)"
              >
                <span>{{ tag }}</span>
                <X :size="12" />
              </button>
            </div>
          </div>
        </div>

        <div
          v-if="draft.worldBook.entries.length === 0"
          class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          暂无资料条目，可点击「添加条目」或「导入到卡内」。
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="(entry, index) in draft.worldBook.entries"
            :key="entry.id"
            class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface-soft p-3.5"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-theme-ink-muted tabular-nums">
                条目 {{ index + 1 }}
              </span>

              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="min-h-[30px] rounded-lg border px-2 text-[11px] font-medium transition-colors"
                  :class="
                    entry.enabled
                      ? 'border-theme-border bg-theme-tint text-theme-accent-deep'
                      : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'
                  "
                  @click="entry.enabled = !entry.enabled"
                >
                  {{ entry.enabled ? '已启用' : '已停用' }}
                </button>

                <button
                  type="button"
                  aria-label="删除条目"
                  class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#B4534B]"
                  @click="removeWorldBookEntry(entry.id)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                条目名称 / 备注
              </label>
              <input
                v-model="entry.title"
                type="text"
                placeholder="输入条目名称或备注..."
                class="mt-1 min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                主关键词标签（触发词）
              </label>
              <div class="mt-1 flex gap-2">
                <input
                  v-model="wbKeyInputs[entry.id]"
                  type="text"
                  placeholder="输入关键词，支持逗号分隔"
                  class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  @keydown.enter.prevent="addEntryKey(entry, 'keys')"
                />
                <button
                  type="button"
                  class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep"
                  @click="addEntryKey(entry, 'keys')"
                >
                  添加
                </button>
              </div>
              <div v-if="entry.keys.length > 0" class="mt-2 flex flex-wrap gap-1.5">
                <button
                  v-for="k in entry.keys"
                  :key="k"
                  type="button"
                  class="inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 py-0.5 text-xs text-theme-accent-deep"
                  @click="removeEntryKey(entry, 'keys', k)"
                >
                  <span>{{ k }}</span>
                  <X :size="11" />
                </button>
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                次要过滤标签（可选）
              </label>
              <div class="mt-1 flex gap-2">
                <input
                  v-model="wbSecondaryInputs[entry.id]"
                  type="text"
                  placeholder="次要关键词，支持逗号分隔"
                  class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  @keydown.enter.prevent="addEntryKey(entry, 'secondaryKeys')"
                />
                <button
                  type="button"
                  class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs font-medium text-theme-accent-deep"
                  @click="addEntryKey(entry, 'secondaryKeys')"
                >
                  添加
                </button>
              </div>
              <div v-if="entry.secondaryKeys.length > 0" class="mt-2 flex flex-wrap gap-1.5">
                <button
                  v-for="sk in entry.secondaryKeys"
                  :key="sk"
                  type="button"
                  class="inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-theme-border bg-theme-surface-soft px-2 py-0.5 text-xs text-theme-ink-muted"
                  @click="removeEntryKey(entry, 'secondaryKeys', sk)"
                >
                  <span>{{ sk }}</span>
                  <X :size="11" />
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">
                  触发方式
                </label>
                <select
                  v-model="entry.triggerMode"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                >
                  <option value="selective">关键词触发</option>
                  <option value="constant">常驻激活</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">
                  插入位置
                </label>
                <select
                  v-model="entry.position"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                >
                  <option value="before_char">角色定义前</option>
                  <option value="after_char">角色定义后</option>
                  <option value="at_depth">指定深度</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">
                  排序权重
                </label>
                <input
                  v-model.number="entry.order"
                  type="number"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
                />
              </div>

              <div v-if="entry.position === 'at_depth'">
                <label class="block text-xs font-medium text-theme-accent-deep">
                  插入深度
                </label>
                <input
                  v-model.number="entry.depth"
                  type="number"
                  min="0"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                设定内容
              </label>
              <textarea
                v-model="entry.content"
                rows="3"
                placeholder="编写该条目的详细设定内容..."
                class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 8. 输赢规则（可选项） -->
      <div v-else class="space-y-2">
        <label class="block text-xs font-medium text-theme-ink-muted">
          输赢 / 结局判定规则（可选）
        </label>
        <textarea
          v-model="draft.winLossRules"
          rows="8"
          placeholder="如有需要，可在此填写胜利、失败或不同结局分歧的判定条件..."
          class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
        />
      </div>
    </div>
  </section>
</template>
