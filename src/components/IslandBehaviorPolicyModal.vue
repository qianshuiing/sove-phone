<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  Check,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import type {
  CharacterBehaviorOverride,
  CharacterProfile,
  IslandBehaviorActionItem,
  IslandBehaviorPolicy,
  IslandBehaviorTier,
} from '../types/models';
import {
  formatBehaviorTierLabel,
  getPermittedWhitelistActions,
  isActionPermittedByPolicy,
  isTierPermittedByPolicy,
} from '../utils/behaviorWhitelist';

const props = withDefaults(
  defineProps<{
    open: boolean;
    initialCharacterId?: string | null;
  }>(),
  {
    initialCharacterId: null,
  }
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
}>();

const store = useAppStore();

const selectedScope = ref<'global' | string>('global');
const tierFilter = ref<'all' | IslandBehaviorTier>('all');
const showAddForm = ref(false);
const editingActionId = ref<string | null>(null);
const noticeMsg = ref('');

const newLabel = ref('');
const newTier = ref<IslandBehaviorTier>('daily');
const newNote = ref('');
const newKaomoji = ref('');

const editLabel = ref('');
const editTier = ref<IslandBehaviorTier>('daily');
const editNote = ref('');
const editKaomoji = ref('');

watch(
  () => [props.open, props.initialCharacterId] as const,
  ([isOpen, initCharId]) => {
    if (!isOpen) return;
    if (initCharId && store.characters.value.some((c) => c.id === initCharId)) {
      selectedScope.value = initCharId;
    } else {
      selectedScope.value = 'global';
    }
    editingActionId.value = null;
    showAddForm.value = false;
    noticeMsg.value = '';
  },
  { immediate: true }
);

const isGlobalScope = computed(() => selectedScope.value === 'global');

const selectedCharacter = computed<CharacterProfile | null>(() => {
  if (isGlobalScope.value) return null;
  return store.characters.value.find((c) => c.id === selectedScope.value) ?? null;
});

const characterOverrideRecord = computed<CharacterBehaviorOverride | null>(() => {
  if (!selectedCharacter.value) return null;
  return store.characterBehaviorOverrides.value[selectedCharacter.value.id] ?? null;
});

const isUsingGlobalForChar = computed<boolean>(() => {
  if (isGlobalScope.value) return false;
  if (!characterOverrideRecord.value) return true;
  return characterOverrideRecord.value.useGlobalDefault;
});

const activePolicy = computed<IslandBehaviorPolicy>(() => {
  if (isGlobalScope.value) {
    return store.globalBehaviorPolicy.value;
  }
  return store.resolveEffectiveBehaviorPolicy(selectedCharacter.value?.id);
});

const permittedCount = computed(
  () => getPermittedWhitelistActions(activePolicy.value).length
);

const filteredActions = computed<IslandBehaviorActionItem[]>(() => {
  if (tierFilter.value === 'all') return activePolicy.value.actions;
  return activePolicy.value.actions.filter((a) => a.tier === tierFilter.value);
});

function flashNotice(msg: string) {
  noticeMsg.value = msg;
  window.setTimeout(() => {
    if (noticeMsg.value === msg) noticeMsg.value = '';
  }, 2400);
}

function commitPolicyChange(nextPolicy: IslandBehaviorPolicy) {
  if (isGlobalScope.value || !selectedCharacter.value) {
    store.updateGlobalBehaviorPolicy(nextPolicy);
    return;
  }
  store.setCharacterBehaviorOverride(selectedCharacter.value.id, {
    ...nextPolicy,
    useGlobalDefault: false,
    updatedAt: Date.now(),
  });
}

