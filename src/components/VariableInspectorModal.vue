<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  History,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Unlock,
  X,
} from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import type {
  CharacterVariableDefinition,
  CharacterVariableType,
  VariableConversationScope,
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
  open: boolean;
  characterId: string;
  scope: VariableConversationScope;
}>();

const emit = defineEmits<{
  close: [];
}>();

const {
  characters,
  getCharacterVariableState,
  resolveCharacterVarValues,
  saveCharacterVariableDefs,
  setCharacterVarSyncMode,
  setCharacterVarManual,
  toggleCharacterVarLock,
  resetCharacterVarsToDefault,
} = useAppStore();

const activeTab = ref<'values' | 'logs'>('values');
const confirmingReset = ref(false);
const showQuickAdd = ref(false);
const stringDrafts = ref<Record<string, string>>({});

const newLabel = ref('');
const newKey = ref('');
const newType = ref<CharacterVariableType>('number');
const newDefault = ref('50');
const newMin = ref('0');
const newMax = ref('100');
const newMaxStep = ref('10');
const newUnit = ref('');

const character = computed(
  () => characters.value.find((c) => c.id === props.characterId) ?? null
);

const varDefs = computed<CharacterVariableDefinition[]>(
  () => character.value?.variables ?? []
);

const varStore = computed(() =>
  props.characterId ? getCharacterVariableState(props.characterId) : null
);

const liveValues = computed(() =>
  props.characterId ? resolveCharacterVarValues(props.characterId, props.scope) : {}
);

watch(
  [() => props.open, liveValues],
  ([isOpen, vals]) => {
    if (!isOpen) {
      confirmingReset.value = false;
      showQuickAdd.value = false;
      return;
    }
    const nextDrafts: Record<string, string> = {};
    for (const def of varDefs.value) {
      if (def.type === 'string') {
        nextDrafts[def.key] = String(vals[def.key] ?? def.defaultValue ?? '');
      }
    }
    stringDrafts.value = nextDrafts;
  },
  { immediate: true, deep: true }
);

function handleApplyPreset(presetId: string) {
  if (!character.value) return;
  const created = createPresetVariables(presetId);
  const existingKeys = new Set(varDefs.value.map((d) => d.key.toLowerCase()));
  const appended = created.filter((d) => !existingKeys.has(d.key.toLowerCase()));
  if (appended.length === 0) return;
  saveCharacterVariableDefs(character.value.id, [...varDefs.value, ...appended]);
}

function handleQuickAddVariable() {
  if (!character.value || !newLabel.value.trim()) return;
  const existingKeys = new Set(varDefs.value.map((d) => d.key.toLowerCase()));
  let candidateKey = normalizeVariableKey(newKey.value.trim() || newLabel.value.trim());
  let suffix = 2;
  while (existingKeys.has(candidateKey.toLowerCase())) {
    candidateKey = `${normalizeVariableKey(newKey.value.trim() || newLabel.value.trim())}_${suffix}`;
    suffix += 1;
  }

  const minVal = newMin.value.trim() ? Number(newMin.value) : undefined;
  const maxVal = newMax.value.trim() ? Number(newMax.value) : undefined;
  const stepVal = newMaxStep.value.trim() ? Number(newMaxStep.value) : undefined;
  const defVal = coerceVariableValue(
    newType.value,
    newDefault.value,
    newType.value === 'number' ? 50 : newType.value === 'boolean' ? false : '',
    Number.isFinite(minVal) ? minVal : undefined,
    Number.isFinite(maxVal) ? maxVal : undefined
  );

  const nextItem: CharacterVariableDefinition = {
    id: `var_${Date.now().toString(36)}`,
    key: candidateKey,
    label: newLabel.value.trim(),
    type: newType.value,
    defaultValue: defVal,
    min: newType.value === 'number' && Number.isFinite(minVal) ? minVal : undefined,
    max: newType.value === 'number' && Number.isFinite(maxVal) ? maxVal : undefined,
    maxStep: newType.value === 'number' && Number.isFinite(stepVal) && (stepVal ?? 0) > 0 ? stepVal : undefined,
    unit: newUnit.value.trim(),
    locked: false,
    showInStatusBar: true,
    ruleHint: '',
    order: varDefs.value.length,
  };

  saveCharacterVariableDefs(character.value.id, [...varDefs.value, nextItem]);
  newLabel.value = '';
  newKey.value = '';
  newDefault.value = '50';
  newUnit.value = '';
  showQuickAdd.value = false;
}

function stepNumberVar(def: CharacterVariableDefinition, delta: number) {
  if (!character.value) return;
  const cur = Number(liveValues.value[def.key] ?? def.defaultValue ?? 0);
  setCharacterVarManual(character.value.id, props.scope, def.key, cur + delta);
}

