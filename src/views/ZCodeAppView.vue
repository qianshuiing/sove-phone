<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  ArrowUp,
  AtSign,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Eye,
  FileCode2,
  FolderKanban,
  FolderPlus,
  Layers,
  ListChecks,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Send,
  Slash,
  Sun,
  Terminal,
  Wrench,
  X,
} from 'lucide-vue-next';
import { createId, useAppStore } from '../composables/useAppStore';
import type {
  ToolboxApp,
  ZCodeAgentMode,
  ZCodeFile,
  ZCodeMessage,
  ZCodeProject,
  ZCodeQueuedItem,
  ZCodeToolTrace,
} from '../types/models';
import {
  compactZCodeMessages,
  compileZCodePreviewHtml,
  computeWorkspaceStorageStats,
  createZCodeProjectFromTemplate,
  extractMentionedFiles,
  formatBytesCompact,
  inferLanguageFromPath,
  parseZCodeSlashCommand,
  runZCodeAgentTurn,
  ZCODE_BUILTIN_WORKFLOWS,
  ZCODE_PROJECT_TEMPLATES,
  ZCODE_SLASH_COMMANDS,
  type ZCodeWorkflowTemplate,
} from '../utils/zcodeEngine';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const store = useAppStore();

if (store.zcodeProjects.value.length === 0) {
  store.saveZCodeProject(createZCodeProjectFromTemplate('tpl_doodle_pad'));
}

type ZCodeMainTab = 'chat' | 'preview' | 'files';

const activeProjectId = ref<string>(store.zcodeProjects.value[0]?.id ?? '');
const activeTab = ref<ZCodeMainTab>('chat');
const showProjectSheet = ref(false);
const showNewProjectForm = ref(false);
const newProjectName = ref('');
const newProjectTemplateId = ref<string>('tpl_doodle_pad');
const confirmingDeleteProjectId = ref<string | null>(null);

const composerText = ref('');
const isRunning = ref(false);
const errorNotice = ref('');
const statusNotice = ref('');
const showSlashMenu = ref(false);
const showMentionMenu = ref(false);
const showWorkflowDrawer = ref(false);
const expandedTraceMsgIds = ref<Record<string, boolean>>({});
const expandedReasoningMsgIds = ref<Record<string, boolean>>({});
const editingGoal = ref(false);
const goalDraft = ref('');
const chatScrollRef = ref<HTMLElement | null>(null);

const previewRefreshSeed = ref(0);
const previewViewport = ref<'mobile' | 'wide'>('mobile');

const selectedFilePath = ref<string>('');
const fileEditorDraft = ref('');
const fileDirty = ref(false);
const showNewFileInput = ref(false);
const newFilePath = ref('');
const confirmingDeleteFile = ref<string | null>(null);

const projects = computed(() => store.zcodeProjects.value);

const activeProject = computed<ZCodeProject | null>(
  () => projects.value.find((p) => p.id === activeProjectId.value) ?? projects.value[0] ?? null
);

watch(
  activeProject,
  (proj) => {
    if (!proj) return;
    if (activeProjectId.value !== proj.id) {
      activeProjectId.value = proj.id;
    }
    const stillExists = proj.files.some((f) => f.path === selectedFilePath.value);
    if (!stillExists) {
      const first = proj.files[0] ?? null;
      selectedFilePath.value = first?.path ?? '';
      fileEditorDraft.value = first?.content ?? '';
      fileDirty.value = false;
    }
  },
  { immediate: true }
);

const isDarkPaper = computed(() => store.zcodeSkinMode.value === 'paper_dark');

const skinStyle = computed<Record<string, string>>(() =>
  isDarkPaper.value
    ? {
        '--zc-bg': '#171B24',
        '--zc-paper': '#1F2532',
        '--zc-paper-soft': '#262E3D',
        '--zc-ink': '#E6E4DC',
        '--zc-ink-muted': '#9BA3B0',
        '--zc-border': 'rgba(230, 228, 220, 0.16)',
        '--zc-accent': '#8AA9C9',
        '--zc-accent-ink': '#171B24',
        '--zc-highlight': 'rgba(199, 154, 62, 0.24)',
        '--zc-red': '#D2866C',
        '--zc-green': '#93B09C',
      }
    : {
        '--zc-bg': '#F6F3EB',
        '--zc-paper': '#FCFBF8',
        '--zc-paper-soft': '#EFECE3',
        '--zc-ink': '#1F2A44',
        '--zc-ink-muted': '#5E6B7D',
        '--zc-border': 'rgba(31, 42, 68, 0.18)',
        '--zc-accent': '#5F82AA',
        '--zc-accent-ink': '#FCFBF8',
        '--zc-highlight': 'rgba(226, 180, 87, 0.34)',
        '--zc-red': '#BE6247',
        '--zc-green': '#5E7F6B',
      }
);

const storageStats = computed(() =>
  activeProject.value
    ? computeWorkspaceStorageStats(activeProject.value.files)
    : { totalBytes: 0, items: [] }
);

const compiledPreview = computed(() =>
  activeProject.value
    ? compileZCodePreviewHtml(activeProject.value)
    : { html: '', hasHtmlEntry: false, entryFileName: '' }
);

const currentSelectedFile = computed<ZCodeFile | null>(() => {
  if (!activeProject.value) return null;
  return activeProject.value.files.find((f) => f.path === selectedFilePath.value) ?? null;
});

function showNotice(text: string) {
  statusNotice.value = text;
  errorNotice.value = '';
  window.setTimeout(() => {
    if (statusNotice.value === text) statusNotice.value = '';
  }, 2400);
}

function togglePaperSkin() {
  store.setZCodeSkinMode(isDarkPaper.value ? 'paper_light' : 'paper_dark');
}