function setCharacterOverrideMode(useCustomOverride: boolean) {
  if (!selectedCharacter.value) return;
  if (!useCustomOverride) {
    store.resetCharacterBehaviorToGlobal(selectedCharacter.value.id);
    editingActionId.value = null;
    showAddForm.value = false;
    flashNotice(`「${selectedCharacter.value.name}」已恢复继承全局默认`);
    return;
  }
  const base = store.globalBehaviorPolicy.value;
  store.setCharacterBehaviorOverride(selectedCharacter.value.id, {
    ...base,
    actions: base.actions.map((a) => ({ ...a })),
    useGlobalDefault: false,
    updatedAt: Date.now(),
  });
  flashNotice(`已开启「${selectedCharacter.value.name}」独立覆盖配置`);
}

function toggleAdultConfirmed20Plus() {
  const cur = activePolicy.value;
  const nextVal = !cur.adultConfirmed20Plus;
  commitPolicyChange({
    ...cur,
    adultConfirmed20Plus: nextVal,
    allowRomance: nextVal ? cur.allowRomance : false,
    allowNsfw: nextVal ? cur.allowNsfw : false,
  });
  flashNotice(
    nextVal
      ? '已确认 20+ 成年向权限，可手动开启亲昵与 NSFW 层级'
      : '已关闭 20+ 确认开关，恋爱亲昵与 NSFW 权限已自动锁定'
  );
}

function toggleAllowRomance() {
  const cur = activePolicy.value;
  if (!cur.adultConfirmed20Plus) {
    flashNotice('请先开启上方的「20+ 成年向确认开关」');
    return;
  }
  commitPolicyChange({
    ...cur,
    allowRomance: !cur.allowRomance,
  });
}

function toggleAllowNsfw() {
  const cur = activePolicy.value;
  if (!cur.adultConfirmed20Plus) {
    flashNotice('请先开启上方的「20+ 成年向确认开关」');
    return;
  }
  commitPolicyChange({
    ...cur,
    allowNsfw: !cur.allowNsfw,
  });
}

function toggleStrictWhitelist() {
  const cur = activePolicy.value;
  commitPolicyChange({
    ...cur,
    strictWhitelist: !cur.strictWhitelist,
  });
}

function toggleActionEnabled(actionId: string) {
  const cur = activePolicy.value;
  const target = cur.actions.find((a) => a.id === actionId);
  if (!target) return;
  if (!target.enabled && !isTierPermittedByPolicy(target.tier, cur)) {
    flashNotice(`请先在上方解锁「${formatBehaviorTierLabel(target.tier)}」权限`);
    return;
  }
  commitPolicyChange({
    ...cur,
    actions: cur.actions.map((a) =>
      a.id === actionId ? { ...a, enabled: !a.enabled } : a
    ),
  });
}

function startEditAction(item: IslandBehaviorActionItem) {
  editingActionId.value = item.id;
  editLabel.value = item.label;
  editTier.value = item.tier;
  editNote.value = item.note;
  editKaomoji.value = item.kaomoji || '';
}

function cancelEditAction() {
  editingActionId.value = null;
}

function saveEditAction(actionId: string) {
  const cleanLabel = editLabel.value.trim();
  if (!cleanLabel) return;
  const cur = activePolicy.value;
  commitPolicyChange({
    ...cur,
    actions: cur.actions.map((a) =>
      a.id === actionId
        ? {
            ...a,
            label: cleanLabel.slice(0, 32),
            tier: editTier.value,
            note: editNote.value.trim().slice(0, 140),
            kaomoji: editKaomoji.value.trim().slice(0, 20),
          }
        : a
    ),
  });
  editingActionId.value = null;
  flashNotice('已保存动作设定与备注');
}

function deleteAction(actionId: string) {
  const cur = activePolicy.value;
  commitPolicyChange({
    ...cur,
    actions: cur.actions.filter((a) => a.id !== actionId),
  });
  if (editingActionId.value === actionId) {
    editingActionId.value = null;
  }
  flashNotice('已从白名单移除该动作');
}