function commitNumberInput(def: CharacterVariableDefinition, raw: string) {
  if (!character.value) return;
  const n = Number(raw);
  if (!Number.isFinite(n)) return;
  setCharacterVarManual(character.value.id, props.scope, def.key, n);
}

function commitStringInput(def: CharacterVariableDefinition) {
  if (!character.value) return;
  const nextVal = (stringDrafts.value[def.key] ?? '').trim();
  if (!nextVal) return;
  setCharacterVarManual(character.value.id, props.scope, def.key, nextVal);
}

function getProgressPercent(def: CharacterVariableDefinition): number | null {
  if (def.type !== 'number') return null;
  if (typeof def.min !== 'number' || typeof def.max !== 'number' || def.max <= def.min) return null;
  const cur = Number(liveValues.value[def.key] ?? def.defaultValue ?? def.min);
  return Math.max(0, Math.min(100, ((cur - def.min) / (def.max - def.min)) * 100));
}

function handleResetConfirm() {
  if (!character.value) return;
  if (!confirmingReset.value) {
    confirmingReset.value = true;
    return;
  }
  resetCharacterVarsToDefault(character.value.id, props.scope);
  confirmingReset.value = false;
}

function formatLogSource(source: string): string {
  if (source === 'ai') return 'AI 更新';
  if (source === 'manual') return '手动校准';
  if (source === 'rollback') return '撤回回滚';
  if (source === 'variant') return '版本切换';
  if (source === 'reset') return '重置初始';
  if (source === 'statusbar') return '状态栏同步';
  return source;
}

function formatLogTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
</script>

