<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import {
  ArrowUpRight,
  Check,
  Coins,
  Palette,
  Sparkles,
  Store,
  UtensilsCrossed,
  Volume2,
} from 'lucide-vue-next';
import ShopDishIcon from './ShopDishIcon.vue';
import { useAppStore } from '../composables/useAppStore';
import { useXuBuXueStore } from '../composables/useXuBuXueStore';
import type { ShopMenuItem, StudyWordEntry } from '../types/models';
import { SHOP_TIER_IMAGE_MAP } from '../utils/baizeSpriteEngine';
import {
  SHOP_MENU_CATALOG,
  SHOP_TIER_INFO,
  STUDY_LEVEL_LABELS,
  speakStudyWord,
} from '../utils/xubuxueEngine';

const props = defineProps<{
  wrongOnlyMode?: boolean;
}>();

const emit = defineEmits<{
  (e: 'ask-baize', entry: StudyWordEntry): void;
}>();

const appStore = useAppStore();
const study = useXuBuXueStore();

const GUEST_PROFILES = [
  { name: '路过的小猫食客', line: '好香呀，今天想吃点热乎的~' },
  { name: '赶稿的插画师', line: '打包一份带走，谢谢小掌柜！' },
  { name: '放学路过的高中生', line: '听说这家店点单还会顺便学外语！' },
  { name: '散步的老爷爷', line: '来一份招牌尝尝鲜~' },
  { name: '甜食爱好者', line: '只要味道好，我天天都来捧场！' },
];

interface ShopOrder {
  guestName: string;
  guestLine: string;
  dish: ShopMenuItem;
  question: StudyWordEntry;
  askMode: 'foreign_to_meaning' | 'meaning_to_foreign';
  options: Array<{ id: string; label: string; isCorrect: boolean }>;
}

const showUpgradeDrawer = ref(false);
const currentOrder = ref<ShopOrder | null>(null);
const selectedOptionId = ref<string | null>(null);
const orderResult = ref<'idle' | 'correct' | 'wrong'>('idle');
const orderFeedback = ref('');
const shopCombo = ref(0);
const upgradeNotice = ref('');

let nextOrderTimer: number | null = null;

const shop = computed(() => study.shopState.value);
const tierMeta = computed(() => SHOP_TIER_INFO[shop.value.shopTier]);
const tierImage = computed(() => SHOP_TIER_IMAGE_MAP[shop.value.shopTier]);
const isCandyTheme = computed(() => shop.value.themeStyle === 'candy');

const unlockedMenuList = computed(() =>
  SHOP_MENU_CATALOG.filter((m) => shop.value.unlockedMenuIds.includes(m.id))
);

const candidateWords = computed<StudyWordEntry[]>(() => {
  if (props.wrongOnlyMode && study.wrongWordsForLanguage.value.length > 0) {
    return study.wrongWordsForLanguage.value;
  }

  const deckWords = study.activeDeckWords.value;
  // If user chose 'all' decks, scale available difficulty smoothly by unlocked menu level
  if (study.activeDeckId.value === 'all') {
    const maxLvl = study.maxUnlockedShopLevel.value;
    const filtered = deckWords.filter((w) => w.level <= maxLvl);
    if (filtered.length >= 4) return filtered;
  }
  return deckWords;
});

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function generateNextOrder() {
  if (nextOrderTimer !== null) {
    window.clearTimeout(nextOrderTimer);
    nextOrderTimer = null;
  }

  selectedOptionId.value = null;
  orderResult.value = 'idle';
  orderFeedback.value = '';

  const pool = candidateWords.value;
  if (pool.length === 0) {
    currentOrder.value = null;
    return;
  }

  // Pick dish biased slightly toward higher-level unlocked dishes
  const menuChoices = unlockedMenuList.value.length > 0 ? unlockedMenuList.value : [SHOP_MENU_CATALOG[0]];
  const dish = menuChoices[Math.floor(Math.random() * menuChoices.length)];

  // Prefer words matching the dish difficulty when using 'all' decks
  let wordPool = pool;
  if (study.activeDeckId.value === 'all' && !props.wrongOnlyMode) {
    const matchingLevel = pool.filter((w) => w.level === dish.minLevel);
    if (matchingLevel.length >= 3) wordPool = matchingLevel;
  }

  const question = wordPool[Math.floor(Math.random() * wordPool.length)];
  study.currentFocusWord.value = question;

  const askMode: 'foreign_to_meaning' | 'meaning_to_foreign' =
    Math.random() < 0.65 ? 'foreign_to_meaning' : 'meaning_to_foreign';

  // Distractors drawn from same language pool
  const fullLangPool = study.wordsForLanguage.value.filter(
    (w) => w.id !== question.id && w.meaning !== question.meaning && w.word !== question.word
  );
  const distractors = shuffleArray(fullLangPool).slice(0, 3);

  const rawOptions = [question, ...distractors].map((entry) => ({
    id: entry.id,
    label: askMode === 'foreign_to_meaning' ? entry.meaning : entry.word,
    isCorrect: entry.id === question.id,
  }));

  const guest = GUEST_PROFILES[Math.floor(Math.random() * GUEST_PROFILES.length)];

  currentOrder.value = {
    guestName: guest.name,
    guestLine: guest.line,
    dish,
    question,
    askMode,
    options: shuffleArray(rawOptions),
  };
}

