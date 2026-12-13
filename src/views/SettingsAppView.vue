<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  ArrowDown,
  ArrowUp,
  Brain,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Download,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Mic,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-vue-next';
import { createId, useAppStore } from '../composables/useAppStore';
import type {
  ChatApiProfile,
  ChatPreset,
  PresetEntry,
  PresetMode,
} from '../types/models';
import { OFFICIAL_BRAND_ICON } from '../utils/brandIcons';
import {
  fetchModelsFromApi,
  generateImageViaApi,
  synthesizeSpeechViaApi,
  testChatApiConnection,
} from '../utils/mediaApiEngine';
import { exportPresetToJson, importPresetFromJson } from '../utils/presetIO';
import {
  normalizeChatCompletionsUrl,
  normalizeImagesUrl,
} from '../utils/sillyTavernEngine';
import {
  formatClockHHmm,
  formatFullDateTime,
  fromDatetimeLocalInput,
  getEffectiveNow,
  toDatetimeLocalInput,
} from '../utils/timeEngine';

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'preview-splash'): void;
}>();

const {
  storageMetrics,
  refreshStorageMetrics,
  ensurePersistentStoragePermission,
  exportFullDeviceBackup,
  importFullDeviceBackup,
  cleanupStorageMirrors,
  characters,
  singleChats,
  storyChats,
  groupChats,
  memoryArchives,
  stickers,
  globalThemes,
  chatThemes,
  aiSettings,
  chatApiProfiles,
  activeChatApiId,
  activeChatApiProfile,
  imageApiSettings,
  voiceApiSettings,
  chatPresets,
  storyPresets,
  activeChatPresetId,
  activeStoryPresetId,
  activeChatPreset,
  activeStoryPreset,
  timeSettings,
  saveChatApiProfile,
  deleteChatApiProfile,
  setActiveChatApi,
  savePreset,
  deletePreset,
  setActivePreset,
  toggleExclusiveTimeSwitch,
  setVirtualDateTime,
  mistSplashSettings,
  updateMistSplashSettings,
} = useAppStore();

const activeBrandIcon = OFFICIAL_BRAND_ICON;

function handlePreviewBrandSplash() {
  updateMistSplashSettings({ effectId: 'brand_badge' });
  emit('preview-splash');
}

type SettingsSection =
  | 'home'
  | 'chat_api'
  | 'memory_api'
  | 'image_api'
  | 'voice_api'
  | 'presets'
  | 'time'
  | 'backup';
const activeSection = ref<SettingsSection>('home');

// Time Management live state
const liveNowMs = ref(Date.now());
const virtualDatetimeInput = ref('');
const timeNotice = ref<{ ok: boolean; text: string } | null>(null);
let clockTimer: number | undefined;

const activeDisplayDate = computed(() =>
  getEffectiveNow(timeSettings.value, liveNowMs.value)
);

onMounted(() => {
  clockTimer = window.setInterval(() => {
    liveNowMs.value = Date.now();
  }, 1000);
});

// Chat API state
const editingProfileId = ref<string>(activeChatApiId.value || chatApiProfiles.value[0]?.id || '');
const isFetchingModels = ref(false);
const isTestingChatApi = ref(false);
const chatApiNotice = ref<{ ok: boolean; text: string } | null>(null);
const chatModelSearch = ref('');

// Memory Summary API state
const isFetchingMemoryModels = ref(false);
const isTestingMemoryApi = ref(false);
const memoryApiNotice = ref<{ ok: boolean; text: string } | null>(null);

const selectedProfile = computed<ChatApiProfile>(() => {
  return (
    chatApiProfiles.value.find((p) => p.id === editingProfileId.value) ??
    activeChatApiProfile.value
  );
});

const filteredChatModels = computed<string[]>(() => {
  const list = selectedProfile.value?.availableModels ?? [];
  const q = chatModelSearch.value.trim().toLowerCase();
  if (!q) return list;
  return list.filter((m) => m.toLowerCase().includes(q));
});

const previewChatEndpoint = computed<string>(() => {
  if (!selectedProfile.value?.apiUrl?.trim()) return '';
  return normalizeChatCompletionsUrl(
    selectedProfile.value.apiUrl,
    selectedProfile.value.protocol ?? 'auto',
    selectedProfile.value.model
  );
});

// Image API test state
const testImagePrompt = ref('清晨窗台上的白色陶瓷咖啡杯，柔和自然光');
const isFetchingImageModels = ref(false);
const isTestingImage = ref(false);
const imageTestNotice = ref<{ ok: boolean; text: string } | null>(null);
const testImagePreviewUrl = ref('');

const previewImageEndpoint = computed<string>(() => {
  if (!imageApiSettings.value.apiUrl.trim()) return '';
  return normalizeImagesUrl(
    imageApiSettings.value.apiUrl,
    imageApiSettings.value.provider,
    imageApiSettings.value.model
  );
});

// Voice API test state
const testVoiceText = ref('你好，这是一段语音接口测试。');
const isTestingVoice = ref(false);
const voiceTestNotice = ref<{ ok: boolean; text: string } | null>(null);
let testAudioEl: HTMLAudioElement | null = null;

// Preset state
const presetModeTab = ref<PresetMode>('chat');
const editingPresetId = ref<string>(activeChatPresetId.value || chatPresets.value[0]?.id || '');
const expandedEntryIds = ref<Record<string, boolean>>({});
const presetNotice = ref<{ ok: boolean; text: string } | null>(null);
const presetFileInput = ref<HTMLInputElement | null>(null);

const visiblePresets = computed<ChatPreset[]>(() =>
  presetModeTab.value === 'story' ? storyPresets.value : chatPresets.value
);

const activePresetIdForMode = computed<string>(() =>
  presetModeTab.value === 'story' ? activeStoryPresetId.value : activeChatPresetId.value
);

const selectedPreset = computed<ChatPreset | null>(() => {
  const list = visiblePresets.value;
  return (
    list.find((p) => p.id === editingPresetId.value) ??
    (presetModeTab.value === 'story' ? activeStoryPreset.value : activeChatPreset.value) ??
    list[0] ??
    null
  );
});

const sortedPresetEntries = computed<PresetEntry[]>(() => {
  if (!selectedPreset.value) return [];
  return [...selectedPreset.value.entries].sort((a, b) => a.order - b.order);
});

onBeforeUnmount(() => {
  if (clockTimer !== undefined) {
    window.clearInterval(clockTimer);
  }
  if (testAudioEl) {
    testAudioEl.pause();
    testAudioEl = null;
  }
});

function switchPresetModeTab(mode: PresetMode) {
  presetModeTab.value = mode;
  presetNotice.value = null;
  if (mode === 'story') {
    editingPresetId.value = activeStoryPresetId.value || storyPresets.value[0]?.id || '';
  } else {
    editingPresetId.value = activeChatPresetId.value || chatPresets.value[0]?.id || '';
  }
}

// Backup & Storage state
const isExportingBackup = ref(false);
const isImportingBackup = ref(false);
const backupNotice = ref<{ ok: boolean; text: string } | null>(null);
const backupFileInput = ref<HTMLInputElement | null>(null);

const dataInventory = computed(() => {
  const singleCount = Object.values(singleChats.value).reduce((sum, list) => sum + list.length, 0);
  const storyCount = Object.values(storyChats.value).reduce((sum, list) => sum + list.length, 0);
  const groupCount = groupChats.value.reduce((sum, g) => sum + g.messages.length, 0);
  const archiveCount = Object.values(memoryArchives.value).reduce((sum, list) => sum + list.length, 0);
  return {
    characters: characters.value.length,
    messages: singleCount + storyCount + groupCount,
    archives: archiveCount,
    assets: stickers.value.length + globalThemes.value.length + chatThemes.value.length,
  };
});

function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const storagePercent = computed(() => {
  const { usageBytes, quotaBytes } = storageMetrics.value;
  if (!quotaBytes || quotaBytes <= 0) return 0;
  return Math.min(100, Math.max(0.5, Number(((usageBytes / quotaBytes) * 100).toFixed(1))));
});