<template>
  <div
    v-if="open && character"
    class="absolute inset-0 z-40 flex items-end bg-theme-ink/30 backdrop-blur-[1px]"
    @click.self="emit('close')"
  >
    <div class="flex max-h-[84%] w-full flex-col rounded-t-[28px] border-t border-theme-border bg-theme-bg shadow-xl">
      <!-- Header -->
      <div class="flex shrink-0 items-center justify-between gap-2 border-b border-theme-border px-4 py-3">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <SlidersHorizontal :size="15" class="shrink-0 text-theme-accent-deep" />
            <h2 class="text-sm font-semibold text-theme-ink truncate">
              变量控制台 · {{ character.name }}
            </h2>
          </div>
          <p class="mt-0.5 text-[11px] text-theme-ink-muted">
            {{ scope === 'story' ? '当前窗口：剧情模式' : '当前窗口：聊天 APP' }} · 自动校验上限与锁定
          </p>
        </div>

        <button
          type="button"
          aria-label="关闭变量面板"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint-hover"
          @click="emit('close')"
        >
          <X :size="18" />
        </button>
      </div>

      <!-- Sync Toggle + Tabs -->
      <div class="shrink-0 space-y-2.5 border-b border-theme-border bg-theme-surface-soft/75 px-4 py-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-medium text-theme-ink">聊天与剧情数值互通</p>
            <p class="text-[10.5px] text-theme-ink-muted">
              {{ varStore?.syncChannels ? '已开启同步 · 线上线下共用同一份实时数值' : '独立模式 · 聊天与剧情各自保存独立数值' }}
            </p>
          </div>
          <ElasticSwitch
            :model-value="varStore?.syncChannels ?? true"
            size="sm"
            aria-label="切换聊天与剧情数值互通"
            @update:model-value="setCharacterVarSyncMode(character.id, $event)"
          />
        </div>

        <div class="grid grid-cols-2 gap-1 rounded-xl bg-theme-surface-muted p-1">
          <button
            type="button"
            class="min-h-[34px] whitespace-nowrap rounded-lg text-xs font-medium transition-colors"
            :class="
              activeTab === 'values'
                ? 'bg-theme-bg text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="activeTab = 'values'"
          >
            实时数值 ({{ varDefs.length }})
          </button>
          <button
            type="button"
            class="min-h-[34px] whitespace-nowrap rounded-lg text-xs font-medium transition-colors"
            :class="
              activeTab === 'logs'
                ? 'bg-theme-bg text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="activeTab = 'logs'"
          >
            变更追踪 ({{ varStore?.logs.length ?? 0 }})
          </button>
        </div>
      </div>

      <!-- Body -->
      <div class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 pb-10">
        <!-- Tab 1: Live Values -->
        <template v-if="activeTab === 'values'">
          <!-- Empty State with Quick Presets -->
          <div
            v-if="varDefs.length === 0"
            class="space-y-3 rounded-2xl border border-dashed border-theme-border bg-theme-surface p-4 text-center"
          >
            <p class="text-xs font-medium text-theme-ink">该角色尚未绑定状态变量</p>
            <p class="text-[11px] leading-relaxed text-theme-ink-muted">
              可一键套用下方预设模板，或在「通讯录 → 编辑角色」中细调上限、步长与状态栏映射
            </p>
            <div class="grid grid-cols-2 gap-2 text-left">
              <button
                v-for="preset in VARIABLE_PRESETS"
                :key="preset.id"
                type="button"
                class="min-h-[42px] rounded-xl border border-theme-border bg-theme-bg px-3 py-2 transition-colors hover:bg-theme-tint-hover"
                @click="handleApplyPreset(preset.id)"
              >
                <p class="text-xs font-semibold text-theme-ink truncate">+ {{ preset.name }}</p>
                <p class="mt-0.5 text-[10px] text-theme-ink-muted truncate">{{ preset.summary }}</p>
              </button>
            </div>
          </div>

          <!-- Active Tracked Variables -->
          <div v-else class="space-y-2.5">
            <div
              v-for="def in varDefs"
              :key="def.id"
              class="rounded-2xl border border-theme-border bg-theme-surface p-3 space-y-2"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-semibold text-theme-ink truncate">{{ def.label }}</span>
                    <span class="font-mono text-[10.5px] text-theme-ink-muted">{{ def.key }}</span>
                  </div>
                  <p class="mt-0.5 text-[10.5px] text-theme-ink-muted tabular-nums">
                    {{
                      [
                        def.type === 'number' && (def.min !== undefined || def.max !== undefined)
                          ? `范围 ${def.min ?? '-∞'}~${def.max ?? '+∞'}`
                          : '',
                        def.type === 'number' && def.maxStep ? `单轮±${def.maxStep}` : '',
                        def.ruleHint || '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || '实时追踪中'
                    }}
                  </p>
                </div>

                <button
                  type="button"
                  :title="def.locked ? '解除锁定（允许 AI 随剧情更新）' : '锁定数值（禁止 AI 改动）'"
                  class="flex min-h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-[11px] font-medium transition-colors"
                  :class="
                    def.locked
                      ? 'border-[#D9A7A0] bg-[#F7ECEA] text-[#8C453E]'
                      : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink'
                  "
                  @click="toggleCharacterVarLock(character.id, def.key)"
                >
                  <Lock v-if="def.locked" :size="11" />
                  <Unlock v-else :size="11" />
                  <span>{{ def.locked ? '已锁防改' : '可更新' }}</span>
                </button>
              </div>

              <!-- Value Controls -->
              <div v-if="def.type === 'number'" class="space-y-1.5">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="减少数值"
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-bg text-theme-accent-deep hover:bg-theme-tint-hover active:scale-95"
                    @click="stepNumberVar(def, -1)"
                  >
                    <Minus :size="14" />
                  </button>

                  <div class="relative flex-1">
                    <input
                      :value="liveValues[def.key]"
                      type="number"
                      class="min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-center text-sm font-semibold text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
                      @change="commitNumberInput(def, ($event.target as HTMLInputElement).value)"
                    />
                    <span
                      v-if="def.unit"
                      class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-theme-ink-muted"
                    >
                      {{ def.unit }}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label="增加数值"
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-bg text-theme-accent-deep hover:bg-theme-tint-hover active:scale-95"
                    @click="stepNumberVar(def, 1)"
                  >
                    <Plus :size="14" />
                  </button>
                </div>

                <div
                  v-if="getProgressPercent(def) !== null"
                  class="h-1.5 w-full overflow-hidden rounded-full bg-theme-border/80"
                >
                  <div
                    class="h-full rounded-full bg-theme-accent transition-all duration-300"
                    :style="{ width: `${getProgressPercent(def)}%` }"
                  />
                </div>
              </div>

              <div
                v-else-if="def.type === 'boolean'"
                class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-3 py-2"
              >
                <span class="text-xs font-medium text-theme-ink">
                  {{ liveValues[def.key] ? '是（已激活）' : '否（未激活）' }}
                </span>
                <ElasticSwitch
                  :model-value="Boolean(liveValues[def.key])"
                  size="sm"
                  :aria-label="def.label"
                  @update:model-value="setCharacterVarManual(character.id, scope, def.key, $event)"
                />
              </div>

              <div v-else class="flex items-center gap-2">
                <input
                  v-model="stringDrafts[def.key]"
                  type="text"
                  class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                  @keydown.enter.prevent="commitStringInput(def)"
                />
                <button
                  type="button"
                  class="min-h-[36px] shrink-0 whitespace-nowrap rounded-xl bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                  @click="commitStringInput(def)"
                >
                  校准
                </button>
              </div>
            </div>
          </div>

          <!-- Inline Quick Add Variable Form -->
          <div class="rounded-2xl border border-theme-border bg-theme-surface-soft/75 p-3 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <button
                type="button"
                class="flex min-h-[34px] items-center gap-1 text-xs font-medium text-theme-accent-deep"
                @click="showQuickAdd = !showQuickAdd"
              >
                <Plus :size="14" />
                <span>{{ showQuickAdd ? '收起快速新增变量' : '快速新增自定义变量' }}</span>
              </button>

              <button
                v-if="varDefs.length > 0"
                type="button"
                class="flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 text-[11px] font-medium transition-colors"
                :class="
                  confirmingReset
                    ? 'border-[#8C453E] bg-[#8C453E] text-white'
                    : 'border-theme-border bg-theme-surface text-theme-ink-muted hover:text-theme-ink'
                "
                @click="handleResetConfirm"
              >
                <RotateCcw :size="12" />
                <span>{{ confirmingReset ? '确认重置为初始值？' : '重置初始值' }}</span>
              </button>
            </div>

            <form
              v-if="showQuickAdd"
              class="space-y-2 border-t border-theme-border pt-2.5 text-xs"
              @submit.prevent="handleQuickAddVariable"
            >
              <div class="grid grid-cols-2 gap-2">
                <input
                  v-model="newLabel"
                  type="text"
                  placeholder="变量名称（如：体力）"
                  class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
                />
                <input
                  v-model="newKey"
                  type="text"
                  placeholder="Key（可选，如 stamina）"
                  class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 font-mono text-xs text-theme-ink focus:outline-none"
                />
              </div>

              <div class="grid grid-cols-3 gap-2">
                <select
                  v-model="newType"
                  class="rounded-xl border border-theme-border bg-theme-bg px-2 py-2 text-xs text-theme-ink focus:outline-none"
                >
                  <option value="number">数字</option>
                  <option value="string">文本</option>
                  <option value="boolean">开关</option>
                </select>
                <input
                  v-model="newDefault"
                  type="text"
                  placeholder="默认值"
                  class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
                />
                <input
                  v-model="newUnit"
                  type="text"
                  placeholder="单位（如 %）"
                  class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
                />
              </div>

              <div v-if="newType === 'number'" class="grid grid-cols-3 gap-2">
                <input
                  v-model="newMin"
                  type="number"
                  placeholder="最小值"
                  class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
                />
                <input
                  v-model="newMax"
                  type="number"
                  placeholder="最大值"
                  class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
                />
                <input
                  v-model="newMaxStep"
                  type="number"
                  placeholder="单轮上限"
                  class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink tabular-nums focus:outline-none"
                />
              </div>

              <button
                type="submit"
                :disabled="!newLabel.trim()"
                class="min-h-[38px] w-full rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent disabled:opacity-45"
              >
                添加并启用该变量
              </button>
            </form>
          </div>
        </template>

        <!-- Tab 2: Audit Logs -->
        <template v-else>
          <div
            v-if="!varStore || varStore.logs.length === 0"
            class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-theme-border bg-theme-surface py-10 text-center"
          >
            <History :size="22" class="text-theme-ink-muted" />
            <p class="mt-2 text-xs text-theme-ink-muted">
              暂无变更追踪记录，下一次 AI 数值变化或手动校准后将记录于此
            </p>
          </div>

          <div v-else class="space-y-2">
            <div
              v-for="entry in varStore.logs"
              :key="entry.id"
              class="rounded-2xl border border-theme-border bg-theme-surface p-3 text-xs"
            >
              <div class="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-theme-ink-muted">
                <span class="font-medium text-theme-accent-deep">
                  {{ formatLogSource(entry.source) }} · {{ entry.scope === 'story' ? '剧情模式' : '聊天 APP' }}
                </span>
                <span class="tabular-nums">{{ formatLogTime(entry.createdAt) }}</span>
              </div>

              <div class="space-y-1">
                <div
                  v-for="(ch, cIdx) in entry.changes"
                  :key="cIdx"
                  class="flex items-center justify-between gap-2 text-[11.5px]"
                >
                  <span class="text-theme-ink truncate">{{ ch.label }}</span>
                  <span class="shrink-0 font-mono text-theme-ink tabular-nums">
                    <template v-if="ch.blockedByLock">
                      {{ ch.oldValue }}（已锁拦截）
                    </template>
                    <template v-else>
                      {{ ch.oldValue }} → {{ ch.newValue }}
                      <span
                        v-if="typeof ch.delta === 'number' && ch.delta !== 0"
                        :class="ch.delta > 0 ? 'text-[#4F7A5A]' : 'text-[#9B544E]'"
                      >
                        ({{ ch.delta > 0 ? `+${ch.delta}` : ch.delta }}{{ ch.clamped ? ' · 限幅' : '' }})
                      </span>
                    </template>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
