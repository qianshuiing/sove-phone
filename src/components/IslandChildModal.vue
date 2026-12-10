<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  Baby,
  FastForward,
  Heart,
  ImagePlus,
  MessageCircle,
  Sparkles,
  Utensils,
  X,
} from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import type { IslandChildProfile } from '../types/models';
import {
  buildChildPortraitPrompt,
  getChildStageLabel,
  getDefaultChildAvatar,
  getNextChildStage,
} from '../utils/islandFamilyEngine';
import { generateImageViaApi } from '../utils/mediaApiEngine';

const props = defineProps<{
  childId: string | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const store = useAppStore();
const talkInput = ref('');
const nameDraft = ref('');
const genderDraft = ref<IslandChildProfile['gender']>('小宝贝');
const replyBanner = ref('');
const actionNotice = ref('');
const errorNotice = ref('');
const isGeneratingAvatar = ref(false);
const showEditProfile = ref(false);
const avatarFileInput = ref<HTMLInputElement | null>(null);

const child = computed<IslandChildProfile | null>(() => {
  if (!props.childId) return null;
  return store.islandChildren.value.find((c) => c.id === props.childId) ?? null;
});

const parentChar = computed(() => {
  if (!child.value) return null;
  return store.characters.value.find((c) => c.id === child.value?.parentCharacterId) ?? null;
});

const nextStageLabel = computed(() => {
  if (!child.value) return null;
  const next = getNextChildStage(child.value.stage);
  return next ? getChildStageLabel(next) : null;
});

watch(
  child,
  (val) => {
    if (!val) return;
    nameDraft.value = val.name;
    genderDraft.value = val.gender;
  },
  { immediate: true }
);

function setNotice(msg: string) {
  actionNotice.value = msg;
  errorNotice.value = '';
  window.setTimeout(() => {
    if (actionNotice.value === msg) actionNotice.value = '';
  }, 3000);
}

function handleCare(careType: 'feed' | 'soothe' | 'play') {
  if (!child.value) return;
  const res = store.careForChild(child.value.id, careType);
  replyBanner.value = res.replyText;
  if (res.stageUpMessage) {
    setNotice(res.stageUpMessage);
  }
}

function handleTalk() {
  if (!child.value) return;
  const text = talkInput.value.trim();
  if (!text) return;
  const res = store.careForChild(child.value.id, 'talk', text);
  talkInput.value = '';
  replyBanner.value = res.replyText;
  if (res.stageUpMessage) {
    setNotice(res.stageUpMessage);
  }
}

function handleAdvanceStage() {
  if (!child.value) return;
  const res = store.advanceChildStage(child.value.id);
  replyBanner.value = res.message;
  if (res.ok) {
    setNotice(res.message);
  }
}

function handleSaveBasicInfo() {
  if (!child.value) return;
  const cleanName = nameDraft.value.trim();
  if (!cleanName) {
    errorNotice.value = '宝宝昵称不能为空';
    return;
  }
  const shouldRefreshSvg = child.value.avatar.startsWith('data:image/svg+xml');
  store.updateChildProfile(child.value.id, {
    name: cleanName,
    gender: genderDraft.value,
    avatar: shouldRefreshSvg
      ? getDefaultChildAvatar(child.value.stage, genderDraft.value)
      : child.value.avatar,
  });
  showEditProfile.value = false;
  setNotice('已保存宝宝信息');
}

function handleToggleLocationArea() {
  if (!child.value) return;
  const toExterior = child.value.locationArea === 'interior';
  store.updateChildProfile(child.value.id, {
    locationArea: toExterior ? 'exterior' : 'interior',
    zoneId: 'villa',
    interiorRoomId: 'living',
    x: toExterior ? -2.4 : -1.5,
    z: toExterior ? 9.4 : 9.2,
    statusText: toExterior ? '在别墅前院草坪吹海风' : '回到别墅室内歇息玩耍',
  });
  setNotice(toExterior ? '已带到别墅前院草坪' : '已抱回别墅室内');
}

function handleToggleChatEnabled() {
  if (!child.value) return;
  const nextVal = !child.value.chatEnabled;
  store.updateChildProfile(child.value.id, { chatEnabled: nextVal });
  setNotice(
    nextVal
      ? `已开启「${child.value.name}」的聊天能力，可前往手机「聊天」单独聊天或加入小家群`
      : '已关闭宝宝独立/群聊发言开关'
  );
}

function handleOpenFamilyGroup() {
  if (!child.value) return;
  store.ensureFamilyGroupChatForChar(child.value.parentCharacterId);
  setNotice('已建立/同步家庭群聊并开启宝宝发言权限，前往手机「聊天」即可对话');
}

function handleUploadAvatar(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file || !child.value) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string' && child.value) {
      store.updateChildProfile(child.value.id, { avatar: reader.result });
      setNotice('已更新宝宝自定义头像');
    }
  };
  reader.readAsDataURL(file);
  target.value = '';
}

