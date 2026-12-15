<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  BookHeart,
  ChevronRight,
  Clapperboard,
  Eye,
  Heart,
  MapPin,
  Sparkles,
} from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import { useMusicPlayer } from '../composables/useMusicPlayer';
import type {
  CharacterProfile,
  CompanionBlindboxDaily,
  CompanionPolaroidStub,
} from '../types/models';
import type { HomeAppId } from '../types/navigation';
import {
  advanceCityDateSession,
  advanceCompanionScriptRun,
  drawDailyBlindboxBundle,
  extractHighlightFromRecentChat,
  generateCharacterCozyRoom,
  generateKeepsakeGift,
  generateObservationSnapshot,
  generateSecretDiaryEntry,
  getDateKey,
  isCompanionImageApiReady,
  mintDatePolaroidStub,
  startCityDateSession,
  startCompanionScriptRun,
  type CompanionEngineContext,
} from '../utils/companionEngine';
import { getEffectiveNow } from '../utils/timeEngine';
import CompanionObservationSheet from '../components/companion/CompanionObservationSheet.vue';
import CompanionDateSheet from '../components/companion/CompanionDateSheet.vue';
import CompanionJournalSheet from '../components/companion/CompanionJournalSheet.vue';
import CompanionScriptSheet from '../components/companion/CompanionScriptSheet.vue';
import CompanionBlindboxSheet from '../components/companion/CompanionBlindboxSheet.vue';
import IslandChildModal from '../components/IslandChildModal.vue';
import IslandMuseumModal from '../components/IslandMuseumModal.vue';

const emit = defineEmits<{
  (e: 'open-app', appId: HomeAppId): void;
  (e: 'open-chat', characterId: string, prefillText?: string): void;
}>();

type CompanionModuleId = 'observation' | 'date' | 'journal' | 'script' | 'blindbox';

const store = useAppStore();
const musicPlayer = useMusicPlayer();

const activeModule = ref<CompanionModuleId | null>(null);
const sheetCharId = ref<string | null>(null);

const noticeText = ref('');
const errorText = ref('');
const obsBusy = ref(false);
const roomBusy = ref(false);
const dateBusy = ref(false);
const journalBusyAction = ref<'diary' | 'highlight' | 'keepsake' | null>(null);
const scriptBusy = ref(false);
const blindboxBusy = ref(false);

const showMuseumModal = ref(false);
const activeChildId = ref<string | null>(null);

const characters = computed<CharacterProfile[]>(() => store.characters.value);

const sheetCharacter = computed<CharacterProfile | null>(() => {
  if (!sheetCharId.value) return null;
  return characters.value.find((c) => c.id === sheetCharId.value) ?? null;
});

const sheetBundle = computed(() => {
  if (!sheetCharacter.value) {
    return {
      observation: undefined,
      cozyRoom: null,
      activeDate: null,
      polaroids: [],
      diaries: [],
      highlights: [],
      keepsakes: [],
      activeScript: null,
      scriptHistory: [],
      blindbox: null,
    };
  }
  return store.getCompanionBundle(sheetCharacter.value.id);
});

const sheetFamilyState = computed(() =>
  store.getPairFamilyState(sheetCharacter.value?.id ?? '')
);

const sheetChildren = computed(() =>
  sheetCharacter.value ? store.getChildrenForCharacter(sheetCharacter.value.id) : []
);

const effectiveDateKey = computed(() =>
  getDateKey(getEffectiveNow(store.timeSettings.value))
);

const imageApiReady = computed(() =>
  isCompanionImageApiReady(store.imageApiSettings.value)
);

const radioMatchedTrack = computed(() => {
  const radio = sheetBundle.value.blindbox?.radio;
  if (!radio) return null;
  if (radio.matchedTrackId) {
    const byId = musicPlayer.tracks.value.find((t) => t.id === radio.matchedTrackId);
    if (byId) return byId;
  }
  return (
    musicPlayer.tracks.value.find(
      (t) => t.title.toLowerCase() === radio.songTitle.toLowerCase()
    ) ?? musicPlayer.tracks.value[0] ?? null
  );
});

const isRadioPlaying = computed(() => {
  const target = radioMatchedTrack.value;
  if (!target) return false;
  return musicPlayer.isPlaying.value && musicPlayer.currentTrackId.value === target.id;
});

