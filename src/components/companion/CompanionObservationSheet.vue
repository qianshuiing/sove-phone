<script setup lang="ts">
import { ref } from 'vue';
import {
  ArrowLeftRight,
  Eye,
  Home,
  Loader2,
  MessageCircle,
  RefreshCw,
  Settings,
  Sparkles,
  X,
} from 'lucide-vue-next';
import type {
  CharacterProfile,
  CompanionCozyRoom,
  CompanionObservationState,
} from '../../types/models';
import CompanionCharPicker from './CompanionCharPicker.vue';

const props = defineProps<{
  open: boolean;
  character: CharacterProfile | null;
  characters: CharacterProfile[];
  hintByCharId?: Record<string, string>;
  observation: CompanionObservationState | null;
  cozyRoom: CompanionCozyRoom | null;
  imageApiReady: boolean;
  obsBusy: boolean;
  roomBusy: boolean;
  noticeText: string;
  errorText: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'select-char', charId: string): void;
  (e: 'clear-char'): void;
  (e: 'go-contacts'): void;
  (e: 'go-settings'): void;
  (e: 'refresh-obs'): void;
  (e: 'generate-room', customAtmosphere: string): void;
  (e: 'follow-up-draft', draftId: string, draftText: string): void;
}>();

const activeTab = ref<'obs' | 'room'>('obs');
const atmosphereInput = ref('');
const lightboxUrl = ref<string | null>(null);

