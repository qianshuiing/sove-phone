import { computed, nextTick, ref, watch } from 'vue';
import type {
  BaizeExpressionKey,
  ShopGameState,
  ShopThemeStyle,
  StudyLanguage,
  StudyWordDeck,
  StudyWordEntry,
  StudyWordLevel,
} from '../types/models';
import {
  BUILTIN_STUDY_DECKS,
  BUILTIN_STUDY_WORDS,
  SHOP_MENU_CATALOG,
  SHOP_TIER_INFO,
} from '../utils/xubuxueEngine';
import {
  enqueuePersistRaw,
  idbReadAllEntries,
  persistKeyValue,
  pruneOversizedLocalStorageMirrors,
} from '../utils/idbStorage';

const STORAGE_KEYS = {
  language: 'mini_phone_xubuxue_lang_v1',
  selectedDeckByLang: 'mini_phone_xubuxue_deck_by_lang_v1',
  customDecks: 'mini_phone_xubuxue_custom_decks_v1',
  customWords: 'mini_phone_xubuxue_custom_words_v1',
  wrongCounts: 'mini_phone_xubuxue_wrong_counts_v1',
  shopState: 'mini_phone_xubuxue_shop_v1',
  baizePrefs: 'mini_phone_xubuxue_baize_v1',
  preferVoiceApi: 'mini_phone_xubuxue_prefer_voice_api_v1',
} as const;

export const XUBUXUE_STORAGE_KEYS = Object.values(STORAGE_KEYS);

