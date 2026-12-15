<script setup lang="ts">
import { ref, computed } from 'vue';
import { ArrowLeftRight, Camera, Compass, Loader2, MapPin, Send, Sparkles, X } from 'lucide-vue-next';
import type {
  CharacterProfile,
  CompanionDateSession,
  CompanionPolaroidStub,
} from '../../types/models';
import { CURATED_DATE_SPOTS, type CompanionSpotOption } from '../../utils/companionEngine';
import CompanionCharPicker from './CompanionCharPicker.vue';

const props = defineProps<{
  open: boolean;
  character: CharacterProfile | null;
  characters: CharacterProfile[];
  hintByCharId?: Record<string, string>;
  activeSession: CompanionDateSession | null;
  polaroids: CompanionPolaroidStub[];
  busy: boolean;
  noticeText: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'select-char', charId: string): void;
  (e: 'clear-char'): void;
  (e: 'go-contacts'): void;
  (e: 'start-spot', spot: { id: string; name: string; subtitle?: string }): void;
  (e: 'send-action', actionText: string): void;
  (e: 'mint-polaroid'): void;
  (e: 'discard-session'): void;
  (e: 'archive-polaroid', stub: CompanionPolaroidStub): void;
}>();

const sheetTab = ref<'scene' | 'stubs'>('scene');
const customSpotInput = ref('');
const customReplyInput = ref('');
const archivedStubIds = ref<Record<string, boolean>>({});

const selectedSpotHint = computed<CompanionSpotOption | null>(() => {
  if (!props.activeSession) return null;
  return CURATED_DATE_SPOTS.find((s) => s.id === props.activeSession?.spotId) ?? null;
});

function handleStartCustomSpot() {
  const clean = customSpotInput.value.trim();
  if (!clean || props.busy) return;
  customSpotInput.value = '';
  emit('start-spot', {
    id: `custom_${Date.now()}`,
    name: clean,
    subtitle: '由你临时提议的城市约会去处',
  });
}

function handleSendCustomAction() {
  const clean = customReplyInput.value.trim();
  if (!clean || props.busy) return;
  customReplyInput.value = '';
  emit('send-action', clean);
}

