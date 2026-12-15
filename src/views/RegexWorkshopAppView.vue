<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  Download,
  FlaskConical,
  Plus,
  Trash2,
  Upload,
} from 'lucide-vue-next';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import StoryMixedContent from '../components/StoryMixedContent.vue';
import { createId, useAppStore } from '../composables/useAppStore';
import type { GlobalRegexRule } from '../types/models';
import type { InteractiveBridgeCommand } from '../utils/interactiveSandboxEngine';
import {
  applyRegexScripts,
  buildMacroContext,
  exportRegexRulesJson,
  getCardRegexScripts,
  mergeRegexScripts,
  parseRegexImportJson,
} from '../utils/sillyTavernEngine';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  characters,
  userMasks,
  timeSettings,
  globalRegexRules,
  saveGlobalRegexRule,
  deleteGlobalRegexRule,
  moveGlobalRegexRule,
} = useAppStore();

type RegexTab = 'rules' | 'sandbox' | 'io';
const activeTab = ref<RegexTab>('rules');
const notice = ref<{ ok: boolean; text: string } | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

// Editor state
const editingRule = ref<GlobalRegexRule | null>(null);
const trimStringsText = ref('');

// Sandbox tester state
const sandboxCharId = ref<string>(characters.value[0]?.id || '');
const sandboxPlacement = ref<1 | 2 | 5>(2);
const sandboxDepth = ref<number>(0);
const sandboxInput = ref(
  '<!-- status: HP=100 -->\n{{char}} 轻声叹了口气，抬头看向 {{user}}。(OOC: 这句会在启用对应正则后被过滤)'
);

const sortedRules = computed<GlobalRegexRule[]>(() =>
  [...globalRegexRules.value].sort((a, b) => a.order - b.order)
);

const cardEmbeddedPreviewList = computed(() => {
  return characters.value
    .map((char) => ({
      charId: char.id,
      charName: char.name,
      scripts: getCardRegexScripts(char),
    }))
    .filter((item) => item.scripts.length > 0);
});

const sandboxCharacter = computed(
  () => characters.value.find((c) => c.id === sandboxCharId.value) ?? characters.value[0] ?? null
);

const sandboxMergedScripts = computed(() =>
  mergeRegexScripts(sandboxCharacter.value, globalRegexRules.value)
);

const sandboxMacroCtx = computed(() =>
  sandboxCharacter.value
    ? buildMacroContext({
        character: sandboxCharacter.value,
        userMask: userMasks.value.find((m) => m.isGlobal) ?? null,
        timeSettings: timeSettings.value,
      })
    : undefined
);

const sandboxPromptOutput = computed(() =>
  applyRegexScripts(sandboxInput.value, sandboxMergedScripts.value, sandboxPlacement.value, {
    ctx: sandboxMacroCtx.value,
    mode: 'prompt',
    depth: sandboxDepth.value,
  })
);

const sandboxDisplayOutput = computed(() =>
  applyRegexScripts(sandboxInput.value, sandboxMergedScripts.value, sandboxPlacement.value, {
    ctx: sandboxMacroCtx.value,
    mode: 'display',
    depth: sandboxDepth.value,
  })
);

const sandboxBridgeLogs = ref<string[]>([]);

function handleSandboxBridgeCommand(cmd: InteractiveBridgeCommand) {
  const labelMap: Record<InteractiveBridgeCommand['kind'], string> = {
    send: '触发发送',
    fill: '填入输入框',
    trigger: '触发 AI 续写',
    option: '触发选项',
    toast: '提示消息',
  };
  const entry = `${labelMap[cmd.kind]}${cmd.text ? `：${cmd.text}` : ''}`;
  sandboxBridgeLogs.value = [entry, ...sandboxBridgeLogs.value].slice(0, 5);
}

