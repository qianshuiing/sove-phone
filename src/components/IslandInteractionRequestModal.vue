<script setup lang="ts">
import { ref } from 'vue';
import { MessageCircleHeart, X } from 'lucide-vue-next';
import type { CharacterProfile, IslandInteractionRequest } from '../types/models';

const props = defineProps<{
  request: IslandInteractionRequest | null;
  character: CharacterProfile | null;
}>();

const emit = defineEmits<{
  (e: 'accept', request: IslandInteractionRequest): void;
  (e: 'decline', request: IslandInteractionRequest): void;
}>();

const avatarError = ref(false);

function tierLabel(tier: IslandInteractionRequest['tier']): string {
  if (tier === 'nsfw') return '20+ 私密邀约';
  if (tier === 'romance') return '亲昵约会';
  return '小岛互动';
}
</script>

<template>
  <Transition
    enter-active-class="transition-all duration-200 ease-out"
    enter-from-class="opacity-0 translate-y-3"
    enter-to-class="opacity-100 translate-y-0"
    leave-active-class="transition-all duration-150 ease-in"
    leave-from-class="opacity-100 translate-y-0"
    leave-to-class="opacity-0 translate-y-2"
  >
    <div
      v-if="request && character"
      role="dialog"
      aria-label="角色交互邀请"
      class="pointer-events-auto absolute inset-x-3 bottom-3 z-30 mx-auto max-w-[360px] overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#FCFBF8]/95 p-3.5 shadow-[0_14px_34px_rgba(20,26,32,0.32)] backdrop-blur-md"
      @pointerdown.stop
    >
      <div class="flex items-start gap-3">
        <!-- Circular Cropped Character Avatar -->
        <div
          class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#FCFBF8] bg-[#EAEFF4] text-sm font-bold text-[#4B6277] shadow-sm ring-1 ring-[#4B6277]/35"
        >
          <img
            v-if="character.avatar && !avatarError"
            :src="character.avatar"
            :alt="character.name"
            referrerPolicy="no-referrer"
            class="h-full w-full object-cover"
            @error="avatarError = true"
          />
          <span v-else>{{ character.name.slice(0, 1) || '?' }}</span>
        </div>

        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-1.5 text-xs">
              <span class="truncate font-semibold text-[#2A2E33]">
                {{ character.name }}
              </span>
              <span aria-hidden="true" class="text-[#9A9183]">·</span>
              <span
                class="shrink-0 font-medium"
                :class="
                  request.tier === 'nsfw'
                    ? 'text-[#8C453E]'
                    : request.tier === 'romance'
                    ? 'text-[#8C6D3F]'
                    : 'text-[#4B6277]'
                "
              >
                {{ tierLabel(request.tier) }}
              </span>
            </div>

            <button
              type="button"
              aria-label="忽略本次邀请"
              class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#6A6358] hover:bg-black/5"
              @click="emit('decline', request)"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>

          <p class="mt-0.5 text-[11px] text-[#6A6358]">
            当前位置：{{ request.locationLabel }}
          </p>

          <p class="mt-1.5 text-xs leading-relaxed text-[#2A2E33]">
            {{ request.messageText }}
            <span v-if="request.kaomoji" class="ml-0.5 text-[#536D88]">{{ request.kaomoji }}</span>
          </p>
        </div>
      </div>

      <div class="mt-3 flex items-center gap-2">
        <button
          type="button"
          class="min-h-[42px] flex-1 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-3 text-xs font-medium text-[#3B3832] transition-colors hover:bg-white active:scale-[0.98]"
          @click="emit('decline', request)"
        >
          让 TA 先自己玩
        </button>
        <button
          type="button"
          class="inline-flex min-h-[42px] flex-[1.3] items-center justify-center gap-1.5 rounded-xl bg-[#2A2E33] px-3 text-xs font-semibold text-[#FFE5BA] transition-colors hover:bg-[#3A4047] active:scale-[0.98]"
          @click="emit('accept', request)"
        >
          <MessageCircleHeart class="h-3.5 w-3.5 shrink-0" />
          <span>同意并前往交互</span>
        </button>
      </div>
    </div>
  </Transition>
</template>
