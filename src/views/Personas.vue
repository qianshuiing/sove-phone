<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  ChevronLeft,
  Edit3,
  Plus,
  Trash2,
  Upload,
  User,
  VenetianMask,
} from 'lucide-vue-next';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import { createId, useAppStore } from '../composables/useAppStore';
import type { Persona } from '../types/models';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  characters,
  groupChats,
  userMasks,
  globalMask,
  saveUserMask,
  deleteUserMask,
  setGlobalUserMask,
  setCharacterBoundMask,
  setGroupBoundMask,
} = useAppStore();

// 人设列表（直接映射持久化数据结构，支持绑定到聊天室）
const personas = computed<Persona[]>(() => userMasks.value);

const selectedPersonaId = ref<string>(
  globalMask.value?.id || personas.value[0]?.id || ''
);

watch(
  personas,
  (list) => {
    if (list.length === 0) {
      selectedPersonaId.value = '';
      return;
    }
    if (!list.some((p) => p.id === selectedPersonaId.value)) {
      selectedPersonaId.value = globalMask.value?.id || list[0].id;
    }
  },
  { immediate: true }
);

const selectedPersona = computed<Persona | null>(
  () => personas.value.find((p) => p.id === selectedPersonaId.value) ?? null
);

const editingPersona = ref<Persona | null>(null);
const avatarErrorMap = ref<Record<string, boolean>>({});
const avatarFileInput = ref<HTMLInputElement | null>(null);
const editorError = ref('');

const isExistingPersona = computed(() =>
  editingPersona.value ? personas.value.some((p) => p.id === editingPersona.value!.id) : false
);

function startCreatePersona() {
  editorError.value = '';
  editingPersona.value = {
    id: createId('mask'),
    name: '',
    avatar: '',
    gender: '',
    age: '',
    identity: '',
    appearance: '',
    personality: '',
    background: '',
    isGlobal: personas.value.length === 0,
    boundRoomIds: [],
    updatedAt: Date.now(),
  };
}

function openPersonaEditor(persona: Persona) {
  selectedPersonaId.value = persona.id;
  editorError.value = '';
  editingPersona.value = {
    ...persona,
    boundRoomIds: [...(persona.boundRoomIds ?? [])],
  };
}

function handleAvatarFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !editingPersona.value) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string' && editingPersona.value) {
      editingPersona.value.avatar = reader.result;
      avatarErrorMap.value[editingPersona.value.id] = false;
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function handleSavePersona() {
  if (!editingPersona.value) return;
  const name = editingPersona.value.name.trim();
  if (!name) {
    editorError.value = '请填写人设 / OC 名称';
    return;
  }
  const saved: Persona = {
    ...editingPersona.value,
    name,
    avatar: editingPersona.value.avatar.trim(),
    gender: editingPersona.value.gender.trim(),
    age: editingPersona.value.age.trim(),
    identity: editingPersona.value.identity.trim(),
    appearance: editingPersona.value.appearance.trim(),
    personality: editingPersona.value.personality.trim(),
    background: editingPersona.value.background.trim(),
  };
  saveUserMask(saved);
  selectedPersonaId.value = saved.id;
  editingPersona.value = null;
}

function handleDeletePersona(personaId: string) {
  deleteUserMask(personaId);
  if (editingPersona.value?.id === personaId) {
    editingPersona.value = null;
  }
}

function handleToggleSelectedGlobal(enabled: boolean) {
  if (!selectedPersona.value) return;
  setGlobalUserMask(selectedPersona.value.id, enabled);
}

function isRoomBoundToSelected(roomKey: string): boolean {
  if (!selectedPersona.value) return false;
  return (selectedPersona.value.boundRoomIds ?? []).includes(roomKey);
}

function toggleBindCharacterRoom(characterId: string) {
  if (!selectedPersona.value) return;
  const key = `char:${characterId}`;
  const isBound = isRoomBoundToSelected(key);
  setCharacterBoundMask(characterId, isBound ? '' : selectedPersona.value.id);
}

function toggleBindGroupRoom(groupId: string) {
  if (!selectedPersona.value) return;
  const key = `group:${groupId}`;
  const isBound = isRoomBoundToSelected(key);
  setGroupBoundMask(groupId, isBound ? '' : selectedPersona.value.id);
}

function getPersonaMetaSummary(persona: Persona): string {
  const parts = [persona.identity, persona.gender, persona.age].filter((v) => v && v.trim());
  return parts.join(' · ') || '用户人设 / OC 档案';
}

function getBoundRoomCountText(persona: Persona): string {
  const count = persona.boundRoomIds?.length ?? 0;
  return count > 0 ? `已绑定 ${count} 个聊天室` : '未单独绑定聊天室';
}
</script>