function loadSampleInteractiveCard() {
  const openScript = '<' + 'script>';
  const closeScript = '<' + '/script>';
  sandboxInput.value = `<style>
  .demo-card { border-radius: 14px; border: 1px solid var(--story-border); background: var(--story-surface); padding: 12px; }
  .demo-title { font-weight: 700; color: var(--story-accent); margin-bottom: 6px; }
  .demo-row { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .demo-btn { border: 1px solid var(--story-border); background: var(--story-accent-soft); color: var(--story-text); padding: 6px 12px; border-radius: 10px; cursor: pointer; font-size: 12px; }
</style>
<div class="demo-card">
  <div class="demo-title">酒馆 / Mufy 互动卡片沙盒测试</div>
  <div id="moodText">当前互动次数：<strong id="cnt">0</strong></div>
  <div class="demo-row">
    <button class="demo-btn" onclick="addCount()">点我交互 +1</button>
    <button class="demo-btn" onclick="triggerSlash('/send 握住TA的手 | /trigger')">Slash 发送</button>
    <button class="demo-btn" data-fill="我其实有点话想对你说……">填入输入框</button>
  </div>
</div>
${openScript}
  var n = Number(localStorage.getItem('demo_n') || '0');
  document.getElementById('cnt').textContent = String(n);
  function addCount() {
    n += 1;
    localStorage.setItem('demo_n', String(n));
    document.getElementById('cnt').textContent = String(n);
  }
${closeScript}`;
}

function openNewRule() {
  notice.value = null;
  const maxOrder = globalRegexRules.value.reduce((m, r) => Math.max(m, r.order), 0);
  editingRule.value = {
    id: createId('regex'),
    scriptName: `新建正则规则 ${globalRegexRules.value.length + 1}`,
    findRegex: '',
    replaceString: '',
    trimStrings: [],
    placement: [2],
    disabled: false,
    markdownOnly: false,
    promptOnly: false,
    substituteRegex: 0,
    minDepth: null,
    maxDepth: null,
    scope: 'global',
    characterIds: [],
    order: maxOrder + 1,
    updatedAt: Date.now(),
  };
  trimStringsText.value = '';
}

function openEditRule(rule: GlobalRegexRule) {
  notice.value = null;
  editingRule.value = {
    ...rule,
    placement: [...(rule.placement ?? [2])],
    characterIds: [...(rule.characterIds ?? [])],
    trimStrings: [...(rule.trimStrings ?? [])],
  };
  trimStringsText.value = (rule.trimStrings ?? []).join('\n');
}

function togglePlacement(code: number) {
  if (!editingRule.value) return;
  const list = new Set(editingRule.value.placement ?? []);
  if (list.has(code)) {
    list.delete(code);
  } else {
    list.add(code);
  }
  editingRule.value.placement = Array.from(list);
}

function toggleBoundChar(charId: string) {
  if (!editingRule.value) return;
  const list = new Set(editingRule.value.characterIds ?? []);
  if (list.has(charId)) {
    list.delete(charId);
  } else {
    list.add(charId);
  }
  editingRule.value.characterIds = Array.from(list);
}

function handleSaveRule() {
  if (!editingRule.value) return;
  if (!editingRule.value.findRegex.trim()) {
    notice.value = { ok: false, text: '请填写查找正则表达式（Find Regex）' };
    return;
  }
  const trims = trimStringsText.value
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  saveGlobalRegexRule({
    ...editingRule.value,
    scriptName: editingRule.value.scriptName?.trim() || '未命名正则',
    trimStrings: trims,
    placement:
      editingRule.value.placement && editingRule.value.placement.length > 0
        ? editingRule.value.placement
        : [2],
  });
  editingRule.value = null;
  notice.value = { ok: true, text: '正则规则已保存并实时同步到对话与剧情管线' };
}

function toggleRuleEnabled(rule: GlobalRegexRule, enabled: boolean) {
  saveGlobalRegexRule({
    ...rule,
    disabled: !enabled,
  });
}

function handleDeleteRule(ruleId: string) {
  deleteGlobalRegexRule(ruleId);
  if (editingRule.value?.id === ruleId) {
    editingRule.value = null;
  }
  notice.value = { ok: true, text: '已删除正则规则' };
}

function formatPlacementText(placement?: number[]): string {
  if (!placement || placement.length === 0) return '全部阶段';
  const labels: Record<number, string> = {
    1: '用户输入',
    2: 'AI 回复',
    3: '斜杠指令',
    5: '世界书',
    6: '推理思考',
  };
  return placement.map((p) => labels[p] || `阶段${p}`).join(' / ');
}

function formatLayerText(rule: GlobalRegexRule): string {
  if (rule.markdownOnly) return '仅展示层';
  if (rule.promptOnly) return '仅提示词层';
  return '展示 + 提示词双层';
}