function addCustomAction() {
  const cleanLabel = newLabel.value.trim();
  if (!cleanLabel) return;
  const cur = activePolicy.value;
  const tierUnlocked = isTierPermittedByPolicy(newTier.value, cur);
  const created: IslandBehaviorActionItem = {
    id: `act_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label: cleanLabel.slice(0, 32),
    note: newNote.value.trim().slice(0, 140),
    tier: newTier.value,
    enabled: tierUnlocked,
    kaomoji: newKaomoji.value.trim().slice(0, 20),
    isPreset: false,
  };
  commitPolicyChange({
    ...cur,
    actions: [created, ...cur.actions],
  });
  newLabel.value = '';
  newNote.value = '';
  newKaomoji.value = '';
  showAddForm.value = false;
  flashNotice(
    tierUnlocked
      ? '已新增自定义动作并启用'
      : `已新增「${created.label}」（请开启对应权限后启用）`
  );
}

function resetActionsToPreset() {
  if (isGlobalScope.value || !selectedCharacter.value) {
    store.resetGlobalBehaviorToPreset();
    flashNotice('全局策略已恢复默认安全模板（成人权限已关闭）');
  } else {
    store.resetCharacterBehaviorActionsToPreset(selectedCharacter.value.id);
    flashNotice(`「${selectedCharacter.value.name}」的动作列表已恢复预置模板`);
  }
  editingActionId.value = null;
}

function getTierBadgeClass(tier: IslandBehaviorTier): string {
  if (tier === 'nsfw') return 'border-[#C98B84] bg-[#F7E7E5] text-[#8A3B34]';
  if (tier === 'romance') return 'border-[#D4AE7A] bg-[#F9EFE0] text-[#7D521B]';
  return 'border-[#BFC7BF] bg-[#ECF1EC] text-[#355238]';
}

function hasCharOverride(charId: string): boolean {
  const rec = store.characterBehaviorOverrides.value[charId];
  return Boolean(rec && !rec.useGlobalDefault);
}
</script>

<template>
  <div
    v-if="open"
    class="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
    @pointerdown.stop
    @click.self="emit('update:open', false)"
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-label="20+ 行为权限与动作白名单"
      class="flex max-h-[90%] w-full max-w-[362px] flex-col overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#EAE6DC] shadow-2xl"
    >
      <!-- Modal Header -->
      <div class="flex shrink-0 items-start justify-between gap-2 border-b border-[#D5CEC0] bg-[#E3DDD0] px-4 py-3">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <ShieldCheck class="h-4 w-4 shrink-0 text-[#4B6277]" />
            <h2 class="truncate text-sm font-semibold text-[#2A2E33]">
              行为权限与动作白名单
            </h2>
          </div>
          <p class="mt-0.5 text-[11px] text-[#5B564D]">
            同步约束：小岛/室内自由活动 · 线上聊天 · 线下剧情
          </p>
        </div>
        <button
          type="button"
          aria-label="关闭权限面板"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5B564D] transition-colors hover:bg-black/5"
          @click="emit('update:open', false)"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Scope Switcher: Global Default + Individual Character Overrides -->
      <div class="shrink-0 border-b border-[#D5CEC0] bg-[#F2EEE5] px-3 py-2">
        <div class="flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            class="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors"
            :class="
              isGlobalScope
                ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                : 'border-[#CFC8B9] bg-[#FCFBF8] text-[#3B3832] hover:bg-white'
            "
            @click="selectedScope = 'global'"
          >
            <span>全局默认</span>
          </button>

          <button
            v-for="char in store.characters.value"
            :key="char.id"
            type="button"
            class="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors"
            :class="
              selectedScope === char.id
                ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                : 'border-[#CFC8B9] bg-[#FCFBF8] text-[#3B3832] hover:bg-white'
            "
            @click="selectedScope = char.id"
          >
            <span class="max-w-[78px] truncate">{{ char.name }}</span>
            <span
              v-if="hasCharOverride(char.id)"
              class="rounded bg-[#D6913B]/25 px-1 py-0.2 text-[9px] font-semibold"
            >
              独立
            </span>
          </button>
        </div>
      </div>

      <!-- Scrollable Body -->
      <div class="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
        <!-- Flash Notice -->
        <div
          v-if="noticeMsg"
          class="rounded-xl border border-[#B8C7D6] bg-[#E6EDF3] px-3 py-2 text-[11px] font-medium text-[#243748]"
        >
          {{ noticeMsg }}
        </div>

        <!-- Per-Character Inheritance / Override Toggle -->
        <div
          v-if="selectedCharacter"
          class="rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-2.5"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="truncate text-xs font-semibold text-[#2A2E33]">
                {{ selectedCharacter.name }} 的规则模式
              </p>
              <p class="mt-0.5 text-[10px] text-[#6A6358]">
                {{
                  isUsingGlobalForChar
                    ? '当前沿用全局默认；任意修改会自动转为单角色独立覆盖'
                    : '已启用单角色独立覆盖，互不影响其他角色'
                }}
              </p>
            </div>
            <div class="flex shrink-0 rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] p-0.5 text-[11px]">
              <button
                type="button"
                class="min-h-[30px] rounded-md px-2 font-medium whitespace-nowrap transition-colors"
                :class="isUsingGlobalForChar ? 'bg-[#2A2E33] text-[#FFE5BA]' : 'text-[#5B564D]'"
                @click="setCharacterOverrideMode(false)"
              >
                沿用全局
              </button>
              <button
                type="button"
                class="min-h-[30px] rounded-md px-2 font-medium whitespace-nowrap transition-colors"
                :class="!isUsingGlobalForChar ? 'bg-[#2A2E33] text-[#FFE5BA]' : 'text-[#5B564D]'"
                @click="setCharacterOverrideMode(true)"
              >
                独立覆盖
              </button>
            </div>
          </div>
        </div>

        <!-- 20+ Adult Confirmation & Permission Tier Switches -->
        <div class="space-y-2 rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-3">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <ShieldAlert class="h-4 w-4 text-[#8C453E]" />
              <span class="text-xs font-semibold text-[#2A2E33]">
                20+ 成年向分级权限（默认关闭）
              </span>
            </div>
            <span class="tabular-nums text-[10px] font-medium text-[#6A6358]">
              已允许 {{ permittedCount }} 项
            </span>
          </div>

          <!-- 20+ Confirmation Switch -->
          <button
            type="button"
            class="flex min-h-[46px] w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors"
            :class="
              activePolicy.adultConfirmed20Plus
                ? 'border-[#8C453E] bg-[#FAF0EE]'
                : 'border-[#CFC8B9] bg-[#F4F1EA]'
            "
            @click="toggleAdultConfirmed20Plus"
          >
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold text-[#2A2E33]">
                20+ 成年人确认开关
              </div>
              <div class="mt-0.5 text-[10px] leading-snug text-[#5B564D]">
                确认已年满 20 周岁，才可手动解锁恋爱亲昵与 NSFW 私密设定
              </div>
            </div>
            <span
              class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap"
              :class="
                activePolicy.adultConfirmed20Plus
                  ? 'bg-[#8C453E] text-white'
                  : 'bg-[#D8D1C4] text-[#4B463F]'
              "
            >
              {{ activePolicy.adultConfirmed20Plus ? '已确认' : '已锁定' }}
            </span>
          </button>

          <!-- Romance Permission -->
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors"
            :class="
              !activePolicy.adultConfirmed20Plus
                ? 'border-[#E0D9CB] bg-[#F7F4EE] opacity-65'
                : activePolicy.allowRomance
                ? 'border-[#B68236] bg-[#FAF2E4]'
                : 'border-[#CFC8B9] bg-[#F4F1EA]'
            "
            @click="toggleAllowRomance"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1 text-xs font-semibold text-[#2A2E33]">
                <Lock v-if="!activePolicy.adultConfirmed20Plus" class="h-3 w-3 text-[#8C7F6D]" />
                <span>恋爱亲昵互动权限</span>
              </div>
              <div class="mt-0.5 text-[10px] leading-snug text-[#5B564D]">
                允许拥抱、轻吻、耳畔情话、共浴护理等恋爱亲密互动
              </div>
            </div>
            <span
              class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap"
              :class="
                activePolicy.allowRomance
                  ? 'bg-[#8C6D3F] text-white'
                  : 'bg-[#D8D1C4] text-[#4B463F]'
              "
            >
              {{ activePolicy.allowRomance ? '已开启' : '关闭' }}
            </span>
          </button>

          <!-- NSFW Permission -->
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors"
            :class="
              !activePolicy.adultConfirmed20Plus
                ? 'border-[#E0D9CB] bg-[#F7F4EE] opacity-65'
                : activePolicy.allowNsfw
                ? 'border-[#8C453E] bg-[#FAF0EE]'
                : 'border-[#CFC8B9] bg-[#F4F1EA]'
            "
            @click="toggleAllowNsfw"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1 text-xs font-semibold text-[#2A2E33]">
                <Lock v-if="!activePolicy.adultConfirmed20Plus" class="h-3 w-3 text-[#8C7F6D]" />
                <span>NSFW 成人私密互动权限</span>
              </div>
              <div class="mt-0.5 text-[10px] leading-snug text-[#5B564D]">
                允许 20+ 成年向深吻、卧房缠绵、敏感爱抚等私密互动描写
              </div>
            </div>
            <span
              class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap"
              :class="
                activePolicy.allowNsfw
                  ? 'bg-[#8C453E] text-white'
                  : 'bg-[#D8D1C4] text-[#4B463F]'
              "
            >
              {{ activePolicy.allowNsfw ? '已开启' : '关闭' }}
            </span>
          </button>

          <!-- Strict Whitelist Enforcement -->
          <button
            type="button"
            class="flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors"
            :class="
              activePolicy.strictWhitelist
                ? 'border-[#4B6277] bg-[#ECF1F5]'
                : 'border-[#CFC8B9] bg-[#F4F1EA]'
            "
            @click="toggleStrictWhitelist"
          >
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold text-[#2A2E33]">
                严格白名单模式
              </div>
              <div class="mt-0.5 text-[10px] leading-snug text-[#5B564D]">
                仅允许角色自主触发下方勾选且已解锁的动作，禁止擅自越界
              </div>
            </div>
            <span
              class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap"
              :class="
                activePolicy.strictWhitelist
                  ? 'bg-[#2A2E33] text-[#FFE5BA]'
                  : 'bg-[#D8D1C4] text-[#4B463F]'
              "
            >
              {{ activePolicy.strictWhitelist ? '严格' : '宽松' }}
            </span>
          </button>
        </div>

        <!-- Action Whitelist Management -->
        <div class="space-y-2 rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-semibold text-[#2A2E33]">
              可进行动作白名单与说明
            </span>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                class="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[11px] font-medium text-[#3B3832] hover:bg-white"
                @click="resetActionsToPreset"
              >
                <RotateCcw class="h-3 w-3" />
                <span>恢复预置</span>
              </button>
              <button
                type="button"
                class="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#2A2E33] px-2.5 text-[11px] font-medium text-[#FFE5BA] hover:bg-[#3A4047]"
                @click="showAddForm = !showAddForm"
              >
                <Plus class="h-3.5 w-3.5" />
                <span>新增动作</span>
              </button>
            </div>
          </div>

          <!-- Tier Filter Tabs -->
          <div class="grid grid-cols-4 gap-1 rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] p-0.5 text-[11px]">
            <button
              v-for="tab in ([
                { id: 'all', label: '全部' },
                { id: 'daily', label: '日常' },
                { id: 'romance', label: '恋爱亲昵' },
                { id: 'nsfw', label: 'NSFW' },
              ] as const)"
              :key="tab.id"
              type="button"
              class="min-h-[30px] rounded-md px-1 font-medium whitespace-nowrap transition-colors"
              :class="tierFilter === tab.id ? 'bg-[#2A2E33] text-[#FFE5BA]' : 'text-[#5B564D]'"
              @click="tierFilter = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>

          <!-- Add Custom Action Form -->
          <div
            v-if="showAddForm"
            class="space-y-2 rounded-xl border border-[#4B6277]/40 bg-[#F4F7FA] p-2.5"
          >
            <div class="text-[11px] font-semibold text-[#2A2E33]">新增自定义行为与备注</div>
            <input
              v-model="newLabel"
              type="text"
              maxlength="32"
              placeholder="动作名称（例如：沙发抱抱撒娇、私密挑逗...）"
              class="min-h-[38px] w-full rounded-lg border border-[#CFC8B9] bg-white px-2.5 text-xs text-[#2A2E33] placeholder:text-[#7A7469] focus:outline-none"
            />
            <div class="grid grid-cols-3 gap-1">
              <button
                v-for="tierOpt in (['daily', 'romance', 'nsfw'] as const)"
                :key="tierOpt"
                type="button"
                class="min-h-[32px] rounded-lg border text-[11px] font-medium transition-colors"
                :class="
                  newTier === tierOpt
                    ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                    : 'border-[#CFC8B9] bg-white text-[#3B3832]'
                "
                @click="newTier = tierOpt"
              >
                {{ formatBehaviorTierLabel(tierOpt) }}
              </button>
            </div>
            <textarea
              v-model="newNote"
              rows="2"
              maxlength="140"
              placeholder="备注说明（写清楚这个动作是什么、尺度和互动方式，方便自己和角色理解）"
              class="w-full rounded-lg border border-[#CFC8B9] bg-white px-2.5 py-1.5 text-xs text-[#2A2E33] placeholder:text-[#7A7469] focus:outline-none"
            />
            <div class="flex items-center gap-1.5">
              <input
                v-model="newKaomoji"
                type="text"
                maxlength="20"
                placeholder="颜文字（可选）"
                class="min-h-[36px] min-w-0 flex-1 rounded-lg border border-[#CFC8B9] bg-white px-2.5 text-xs text-[#2A2E33] placeholder:text-[#7A7469] focus:outline-none"
              />
              <button
                type="button"
                class="min-h-[36px] rounded-lg border border-[#CFC8B9] bg-white px-2.5 text-xs font-medium text-[#5B564D]"
                @click="showAddForm = false"
              >
                取消
              </button>
              <button
                type="button"
                :disabled="!newLabel.trim()"
                class="min-h-[36px] rounded-lg bg-[#2A2E33] px-3 text-xs font-medium text-[#FFE5BA] disabled:opacity-40"
                @click="addCustomAction"
              >
                添加
              </button>
            </div>
          </div>

          <!-- Action List -->
          <div v-if="filteredActions.length === 0" class="py-4 text-center text-xs text-[#7A7469]">
            该分类下暂无动作，可点击「新增动作」或「恢复预置」
          </div>

          <div class="space-y-2">
            <div
              v-for="item in filteredActions"
              :key="item.id"
              class="rounded-xl border p-2.5 transition-colors"
              :class="
                isActionPermittedByPolicy(item, activePolicy)
                  ? 'border-[#A7B8C8] bg-[#F8FAFC]'
                  : 'border-[#DDD6C8] bg-[#F4F1EA]'
              "
            >
              <!-- Inline Edit Mode -->
              <div v-if="editingActionId === item.id" class="space-y-2">
                <input
                  v-model="editLabel"
                  type="text"
                  maxlength="32"
                  placeholder="动作名称"
                  class="min-h-[36px] w-full rounded-lg border border-[#CFC8B9] bg-white px-2.5 text-xs text-[#2A2E33] focus:outline-none"
                />
                <div class="grid grid-cols-3 gap-1">
                  <button
                    v-for="tierOpt in (['daily', 'romance', 'nsfw'] as const)"
                    :key="tierOpt"
                    type="button"
                    class="min-h-[30px] rounded-lg border text-[11px] font-medium"
                    :class="
                      editTier === tierOpt
                        ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                        : 'border-[#CFC8B9] bg-white text-[#3B3832]'
                    "
                    @click="editTier = tierOpt"
                  >
                    {{ formatBehaviorTierLabel(tierOpt) }}
                  </button>
                </div>
                <textarea
                  v-model="editNote"
                  rows="2"
                  maxlength="140"
                  placeholder="动作备注说明..."
                  class="w-full rounded-lg border border-[#CFC8B9] bg-white px-2.5 py-1.5 text-xs text-[#2A2E33] focus:outline-none"
                />
                <div class="flex items-center gap-1.5">
                  <input
                    v-model="editKaomoji"
                    type="text"
                    maxlength="20"
                    placeholder="颜文字"
                    class="min-h-[34px] min-w-0 flex-1 rounded-lg border border-[#CFC8B9] bg-white px-2 text-xs text-[#2A2E33] focus:outline-none"
                  />
                  <button
                    type="button"
                    class="min-h-[34px] rounded-lg border border-[#CFC8B9] bg-white px-2.5 text-[11px] text-[#5B564D]"
                    @click="cancelEditAction"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    :disabled="!editLabel.trim()"
                    class="min-h-[34px] rounded-lg bg-[#2A2E33] px-3 text-[11px] font-medium text-[#FFE5BA] disabled:opacity-40"
                    @click="saveEditAction(item.id)"
                  >
                    保存
                  </button>
                </div>
              </div>

              <!-- Read Mode -->
              <div v-else class="flex items-start gap-2">
                <button
                  type="button"
                  :aria-label="`切换启用：${item.label}`"
                  class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors"
                  :class="
                    isActionPermittedByPolicy(item, activePolicy)
                      ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                      : !isTierPermittedByPolicy(item.tier, activePolicy)
                      ? 'border-[#CFC8B9] bg-[#E8E2D6] text-[#9A9183]'
                      : 'border-[#B6AEA0] bg-white text-transparent'
                  "
                  @click="toggleActionEnabled(item.id)"
                >
                  <Lock v-if="!isTierPermittedByPolicy(item.tier, activePolicy)" class="h-3 w-3" />
                  <Check v-else class="h-3.5 w-3.5" />
                </button>

                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-xs font-semibold text-[#2A2E33]">
                      {{ item.label }}
                    </span>
                    <span
                      v-if="item.kaomoji"
                      class="text-[11px] text-[#536D88]"
                    >
                      {{ item.kaomoji }}
                    </span>
                    <span
                      class="rounded border px-1.5 py-0.2 text-[10px] font-medium whitespace-nowrap"
                      :class="getTierBadgeClass(item.tier)"
                    >
                      {{ formatBehaviorTierLabel(item.tier) }}
                    </span>
                  </div>

                  <p class="mt-1 text-[11px] leading-relaxed text-[#5B564D]">
                    <span class="font-medium text-[#3B3832]">备注：</span>
                    {{ item.note || '暂无备注说明，可点击右侧编辑补充。' }}
                  </p>

                  <p
                    v-if="!isTierPermittedByPolicy(item.tier, activePolicy)"
                    class="mt-1 text-[10px] text-[#8C453E]"
                  >
                    需先开启「20+ 确认」与「{{ formatBehaviorTierLabel(item.tier) }}权限」才可生效
                  </p>
                </div>

                <div class="flex shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    aria-label="编辑动作"
                    class="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CFC8B9] bg-white text-[#4B463F] hover:bg-[#FAF7F2]"
                    @click="startEditAction(item)"
                  >
                    <Pencil class="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="删除动作"
                    class="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CFC8B9] bg-white text-[#8C453E] hover:bg-[#FAF0EE]"
                    @click="deleteAction(item.id)"
                  >
                    <Trash2 class="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