// Aggregate stats across all characters for the upfront module cards (read-only, no auto-generation)
const aggregateStats = computed(() => {
  let rooms = 0;
  let drafts = 0;
  let polaroids = 0;
  let diaries = 0;
  let highlights = 0;
  let keepsakes = 0;
  let scripts = 0;
  let blindboxesToday = 0;

  for (const char of characters.value) {
    const b = store.getCompanionBundle(char.id);
    if (b.cozyRoom?.imageUrl) rooms += 1;
    drafts += b.observation?.deletedDrafts?.length ?? 0;
    polaroids += b.polaroids.length;
    diaries += b.diaries.length;
    highlights += b.highlights.length;
    keepsakes += b.keepsakes.length;
    scripts += b.scriptHistory.length + (b.activeScript ? 1 : 0);
    if (b.blindbox?.dateKey === effectiveDateKey.value) blindboxesToday += 1;
  }

  return {
    rooms,
    drafts,
    polaroids,
    diaries,
    highlights,
    keepsakes,
    scripts,
    blindboxesToday,
    museumCount: store.islandMuseumExhibits.value.length,
  };
});

// Per-character hint lines shown inside the character picker for each module
const charHintsForModule = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {};
  for (const c of characters.value) {
    const b = store.getCompanionBundle(c.id);
    if (activeModule.value === 'observation') {
      const parts: string[] = [];
      if (b.cozyRoom?.roomTitle) parts.push(`小屋「${b.cozyRoom.roomTitle}」`);
      if (b.observation?.mood) parts.push(`近况：${b.observation.mood}`);
      map[c.id] = parts.join(' · ') || '查看后台近况与草稿 · 布置 TA 的温馨小屋';
    } else if (activeModule.value === 'date') {
      map[c.id] = b.activeDate
        ? `约会进行中：${b.activeDate.spotName}`
        : b.polaroids.length > 0
          ? `已收藏 ${b.polaroids.length} 张纪念票根`
          : '选一处城市地点约 TA 出门';
    } else if (activeModule.value === 'journal') {
      const kidsCount = store.getChildrenForCharacter(c.id).length;
      map[c.id] = `日记 ${b.diaries.length} · 高光 ${b.highlights.length} · 信物 ${b.keepsakes.length}${kidsCount > 0 ? ` · 宝宝 ${kidsCount}` : ''}`;
    } else if (activeModule.value === 'script') {
      map[c.id] = b.activeScript
        ? `进行中：《${b.activeScript.themeTitle}》`
        : b.scriptHistory.length > 0
          ? `已完成 ${b.scriptHistory.length} 局双人剧本`
          : '开启一局 4 幕限定故事';
    } else if (activeModule.value === 'blindbox') {
      map[c.id] =
        b.blindbox?.dateKey === effectiveDateKey.value
          ? '今日 4 枚盲盒已准备就绪'
          : '点击拆开 TA 今天的 4 枚心事卡';
    }
  }
  return map;
});

function showTempNotice(msg: string) {
  noticeText.value = msg;
  errorText.value = '';
  window.setTimeout(() => {
    if (noticeText.value === msg) noticeText.value = '';
  }, 4500);
}

function showTempError(msg: string) {
  errorText.value = msg;
  window.setTimeout(() => {
    if (errorText.value === msg) errorText.value = '';
  }, 5500);
}

function openModule(mod: CompanionModuleId) {
  noticeText.value = '';
  errorText.value = '';
  sheetCharId.value = null;
  activeModule.value = mod;
}

function closeModule() {
  activeModule.value = null;
  sheetCharId.value = null;
  noticeText.value = '';
  errorText.value = '';
}

function handleClearPickedChar() {
  sheetCharId.value = null;
  noticeText.value = '';
  errorText.value = '';
}

function handleGoContacts() {
  closeModule();
  emit('open-app', 'contacts');
}

function handleGoSettings() {
  closeModule();
  emit('open-app', 'settings');
}

