<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  Camera,
  ChevronLeft,
  Heart,
  ImagePlus,
  Link,
  MapPin,
  MessageSquare,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-vue-next';
import { createId, useAppStore } from '../composables/useAppStore';
import type { MomentsComment, MomentsPost } from '../types/models';
import { generateImageViaApi } from '../utils/mediaApiEngine';
import {
  isMomentsImageApiReady,
  resolveMomentsChatApiConfig,
  runSpontaneousMomentsRound,
  shouldAutoTriggerMomentsRound,
  triggerReactionsToUserMomentsActivity,
} from '../utils/momentsEngine';
import { getEffectiveNow } from '../utils/timeEngine';

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'open-settings'): void;
}>();

const store = useAppStore();

const characters = computed(() => store.characters.value);
const posts = computed(() => store.momentsPosts.value);
const activeMask = computed(() => store.globalMask.value);

const userDisplayName = computed(() => activeMask.value?.name?.trim() || '我');
const userDisplayAvatar = computed(() => activeMask.value?.avatar?.trim() || '');

const chatApiStatus = computed(() =>
  resolveMomentsChatApiConfig(store.aiSettings.value, store.activeChatApiProfile.value)
);
const imageApiReady = computed(() => isMomentsImageApiReady(store.imageApiSettings.value));

const isRefreshing = ref(false);
const noticeBanner = ref<{ ok: boolean; text: string } | null>(null);
const avatarErrorMap = ref<Record<string, boolean>>({});
const imageErrorMap = ref<Record<string, boolean>>({});
const lightboxUrl = ref<string | null>(null);

// Composer modal state
const showComposer = ref(false);
const draftContent = ref('');
const draftLocation = ref('');
const draftImages = ref<string[]>([]);
const draftUrlInput = ref('');
const draftAiPrompt = ref('');
const isGeneratingImage = ref(false);
const composerError = ref('');
const localFileInputRef = ref<HTMLInputElement | null>(null);

// Comment / reply input state
const activeCommentTarget = ref<{
  postId: string;
  replyToType?: 'user' | 'character';
  replyToId?: string;
  replyToName?: string;
} | null>(null);
const commentInputText = ref('');
const isManageMode = ref(false);
const pendingDeletePostId = ref<string | null>(null);
const confirmClearAll = ref(false);

function handleDeletePost(postId: string) {
  if (!isManageMode.value && pendingDeletePostId.value !== postId) {
    pendingDeletePostId.value = postId;
    window.setTimeout(() => {
      if (pendingDeletePostId.value === postId) {
        pendingDeletePostId.value = null;
      }
    }, 3200);
    return;
  }
  pendingDeletePostId.value = null;
  store.deleteMomentsPost(postId);
  setNotice(true, '已删除该条圈子记录');
}

function handleDeleteComment(postId: string, commentId: string) {
  store.deleteMomentsComment(postId, commentId);
  setNotice(true, '已删除该条评论记录');
}

function handleClearAllMoments() {
  if (!confirmClearAll.value) {
    confirmClearAll.value = true;
    window.setTimeout(() => {
      confirmClearAll.value = false;
    }, 3500);
    return;
  }
  confirmClearAll.value = false;
  isManageMode.value = false;
  store.clearAllMomentsPosts();
  setNotice(true, '已清空圈子里的全部记录');
}

function setNotice(ok: boolean, text: string) {
  noticeBanner.value = { ok, text };
  window.setTimeout(() => {
    if (noticeBanner.value?.text === text) {
      noticeBanner.value = null;
    }
  }, 3200);
}