function handleGenerateRoom() {
  if (props.roomBusy) return;
  emit('generate-room', atmosphereInput.value.trim());
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[88vh] w-full max-w-[400px] flex-col overflow-hidden rounded-t-3xl border border-theme-border bg-theme-bg text-theme-ink shadow-2xl sm:rounded-3xl">
        <div class="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-theme-border sm:hidden" />

        <header class="flex items-center justify-between border-b border-theme-border/80 px-4 py-3">
          <div class="min-w-0">
            <h2 class="truncate text-[15px] font-semibold text-theme-ink">
              {{ character ? `观察室与小屋 · ${character.name}` : '角色观察室 & 温馨小屋' }}
            </h2>
            <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted">
              {{
                character
                  ? observation
                    ? `${observation.location} · ${observation.mood}`
                    : '查看 TA 的后台状态、草稿箱与专属房间'
                  : '先选一位角色，再查看或生成私人后台'
              }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <button
              v-if="character"
              type="button"
              class="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint whitespace-nowrap"
              @click="emit('clear-char')"
            >
              <ArrowLeftRight :size="13" />
              <span>换人</span>
            </button>
            <button
              type="button"
              aria-label="关闭观察室"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink"
              @click="emit('close')"
            >
              <X :size="18" />
            </button>
          </div>
        </header>

        <!-- Sub-tabs once a character is picked -->
        <div
          v-if="character"
          class="grid grid-cols-2 gap-2 border-b border-theme-border/60 bg-theme-surface px-4 py-2"
        >
          <button
            type="button"
            class="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'obs'
                ? 'bg-theme-accent text-theme-on-accent'
                : 'text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink'
            "
            @click="activeTab = 'obs'"
          >
            <Eye :size="13" />
            <span>后台与草稿箱</span>
          </button>
          <button
            type="button"
            class="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'room'
                ? 'bg-theme-accent text-theme-on-accent'
                : 'text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink'
            "
            @click="activeTab = 'room'"
          >
            <Home :size="13" />
            <span>温馨小屋</span>
          </button>
        </div>

        <div class="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
          <p
            v-if="noticeText"
            class="rounded-xl bg-theme-tint px-3 py-2 text-[11px] leading-relaxed text-theme-ink-muted"
          >
            {{ noticeText }}
          </p>
          <p
            v-if="errorText"
            class="rounded-xl bg-[#FAF0EE] px-3 py-2 text-[11px] leading-relaxed text-[#9A433B]"
          >
            {{ errorText }}
          </p>

          <!-- Step 1: Pick Character -->
          <CompanionCharPicker
            v-if="!character"
            :characters="characters"
            :hint-by-char-id="hintByCharId"
            action-hint="选择一位角色，打开 TA 没聊天的后台动态、未寄出的草稿，或为 TA 生成专属温馨小屋。"
            @select="(id) => emit('select-char', id)"
            @go-contacts="emit('go-contacts')"
          />

          <!-- Tab A: Observation & Deleted Drafts -->
          <template v-else-if="activeTab === 'obs'">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-[14px] font-semibold text-theme-ink truncate">
                  {{ observation?.activity || '尚未刷新此刻状态' }}
                </p>
                <p v-if="observation" class="mt-0.5 text-[11px] text-theme-ink-muted truncate">
                  {{ observation.location }} · {{ observation.mood }} · 在听《{{ observation.listeningTitle }}》
                </p>
              </div>
              <button
                type="button"
                :disabled="obsBusy"
                class="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover whitespace-nowrap disabled:opacity-50"
                @click="emit('refresh-obs')"
              >
                <Loader2 v-if="obsBusy" :size="13" class="animate-spin" />
                <RefreshCw v-else :size="13" />
                <span>{{ observation ? '更新此刻' : '生成此刻' }}</span>
              </button>
            </div>

            <div v-if="obsBusy && !observation" class="flex items-center gap-2 py-8 justify-center text-xs text-theme-ink-muted">
              <Loader2 :size="15" class="animate-spin text-theme-accent-deep" />
              <span>正在读取 {{ character.name }} 的后台生活切片…</span>
            </div>

            <template v-else-if="observation">
              <p class="rounded-2xl bg-theme-surface-soft px-3.5 py-3 text-xs leading-relaxed text-theme-ink">
                {{ observation.innerMonologue }}
              </p>

              <div v-if="observation.memoNotes.length > 0" class="space-y-1 px-0.5">
                <p class="text-[11px] font-medium text-theme-ink-muted">手机备忘录记着</p>
                <p
                  v-for="(note, idx) in observation.memoNotes"
                  :key="idx"
                  class="text-xs leading-relaxed text-theme-ink-muted"
                >
                  · {{ note }}
                </p>
              </div>

              <div class="border-t border-theme-border/60 pt-3 space-y-2.5">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold text-theme-ink">未寄出的草稿箱</span>
                  <span class="text-[11px] text-theme-ink-muted">打了又删掉的话</span>
                </div>

                <div
                  v-for="draft in observation.deletedDrafts"
                  :key="draft.id"
                  class="rounded-2xl bg-theme-surface-soft p-3 space-y-2"
                >
                  <div class="flex items-center justify-between gap-2 text-[10px] text-theme-ink-muted tabular-nums">
                    <span>{{ draft.deletedAtLabel }}</span>
                    <span>{{ draft.reasonHint }}</span>
                  </div>
                  <p class="text-xs leading-relaxed text-theme-ink line-through decoration-theme-ink-muted/50">
                    “{{ draft.text }}”
                  </p>
                  <div class="flex justify-end">
                    <button
                      type="button"
                      class="flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors"
                      :class="
                        draft.followedUp
                          ? 'text-theme-ink-muted hover:bg-theme-tint'
                          : 'bg-theme-tint text-theme-accent-deep hover:bg-theme-tint-hover'
                      "
                      @click="emit('follow-up-draft', draft.id, draft.text)"
                    >
                      <MessageCircle :size="12" />
                      <span>{{ draft.followedUp ? '再去聊聊这句' : '去单聊追问 TA' }}</span>
                    </button>
                  </div>
                </div>
              </div>
            </template>
          </template>

          <!-- Tab B: Exclusive Cozy Room (Image API) -->
          <template v-else>
            <div class="space-y-3">
              <!-- Generated Cozy Room Showcase -->
              <div
                v-if="cozyRoom"
                class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface p-3.5"
              >
                <button
                  type="button"
                  class="block w-full overflow-hidden rounded-xl bg-theme-surface-soft"
                  @click="lightboxUrl = cozyRoom.imageUrl"
                >
                  <img
                    :src="cozyRoom.imageUrl"
                    :alt="cozyRoom.roomTitle"
                    referrerpolicy="no-referrer"
                    class="h-52 w-full object-cover"
                  />
                </button>
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="text-[15px] font-semibold text-theme-ink">
                      {{ cozyRoom.roomTitle }}
                    </h3>
                    <span class="text-[11px] text-theme-ink-muted">私人后台</span>
                  </div>
                  <p class="mt-1 text-xs leading-relaxed text-theme-ink-muted">
                    {{ cozyRoom.roomStyleSummary }}
                  </p>
                </div>

                <div
                  v-if="cozyRoom.interiorDetails.length > 0"
                  class="border-t border-theme-border/60 pt-2.5 space-y-1.5"
                >
                  <p class="text-[11px] font-medium text-theme-ink-muted">屋子里的角落细节</p>
                  <p
                    v-for="(detail, idx) in cozyRoom.interiorDetails"
                    :key="idx"
                    class="text-xs leading-relaxed text-theme-ink"
                  >
                    · {{ detail }}
                  </p>
                </div>
              </div>

              <!-- No Room Yet -->
              <div
                v-else
                class="rounded-2xl bg-theme-surface-soft px-4 py-6 text-center space-y-2"
              >
                <Home :size="24" class="mx-auto text-theme-accent-deep" />
                <p class="text-sm font-semibold text-theme-ink">
                  尚未布置 {{ character.name }} 的温馨小屋
                </p>
                <p class="text-xs leading-relaxed text-theme-ink-muted">
                  将根据 {{ character.name }} 的人设性格与日常习惯，调用「设置 → 生图 API」绘出一间独属于 TA 的私人后台房间。
                </p>
              </div>

              <!-- Image API Missing Warning -->
              <div
                v-if="!imageApiReady"
                class="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF4E8] px-3.5 py-3 text-xs text-[#7B5D22]"
              >
                <span class="leading-relaxed">生图 API 暂未开启或未填写接口，配置后即可生成专属小屋画面。</span>
                <button
                  type="button"
                  class="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-white px-3 text-[11px] font-semibold text-[#6F5219] whitespace-nowrap"
                  @click="emit('go-settings')"
                >
                  <Settings :size="12" />
                  <span>去设置</span>
                </button>
              </div>

              <!-- Custom Atmosphere & Generate Action -->
              <div class="space-y-2 border-t border-theme-border/60 pt-3">
                <label class="block text-[11px] font-medium text-theme-ink-muted">
                  补充小屋氛围偏好（可选，留空完全按角色人设性格发挥）
                </label>
                <input
                  v-model="atmosphereInput"
                  type="text"
                  placeholder="例如：雨夜暖光阁楼 / 摆满黑胶与绿植的角落"
                  class="min-h-[44px] w-full rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted/60 focus:border-theme-accent-border focus:outline-none"
                />
                <button
                  type="button"
                  :disabled="roomBusy || !imageApiReady"
                  class="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent whitespace-nowrap disabled:opacity-50"
                  @click="handleGenerateRoom"
                >
                  <Loader2 v-if="roomBusy" :size="14" class="animate-spin" />
                  <Sparkles v-else :size="14" />
                  <span>
                    {{
                      roomBusy
                        ? '正在按 TA 的性格绘制小屋…'
                        : cozyRoom
                          ? '重新生成专属温馨小屋'
                          : '用生图 API 生成 TA 的温馨小屋'
                    }}
                  </span>
                </button>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- Fullscreen Cozy Room Preview -->
      <div
        v-if="lightboxUrl"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
        @click="lightboxUrl = null"
      >
        <img
          :src="lightboxUrl"
          alt="温馨小屋大图预览"
          referrerpolicy="no-referrer"
          class="max-h-[85vh] max-w-full rounded-2xl object-contain"
        />
      </div>
    </div>
  </Teleport>
</template>