function buildEngineContext(char: CharacterProfile): CompanionEngineContext {
  const archiveList = store.getArchivesForCharacter(char.id);
  const activeArchId = store.activeArchiveByChar.value[char.id];
  const archive =
    archiveList.find((a) => a.id === activeArchId) ?? archiveList[0] ?? null;
  return {
    character: char,
    userMask: store.resolveCharacterEffectiveMask(char.id),
    worldBooks: store.worldBooks.value,
    archive,
    recentMessages: store.singleChats.value[char.id] ?? [],
    timeSettings: store.timeSettings.value,
    aiSettings: store.aiSettings.value,
    activeChatApiProfile: store.activeChatApiProfile.value,
    musicTracks: musicPlayer.tracks.value,
    onTokenUsage: (record) => store.recordTokenUsage(record),
  };
}

// Called only AFTER the user taps a module card AND picks a character inside
async function handleSelectCharacterInSheet(charId: string) {
  sheetCharId.value = charId;
  noticeText.value = '';
  errorText.value = '';
  const char = characters.value.find((c) => c.id === charId);
  if (!char) return;

  const b = store.getCompanionBundle(char.id);

  if (activeModule.value === 'observation' && !b.observation) {
    await refreshObservationFor(char, false);
  } else if (
    activeModule.value === 'blindbox' &&
    (!b.blindbox || b.blindbox.dateKey !== effectiveDateKey.value)
  ) {
    await refreshBlindboxFor(char, false);
  }
}

async function refreshObservationFor(char: CharacterProfile, force = true) {
  if (obsBusy.value) return;
  obsBusy.value = true;
  try {
    const res = await generateObservationSnapshot(buildEngineContext(char));
    store.updateCompanionObservation(char.id, res.data);
    if (res.notice && (force || !store.getCompanionBundle(char.id).observation)) {
      showTempNotice(res.notice);
    }
  } finally {
    obsBusy.value = false;
  }
}

async function handleGenerateCozyRoom(customAtmosphere: string) {
  const char = sheetCharacter.value;
  if (!char || roomBusy.value) return;
  roomBusy.value = true;
  errorText.value = '';
  try {
    const res = await generateCharacterCozyRoom(
      buildEngineContext(char),
      store.imageApiSettings.value,
      customAtmosphere
    );
    if (!res.ok) {
      showTempError(res.error);
      return;
    }
    store.updateCompanionCozyRoom(char.id, res.data);
    showTempNotice(`已为 ${char.name} 生成专属温馨小屋`);
  } finally {
    roomBusy.value = false;
  }
}

function handleFollowUpDraft(draftId: string, draftText: string) {
  const char = sheetCharacter.value;
  if (!char) return;
  store.markCompanionDraftFollowedUp(char.id, draftId);
  const snippet = draftText.length > 26 ? `${draftText.slice(0, 26)}…` : draftText;
  closeModule();
  emit(
    'open-chat',
    char.id,
    `你刚刚是不是写了一句“${snippet}”又删掉了？怎么不发给我看呀`
  );
}

// City Date handlers
async function handleStartDateSpot(spot: { id: string; name: string; subtitle?: string }) {
  const char = sheetCharacter.value;
  if (!char || dateBusy.value) return;
  dateBusy.value = true;
  try {
    const res = await startCityDateSession(buildEngineContext(char), spot);
    store.setCompanionActiveDate(char.id, res.data);
    if (res.notice) showTempNotice(res.notice);
  } finally {
    dateBusy.value = false;
  }
}

async function handleSendDateAction(actionText: string) {
  const char = sheetCharacter.value;
  const session = sheetBundle.value.activeDate;
  if (!char || !session || dateBusy.value) return;
  dateBusy.value = true;
  try {
    const res = await advanceCityDateSession(
      buildEngineContext(char),
      session,
      actionText
    );
    store.setCompanionActiveDate(char.id, res.data);
    if (res.notice) showTempNotice(res.notice);
  } finally {
    dateBusy.value = false;
  }
}

async function handleMintPolaroid() {
  const char = sheetCharacter.value;
  const session = sheetBundle.value.activeDate;
  if (!char || !session || dateBusy.value) return;
  dateBusy.value = true;
  try {
    const res = await mintDatePolaroidStub(buildEngineContext(char), session);
    store.addCompanionPolaroid(char.id, res.data);
    store.setCompanionActiveDate(char.id, null);
    if (res.notice) showTempNotice(res.notice);
  } finally {
    dateBusy.value = false;
  }
}

function handleDiscardDateSession() {
  if (!sheetCharacter.value) return;
  store.setCompanionActiveDate(sheetCharacter.value.id, null);
}