function formatMomentsTime(ts: number): string {
  const effectiveNow = getEffectiveNow(store.timeSettings.value).getTime();
  const diffMin = Math.floor((effectiveNow - ts) / 60_000);
  if (diffMin >= 0 && diffMin < 2) return '刚刚';
  if (diffMin >= 2 && diffMin < 60) return `${diffMin}分钟前`;
  const d = new Date(ts);
  const nowD = new Date(effectiveNow);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (
    d.getFullYear() === nowD.getFullYear() &&
    d.getMonth() === nowD.getMonth() &&
    d.getDate() === nowD.getDate()
  ) {
    return `${hh}:${mm}`;
  }
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hh}:${mm}`;
}

function hasUserLiked(post: MomentsPost): boolean {
  return post.likes.some((l) => l.actorType === 'user' && l.actorId === 'user_self');
}

function handleToggleUserLike(post: MomentsPost) {
  store.toggleMomentsLike(post.id, {
    actorType: 'user',
    actorId: 'user_self',
    actorName: userDisplayName.value,
  });
}

function openCommentBox(
  postId: string,
  replyTarget?: { type: 'user' | 'character'; id: string; name: string }
) {
  activeCommentTarget.value = {
    postId,
    replyToType: replyTarget?.type,
    replyToId: replyTarget?.id,
    replyToName: replyTarget?.name,
  };
  commentInputText.value = '';
}

async function handleSubmitComment() {
  const target = activeCommentTarget.value;
  const text = commentInputText.value.trim();
  if (!target || !text) return;

  const post = posts.value.find((p) => p.id === target.postId);
  if (!post) return;

  const comment: MomentsComment = {
    id: createId('mom_cmt'),
    authorType: 'user',
    authorId: 'user_self',
    authorName: userDisplayName.value,
    authorAvatar: userDisplayAvatar.value || undefined,
    replyToType: target.replyToType,
    replyToId: target.replyToId,
    replyToName: target.replyToName,
    content: text,
    createdAt: getEffectiveNow(store.timeSettings.value).getTime(),
  };

  store.addMomentsComment(post.id, comment);
  activeCommentTarget.value = null;
  commentInputText.value = '';

  const updatedPost = store.momentsPosts.value.find((p) => p.id === post.id);
  if (updatedPost && chatApiStatus.value.ready && characters.value.length > 0) {
    void triggerReactionsToUserMomentsActivity({
      aiSettings: store.aiSettings.value,
      activeChatApiProfile: store.activeChatApiProfile.value,
      characters: characters.value,
      relations: store.characterRelations.value,
      targetPost: updatedPost,
      triggerType: 'user_comment',
      userCommentText: text,
      timeSettings: store.timeSettings.value,
      userMask: activeMask.value,
      getArchive: (charId) => store.ensureActiveArchive(charId),
      islandStates: store.islandCharacterStates.value,
      onLikePost: (pid, actor) => store.toggleMomentsLike(pid, actor),
      onAddComment: (pid, cm) => store.addMomentsComment(pid, cm),
    });
  }
}

async function handleRefreshMoments(isAuto = false) {
  if (isRefreshing.value) return;
  if (!chatApiStatus.value.ready) {
    if (!isAuto) {
      setNotice(false, '请先在「设置 → 聊天 API」配置接口后再刷新圈子');
    }
    return;
  }
  if (characters.value.length === 0) {
    if (!isAuto) {
      setNotice(false, '通讯录中暂无角色，先创建角色后再刷新');
    }
    return;
  }

  isRefreshing.value = true;
  const effectiveNowMs = getEffectiveNow(store.timeSettings.value).getTime();

  try {
    const res = await runSpontaneousMomentsRound({
      aiSettings: store.aiSettings.value,
      activeChatApiProfile: store.activeChatApiProfile.value,
      imageApiSettings: store.imageApiSettings.value,
      characters: characters.value,
      relations: store.characterRelations.value,
      existingPosts: store.momentsPosts.value,
      timeSettings: store.timeSettings.value,
      userMask: activeMask.value,
      getArchive: (charId) => store.ensureActiveArchive(charId),
      islandStates: store.islandCharacterStates.value,
      onAddPost: (post) => store.addMomentsPost(post),
      onLikePost: (pid, actor) => store.toggleMomentsLike(pid, actor),
      onAddComment: (pid, cm) => store.addMomentsComment(pid, cm),
      onTokenUsage: (rec) => store.recordTokenUsage(rec),
    });

    if (!res.ok) {
      if (!isAuto) setNotice(false, res.error);
      return;
    }

    store.updateMomentsActivityMeta({
      lastAutoRoundRealAt: Date.now(),
      lastAutoRoundEffectiveAt: effectiveNowMs,
    });

    if (!isAuto) {
      setNotice(
        true,
        `已更新：新增 ${res.createdPosts} 条动态、${res.addedInteractions} 条互动并同步记忆库`
      );
    }
  } finally {
    isRefreshing.value = false;
  }
}

function openComposer() {
  draftContent.value = '';
  draftLocation.value = '';
  draftImages.value = [];
  draftUrlInput.value = '';
  draftAiPrompt.value = '';
  composerError.value = '';
  showComposer.value = true;
}

function triggerLocalImagePick() {
  localFileInputRef.value?.click();
}

function handleLocalFiles(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (files.length === 0) return;

  const remaining = Math.max(0, 9 - draftImages.value.length);
  for (const file of files.slice(0, remaining)) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && draftImages.value.length < 9) {
        draftImages.value.push(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }
}

function addImageByUrl() {
  const url = draftUrlInput.value.trim();
  if (!url) return;
  if (!/^https?:\/\/|^data:image\//i.test(url)) {
    composerError.value = '请输入以 http(s):// 或 data:image/ 开头的有效图片链接';
    return;
  }
  if (draftImages.value.length >= 9) {
    composerError.value = '最多支持 9 张配图';
    return;
  }
  composerError.value = '';
  draftImages.value.push(url);
  draftUrlInput.value = '';
}

async function handleGenerateAiPhoto() {
  if (!imageApiReady.value || isGeneratingImage.value) return;
  const prompt = draftAiPrompt.value.trim() || draftContent.value.trim();
  if (!prompt) {
    composerError.value = '请输入配图描述或先填写正文内容';
    return;
  }
  if (draftImages.value.length >= 9) {
    composerError.value = '最多支持 9 张配图';
    return;
  }

  composerError.value = '';
  isGeneratingImage.value = true;
  try {
    const res = await generateImageViaApi(store.imageApiSettings.value, prompt);
    if (!res.ok) {
      composerError.value = res.error;
      return;
    }
    draftImages.value.push(res.url);
    draftAiPrompt.value = '';
  } finally {
    isGeneratingImage.value = false;
  }
}

function removeDraftImage(idx: number) {
  draftImages.value.splice(idx, 1);
}

async function handlePublishPost() {
  const text = draftContent.value.trim();
  if (!text && draftImages.value.length === 0) {
    composerError.value = '请输入正文或至少添加一张配图';
    return;
  }

  const newPost: MomentsPost = {
    id: createId('mom_post'),
    authorType: 'user',
    authorId: 'user_self',
    authorName: userDisplayName.value,
    authorAvatar: userDisplayAvatar.value || undefined,
    content: text || '分享了一组照片',
    images: [...draftImages.value],
    location: draftLocation.value.trim() || undefined,
    likes: [],
    comments: [],
    createdAt: getEffectiveNow(store.timeSettings.value).getTime(),
  };

  store.addMomentsPost(newPost);
  showComposer.value = false;
  setNotice(true, '已发布到圈子并同步至角色记忆感知');

  if (chatApiStatus.value.ready && characters.value.length > 0) {
    void triggerReactionsToUserMomentsActivity({
      aiSettings: store.aiSettings.value,
      activeChatApiProfile: store.activeChatApiProfile.value,
      characters: characters.value,
      relations: store.characterRelations.value,
      targetPost: newPost,
      triggerType: 'user_post',
      timeSettings: store.timeSettings.value,
      userMask: activeMask.value,
      getArchive: (charId) => store.ensureActiveArchive(charId),
      islandStates: store.islandCharacterStates.value,
      onLikePost: (pid, actor) => store.toggleMomentsLike(pid, actor),
      onAddComment: (pid, cm) => store.addMomentsComment(pid, cm),
    });
  }
}

function getGridClass(count: number): string {
  if (count <= 1) return 'grid-cols-1 max-w-[210px]';
  if (count === 2 || count === 4) return 'grid-cols-2 max-w-[230px]';
  return 'grid-cols-3 max-w-[260px]';
}

onMounted(() => {
  const effectiveNowMs = getEffectiveNow(store.timeSettings.value).getTime();
  if (
    chatApiStatus.value.ready &&
    characters.value.length > 0 &&
    shouldAutoTriggerMomentsRound(
      store.momentsActivityMeta.value,
      effectiveNowMs,
      store.momentsPosts.value.length
    )
  ) {
    void handleRefreshMoments(true);
  }
});
</script>

<template>
  <section aria-label="圈子应用" class="relative flex h-full flex-col bg-theme-bg text-theme-ink">
    <!-- Top Header -->
    <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
      <button
        type="button"
        class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
        @click="emit('back')"
      >
        <ChevronLeft :size="18" :stroke-width="2" />
        <span class="whitespace-nowrap">返回</span>
      </button>

      <h1 class="text-base font-semibold text-theme-ink truncate">圈子</h1>

      <div class="flex items-center gap-1">
        <button
          v-if="posts.length > 0"
          type="button"
          class="flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition active:scale-95"
          :class="
            isManageMode
              ? 'border-[#DEB1A8] bg-[#FAF0EE] text-[#9A433B]'
              : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink'
          "
          @click="isManageMode = !isManageMode; confirmClearAll = false; pendingDeletePostId = null"
        >
          <Trash2 :size="13" />
          <span class="whitespace-nowrap">{{ isManageMode ? '完成' : '管理' }}</span>
        </button>

        <button
          type="button"
          :disabled="isRefreshing"
          class="flex min-h-[38px] items-center gap-1 rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs font-medium text-theme-accent-deep transition hover:bg-theme-tint-hover active:scale-95 disabled:opacity-60"
          @click="handleRefreshMoments(false)"
        >
          <RefreshCw :size="13" :class="isRefreshing ? 'animate-spin' : ''" />
          <span class="whitespace-nowrap">刷新</span>
        </button>

        <button
          type="button"
          aria-label="发布动态"
          class="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-theme-accent text-theme-on-accent transition hover:bg-theme-accent-deep active:scale-95"
          @click="openComposer"
        >
          <Camera :size="16" />
        </button>
      </div>
    </div>

    <!-- Scrollable Timeline Body -->
    <div class="flex-1 overflow-y-auto overscroll-contain pb-20">
      <!-- WeChat Moments Cover Banner -->
      <div class="relative mb-7 h-32 w-full border-b border-theme-border bg-gradient-to-br from-[#DCE5ED] via-[#E9E4DA] to-[#D4DEE8]">
        <div class="flex h-full flex-col justify-between p-4">
          <div class="flex items-center justify-between text-[11px] text-theme-ink-muted">
            <span>生活时刻与群像日常</span>
            <span>{{ characters.length }} 位好友 · 记忆库互通</span>
          </div>
        </div>

        <!-- User Avatar Badge overlapping bottom right -->
        <div class="absolute -bottom-5 right-4 flex items-end gap-2.5">
          <span class="mb-6 text-sm font-semibold text-theme-ink drop-shadow-xs">
            {{ userDisplayName }}
          </span>
          <div class="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border-2 border-theme-bg bg-theme-surface shadow-sm">
            <img
              v-if="userDisplayAvatar"
              :src="userDisplayAvatar"
              :alt="userDisplayName"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
            />
            <User v-else :size="24" class="text-theme-ink-muted" />
          </div>
        </div>
      </div>

      <div class="space-y-3 px-4">
        <!-- Manage Records Bar -->
        <div
          v-if="isManageMode && posts.length > 0"
          class="flex items-center justify-between gap-2 rounded-2xl border border-[#E5C9C5] bg-[#FAF0EE] px-3.5 py-2.5 text-xs text-[#8D4942]"
        >
          <span>可删除任意动态或单条评论（不影响记忆库）</span>
          <button
            type="button"
            class="shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors"
            :class="
              confirmClearAll
                ? 'bg-[#B44A3E] text-white'
                : 'border border-[#DEB1A8] bg-white text-[#9A433B]'
            "
            @click="handleClearAllMoments"
          >
            {{ confirmClearAll ? '再点确认清空' : '清空全部' }}
          </button>
        </div>

        <!-- Toast / Feedback Banner -->
        <div
          v-if="noticeBanner"
          class="rounded-2xl border px-3 py-2 text-xs font-medium"
          :class="
            noticeBanner.ok
              ? 'border-theme-accent-border bg-theme-tint text-theme-accent-deep'
              : 'border-[#DFC4BF] bg-[#F7ECEA] text-[#8D4942]'
          "
        >
          {{ noticeBanner.text }}
        </div>

        <!-- Missing Chat API Warning (No fake posts generated) -->
        <div
          v-if="!chatApiStatus.ready"
          class="flex items-center justify-between gap-3 rounded-2xl border border-[#E5D7B8] bg-[#FAF4E8] px-3.5 py-2.5 text-xs text-[#7B5D22]"
        >
          <p class="leading-relaxed">
            尚未配置聊天 API：角色自发发帖与评论功能已暂停（不生成假数据），请前往「设置 → 聊天 API」完成配置。
          </p>
          <button
            type="button"
            class="flex shrink-0 items-center gap-1 rounded-xl border border-[#DEC99A] bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#6F5219]"
            @click="emit('open-settings')"
          >
            <Settings :size="12" />
            <span>去配置</span>
          </button>
        </div>

        <!-- Generating indicator -->
        <div
          v-if="isRefreshing"
          class="flex items-center justify-center gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft/80 py-2.5 text-xs text-theme-accent-deep"
        >
          <RefreshCw :size="13" class="animate-spin" />
          <span>角色们正在更新圈子与互相留言…</span>
        </div>

        <!-- Empty Timeline State -->
        <div
          v-if="posts.length === 0 && !isRefreshing"
          class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-surface-soft/75 px-5 py-12 text-center"
        >
          <Camera :size="28" class="text-theme-ink-muted" :stroke-width="1.7" />
          <p class="mt-3 text-sm font-semibold text-theme-ink">圈子还是空的</p>
          <p class="mt-1 max-w-[240px] text-xs leading-relaxed text-theme-ink-muted">
            {{
              chatApiStatus.ready && characters.length > 0
                ? '点击右上角「刷新圈子」让角色发帖互动，或自己先发一条动态。'
                : '配置聊天 API 并在通讯录创建角色后，即可唤醒角色自发动态；你也可以先发布自己的动态。'
            }}
          </p>
          <div class="mt-4 flex flex-wrap justify-center gap-2">
            <button
              v-if="chatApiStatus.ready && characters.length > 0"
              type="button"
              class="min-h-[38px] rounded-xl border border-theme-border bg-theme-tint px-3.5 text-xs font-medium text-theme-accent-deep"
              @click="handleRefreshMoments(false)"
            >
              立即触发角色动态
            </button>
            <button
              type="button"
              class="min-h-[38px] rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent"
              @click="openComposer"
            >
              发一条动态
            </button>
          </div>
        </div>

        <!-- Moments Feed Timeline -->
        <article
          v-for="post in posts"
          :key="post.id"
          class="flex items-start gap-3 border-b border-theme-border/80 pb-4 pt-1 last:border-b-0"
        >
          <!-- Rounded-Square Avatar -->
          <div class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-theme-border bg-theme-tint text-theme-ink-muted">
            <img
              v-if="post.authorAvatar && !avatarErrorMap[post.id]"
              :src="post.authorAvatar"
              :alt="post.authorName"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="avatarErrorMap[post.id] = true"
            />
            <span v-else class="text-xs font-bold text-theme-accent-deep">
              {{ post.authorName.slice(0, 1) || '友' }}
            </span>
          </div>

          <div class="min-w-0 flex-1">
            <!-- Author Name -->
            <div class="flex items-center gap-1.5">
              <span class="text-sm font-semibold text-[#3C5C78] truncate">
                {{ post.authorName }}
              </span>
              <span
                v-if="post.authorType === 'user'"
                class="text-[10px] font-medium text-theme-ink-muted"
              >
                (我)
              </span>
            </div>

            <!-- Post Text -->
            <p class="mt-1 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-theme-ink">
              {{ post.content }}
            </p>

            <!-- 1~9 Photo Grid -->
            <div
              v-if="post.images.length > 0"
              class="mt-2 grid gap-1.5"
              :class="getGridClass(post.images.length)"
            >
              <button
                v-for="(imgUrl, imgIdx) in post.images"
                :key="`${post.id}_img_${imgIdx}`"
                type="button"
                class="group relative overflow-hidden rounded-lg border border-theme-border bg-theme-surface-soft"
                :class="post.images.length === 1 ? 'max-h-56' : 'aspect-square'"
                @click="lightboxUrl = imgUrl"
              >
                <img
                  v-if="!imageErrorMap[`${post.id}_${imgIdx}`]"
                  :src="imgUrl"
                  alt="圈子配图"
                  referrerPolicy="no-referrer"
                  class="h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.03]"
                  @error="imageErrorMap[`${post.id}_${imgIdx}`] = true"
                />
                <div
                  v-else
                  class="flex h-20 w-full items-center justify-center text-[11px] text-theme-ink-muted"
                >
                  图片加载失败
                </div>
              </button>
            </div>

            <!-- Timestamp, Location & Action Controls -->
            <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-theme-ink-muted">
              <div class="flex flex-wrap items-center gap-x-2">
                <span>{{ formatMomentsTime(post.createdAt) }}</span>
                <span v-if="post.location" class="inline-flex items-center gap-0.5 text-[#5A7288]">
                  <MapPin :size="11" />
                  <span>{{ post.location }}</span>
                </span>
              </div>

              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="删除动态"
                  class="flex h-7 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] transition-colors whitespace-nowrap"
                  :class="
                    pendingDeletePostId === post.id || isManageMode
                      ? 'bg-[#FAF0EE] text-[#A44A42]'
                      : 'text-theme-ink-muted hover:bg-[#FAF0EE] hover:text-[#A44A42]'
                  "
                  @click="handleDeletePost(post.id)"
                >
                  <Trash2 :size="12" />
                  <span v-if="pendingDeletePostId === post.id">确认删除</span>
                </button>

                <button
                  type="button"
                  class="inline-flex h-7 items-center gap-1 rounded-lg border border-theme-border bg-theme-surface-soft px-2 text-[11px] transition-colors"
                  :class="hasUserLiked(post) ? 'text-[#B4534B] border-[#E5C9C5] bg-[#FAF0EE]' : 'text-theme-ink-muted hover:text-theme-ink'"
                  @click="handleToggleUserLike(post)"
                >
                  <Heart :size="12" :fill="hasUserLiked(post) ? 'currentColor' : 'none'" />
                  <span>赞</span>
                </button>

                <button
                  type="button"
                  class="inline-flex h-7 items-center gap-1 rounded-lg border border-theme-border bg-theme-surface-soft px-2 text-[11px] text-theme-ink-muted hover:text-theme-ink"
                  @click="openCommentBox(post.id)"
                >
                  <MessageSquare :size="12" />
                  <span>评论</span>
                </button>
              </div>
            </div>

            <!-- Compact WeChat-Style Likes & Comments Card -->
            <div
              v-if="post.likes.length > 0 || post.comments.length > 0"
              class="mt-2.5 rounded-xl border border-theme-border/80 bg-theme-surface-soft/90 px-2.5 py-2 text-xs"
            >
              <!-- Likes List -->
              <div
                v-if="post.likes.length > 0"
                class="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#3C5C78]"
                :class="post.comments.length > 0 ? 'border-b border-theme-border/70 pb-1.5 mb-1.5' : ''"
              >
                <Heart :size="12" class="mt-0.5 shrink-0 text-[#B4534B]" />
                <span>{{ post.likes.map((l) => l.actorName).join('，') }}</span>
              </div>

              <!-- Compact Comments List -->
              <div v-if="post.comments.length > 0" class="space-y-1">
                <div
                  v-for="cmt in post.comments"
                  :key="cmt.id"
                  class="flex items-start justify-between gap-1.5 rounded-md px-1 py-0.5 text-[12px] leading-relaxed transition-colors hover:bg-theme-tint/60"
                >
                  <button
                    type="button"
                    class="min-w-0 flex-1 text-left"
                    @click="
                      openCommentBox(post.id, {
                        type: cmt.authorType,
                        id: cmt.authorId,
                        name: cmt.authorName,
                      })
                    "
                  >
                    <span class="font-semibold text-[#3C5C78]">{{ cmt.authorName }}</span>
                    <template v-if="cmt.replyToName">
                      <span class="text-theme-ink-muted"> 回复 </span>
                      <span class="font-semibold text-[#3C5C78]">{{ cmt.replyToName }}</span>
                    </template>
                    <span class="text-theme-ink">：{{ cmt.content }}</span>
                  </button>
                  <button
                    v-if="isManageMode || cmt.authorType === 'user'"
                    type="button"
                    aria-label="删除评论"
                    class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-theme-ink-muted/80 hover:bg-[#FAF0EE] hover:text-[#A44A42]"
                    @click.stop="handleDeleteComment(post.id, cmt.id)"
                  >
                    <X :size="11" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>

    <!-- Inline Bottom Comment Input Bar -->
    <div
      v-if="activeCommentTarget"
      class="absolute inset-x-0 bottom-14 z-20 border-t border-theme-border bg-theme-surface px-3 py-2.5 shadow-lg"
    >
      <div class="flex items-center gap-2">
        <input
          v-model="commentInputText"
          type="text"
          :placeholder="
            activeCommentTarget.replyToName
              ? `回复 ${activeCommentTarget.replyToName}...`
              : '写评论...'
          "
          class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
          @keydown.enter.prevent="handleSubmitComment"
        />
        <button
          type="button"
          class="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent"
          @click="handleSubmitComment"
        >
          <Send :size="13" />
          <span>发送</span>
        </button>
        <button
          type="button"
          aria-label="取消评论"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint"
          @click="activeCommentTarget = null"
        >
          <X :size="15" />
        </button>
      </div>
    </div>

    <!-- User Post Composer Modal -->
    <div
      v-if="showComposer"
      class="absolute inset-0 z-30 flex items-end justify-center bg-black/45 p-3 backdrop-blur-xs sm:items-center"
      @click.self="showComposer = false"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="发布圈子动态"
        class="max-h-[86dvh] w-full max-w-[376px] overflow-y-auto rounded-3xl border border-theme-border bg-theme-bg p-4 shadow-2xl"
      >
        <div class="flex items-center justify-between border-b border-theme-border pb-2.5">
          <h2 class="text-sm font-semibold text-theme-ink">发布新动态</h2>
          <button
            type="button"
            aria-label="关闭"
            class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint"
            @click="showComposer = false"
          >
            <X :size="16" />
          </button>
        </div>

        <div class="mt-3 space-y-3">
          <textarea
            v-model="draftContent"
            rows="3"
            placeholder="这一刻的想法…"
            class="w-full resize-none rounded-2xl border border-theme-border bg-theme-surface px-3 py-2.5 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />

          <div class="flex items-center gap-2">
            <MapPin :size="14" class="shrink-0 text-theme-ink-muted" />
            <input
              v-model="draftLocation"
              type="text"
              placeholder="所在位置（可选，如：海边书店）"
              class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <!-- Draft Image Grid -->
          <div v-if="draftImages.length > 0" class="grid grid-cols-3 gap-2">
            <div
              v-for="(url, idx) in draftImages"
              :key="`draft_img_${idx}`"
              class="relative aspect-square overflow-hidden rounded-xl border border-theme-border bg-theme-surface-soft"
            >
              <img
                :src="url"
                alt="待发布配图"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover"
              />
              <button
                type="button"
                aria-label="移除配图"
                class="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/55 text-white"
                @click="removeDraftImage(idx)"
              >
                <X :size="11" />
              </button>
            </div>
          </div>

          <!-- Local Upload + Image URL Paste -->
          <input
            ref="localFileInputRef"
            type="file"
            accept="image/*"
            multiple
            class="hidden"
            @change="handleLocalFiles"
          />

          <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft/75 p-3">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-medium text-theme-accent-deep">
                添加配图（{{ draftImages.length }}/9）
              </span>
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2.5 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="triggerLocalImagePick"
              >
                <ImagePlus :size="13" />
                <span>本地选图</span>
              </button>
            </div>

            <div class="flex gap-1.5">
              <div class="relative min-w-0 flex-1">
                <Link :size="12" class="absolute left-2.5 top-1/2 -translate-y-1/2 text-theme-ink-muted" />
                <input
                  v-model="draftUrlInput"
                  type="url"
                  placeholder="粘贴图片链接 (http/https)..."
                  class="w-full rounded-xl border border-theme-border bg-theme-bg py-1.5 pl-7 pr-2.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                />
              </div>
              <button
                type="button"
                class="shrink-0 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint"
                @click="addImageByUrl"
              >
                添加
              </button>
            </div>

            <!-- Optional AI Photo Generation (Shown ONLY when Image API is configured & enabled) -->
            <div
              v-if="imageApiReady"
              class="space-y-1.5 border-t border-theme-border/80 pt-2"
            >
              <label class="flex items-center gap-1 text-[11px] font-medium text-theme-accent-deep">
                <Sparkles :size="12" />
                <span>AI 生成配图（可选）</span>
              </label>
              <div class="flex gap-1.5">
                <input
                  v-model="draftAiPrompt"
                  type="text"
                  placeholder="描述想生成的画面（留空默认用正文）"
                  class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                />
                <button
                  type="button"
                  :disabled="isGeneratingImage"
                  class="flex shrink-0 items-center gap-1 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent disabled:opacity-60"
                  @click="handleGenerateAiPhoto"
                >
                  <Sparkles :size="12" :class="isGeneratingImage ? 'animate-pulse' : ''" />
                  <span>{{ isGeneratingImage ? '生图中' : 'AI 生成配图' }}</span>
                </button>
              </div>
            </div>
          </div>

          <p v-if="composerError" class="text-xs text-[#A44A42]">{{ composerError }}</p>

          <div class="flex justify-end gap-2 pt-1">
            <button
              type="button"
              class="min-h-[38px] rounded-xl border border-theme-border bg-theme-surface px-4 text-xs font-medium text-theme-ink-muted"
              @click="showComposer = false"
            >
              取消
            </button>
            <button
              type="button"
              class="min-h-[38px] rounded-xl bg-theme-accent px-5 text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
              @click="handlePublishPost"
            >
              发表
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Photo Lightbox Preview -->
    <div
      v-if="lightboxUrl"
      class="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
      @click="lightboxUrl = null"
    >
      <img
        :src="lightboxUrl"
        alt="大图预览"
        referrerPolicy="no-referrer"
        class="max-h-[82dvh] max-w-full rounded-2xl object-contain"
      />
    </div>
  </section>
</template>