export interface BaizeSpritePrefs {
  visible: boolean;
  pos: { x: number; y: number } | null;
  universalCustomUrl: string;
  customByExpr: Partial<Record<BaizeExpressionKey, string>>;
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let bootInitDone = false;
let isHydratingFromIdb = false;
const dirtyKeysDuringBoot = new Set<string>();

function writeStorage<T>(key: string, value: T) {
  if (isHydratingFromIdb) return;
  if (bootInitDone) dirtyKeysDuringBoot.add(key);
  persistKeyValue(key, value);
}

const activeLanguage = ref<StudyLanguage>(
  readStorage<StudyLanguage>(STORAGE_KEYS.language, 'en') === 'ja' ? 'ja' : 'en'
);

const selectedDeckByLang = ref<Record<StudyLanguage, string>>(
  readStorage<Record<StudyLanguage, string>>(STORAGE_KEYS.selectedDeckByLang, {
    en: 'all',
    ja: 'all',
  })
);

const customDecks = ref<StudyWordDeck[]>(
  readStorage<StudyWordDeck[]>(STORAGE_KEYS.customDecks, [])
);

const customWords = ref<StudyWordEntry[]>(
  readStorage<StudyWordEntry[]>(STORAGE_KEYS.customWords, [])
);

const wrongCounts = ref<Record<string, number>>(
  readStorage<Record<string, number>>(STORAGE_KEYS.wrongCounts, {})
);

const DEFAULT_SHOP_STATE: ShopGameState = {
  coins: 40,
  day: 1,
  shopTier: 1,
  themeStyle: 'cream',
  unlockedMenuIds: ['menu_bun', 'menu_latte'],
  reputation: 0,
  totalServed: 0,
};

const shopState = ref<ShopGameState>({
  ...DEFAULT_SHOP_STATE,
  ...readStorage<Partial<ShopGameState>>(STORAGE_KEYS.shopState, {}),
});

const DEFAULT_BAIZE_PREFS: BaizeSpritePrefs = {
  visible: true,
  pos: null,
  universalCustomUrl: '',
  customByExpr: {},
};

const baizePrefs = ref<BaizeSpritePrefs>({
  ...DEFAULT_BAIZE_PREFS,
  ...readStorage<Partial<BaizeSpritePrefs>>(STORAGE_KEYS.baizePrefs, {}),
  customByExpr: {
    ...(readStorage<Partial<BaizeSpritePrefs>>(STORAGE_KEYS.baizePrefs, {}).customByExpr ?? {}),
  },
});

const preferVoiceApi = ref<boolean>(
  Boolean(readStorage<boolean>(STORAGE_KEYS.preferVoiceApi, false))
);

watch(activeLanguage, (v) => writeStorage(STORAGE_KEYS.language, v));
watch(selectedDeckByLang, (v) => writeStorage(STORAGE_KEYS.selectedDeckByLang, v), { deep: true });
watch(customDecks, (v) => writeStorage(STORAGE_KEYS.customDecks, v), { deep: true });
watch(customWords, (v) => writeStorage(STORAGE_KEYS.customWords, v), { deep: true });
watch(wrongCounts, (v) => writeStorage(STORAGE_KEYS.wrongCounts, v), { deep: true });
watch(shopState, (v) => writeStorage(STORAGE_KEYS.shopState, v), { deep: true });
watch(baizePrefs, (v) => writeStorage(STORAGE_KEYS.baizePrefs, v), { deep: true });
watch(preferVoiceApi, (v) => writeStorage(STORAGE_KEYS.preferVoiceApi, v));
bootInitDone = true;

function safeParseJson<T>(raw: string | undefined): T | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export async function hydrateXuBuXueFromIdb(options?: { forceReload?: boolean }): Promise<void> {
  const forceReload = options?.forceReload === true;
  const entries = await idbReadAllEntries();

  if (!forceReload) {
    for (const key of XUBUXUE_STORAGE_KEYS) {
      if (entries[key] === undefined) {
        try {
          const legacyRaw = window.localStorage.getItem(key);
          if (legacyRaw) {
            await enqueuePersistRaw(key, legacyRaw);
          }
        } catch {
          // ignore
        }
      }
    }
  }

  const canApply = (key: string) => forceReload || !dirtyKeysDuringBoot.has(key);

  isHydratingFromIdb = true;
  try {
    if (canApply(STORAGE_KEYS.language)) {
      const parsed = safeParseJson<StudyLanguage>(entries[STORAGE_KEYS.language]);
      if (parsed === 'ja' || parsed === 'en') {
        activeLanguage.value = parsed;
      } else if (forceReload) {
        activeLanguage.value = 'en';
      }
    }
    if (canApply(STORAGE_KEYS.selectedDeckByLang)) {
      const parsed = safeParseJson<Record<StudyLanguage, string>>(entries[STORAGE_KEYS.selectedDeckByLang]);
      if (parsed && typeof parsed === 'object') {
        selectedDeckByLang.value = { en: parsed.en || 'all', ja: parsed.ja || 'all' };
      } else if (forceReload) {
        selectedDeckByLang.value = { en: 'all', ja: 'all' };
      }
    }
    if (canApply(STORAGE_KEYS.customDecks)) {
      const parsed = safeParseJson<StudyWordDeck[]>(entries[STORAGE_KEYS.customDecks]);
      if (Array.isArray(parsed)) customDecks.value = parsed;
      else if (forceReload) customDecks.value = [];
    }
    if (canApply(STORAGE_KEYS.customWords)) {
      const parsed = safeParseJson<StudyWordEntry[]>(entries[STORAGE_KEYS.customWords]);
      if (Array.isArray(parsed)) customWords.value = parsed;
      else if (forceReload) customWords.value = [];
    }
    if (canApply(STORAGE_KEYS.wrongCounts)) {
      const parsed = safeParseJson<Record<string, number>>(entries[STORAGE_KEYS.wrongCounts]);
      if (parsed && typeof parsed === 'object') wrongCounts.value = parsed;
      else if (forceReload) wrongCounts.value = {};
    }
    if (canApply(STORAGE_KEYS.shopState)) {
      const parsed = safeParseJson<Partial<ShopGameState>>(entries[STORAGE_KEYS.shopState]);
      if (parsed && typeof parsed === 'object') {
        shopState.value = { ...DEFAULT_SHOP_STATE, ...parsed };
      } else if (forceReload) {
        shopState.value = { ...DEFAULT_SHOP_STATE };
      }
    }
    if (canApply(STORAGE_KEYS.baizePrefs)) {
      const parsed = safeParseJson<Partial<BaizeSpritePrefs>>(entries[STORAGE_KEYS.baizePrefs]);
      if (parsed && typeof parsed === 'object') {
        baizePrefs.value = {
          ...DEFAULT_BAIZE_PREFS,
          ...parsed,
          customByExpr: { ...(parsed.customByExpr ?? {}) },
        };
      } else if (forceReload) {
        baizePrefs.value = { ...DEFAULT_BAIZE_PREFS, customByExpr: {} };
      }
    }
    if (canApply(STORAGE_KEYS.preferVoiceApi)) {
      const parsed = safeParseJson<boolean>(entries[STORAGE_KEYS.preferVoiceApi]);
      if (typeof parsed === 'boolean') preferVoiceApi.value = parsed;
      else if (forceReload) preferVoiceApi.value = false;
    }

    await nextTick();
  } finally {
    isHydratingFromIdb = false;
  }

  pruneOversizedLocalStorageMirrors(XUBUXUE_STORAGE_KEYS);
}

void hydrateXuBuXueFromIdb();

// Ephemeral reactive companion state during active session
const baizeExpression = ref<BaizeExpressionKey>('idle');
const baizeSpeech = ref<string>('选个模式开始今天的小练习吧，遇到难词点我帮你记！');
const currentFocusWord = ref<StudyWordEntry | null>(null);
const baizeTipCache = ref<Record<string, string>>({});

let baizeMoodTimer: number | null = null;

function setBaizeReaction(
  expression: BaizeExpressionKey,
  speech: string,
  autoResetMs = 3800
) {
  baizeExpression.value = expression;
  baizeSpeech.value = speech;
  if (baizeMoodTimer !== null) {
    window.clearTimeout(baizeMoodTimer);
    baizeMoodTimer = null;
  }
  if (expression !== 'idle' && autoResetMs > 0) {
    baizeMoodTimer = window.setTimeout(() => {
      baizeExpression.value = 'idle';
    }, autoResetMs);
  }
}

export function useXuBuXueStore() {
  const allDecks = computed<StudyWordDeck[]>(() => [
    ...customDecks.value,
    ...BUILTIN_STUDY_DECKS,
  ]);

  const decksForLanguage = computed<StudyWordDeck[]>(() =>
    allDecks.value.filter((d) => d.language === activeLanguage.value)
  );

  const allWords = computed<StudyWordEntry[]>(() => [
    ...customWords.value,
    ...BUILTIN_STUDY_WORDS,
  ]);

  const wordsForLanguage = computed<StudyWordEntry[]>(() =>
    allWords.value.filter((w) => w.language === activeLanguage.value)
  );

  const activeDeckId = computed<string>({
    get: () => selectedDeckByLang.value[activeLanguage.value] || 'all',
    set: (val) => {
      selectedDeckByLang.value = {
        ...selectedDeckByLang.value,
        [activeLanguage.value]: val,
      };
    },
  });

  const activeDeckWords = computed<StudyWordEntry[]>(() => {
    const id = activeDeckId.value;
    if (!id || id === 'all') return wordsForLanguage.value;
    const filtered = wordsForLanguage.value.filter((w) => w.deckId === id);
    return filtered.length > 0 ? filtered : wordsForLanguage.value;
  });

  const wrongWordsForLanguage = computed<Array<StudyWordEntry & { wrongCount: number }>>(() => {
    const map = wrongCounts.value;
    return wordsForLanguage.value
      .filter((w) => (map[w.id] ?? 0) > 0)
      .map((w) => ({ ...w, wrongCount: map[w.id] ?? 0 }))
      .sort((a, b) => b.wrongCount - a.wrongCount);
  });

  const maxUnlockedShopLevel = computed<StudyWordLevel>(() => {
    let maxLvl: StudyWordLevel = 1;
    for (const item of SHOP_MENU_CATALOG) {
      if (shopState.value.unlockedMenuIds.includes(item.id) && item.minLevel > maxLvl) {
        maxLvl = item.minLevel;
      }
    }
    return maxLvl;
  });

  function setLanguage(lang: StudyLanguage) {
    activeLanguage.value = lang;
    currentFocusWord.value = null;
    setBaizeReaction(
      'idle',
      lang === 'ja'
        ? '切换到日语频道啦！可以先刷五十音假名，也能直接开店~'
        : '切换到英语频道啦！一起来消消乐或者营业吧！',
      3000
    );
  }

  function recordWordWrong(wordId: string) {
    wrongCounts.value = {
      ...wrongCounts.value,
      [wordId]: (wrongCounts.value[wordId] ?? 0) + 1,
    };
  }

  function clearWordWrong(wordId: string) {
    if (!(wordId in wrongCounts.value)) return;
    const next = { ...wrongCounts.value };
    delete next[wordId];
    wrongCounts.value = next;
  }

  function clearAllWrongForLanguage() {
    const ids = new Set(wordsForLanguage.value.map((w) => w.id));
    const next: Record<string, number> = {};
    for (const [k, v] of Object.entries(wrongCounts.value)) {
      if (!ids.has(k)) next[k] = v;
    }
    wrongCounts.value = next;
  }

  function addCustomDeckWithWords(params: {
    name: string;
    language: StudyLanguage;
    level: StudyWordLevel;
    category: 'custom' | 'ai';
    description?: string;
    words: Array<Omit<StudyWordEntry, 'id' | 'deckId'> & { id?: string }>;
  }): StudyWordDeck {
    const deckId = `deck_${params.category}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const deck: StudyWordDeck = {
      id: deckId,
      name: params.name.trim() || '自定义词单',
      language: params.language,
      level: params.level,
      category: params.category,
      description: params.description,
      createdAt: Date.now(),
    };
    const newWords: StudyWordEntry[] = params.words.map((w, idx) => ({
      id: w.id || `w_${params.category}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      language: params.language,
      word: w.word,
      reading: w.reading,
      meaning: w.meaning,
      example: w.example,
      exampleMeaning: w.exampleMeaning,
      level: w.level ?? params.level,
      deckId,
    }));

    customDecks.value = [deck, ...customDecks.value];
    customWords.value = [...newWords, ...customWords.value];
    selectedDeckByLang.value = {
      ...selectedDeckByLang.value,
      [params.language]: deck.id,
    };
    return deck;
  }

  function deleteCustomDeck(deckId: string) {
    customDecks.value = customDecks.value.filter((d) => d.id !== deckId);
    const removedIds = new Set(
      customWords.value.filter((w) => w.deckId === deckId).map((w) => w.id)
    );
    customWords.value = customWords.value.filter((w) => w.deckId !== deckId);
    if (removedIds.size > 0) {
      const nextWrong = { ...wrongCounts.value };
      for (const id of removedIds) delete nextWrong[id];
      wrongCounts.value = nextWrong;
    }
    if (selectedDeckByLang.value.en === deckId) {
      selectedDeckByLang.value.en = 'all';
    }
    if (selectedDeckByLang.value.ja === deckId) {
      selectedDeckByLang.value.ja = 'all';
    }
  }

  function addShopCoins(delta: number) {
    shopState.value.coins = Math.max(0, shopState.value.coins + delta);
  }

  function recordShopOrderServed(earnedCoins: number, repDelta: number) {
    shopState.value.coins = Math.max(0, shopState.value.coins + earnedCoins);
    shopState.value.reputation = Math.max(0, shopState.value.reputation + repDelta);
    shopState.value.totalServed += 1;
    if (shopState.value.totalServed % 6 === 0) {
      shopState.value.day += 1;
    }
  }

  function unlockShopMenuItem(menuId: string): { ok: boolean; error?: string } {
    const item = SHOP_MENU_CATALOG.find((m) => m.id === menuId);
    if (!item) return { ok: false, error: '未找到该菜品' };
    if (shopState.value.unlockedMenuIds.includes(menuId)) {
      return { ok: true };
    }
    if (shopState.value.coins < item.unlockCost) {
      return { ok: false, error: `还差 ${item.unlockCost - shopState.value.coins} 金币` };
    }
    shopState.value.coins -= item.unlockCost;
    shopState.value.unlockedMenuIds = [...shopState.value.unlockedMenuIds, menuId];
    return { ok: true };
  }

  function upgradeShopTier(): { ok: boolean; error?: string } {
    if (shopState.value.shopTier >= 3) {
      return { ok: false, error: '店铺已是最高等级啦' };
    }
    const nextTier = (shopState.value.shopTier + 1) as 2 | 3;
    const cost = SHOP_TIER_INFO[nextTier].upgradeCost;
    if (shopState.value.coins < cost) {
      return { ok: false, error: `还差 ${cost - shopState.value.coins} 金币` };
    }
    shopState.value.coins -= cost;
    shopState.value.shopTier = nextTier;
    return { ok: true };
  }

  function setShopThemeStyle(style: ShopThemeStyle) {
    shopState.value.themeStyle = style;
  }

  function setBaizeUniversalImage(dataUrl: string) {
    baizePrefs.value.universalCustomUrl = dataUrl;
  }

  function setBaizeExpressionImage(expr: BaizeExpressionKey, dataUrl: string) {
    baizePrefs.value.customByExpr = {
      ...baizePrefs.value.customByExpr,
      [expr]: dataUrl,
    };
  }

  function resetBaizeCustomImages() {
    baizePrefs.value.universalCustomUrl = '';
    baizePrefs.value.customByExpr = {};
  }

  function setBaizeTipForWord(wordId: string, tip: string) {
    baizeTipCache.value = {
      ...baizeTipCache.value,
      [wordId]: tip,
    };
  }

  return {
    activeLanguage,
    activeDeckId,
    allDecks,
    decksForLanguage,
    allWords,
    wordsForLanguage,
    activeDeckWords,
    wrongCounts,
    wrongWordsForLanguage,
    shopState,
    maxUnlockedShopLevel,
    baizePrefs,
    baizeExpression,
    baizeSpeech,
    currentFocusWord,
    baizeTipCache,
    preferVoiceApi,
    setLanguage,
    setBaizeReaction,
    recordWordWrong,
    clearWordWrong,
    clearAllWrongForLanguage,
    addCustomDeckWithWords,
    deleteCustomDeck,
    addShopCoins,
    recordShopOrderServed,
    unlockShopMenuItem,
    upgradeShopTier,
    setShopThemeStyle,
    setBaizeUniversalImage,
    setBaizeExpressionImage,
    resetBaizeCustomImages,
    setBaizeTipForWord,
  };
}
