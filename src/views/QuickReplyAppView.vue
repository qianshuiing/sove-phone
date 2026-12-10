<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Check,
  ChevronLeft,
  Download,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-vue-next';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import { createId, useAppStore } from '../composables/useAppStore';
import type { QuickReplyItem, QuickReplySet } from '../types/models';
import {
  buildMacroContext,
  evaluateStMacros,
  exportQuickReplySetJson,
  parseQuickReplyImportJson,
} from '../utils/sillyTavernEngine';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  characters,
  userMasks,
  timeSettings,
  quickReplySets,
  saveQuickReplySet,
  deleteQuickReplySet,
} = useAppStore();

type QrTab = 'sets' | 'macros';
const activeTab = ref<QrTab>('sets');
const notice = ref<{ ok: boolean; text: string } | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

// Quick Reply Set Editor
const editingSet = ref<QuickReplySet | null>(null);

// Macro Playground state
const macroCharId = ref<string>(characters.value[0]?.id || '');
const macroInput = ref(
  '现在是 {{isodate}} {{time}}（{{weekday}}）。\n{{char}} 对 {{user}} 露出微笑：{{random:今天想去哪里逛逛？::刚泡好热茶，要不要歇会儿？}}\n幸运检定：{{roll:1d20+2}}'
);

const MACRO_CHIPS = [
  { label: '{{char}}', insert: '{{char}}' },
  { label: '{{user}}', insert: '{{user}}' },
  { label: '{{persona}}', insert: '{{persona}}' },
  { label: '{{time}}', insert: '{{time}}' },
  { label: '{{isodate}}', insert: '{{isodate}}' },
  { label: '{{weekday}}', insert: '{{weekday}}' },
  { label: '{{roll:1d20}}', insert: '{{roll:1d20}}' },
  { label: '{{random:...}}', insert: '{{random:选项A::选项B::选项C}}' },
  { label: '{{pick:...}}', insert: '{{pick:晴天::微风::细雨}}' },
  { label: '{{lastMessage}}', insert: '{{lastMessage}}' },
];

const selectedPlaygroundChar = computed(
  () => characters.value.find((c) => c.id === macroCharId.value) ?? characters.value[0] ?? null
);

const evaluatedMacroPreview = computed(() => {
  if (!selectedPlaygroundChar.value) {
    return macroInput.value;
  }
  const mask = userMasks.value.find((m) => m.isGlobal) ?? null;
  const ctx = buildMacroContext({
    character: selectedPlaygroundChar.value,
    userMask: mask,
    timeSettings: timeSettings.value,
  });
  return evaluateStMacros(macroInput.value, ctx);
});

function startNewSet() {
  notice.value = null;
  editingSet.value = {
    id: createId('qrset'),
    name: `快捷指令集 ${quickReplySets.value.length + 1}`,
    scope: 'global',
    characterIds: [],
    enabled: true,
    items: [
      {
        id: createId('qr'),
        label: '新指令',
        message: '（请继续与 {{user}} 互动）',
        autoSend: false,
        order: 1,
      },
    ],
    updatedAt: Date.now(),
  };
}

function startEditSet(setItem: QuickReplySet) {
  notice.value = null;
  editingSet.value = {
    ...setItem,
    characterIds: [...(setItem.characterIds ?? [])],
    items: setItem.items.map((item) => ({ ...item })),
  };
}

function toggleSetChar(charId: string) {
  if (!editingSet.value) return;
  const setIds = new Set(editingSet.value.characterIds);
  if (setIds.has(charId)) {
    setIds.delete(charId);
  } else {
    setIds.add(charId);
  }
  editingSet.value.characterIds = Array.from(setIds);
}

function addQrItem() {
  if (!editingSet.value) return;
  const maxOrder = editingSet.value.items.reduce((m, i) => Math.max(m, i.order), 0);
  const newItem: QuickReplyItem = {
    id: createId('qr'),
    label: `指令 ${editingSet.value.items.length + 1}`,
    message: '',
    autoSend: false,
    order: maxOrder + 1,
  };
  editingSet.value.items.push(newItem);
}

function removeQrItem(itemId: string) {
  if (!editingSet.value) return;
  editingSet.value.items = editingSet.value.items
    .filter((i) => i.id !== itemId)
    .map((i, idx) => ({ ...i, order: idx + 1 }));
}

function handleSaveSet() {
  if (!editingSet.value) return;
  const validItems = editingSet.value.items
    .map((item, idx) => ({
      ...item,
      label: item.label.trim() || `指令 ${idx + 1}`,
      message: item.message.trim(),
      order: idx + 1,
    }))
    .filter((item) => item.message.length > 0);

  if (validItems.length === 0) {
    notice.value = { ok: false, text: '请至少保留一条内容不为空的快捷指令' };
    return;
  }

  saveQuickReplySet({
    ...editingSet.value,
    name: editingSet.value.name.trim() || '未命名指令集',
    items: validItems,
  });
  editingSet.value = null;
  notice.value = { ok: true, text: '快捷指令集已保存，聊天室与剧情模式可一键触发' };
}