function handleArchivePolaroid(stub: CompanionPolaroidStub) {
  if (!sheetCharacter.value) return;
  store.archiveCompanionPolaroidToMemory(sheetCharacter.value.id, stub);
  showTempNotice('纪念票根已同步写入记忆库与纪念展柜');
}

// Journal handlers
async function handleGenerateDiary() {
  const char = sheetCharacter.value;
  if (!char || journalBusyAction.value) return;
  journalBusyAction.value = 'diary';
  try {
    const res = await generateSecretDiaryEntry(buildEngineContext(char));
    store.addCompanionDiary(char.id, res.data);
    if (res.notice) showTempNotice(res.notice);
  } finally {
    journalBusyAction.value = null;
  }
}

async function handleExtractHighlight() {
  const char = sheetCharacter.value;
  if (!char || journalBusyAction.value) return;
  journalBusyAction.value = 'highlight';
  try {
    const res = await extractHighlightFromRecentChat(buildEngineContext(char));
    store.addCompanionHighlight(char.id, res.data);
    if (res.notice) showTempNotice(res.notice);
  } finally {
    journalBusyAction.value = null;
  }
}

function handleAddManualHighlight(quote: string, note: string) {
  const char = sheetCharacter.value;
  if (!char) return;
  store.addCompanionHighlight(char.id, {
    id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    characterId: char.id,
    sourceLabel: '手账摘录',
    quote,
    note,
    createdAt: Date.now(),
  });
}

async function handleDrawKeepsake() {
  const char = sheetCharacter.value;
  if (!char || journalBusyAction.value) return;
  journalBusyAction.value = 'keepsake';
  try {
    const res = await generateKeepsakeGift(buildEngineContext(char));
    store.addCompanionKeepsake(char.id, res.data);
    if (res.notice) showTempNotice(res.notice);
  } finally {
    journalBusyAction.value = null;
  }
}

// Script handlers
async function handleStartScriptTheme(theme: { id: string; title: string; tagline?: string }) {
  const char = sheetCharacter.value;
  if (!char || scriptBusy.value) return;
  scriptBusy.value = true;
  try {
    const res = await startCompanionScriptRun(buildEngineContext(char), theme);
    store.setCompanionActiveScript(char.id, res.data);
    if (res.notice) showTempNotice(res.notice);
  } finally {
    scriptBusy.value = false;
  }
}

async function handleAdvanceScript(actionText: string) {
  const char = sheetCharacter.value;
  const run = sheetBundle.value.activeScript;
  if (!char || !run || scriptBusy.value) return;
  scriptBusy.value = true;
  try {
    const res = await advanceCompanionScriptRun(
      buildEngineContext(char),
      run,
      actionText
    );
    store.setCompanionActiveScript(char.id, res.data);
    if (res.notice) showTempNotice(res.notice);
  } finally {
    scriptBusy.value = false;
  }
}

function handleArchiveScriptRun(runId: string) {
  if (!sheetCharacter.value) return;
  const ok = store.archiveCompanionScriptEnding(sheetCharacter.value.id, runId);
  if (ok) showTempNotice('剧本结局已写入 TA 的记忆库');
}

function handleResetScriptRun() {
  if (!sheetCharacter.value) return;
  store.setCompanionActiveScript(sheetCharacter.value.id, null);
}

// Blindbox handlers
async function refreshBlindboxFor(char: CharacterProfile, force = true) {
  if (blindboxBusy.value) return;
  blindboxBusy.value = true;
  try {
    const res = await drawDailyBlindboxBundle(buildEngineContext(char));
    store.setCompanionBlindbox(char.id, res.data);
    if (force && res.notice) showTempNotice(res.notice);
  } finally {
    blindboxBusy.value = false;
  }
}

function selectQuizOption(idx: number) {
  const char = sheetCharacter.value;
  const box = sheetBundle.value.blindbox;
  if (!char || !box?.quiz) return;
  const updated: CompanionBlindboxDaily = {
    ...box,
    quiz: {
      ...box.quiz,
      selectedIndex: idx,
    },
  };
  store.setCompanionBlindbox(char.id, updated);
}

async function toggleRadioTrackPlay() {
  const target = radioMatchedTrack.value;
  if (!target) {
    showTempNotice('歌单里还没有歌曲，可前往「百宝箱 → 音乐播放器」添加本地音频或直链');
    return;
  }
  if (musicPlayer.currentTrackId.value === target.id) {
    await musicPlayer.togglePlayPause();
  } else {
    await musicPlayer.playTrack(target.id);
  }
}
</script>

