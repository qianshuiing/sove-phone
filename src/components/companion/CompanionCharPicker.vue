<script setup lang="ts">
import { ref } from 'vue';
import { ChevronRight, User, UserPlus } from 'lucide-vue-next';
import type { CharacterProfile } from '../../types/models';

const props = defineProps<{
  characters: CharacterProfile[];
  actionHint: string;
  hintByCharId?: Record<string, string>;
}>();

const emit = defineEmits<{
  (e: 'select', characterId: string): void;
  (e: 'go-contacts'): void;
}>();

const avatarErrorMap = ref<Record<string, boolean>>({});
</script>

<template>
  <div class="space-y-3">
    <p class="text-xs leading-relaxed text-theme-ink-muted">
      {{ actionHint }}
    </p>

    <div
      v-if="characters.length === 0"
      class="flex flex-col items-center justify-center rounded-2xl bg-theme-surface-soft px-4 py-10 text-center"
    >
      <p class="text-sm font-semibold text-theme-ink">通讯录里还没有角色</p>
      <p class="mt-1 text-xs text-theme-ink-muted">先创建或导入一位角色，才能为 TA 生成专属陪伴内容。</p>
      <button
        type="button"
        class="mt-4 flex min-h-[44px] items-center gap-1.5 rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent whitespace-nowrap"
        @click="emit('go-contacts')"
      >
        <UserPlus :size="14" />
        <span>前往通讯录建卡</span>
      </button>
    </div>

    <div v-else class="space-y-2">
      <button
        v-for="char in characters"
        :key="char.id"
        type="button"
        class="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border border-theme-border bg-theme-surface px-3.5 py-2.5 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/55 active:scale-[0.99]"
        @click="emit('select', char.id)"
      >
        <div class="flex min-w-0 items-center gap-3">
          <div class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-theme-surface-soft text-theme-accent-deep">
            <img
              v-if="char.avatar && !avatarErrorMap[char.id]"
              :src="char.avatar"
              :alt="char.name"
              referrerpolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="avatarErrorMap[char.id] = true"
            />
            <User v-else :size="18" />
          </div>
          <div class="min-w-0">
            <p class="truncate text-[14px] font-semibold text-theme-ink">
              {{ char.name }}
            </p>
            <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted">
              {{
                hintByCharId?.[char.id] ||
                char.relationToUser ||
                char.personality ||
                '点击进入专属生成'
              }}
            </p>
          </div>
        </div>
        <ChevronRight :size="16" class="shrink-0 text-theme-ink-muted" />
      </button>
    </div>
  </div>
</template>