async function handleImportFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const raw = await file.text();
    const imported = parseRegexImportJson(raw);
    if (imported.length === 0) {
      notice.value = { ok: false, text: '未识别到有效的 SillyTavern 正则脚本' };
      return;
    }
    let nextOrder = globalRegexRules.value.reduce((m, r) => Math.max(m, r.order), 0);
    for (const item of imported) {
      nextOrder += 1;
      saveGlobalRegexRule({ ...item, order: nextOrder });
    }
    activeTab.value = 'rules';
    notice.value = { ok: true, text: `已导入 ${imported.length} 条酒馆正则脚本` };
  } catch {
    notice.value = { ok: false, text: 'JSON 解析失败，请确认文件符合 SillyTavern 正则格式' };
  }
}

function handleExportRules() {
  if (sortedRules.value.length === 0) {
    notice.value = { ok: false, text: '当前没有可导出的正则规则' };
    return;
  }
  const content = exportRegexRulesJson(sortedRules.value);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sillytavern-regex-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  notice.value = { ok: true, text: `已导出 ${sortedRules.value.length} 条酒馆兼容正则脚本` };
}
</script>

<template>
  <section
    aria-label="正则工坊"
    class="flex h-full flex-col bg-theme-bg text-theme-ink"
  >
    <!-- Rule Editor Subview -->
    <template v-if="editingRule">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="editingRule = null"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">取消</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">编辑正则规则</h1>

        <button
          type="button"
          class="min-h-[40px] rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
          @click="handleSaveRule"
        >
          保存
        </button>
      </div>

      <div class="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4 pb-16">
        <div
          v-if="notice"
          class="rounded-xl px-3 py-2 text-xs"
          :class="notice.ok ? 'bg-theme-tint text-theme-accent-deep' : 'bg-[#F7ECEA] text-[#8C453E]'"
        >
          {{ notice.text }}
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">规则名称</label>
          <input
            v-model="editingRule.scriptName"
            type="text"
            placeholder="例如：清理状态栏注释"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">查找正则 (Find Regex)</label>
          <input
            v-model="editingRule.findRegex"
            type="text"
            placeholder="例如：/<!--[\s\S]*?-->/gi 或普通正则"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 font-mono text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">替换为 (Replace String，支持 $1 与 {{match}})</label>
          <textarea
            v-model="editingRule.replaceString"
            rows="3"
            placeholder="留空即移除匹配文本，或填入替换内容..."
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 font-mono text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">修剪字符串 (Trim Strings，每行一个)</label>
          <textarea
            v-model="trimStringsText"
            rows="2"
            placeholder="在插入 {{match}} 前剔除的固定前缀/后缀..."
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 font-mono text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <!-- Scope -->
        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <p class="text-xs font-medium text-theme-accent-deep">生效作用域</p>
          <div class="grid grid-cols-2 gap-1.5 rounded-xl bg-theme-surface-muted p-1">
            <button
              type="button"
              class="min-h-[36px] rounded-lg text-xs font-medium transition-colors"
              :class="editingRule.scope === 'global' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
              @click="editingRule.scope = 'global'"
            >
              全局生效
            </button>
            <button
              type="button"
              class="min-h-[36px] rounded-lg text-xs font-medium transition-colors"
              :class="editingRule.scope === 'character' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
              @click="editingRule.scope = 'character'"
            >
              指定角色
            </button>
          </div>

          <div v-if="editingRule.scope === 'character'" class="space-y-1.5 pt-1">
            <p v-if="characters.length === 0" class="text-[11px] text-theme-ink-muted">
              通讯录暂无角色，可先设为全局生效
            </p>
            <button
              v-for="char in characters"
              :key="char.id"
              type="button"
              class="flex min-h-[38px] w-full items-center justify-between rounded-xl border px-3 text-xs"
              :class="
                editingRule.characterIds.includes(char.id)
                  ? 'border-theme-accent bg-theme-tint text-theme-ink'
                  : 'border-theme-border bg-theme-bg text-theme-ink-muted'
              "
              @click="toggleBoundChar(char.id)"
            >
              <span class="truncate">{{ char.name }}</span>
              <Check v-if="editingRule.characterIds.includes(char.id)" :size="14" class="text-theme-accent-deep" />
            </button>
          </div>
        </div>

        <!-- Placement -->
        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <p class="text-xs font-medium text-theme-accent-deep">触发阶段 (Placement)</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="opt in [
                { code: 1, label: '用户输入' },
                { code: 2, label: 'AI 回复' },
                { code: 5, label: '世界书条目' },
                { code: 6, label: '思考过程' },
              ]"
              :key="opt.code"
              type="button"
              class="flex min-h-[38px] items-center justify-between rounded-xl border px-3 text-xs font-medium"
              :class="
                editingRule.placement?.includes(opt.code)
                  ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
                  : 'border-theme-border bg-theme-bg text-theme-ink-muted'
              "
              @click="togglePlacement(opt.code)"
            >
              <span>{{ opt.label }}</span>
              <Check v-if="editingRule.placement?.includes(opt.code)" :size="13" />
            </button>
          </div>
        </div>

        <!-- Layer & Depth -->
        <div class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-xs font-medium text-theme-ink">仅展示层生效 (Markdown Only)</p>
              <p class="text-[11px] text-theme-ink-muted">只影响聊天/剧情屏幕显示，不改写发给模型的上下文</p>
            </div>
            <ElasticSwitch
              :model-value="Boolean(editingRule.markdownOnly)"
              aria-label="仅展示层生效"
              size="sm"
              @update:model-value="
                (v) => {
                  if (!editingRule) return;
                  editingRule.markdownOnly = v;
                  if (v) editingRule.promptOnly = false;
                }
              "
            />
          </div>

          <div class="flex items-center justify-between border-t border-theme-border pt-2.5">
            <div>
              <p class="text-xs font-medium text-theme-ink">仅提示词层生效 (Prompt Only)</p>
              <p class="text-[11px] text-theme-ink-muted">只修改发给 AI 的上下文与回复入库文本，不影响展示原貌</p>
            </div>
            <ElasticSwitch
              :model-value="Boolean(editingRule.promptOnly)"
              aria-label="仅提示词层生效"
              size="sm"
              @update:model-value="
                (v) => {
                  if (!editingRule) return;
                  editingRule.promptOnly = v;
                  if (v) editingRule.markdownOnly = false;
                }
              "
            />
          </div>

          <div class="grid grid-cols-3 gap-2 border-t border-theme-border pt-2.5">
            <div>
              <label class="block text-[11px] text-theme-ink-muted">正则宏模式</label>
              <select
                v-model.number="editingRule.substituteRegex"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink focus:outline-none"
              >
                <option :value="0">不替换宏</option>
                <option :value="1">原文宏替换</option>
                <option :value="2">转义宏替换</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] text-theme-ink-muted">最小深度</label>
              <input
                :value="editingRule.minDepth ?? ''"
                type="number"
                placeholder="不限"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
                @input="
                  (e) => {
                    if (!editingRule) return;
                    const v = (e.target as HTMLInputElement).value;
                    editingRule.minDepth = v === '' ? null : Number(v);
                  }
                "
              />
            </div>
            <div>
              <label class="block text-[11px] text-theme-ink-muted">最大深度</label>
              <input
                :value="editingRule.maxDepth ?? ''"
                type="number"
                placeholder="不限"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
                @input="
                  (e) => {
                    if (!editingRule) return;
                    const v = (e.target as HTMLInputElement).value;
                    editingRule.maxDepth = v === '' ? null : Number(v);
                  }
                "
              />
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Main View -->
    <template v-else>
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="emit('back')"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">正则工坊</h1>

        <button
          type="button"
          class="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="openNewRule"
        >
          <Plus :size="16" />
          <span class="whitespace-nowrap shrink-0">新建</span>
        </button>
      </div>

      <!-- Tab Switcher -->
      <div class="shrink-0 px-4 pt-3">
        <div class="grid grid-cols-3 gap-1 rounded-2xl bg-theme-surface-muted p-1">
          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-medium transition-colors"
            :class="activeTab === 'rules' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
            @click="activeTab = 'rules'"
          >
            规则库
          </button>
          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-medium transition-colors"
            :class="activeTab === 'sandbox' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
            @click="activeTab = 'sandbox'"
          >
            测试台
          </button>
          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-medium transition-colors"
            :class="activeTab === 'io' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
            @click="activeTab = 'io'"
          >
            导入导出
          </button>
        </div>
      </div>

      <div
        v-if="notice"
        class="mx-4 mt-2.5 shrink-0 rounded-xl px-3 py-2 text-xs"
        :class="notice.ok ? 'bg-theme-tint text-theme-accent-deep' : 'bg-[#F7ECEA] text-[#8C453E]'"
      >
        {{ notice.text }}
      </div>

      <!-- TAB 1: Rules List -->
      <div
        v-if="activeTab === 'rules'"
        class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 pb-16"
      >
        <p class="text-[11px] leading-relaxed text-theme-ink-muted">
          仿照 RikkaHub 酒馆双层正则管线：支持全局/按角色生效，独立区分「展示层」与「提示词层」。
        </p>

        <div
          v-if="sortedRules.length === 0"
          class="rounded-2xl border border-dashed border-theme-border bg-theme-surface/70 px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          暂无自定义正则规则，点击右上角「新建」或导入酒馆正则 JSON
        </div>

        <div
          v-for="(rule, idx) in sortedRules"
          :key="rule.id"
          class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-3"
        >
          <div class="flex items-start justify-between gap-2">
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="openEditRule(rule)"
            >
              <h2 class="text-sm font-semibold text-theme-ink truncate">
                {{ rule.scriptName || '未命名正则' }}
              </h2>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted">
                {{ rule.scope === 'global' ? '全局' : `绑定 ${rule.characterIds.length} 个角色` }}
                · {{ formatPlacementText(rule.placement) }}
                · {{ formatLayerText(rule) }}
              </p>
            </button>

            <ElasticSwitch
              :model-value="!rule.disabled"
              :aria-label="`开关 ${rule.scriptName}`"
              size="sm"
              @update:model-value="(v) => toggleRuleEnabled(rule, v)"
            />
          </div>

          <p class="truncate rounded-xl bg-theme-bg px-2.5 py-1.5 font-mono text-[11px] text-theme-accent-deep">
            {{ rule.findRegex }}
          </p>

          <div class="flex items-center justify-between gap-2 border-t border-theme-border pt-2">
            <span class="text-[11px] text-theme-ink-muted tabular-nums">
              顺序 #{{ idx + 1 }}
              <template v-if="rule.minDepth !== null || rule.maxDepth !== null">
                · 深度 {{ rule.minDepth ?? 0 }}~{{ rule.maxDepth ?? '∞' }}
              </template>
            </span>

            <div class="flex items-center gap-1">
              <button
                type="button"
                aria-label="上移"
                :disabled="idx === 0"
                class="flex h-8 w-8 items-center justify-center rounded-lg border border-theme-border bg-theme-bg text-theme-ink-muted disabled:opacity-35"
                @click="moveGlobalRegexRule(rule.id, -1)"
              >
                <ArrowUp :size="13" />
              </button>
              <button
                type="button"
                aria-label="下移"
                :disabled="idx === sortedRules.length - 1"
                class="flex h-8 w-8 items-center justify-center rounded-lg border border-theme-border bg-theme-bg text-theme-ink-muted disabled:opacity-35"
                @click="moveGlobalRegexRule(rule.id, 1)"
              >
                <ArrowDown :size="13" />
              </button>
              <button
                type="button"
                class="min-h-[32px] rounded-lg border border-theme-border bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep"
                @click="openEditRule(rule)"
              >
                编辑
              </button>
              <button
                type="button"
                aria-label="删除"
                class="flex h-8 w-8 items-center justify-center rounded-lg border border-theme-border bg-theme-bg text-[#A44A42]"
                @click="handleDeleteRule(rule.id)"
              >
                <Trash2 :size="13" />
              </button>
            </div>
          </div>
        </div>

        <!-- Embedded Card Scripts overview -->
        <div
          v-if="cardEmbeddedPreviewList.length > 0"
          class="space-y-2 border-t border-theme-border pt-3"
        >
          <p class="text-xs font-medium text-theme-accent-deep">角色卡内置正则脚本（只读预览）</p>
          <div
            v-for="item in cardEmbeddedPreviewList"
            :key="item.charId"
            class="rounded-2xl border border-theme-border bg-theme-surface-soft/80 p-3 text-xs"
          >
            <p class="font-semibold text-theme-ink">
              {{ item.charName }} · 共 {{ item.scripts.length }} 条内置脚本
            </p>
            <p class="mt-1 text-[11px] text-theme-ink-muted">
              {{ item.scripts.map((s) => s.scriptName || s.findRegex).join('、') }}
            </p>
          </div>
        </div>
      </div>

      <!-- TAB 2: Live Regex Sandbox -->
      <div
        v-else-if="activeTab === 'sandbox'"
        class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 pb-16"
      >
        <div class="grid grid-cols-3 gap-2">
          <div class="col-span-2">
            <label class="block text-[11px] font-medium text-theme-accent-deep">测试角色上下文</label>
            <select
              v-model="sandboxCharId"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
            >
              <option value="">仅测试全局规则</option>
              <option v-for="c in characters" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-medium text-theme-accent-deep">深度 (Depth)</label>
            <input
              v-model.number="sandboxDepth"
              type="number"
              min="0"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs text-theme-ink tabular-nums focus:outline-none"
            />
          </div>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
          <button
            v-for="opt in [
              { code: 1 as const, label: '用户输入' },
              { code: 2 as const, label: 'AI 回复' },
              { code: 5 as const, label: '世界书' },
            ]"
            :key="opt.code"
            type="button"
            class="min-h-[34px] rounded-xl border text-xs font-medium"
            :class="
              sandboxPlacement === opt.code
                ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
                : 'border-theme-border bg-theme-surface text-theme-ink-muted'
            "
            @click="sandboxPlacement = opt.code"
          >
            {{ opt.label }}
          </button>
        </div>

        <div>
          <div class="flex items-center justify-between gap-2">
            <label class="block text-xs font-medium text-theme-accent-deep">输入待测试文本 / HTML 互动卡</label>
            <button
              type="button"
              class="min-h-[28px] rounded-lg border border-theme-border bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="loadSampleInteractiveCard"
            >
              载入互动卡示例
            </button>
          </div>
          <textarea
            v-model="sandboxInput"
            rows="4"
            class="mt-1 w-full rounded-2xl border border-theme-border bg-theme-surface p-3 font-mono text-xs leading-relaxed text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
            <FlaskConical :size="14" />
            <span>沙盒交互渲染预览 (Live Sandbox)</span>
          </div>
          <div class="rounded-xl bg-theme-bg p-2.5">
            <StoryMixedContent
              :raw-content="sandboxDisplayOutput || '（输出为空）'"
              scope-id="regex-workshop-live-preview"
              theme-id="cream_journal"
              :char-name="sandboxCharacter?.name || 'TA'"
              :hide-status-bar="false"
              @bridge-command="handleSandboxBridgeCommand"
            />
          </div>
          <div
            v-if="sandboxBridgeLogs.length > 0"
            class="space-y-1 rounded-xl border border-dashed border-theme-border bg-theme-bg/70 px-2.5 py-2 text-[11px] text-theme-ink-muted"
          >
            <div class="flex items-center justify-between">
              <span class="font-semibold text-theme-accent-deep">指令桥监听记录</span>
              <button
                type="button"
                class="text-[10px] hover:text-theme-ink"
                @click="sandboxBridgeLogs = []"
              >
                清空
              </button>
            </div>
            <p v-for="(log, lIdx) in sandboxBridgeLogs" :key="lIdx" class="truncate">
              · {{ log }}
            </p>
          </div>
        </div>

        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
            <FlaskConical :size="14" />
            <span>展示层源码 (Display Layer)</span>
          </div>
          <pre class="whitespace-pre-wrap break-words rounded-xl bg-theme-bg p-2.5 font-mono text-xs text-theme-ink">{{ sandboxDisplayOutput || '（输出为空）' }}</pre>

          <div class="flex items-center gap-1.5 pt-1 text-xs font-semibold text-theme-accent-deep">
            <FlaskConical :size="14" />
            <span>提示词层源码 (Prompt Layer)</span>
          </div>
          <pre class="whitespace-pre-wrap break-words rounded-xl bg-theme-bg p-2.5 font-mono text-xs text-theme-ink">{{ sandboxPromptOutput || '（输出为空）' }}</pre>
        </div>
      </div>

      <!-- TAB 3: Import / Export -->
      <div
        v-else
        class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 pb-16"
      >
        <input
          ref="fileInput"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleImportFile"
        />

        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-4">
          <h2 class="text-sm font-semibold text-theme-ink">导入酒馆正则脚本 JSON</h2>
          <p class="text-xs leading-relaxed text-theme-ink-muted">
            完全兼容 SillyTavern 正则扩展导出文件（支持单条对象或脚本数组），导入后将保留 trimStrings、placement、深度限制与层模式设置。
          </p>
          <button
            type="button"
            class="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
            @click="fileInput?.click()"
          >
            <Upload :size="15" />
            <span>选择 .json 文件导入</span>
          </button>
        </div>

        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-4">
          <h2 class="text-sm font-semibold text-theme-ink">导出当前正则库</h2>
          <p class="text-xs leading-relaxed text-theme-ink-muted">
            将本地规则列表导出为标准 SillyTavern Regex JSON 文件，方便在其他客户端或酒馆备份导入。
          </p>
          <button
            type="button"
            class="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="handleExportRules"
          >
            <Download :size="15" />
            <span>导出 {{ sortedRules.length }} 条正则规则 (.json)</span>
          </button>
        </div>
      </div>
    </template>
  </section>
</template>