async function handleGeneratePortrait() {
  if (!child.value || isGeneratingAvatar.value) return;
  if (!store.imageApiSettings.value.enabled) {
    errorNotice.value = '尚未开启绘图 API，请先前往手机「设置」启用绘图 API';
    return;
  }
  isGeneratingAvatar.value = true;
  errorNotice.value = '';
  try {
    const mask = store.resolveCharacterEffectiveMask(child.value.parentCharacterId);
    const prompt = buildChildPortraitPrompt(child.value, parentChar.value, mask);
    const res = await generateImageViaApi(store.imageApiSettings.value, prompt);
    if (!res.ok) {
      errorNotice.value = res.error || '生成宝宝立绘失败';
      return;
    }
    store.updateChildProfile(child.value.id, { avatar: res.url });
    setNotice('已按父母外貌特征生成专属宝宝头像！');
  } finally {
    isGeneratingAvatar.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="child"
      class="fixed inset-0 z-[72] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      @pointerdown.stop
      @click.self="emit('close')"
    >
      <div
        role="dialog"
        aria-modal="true"
        :aria-label="`${child.name} 成长陪伴卡`"
        class="flex max-h-[85vh] w-full max-w-[376px] flex-col overflow-hidden rounded-[24px] border border-[#CFC8B9] bg-[#EAE6DC] p-4 text-[#2A2E33] shadow-2xl"
      >
        <div class="flex items-start justify-between gap-2.5">
          <div class="flex min-w-0 items-center gap-3">
            <div class="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-white bg-[#FBF8F3] shadow-sm">
              <img
                :src="child.avatar"
                :alt="child.name"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover"
              />
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <h3 class="truncate text-[15px] font-semibold text-[#2A2E33]">
                  {{ child.name }}
                </h3>
                <span class="shrink-0 rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-[#5B564D]">
                  {{ getChildStageLabel(child.stage) }}
                </span>
              </div>
              <p class="mt-0.5 truncate text-[11px] text-[#5B564D]">
                {{ child.parentCharacterName }} 与你的{{ child.gender }} · {{ child.conceptionMode === 'adoption' ? '温柔领养' : '爱的结晶' }}
              </p>
              <div class="mt-1.5 flex items-center gap-2">
                <div class="h-1.5 w-24 overflow-hidden rounded-full bg-[#CFC8B9]">
                  <div
                    class="h-full rounded-full bg-[#536D88] transition-all"
                    :style="{ width: `${Math.min(100, Math.max(4, child.stageProgress))}%` }"
                  />
                </div>
                <span class="text-[10px] tabular-nums text-[#5B564D]">
                  {{ child.stageProgress }}%
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="关闭"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5B564D] hover:bg-black/5"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
          <div class="rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] px-3 py-2 text-xs text-[#2A2E33]">
            <span>{{ child.statusText }}</span>
            <span v-if="child.kaomoji" class="ml-1 text-[#536D88]">{{ child.kaomoji }}</span>
          </div>

          <div
            v-if="replyBanner"
            class="rounded-xl border border-[#C6D5E3] bg-[#EDF3F8] px-3 py-2 text-xs leading-relaxed text-[#2A2E33]"
          >
            {{ replyBanner }}
          </div>

          <div
            v-if="actionNotice"
            class="rounded-xl bg-[#E4ECE5] px-2.5 py-1.5 text-[11px] font-medium text-[#2F5A36]"
          >
            {{ actionNotice }}
          </div>
          <div
            v-if="errorNotice"
            class="rounded-xl bg-[#FAF0EE] px-2.5 py-1.5 text-[11px] font-medium text-[#A44A42]"
          >
            {{ errorNotice }}
          </div>

          <!-- Care Actions -->
          <div class="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              class="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[11px] font-medium hover:bg-white"
              @click="handleCare('feed')"
            >
              <Utensils class="h-3.5 w-3.5 text-[#8C6D3F]" />
              <span>喂食</span>
            </button>
            <button
              type="button"
              class="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[11px] font-medium hover:bg-white"
              @click="handleCare('soothe')"
            >
              <Heart class="h-3.5 w-3.5 text-[#B45E5E]" />
              <span>哄睡安抚</span>
            </button>
            <button
              type="button"
              class="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[11px] font-medium hover:bg-white"
              @click="handleCare('play')"
            >
              <Baby class="h-3.5 w-3.5 text-[#4B6277]" />
              <span>逗玩互动</span>
            </button>
          </div>

          <!-- Simple Talk Input -->
          <div class="flex gap-1.5">
            <input
              v-model="talkInput"
              type="text"
              placeholder="温柔地跟宝宝说句话..."
              class="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] px-2.5 text-xs placeholder:text-[#7A7469] focus:outline-none"
              @keyup.enter="handleTalk"
            />
            <button
              type="button"
              :disabled="!talkInput.trim()"
              class="min-h-[38px] shrink-0 rounded-xl bg-[#2A2E33] px-3 text-xs font-medium text-[#FFE5BA] disabled:opacity-40"
              @click="handleTalk"
            >
              对话
            </button>
          </div>

          <!-- Portrait & Stage Controls -->
          <div class="rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-medium text-[#5B564D]">形象与成长管理</span>
              <button
                type="button"
                class="text-[11px] font-medium text-[#4B6277] underline-offset-2 hover:underline"
                @click="showEditProfile = !showEditProfile"
              >
                {{ showEditProfile ? '收起资料修改' : '改名 / 改性别' }}
              </button>
            </div>

            <div v-if="showEditProfile" class="space-y-2 rounded-lg bg-white/80 p-2">
              <input
                v-model="nameDraft"
                type="text"
                placeholder="宝宝昵称"
                class="min-h-[34px] w-full rounded-lg border border-[#CFC8B9] bg-white px-2.5 text-xs focus:outline-none"
              />
              <div class="flex items-center gap-1.5">
                <button
                  v-for="g in (['男宝宝', '女宝宝', '小宝贝'] as const)"
                  :key="g"
                  type="button"
                  class="flex-1 min-h-[30px] rounded-lg border text-[11px]"
                  :class="
                    genderDraft === g
                      ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                      : 'border-[#CFC8B9] bg-white text-[#5B564D]'
                  "
                  @click="genderDraft = g"
                >
                  {{ g }}
                </button>
              </div>
              <button
                type="button"
                class="min-h-[32px] w-full rounded-lg bg-[#2A2E33] text-[11px] font-medium text-[#FFE5BA]"
                @click="handleSaveBasicInfo"
              >
                保存资料
              </button>
            </div>

            <div class="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                :disabled="isGeneratingAvatar"
                class="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[#CFC8B9] bg-white px-2 text-[11px] font-medium text-[#2A2E33] hover:bg-[#FCFBF8] disabled:opacity-50"
                @click="handleGeneratePortrait"
              >
                <Sparkles class="h-3.5 w-3.5 text-[#8C6D3F]" />
                <span>{{ isGeneratingAvatar ? '绘图中...' : '父母特征生图' }}</span>
              </button>
              <button
                type="button"
                class="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[#CFC8B9] bg-white px-2 text-[11px] font-medium text-[#2A2E33] hover:bg-[#FCFBF8]"
                @click="avatarFileInput?.click()"
              >
                <ImagePlus class="h-3.5 w-3.5 text-[#4B6277]" />
                <span>上传本地头像</span>
              </button>
              <input
                ref="avatarFileInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="handleUploadAvatar"
              />
            </div>

            <div class="grid grid-cols-2 gap-1.5">
              <button
                v-if="nextStageLabel"
                type="button"
                class="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-[#2A2E33] px-2 text-[11px] font-medium text-[#FFE5BA]"
                @click="handleAdvanceStage"
              >
                <FastForward class="h-3.5 w-3.5" />
                <span>推进到{{ nextStageLabel }}</span>
              </button>
              <button
                type="button"
                class="inline-flex min-h-[36px] items-center justify-center rounded-xl border border-[#CFC8B9] bg-white px-2 text-[11px] font-medium text-[#2A2E33] hover:bg-[#FCFBF8]"
                :class="nextStageLabel ? '' : 'col-span-2'"
                @click="handleToggleLocationArea"
              >
                {{ child.locationArea === 'interior' ? '抱到小岛院子玩' : '抱回别墅室内' }}
              </button>
            </div>
          </div>

          <!-- Optional Child Solo Chat & Family Group Chat -->
          <div class="rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-[11px] font-medium text-[#2A2E33]">
                  独立聊天 / 家庭群聊发言（可选）
                </p>
                <p class="text-[10px] text-[#7A7469]">
                  开启后可在手机「聊天」单聊或加入小家群聊
                </p>
              </div>
              <button
                type="button"
                class="min-h-[30px] shrink-0 rounded-lg border px-2.5 text-[11px] font-medium transition-colors"
                :class="
                  child.chatEnabled
                    ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                    : 'border-[#CFC8B9] bg-[#F4F1EA] text-[#5B564D]'
                "
                @click="handleToggleChatEnabled"
              >
                {{ child.chatEnabled ? '已开启' : '未开启' }}
              </button>
            </div>
            <button
              type="button"
              class="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] text-[11px] font-medium text-[#2A2E33] hover:bg-white"
              @click="handleOpenFamilyGroup"
            >
              <MessageCircle class="h-3.5 w-3.5 text-[#4B6277]" />
              <span>一键建立 / 同步「小家群聊」</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
