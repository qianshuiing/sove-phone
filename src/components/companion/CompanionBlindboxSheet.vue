<script setup lang="ts">
import { ref } from 'vue';
import {
  ArrowLeftRight,
  Check,
  Disc3,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-vue-next';
import type { CharacterProfile, CompanionBlindboxDaily } from '../../types/models';
import CompanionCharPicker from './CompanionCharPicker.vue';

defineProps<{
  open: boolean;
  character: CharacterProfile | null;
  characters: CharacterProfile[];
  hintByCharId?: Record<string, string>;
  blindbox: CompanionBlindboxDaily | null;
  dateKey: string;
  busy: boolean;
  isRadioPlaying: boolean;
  noticeText: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'select-char', charId: string): void;
  (e: 'clear-char'): void;
  (e: 'go-contacts'): void;
  (e: 'refresh'): void;
  (e: 'select-quiz', optionIdx: number): void;
  (e: 'toggle-radio'): void;
}>();

const revealedTiles = ref<{
  dream: boolean;
  letter: boolean;
  quiz: boolean;
  radio: boolean;
}>({
  dream: false,
  letter: false,
  quiz: false,
  radio: false,
});

function resetReveals() {
  revealedTiles.value = {
    dream: false,
    letter: false,
    quiz: false,
    radio: false,
  };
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

        <header class="flex items-center justify-between border-b border-theme-border/80 px-4 py-3">
          <div class="min-w-0">
            <h2 class="truncate text-[15px] font-semibold text-theme-ink">
              {{ character ? `今日盲盒与电台 · ${character.name}` : '今日心事盲盒 & 电台' }}
            </h2>
            <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted tabular-nums">
              {{ character ? `${dateKey} · 点按卡片揭晓` : '先选一位角色，再拆开今日 4 枚心事卡' }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <button
              v-if="character"
              type="button"
              class="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint whitespace-nowrap"
              @click="resetReveals(); emit('clear-char')"
            >
              <ArrowLeftRight :size="13" />
              <span>换人</span>
            </button>
            <button
              type="button"
              aria-label="关闭今日盲盒"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink"
              @click="emit('close')"
            >
              <X :size="18" />
            </button>
          </div>
        </header>

        <div class="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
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
            action-hint="挑选一位角色，为 TA 拆开今天的昨夜怪梦、三行情书、默契问答和深夜心事电台。"
            @select="(id) => { resetReveals(); emit('select-char', id); }"
            @go-contacts="emit('go-contacts')"
          />

          <template v-else>
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-theme-ink-muted">
                {{ blindbox ? '点击下方每张心事卡翻开查看' : '准备好拆开今日盲盒了吗' }}
              </span>
              <button
                type="button"
                :disabled="busy"
                class="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover whitespace-nowrap disabled:opacity-50"
                @click="resetReveals(); emit('refresh')"
              >
                <Loader2 v-if="busy" :size="13" class="animate-spin" />
                <RefreshCw v-else :size="13" />
                <span>{{ blindbox ? '换一批' : '拆开今日盲盒' }}</span>
              </button>
            </div>

            <div v-if="busy && !blindbox" class="flex items-center justify-center gap-2 py-10 text-xs text-theme-ink-muted">
              <Loader2 :size="15" class="animate-spin text-theme-accent-deep" />
              <span>正在封装 {{ character.name }} 的今日四枚心事…</span>
            </div>

            <div v-else-if="!blindbox" class="py-10 text-center space-y-3">
              <Sparkles :size="24" class="mx-auto text-theme-accent-deep" />
              <p class="text-xs text-theme-ink-muted">点击右上角按钮即可为 {{ character.name }} 生成今天的心事盲盒。</p>
            </div>

            <div v-else class="space-y-2.5">
              <!-- Dream -->
              <button
                type="button"
                class="w-full rounded-2xl border border-theme-border bg-theme-surface p-3.5 text-left transition hover:bg-theme-tint/45"
                @click="revealedTiles.dream = !revealedTiles.dream"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-theme-ink">昨夜怪梦碎片</span>
                  <span class="text-[11px] text-theme-ink-muted">
                    {{ revealedTiles.dream ? blindbox.dream?.symbol : '点按揭晓' }}
                  </span>
                </div>
                <template v-if="revealedTiles.dream && blindbox.dream">
                  <p class="mt-2 text-[13px] font-medium text-theme-ink">
                    {{ blindbox.dream.title }}
                  </p>
                  <p class="mt-1 text-xs leading-relaxed text-theme-ink-muted">
                    {{ blindbox.dream.fragment }}
                  </p>
                </template>
              </button>

              <!-- 3-Line Letter -->
              <button
                type="button"
                class="w-full rounded-2xl border border-theme-border bg-theme-surface p-3.5 text-left transition hover:bg-theme-tint/45"
                @click="revealedTiles.letter = !revealedTiles.letter"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-theme-ink">三行情书</span>
                  <span class="text-[11px] text-theme-ink-muted">
                    {{ revealedTiles.letter ? '已拆封' : '点按拆信' }}
                  </span>
                </div>
                <template v-if="revealedTiles.letter && blindbox.letter">
                  <div class="mt-2 space-y-1 text-xs leading-relaxed text-theme-ink">
                    <p v-for="(line, i) in blindbox.letter.lines" :key="i">{{ line }}</p>
                  </div>
                  <p class="mt-2 text-[11px] text-theme-ink-muted">
                    {{ blindbox.letter.postscript }}
                  </p>
                </template>
              </button>

              <!-- Tacit Quiz -->
              <div class="rounded-2xl border border-theme-border bg-theme-surface p-3.5 space-y-2.5">
                <button
                  type="button"
                  class="flex w-full items-center justify-between gap-2 text-left"
                  @click="revealedTiles.quiz = !revealedTiles.quiz"
                >
                  <span class="text-xs font-semibold text-theme-ink">双人默契问答</span>
                  <span class="text-[11px] text-theme-ink-muted">
                    {{
                      blindbox.quiz?.selectedIndex !== undefined
                        ? blindbox.quiz.selectedIndex === blindbox.quiz.characterAnswerIndex
                          ? '心有灵犀'
                          : '差点猜中'
                        : revealedTiles.quiz
                          ? '选一个答案'
                          : '点按作答'
                    }}
                  </span>
                </button>

                <template v-if="revealedTiles.quiz && blindbox.quiz">
                  <p class="text-xs leading-relaxed text-theme-ink">
                    {{ blindbox.quiz.question }}
                  </p>
                  <div class="space-y-1.5">
                    <button
                      v-for="(opt, idx) in blindbox.quiz.options"
                      :key="idx"
                      type="button"
                      class="flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition"
                      :class="
                        blindbox.quiz.selectedIndex === idx
                          ? 'bg-theme-accent text-theme-on-accent'
                          : blindbox.quiz.selectedIndex !== undefined &&
                              idx === blindbox.quiz.characterAnswerIndex
                            ? 'bg-theme-tint text-theme-accent-deep font-medium'
                            : 'bg-theme-surface-soft text-theme-ink hover:bg-theme-tint/60'
                      "
                      @click="emit('select-quiz', idx)"
                    >
                      <span>{{ opt }}</span>
                      <Check
                        v-if="
                          blindbox.quiz.selectedIndex !== undefined &&
                          idx === blindbox.quiz.characterAnswerIndex
                        "
                        :size="13"
                      />
                    </button>
                  </div>
                  <p
                    v-if="blindbox.quiz.selectedIndex !== undefined"
                    class="text-xs leading-relaxed text-theme-ink-muted"
                  >
                    {{ blindbox.quiz.reaction }}
                  </p>
                </template>
              </div>

              <!-- Night Radio -->
              <div class="rounded-2xl border border-theme-border bg-theme-surface p-3.5 space-y-2.5">
                <button
                  type="button"
                  class="flex w-full items-center justify-between gap-2 text-left"
                  @click="revealedTiles.radio = !revealedTiles.radio"
                >
                  <span class="text-xs font-semibold text-theme-ink">心事电台</span>
                  <span class="text-[11px] text-theme-ink-muted">
                    {{
                      revealedTiles.radio
                        ? blindbox.radio?.stationName
                        : '点按收听今晚频率'
                    }}
                  </span>
                </button>

                <template v-if="revealedTiles.radio && blindbox.radio">
                  <p class="text-xs leading-relaxed text-theme-ink">
                    “{{ blindbox.radio.quote }}”
                  </p>
                  <div class="flex items-center justify-between gap-2 border-t border-theme-border/50 pt-2.5">
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5 text-xs font-medium text-theme-ink">
                        <Disc3 :size="13" class="shrink-0 text-theme-accent-deep" />
                        <span class="truncate">{{ blindbox.radio.songTitle }}</span>
                      </div>
                      <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted">
                        {{ blindbox.radio.songArtist }} · {{ blindbox.radio.hostNote }}
                      </p>
                    </div>
                    <button
                      type="button"
                      class="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover whitespace-nowrap"
                      @click="emit('toggle-radio')"
                    >
                      <Pause v-if="isRadioPlaying" :size="13" />
                      <Play v-else :size="13" />
                      <span>{{ isRadioPlaying ? '暂停' : '播歌' }}</span>
                    </button>
                  </div>
                </template>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>