function openSection(section: SettingsSection) {
  activeSection.value = section;
  chatApiNotice.value = null;
  memoryApiNotice.value = null;
  imageTestNotice.value = null;
  voiceTestNotice.value = null;
  presetNotice.value = null;
  timeNotice.value = null;
  backupNotice.value = null;
  if (section === 'chat_api') {
    editingProfileId.value = activeChatApiId.value || chatApiProfiles.value[0]?.id || '';
  } else if (section === 'presets') {
    switchPresetModeTab(presetModeTab.value);
  } else if (section === 'time') {
    const currentVirtual = getEffectiveNow(
      { ...timeSettings.value, mode: 'virtual' },
      Date.now()
    );
    virtualDatetimeInput.value = toDatetimeLocalInput(currentVirtual.getTime());
  } else if (section === 'backup') {
    void refreshStorageMetrics();
  }
}

async function handleFetchMemoryModels() {
  if (isFetchingMemoryModels.value) return;
  isFetchingMemoryModels.value = true;
  memoryApiNotice.value = null;
  try {
    const res = await fetchModelsFromApi(
      aiSettings.value.apiUrl,
      aiSettings.value.apiKey,
      {
        protocol: aiSettings.value.protocol ?? 'auto',
        proxyMode: aiSettings.value.useProxy ?? 'auto',
      }
    );
    if (!res.ok) {
      memoryApiNotice.value = { ok: false, text: res.error };
      return;
    }
    aiSettings.value.availableModels = res.models;
    if (!aiSettings.value.model && res.models[0]) {
      aiSettings.value.model = res.models[0];
    }
    memoryApiNotice.value = {
      ok: true,
      text: `已拉取 ${res.models.length} 个可用模型${res.viaProxy ? '（本地转发）' : ''}`,
    };
  } finally {
    isFetchingMemoryModels.value = false;
  }
}

async function handleTestMemoryApi() {
  if (isTestingMemoryApi.value) return;
  isTestingMemoryApi.value = true;
  memoryApiNotice.value = null;
  try {
    const tempProfile: ChatApiProfile = {
      id: 'memory_test',
      name: '记忆总结 API',
      apiUrl: aiSettings.value.apiUrl,
      apiKey: aiSettings.value.apiKey,
      model: aiSettings.value.model,
      protocol: aiSettings.value.protocol ?? 'auto',
      useProxy: aiSettings.value.useProxy ?? 'auto',
      useStream: false,
      autoCompatRetry: true,
      temperature: 0.3,
      maxTokens: 256,
      topP: 1,
      updatedAt: Date.now(),
    };
    const res = await testChatApiConnection(tempProfile);
    memoryApiNotice.value = res.ok
      ? { ok: true, text: res.message }
      : { ok: false, text: res.error };
  } finally {
    isTestingMemoryApi.value = false;
  }
}

function handleSyncChatApiToMemory() {
  const src = activeChatApiProfile.value;
  if (!src) return;
  aiSettings.value.apiUrl = src.apiUrl;
  aiSettings.value.apiKey = src.apiKey;
  aiSettings.value.model = src.model;
  aiSettings.value.protocol = src.protocol ?? 'auto';
  aiSettings.value.useProxy = src.useProxy ?? 'auto';
  aiSettings.value.availableModels = [...(src.availableModels ?? [])];
  memoryApiNotice.value = { ok: true, text: `已同步聊天方案「${src.name}」的接口配置` };
}

function handleApplyVirtualTime() {
  const ts = fromDatetimeLocalInput(virtualDatetimeInput.value);
  if (ts === null) {
    timeNotice.value = { ok: false, text: '请选择有效的虚拟日期与时间' };
    return;
  }
  setVirtualDateTime(ts);
  liveNowMs.value = Date.now();
  timeNotice.value = { ok: true, text: '已启用虚拟时间，并从设定时刻开始自动走表' };
}

// ==========================================
// 1. 聊天 API 操作
// ==========================================
function handleAddChatApiProfile() {
  const newProfile: ChatApiProfile = {
    id: createId('api'),
    name: `方案 ${chatApiProfiles.value.length + 1}`,
    apiUrl: '',
    apiKey: '',
    model: '',
    temperature: 0.8,
    maxTokens: 1024,
    topP: 0.95,
    availableModels: [],
    protocol: 'auto',
    useStream: true,
    useProxy: 'auto',
    autoCompatRetry: true,
    updatedAt: Date.now(),
  };
  saveChatApiProfile(newProfile);
  editingProfileId.value = newProfile.id;
  chatModelSearch.value = '';
  chatApiNotice.value = null;
}

async function handleFetchModels() {
  if (!selectedProfile.value || isFetchingModels.value) return;
  isFetchingModels.value = true;
  chatApiNotice.value = null;
  try {
    const res = await fetchModelsFromApi(
      selectedProfile.value.apiUrl,
      selectedProfile.value.apiKey,
      {
        protocol: selectedProfile.value.protocol ?? 'auto',
        proxyMode: selectedProfile.value.useProxy ?? 'auto',
      }
    );
    if (!res.ok) {
      chatApiNotice.value = { ok: false, text: res.error };
      return;
    }
    selectedProfile.value.availableModels = res.models;
    if (!selectedProfile.value.model && res.models[0]) {
      selectedProfile.value.model = res.models[0];
    }
    chatModelSearch.value = '';
    saveChatApiProfile({ ...selectedProfile.value });
    chatApiNotice.value = {
      ok: true,
      text: `已拉取 ${res.models.length} 个可用模型${res.viaProxy ? '（已通过本地转发）' : ''}`,
    };
  } finally {
    isFetchingModels.value = false;
  }
}

async function handleTestChatApi() {
  if (!selectedProfile.value || isTestingChatApi.value) return;
  isTestingChatApi.value = true;
  chatApiNotice.value = null;
  try {
    const res = await testChatApiConnection(selectedProfile.value, {
      storyPreset: activeStoryPreset.value,
    });
    chatApiNotice.value = res.ok
      ? { ok: true, text: res.message }
      : { ok: false, text: res.error };
  } finally {
    isTestingChatApi.value = false;
  }
}

// ==========================================
// 2. 绘图 API 测试
// ==========================================
async function handleFetchImageModels() {
  if (isFetchingImageModels.value) return;
  isFetchingImageModels.value = true;
  imageTestNotice.value = null;
  try {
    const proto = imageApiSettings.value.provider === 'gemini_native' ? 'gemini' : 'openai';
    const res = await fetchModelsFromApi(
      imageApiSettings.value.apiUrl,
      imageApiSettings.value.apiKey,
      {
        protocol: proto,
        proxyMode: imageApiSettings.value.useProxy ?? 'auto',
      }
    );
    if (!res.ok) {
      imageTestNotice.value = { ok: false, text: res.error };
      return;
    }
    imageApiSettings.value.availableModels = res.models;
    if (!imageApiSettings.value.model && res.models[0]) {
      imageApiSettings.value.model = res.models[0];
    }
    imageTestNotice.value = {
      ok: true,
      text: `已拉取 ${res.models.length} 个模型，可在下方列表选择绘图模型`,
    };
  } finally {
    isFetchingImageModels.value = false;
  }
}

async function handleTestImageApi() {
  if (isTestingImage.value) return;
  isTestingImage.value = true;
  imageTestNotice.value = null;
  testImagePreviewUrl.value = '';
  try {
    const res = await generateImageViaApi(
      imageApiSettings.value,
      testImagePrompt.value,
      { allowDisabledForTest: true }
    );
    if (!res.ok) {
      imageTestNotice.value = { ok: false, text: res.error };
      return;
    }
    testImagePreviewUrl.value = res.url;
    const switchHint = imageApiSettings.value.enabled
      ? ''
      : '（记得开启上方「启用聊天生图联动」才会在聊天中生效）';
    const notePart = res.note ? ` · ${res.note}` : '';
    imageTestNotice.value = {
      ok: true,
      text: `生图接口测试成功${notePart}${switchHint}`,
    };
  } finally {
    isTestingImage.value = false;
  }
}

