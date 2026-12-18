<script setup lang="ts">
import { ref } from 'vue';
import {
  ChevronDown,
  ChevronUp,
  Lock,
  Plus,
  SlidersHorizontal,
  Trash2,
  Unlock,
} from 'lucide-vue-next';
import type {
  CharacterVariableDefinition,
  CharacterVariableType,
} from '../types/models';
import {
  VARIABLE_PRESETS,
  coerceVariableValue,
  createPresetVariables,
  formatVarValue,
  normalizeVariableKey,
} from '../utils/variableEngine';
import ElasticSwitch from './ElasticSwitch.vue';

const props = defineProps<{
  modelValue: CharacterVariableDefinition[];
}>();

const emit = defineEmits<{
  'update:modelValue': [value: CharacterVariableDefinition[]];
}>();

const expandedIds = ref<Record<string, boolean>>({});
const presetNotice = ref('');

function emitNormalized(list: CharacterVariableDefinition[]) {
  const reordered = list.map((item, idx) => ({
    ...item,
    order: idx,
  }));
  emit('update:modelValue', reordered);
}

function toggleExpand(id: string) {
  expandedIds.value = {
    ...expandedIds.value,
    [id]: !expandedIds.value[id],
  };
}

function handleApplyPreset(presetId: string) {
  const created = createPresetVariables(presetId);
  if (created.length === 0) return;

  const existingKeys = new Set(props.modelValue.map((v) => v.key.toLowerCase()));
  const toAppend = created.filter((v) => !existingKeys.has(v.key.toLowerCase()));

  if (toAppend.length === 0) {
    presetNotice.value = '该预设中的变量 key 已全部存在';
    setTimeout(() => {
      presetNotice.value = '';
    }, 2000);
    return;
  }

  emitNormalized([...props.modelValue, ...toAppend]);
  presetNotice.value = `已添加 ${toAppend.length} 个预设变量`;
  setTimeout(() => {
    presetNotice.value = '';
  }, 2000);
}