function mutateProject(updater: (proj: ZCodeProject) => ZCodeProject) {
  if (!activeProject.value) return;
  const next = updater({
    ...activeProject.value,
    files: [...activeProject.value.files],
    messages: [...activeProject.value.messages],
    queue: [...activeProject.value.queue],
  });
  store.saveZCodeProject(next);
}

function scrollChatToBottom() {
  void nextTick(() => {
    const el = chatScrollRef.value;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  });
}

function selectProject(projectId: string) {
  activeProjectId.value = projectId;
  showProjectSheet.value = false;
  confirmingDeleteProjectId.value = null;
  activeTab.value = 'chat';
}

function handleCreateProject() {
  const created = createZCodeProjectFromTemplate(
    newProjectTemplateId.value,
    newProjectName.value
  );
  store.saveZCodeProject(created);
  activeProjectId.value = created.id;
  newProjectName.value = '';
  showNewProjectForm.value = false;
  showProjectSheet.value = false;
  activeTab.value = 'chat';
  showNotice(`已新建任务「${created.name}」`);
}

function handleDeleteProject(projectId: string) {
  if (confirmingDeleteProjectId.value !== projectId) {
    confirmingDeleteProjectId.value = projectId;
    return;
  }
  store.deleteZCodeProject(projectId);
  confirmingDeleteProjectId.value = null;
  if (store.zcodeProjects.value.length === 0) {
    const fresh = createZCodeProjectFromTemplate('tpl_blank', '默认工作区');
    store.saveZCodeProject(fresh);
    activeProjectId.value = fresh.id;
  } else if (activeProjectId.value === projectId) {
    activeProjectId.value = store.zcodeProjects.value[0].id;
  }
  showNotice('已删除工作区');
}

function setAgentMode(mode: ZCodeAgentMode) {
  mutateProject((proj) => ({ ...proj, agentMode: mode }));
}

function openGoalEditor() {
  if (!activeProject.value) return;
  goalDraft.value = activeProject.value.goal;
  editingGoal.value = true;
}

function saveGoalEditor() {
  const nextGoal = goalDraft.value.trim();
  mutateProject((proj) => ({ ...proj, goal: nextGoal }));
  editingGoal.value = false;
  showNotice(nextGoal ? '已更新任务目标' : '已清空任务目标');
}

function handleComposerInput(val: string) {
  composerText.value = val;
  if (val.startsWith('/') && !val.includes('\n') && !val.includes(' ')) {
    showSlashMenu.value = true;
    showMentionMenu.value = false;
  } else if (val.endsWith('@')) {
    showMentionMenu.value = true;
    showSlashMenu.value = false;
  } else {
    showSlashMenu.value = false;
    showMentionMenu.value = false;
  }
}

function applySlashCommand(cmd: string) {
  showSlashMenu.value = false;
  if (cmd === '/compact' || cmd === '/preview') {
    composerText.value = cmd;
    void handleSubmitPrompt();
    return;
  }
  composerText.value = `${cmd} `;
}

function insertMentionFile(path: string) {
  showMentionMenu.value = false;
  const cur = composerText.value;
  if (cur.endsWith('@')) {
    composerText.value = `${cur}${path} `;
  } else {
    const spacer = cur && !cur.endsWith(' ') ? ' ' : '';
    composerText.value = `${cur}${spacer}@${path} `;
  }
}

function applyWorkflowTemplate(wf: ZCodeWorkflowTemplate) {
  showWorkflowDrawer.value = false;
  setAgentMode(wf.recommendedMode);
  composerText.value = wf.promptTemplate;
  showNotice(`已载入工作流「${wf.name}」`);
}

function toggleTraceExpand(msgId: string) {
  expandedTraceMsgIds.value = {
    ...expandedTraceMsgIds.value,
    [msgId]: !expandedTraceMsgIds.value[msgId],
  };
}

function toggleReasoningExpand(msgId: string) {
  expandedReasoningMsgIds.value = {
    ...expandedReasoningMsgIds.value,
    [msgId]: !expandedReasoningMsgIds.value[msgId],
  };
}

function handleTraceClick(trace: ZCodeToolTrace) {
  if (!activeProject.value) return;
  if (trace.action === 'preview') {
    previewRefreshSeed.value += 1;
    activeTab.value = 'preview';
    return;
  }
  const targetFile = activeProject.value.files.find((f) => f.path === trace.target);
  if (targetFile) {
    openFileInEditor(targetFile.path);
    activeTab.value = 'files';
  }
}