watch(
  [() => study.activeLanguage.value, () => study.activeDeckId.value, () => props.wrongOnlyMode],
  () => {
    shopCombo.value = 0;
    generateNextOrder();
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  if (nextOrderTimer !== null) window.clearTimeout(nextOrderTimer);
});

function toggleShopTheme() {
  study.setShopThemeStyle(isCandyTheme.value ? 'cream' : 'candy');
}

function handleSpeakQuestion() {
  const q = currentOrder.value?.question;
  if (!q) return;
  void speakStudyWord({
    text: q.word,
    language: q.language,
    preferVoiceApi: study.preferVoiceApi.value,
    voiceApiSettings: appStore.voiceApiSettings.value,
  });
}

function handleSelectOption(optId: string) {
  if (!currentOrder.value || orderResult.value !== 'idle') return;
  const order = currentOrder.value;
  selectedOptionId.value = optId;
  const chosen = order.options.find((o) => o.id === optId);
  if (!chosen) return;

  if (chosen.isCorrect) {
    orderResult.value = 'correct';
    shopCombo.value += 1;
    const comboBonus = Math.min(18, Math.max(0, (shopCombo.value - 1) * 3));
    const totalEarned = order.dish.basePrice + tierMeta.value.tipBonus + comboBonus;
    study.recordShopOrderServed(totalEarned, 2);

    if (props.wrongOnlyMode) {
      study.clearWordWrong(order.question.id);
    }

    orderFeedback.value = `「${order.dish.name}」出餐成功！+${totalEarned} 金币`;
    if (shopCombo.value >= 3) {
      study.setBaizeReaction(
        'proud',
        `连续出餐 ${shopCombo.value} 单啦！客人都在夸小店厉害，赚了 ${totalEarned} 金币~`
      );
    } else {
      study.setBaizeReaction(
        'happy',
        `稳稳拿下「${order.question.word}」！入账 ${totalEarned} 金币~`
      );
    }

    nextOrderTimer = window.setTimeout(() => {
      generateNextOrder();
    }, 1050);
  } else {
    orderResult.value = 'wrong';
    shopCombo.value = 0;
    study.recordWordWrong(order.question.id);
    orderFeedback.value = `做错啦，正确答案是「${order.question.meaning}」（已收入错题本）`;
    study.setBaizeReaction(
      'encourage',
      `这单差点火候，「${order.question.word}」记进错题本了，需要我帮你联想记忆吗？`
    );
  }
}

function handleUnlockMenu(menuId: string) {
  const res = study.unlockShopMenuItem(menuId);
  if (!res.ok) {
    upgradeNotice.value = res.error || '金币不足';
    return;
  }
  const item = SHOP_MENU_CATALOG.find((m) => m.id === menuId);
  upgradeNotice.value = `已解锁「${item?.name}」，以后可接到该难度高单价订单！`;
  study.setBaizeReaction('happy', `解锁新菜「${item?.name}」啦！以后能赚更多金币咯~`);
}