<template>
  <section aria-label="面具与人设管理" class="flex h-full flex-col">
    <!-- ========================================== -->
    <!-- LEVEL 1: 人设列表 + 选中设为全局认知 + 绑定 -->
    <!-- ========================================== -->
    <template v-if="!editingPersona">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
          @click="emit('back')"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">面具</h1>

        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
          @click="startCreatePersona"
        >
          <Plus :size="16" />
          <span class="whitespace-nowrap shrink-0">添加</span>
        </button>
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        <!-- 选中人设设为全局认知（弹性开关控制面板） -->
        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-3.5 shadow-[0_4px_14px_rgba(46,58,70,0.05)]">
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 flex-1 items-center gap-2.5">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-theme-accent-deep">
                <VenetianMask :size="18" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-theme-ink truncate">
                  {{
                    selectedPersona
                      ? `选中人设：${selectedPersona.name}`
                      : '请先添加或选中一个人设'
                  }}
                </p>
                <p class="mt-0.5 text-[11px] text-theme-ink-muted truncate">
                  {{
                    globalMask
                      ? `当前全局认知：${globalMask.name}`
                      : '未开启全局认知（仅单独绑定聊天室生效）'
                  }}
                </p>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <span class="text-[11px] font-medium text-theme-accent-deep">全局认知</span>
              <ElasticSwitch
                :model-value="Boolean(selectedPersona?.isGlobal)"
                :disabled="!selectedPersona"
                aria-label="将选中人设设为全局认知"
                @update:model-value="handleToggleSelectedGlobal"
              />
            </div>
          </div>

          <!-- 绑定到聊天室（选中人设后可直接绑定单人/群聊聊天室，同步影响剧情模式） -->
          <div
            v-if="selectedPersona && (characters.length > 0 || groupChats.length > 0)"
            class="border-t border-dashed border-theme-border pt-2.5"
          >
            <p class="mb-2 text-[11px] font-medium text-theme-ink-muted">
              绑定选中人设到聊天室（单人绑定会同步影响剧情模式认知）：
            </p>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="char in characters"
                :key="char.id"
                type="button"
                class="min-h-[30px] rounded-xl border px-2.5 text-[11px] font-medium transition-colors"
                :class="
                  isRoomBoundToSelected(`char:${char.id}`)
                    ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                    : 'border-theme-border bg-theme-bg text-theme-accent-deep hover:bg-theme-tint-hover'
                "
                @click="toggleBindCharacterRoom(char.id)"
              >
                {{ char.name }}
              </button>
              <button
                v-for="group in groupChats"
                :key="group.id"
                type="button"
                class="min-h-[30px] rounded-xl border px-2.5 text-[11px] font-medium transition-colors"
                :class="
                  isRoomBoundToSelected(`group:${group.id}`)
                    ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                    : 'border-theme-border bg-theme-bg text-theme-accent-deep hover:bg-theme-tint-hover'
                "
                @click="toggleBindGroupRoom(group.id)"
              >
                群聊 · {{ group.name }}
              </button>
            </div>
          </div>
        </div>

        <!-- Empty State -->
        <div
          v-if="personas.length === 0"
          class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-surface/80 px-6 py-12 text-center"
        >
          <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-theme-tint text-theme-accent-deep">
            <VenetianMask :size="22" />
          </div>
          <p class="mt-3 text-sm font-medium text-theme-ink">暂无人设</p>
          <p class="mt-1 text-xs leading-relaxed text-theme-ink-muted">
            添加你的人设或 OC 档案，开启全局认知或绑定到指定聊天室
          </p>
          <button
            type="button"
            class="mt-4 min-h-[42px] rounded-xl bg-theme-accent px-5 text-xs font-medium text-theme-on-accent active:scale-95"
            @click="startCreatePersona"
          >
            添加第一个人设
          </button>
        </div>

        <!-- 人设列表 -->
        <div v-else class="space-y-2.5">
          <div
            v-for="persona in personas"
            :key="persona.id"
            class="flex items-center gap-2.5 rounded-3xl border p-3 transition-colors"
            :class="
              selectedPersonaId === persona.id
                ? 'border-theme-accent bg-theme-surface shadow-[0_4px_14px_rgba(46,58,70,0.08)]'
                : 'border-theme-border bg-theme-surface/85'
            "
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-3 text-left"
              @click="selectedPersonaId = persona.id"
            >
              <div class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
                <img
                  v-if="persona.avatar && !avatarErrorMap[persona.id]"
                  :src="persona.avatar"
                  :alt="persona.name"
                  referrerPolicy="no-referrer"
                  class="h-full w-full object-cover"
                  @error="avatarErrorMap[persona.id] = true"
                />
                <User v-else :size="19" />
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <h2 class="text-sm font-semibold text-theme-ink truncate">
                    {{ persona.name }}
                  </h2>
                  <span
                    v-if="persona.isGlobal"
                    class="shrink-0 text-[11px] font-medium text-theme-accent-deep"
                  >
                    · 全局认知
                  </span>
                </div>
                <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
                  {{ getPersonaMetaSummary(persona) }} · {{ getBoundRoomCountText(persona) }}
                </p>
              </div>
            </button>

            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="编辑人设"
                class="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint-hover"
                @click="openPersonaEditor(persona)"
              >
                <Edit3 :size="15" />
              </button>
              <button
                type="button"
                aria-label="删除人设"
                class="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-theme-ink-muted hover:bg-[#FAF0EE] hover:text-[#B4534B]"
                @click="handleDeletePersona(persona.id)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- ========================================== -->
    <!-- LEVEL 2: 添加 / 编辑人设详情                -->
    <!-- ========================================== -->
    <template v-else>
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="editingPersona = null"
        >
          <ChevronLeft :size="18" />
          <span class="whitespace-nowrap shrink-0">取消</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">
          {{ isExistingPersona ? '编辑人设' : '添加人设' }}
        </h1>

        <button
          type="button"
          class="min-h-[38px] rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent active:scale-95"
          @click="handleSavePersona"
        >
          保存
        </button>
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <p
          v-if="editorError"
          class="rounded-xl bg-[#F7ECEA] px-3 py-2 text-xs text-[#8C453E]"
        >
          {{ editorError }}
        </p>

        <!-- Avatar picker -->
        <input
          ref="avatarFileInput"
          type="file"
          accept="image/*"
          class="hidden"
          @change="handleAvatarFileChange"
        />
        <div class="flex items-center gap-3.5 rounded-3xl border border-theme-border bg-theme-surface p-3.5">
          <div class="flex h-15 w-15 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
            <img
              v-if="editingPersona.avatar && !avatarErrorMap[editingPersona.id]"
              :src="editingPersona.avatar"
              :alt="editingPersona.name || '人设头像'"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="avatarErrorMap[editingPersona.id] = true"
            />
            <User v-else :size="24" />
          </div>

          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep"
                @click="avatarFileInput?.click()"
              >
                <Upload :size="12" />
                <span>本地头像</span>
              </button>
              <button
                v-if="editingPersona.avatar"
                type="button"
                class="min-h-[34px] rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink-muted"
                @click="editingPersona.avatar = ''"
              >
                清除
              </button>
            </div>
            <input
              v-model="editingPersona.avatar"
              type="url"
              placeholder="或粘贴头像图片链接..."
              class="w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:outline-none"
            />
          </div>
        </div>

        <!-- Global Elastic Switch Card -->
        <div class="flex items-center justify-between rounded-2xl border border-theme-border bg-theme-surface px-4 py-3.5">
          <div class="min-w-0 pr-3">
            <p class="text-sm font-semibold text-theme-ink">设为全局认知</p>
            <p class="mt-0.5 text-xs text-theme-ink-muted">
              开启后作为默认 User 人设作用于未单独绑定的聊天室与剧情模式
            </p>
          </div>
          <ElasticSwitch
            v-model="editingPersona.isGlobal"
            aria-label="设为全局认知"
          />
        </div>

        <!-- Persona & OC Fields -->
        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">名称 / OC 姓名</label>
            <input
              v-model="editingPersona.name"
              type="text"
              placeholder="例如：林栖 / 旅人"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">性别</label>
              <input
                v-model="editingPersona.gender"
                type="text"
                placeholder="选填"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">年龄</label>
              <input
                v-model="editingPersona.age"
                type="text"
                placeholder="选填"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">身份 / OC 定位</label>
            <input
              v-model="editingPersona.identity"
              type="text"
              placeholder="例如：调查记者 / 旧识学妹 / 星际领航员"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">外貌特征</label>
            <textarea
              v-model="editingPersona.appearance"
              rows="2"
              placeholder="发色、瞳色、穿搭风格等..."
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs leading-relaxed text-theme-ink focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">性格特点</label>
            <textarea
              v-model="editingPersona.personality"
              rows="2"
              placeholder="待人方式、说话习惯、性格底色..."
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs leading-relaxed text-theme-ink focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">背景设定（角色对你的认知）</label>
            <textarea
              v-model="editingPersona.background"
              rows="4"
              placeholder="你与世界观/角色的过往、特殊能力或重要设定..."
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs leading-relaxed text-theme-ink focus:outline-none"
            />
          </div>
        </div>

        <button
          v-if="isExistingPersona"
          type="button"
          class="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[#E5C9C5] bg-[#FAF0EE] text-xs font-medium text-[#A44A42]"
          @click="handleDeletePersona(editingPersona.id)"
        >
          <Trash2 :size="14" />
          <span>删除此人设</span>
        </button>
      </div>
    </template>
  </section>
</template>