function handleArchiveStub(stub: CompanionPolaroidStub) {
  if (archivedStubIds.value[stub.id]) return;
  archivedStubIds.value = { ...archivedStubIds.value, [stub.id]: true };
  emit('archive-polaroid', stub);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[86vh] w-full max-w-[400px] flex-col overflow-hidden rounded-t-3xl border border-theme-border bg-theme-bg text-theme-ink shadow-2xl sm:rounded-3xl">
        <div class="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-theme-border sm:hidden" />

        <!-- Top Bar -->
        <header class="flex items-center justify-between border-b border-theme-border/80 px-4 py-3">
          <div class="min-w-0">
            <h2 class="truncate text-[15px] font-semibold text-theme-ink">
              {{ character ? `城市约会地图 · ${character.name}` : '城市约会地图' }}
            </h2>
            <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted tabular-nums">
              {{
                !character
                  ? '先选一位想约出门的角色'
                  : activeSession
                    ? `${activeSession.spotName} · ${activeSession.weatherLabel}`
                    : `已收藏 ${polaroids.length} 张纪念票根`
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
              aria-label="关闭约会地图"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink"
              @click="emit('close')"
            >
              <X :size="18" />
            </button>
          </div>
        </header>

        <!-- Sub-navigation -->
        <div
          v-if="character"
          class="grid grid-cols-2 gap-2 border-b border-theme-border/60 bg-theme-surface px-4 py-2"
        >
          <button
            type="button"
            class="min-h-[40px] rounded-xl text-xs font-medium whitespace-nowrap transition-colors"
            :class="
              sheetTab === 'scene'
                ? 'bg-theme-accent text-theme-on-accent'
                : 'text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink'
            "
            @click="sheetTab = 'scene'"
          >
            {{ activeSession ? '约会现场' : '选一处去逛逛' }}
          </button>
          <button
            type="button"
            class="min-h-[40px] rounded-xl text-xs font-medium whitespace-nowrap tabular-nums transition-colors"
            :class="
              sheetTab === 'stubs'
                ? 'bg-theme-accent text-theme-on-accent'
                : 'text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink'
            "
            @click="sheetTab = 'stubs'"
          >
            纪念票根箱 ({{ polaroids.length }})
          </button>
        </div>

        <!-- Body -->
        <div class="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          <p
            v-if="noticeText"
            class="rounded-xl bg-theme-tint px-3 py-2 text-[11px] leading-relaxed text-theme-ink-muted"
          >
            {{ noticeText }}
          </p>

          <CompanionCharPicker
            v-if="!character"
            :characters="characters"
            :hint-by-char-id="hintByCharId"
            action-hint="挑选一位角色，选好城市约会去处后即可展开微剧场并印制带编号票根。"
            @select="(id) => emit('select-char', id)"
            @go-contacts="emit('go-contacts')"
          />

          <!-- Scene Tab -->
          <template v-else-if="sheetTab === 'scene'">
            <!-- No active date: Pick a location -->
            <div v-if="!activeSession" class="space-y-4">
              <div class="space-y-1">
                <p class="text-xs font-medium text-theme-ink">挑一个此刻想约 {{ character.name }} 去的角落</p>
                <p class="text-[11px] text-theme-ink-muted">每一次邀约都会生成即时场景与对话，结束时还能印制一张带编号的纪念票根。</p>
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <button
                  v-for="spot in CURATED_DATE_SPOTS"
                  :key="spot.id"
                  type="button"
                  :disabled="busy"
                  class="flex min-h-[84px] flex-col items-start justify-between rounded-2xl border border-theme-border bg-theme-surface p-3 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/60 active:scale-[0.98] disabled:opacity-60"
                  @click="emit('start-spot', spot)"
                >
                  <div class="flex w-full items-center justify-between gap-1">
                    <span class="text-[13px] font-semibold text-theme-ink truncate">{{ spot.name }}</span>
                    <MapPin :size="13" class="shrink-0 text-theme-accent-deep" />
                  </div>
                  <p class="mt-1.5 line-clamp-2 text-[11px] leading-snug text-theme-ink-muted">
                    {{ spot.subtitle }}
                  </p>
                </button>
              </div>

              <!-- Custom destination -->
              <div class="border-t border-theme-border/60 pt-3">
                <label class="mb-1.5 block text-[11px] font-medium text-theme-ink-muted">
                  或自定义你们想去的地点
                </label>
                <div class="flex items-center gap-2">
                  <input
                    v-model="customSpotInput"
                    type="text"
                    placeholder="例如：凌晨三点的天桥、摩天轮顶层"
                    class="min-h-[44px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted/60 focus:border-theme-accent-border focus:outline-none"
                    @keyup.enter="handleStartCustomSpot"
                  />
                  <button
                    type="button"
                    :disabled="busy || !customSpotInput.trim()"
                    class="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent whitespace-nowrap disabled:opacity-50"
                    @click="handleStartCustomSpot"
                  >
                    <Compass :size="14" />
                    <span>出发</span>
                  </button>
                </div>
              </div>
            </div>

            <!-- Active Date Scene -->
            <div v-else class="space-y-3.5">
              <div class="rounded-2xl bg-theme-surface-soft p-3.5">
                <div class="flex items-center justify-between gap-2 text-[11px] text-theme-ink-muted">
                  <span>{{ activeSession.spotName }} · {{ activeSession.weatherLabel }}</span>
                  <span v-if="selectedSpotHint">{{ selectedSpotHint.timeHint }}</span>
                </div>
                <p class="mt-2 text-xs leading-relaxed text-theme-ink">
                  {{ activeSession.openingScene }}
                </p>
              </div>

              <div class="space-y-2.5">
                <div
                  v-for="turn in activeSession.turns"
                  :key="turn.id"
                  class="rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed"
                  :class="
                    turn.sender === 'user'
                      ? 'ml-6 bg-theme-tint text-theme-ink'
                      : 'mr-4 border border-theme-border/80 bg-theme-surface text-theme-ink'
                  "
                >
                  <p class="mb-1 text-[10px] font-medium text-theme-ink-muted">
                    {{ turn.sender === 'user' ? '你' : character.name }}
                  </p>
                  <p>{{ turn.text }}</p>
                </div>
              </div>

              <div v-if="busy" class="flex items-center gap-2 py-2 text-xs text-theme-ink-muted">
                <Loader2 :size="14" class="animate-spin text-theme-accent-deep" />
                <span>{{ character.name }} 正在回应你的动作…</span>
              </div>

              <!-- Action Choices -->
              <div class="space-y-2 border-t border-theme-border/60 pt-3">
                <p class="text-[11px] font-medium text-theme-ink-muted">接下来怎么做</p>
                <div class="flex flex-col gap-1.5">
                  <button
                    v-for="(choice, idx) in activeSession.choices"
                    :key="idx"
                    type="button"
                    :disabled="busy"
                    class="min-h-[44px] w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-left text-xs text-theme-ink transition hover:border-theme-accent-border hover:bg-theme-tint/60 active:scale-[0.99] disabled:opacity-50"
                    @click="emit('send-action', choice)"
                  >
                    {{ choice }}
                  </button>
                </div>

                <div class="flex items-center gap-2 pt-1">
                  <input
                    v-model="customReplyInput"
                    type="text"
                    placeholder="自己输入一句话或动作…"
                    class="min-h-[44px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted/60 focus:border-theme-accent-border focus:outline-none"
                    @keyup.enter="handleSendCustomAction"
                  />
                  <button
                    type="button"
                    aria-label="发送动作"
                    :disabled="busy || !customReplyInput.trim()"
                    class="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-theme-accent text-theme-on-accent disabled:opacity-50"
                    @click="handleSendCustomAction"
                  >
                    <Send :size="15" />
                  </button>
                </div>
              </div>

              <!-- Finish / Mint Stub -->
              <div class="flex items-center justify-between gap-2 border-t border-theme-border/60 pt-3">
                <button
                  type="button"
                  :disabled="busy"
                  class="min-h-[44px] rounded-xl px-3 text-xs font-medium text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink whitespace-nowrap"
                  @click="emit('discard-session')"
                >
                  换个地点
                </button>
                <button
                  type="button"
                  :disabled="busy"
                  class="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent whitespace-nowrap disabled:opacity-50"
                  @click="emit('mint-polaroid'); sheetTab = 'stubs'"
                >
                  <Camera :size="14" />
                  <span>结束约会并印制纪念票根</span>
                </button>
              </div>
            </div>
          </template>

          <!-- Ticket Stubs Archive Tab -->
          <template v-else>
            <div v-if="polaroids.length === 0" class="py-12 text-center">
              <p class="text-sm font-medium text-theme-ink">还没有纪念票根</p>
              <p class="mt-1 text-xs text-theme-ink-muted">约 {{ character.name }} 出门走走，结束时就能印下专属票根。</p>
            </div>
            <div v-else class="space-y-3">
              <article
                v-for="stub in polaroids"
                :key="stub.id"
                class="rounded-2xl border border-theme-border bg-theme-surface p-3.5"
              >
                <div class="flex items-center justify-between gap-2 text-[11px] text-theme-ink-muted tabular-nums">
                  <span>{{ stub.spotName }} · {{ stub.weatherLabel }}</span>
                  <span>{{ stub.dateLabel }} · {{ stub.ticketNo }}</span>
                </div>
                <p class="mt-2 text-[13px] font-medium leading-relaxed text-theme-ink">
                  “{{ stub.quote }}”
                </p>
                <p class="mt-1.5 text-xs leading-relaxed text-theme-ink-muted">
                  {{ stub.summary }}
                </p>
                <div class="mt-3 flex justify-end border-t border-theme-border/50 pt-2">
                  <button
                    type="button"
                    :disabled="archivedStubIds[stub.id]"
                    class="flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors"
                    :class="
                      archivedStubIds[stub.id]
                        ? 'text-theme-ink-muted/70'
                        : 'text-theme-accent-deep hover:bg-theme-tint'
                    "
                    @click="handleArchiveStub(stub)"
                  >
                    <Sparkles :size="12" />
                    <span>{{ archivedStubIds[stub.id] ? '已同步至记忆与展柜' : '存入记忆库与纪念馆' }}</span>
                  </button>
                </div>
              </article>
            </div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>