// ==========================================
// 3. 语音 API 试听测试
// ==========================================
async function handleTestVoiceApi() {
  if (isTestingVoice.value) return;
  isTestingVoice.value = true;
  voiceTestNotice.value = null;
  try {
    const res = await synthesizeSpeechViaApi(voiceApiSettings.value, testVoiceText.value);
    if (!res.ok) {
      voiceTestNotice.value = { ok: false, text: res.error };
      return;
    }
    if (testAudioEl) {
      testAudioEl.pause();
    }
    testAudioEl = new Audio(res.audioUrl);
    await testAudioEl.play().catch(() => {});
    voiceTestNotice.value = { ok: true, text: '语音合成成功，正在播放试听' };
  } finally {
    isTestingVoice.value = false;
  }
}

// ==========================================
// 4. 预设模块操作
// ==========================================
function handleAddPreset() {
  const mode = presetModeTab.value;
  const created: ChatPreset = {
    id: createId('preset'),
    mode,
    name:
      mode === 'story'
        ? `剧情预设 ${storyPresets.value.length + 1}`
        : `聊天预设 ${chatPresets.value.length + 1}`,
    description: '',
    temperature: mode === 'story' ? 0.85 : 0.8,
    topP: 0.95,
    maxTokens: mode === 'story' ? 2048 : 1024,
    presencePenalty: 0,
    frequencyPenalty: 0,
    entries: [
      {
        id: createId('pe'),
        name: mode === 'story' ? '剧情设定' : '基础设定',
        role: 'system',
        content: '',
        enabled: true,
        order: 1,
      },
    ],
    updatedAt: Date.now(),
  };
  savePreset(created);
  editingPresetId.value = created.id;
  presetNotice.value = null;
}

function addPresetEntry() {
  if (!selectedPreset.value) return;
  const maxOrder = selectedPreset.value.entries.reduce(
    (max, e) => Math.max(max, e.order),
    0
  );
  const newEntry: PresetEntry = {
    id: createId('pe'),
    name: `新条目 ${selectedPreset.value.entries.length + 1}`,
    role: 'system',
    content: '',
    enabled: true,
    order: maxOrder + 1,
  };
  selectedPreset.value.entries.push(newEntry);
  expandedEntryIds.value[newEntry.id] = true;
  savePreset({ ...selectedPreset.value });
}

function movePresetEntry(entryId: string, direction: -1 | 1) {
  if (!selectedPreset.value) return;
  const sorted = [...selectedPreset.value.entries].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((e) => e.id === entryId);
  const swapIdx = idx + direction;
  if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
  const temp = sorted[idx];
  sorted[idx] = sorted[swapIdx];
  sorted[swapIdx] = temp;
  selectedPreset.value.entries = sorted.map((e, i) => ({
    ...e,
    order: i + 1,
  }));
  savePreset({ ...selectedPreset.value });
}

function deletePresetEntry(entryId: string) {
  if (!selectedPreset.value) return;
  selectedPreset.value.entries = selectedPreset.value.entries
    .filter((e) => e.id !== entryId)
    .map((e, i) => ({ ...e, order: i + 1 }));
  savePreset({ ...selectedPreset.value });
}