function handleAddVariable() {
  const existingKeys = new Set(props.modelValue.map((v) => v.key.toLowerCase()));
  let idx = props.modelValue.length + 1;
  let key = `var_${idx}`;
  while (existingKeys.has(key.toLowerCase())) {
    idx += 1;
    key = `var_${idx}`;
  }
  const id = `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const nextItem: CharacterVariableDefinition = {
    id,
    key,
    label: `自定义数值 ${idx}`,
    type: 'number',
    defaultValue: 50,
    min: 0,
    max: 100,
    maxStep: 10,
    unit: '',
    locked: false,
    showInStatusBar: true,
    ruleHint: '',
    order: props.modelValue.length,
  };
  expandedIds.value = { ...expandedIds.value, [id]: true };
  emitNormalized([...props.modelValue, nextItem]);
}

function patchVariable(id: string, patch: Partial<CharacterVariableDefinition>) {
  const next = props.modelValue.map((item) => {
    if (item.id !== id) return item;
    const merged: CharacterVariableDefinition = {
      ...item,
      ...patch,
    };
    if (patch.type && patch.type !== item.type) {
      merged.defaultValue = coerceVariableValue(
        patch.type,
        merged.defaultValue,
        patch.type === 'number' ? 0 : patch.type === 'boolean' ? false : '',
        merged.min,
        merged.max
      );
      if (patch.type === 'number') {
        merged.min = merged.min ?? 0;
        merged.max = merged.max ?? 100;
        merged.maxStep = merged.maxStep ?? 10;
      }
    } else if (patch.key !== undefined) {
      merged.key = normalizeVariableKey(patch.key);
    }
    return merged;
  });
  emitNormalized(next);
}

function handleTypeChange(id: string, rawType: string) {
  const type: CharacterVariableType =
    rawType === 'string' || rawType === 'boolean' ? rawType : 'number';
  patchVariable(id, { type });
}

function moveVariable(index: number, delta: -1 | 1) {
  const target = index + delta;
  if (target < 0 || target >= props.modelValue.length) return;
  const copy = [...props.modelValue];
  const [picked] = copy.splice(index, 1);
  copy.splice(target, 0, picked);
  emitNormalized(copy);
}

function deleteVariable(id: string) {
  emitNormalized(props.modelValue.filter((v) => v.id !== id));
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}
</script>

<template>
  <div class="rounded-2xl border border-theme-border bg-theme-surface-soft/70 p-4 space-y-3">
    <div class="flex items-center justify-between gap-2">
      <div class="min-w-0">
        <div class="flex items-center gap-1.5">
          <SlidersHorizontal :size="14" class="shrink-0 text-theme-accent-deep" />
          <h3 class="text-xs font-semibold text-theme-accent-deep">
            角色变量与防跑偏规则
          </h3>
        </div>
        <p class="mt-0.5 text-[11px] leading-relaxed text-theme-ink-muted">
          绑定后每次对话由系统校验范围、步长与锁定，彻底锁死状态栏与数值不漂移
        </p>
      </div>

      <button
        type="button"
        class="flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
        @click="handleAddVariable"
      >
        <Plus :size="14" />
        <span>新增变量</span>
      </button>
    </div>

    <!-- One-click Presets -->
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-medium text-theme-ink-muted">快捷模板一键套用</span>
        <span v-if="presetNotice" class="text-[11px] font-medium text-theme-accent-deep">
          {{ presetNotice }}
        </span>
      </div>
      <div class="grid grid-cols-2 gap-1.5">
        <button
          v-for="preset in VARIABLE_PRESETS"
          :key="preset.id"
          type="button"
          class="flex min-h-[40px] flex-col justify-center rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-left transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="handleApplyPreset(preset.id)"
        >
          <span class="text-xs font-medium text-theme-ink truncate">+ {{ preset.name }}</span>
          <span class="text-[10px] text-theme-ink-muted truncate">{{ preset.summary }}</span>
        </button>
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-if="modelValue.length === 0"
      class="rounded-xl border border-dashed border-theme-border bg-theme-bg/70 px-3 py-4 text-center text-xs text-theme-ink-muted"
    >
      暂未配置变量 · 可点击上方模板快速导入，或点右上角「新增变量」自定义
    </div>

    <!-- Variable List -->
    <div v-else class="space-y-2">
      <div
        v-for="(item, idx) in modelValue"
        :key="item.id"
        class="rounded-xl border border-theme-border bg-theme-bg p-3 transition-colors"
      >
        <!-- Compact Header -->
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="min-w-0 flex-1 text-left"
            @click="toggleExpand(item.id)"
          >
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-semibold text-theme-ink truncate">
                {{ item.label || item.key }}
              </span>
              <span class="font-mono text-[10.5px] text-theme-ink-muted truncate">
                {{ item.key }}
              </span>
            </div>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted tabular-nums truncate">
              {{
                [
                  `默认 ${formatVarValue(item, item.defaultValue)}`,
                  item.type === 'number' && (item.min !== undefined || item.max !== undefined)
                    ? `${item.min ?? '-∞'}~${item.max ?? '+∞'}`
                    : '',
                  item.type === 'number' && item.maxStep ? `单轮±${item.maxStep}` : '',
                  item.locked ? '已锁定' : '',
                  item.showInStatusBar !== false ? '状态栏显示' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              }}
            </p>
          </button>

          <div class="flex shrink-0 items-center gap-1">
            <button
              type="button"
              :title="item.locked ? '解锁变量' : '锁定变量禁止 AI 修改'"
              :aria-label="item.locked ? '解锁变量' : '锁定变量'"
              class="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
              :class="
                item.locked
                  ? 'border-[#D9A7A0] bg-[#F7ECEA] text-[#8C453E]'
                  : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink'
              "
              @click="patchVariable(item.id, { locked: !item.locked })"
            >
              <Lock v-if="item.locked" :size="13" />
              <Unlock v-else :size="13" />
            </button>

            <button
              type="button"
              :aria-label="expandedIds[item.id] ? '收起详情' : '展开详情'"
              class="flex h-8 w-8 items-center justify-center rounded-lg border border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink"
              @click="toggleExpand(item.id)"
            >
              <ChevronUp v-if="expandedIds[item.id]" :size="14" />
              <ChevronDown v-else :size="14" />
            </button>
          </div>
        </div>

        <!-- Expanded Detail Fields -->
        <div
          v-if="expandedIds[item.id]"
          class="mt-3 space-y-2.5 border-t border-theme-border pt-3 text-xs"
        >
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="mb-1 block text-[11px] font-medium text-theme-accent-deep">显示名称</label>
              <input
                :value="item.label"
                type="text"
                placeholder="例如：好感度"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                @input="patchVariable(item.id, { label: ($event.target as HTMLInputElement).value })"
              />
            </div>

            <div>
              <label class="mb-1 block text-[11px] font-medium text-theme-accent-deep">变量 Key（宏调用）</label>
              <input
                :value="item.key"
                type="text"
                placeholder="例如：affection"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2.5 py-1.5 font-mono text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                @change="patchVariable(item.id, { key: ($event.target as HTMLInputElement).value })"
              />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="mb-1 block text-[11px] font-medium text-theme-accent-deep">类型</label>
              <select
                :value="item.type"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                @change="handleTypeChange(item.id, ($event.target as HTMLSelectElement).value)"
              >
                <option value="number">数字</option>
                <option value="string">文本</option>
                <option value="boolean">开关</option>
              </select>
            </div>

            <div class="col-span-2">
              <label class="mb-1 block text-[11px] font-medium text-theme-accent-deep">初始默认值</label>
              <div v-if="item.type === 'boolean'" class="flex min-h-[32px] items-center justify-between rounded-lg border border-theme-border bg-theme-surface px-2.5">
                <span class="text-xs text-theme-ink">{{ item.defaultValue ? '是 (true)' : '否 (false)' }}</span>
                <ElasticSwitch
                  :model-value="Boolean(item.defaultValue)"
                  size="sm"
                  aria-label="布尔默认值"
                  @update:model-value="patchVariable(item.id, { defaultValue: $event })"
                />
              </div>
              <input
                v-else-if="item.type === 'number'"
                :value="item.defaultValue"
                type="number"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
                @change="
                  patchVariable(item.id, {
                    defaultValue: coerceVariableValue(
                      'number',
                      ($event.target as HTMLInputElement).value,
                      item.defaultValue,
                      item.min,
                      item.max
                    ),
                  })
                "
              />
              <input
                v-else
                :value="String(item.defaultValue ?? '')"
                type="text"
                placeholder="初始文本值"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                @input="patchVariable(item.id, { defaultValue: ($event.target as HTMLInputElement).value })"
              />
            </div>
          </div>

          <div v-if="item.type === 'number'" class="grid grid-cols-4 gap-1.5">
            <div>
              <label class="mb-1 block text-[10.5px] font-medium text-theme-ink-muted">最小值</label>
              <input
                :value="item.min ?? ''"
                type="number"
                placeholder="无"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-xs text-theme-ink tabular-nums focus:outline-none"
                @change="patchVariable(item.id, { min: parseOptionalNumber(($event.target as HTMLInputElement).value) })"
              />
            </div>
            <div>
              <label class="mb-1 block text-[10.5px] font-medium text-theme-ink-muted">最大值</label>
              <input
                :value="item.max ?? ''"
                type="number"
                placeholder="无"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-xs text-theme-ink tabular-nums focus:outline-none"
                @change="patchVariable(item.id, { max: parseOptionalNumber(($event.target as HTMLInputElement).value) })"
              />
            </div>
            <div>
              <label class="mb-1 block text-[10.5px] font-medium text-theme-ink-muted">单轮上限</label>
              <input
                :value="item.maxStep ?? ''"
                type="number"
                min="1"
                placeholder="不限"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-xs text-theme-ink tabular-nums focus:outline-none"
                @change="patchVariable(item.id, { maxStep: parseOptionalNumber(($event.target as HTMLInputElement).value) })"
              />
            </div>
            <div>
              <label class="mb-1 block text-[10.5px] font-medium text-theme-ink-muted">单位</label>
              <input
                :value="item.unit ?? ''"
                type="text"
                placeholder="%"
                class="w-full rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-xs text-theme-ink focus:outline-none"
                @input="patchVariable(item.id, { unit: ($event.target as HTMLInputElement).value })"
              />
            </div>
          </div>

          <div>
            <label class="mb-1 block text-[11px] font-medium text-theme-accent-deep">防跑偏变化说明（注入提示词）</label>
            <input
              :value="item.ruleHint ?? ''"
              type="text"
              placeholder="例如：日常互动变化 ±1~3，严禁无故跳变"
              class="w-full rounded-lg border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              @input="patchVariable(item.id, { ruleHint: ($event.target as HTMLInputElement).value })"
            />
          </div>

          <div class="flex items-center justify-between gap-2 pt-1">
            <label class="flex cursor-pointer items-center gap-1.5 text-[11px] text-theme-ink">
              <input
                type="checkbox"
                :checked="item.showInStatusBar !== false"
                class="h-3.5 w-3.5 accent-[var(--phone-accent,#6E859B)]"
                @change="patchVariable(item.id, { showInStatusBar: ($event.target as HTMLInputElement).checked })"
              />
              <span>同步显示在顶部状态栏</span>
            </label>

            <div class="flex items-center gap-1">
              <button
                type="button"
                :disabled="idx === 0"
                class="rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-[11px] text-theme-ink-muted disabled:opacity-40"
                @click="moveVariable(idx, -1)"
              >
                上移
              </button>
              <button
                type="button"
                :disabled="idx === modelValue.length - 1"
                class="rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-[11px] text-theme-ink-muted disabled:opacity-40"
                @click="moveVariable(idx, 1)"
              >
                下移
              </button>
              <button
                type="button"
                aria-label="删除变量"
                class="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5C8C4] bg-[#F7ECEA] text-[#8C453E]"
                @click="deleteVariable(item.id)"
              >
                <Trash2 :size="12" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