<template>
  <div class="relative flex min-h-full flex-col bg-theme-bg text-theme-ink">
    <!-- Compact Sticky Header -->
    <header class="sticky top-0 z-20 flex h-[52px] items-center justify-between border-b border-theme-border/80 bg-theme-bg/92 px-4 backdrop-blur-md">
      <div class="flex items-center gap-2 min-w-0">
        <Heart :size="17" class="shrink-0 text-theme-accent-deep" />
        <h1 class="truncate text-[16px] font-semibold tracking-tight text-theme-ink">
          他的陪伴
        </h1>
      </div>
      <span class="text-[11px] text-theme-ink-muted tabular-nums whitespace-nowrap">
        {{ characters.length > 0 ? `${characters.length} 位角色可陪伴` : '点选卡片开启' }}
      </span>
    </header>

    <!-- 5 Permanent Module Cards (Click card -> pick character -> generate content) -->
    <div class="flex-1 space-y-3.5 px-3.5 pt-3.5 pb-24">
      <p class="px-0.5 text-xs leading-relaxed text-theme-ink-muted">
        挑一张想打开的陪伴卡片，点进去再选择由哪位 TA 为你生成内容。
      </p>

      <!-- Card 1: 角色观察室 & 温馨小屋 -->
      <button
        type="button"
        class="group block w-full rounded-2xl border border-theme-border bg-theme-surface p-4 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/35 active:scale-[0.99]"
        @click="openModule('observation')"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-1.5 text-[11px] font-medium text-theme-accent-deep">
              <Eye :size="13" />
              <span>模块 01 · 观察室与私人后台</span>
            </div>
            <h2 class="text-[15px] font-semibold text-theme-ink">
              角色观察室 · 温馨小屋与草稿箱
            </h2>
            <p class="text-xs leading-relaxed text-theme-ink-muted">
              窥探没聊天时 TA 在做什么、打完又删的未寄出草稿，并用生图 API 按人设打造专属温馨小屋。
            </p>
          </div>
          <ChevronRight :size="18" class="mt-1 shrink-0 text-theme-ink-muted transition-transform group-hover:translate-x-0.5" />
        </div>
        <div class="mt-3 border-t border-theme-border/60 pt-2.5 flex items-center justify-between text-[11px] text-theme-ink-muted tabular-nums">
          <span>已布置 {{ aggregateStats.rooms }} 间温馨小屋 · 收录 {{ aggregateStats.drafts }} 份草稿</span>
          <span class="font-medium text-theme-accent-deep whitespace-nowrap">选择 TA</span>
        </div>
      </button>

      <!-- Card 2: 城市约会地图 -->
      <button
        type="button"
        class="group block w-full rounded-2xl border border-theme-border bg-theme-surface p-4 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/35 active:scale-[0.99]"
        @click="openModule('date')"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-1.5 text-[11px] font-medium text-theme-accent-deep">
              <MapPin :size="13" />
              <span>模块 02 · 日常微剧场</span>
            </div>
            <h2 class="text-[15px] font-semibold text-theme-ink">
              城市约会地图与纪念票根
            </h2>
            <p class="text-xs leading-relaxed text-theme-ink-muted">
              约 TA 去深夜便利店、海边防波堤、旧书店或自拟地点散步，结束时印制带编号的纪念票根。
            </p>
          </div>
          <ChevronRight :size="18" class="mt-1 shrink-0 text-theme-ink-muted transition-transform group-hover:translate-x-0.5" />
        </div>
        <div class="mt-3 border-t border-theme-border/60 pt-2.5 flex items-center justify-between text-[11px] text-theme-ink-muted tabular-nums">
          <span>已收集 {{ aggregateStats.polaroids }} 张约会票根 · 6 个精选地点</span>
          <span class="font-medium text-theme-accent-deep whitespace-nowrap">选择 TA</span>
        </div>
      </button>

      <!-- Card 3: 时光手账 & 关系羁绊 -->
      <button
        type="button"
        class="group block w-full rounded-2xl border border-theme-border bg-theme-surface p-4 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/35 active:scale-[0.99]"
        @click="openModule('journal')"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-1.5 text-[11px] font-medium text-theme-accent-deep">
              <BookHeart :size="13" />
              <span>模块 03 · 记忆与牵绊归档</span>
            </div>
            <h2 class="text-[15px] font-semibold text-theme-ink">
              时光手账、私密日记与信物柜
            </h2>
            <p class="text-xs leading-relaxed text-theme-ink-muted">
              偷看 TA 背着你写下的日记与折页真话，摘录聊天心动高光，保留原有宝宝成长与私人展柜。
            </p>
          </div>
          <ChevronRight :size="18" class="mt-1 shrink-0 text-theme-ink-muted transition-transform group-hover:translate-x-0.5" />
        </div>
        <div class="mt-3 border-t border-theme-border/60 pt-2.5 flex items-center justify-between text-[11px] text-theme-ink-muted tabular-nums">
          <span>日记 {{ aggregateStats.diaries }} · 高光 {{ aggregateStats.highlights }} · 展柜 {{ aggregateStats.museumCount }}</span>
          <span class="font-medium text-theme-accent-deep whitespace-nowrap">选择 TA</span>
        </div>
      </button>

      <!-- Card 4: 突发剧本局 -->
      <button
        type="button"
        class="group block w-full rounded-2xl border border-theme-border bg-theme-surface p-4 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/35 active:scale-[0.99]"
        @click="openModule('script')"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-1.5 text-[11px] font-medium text-theme-accent-deep">
              <Clapperboard :size="13" />
              <span>模块 04 · 轻量双人剧场</span>
            </div>
            <h2 class="text-[15px] font-semibold text-theme-ink">
              突发剧本局与特别事件屋
            </h2>
            <p class="text-xs leading-relaxed text-theme-ink-muted">
              停电夜、灵魂互换、雪山木屋或自定义奇遇，4 幕互动抉择后的结局可一键写入记忆库。
            </p>
          </div>
          <ChevronRight :size="18" class="mt-1 shrink-0 text-theme-ink-muted transition-transform group-hover:translate-x-0.5" />
        </div>
        <div class="mt-3 border-t border-theme-border/60 pt-2.5 flex items-center justify-between text-[11px] text-theme-ink-muted tabular-nums">
          <span>已留存 {{ aggregateStats.scripts }} 局剧本 · 支持自定义主题</span>
          <span class="font-medium text-theme-accent-deep whitespace-nowrap">选择 TA</span>
        </div>
      </button>

      <!-- Card 5: 今日心事盲盒 & 电台 -->
      <button
        type="button"
        class="group block w-full rounded-2xl border border-theme-border bg-theme-surface p-4 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/35 active:scale-[0.99]"
        @click="openModule('blindbox')"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-1.5 text-[11px] font-medium text-theme-accent-deep">
              <Sparkles :size="13" />
              <span>模块 05 · 每日惊喜与旋律</span>
            </div>
            <h2 class="text-[15px] font-semibold text-theme-ink">
              今日心事盲盒与深夜电台
            </h2>
            <p class="text-xs leading-relaxed text-theme-ink-muted">
              拆开昨夜怪梦碎片、三行情书、双人默契问答，还能用音乐播放器直接播起电台推荐曲。
            </p>
          </div>
          <ChevronRight :size="18" class="mt-1 shrink-0 text-theme-ink-muted transition-transform group-hover:translate-x-0.5" />
        </div>
        <div class="mt-3 border-t border-theme-border/60 pt-2.5 flex items-center justify-between text-[11px] text-theme-ink-muted tabular-nums">
          <span>{{ effectiveDateKey }} · 今日已为 {{ aggregateStats.blindboxesToday }} 位角色拆盒</span>
          <span class="font-medium text-theme-accent-deep whitespace-nowrap">选择 TA</span>
        </div>
      </button>
    </div>

    <!-- Module 1 Sheet: 观察室 & 温馨小屋 -->
    <CompanionObservationSheet
      :open="activeModule === 'observation'"
      :character="sheetCharacter"
      :characters="characters"
      :hint-by-char-id="charHintsForModule"
      :observation="sheetBundle.observation ?? null"
      :cozy-room="sheetBundle.cozyRoom ?? null"
      :image-api-ready="imageApiReady"
      :obs-busy="obsBusy"
      :room-busy="roomBusy"
      :notice-text="noticeText"
      :error-text="errorText"
      @close="closeModule"
      @select-char="handleSelectCharacterInSheet"
      @clear-char="handleClearPickedChar"
      @go-contacts="handleGoContacts"
      @go-settings="handleGoSettings"
      @refresh-obs="sheetCharacter && refreshObservationFor(sheetCharacter, true)"
      @generate-room="handleGenerateCozyRoom"
      @follow-up-draft="handleFollowUpDraft"
    />

    <!-- Module 2 Sheet: 城市约会地图 -->
    <CompanionDateSheet
      :open="activeModule === 'date'"
      :character="sheetCharacter"
      :characters="characters"
      :hint-by-char-id="charHintsForModule"
      :active-session="sheetBundle.activeDate ?? null"
      :polaroids="sheetBundle.polaroids"
      :busy="dateBusy"
      :notice-text="noticeText"
      @close="closeModule"
      @select-char="handleSelectCharacterInSheet"
      @clear-char="handleClearPickedChar"
      @go-contacts="handleGoContacts"
      @start-spot="handleStartDateSpot"
      @send-action="handleSendDateAction"
      @mint-polaroid="handleMintPolaroid"
      @discard-session="handleDiscardDateSession"
      @archive-polaroid="handleArchivePolaroid"
    />

    <!-- Module 3 Sheet: 时光手账 & 关系羁绊 -->
    <CompanionJournalSheet
      :open="activeModule === 'journal'"
      :character="sheetCharacter"
      :characters="characters"
      :hint-by-char-id="charHintsForModule"
      :diaries="sheetBundle.diaries"
      :highlights="sheetBundle.highlights"
      :keepsakes="sheetBundle.keepsakes"
      :family-state="sheetFamilyState"
      :children-list="sheetChildren"
      :exhibits-count="store.islandMuseumExhibits.value.length"
      :busy-action="journalBusyAction"
      :notice-text="noticeText"
      @close="closeModule"
      @select-char="handleSelectCharacterInSheet"
      @clear-char="handleClearPickedChar"
      @go-contacts="handleGoContacts"
      @generate-diary="handleGenerateDiary"
      @extract-highlight="handleExtractHighlight"
      @add-manual-highlight="handleAddManualHighlight"
      @draw-keepsake="handleDrawKeepsake"
      @open-child="(id) => (activeChildId = id)"
      @open-museum="showMuseumModal = true"
    />

    <!-- Module 4 Sheet: 突发剧本局 -->
    <CompanionScriptSheet
      :open="activeModule === 'script'"
      :character="sheetCharacter"
      :characters="characters"
      :hint-by-char-id="charHintsForModule"
      :active-run="sheetBundle.activeScript ?? null"
      :history="sheetBundle.scriptHistory"
      :busy="scriptBusy"
      :notice-text="noticeText"
      @close="closeModule"
      @select-char="handleSelectCharacterInSheet"
      @clear-char="handleClearPickedChar"
      @go-contacts="handleGoContacts"
      @start-theme="handleStartScriptTheme"
      @advance-action="handleAdvanceScript"
      @archive-run="handleArchiveScriptRun"
      @reset-run="handleResetScriptRun"
    />

    <!-- Module 5 Sheet: 今日心事盲盒 & 电台 -->
    <CompanionBlindboxSheet
      :open="activeModule === 'blindbox'"
      :character="sheetCharacter"
      :characters="characters"
      :hint-by-char-id="charHintsForModule"
      :blindbox="sheetBundle.blindbox ?? null"
      :date-key="effectiveDateKey"
      :busy="blindboxBusy"
      :is-radio-playing="isRadioPlaying"
      :notice-text="noticeText"
      @close="closeModule"
      @select-char="handleSelectCharacterInSheet"
      @clear-char="handleClearPickedChar"
      @go-contacts="handleGoContacts"
      @refresh="sheetCharacter && refreshBlindboxFor(sheetCharacter, true)"
      @select-quiz="selectQuizOption"
      @toggle-radio="toggleRadioTrackPlay"
    />

    <!-- Legacy Family/Child & Museum Modals -->
    <IslandChildModal
      :child-id="activeChildId"
      @close="activeChildId = null"
    />

    <IslandMuseumModal
      :open="showMuseumModal"
      :exhibits="store.islandMuseumExhibits.value"
      @close="showMuseumModal = false"
    />
  </div>
</template>