function handleExportPreset() {
  if (!selectedPreset.value) return;
  const jsonText = exportPresetToJson(selectedPreset.value);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${selectedPreset.value.name || 'preset'}.json`;
  a.click();
  URL.revokeObjectURL(url);
  presetNotice.value = { ok: true, text: '已导出预设 JSON' };
}

function handleImportPresetFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const imported = importPresetFromJson(
        text,
        file.name.replace(/\.json$/i, '') || '导入预设',
        presetModeTab.value
      );
      savePreset(imported);
      editingPresetId.value = imported.id;
      presetNotice.value = {
        ok: true,
        text: `已导入${presetModeTab.value === 'story' ? '剧情' : '聊天'}预设「${imported.name}」（${imported.entries.length} 条）`,
      };
    } catch {
      presetNotice.value = { ok: false, text: '预设 JSON 格式解析失败' };
    }
  };
  reader.readAsText(file, 'utf-8');
  input.value = '';
}

async function handleExportFullBackup() {
  if (isExportingBackup.value) return;
  isExportingBackup.value = true;
  backupNotice.value = null;
  try {
    const { jsonText, stats } = await exportFullDeviceBackup();
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mini-phone-backup-${stamp}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    await refreshStorageMetrics();
    backupNotice.value = {
      ok: true,
      text: `已导出整机备份（${stats.characterCount} 个角色 · ${stats.messageCount} 条对话 · ${stats.archiveCount} 份记忆存档）`,
    };
  } catch (err) {
    backupNotice.value = {
      ok: false,
      text: err instanceof Error ? err.message : '导出整机备份失败',
    };
  } finally {
    isExportingBackup.value = false;
  }
}

function triggerImportBackupPicker() {
  backupFileInput.value?.click();
}

function handleImportFullBackupFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  isImportingBackup.value = true;
  backupNotice.value = null;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = await importFullDeviceBackup(text);
      if (!res.ok) {
        backupNotice.value = { ok: false, text: res.error || '整机恢复失败' };
        return;
      }
      backupNotice.value = {
        ok: true,
        text: `已恢复整机数据（共 ${res.restoredKeys} 项配置与记录），聊天、记忆库与主题已同步！`,
      };
    } catch {
      backupNotice.value = { ok: false, text: '备份文件读取失败' };
    } finally {
      isImportingBackup.value = false;
    }
  };
  reader.onerror = () => {
    isImportingBackup.value = false;
    backupNotice.value = { ok: false, text: '无法读取所选文件' };
  };
  reader.readAsText(file, 'utf-8');
}

async function handleRequestPersistentStorage() {
  const granted = await ensurePersistentStoragePermission();
  await refreshStorageMetrics();
  backupNotice.value = granted
    ? { ok: true, text: '已开启浏览器持久化存储保护，常规情况下不会自动清理数据。' }
    : {
        ok: false,
        text: '浏览器未授予持久存储标志（仍会保留在本地 IndexedDB 中，建议定期导出 JSON 备份）。',
      };
}

async function handleCleanupMirrors() {
  const { freedBytes } = await cleanupStorageMirrors();
  backupNotice.value = {
    ok: true,
    text:
      freedBytes > 0
        ? `已清理 ${formatBytesLabel(freedBytes)} 旧兼容缓存，所有记录仍完整保留在本地 IndexedDB 中。`
        : '本地缓存结构很健康，无需额外清理。',
  };
}
</script>

<template>
  <section aria-label="设置应用" class="flex h-full flex-col">
    <!-- ========================================== -->
    <!-- LEVEL 1: 设置主页（4 个核心入口卡片）        -->
    <!-- ========================================== -->
    <template v-if="activeSection === 'home'">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
          @click="emit('back')"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">
          设置
        </h1>

        <div class="w-[68px]" aria-hidden="true" />
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        <!-- 0. 品牌 Logo 徽章卡片 -->
        <div class="rounded-3xl border border-theme-border bg-theme-surface p-4 shadow-[0_4px_14px_rgba(46,58,70,0.05)]">
          <div class="flex items-center gap-3.5">
            <div class="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-theme-border bg-[#FAF9F7]">
              <img
                :src="activeBrandIcon.src"
                :alt="activeBrandIcon.name"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover"
                :class="activeBrandIcon.imageClass"
              />
            </div>
            <div class="min-w-0 flex-1">
              <h2 class="text-base font-semibold text-theme-ink truncate">小窝小手机</h2>
              <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
                专属的温柔陪伴角落
              </p>
            </div>
            <button
              type="button"
              class="min-h-[40px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95 whitespace-nowrap"
              @click="handlePreviewBrandSplash"
            >
              试看开屏
            </button>
          </div>
        </div>

        <!-- 1. 聊天 API -->
        <button
          type="button"
          class="flex min-h-[72px] w-full items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-4 text-left shadow-[0_4px_14px_rgba(46,58,70,0.05)] transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="openSection('chat_api')"
        >
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
            <MessageSquare :size="20" :stroke-width="1.9" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-sm font-semibold text-theme-ink">聊天 API</h2>
            <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
              {{ activeChatApiProfile?.name || '默认配置' }} · {{ activeChatApiProfile?.model || '未配置模型' }}
            </p>
          </div>
          <ChevronRight :size="18" class="shrink-0 text-theme-ink-muted" />
        </button>

        <!-- 1.5 记忆总结 API -->
        <button
          type="button"
          class="flex min-h-[72px] w-full items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-4 text-left shadow-[0_4px_14px_rgba(46,58,70,0.05)] transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="openSection('memory_api')"
        >
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
            <Brain :size="20" :stroke-width="1.9" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-sm font-semibold text-theme-ink">记忆总结 API</h2>
            <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
              {{ aiSettings.model || '未配置独立模型（总结时将使用本地兜底）' }}
            </p>
          </div>
          <ChevronRight :size="18" class="shrink-0 text-theme-ink-muted" />
        </button>

        <!-- 2. 绘图 API -->
        <button
          type="button"
          class="flex min-h-[72px] w-full items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-4 text-left shadow-[0_4px_14px_rgba(46,58,70,0.05)] transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="openSection('image_api')"
        >
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
            <ImageIcon :size="20" :stroke-width="1.9" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-sm font-semibold text-theme-ink">绘图 API</h2>
            <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
              {{ imageApiSettings.enabled ? '已开启' : '未开启' }} · {{ imageApiSettings.model || '未配置模型' }}
            </p>
          </div>
          <ChevronRight :size="18" class="shrink-0 text-theme-ink-muted" />
        </button>

        <!-- 3. 语音 API -->
        <button
          type="button"
          class="flex min-h-[72px] w-full items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-4 text-left shadow-[0_4px_14px_rgba(46,58,70,0.05)] transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="openSection('voice_api')"
        >
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
            <Mic :size="20" :stroke-width="1.9" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-sm font-semibold text-theme-ink">语音 API</h2>
            <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
              {{ voiceApiSettings.enabled ? '已开启' : '未开启' }} · {{ voiceApiSettings.provider === 'minimax' ? 'MiniMax' : 'OpenAI TTS' }}
            </p>
          </div>
          <ChevronRight :size="18" class="shrink-0 text-theme-ink-muted" />
        </button>

        <!-- 4. 预设 -->
        <button
          type="button"
          class="flex min-h-[72px] w-full items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-4 text-left shadow-[0_4px_14px_rgba(46,58,70,0.05)] transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="openSection('presets')"
        >
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
            <Layers :size="20" :stroke-width="1.9" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-sm font-semibold text-theme-ink">预设</h2>
            <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
              聊天：{{ activeChatPreset?.name || '默认' }} · 剧情：{{ activeStoryPreset?.name || '默认' }}
            </p>
          </div>
          <ChevronRight :size="18" class="shrink-0 text-theme-ink-muted" />
        </button>

        <!-- 5. 时间管理 -->
        <button
          type="button"
          class="flex min-h-[72px] w-full items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-4 text-left shadow-[0_4px_14px_rgba(46,58,70,0.05)] transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="openSection('time')"
        >
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
            <Clock :size="20" :stroke-width="1.9" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-sm font-semibold text-theme-ink">时间管理</h2>
            <p class="mt-0.5 text-xs text-theme-ink-muted truncate tabular-nums">
              {{ timeSettings.mode === 'virtual' ? '虚拟时间' : '现实时间' }} · {{ formatClockHHmm(activeDisplayDate) }}
            </p>
          </div>
          <ChevronRight :size="18" class="shrink-0 text-theme-ink-muted" />
        </button>

        <!-- 6. 数据备份与存储 -->
        <button
          type="button"
          class="flex min-h-[72px] w-full items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-4 text-left shadow-[0_4px_14px_rgba(46,58,70,0.05)] transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="openSection('backup')"
        >
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
            <Database :size="20" :stroke-width="1.9" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-sm font-semibold text-theme-ink">数据备份与存储</h2>
            <p class="mt-0.5 text-xs text-theme-ink-muted truncate tabular-nums">
              {{ storageMetrics.backend === 'indexeddb' ? '本地大容量数据库' : '兼容存储' }} · {{ dataInventory.messages }} 条消息 / {{ dataInventory.archives }} 份记忆
            </p>
          </div>
          <ChevronRight :size="18" class="shrink-0 text-theme-ink-muted" />
        </button>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2A: 聊天 API（多套方案 + 拉取模型 + 测试） -->
    <!-- ========================================== -->
    <template v-else-if="activeSection === 'chat_api'">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="activeSection = 'home'"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">聊天 API</h1>

        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="handleAddChatApiProfile"
        >
          <Plus :size="16" />
          <span class="whitespace-nowrap shrink-0">新增</span>
        </button>
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <!-- Saved Profiles Switcher -->
        <div class="space-y-2">
          <div
            v-for="prof in chatApiProfiles"
            :key="prof.id"
            class="flex items-center justify-between gap-2 rounded-2xl border p-3 transition-colors"
            :class="
              editingProfileId === prof.id
                ? 'border-theme-accent bg-theme-surface'
                : 'border-theme-border bg-theme-surface-soft/70'
            "
          >
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="editingProfileId = prof.id; chatApiNotice = null"
            >
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-semibold text-theme-ink truncate">{{ prof.name }}</span>
                <span
                  v-if="activeChatApiId === prof.id"
                  class="shrink-0 text-[11px] font-medium text-theme-accent-deep"
                >
                  · 当前启用
                </span>
              </div>
              <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
                {{ prof.model || '未填模型' }}
              </p>
            </button>

            <div class="flex shrink-0 items-center gap-1">
              <button
                v-if="activeChatApiId !== prof.id"
                type="button"
                class="min-h-[36px] rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep"
                @click="setActiveChatApi(prof.id)"
              >
                启用
              </button>
              <button
                v-if="chatApiProfiles.length > 1"
                type="button"
                aria-label="删除配置方案"
                class="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-theme-ink-muted hover:text-[#B4534B]"
                @click="deleteChatApiProfile(prof.id); editingProfileId = activeChatApiId"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
        </div>

        <!-- Profile Form -->
        <div
          v-if="selectedProfile"
          class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4"
        >
          <div
            v-if="activeChatApiId !== selectedProfile.id"
            class="flex items-center justify-between gap-2 rounded-2xl border border-theme-accent/40 bg-theme-tint px-3 py-2 text-[11px]"
          >
            <span class="min-w-0 flex-1 text-theme-accent-deep">
              正在编辑「{{ selectedProfile.name }}」，但外部聊天与剧情当前使用的是「{{ activeChatApiProfile?.name }}」
            </span>
            <button
              type="button"
              class="shrink-0 rounded-lg bg-theme-accent px-2.5 py-1 font-medium text-theme-on-accent"
              @click="setActiveChatApi(selectedProfile.id)"
            >
              立即启用
            </button>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">方案名称</label>
            <input
              v-model="selectedProfile.name"
              type="text"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">接口协议</label>
              <select
                v-model="selectedProfile.protocol"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
              >
                <option value="auto">智能识别（推荐）</option>
                <option value="openai">OpenAI 兼容 / 中转站</option>
                <option value="gemini">Google Gemini 原生</option>
                <option value="claude">Anthropic Claude 原生</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">连接方式（避开跨域）</label>
              <select
                v-model="selectedProfile.useProxy"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
              >
                <option value="auto">自动（优先本地转发）</option>
                <option value="proxy">强制本地转发</option>
                <option value="direct">仅浏览器直连</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">API 接口地址</label>
            <input
              v-model="selectedProfile.apiUrl"
              type="url"
              placeholder="https://中转域名/v1 或完整接口地址"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
            <p
              v-if="previewChatEndpoint"
              class="mt-1 truncate text-[10.5px] text-theme-ink-muted"
            >
              实际请求地址：{{ previewChatEndpoint }}
            </p>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">API Key（仅存本地）</label>
            <input
              v-model="selectedProfile.apiKey"
              type="password"
              placeholder="sk-..."
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <div class="flex items-center justify-between gap-2">
              <label class="text-xs font-medium text-theme-accent-deep">模型名称</label>
              <button
                type="button"
                :disabled="isFetchingModels"
                class="flex items-center gap-1 rounded-lg bg-theme-tint px-2.5 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-50"
                @click="handleFetchModels"
              >
                <RefreshCw :size="12" :class="isFetchingModels ? 'animate-spin' : ''" />
                <span>{{ isFetchingModels ? '拉取中...' : '拉取模型列表' }}</span>
              </button>
            </div>
            <input
              v-model="selectedProfile.model"
              type="text"
              placeholder="例如：gpt-4o-mini / gemini-2.5-pro / claude-sonnet-4"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
            <template v-if="selectedProfile.availableModels && selectedProfile.availableModels.length > 0">
              <input
                v-if="selectedProfile.availableModels.length > 8"
                v-model="chatModelSearch"
                type="text"
                :placeholder="`搜索已拉取的 ${selectedProfile.availableModels.length} 个模型...`"
                class="mt-2 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-1.5 text-[11px] text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
              <select
                v-model="selectedProfile.model"
                class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-tint/60 px-3 py-2 text-xs text-theme-ink focus:outline-none"
              >
                <option value="" disabled>
                  从已拉取模型中选择（共 {{ filteredChatModels.length }} 个）...
                </option>
                <option v-for="m in filteredChatModels" :key="m" :value="m">
                  {{ m }}
                </option>
              </select>
            </template>
          </div>

          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">Temperature</label>
              <input
                v-model.number="selectedProfile.temperature"
                type="number"
                step="0.1"
                min="0"
                max="2"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">Top P</label>
              <input
                v-model.number="selectedProfile.topP"
                type="number"
                step="0.05"
                min="0"
                max="1"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">Max Tokens</label>
              <input
                v-model.number="selectedProfile.maxTokens"
                type="number"
                step="64"
                min="64"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-2 rounded-2xl border border-theme-border bg-theme-bg/70 p-2.5 text-xs">
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <div>
                <p class="font-medium text-theme-ink">流式传输 (SSE)</p>
                <p class="text-[10.5px] text-theme-ink-muted">推荐开启，避免剧情长文生成超时断连</p>
              </div>
              <input
                type="checkbox"
                :checked="selectedProfile.useStream !== false"
                class="h-4 w-4 accent-[var(--phone-accent,#6E859B)]"
                @change="selectedProfile.useStream = ($event.target as HTMLInputElement).checked"
              />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2 border-t border-dashed border-theme-border pt-2">
              <div>
                <p class="font-medium text-theme-ink">400 自动兼容降级重试</p>
                <p class="text-[10.5px] text-theme-ink-muted">遇 400 自动剔除不兼容参数并合并多条 system</p>
              </div>
              <input
                type="checkbox"
                :checked="selectedProfile.autoCompatRetry !== false"
                class="h-4 w-4 accent-[var(--phone-accent,#6E859B)]"
                @change="selectedProfile.autoCompatRetry = ($event.target as HTMLInputElement).checked"
              />
            </label>
          </div>

          <div class="flex gap-2 pt-1">
            <button
              type="button"
              :disabled="isTestingChatApi"
              class="min-h-[42px] flex-1 rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-50"
              @click="handleTestChatApi"
            >
              {{ isTestingChatApi ? '测试中...' : '测试连接（含剧情参数）' }}
            </button>
            <button
              v-if="activeChatApiId !== selectedProfile.id"
              type="button"
              class="min-h-[42px] flex-1 rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent"
              @click="setActiveChatApi(selectedProfile.id)"
            >
              设为当前使用
            </button>
          </div>

          <p
            v-if="chatApiNotice"
            class="rounded-xl px-3 py-2 text-xs break-words"
            :class="
              chatApiNotice.ok
                ? 'bg-theme-tint text-theme-accent-deep'
                : 'bg-[#F7ECEA] text-[#8C453E]'
            "
          >
            {{ chatApiNotice.text }}
          </p>
        </div>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2B: 绘图 API                         -->
    <!-- ========================================== -->
    <template v-else-if="activeSection === 'image_api'">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="activeSection = 'home'"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">绘图 API</h1>

        <div class="w-[68px]" aria-hidden="true" />
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <div class="flex items-center justify-between rounded-2xl border border-theme-border bg-theme-surface px-4 py-3">
          <div>
            <p class="text-sm font-semibold text-theme-ink">启用聊天生图联动</p>
            <p class="text-xs text-theme-ink-muted">未开启时仍可直接点下方「测试生图」验证配置</p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="imageApiSettings.enabled"
            class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200"
            :class="imageApiSettings.enabled ? 'bg-theme-accent' : 'bg-theme-border'"
            @click="imageApiSettings.enabled = !imageApiSettings.enabled"
          >
            <span
              class="inline-block h-6 w-6 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
              :class="imageApiSettings.enabled ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">接口类型</label>
              <select
                v-model="imageApiSettings.provider"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
              >
                <option value="auto">智能兼容（OpenAI / Nano-Banana / 中转）</option>
                <option value="openai_compatible">OpenAI 标准生图 (/images/generations)</option>
                <option value="chat_proxy">对话式生图 (/chat/completions · Nano-Banana)</option>
                <option value="gemini_native">Gemini 原生生图 (:generateContent)</option>
                <option value="siliconflow">硅基流动 / Flux / Kolors (image_size)</option>
                <option value="custom">自定义兼容接口</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">连接方式</label>
              <select
                v-model="imageApiSettings.useProxy"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
              >
                <option value="auto">自动（优先本地转发）</option>
                <option value="proxy">强制本地转发</option>
                <option value="direct">仅浏览器直连</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">API 接口地址</label>
            <input
              v-model="imageApiSettings.apiUrl"
              type="url"
              placeholder="https://中转域名/v1 或完整生图/对话地址"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:outline-none"
            />
            <p
              v-if="previewImageEndpoint"
              class="mt-1 truncate text-[10.5px] text-theme-ink-muted"
            >
              实际生图地址：{{ previewImageEndpoint }}
            </p>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">API Key</label>
            <input
              v-model="imageApiSettings.apiKey"
              type="password"
              placeholder="sk-..."
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:outline-none"
            />
          </div>

          <div>
            <div class="flex items-center justify-between gap-2">
              <label class="text-xs font-medium text-theme-accent-deep">模型名称</label>
              <button
                type="button"
                :disabled="isFetchingImageModels"
                class="flex items-center gap-1 rounded-lg bg-theme-tint px-2.5 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-50"
                @click="handleFetchImageModels"
              >
                <RefreshCw :size="12" :class="isFetchingImageModels ? 'animate-spin' : ''" />
                <span>{{ isFetchingImageModels ? '拉取中...' : '拉取模型' }}</span>
              </button>
            </div>
            <input
              v-model="imageApiSettings.model"
              type="text"
              placeholder="例如：nano-banana / dall-e-3 / gemini-2.5-flash-image"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
            />
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              <button
                v-for="presetModel in ['nano-banana', 'nano-banana-pro', 'gemini-2.5-flash-image', 'dall-e-3']"
                :key="presetModel"
                type="button"
                class="rounded-lg border border-theme-border bg-theme-bg px-2 py-0.5 text-[10.5px] text-theme-ink-muted hover:bg-theme-tint hover:text-theme-accent-deep"
                @click="imageApiSettings.model = presetModel"
              >
                {{ presetModel }}
              </button>
            </div>
            <select
              v-if="imageApiSettings.availableModels && imageApiSettings.availableModels.length > 0"
              v-model="imageApiSettings.model"
              class="mt-2 w-full rounded-xl border border-theme-border bg-theme-tint/60 px-3 py-2 text-xs text-theme-ink focus:outline-none"
            >
              <option value="" disabled>从已拉取模型中选择...</option>
              <option v-for="m in imageApiSettings.availableModels" :key="m" :value="m">
                {{ m }}
              </option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">默认尺寸 / 比例</label>
            <select
              v-model="imageApiSettings.size"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
            >
              <option value="none">不传尺寸参数（最兼容 Nano-Banana / 部分中转）</option>
              <option value="1:1">1:1（比例参数）</option>
              <option value="3:4">3:4 竖图（比例参数）</option>
              <option value="4:3">4:3 横图（比例参数）</option>
              <option value="9:16">9:16 竖屏</option>
              <option value="16:9">16:9 横屏</option>
              <option value="1024x1024">1024x1024（标准像素）</option>
              <option value="768x1024">768x1024（竖图像素）</option>
              <option value="1024x768">1024x768（横图像素）</option>
            </select>
          </div>
        </div>

        <!-- Test Image API -->
        <div class="space-y-2.5 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <label class="block text-xs font-medium text-theme-accent-deep">测试生图提示词</label>
          <input
            v-model="testImagePrompt"
            type="text"
            class="w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
          />
          <button
            type="button"
            :disabled="isTestingImage"
            class="min-h-[42px] w-full rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent disabled:opacity-50"
            @click="handleTestImageApi"
          >
            {{ isTestingImage ? '生成中...' : '测试生图' }}
          </button>

          <p
            v-if="imageTestNotice"
            class="rounded-xl px-3 py-2 text-xs break-words"
            :class="imageTestNotice.ok ? 'bg-theme-tint text-theme-accent-deep' : 'bg-[#F7ECEA] text-[#8C453E]'"
          >
            {{ imageTestNotice.text }}
          </p>

          <img
            v-if="testImagePreviewUrl"
            :src="testImagePreviewUrl"
            alt="生图测试预览"
            referrerPolicy="no-referrer"
            class="w-full rounded-2xl border border-theme-border object-cover"
          />
        </div>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2C: 语音 API                         -->
    <!-- ========================================== -->
    <template v-else-if="activeSection === 'voice_api'">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="activeSection = 'home'"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">语音 API</h1>

        <div class="w-[68px]" aria-hidden="true" />
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <div class="flex items-center justify-between rounded-2xl border border-theme-border bg-theme-surface px-4 py-3">
          <div>
            <p class="text-sm font-semibold text-theme-ink">启用语音条真实合成</p>
            <p class="text-xs text-theme-ink-muted">点击聊天室语音气泡时自动合成播报</p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="voiceApiSettings.enabled"
            class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200"
            :class="voiceApiSettings.enabled ? 'bg-theme-accent' : 'bg-theme-border'"
            @click="voiceApiSettings.enabled = !voiceApiSettings.enabled"
          >
            <span
              class="inline-block h-6 w-6 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
              :class="voiceApiSettings.enabled ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">语音服务类型</label>
            <select
              v-model="voiceApiSettings.provider"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
            >
              <option value="openai_tts">OpenAI 兼容 TTS (/audio/speech)</option>
              <option value="minimax">MiniMax 语音合成 (T2A v2)</option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">API 接口地址</label>
            <input
              v-model="voiceApiSettings.apiUrl"
              type="url"
              :placeholder="
                voiceApiSettings.provider === 'minimax'
                  ? 'https://api.minimax.chat/v1/t2a_v2'
                  : 'https://api.openai.com/v1/audio/speech'
              "
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">API Key</label>
            <input
              v-model="voiceApiSettings.apiKey"
              type="password"
              placeholder="输入密钥"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
            />
          </div>

          <div v-if="voiceApiSettings.provider === 'minimax'">
            <label class="block text-xs font-medium text-theme-accent-deep">MiniMax Group ID</label>
            <input
              v-model="voiceApiSettings.groupId"
              type="text"
              placeholder="填写 GroupId"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">模型</label>
              <input
                v-model="voiceApiSettings.model"
                type="text"
                :placeholder="voiceApiSettings.provider === 'minimax' ? 'speech-01-turbo' : 'tts-1'"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">音色 ID</label>
              <input
                v-model="voiceApiSettings.voiceId"
                type="text"
                :placeholder="voiceApiSettings.provider === 'minimax' ? 'male-qn-qingse' : 'alloy'"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">语速</label>
              <input
                v-model.number="voiceApiSettings.speed"
                type="number"
                step="0.1"
                min="0.5"
                max="2"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
          </div>
        </div>

        <!-- Test Voice API -->
        <div class="space-y-2.5 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <label class="block text-xs font-medium text-theme-accent-deep">试听文本</label>
          <input
            v-model="testVoiceText"
            type="text"
            class="w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
          />
          <button
            type="button"
            :disabled="isTestingVoice"
            class="min-h-[42px] w-full rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent disabled:opacity-50"
            @click="handleTestVoiceApi"
          >
            {{ isTestingVoice ? '合成中...' : '试听测试' }}
          </button>

          <p
            v-if="voiceTestNotice"
            class="rounded-xl px-3 py-2 text-xs"
            :class="voiceTestNotice.ok ? 'bg-theme-tint text-theme-accent-deep' : 'bg-[#F7ECEA] text-[#8C453E]'"
          >
            {{ voiceTestNotice.text }}
          </p>
        </div>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2D: 预设（多条目 + 开关排序 + JSON导入导出） -->
    <!-- ========================================== -->
    <template v-else-if="activeSection === 'presets'">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="activeSection = 'home'"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">预设</h1>

        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="handleAddPreset"
        >
          <Plus :size="16" />
          <span class="whitespace-nowrap shrink-0">新增</span>
        </button>
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <!-- Segmented Mode Tabs: 聊天模式预设 / 剧情模式预设 -->
        <div class="grid grid-cols-2 rounded-2xl border border-theme-border bg-theme-surface-soft p-1">
          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-semibold transition-colors"
            :class="
              presetModeTab === 'chat'
                ? 'bg-theme-surface text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="switchPresetModeTab('chat')"
          >
            聊天模式预设
          </button>
          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-semibold transition-colors"
            :class="
              presetModeTab === 'story'
                ? 'bg-theme-surface text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="switchPresetModeTab('story')"
          >
            剧情模式预设
          </button>
        </div>

        <!-- Import / Export JSON Bar -->
        <input
          ref="presetFileInput"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleImportPresetFile"
        />
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            class="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep"
            @click="presetFileInput?.click()"
          >
            <Upload :size="14" />
            <span>导入 JSON</span>
          </button>
          <button
            type="button"
            :disabled="!selectedPreset"
            class="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-surface text-xs font-medium text-theme-accent-deep disabled:opacity-45"
            @click="handleExportPreset"
          >
            <Download :size="14" />
            <span>导出 JSON</span>
          </button>
        </div>

        <p
          v-if="presetNotice"
          class="rounded-xl px-3 py-2 text-xs"
          :class="presetNotice.ok ? 'bg-theme-tint text-theme-accent-deep' : 'bg-[#F7ECEA] text-[#8C453E]'"
        >
          {{ presetNotice.text }}
        </p>

        <!-- Saved Presets Switcher -->
        <div class="space-y-2">
          <div
            v-for="p in visiblePresets"
            :key="p.id"
            class="flex items-center justify-between gap-2 rounded-2xl border p-3 transition-colors"
            :class="
              editingPresetId === p.id
                ? 'border-theme-accent bg-theme-surface'
                : 'border-theme-border bg-theme-surface-soft/70'
            "
          >
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="editingPresetId = p.id"
            >
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-semibold text-theme-ink truncate">{{ p.name }}</span>
                <span
                  v-if="activePresetIdForMode === p.id"
                  class="shrink-0 text-[11px] font-medium text-theme-accent-deep"
                >
                  · 当前启用
                </span>
              </div>
              <p class="mt-0.5 text-xs text-theme-ink-muted tabular-nums">
                {{ p.entries.filter((e) => e.enabled).length }} / {{ p.entries.length }} 条启用 · Temp {{ p.temperature }}
              </p>
            </button>

            <div class="flex shrink-0 items-center gap-1">
              <button
                v-if="activePresetIdForMode !== p.id"
                type="button"
                class="min-h-[36px] rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep"
                @click="setActivePreset(p.id, presetModeTab)"
              >
                启用
              </button>
              <button
                v-if="visiblePresets.length > 1"
                type="button"
                aria-label="删除预设"
                class="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-theme-ink-muted hover:text-[#B4534B]"
                @click="deletePreset(p.id); editingPresetId = activePresetIdForMode"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
        </div>

        <!-- Preset Editor -->
        <div
          v-if="selectedPreset"
          class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4"
        >
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">预设名称</label>
            <input
              v-model="selectedPreset.name"
              type="text"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">Temperature</label>
              <input
                v-model.number="selectedPreset.temperature"
                type="number"
                step="0.1"
                min="0"
                max="2"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">Top P</label>
              <input
                v-model.number="selectedPreset.topP"
                type="number"
                step="0.05"
                min="0"
                max="1"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">Max Tokens</label>
              <input
                v-model.number="selectedPreset.maxTokens"
                type="number"
                step="64"
                min="64"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">Presence Penalty</label>
              <input
                v-model.number="selectedPreset.presencePenalty"
                type="number"
                step="0.1"
                min="-2"
                max="2"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">Frequency Penalty</label>
              <input
                v-model.number="selectedPreset.frequencyPenalty"
                type="number"
                step="0.1"
                min="-2"
                max="2"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <!-- Entries List -->
          <div class="border-t border-dashed border-theme-border pt-3">
            <div class="mb-2 flex items-center justify-between">
              <span class="text-xs font-semibold text-theme-accent-deep">提示词条目（按顺序注入）</span>
              <button
                type="button"
                class="flex items-center gap-1 rounded-lg bg-theme-tint px-2.5 py-1 text-xs font-medium text-theme-accent-deep"
                @click="addPresetEntry"
              >
                <Plus :size="13" />
                <span>添加条目</span>
              </button>
            </div>

            <div class="space-y-2">
              <div
                v-for="(entry, idx) in sortedPresetEntries"
                :key="entry.id"
                class="rounded-2xl border border-theme-border bg-theme-surface-soft/80 p-2.5"
              >
                <div class="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    @click="expandedEntryIds[entry.id] = !expandedEntryIds[entry.id]"
                  >
                    <ChevronDown
                      :size="14"
                      class="shrink-0 text-theme-accent transition-transform"
                      :class="expandedEntryIds[entry.id] ? 'rotate-180' : ''"
                    />
                    <span class="text-xs font-medium text-theme-ink truncate">
                      {{ entry.name }}
                    </span>
                    <span class="shrink-0 text-[11px] text-theme-ink-muted">
                      · {{ entry.role }}
                    </span>
                  </button>

                  <div class="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label="上移条目"
                      :disabled="idx === 0"
                      class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover disabled:opacity-30"
                      @click="movePresetEntry(entry.id, -1)"
                    >
                      <ArrowUp :size="13" />
                    </button>
                    <button
                      type="button"
                      aria-label="下移条目"
                      :disabled="idx === sortedPresetEntries.length - 1"
                      class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover disabled:opacity-30"
                      @click="movePresetEntry(entry.id, 1)"
                    >
                      <ArrowDown :size="13" />
                    </button>
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="entry.enabled"
                      aria-label="开关条目"
                      class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150"
                      :class="entry.enabled ? 'bg-theme-accent' : 'bg-theme-border'"
                      @click="entry.enabled = !entry.enabled"
                    >
                      <span
                        class="inline-block h-4 w-4 rounded-full bg-theme-bg transition-transform duration-150"
                        :class="entry.enabled ? 'translate-x-4' : 'translate-x-0'"
                      />
                    </button>
                    <button
                      type="button"
                      aria-label="删除条目"
                      class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:text-[#B4534B]"
                      @click="deletePresetEntry(entry.id)"
                    >
                      <Trash2 :size="13" />
                    </button>
                  </div>
                </div>

                <div v-if="expandedEntryIds[entry.id]" class="mt-2.5 space-y-2 border-t border-dashed border-theme-border pt-2.5">
                  <div class="grid grid-cols-2 gap-2">
                    <input
                      v-model="entry.name"
                      type="text"
                      placeholder="条目名称"
                      class="rounded-xl border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink focus:outline-none"
                    />
                    <select
                      v-model="entry.role"
                      class="rounded-xl border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink focus:outline-none"
                    >
                      <option value="system">system</option>
                      <option value="user">user</option>
                      <option value="assistant">assistant</option>
                    </select>
                  </div>
                  <textarea
                    v-model="entry.content"
                    rows="3"
                    placeholder="输入提示词内容..."
                    class="w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs leading-relaxed text-theme-ink focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2E: 时间管理（现实时间 / 虚拟时间互斥开关） -->
    <!-- ========================================== -->
    <template v-else-if="activeSection === 'time'">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="activeSection = 'home'"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">时间管理</h1>

        <div class="w-[68px]" aria-hidden="true" />
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <!-- Live Time Preview -->
        <div class="rounded-3xl border border-theme-border bg-theme-surface px-4 py-4 text-center">
          <p class="text-xs font-medium text-theme-ink-muted">
            当前生效：{{ timeSettings.mode === 'virtual' ? '虚拟时间（自动走表中）' : '现实系统时间' }}
          </p>
          <p class="mt-1.5 text-xl font-semibold tracking-tight text-theme-ink tabular-nums">
            {{ formatFullDateTime(activeDisplayDate) }}
          </p>
          <p class="mt-1 text-[11px] text-theme-ink-muted">
            已同步至顶部状态栏、聊天室与剧情模式上下文
          </p>
        </div>

        <!-- Real Time Switch -->
        <div class="flex items-center justify-between rounded-2xl border border-theme-border bg-theme-surface px-4 py-3.5">
          <div class="min-w-0 pr-3">
            <p class="text-sm font-semibold text-theme-ink">现实时间</p>
            <p class="mt-0.5 text-xs text-theme-ink-muted">
              读取现实系统时间并实时显示
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="启用现实时间"
            :aria-checked="timeSettings.mode === 'real'"
            class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200"
            :class="timeSettings.mode === 'real' ? 'bg-theme-accent' : 'bg-theme-border'"
            @click="toggleExclusiveTimeSwitch('real')"
          >
            <span
              class="inline-block h-6 w-6 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
              :class="timeSettings.mode === 'real' ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <!-- Virtual Time Switch + Custom DateTime Picker -->
        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <div class="flex items-center justify-between">
            <div class="min-w-0 pr-3">
              <p class="text-sm font-semibold text-theme-ink">虚拟时间</p>
              <p class="mt-0.5 text-xs text-theme-ink-muted">
                自定义日期与时刻，确认后从该时刻起自动走表
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="启用虚拟时间"
              :aria-checked="timeSettings.mode === 'virtual'"
              class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200"
              :class="timeSettings.mode === 'virtual' ? 'bg-theme-accent' : 'bg-theme-border'"
              @click="toggleExclusiveTimeSwitch('virtual')"
            >
              <span
                class="inline-block h-6 w-6 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
                :class="timeSettings.mode === 'virtual' ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div class="border-t border-dashed border-theme-border pt-3 space-y-2.5">
            <label class="block text-xs font-medium text-theme-accent-deep">
              设置虚拟起始时间
            </label>
            <input
              v-model="virtualDatetimeInput"
              type="datetime-local"
              class="w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
            />
            <button
              type="button"
              class="min-h-[42px] w-full rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent transition-opacity hover:opacity-95"
              @click="handleApplyVirtualTime"
            >
              设定并开启虚拟时间
            </button>
          </div>

          <p
            v-if="timeNotice"
            class="rounded-xl px-3 py-2 text-xs"
            :class="timeNotice.ok ? 'bg-theme-tint text-theme-accent-deep' : 'bg-[#F7ECEA] text-[#8C453E]'"
          >
            {{ timeNotice.text }}
          </p>
        </div>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2F: 记忆总结 API                     -->
    <!-- ========================================== -->
    <template v-else-if="activeSection === 'memory_api'">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="activeSection = 'home'"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">记忆总结 API</h1>

        <div class="w-[68px]" aria-hidden="true" />
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <div class="rounded-2xl border border-theme-border bg-theme-surface px-4 py-3">
          <p class="text-xs leading-relaxed text-theme-ink-muted">
            用于「记忆库」与聊天室 / 剧情模式一键总结时的三层记忆提炼。若未填写完整参数，系统会自动使用本地轻量摘要作为兜底。
          </p>
        </div>

        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">接口协议</label>
              <select
                v-model="aiSettings.protocol"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
              >
                <option value="auto">智能识别</option>
                <option value="openai">OpenAI 兼容</option>
                <option value="gemini">Gemini 原生</option>
                <option value="claude">Claude 原生</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">连接方式</label>
              <select
                v-model="aiSettings.useProxy"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
              >
                <option value="auto">自动（优先本地转发）</option>
                <option value="proxy">强制本地转发</option>
                <option value="direct">仅浏览器直连</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">API 接口地址</label>
            <input
              v-model="aiSettings.apiUrl"
              type="url"
              placeholder="https://api.openai.com/v1/chat/completions"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">API Key（仅存本地）</label>
            <input
              v-model="aiSettings.apiKey"
              type="password"
              placeholder="sk-..."
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <div class="flex items-center justify-between gap-2">
              <label class="text-xs font-medium text-theme-accent-deep">模型名称</label>
              <button
                type="button"
                :disabled="isFetchingMemoryModels"
                class="flex items-center gap-1 rounded-lg bg-theme-tint px-2.5 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-50"
                @click="handleFetchMemoryModels"
              >
                <RefreshCw :size="12" :class="isFetchingMemoryModels ? 'animate-spin' : ''" />
                <span>{{ isFetchingMemoryModels ? '拉取中...' : '拉取模型列表' }}</span>
              </button>
            </div>
            <input
              v-model="aiSettings.model"
              type="text"
              placeholder="例如：gpt-4o-mini / deepseek-chat"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
            <select
              v-if="aiSettings.availableModels && aiSettings.availableModels.length > 0"
              v-model="aiSettings.model"
              class="mt-2 w-full rounded-xl border border-theme-border bg-theme-tint/60 px-3 py-2 text-xs text-theme-ink focus:outline-none"
            >
              <option value="" disabled>从已拉取模型中选择...</option>
              <option v-for="m in aiSettings.availableModels" :key="m" :value="m">
                {{ m }}
              </option>
            </select>
          </div>

          <div class="flex gap-2 pt-1">
            <button
              type="button"
              :disabled="isTestingMemoryApi"
              class="min-h-[42px] flex-1 rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent disabled:opacity-50"
              @click="handleTestMemoryApi"
            >
              {{ isTestingMemoryApi ? '测试中...' : '测试连接' }}
            </button>
            <button
              type="button"
              class="min-h-[42px] flex-1 rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="handleSyncChatApiToMemory"
            >
              同步当前聊天 API
            </button>
          </div>

          <p
            v-if="memoryApiNotice"
            class="rounded-xl px-3 py-2 text-xs"
            :class="
              memoryApiNotice.ok
                ? 'bg-theme-tint text-theme-accent-deep'
                : 'bg-[#F7ECEA] text-[#8C453E]'
            "
          >
            {{ memoryApiNotice.text }}
          </p>
        </div>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2G: 数据备份与存储（IndexedDB + 整机导入导出） -->
    <!-- ========================================== -->
    <template v-else-if="activeSection === 'backup'">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="activeSection = 'home'"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">数据备份与存储</h1>

        <button
          type="button"
          aria-label="刷新存储统计"
          class="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="refreshStorageMetrics()"
        >
          <RefreshCw :size="16" />
        </button>
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <!-- Storage Quota Card -->
        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Database :size="17" class="text-theme-accent-deep" />
              <h2 class="text-sm font-semibold text-theme-ink">本地大容量数据库状态</h2>
            </div>
            <span
              class="rounded-lg px-2 py-0.5 text-[11px] font-medium"
              :class="
                storageMetrics.backend === 'indexeddb'
                  ? 'bg-theme-tint text-theme-accent-deep'
                  : 'bg-[#F7ECEA] text-[#8C453E]'
              "
            >
              {{ storageMetrics.backend === 'indexeddb' ? 'IndexedDB 已启用' : '仅兼容缓存' }}
            </span>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs text-theme-ink-muted tabular-nums">
              <span>已使用空间</span>
              <span>
                {{ formatBytesLabel(storageMetrics.usageBytes) }}
                <template v-if="storageMetrics.quotaBytes > 0">
                  / {{ formatBytesLabel(storageMetrics.quotaBytes) }}
                </template>
              </span>
            </div>
            <div class="h-2 w-full overflow-hidden rounded-full bg-theme-surface-muted">
              <div
                class="h-full rounded-full bg-theme-accent transition-all duration-300"
                :style="{ width: `${storagePercent}%` }"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-1 text-center">
            <div class="rounded-2xl border border-theme-border bg-theme-bg p-2.5">
              <p class="text-base font-bold text-theme-ink tabular-nums">{{ dataInventory.messages }}</p>
              <p class="text-[11px] text-theme-ink-muted">单聊 / 剧情 / 群聊消息</p>
            </div>
            <div class="rounded-2xl border border-theme-border bg-theme-bg p-2.5">
              <p class="text-base font-bold text-theme-ink tabular-nums">{{ dataInventory.archives }}</p>
              <p class="text-[11px] text-theme-ink-muted">记忆库存档</p>
            </div>
            <div class="rounded-2xl border border-theme-border bg-theme-bg p-2.5">
              <p class="text-base font-bold text-theme-ink tabular-nums">{{ dataInventory.characters }}</p>
              <p class="text-[11px] text-theme-ink-muted">已建角色卡</p>
            </div>
            <div class="rounded-2xl border border-theme-border bg-theme-bg p-2.5">
              <p class="text-base font-bold text-theme-ink tabular-nums">{{ dataInventory.assets }}</p>
              <p class="text-[11px] text-theme-ink-muted">主题与表情包资源</p>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft/70 px-3 py-2">
            <div class="flex items-center gap-1.5 text-xs text-theme-ink-muted">
              <ShieldCheck :size="15" :class="storageMetrics.persistent ? 'text-[#4C6854]' : 'text-theme-ink-muted'" />
              <span>{{ storageMetrics.persistent ? '持久化保护已开启' : '未锁定持久存储保护' }}</span>
            </div>
            <button
              v-if="!storageMetrics.persistent"
              type="button"
              class="rounded-lg bg-theme-tint px-2.5 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="handleRequestPersistentStorage"
            >
              申请保护
            </button>
          </div>
        </div>

        <!-- Full Device Backup Export / Import -->
        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <h2 class="text-sm font-semibold text-theme-ink">整机数据导出与恢复</h2>
          <p class="text-xs leading-relaxed text-theme-ink-muted">
            将聊天记录、剧情、记忆库、角色卡、面具、世界书、API 配置、主题与学不学词库打包为一个本地 JSON 文件，方便换设备迁移或定期留档。
          </p>

          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              :disabled="isExportingBackup"
              class="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent transition-opacity hover:opacity-95 disabled:opacity-50"
              @click="handleExportFullBackup"
            >
              <Download :size="15" />
              <span>{{ isExportingBackup ? '打包中...' : '导出整机备份' }}</span>
            </button>

            <button
              type="button"
              :disabled="isImportingBackup"
              class="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-50"
              @click="triggerImportBackupPicker"
            >
              <Upload :size="15" />
              <span>{{ isImportingBackup ? '恢复中...' : '导入整机恢复' }}</span>
            </button>
          </div>

          <input
            ref="backupFileInput"
            type="file"
            accept=".json,application/json"
            class="hidden"
            @change="handleImportFullBackupFile"
          />

          <button
            type="button"
            class="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-theme-border text-xs font-medium text-theme-ink-muted hover:bg-theme-tint-hover hover:text-theme-ink"
            @click="handleCleanupMirrors"
          >
            清理旧兼容缓存（不删正式数据）
          </button>

          <p
            v-if="backupNotice"
            class="rounded-xl px-3 py-2 text-xs leading-relaxed"
            :class="
              backupNotice.ok
                ? 'bg-theme-tint text-theme-accent-deep'
                : 'bg-[#F7ECEA] text-[#8C453E]'
            "
          >
            {{ backupNotice.text }}
          </p>
        </div>
      </div>
    </template>
  </section>
</template>