function handleUpgradeTier() {
  const res = study.upgradeShopTier();
  if (!res.ok) {
    upgradeNotice.value = res.error || '金币不足';
    return;
  }
  const newTier = SHOP_TIER_INFO[study.shopState.value.shopTier];
  upgradeNotice.value = `小店正式升级为「${newTier.name}」！`;
  study.setBaizeReaction('proud', `恭喜掌柜！小店升级成「${newTier.name}」啦，真气派！`);
}
</script>

<template>
  <div class="flex min-h-full flex-col gap-3">
    <!-- Storefront Visual Card -->
    <section
      aria-label="温馨美食小店外观"
      class="overflow-hidden rounded-3xl border transition-colors"
      :class="
        isCandyTheme
          ? 'border-[#F0B8C9] bg-[#FFF4F8]'
          : 'border-[#E6D4BC] bg-[#FFF9EF]'
      "
    >
      <div class="relative aspect-[16/9] w-full overflow-hidden">
        <img
          :src="tierImage"
          :alt="tierMeta.name"
          class="h-full w-full object-cover transition-transform duration-300"
        />
        <div
          class="pointer-events-none absolute inset-0"
          :class="
            isCandyTheme
              ? 'bg-gradient-to-t from-[#5C293B]/80 via-[#5C293B]/15 to-transparent'
              : 'bg-gradient-to-t from-[#4A321F]/80 via-[#4A321F]/15 to-transparent'
          "
        />

        <!-- Top-Right Theme Switcher -->
        <button
          type="button"
          class="absolute right-2.5 top-2.5 flex min-h-[32px] items-center gap-1 rounded-xl border border-white/40 bg-black/35 px-2.5 text-[11px] font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/50"
          @click="toggleShopTheme"
        >
          <Palette :size="12" />
          <span>{{ isCandyTheme ? '糖果甜铺' : '奶油暖灯' }}</span>
        </button>

        <!-- Bottom Overlay Info -->
        <div class="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2 text-white">
          <div class="min-w-0">
            <h2 class="truncate text-sm font-bold leading-tight drop-shadow-xs">
              {{ tierMeta.name }}
            </h2>
            <p class="mt-0.5 truncate text-[11px] text-white/90">
              {{ tierMeta.subtitle }}
            </p>
          </div>
          <span class="shrink-0 text-xs font-semibold tabular-nums drop-shadow-xs">
            第 {{ shop.day }} 天
          </span>
        </div>
      </div>

      <!-- Stats & Upgrade Strip -->
      <div class="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div class="flex items-center gap-2.5 text-xs tabular-nums">
          <span
            class="inline-flex items-center gap-1 font-bold"
            :class="isCandyTheme ? 'text-[#B34367]' : 'text-[#9A5B25]'"
          >
            <Coins :size="14" />
            <span>{{ shop.coins }}</span>
          </span>
          <span class="text-theme-ink-muted" aria-hidden="true">·</span>
          <span class="text-theme-ink-muted">已接待 {{ shop.totalServed }} 单</span>
          <template v-if="shopCombo > 1">
            <span class="text-theme-ink-muted" aria-hidden="true">·</span>
            <span class="font-semibold text-theme-accent-deep">{{ shopCombo }} 连单</span>
          </template>
        </div>

        <button
          type="button"
          class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-medium text-white transition-colors active:scale-95"
          :class="
            isCandyTheme
              ? 'bg-[#D96B8D] hover:bg-[#C45779]'
              : 'bg-[#C47C45] hover:bg-[#AE6833]'
          "
          @click="
            showUpgradeDrawer = !showUpgradeDrawer;
            upgradeNotice = '';
          "
        >
          <Store :size="13" />
          <span>{{ showUpgradeDrawer ? '收起升级' : '店面与菜谱' }}</span>
        </button>
      </div>
    </section>

    <!-- Upgrade & Menu Unlock Panel -->
    <section
      v-if="showUpgradeDrawer"
      aria-label="店面升级与菜谱解锁"
      class="space-y-3 rounded-3xl border p-3.5"
      :class="
        isCandyTheme
          ? 'border-[#F0B8C9] bg-[#FFF8FA]'
          : 'border-[#E6D4BC] bg-[#FFFDF8]'
      "
    >
      <div
        v-if="upgradeNotice"
        class="rounded-xl border border-theme-border bg-theme-tint/70 px-3 py-1.5 text-xs text-theme-accent-deep"
      >
        {{ upgradeNotice }}
      </div>

      <!-- Shop Building Tier Upgrade -->
      <div class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border/80 bg-theme-bg/80 p-3">
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold text-theme-ink">店面外观升级</p>
          <p class="mt-0.5 text-[11px] text-theme-ink-muted">
            <template v-if="shop.shopTier < 3">
              下一级：{{ SHOP_TIER_INFO[(shop.shopTier + 1) as 2 | 3].name }}（每单额外 +{{ SHOP_TIER_INFO[(shop.shopTier + 1) as 2 | 3].tipBonus }} 金币）
            </template>
            <template v-else>
              已扩建至繁华双层美食工坊，每单额外 +{{ tierMeta.tipBonus }} 金币
            </template>
          </p>
        </div>

        <button
          v-if="shop.shopTier < 3"
          type="button"
          :disabled="shop.coins < SHOP_TIER_INFO[(shop.shopTier + 1) as 2 | 3].upgradeCost"
          class="flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-white transition-colors disabled:opacity-45"
          :class="isCandyTheme ? 'bg-[#D96B8D]' : 'bg-[#C47C45]'"
          @click="handleUpgradeTier"
        >
          <ArrowUpRight :size="13" />
          <span class="tabular-nums">{{ SHOP_TIER_INFO[(shop.shopTier + 1) as 2 | 3].upgradeCost }} 币升级</span>
        </button>
        <span v-else class="shrink-0 text-xs font-medium text-theme-accent-deep">已满级</span>
      </div>

      <!-- Language-Difficulty Menu Unlocks -->
      <div>
        <div class="mb-2 flex items-baseline justify-between px-0.5">
          <h3 class="text-xs font-semibold text-theme-ink">菜谱与语言难度解锁</h3>
          <span class="text-[11px] text-theme-ink-muted">解锁高难词菜谱可提升单价</span>
        </div>

        <div class="grid grid-cols-1 gap-2">
          <div
            v-for="item in SHOP_MENU_CATALOG"
            :key="item.id"
            class="flex items-center gap-2.5 rounded-2xl border border-theme-border/75 bg-theme-bg/80 px-3 py-2"
          >
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-theme-border/60"
              :class="isCandyTheme ? 'bg-[#FFF0F5]' : 'bg-[#FFF5E4]'"
            >
              <ShopDishIcon :kind="item.dishKind" :size="26" />
            </div>

            <div class="min-w-0 flex-1">
              <p class="truncate text-xs font-semibold text-theme-ink">{{ item.name }}</p>
              <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted tabular-nums">
                {{ STUDY_LEVEL_LABELS[item.minLevel] }} · 单价 {{ item.basePrice }} 金币
              </p>
            </div>

            <span
              v-if="shop.unlockedMenuIds.includes(item.id)"
              class="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-theme-accent-deep"
            >
              <Check :size="13" />
              <span>已解锁</span>
            </span>
            <button
              v-else
              type="button"
              :disabled="shop.coins < item.unlockCost"
              class="min-h-[32px] shrink-0 rounded-xl px-2.5 text-[11px] font-medium text-white tabular-nums disabled:opacity-45"
              :class="isCandyTheme ? 'bg-[#D96B8D]' : 'bg-[#C47C45]'"
              @click="handleUnlockMenu(item.id)"
            >
              {{ item.unlockCost }} 币解锁
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- Customer Order Counter -->
    <section
      v-if="currentOrder"
      aria-label="顾客点单台"
      class="flex flex-1 flex-col justify-between rounded-3xl border border-theme-border bg-theme-surface p-4"
    >
      <!-- Guest & Ordered Dish -->
      <div class="flex items-center gap-3 border-b border-theme-border/70 pb-3">
        <div
          class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-theme-border"
          :class="isCandyTheme ? 'bg-[#FFF0F5]' : 'bg-[#FFF5E4]'"
        >
          <ShopDishIcon :kind="currentOrder.dish.dishKind" :size="32" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <span class="truncate text-xs font-semibold text-theme-ink">
              {{ currentOrder.guestName }} · 点了「{{ currentOrder.dish.name }}」
            </span>
            <span
              class="shrink-0 text-xs font-semibold tabular-nums"
              :class="isCandyTheme ? 'text-[#B34367]' : 'text-[#9A5B25]'"
            >
              +{{ currentOrder.dish.basePrice + tierMeta.tipBonus }} 币
            </span>
          </div>
          <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted">
            “{{ currentOrder.guestLine }}” · {{ STUDY_LEVEL_LABELS[currentOrder.question.level] }}
          </p>
        </div>
      </div>

      <!-- Question Prompt -->
      <div class="mt-3.5 text-center">
        <p class="text-[11px] text-theme-ink-muted">
          {{
            currentOrder.askMode === 'foreign_to_meaning'
              ? '选出正确释义即可出餐'
              : '选出对应的外语词 / 假名即可出餐'
          }}
        </p>

        <div class="mt-1.5 flex items-center justify-center gap-2">
          <span class="text-2xl font-bold tracking-tight text-theme-ink">
            {{
              currentOrder.askMode === 'foreign_to_meaning'
                ? currentOrder.question.word
                : currentOrder.question.meaning
            }}
          </span>

          <button
            v-if="currentOrder.askMode === 'foreign_to_meaning'"
            type="button"
            title="朗读发音"
            aria-label="朗读发音"
            class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-surface-soft text-theme-accent-deep hover:bg-theme-tint-hover active:scale-95"
            @click="handleSpeakQuestion"
          >
            <Volume2 :size="16" />
          </button>
        </div>

        <p
          v-if="
            currentOrder.askMode === 'foreign_to_meaning' &&
            currentOrder.question.reading &&
            currentOrder.question.deckId !== 'deck_ja_gojuon'
          "
          class="mt-1 text-xs text-theme-ink-muted"
        >
          {{ currentOrder.question.reading }}
        </p>
      </div>

      <!-- Answer Options -->
      <div class="mt-4 grid grid-cols-1 gap-2">
        <button
          v-for="opt in currentOrder.options"
          :key="opt.id"
          type="button"
          :disabled="orderResult !== 'idle'"
          class="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-left text-sm font-medium transition-all"
          :class="[
            orderResult === 'idle'
              ? 'border-theme-border bg-theme-surface-soft text-theme-ink hover:bg-theme-tint-hover active:scale-[0.99]'
              : opt.isCorrect
                ? 'border-[#5F9B76] bg-[#EEF7F1] text-[#2D6142]'
                : selectedOptionId === opt.id
                  ? 'border-[#C85A52] bg-[#FAF0EE] text-[#8C3D36]'
                  : 'border-theme-border/60 bg-theme-surface-soft/50 text-theme-ink-muted opacity-70',
          ]"
          @click="handleSelectOption(opt.id)"
        >
          <span class="min-w-0 flex-1 break-words">{{ opt.label }}</span>
          <Check v-if="orderResult !== 'idle' && opt.isCorrect" :size="16" class="shrink-0" />
        </button>
      </div>

      <!-- Feedback & Next Step on Wrong Answer -->
      <div
        v-if="orderFeedback"
        class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs"
        :class="
          orderResult === 'correct'
            ? 'border-[#B9DBC5] bg-[#EEF7F1] text-[#2D6142]'
            : 'border-[#E8D6D3] bg-[#F7ECEA] text-[#8C453E]'
        "
      >
        <span class="min-w-0 flex-1 leading-snug">{{ orderFeedback }}</span>

        <div v-if="orderResult === 'wrong'" class="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            class="flex min-h-[32px] items-center gap-1 rounded-xl bg-white/85 px-2.5 text-[11px] font-medium text-theme-accent-deep"
            @click="emit('ask-baize', currentOrder.question)"
          >
            <Sparkles :size="12" />
            <span>问白泽</span>
          </button>
          <button
            type="button"
            class="min-h-[32px] rounded-xl bg-theme-accent px-3 text-[11px] font-medium text-theme-on-accent"
            @click="generateNextOrder"
          >
            下一位客人
          </button>
        </div>
      </div>
    </section>

    <div
      v-else
      class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border py-10 text-center"
    >
      <UtensilsCrossed :size="24" class="text-theme-ink-muted" />
      <p class="mt-2 text-sm font-medium text-theme-ink">暂无可用词条开店</p>
      <p class="mt-1 text-xs text-theme-ink-muted">请先切换词库或导入词表后开始营业</p>
    </div>
  </div>
</template>