function toggleSetEnabled(setItem: QuickReplySet, enabled: boolean) {
  saveQuickReplySet({
    ...setItem,
    enabled,
  });
}

function handleDeleteSet(setId: string) {
  deleteQuickReplySet(setId);
  if (editingSet.value?.id === setId) editingSet.value = null;
  notice.value = { ok: true, text: '已删除快捷指令集' };
}

async function handleImportQrFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const raw = await file.text();
    const setItem = parseQuickReplyImportJson(raw, file.name.replace(/\.json$/i, ''));
    if (setItem.items.length === 0) {
      notice.value = { ok: false, text: '未识别到有效的 Quick Reply 条目' };
      return;
    }
    saveQuickReplySet(setItem);
    notice.value = {
      ok: true,
      text: `已导入「${setItem.name}」（共 ${setItem.items.length} 条快捷指令）`,
    };
  } catch {
    notice.value = { ok: false, text: '文件解析失败，请确认是 SillyTavern Quick Reply JSON' };
  }
}

function handleExportSet(setItem: QuickReplySet) {
  const json = exportQuickReplySetJson(setItem);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${setItem.name || 'quick-reply'}.json`;
  a.click();
  URL.revokeObjectURL(url);
  notice.value = { ok: true, text: `已导出「${setItem.name}」` };
}

function appendMacroSnippet(snippet: string) {
  macroInput.value = `${macroInput.value}${macroInput.value ? ' ' : ''}${snippet}`;
}
</script>

<template>
  <section
    aria-label="快捷指令"
    class="flex h-full flex-col bg-theme-bg text-theme-ink"
  >
    <!-- Editing Quick Reply Set -->
    <template v-if="editingSet">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="editingSet = null"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">取消</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">编辑指令集</h1>

        <button
          type="button"
          class="min-h-[40px] rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
          @click="handleSaveSet"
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
          <label class="block text-xs font-medium text-theme-accent-deep">指令集名称</label>
          <input
            v-model="editingSet.name"
            type="text"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <p class="text-xs font-medium text-theme-accent-deep">作用域</p>
          <div class="grid grid-cols-2 gap-1.5 rounded-xl bg-theme-surface-muted p-1">
            <button
              type="button"
              class="min-h-[36px] rounded-lg text-xs font-medium"
              :class="editingSet.scope === 'global' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
              @click="editingSet.scope = 'global'"
            >
              全局可用
            </button>
            <button
              type="button"
              class="min-h-[36px] rounded-lg text-xs font-medium"
              :class="editingSet.scope === 'character' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
              @click="editingSet.scope = 'character'"
            >
              指定角色
            </button>
          </div>

          <div v-if="editingSet.scope === 'character'" class="space-y-1.5 pt-1">
            <button
              v-for="char in characters"
              :key="char.id"
              type="button"
              class="flex min-h-[38px] w-full items-center justify-between rounded-xl border px-3 text-xs"
              :class="
                editingSet.characterIds.includes(char.id)
                  ? 'border-theme-accent bg-theme-tint text-theme-ink'
                  : 'border-theme-border bg-theme-bg text-theme-ink-muted'
              "
              @click="toggleSetChar(char.id)"
            >
              <span class="truncate">{{ char.name }}</span>
              <Check v-if="editingSet.characterIds.includes(char.id)" :size="14" class="text-theme-accent-deep" />
            </button>
          </div>
        </div>

        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-theme-accent-deep">指令按钮列表</p>
            <button
              type="button"
              class="flex min-h-[32px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep"
              @click="addQrItem"
            >
              <Plus :size="13" />
              <span>加一条</span>
            </button>
          </div>

          <div
            v-for="(item, idx) in editingSet.items"
            :key="item.id"
            class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-3"
          >
            <div class="flex items-center gap-2">
              <input
                v-model="item.label"
                type="text"
                :placeholder="`按钮标题 ${idx + 1}`"
                class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs font-medium text-theme-ink focus:outline-none"
              />
              <button
                type="button"
                aria-label="删除条目"
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-theme-border bg-theme-bg text-[#A44A42]"
                @click="removeQrItem(item.id)"
              >
                <Trash2 :size="13" />
              </button>
            </div>

            <textarea
              v-model="item.message"
              rows="2"
              placeholder="输入指令内容（支持 {{char}}、{{user}}、{{roll:1d20}} 等宏）"
              class="w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs leading-relaxed text-theme-ink focus:outline-none"
            />

            <div class="flex items-center justify-between pt-0.5">
              <span class="text-[11px] text-theme-ink-muted">
                {{ item.autoSend ? '点击后立即发送并触发回复' : '点击后填入输入框等待微调' }}
              </span>
              <ElasticSwitch
                :model-value="item.autoSend"
                aria-label="是否点击即发送"
                size="sm"
                @update:model-value="(v) => (item.autoSend = v)"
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

        <h1 class="text-base font-semibold text-theme-ink truncate">快捷指令</h1>

        <button
          type="button"
          class="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="startNewSet"
        >
          <Plus :size="16" />
          <span class="whitespace-nowrap shrink-0">新建</span>
        </button>
      </div>

      <div class="shrink-0 px-4 pt-3">
        <div class="grid grid-cols-2 gap-1 rounded-2xl bg-theme-surface-muted p-1">
          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-medium transition-colors"
            :class="activeTab === 'sets' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
            @click="activeTab = 'sets'"
          >
            快捷指令集
          </button>
          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-medium transition-colors"
            :class="activeTab === 'macros' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
            @click="activeTab = 'macros'"
          >
            宏变量测试台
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

      <!-- TAB 1: Quick Reply Sets -->
      <div
        v-if="activeTab === 'sets'"
        class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 pb-16"
      >
        <input
          ref="fileInput"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleImportQrFile"
        />

        <div class="flex items-center justify-between gap-2">
          <p class="text-[11px] text-theme-ink-muted">
            已启用的指令会出现在「聊天」与「剧情模式」输入框上方
          </p>
          <button
            type="button"
            class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep"
            @click="fileInput?.click()"
          >
            <Upload :size="13" />
            <span>导入 QR</span>
          </button>
        </div>

        <div
          v-if="quickReplySets.length === 0"
          class="rounded-2xl border border-dashed border-theme-border bg-theme-surface/70 px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          暂无快捷指令集，点击右上角「新建」或导入酒馆 Quick Reply JSON
        </div>

        <div
          v-for="setItem in quickReplySets"
          :key="setItem.id"
          class="space-y-2.5 rounded-2xl border border-theme-border bg-theme-surface p-3"
        >
          <div class="flex items-start justify-between gap-2">
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="startEditSet(setItem)"
            >
              <div class="flex items-center gap-1.5">
                <Zap :size="14" class="shrink-0 text-theme-accent-deep" />
                <h2 class="text-sm font-semibold text-theme-ink truncate">{{ setItem.name }}</h2>
              </div>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted">
                {{ setItem.scope === 'global' ? '全局' : `绑定 ${setItem.characterIds.length} 个角色` }}
                · {{ setItem.items.length }} 个指令按钮
              </p>
            </button>

            <ElasticSwitch
              :model-value="setItem.enabled"
              :aria-label="`启用 ${setItem.name}`"
              size="sm"
              @update:model-value="(v) => toggleSetEnabled(setItem, v)"
            />
          </div>

          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="item in setItem.items"
              :key="item.id"
              class="rounded-lg border border-theme-border bg-theme-bg px-2 py-1 text-[11px] text-theme-ink"
            >
              {{ item.label }}{{ item.autoSend ? ' · 直发' : '' }}
            </span>
          </div>

          <div class="flex items-center justify-end gap-1.5 border-t border-theme-border pt-2">
            <button
              type="button"
              class="flex min-h-[32px] items-center gap-1 rounded-lg border border-theme-border bg-theme-bg px-2.5 text-[11px] text-theme-ink-muted"
              @click="handleExportSet(setItem)"
            >
              <Download :size="12" />
              <span>导出</span>
            </button>
            <button
              type="button"
              class="min-h-[32px] rounded-lg border border-theme-border bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep"
              @click="startEditSet(setItem)"
            >
              编辑
            </button>
            <button
              type="button"
              aria-label="删除指令集"
              class="flex h-8 w-8 items-center justify-center rounded-lg border border-theme-border bg-theme-bg text-[#A44A42]"
              @click="handleDeleteSet(setItem.id)"
            >
              <Trash2 :size="13" />
            </button>
          </div>
        </div>
      </div>

      <!-- TAB 2: Macro Playground -->
      <div
        v-else
        class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 pb-16"
      >
        <div>
          <label class="block text-[11px] font-medium text-theme-accent-deep">模拟角色上下文</label>
          <select
            v-model="macroCharId"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-xs text-theme-ink focus:outline-none"
          >
            <option v-if="characters.length === 0" value="">暂无角色（请先在通讯录创建）</option>
            <option v-for="c in characters" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="chip in MACRO_CHIPS"
            :key="chip.label"
            type="button"
            class="rounded-lg border border-theme-border bg-theme-surface px-2 py-1 font-mono text-[11px] text-theme-accent-deep hover:bg-theme-tint"
            @click="appendMacroSnippet(chip.insert)"
          >
            + {{ chip.label }}
          </button>
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">宏模板输入</label>
          <textarea
            v-model="macroInput"
            rows="4"
            class="mt-1 w-full rounded-2xl border border-theme-border bg-theme-surface p-3 font-mono text-xs leading-relaxed text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="space-y-1.5 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
            <Sparkles :size="14" />
            <span>实时宏解析结果</span>
          </div>
          <pre class="whitespace-pre-wrap break-words rounded-xl bg-theme-bg p-3 text-xs leading-relaxed text-theme-ink">{{ evaluatedMacroPreview }}</pre>
        </div>
      </div>
    </template>
  </section>
</template>