async function executeAgentPrompt(rawText: string) {
  if (!activeProject.value) return;
  const text = rawText.trim();
  if (!text) return;

  errorNotice.value = '';

  const parsedSlash = parseZCodeSlashCommand(text);
  let effectivePrompt = text;

  if (parsedSlash) {
    if (parsedSlash.kind === 'empty_goal') {
      errorNotice.value = '请在 /goal 后填写具体目标，例如：/goal 完成响应式待办页面';
      return;
    }
    if (parsedSlash.kind === 'goal') {
      const now = Date.now();
      mutateProject((proj) => ({
        ...proj,
        goal: parsedSlash.objective,
        messages: [
          ...proj.messages,
          {
            id: createId('zcm'),
            role: 'system',
            content: `已设定工作区目标：${parsedSlash.objective}`,
            createdAt: now,
          },
        ],
      }));
      showNotice('已设定任务目标');
      scrollChatToBottom();
      return;
    }
    if (parsedSlash.kind === 'compact') {
      mutateProject((proj) => {
        const { compactedMessages } = compactZCodeMessages(proj.messages);
        return { ...proj, messages: compactedMessages };
      });
      showNotice('已完成上下文压缩');
      scrollChatToBottom();
      return;
    }
    if (parsedSlash.kind === 'plan') {
      setAgentMode('plan');
      if (!parsedSlash.prompt) {
        showNotice('已切换到计划模式 (Plan)');
        return;
      }
      effectivePrompt = parsedSlash.prompt;
    } else if (parsedSlash.kind === 'build') {
      setAgentMode('build');
      if (!parsedSlash.prompt) {
        showNotice('已切换到构建模式 (Build)');
        return;
      }
      effectivePrompt = parsedSlash.prompt;
    } else if (parsedSlash.kind === 'preview') {
      previewRefreshSeed.value += 1;
      activeTab.value = 'preview';
      showNotice('已构建并切换至实时预览');
      return;
    }
  }

  const now = Date.now();
  const userMsg: ZCodeMessage = {
    id: createId('zcm'),
    role: 'user',
    content: effectivePrompt,
    modeUsed: activeProject.value.agentMode,
    createdAt: now,
  };

  mutateProject((proj) => ({
    ...proj,
    messages: [...proj.messages, userMsg],
  }));
  scrollChatToBottom();

  isRunning.value = true;
  try {
    const currentProj = activeProject.value;
    if (!currentProj) return;
    const mentioned = extractMentionedFiles(effectivePrompt, currentProj.files);

    const res = await runZCodeAgentTurn({
      project: currentProj,
      userPrompt: effectivePrompt,
      mentionedFiles: mentioned,
      settings: store.aiSettings.value,
      profile: store.activeChatApiProfile.value,
      onTokenUsage: store.recordTokenUsage,
    });

    if (!res.ok) {
      errorNotice.value = res.error;
      return;
    }

    mutateProject((proj) => ({
      ...proj,
      files: res.updatedFiles,
      messages: [...proj.messages, res.message],
    }));
    previewRefreshSeed.value += 1;
    scrollChatToBottom();
  } finally {
    isRunning.value = false;
    if (activeProject.value && activeProject.value.queue.length > 0) {
      const [nextItem, ...rest] = activeProject.value.queue;
      mutateProject((proj) => ({ ...proj, queue: rest }));
      await executeAgentPrompt(nextItem.text);
    }
  }
}

async function handleSubmitPrompt() {
  const text = composerText.value.trim();
  if (!text || !activeProject.value) return;

  composerText.value = '';
  showSlashMenu.value = false;
  showMentionMenu.value = false;

  if (isRunning.value) {
    const queued: ZCodeQueuedItem = {
      id: createId('zcq'),
      text,
      createdAt: Date.now(),
    };
    mutateProject((proj) => ({
      ...proj,
      queue: [...proj.queue, queued],
    }));
    showNotice('已加入待发队列');
    return;
  }

  await executeAgentPrompt(text);
}

function handleQueueMoveUp(idx: number) {
  if (idx <= 0 || !activeProject.value) return;
  mutateProject((proj) => {
    const nextQueue = [...proj.queue];
    const tmp = nextQueue[idx - 1];
    nextQueue[idx - 1] = nextQueue[idx];
    nextQueue[idx] = tmp;
    return { ...proj, queue: nextQueue };
  });
}

function handleQueueRemove(id: string) {
  mutateProject((proj) => ({
    ...proj,
    queue: proj.queue.filter((q) => q.id !== id),
  }));
}

async function handleQueueSendNow(item: ZCodeQueuedItem) {
  if (isRunning.value) return;
  mutateProject((proj) => ({
    ...proj,
    queue: proj.queue.filter((q) => q.id !== item.id),
  }));
  await executeAgentPrompt(item.text);
}

function openFileInEditor(path: string) {
  if (!activeProject.value) return;
  const found = activeProject.value.files.find((f) => f.path === path);
  if (!found) return;
  selectedFilePath.value = found.path;
  fileEditorDraft.value = found.content;
  fileDirty.value = false;
  confirmingDeleteFile.value = null;
}

function handleSaveActiveFile() {
  if (!activeProject.value || !selectedFilePath.value) return;
  const now = Date.now();
  mutateProject((proj) => ({
    ...proj,
    files: proj.files.map((f) =>
      f.path === selectedFilePath.value
        ? { ...f, content: fileEditorDraft.value, updatedAt: now }
        : f
    ),
  }));
  fileDirty.value = false;
  previewRefreshSeed.value += 1;
  showNotice(`已保存 ${selectedFilePath.value}`);
}

function handleCreateNewFile() {
  const path = newFilePath.value.trim().replace(/^\/+/, '');
  if (!path || !activeProject.value) return;
  if (activeProject.value.files.some((f) => f.path === path)) {
    errorNotice.value = `文件 ${path} 已存在`;
    return;
  }
  const now = Date.now();
  const created: ZCodeFile = {
    path,
    language: inferLanguageFromPath(path),
    content: '',
    updatedAt: now,
  };
  mutateProject((proj) => ({
    ...proj,
    files: [...proj.files, created],
  }));
  newFilePath.value = '';
  showNewFileInput.value = false;
  openFileInEditor(created.path);
  showNotice(`已新建 ${created.path}`);
}

function handleDeleteFile(path: string) {
  if (confirmingDeleteFile.value !== path) {
    confirmingDeleteFile.value = path;
    return;
  }
  mutateProject((proj) => ({
    ...proj,
    files: proj.files.filter((f) => f.path !== path),
  }));
  confirmingDeleteFile.value = null;
  if (selectedFilePath.value === path) {
    const first = activeProject.value?.files[0] ?? null;
    selectedFilePath.value = first?.path ?? '';
    fileEditorDraft.value = first?.content ?? '';
    fileDirty.value = false;
  }
  previewRefreshSeed.value += 1;
  showNotice(`已删除 ${path}`);
}

function handleSavePreviewToToolbox() {
  if (!activeProject.value) return;
  const now = Date.now();
  const bundled = compileZCodePreviewHtml(activeProject.value);
  const tool: ToolboxApp = {
    id: createId('tool'),
    name: activeProject.value.name.slice(0, 20),
    description: activeProject.value.goal || '由「工作吧」导出的可运行微应用',
    iconName: 'sparkles',
    prompt: activeProject.value.goal || activeProject.value.name,
    html: bundled.html,
    createdAt: now,
    updatedAt: now,
  };
  store.saveToolboxApp(tool);
  showNotice(`已将「${tool.name}」保存到工具箱`);
}

function formatMessageTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
</script>

<template>
  <section
    aria-label="工作吧"
    :style="skinStyle"
    class="flex h-full flex-col overflow-hidden bg-[var(--zc-bg)] text-[var(--zc-ink)] transition-colors duration-200"
  >
    <header
      class="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--zc-border)] bg-[var(--zc-paper)] px-3 py-2"
    >
      <div class="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          aria-label="返回桌面"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--zc-ink)] transition-colors hover:bg-[var(--zc-paper-soft)] active:scale-95"
          @click="emit('back')"
        >
          <ChevronLeft :size="20" />
        </button>

        <button
          type="button"
          class="flex min-h-[40px] min-w-0 items-center gap-1.5 rounded-xl px-2 text-left transition-colors hover:bg-[var(--zc-paper-soft)]"
          @click="showProjectSheet = !showProjectSheet"
        >
          <Terminal :size="16" class="shrink-0 text-[var(--zc-accent)]" />
          <span class="truncate text-sm font-semibold">
            {{ activeProject?.name || '工作吧' }}
          </span>
          <ChevronDown :size="14" class="shrink-0 text-[var(--zc-ink-muted)]" />
        </button>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          :aria-label="isDarkPaper ? '切换白天纸面' : '切换夜晚暗纸'"
          :title="isDarkPaper ? '切换白天纸面' : '切换夜晚暗纸'"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] text-[var(--zc-ink)] transition-colors hover:bg-[var(--zc-paper-soft)] active:scale-95"
          @click="togglePaperSkin"
        >
          <Sun v-if="isDarkPaper" :size="16" />
          <Moon v-else :size="16" />
        </button>

        <button
          type="button"
          class="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2.5 text-xs font-medium whitespace-nowrap shrink-0 text-[var(--zc-ink)] transition-colors hover:bg-[var(--zc-paper-soft)] active:scale-95"
          @click="showProjectSheet = true; showNewProjectForm = true"
        >
          <Plus :size="14" />
          <span>新建任务</span>
        </button>
      </div>
    </header>

    <div
      class="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--zc-border)] bg-[var(--zc-paper)] px-3 py-1.5"
    >
      <div class="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-[var(--zc-paper-soft)] p-1">
        <button
          type="button"
          class="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          :class="
            activeTab === 'chat'
              ? 'bg-[var(--zc-paper)] text-[var(--zc-ink)] shadow-xs'
              : 'text-[var(--zc-ink-muted)] hover:text-[var(--zc-ink)]'
          "
          @click="activeTab = 'chat'"
        >
          <Code2 :size="14" />
          <span>对话</span>
        </button>

        <button
          type="button"
          class="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          :class="
            activeTab === 'preview'
              ? 'bg-[var(--zc-paper)] text-[var(--zc-ink)] shadow-xs'
              : 'text-[var(--zc-ink-muted)] hover:text-[var(--zc-ink)]'
          "
          @click="activeTab = 'preview'"
        >
          <Eye :size="14" />
          <span>预览</span>
        </button>

        <button
          type="button"
          class="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          :class="
            activeTab === 'files'
              ? 'bg-[var(--zc-paper)] text-[var(--zc-ink)] shadow-xs'
              : 'text-[var(--zc-ink-muted)] hover:text-[var(--zc-ink)]'
          "
          @click="activeTab = 'files'"
        >
          <FolderKanban :size="14" />
          <span class="tabular-nums">文件 ({{ activeProject?.files.length ?? 0 }})</span>
        </button>
      </div>
    </div>

    <div
      v-if="activeProject"
      class="flex shrink-0 items-center justify-between gap-2 border-b border-dashed border-[var(--zc-border)] bg-[var(--zc-bg)] px-3.5 py-1.5 text-xs"
    >
      <template v-if="editingGoal">
        <input
          v-model="goalDraft"
          type="text"
          placeholder="设定工作区目标..."
          class="min-w-0 flex-1 rounded-lg border border-[var(--zc-border)] bg-[var(--zc-paper)] px-2.5 py-1 text-xs text-[var(--zc-ink)] focus:outline-none"
          @keyup.enter="saveGoalEditor"
        />
        <button
          type="button"
          class="rounded-lg bg-[var(--zc-accent)] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-[var(--zc-accent-ink)]"
          @click="saveGoalEditor"
        >
          保存
        </button>
        <button
          type="button"
          class="px-1.5 py-1 text-[11px] text-[var(--zc-ink-muted)]"
          @click="editingGoal = false"
        >
          取消
        </button>
      </template>
      <template v-else>
        <button
          type="button"
          class="min-w-0 flex-1 truncate text-left text-[var(--zc-ink-muted)] hover:text-[var(--zc-ink)]"
          @click="openGoalEditor"
        >
          目标：{{ activeProject.goal || '点击设定本次任务目标（或输入 /goal）' }}
        </button>
        <span class="shrink-0 tabular-nums text-[11px] text-[var(--zc-ink-muted)]">
          {{ formatBytesCompact(storageStats.totalBytes) }}
        </span>
      </template>
    </div>

    <div
      v-if="statusNotice"
      class="shrink-0 border-b border-[var(--zc-border)] bg-[var(--zc-highlight)] px-3.5 py-1.5 text-xs font-medium text-[var(--zc-ink)]"
    >
      {{ statusNotice }}
    </div>
    <div
      v-if="errorNotice"
      class="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--zc-border)] bg-[var(--zc-paper-soft)] px-3.5 py-2 text-xs text-[var(--zc-red)]"
    >
      <span class="min-w-0 flex-1">{{ errorNotice }}</span>
      <button type="button" class="shrink-0 p-1" @click="errorNotice = ''">
        <X :size="14" />
      </button>
    </div>

    <div
      v-if="showProjectSheet"
      class="flex-1 overflow-y-auto px-3.5 py-3 pb-16 space-y-3"
    >
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-semibold">任务与项目工作区 ({{ projects.length }})</h2>
        <button
          type="button"
          class="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--zc-border)] bg-[var(--zc-paper)] px-2.5 text-xs font-medium text-[var(--zc-ink)]"
          @click="showProjectSheet = false"
        >
          <X :size="14" />
          <span>关闭</span>
        </button>
      </div>

      <div
        v-if="showNewProjectForm"
        class="space-y-2.5 rounded-2xl border border-[var(--zc-border)] bg-[var(--zc-paper)] p-3"
      >
        <p class="text-xs font-semibold">新建工作区</p>
        <input
          v-model="newProjectName"
          type="text"
          placeholder="项目或任务名称（可留空自动命名）"
          class="min-h-[44px] w-full rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-3 text-xs text-[var(--zc-ink)] placeholder:text-[var(--zc-ink-muted)] focus:outline-none"
        />
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="tpl in ZCODE_PROJECT_TEMPLATES"
            :key="tpl.id"
            type="button"
            class="rounded-xl border p-2.5 text-left transition-colors"
            :class="
              newProjectTemplateId === tpl.id
                ? 'border-[var(--zc-accent)] bg-[var(--zc-highlight)]'
                : 'border-[var(--zc-border)] bg-[var(--zc-bg)]'
            "
            @click="newProjectTemplateId = tpl.id"
          >
            <p class="text-xs font-semibold">{{ tpl.name }}</p>
            <p class="mt-0.5 text-[11px] leading-snug text-[var(--zc-ink-muted)]">
              {{ tpl.description }}
            </p>
          </button>
        </div>
        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="min-h-[40px] rounded-xl border border-[var(--zc-border)] px-3 text-xs text-[var(--zc-ink-muted)]"
            @click="showNewProjectForm = false"
          >
            取消
          </button>
          <button
            type="button"
            class="min-h-[40px] rounded-xl bg-[var(--zc-accent)] px-4 text-xs font-semibold text-[var(--zc-accent-ink)]"
            @click="handleCreateProject"
          >
            创建并进入
          </button>
        </div>
      </div>

      <button
        v-else
        type="button"
        class="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--zc-border)] bg-[var(--zc-paper)] text-xs font-semibold text-[var(--zc-accent)]"
        @click="showNewProjectForm = true"
      >
        <FolderPlus :size="15" />
        <span>新建空白或模板任务</span>
      </button>

      <div class="space-y-2">
        <div
          v-for="proj in projects"
          :key="proj.id"
          class="flex items-center justify-between gap-2 rounded-2xl border p-3 transition-colors"
          :class="
            proj.id === activeProject?.id
              ? 'border-[var(--zc-accent)] bg-[var(--zc-paper)]'
              : 'border-[var(--zc-border)] bg-[var(--zc-paper)]/75'
          "
        >
          <button
            type="button"
            class="min-w-0 flex-1 text-left"
            @click="selectProject(proj.id)"
          >
            <p class="truncate text-sm font-semibold">{{ proj.name }}</p>
            <p class="mt-0.5 truncate text-[11px] tabular-nums text-[var(--zc-ink-muted)]">
              {{ proj.files.length }} 个文件 · {{ proj.messages.length }} 条对话 · {{ proj.agentMode === 'plan' ? '计划模式' : '构建模式' }}
            </p>
          </button>

          <button
            type="button"
            class="min-h-[36px] shrink-0 rounded-xl border border-[var(--zc-border)] px-2.5 text-xs font-medium whitespace-nowrap text-[var(--zc-red)]"
            @click="handleDeleteProject(proj.id)"
          >
            {{ confirmingDeleteProjectId === proj.id ? '确认删除' : '删除' }}
          </button>
        </div>
      </div>
    </div>

    <div
      v-else-if="activeTab === 'chat' && activeProject"
      class="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div ref="chatScrollRef" class="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        <div
          v-if="activeProject.messages.length === 0"
          class="space-y-3 rounded-2xl border border-[var(--zc-border)] bg-[var(--zc-paper)] p-3.5"
        >
          <div>
            <p class="text-sm font-semibold">向「工作吧」派发任务</p>
            <p class="mt-1 text-xs leading-relaxed text-[var(--zc-ink-muted)]">
              支持输入 /goal、/plan、/build、/preview、/compact 斜杠命令，或用 @文件名 引用当前工作区文件。
            </p>
          </div>

          <div class="space-y-1.5">
            <p class="text-[11px] font-medium text-[var(--zc-ink-muted)]">常用工作流模板</p>
            <button
              v-for="wf in ZCODE_BUILTIN_WORKFLOWS"
              :key="wf.id"
              type="button"
              class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-3 py-2 text-left transition-colors hover:bg-[var(--zc-paper-soft)]"
              @click="applyWorkflowTemplate(wf)"
            >
              <div class="min-w-0 flex-1">
                <p class="truncate text-xs font-semibold">{{ wf.name }}</p>
                <p class="mt-0.5 truncate text-[11px] text-[var(--zc-ink-muted)]">
                  {{ wf.summary }}
                </p>
              </div>
              <ChevronRight :size="14" class="shrink-0 text-[var(--zc-ink-muted)]" />
            </button>
          </div>
        </div>

        <div
          v-for="msg in activeProject.messages"
          :key="msg.id"
          class="space-y-1.5"
        >
          <div
            v-if="msg.role === 'system'"
            class="rounded-xl border border-dashed border-[var(--zc-border)] bg-[var(--zc-paper-soft)] px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap text-[var(--zc-ink-muted)]"
          >
            {{ msg.content }}
          </div>

          <div v-else-if="msg.role === 'user'" class="flex justify-end">
            <div
              class="max-w-[88%] rounded-2xl border border-[var(--zc-border)] bg-[var(--zc-highlight)] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words text-[var(--zc-ink)]"
            >
              <div>{{ msg.content }}</div>
              <div class="mt-1 text-right text-[10px] tabular-nums text-[var(--zc-ink-muted)]">
                {{ msg.modeUsed === 'plan' ? '计划' : '构建' }} · {{ formatMessageTime(msg.createdAt) }}
              </div>
            </div>
          </div>

          <div
            v-else
            class="space-y-2 rounded-2xl border border-[var(--zc-border)] bg-[var(--zc-paper)] p-3"
          >
            <div v-if="msg.reasoningSummary" class="border-b border-dashed border-[var(--zc-border)] pb-2">
              <button
                type="button"
                class="flex min-h-[32px] w-full items-center justify-between text-left text-[11px] font-medium text-[var(--zc-ink-muted)]"
                @click="toggleReasoningExpand(msg.id)"
              >
                <span>思考过程摘要</span>
                <span>{{ expandedReasoningMsgIds[msg.id] ? '收起' : '展开' }}</span>
              </button>
              <p
                v-if="expandedReasoningMsgIds[msg.id]"
                class="mt-1.5 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-[var(--zc-ink-muted)]"
              >
                {{ msg.reasoningSummary }}
              </p>
            </div>

            <div
              v-if="msg.toolTraces && msg.toolTraces.length > 0"
              class="rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)]"
            >
              <button
                type="button"
                class="flex min-h-[38px] w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs font-medium text-[var(--zc-ink)]"
                @click="toggleTraceExpand(msg.id)"
              >
                <span class="truncate tabular-nums">
                  已执行 {{ msg.toolTraces.length }} 项工具操作
                </span>
                <ChevronDown
                  :size="14"
                  class="shrink-0 text-[var(--zc-ink-muted)] transition-transform"
                  :class="expandedTraceMsgIds[msg.id] ? 'rotate-180' : ''"
                />
              </button>

              <div
                v-if="expandedTraceMsgIds[msg.id]"
                class="divide-y divide-[var(--zc-border)] border-t border-[var(--zc-border)]"
              >
                <button
                  v-for="tr in msg.toolTraces"
                  :key="tr.id"
                  type="button"
                  class="flex min-h-[38px] w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] hover:bg-[var(--zc-paper-soft)]"
                  @click="handleTraceClick(tr)"
                >
                  <span class="min-w-0 flex-1 truncate">{{ tr.summary }}</span>
                  <span class="shrink-0 text-[var(--zc-accent)]">查看</span>
                </button>
              </div>
            </div>

            <div class="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
              {{ msg.content }}
            </div>

            <div class="flex items-center justify-between text-[10px] tabular-nums text-[var(--zc-ink-muted)]">
              <span>工作吧 · {{ msg.modeUsed === 'plan' ? '计划回复' : '构建执行' }}</span>
              <span>{{ formatMessageTime(msg.createdAt) }}</span>
            </div>
          </div>
        </div>

        <div
          v-if="isRunning"
          class="flex items-center gap-2 rounded-xl border border-[var(--zc-border)] bg-[var(--zc-paper)] px-3 py-2 text-xs text-[var(--zc-ink-muted)]"
        >
          <RefreshCw :size="14" class="animate-spin text-[var(--zc-accent)]" />
          <span>工作吧正在思考并处理工作区文件（可继续发送追问加入队列）</span>
        </div>
      </div>

      <div
        v-if="activeProject.queue.length > 0"
        class="shrink-0 border-t border-[var(--zc-border)] bg-[var(--zc-paper)] px-3 py-2 space-y-1"
      >
        <p class="text-[11px] font-medium tabular-nums text-[var(--zc-ink-muted)]">
          待发队列 ({{ activeProject.queue.length }})
        </p>
        <div
          v-for="(q, idx) in activeProject.queue"
          :key="q.id"
          class="flex min-h-[36px] items-center justify-between gap-1.5 rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2.5 py-1"
        >
          <span class="min-w-0 flex-1 truncate text-xs">{{ q.text }}</span>
          <button
            v-if="idx > 0"
            type="button"
            aria-label="上移"
            class="p-1.5 text-[var(--zc-ink-muted)] hover:text-[var(--zc-ink)]"
            @click="handleQueueMoveUp(idx)"
          >
            <ArrowUp :size="13" />
          </button>
          <button
            type="button"
            :disabled="isRunning"
            aria-label="立即发送"
            class="p-1.5 text-[var(--zc-accent)] disabled:opacity-35"
            @click="handleQueueSendNow(q)"
          >
            <Play :size="13" />
          </button>
          <button
            type="button"
            aria-label="移出队列"
            class="p-1.5 text-[var(--zc-red)]"
            @click="handleQueueRemove(q.id)"
          >
            <X :size="13" />
          </button>
        </div>
      </div>

      <div
        v-if="showSlashMenu"
        class="shrink-0 border-t border-[var(--zc-border)] bg-[var(--zc-paper)] px-3 py-2 space-y-1"
      >
        <div class="flex items-center justify-between text-[11px] text-[var(--zc-ink-muted)]">
          <span>斜杠命令</span>
          <button type="button" @click="showSlashMenu = false">关闭</button>
        </div>
        <button
          v-for="sc in ZCODE_SLASH_COMMANDS"
          :key="sc.command"
          type="button"
          class="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-[var(--zc-paper-soft)]"
          @click="applySlashCommand(sc.command)"
        >
          <span class="font-mono font-semibold text-[var(--zc-accent)]">{{ sc.usage }}</span>
          <span class="truncate text-[11px] text-[var(--zc-ink-muted)]">{{ sc.description }}</span>
        </button>
      </div>

      <div
        v-if="showMentionMenu"
        class="shrink-0 border-t border-[var(--zc-border)] bg-[var(--zc-paper)] px-3 py-2 space-y-1"
      >
        <div class="flex items-center justify-between text-[11px] text-[var(--zc-ink-muted)]">
          <span>引用工作区文件 (@)</span>
          <button type="button" @click="showMentionMenu = false">关闭</button>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="f in activeProject.files"
            :key="f.path"
            type="button"
            class="min-h-[34px] rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2.5 text-xs font-mono hover:bg-[var(--zc-paper-soft)]"
            @click="insertMentionFile(f.path)"
          >
            @{{ f.path }}
          </button>
        </div>
      </div>

      <div
        v-if="showWorkflowDrawer"
        class="shrink-0 border-t border-[var(--zc-border)] bg-[var(--zc-paper)] px-3 py-2 space-y-1.5"
      >
        <div class="flex items-center justify-between text-[11px] text-[var(--zc-ink-muted)]">
          <span>内置工作流与技能</span>
          <button type="button" @click="showWorkflowDrawer = false">关闭</button>
        </div>
        <div class="grid grid-cols-2 gap-1.5">
          <button
            v-for="wf in ZCODE_BUILTIN_WORKFLOWS"
            :key="wf.id"
            type="button"
            class="min-h-[40px] rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2.5 py-1.5 text-left hover:bg-[var(--zc-paper-soft)]"
            @click="applyWorkflowTemplate(wf)"
          >
            <p class="truncate text-xs font-semibold">{{ wf.name }}</p>
            <p class="truncate text-[10px] text-[var(--zc-ink-muted)]">{{ wf.skillKey }}</p>
          </button>
        </div>
      </div>

      <div
        class="shrink-0 border-t border-[var(--zc-border)] bg-[var(--zc-paper)] px-3 pt-2 pb-14 space-y-2"
      >
        <div class="flex items-center justify-between gap-1.5 overflow-x-auto">
          <div class="flex items-center gap-1 rounded-lg bg-[var(--zc-paper-soft)] p-0.5 shrink-0">
            <button
              type="button"
              class="min-h-[30px] rounded-md px-2 text-[11px] font-semibold whitespace-nowrap transition-colors"
              :class="
                activeProject.agentMode === 'build'
                  ? 'bg-[var(--zc-paper)] text-[var(--zc-ink)]'
                  : 'text-[var(--zc-ink-muted)]'
              "
              @click="setAgentMode('build')"
            >
              构建
            </button>
            <button
              type="button"
              class="min-h-[30px] rounded-md px-2 text-[11px] font-semibold whitespace-nowrap transition-colors"
              :class="
                activeProject.agentMode === 'plan'
                  ? 'bg-[var(--zc-paper)] text-[var(--zc-ink)]'
                  : 'text-[var(--zc-ink-muted)]'
              "
              @click="setAgentMode('plan')"
            >
              计划
            </button>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              class="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2 text-[11px] whitespace-nowrap"
              @click="showSlashMenu = !showSlashMenu; showMentionMenu = false; showWorkflowDrawer = false"
            >
              <Slash :size="11" />
              <span>命令</span>
            </button>
            <button
              type="button"
              class="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2 text-[11px] whitespace-nowrap"
              @click="showMentionMenu = !showMentionMenu; showSlashMenu = false; showWorkflowDrawer = false"
            >
              <AtSign :size="11" />
              <span>文件</span>
            </button>
            <button
              type="button"
              class="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2 text-[11px] whitespace-nowrap"
              @click="showWorkflowDrawer = !showWorkflowDrawer; showSlashMenu = false; showMentionMenu = false"
            >
              <Layers :size="11" />
              <span>工作流</span>
            </button>
          </div>
        </div>

        <div class="flex items-end gap-2">
          <textarea
            :value="composerText"
            rows="2"
            placeholder="描述你要开发或修改的功能，支持 / 命令与 @ 引用文件..."
            class="min-h-[44px] max-h-28 flex-1 resize-none rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-3 py-2 text-xs leading-relaxed text-[var(--zc-ink)] placeholder:text-[var(--zc-ink-muted)] focus:border-[var(--zc-accent)] focus:outline-none"
            @input="handleComposerInput(($event.target as HTMLTextAreaElement).value)"
            @keydown.meta.enter.prevent="handleSubmitPrompt"
            @keydown.ctrl.enter.prevent="handleSubmitPrompt"
          />
          <button
            type="button"
            :disabled="!composerText.trim()"
            class="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl bg-[var(--zc-accent)] px-3.5 text-xs font-semibold whitespace-nowrap text-[var(--zc-accent-ink)] transition-transform active:scale-95 disabled:opacity-40"
            @click="handleSubmitPrompt"
          >
            <ListChecks v-if="isRunning" :size="14" />
            <Send v-else :size="14" />
            <span>{{ isRunning ? '入队' : '发送' }}</span>
          </button>
        </div>
      </div>
    </div>

    <div
      v-else-if="activeTab === 'preview' && activeProject"
      class="flex min-h-0 flex-1 flex-col overflow-hidden pb-14"
    >
      <div
        class="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--zc-border)] bg-[var(--zc-paper)] px-3.5 py-2"
      >
        <div class="min-w-0">
          <p class="truncate text-xs font-semibold">
            入口：{{ compiledPreview.entryFileName }}
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            class="min-h-[34px] rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2.5 text-[11px] font-medium whitespace-nowrap"
            @click="previewViewport = previewViewport === 'mobile' ? 'wide' : 'mobile'"
          >
            {{ previewViewport === 'mobile' ? '窄屏' : '铺满' }}
          </button>
          <button
            type="button"
            aria-label="刷新预览"
            class="flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)]"
            @click="previewRefreshSeed += 1"
          >
            <RefreshCw :size="14" />
          </button>
          <button
            v-if="compiledPreview.hasHtmlEntry"
            type="button"
            class="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[var(--zc-accent)] px-2.5 text-[11px] font-semibold whitespace-nowrap text-[var(--zc-accent-ink)]"
            @click="handleSavePreviewToToolbox"
          >
            <Wrench :size="12" />
            <span>存到工具箱</span>
          </button>
        </div>
      </div>

      <div class="flex-1 overflow-auto p-3 flex justify-center">
        <div
          class="h-full overflow-hidden rounded-2xl border border-[var(--zc-border)] bg-white shadow-xs transition-all"
          :class="previewViewport === 'mobile' ? 'w-full max-w-[360px]' : 'w-full'"
        >
          <iframe
            :key="`${activeProject.id}_${previewRefreshSeed}`"
            title="工作吧实时预览"
            sandbox="allow-scripts"
            :srcdoc="compiledPreview.html"
            class="h-full w-full border-0"
          />
        </div>
      </div>
    </div>

    <div
      v-else-if="activeTab === 'files' && activeProject"
      class="flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 py-3 pb-16 space-y-3"
    >
      <div class="rounded-2xl border border-[var(--zc-border)] bg-[var(--zc-paper)] p-3 space-y-2">
        <div class="flex items-center justify-between text-xs">
          <span class="font-semibold">工作区文件分布</span>
          <span class="tabular-nums text-[var(--zc-ink-muted)]">
            {{ activeProject.files.length }} 个文件 · {{ formatBytesCompact(storageStats.totalBytes) }}
          </span>
        </div>

        <div class="flex h-2 w-full overflow-hidden rounded-full bg-[var(--zc-paper-soft)]">
          <div
            v-for="(item, idx) in storageStats.items"
            :key="item.path"
            :style="{
              width: `${Math.max(item.ratio, 4)}%`,
              backgroundColor:
                idx % 4 === 0
                  ? 'var(--zc-accent)'
                  : idx % 4 === 1
                    ? 'var(--zc-green)'
                    : idx % 4 === 2
                      ? 'var(--zc-red)'
                      : 'var(--zc-ink-muted)',
            }"
            :title="`${item.path}: ${formatBytesCompact(item.bytes)} (${item.ratio}%)`"
          />
        </div>

        <div class="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            class="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-2.5 text-xs font-medium"
            @click="showNewFileInput = !showNewFileInput"
          >
            <Plus :size="13" />
            <span>新建文件</span>
          </button>
          <span class="text-[11px] text-[var(--zc-ink-muted)]">点击文件直接编辑代码</span>
        </div>

        <div v-if="showNewFileInput" class="flex gap-2 pt-1">
          <input
            v-model="newFilePath"
            type="text"
            placeholder="输入文件名，例如 notes.md 或 utils.js"
            class="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] px-3 text-xs font-mono focus:outline-none"
            @keyup.enter="handleCreateNewFile"
          />
          <button
            type="button"
            class="min-h-[40px] rounded-xl bg-[var(--zc-accent)] px-3 text-xs font-semibold text-[var(--zc-accent-ink)]"
            @click="handleCreateNewFile"
          >
            添加
          </button>
        </div>
      </div>

      <div class="space-y-1.5">
        <div
          v-for="file in activeProject.files"
          :key="file.path"
          class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors"
          :class="
            file.path === selectedFilePath
              ? 'border-[var(--zc-accent)] bg-[var(--zc-paper)]'
              : 'border-[var(--zc-border)] bg-[var(--zc-paper)]/70'
          "
        >
          <button
            type="button"
            class="flex min-h-[36px] min-w-0 flex-1 items-center gap-2 text-left"
            @click="openFileInEditor(file.path)"
          >
            <FileCode2 :size="15" class="shrink-0 text-[var(--zc-accent)]" />
            <span class="truncate font-mono text-xs font-semibold">{{ file.path }}</span>
            <span class="shrink-0 tabular-nums text-[11px] text-[var(--zc-ink-muted)]">
              {{ file.content.split('\n').length }} 行
            </span>
          </button>

          <button
            type="button"
            class="min-h-[34px] shrink-0 rounded-lg px-2 text-[11px] font-medium whitespace-nowrap text-[var(--zc-red)] hover:bg-[var(--zc-paper-soft)]"
            @click="handleDeleteFile(file.path)"
          >
            {{ confirmingDeleteFile === file.path ? '确认删' : '删除' }}
          </button>
        </div>
      </div>

      <div
        v-if="currentSelectedFile"
        class="space-y-2 rounded-2xl border border-[var(--zc-border)] bg-[var(--zc-paper)] p-3"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-1.5">
            <BookOpen :size="14" class="shrink-0 text-[var(--zc-accent)]" />
            <span class="truncate font-mono text-xs font-semibold">{{ currentSelectedFile.path }}</span>
            <span v-if="fileDirty" class="text-[11px] text-[var(--zc-red)]">· 未保存</span>
          </div>

          <button
            type="button"
            :disabled="!fileDirty"
            class="min-h-[34px] shrink-0 rounded-xl bg-[var(--zc-accent)] px-3 text-xs font-semibold text-[var(--zc-accent-ink)] disabled:opacity-40"
            @click="handleSaveActiveFile"
          >
            保存更改
          </button>
        </div>

        <textarea
          :value="fileEditorDraft"
          rows="12"
          spellcheck="false"
          class="w-full rounded-xl border border-[var(--zc-border)] bg-[var(--zc-bg)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--zc-ink)] focus:border-[var(--zc-accent)] focus:outline-none"
          @input="
            fileEditorDraft = ($event.target as HTMLTextAreaElement).value;
            fileDirty = true;
          "
        />
      </div>
    </div>
  </section>
</template>
