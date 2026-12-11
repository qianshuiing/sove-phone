<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  Baby,
  ChevronDown,
  ChevronUp,
  FastForward,
  Gift,
  HeartHandshake,
  MapPin,
  MessageSquareHeart,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import type {
  CharacterProfile,
  IslandBehaviorActionItem,
  IslandCharacterState,
  IslandInteriorRoomId,
  IslandZoneId,
} from '../types/models';
import type { IslandSeason, IslandTimeOfDay, IslandWeather } from '../utils/islandAtmosphere';
import { getPermittedWhitelistActions } from '../utils/behaviorWhitelist';
import {
  createGiftReactionIslandState,
  createMoveToInteriorRoomState,
  createMoveToZoneState,
  generateFaceToFaceInteractionWithAi,
  generateIslandStatusWithAi,
  getCharacterLocationLabel,
  ISLAND_INTERIOR_ROOMS,
  ISLAND_QUICK_GIFTS,
  ISLAND_ZONES,
  pickActivityForInteriorRoom,
  pickActivityForZone,
  pickPointInZone,
} from '../utils/islandCharacters';
import {
  getChildStageLabel,
  getContraceptionStatusLabel,
  getPregnancyStageLabel,
  shouldConceiveFromIntimateAction,
} from '../utils/islandFamilyEngine';

const props = defineProps<{
  showManager: boolean;
  activeCharacterId: string | null;
  weather: IslandWeather;
  timeOfDay: IslandTimeOfDay;
  season: IslandSeason;
  groundHeightAt?: (x: number, z: number) => { y: number; walkable: boolean };
}>();

const emit = defineEmits<{
  (e: 'update:showManager', value: boolean): void;
  (e: 'update:activeCharacterId', value: string | null): void;
  (e: 'focusCharacter', characterId: string): void;
  (e: 'ensureGuestStates'): void;
  (e: 'openPolicy', characterId?: string): void;
  (e: 'openChild', childId: string): void;
}>();

const store = useAppStore();
const avatarErrorMap = ref<Record<string, boolean>>({});
const guestActionNotice = ref('');
const guestErrorNotice = ref('');
const customGiftInput = ref('');
const isRefreshingAiStatus = ref(false);
const moveAreaTab = ref<'exterior' | 'interior'>('exterior');
const cardTab = ref<'f2f' | 'family' | 'arrange'>('f2f');
const f2fInput = ref('');
const isSendingF2F = ref(false);
const f2fStreamRef = ref<HTMLElement | null>(null);
const showCharMetaPanel = ref(false);
const showActionCardsPanel = ref(false);

function scrollToLatestF2F() {
  void nextTick(() => {
    window.requestAnimationFrame(() => {
      const el = f2fStreamRef.value;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  });
}

watch(
  () => props.activeCharacterId,
  (charId) => {
    if (!charId) return;
    const st = store.islandCharacterStates.value[charId];
    moveAreaTab.value = st?.locationArea === 'interior' ? 'interior' : 'exterior';
    cardTab.value = 'f2f';
    guestErrorNotice.value = '';
    showCharMetaPanel.value = false;
    const hasTurns = (store.islandFaceToFaceByChar.value[charId]?.length ?? 0) > 0;
    showActionCardsPanel.value = !hasTurns;
    scrollToLatestF2F();
  },
  { immediate: true }
);

watch(
  () => cardTab.value,
  (tab) => {
    if (tab === 'f2f') {
      scrollToLatestF2F();
    }
  }
);

watch(
  () => activeFaceToFaceTurns.value.length,
  () => {
    if (cardTab.value === 'f2f') {
      scrollToLatestF2F();
    }
  }
);

const guestCharacters = computed<CharacterProfile[]>(() =>
  store.characters.value
    .filter((c) => store.islandGuestIds.value.includes(c.id))
    .slice(0, 3)
);

const activeGuestCharacter = computed<CharacterProfile | null>(
  () => guestCharacters.value.find((c) => c.id === props.activeCharacterId) ?? null
);

const activeGuestState = computed<IslandCharacterState | null>(() => {
  if (!activeGuestCharacter.value) return null;
  return store.islandCharacterStates.value[activeGuestCharacter.value.id] ?? null;
});

const activePolicy = computed(() =>
  activeGuestCharacter.value
    ? store.resolveEffectiveBehaviorPolicy(activeGuestCharacter.value.id)
    : store.globalBehaviorPolicy.value
);

const permittedActionCards = computed<IslandBehaviorActionItem[]>(() => {
  if (!activeGuestCharacter.value) return [];
  return getPermittedWhitelistActions(activePolicy.value);
});

const activeFaceToFaceTurns = computed(() => {
  if (!activeGuestCharacter.value) return [];
  return store.islandFaceToFaceByChar.value[activeGuestCharacter.value.id] ?? [];
});

const activeFamilyState = computed(() => {
  if (!activeGuestCharacter.value) return null;
  return store.getPairFamilyState(activeGuestCharacter.value.id);
});

const activePairChildren = computed(() => {
  if (!activeGuestCharacter.value) return [];
  return store.getChildrenForCharacter(activeGuestCharacter.value.id);
});

const userDisplayName = computed(() => {
  if (activeGuestCharacter.value) {
    const mask = store.resolveCharacterEffectiveMask(activeGuestCharacter.value.id);
    if (mask?.name?.trim()) return mask.name.trim();
  }
  return store.globalMask.value?.name?.trim() || 'user';
});

function showNotice(msg: string) {
  guestActionNotice.value = msg;
  guestErrorNotice.value = '';
  window.setTimeout(() => {
    if (guestActionNotice.value === msg) guestActionNotice.value = '';
  }, 3200);
}

function handleToggleGuest(characterId: string) {
  guestErrorNotice.value = '';
  const res = store.toggleIslandGuest(characterId);
  if (!res.ok) {
    guestErrorNotice.value = res.error || '无法添加角色';
    return;
  }
  emit('ensureGuestStates');
  if (props.activeCharacterId === characterId && !store.islandGuestIds.value.includes(characterId)) {
    emit('update:activeCharacterId', null);
  }
}

async function handleSendFaceToFace(action?: IslandBehaviorActionItem) {
  const char = activeGuestCharacter.value;
  const cur = activeGuestState.value;
  if (!char || !cur || isSendingF2F.value) return;

  const freeText = f2fInput.value.trim();
  if (!action && !freeText) return;

  isSendingF2F.value = true;
  if (!action) {
    f2fInput.value = '';
  }

  try {
    const userTurnId = `f2f_u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const userLabelText = action
      ? freeText
        ? `【${action.label}】${freeText}`
        : `主动发起了【${action.label}】`
      : freeText;
    if (action && freeText) {
      f2fInput.value = '';
    }

    const userMask = store.resolveCharacterEffectiveMask(char.id);
    const archive = store.ensureActiveArchive(char.id);
    const memoryHints = [
      ...archive.permanentMemories.slice(0, 2).map((p) => `${p.title}: ${p.content}`),
      ...archive.indexedMemories.slice(0, 2).map((i) => `${i.themeTitle}: ${i.summary}`),
    ];

    const res = await generateFaceToFaceInteractionWithAi({
      character: char,
      state: cur,
      userName: userDisplayName.value,
      userMask,
      recentTurns: activeFaceToFaceTurns.value,
      action: action ?? null,
      freeText,
      behaviorPolicy: activePolicy.value,
      familyState: activeFamilyState.value,
      pairChildren: activePairChildren.value,
      memoryHints,
      settings: store.aiSettings.value,
      profile: store.activeChatApiProfile.value,
    });

    const now = Date.now();
    const charTurnId = `f2f_c_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const locationLabel = getCharacterLocationLabel(cur);

    store.setIslandCharacterState(char.id, {
      ...cur,
      statusText: res.statusText,
      kaomoji: res.kaomoji,
      updatedAt: now,
    });

    const isHighlight = action?.tier === 'romance' || action?.tier === 'nsfw';
    store.appendFaceToFaceInteraction(
      char.id,
      [
        {
          id: userTurnId,
          sender: 'user',
          text: userLabelText,
          actionLabel: action?.label,
          tier: action?.tier,
          createdAt: now - 1,
        },
        {
          id: charTurnId,
          sender: 'character',
          text: res.replyText,
          actionLabel: action?.label,
          tier: action?.tier,
          kaomoji: res.kaomoji,
          createdAt: now,
        },
      ],
      res.distilledSummary,
      {
        locationLabel,
        kaomoji: res.kaomoji,
        isHighlight,
        highlightTitle: action ? `面对面·${action.label}` : '小岛面对面互动',
      }
    );

    // 若已开启 20+ NSFW 权限且处于手动开启的备孕状态，亲密行为后按概率触发受孕/收养
    const fam = store.getPairFamilyState(char.id);
    if (
      action?.tier === 'nsfw' &&
      shouldConceiveFromIntimateAction({
        policy: activePolicy.value,
        familyState: fam,
        pairChildCount: activePairChildren.value.length,
      })
    ) {
      const started = store.startPregnancyOrAdoption(char.id);
      if (started.ok) {
        showNotice(`♡ ${started.message}`);
        return;
      }
    }

    showNotice('已记录面对面互动，并仅通过记忆库同步互通');
  } finally {
    isSendingF2F.value = false;
  }
}

function handleToggleTrying() {
  if (!activeGuestCharacter.value || !activeFamilyState.value) return;
  const currentlyTrying = activeFamilyState.value.contraceptionStatus === 'trying';
  const res = store.toggleTryingToConceive(activeGuestCharacter.value.id, !currentlyTrying);
  showNotice(res.message);
}

function handleCheckup() {
  if (!activeGuestCharacter.value) return;
  const res = store.triggerPrenatalCheckup(activeGuestCharacter.value.id);
  showNotice(res.message);
}

function handleAdvancePregnancyStage() {
  if (!activeGuestCharacter.value) return;
  const res = store.advancePregnancyOrAdoptionStage(activeGuestCharacter.value.id);
  showNotice(res.message);
}

function handleMoveToZone(charId: string, zoneId: IslandZoneId) {
  const cur = store.islandCharacterStates.value[charId];
  if (!cur) return;
  const policy = store.resolveEffectiveBehaviorPolicy(charId);
  const next = createMoveToZoneState(
    cur,
    zoneId,
    props.weather,
    props.timeOfDay,
    props.season,
    props.groundHeightAt,
    policy
  );
  store.setIslandCharacterState(charId, next);
  const locationLabel = getCharacterLocationLabel(next);
  store.recordIslandEventToMemoryAndChat({
    characterId: charId,
    eventType: 'activity',
    locationLabel,
    statusText: next.statusText,
    kaomoji: next.kaomoji,
    userName: userDisplayName.value,
    immediate: true,
  });
  showNotice(`已前往「${locationLabel}」（已记入记忆库）`);
}

function handleMoveToInteriorRoom(charId: string, roomId: IslandInteriorRoomId) {
  const cur = store.islandCharacterStates.value[charId];
  if (!cur) return;
  const policy = store.resolveEffectiveBehaviorPolicy(charId);
  const next = createMoveToInteriorRoomState(cur, roomId, props.weather, props.timeOfDay, policy);
  store.setIslandCharacterState(charId, next);
  const locationLabel = getCharacterLocationLabel(next);
  store.recordIslandEventToMemoryAndChat({
    characterId: charId,
    eventType: 'activity',
    locationLabel,
    statusText: next.statusText,
    kaomoji: next.kaomoji,
    userName: userDisplayName.value,
    immediate: true,
  });
  showNotice(`已进入「${locationLabel}」（已记入记忆库）`);
}

function handleRefreshLocal(charId: string) {
  const cur = store.islandCharacterStates.value[charId];
  if (!cur) return;
  const policy = store.resolveEffectiveBehaviorPolicy(charId);
  let next: IslandCharacterState;
  if (cur.locationArea === 'interior') {
    const roomId = cur.interiorRoomId ?? 'living';
    const act = pickActivityForInteriorRoom(roomId, props.weather, props.timeOfDay, policy);
    next = {
      ...cur,
      statusText: act.text,
      kaomoji: act.kaomoji,
      giftMoodUntil: undefined,
      updatedAt: Date.now(),
    };
  } else {
    const pt = pickPointInZone(cur.zoneId, props.groundHeightAt);
    const act = pickActivityForZone(cur.zoneId, props.weather, props.timeOfDay, props.season, policy);
    next = {
      ...cur,
      targetX: pt.x,
      targetZ: pt.z,
      statusText: act.text,
      kaomoji: act.kaomoji,
      giftMoodUntil: undefined,
      updatedAt: Date.now(),
    };
  }
  store.setIslandCharacterState(charId, next);
  store.recordIslandEventToMemoryAndChat({
    characterId: charId,
    eventType: 'activity',
    locationLabel: getCharacterLocationLabel(next),
    statusText: next.statusText,
    kaomoji: next.kaomoji,
    userName: userDisplayName.value,
    immediate: true,
  });
  showNotice('已切换动作并同步记忆库');
}

async function handleRefreshAi(char: CharacterProfile) {
  const cur = store.islandCharacterStates.value[char.id];
  if (!cur || isRefreshingAiStatus.value) return;
  isRefreshingAiStatus.value = true;
  try {
    const res = await generateIslandStatusWithAi({
      character: char,
      state: cur,
      season: props.season,
      timeOfDay: props.timeOfDay,
      weather: props.weather,
      userName: userDisplayName.value,
      settings: store.aiSettings.value,
      profile: store.activeChatApiProfile.value,
      behaviorPolicy: store.resolveEffectiveBehaviorPolicy(char.id),
    });
    if (res.ok) {
      const next: IslandCharacterState = {
        ...cur,
        statusText: res.statusText,
        kaomoji: res.kaomoji,
        updatedAt: Date.now(),
      };
      store.setIslandCharacterState(char.id, next);
      store.recordIslandEventToMemoryAndChat({
        characterId: char.id,
        eventType: 'activity',
        locationLabel: getCharacterLocationLabel(next),
        statusText: next.statusText,
        kaomoji: next.kaomoji,
        userName: userDisplayName.value,
        immediate: true,
      });
      showNotice('已生成 AI 动态并同步记忆库');
    } else {
      handleRefreshLocal(char.id);
      showNotice('未配置聊天 API，已本地切换动作');
    }
  } finally {
    isRefreshingAiStatus.value = false;
  }
}

function handleSendGift(charId: string, giftLabel: string, kaomoji?: string) {
  const cleanGift = giftLabel.trim();
  if (!cleanGift) return;
  const cur = store.islandCharacterStates.value[charId];
  if (!cur) return;
  const next = createGiftReactionIslandState(cur, userDisplayName.value, cleanGift, kaomoji);
  store.setIslandCharacterState(charId, next);
  store.recordIslandEventToMemoryAndChat({
    characterId: charId,
    eventType: 'gift',
    locationLabel: getCharacterLocationLabel(next),
    statusText: next.statusText,
    kaomoji: next.kaomoji,
    giftName: cleanGift,
    userName: userDisplayName.value,
    syncToChat: true,
    immediate: true,
  });
  customGiftInput.value = '';
  showNotice(`已送出「${cleanGift}」，同步至记忆库并收入私人博物馆`);
}

function handleShareActivityToChat(charId: string) {
  const cur = store.islandCharacterStates.value[charId];
  if (!cur) return;
  store.recordIslandEventToMemoryAndChat({
    characterId: charId,
    eventType: 'activity',
    locationLabel: getCharacterLocationLabel(cur),
    statusText: cur.statusText,
    kaomoji: cur.kaomoji,
    userName: userDisplayName.value,
    syncToChat: true,
    immediate: true,
  });
  showNotice('已把当前动态同步到聊天与记忆库');
}

function getCharPolicyBadgeText(charId: string): string {
  const policy = store.resolveEffectiveBehaviorPolicy(charId);
  const override = store.characterBehaviorOverrides.value[charId];
  const scopeTag = override && !override.useGlobalDefault ? '独立' : '全局';
  if (!policy.adultConfirmed20Plus) return `${scopeTag} · 日常安全`;
  if (policy.allowNsfw) return `${scopeTag} · 20+ NSFW`;
  if (policy.allowRomance) return `${scopeTag} · 20+ 恋爱`;
  return `${scopeTag} · 日常安全`;
}

function getTierTag(tier: IslandBehaviorActionItem['tier']): string {
  if (tier === 'nsfw') return '20+ NSFW';
  if (tier === 'romance') return '恋爱';
  return '日常';
}

function handleOpenPolicyForChar(charId?: string) {
  emit('update:showManager', false);
  emit('update:activeCharacterId', null);
  emit('openPolicy', charId);
}

function handleFocusCharacter(charId: string) {
  emit('update:showManager', false);
  emit('update:activeCharacterId', null);
  emit('focusCharacter', charId);
}

function handleOpenChild(childId: string) {
  emit('update:activeCharacterId', null);
  emit('openChild', childId);
}
</script>

<template>
  <!-- Island Guest Manager Modal (Select up to 3 characters from Contacts) -->
  <div
    v-if="showManager"
    class="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-4"
    @pointerdown.stop
    @click.self="emit('update:showManager', false)"
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-label="管理在岛角色"
      class="flex max-h-[78%] w-full max-w-[344px] flex-col overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#EAE6DC] p-4 shadow-2xl"
    >
      <div class="flex shrink-0 items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold text-[#2A2E33]">
            接入小岛角色 ({{ guestCharacters.length }}/3)
          </h3>
          <p class="mt-0.5 text-[11px] text-[#5B564D]">
            从通讯录挑选最多 3 位角色上岛，室外与别墅室内自由活动
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="打开行为权限与动作白名单"
            class="inline-flex h-9 items-center gap-1 rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[11px] font-medium text-[#2A2E33] hover:bg-white"
            @click="handleOpenPolicyForChar()"
          >
            <ShieldCheck class="h-3.5 w-3.5 text-[#4B6277]" />
            <span>权限</span>
          </button>
          <button
            type="button"
            aria-label="关闭"
            class="flex h-9 w-9 items-center justify-center rounded-lg text-[#5B564D] hover:bg-black/5"
            @click="emit('update:showManager', false)"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>

      <p
        v-if="guestErrorNotice"
        class="mt-2 shrink-0 rounded-xl bg-[#FAF0EE] px-2.5 py-1.5 text-[11px] text-[#A44A42]"
      >
        {{ guestErrorNotice }}
      </p>

      <div class="mt-3 flex-1 space-y-2 overflow-y-auto pr-0.5">
        <div
          v-if="store.characters.value.length === 0"
          class="rounded-xl border border-dashed border-[#CFC8B9] bg-[#F4F1EA] p-4 text-center text-xs text-[#5B564D]"
        >
          还没有创建角色，请先前往桌面「通讯录」创建角色后即可挑选上岛玩耍
        </div>

        <div
          v-for="char in store.characters.value"
          :key="char.id"
          class="flex items-center justify-between gap-2 rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-2.5"
        >
          <div class="flex min-w-0 flex-1 items-center gap-2.5">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#4B6277]/30 bg-[#EAEFF4] text-xs font-bold text-[#4B6277]">
              <img
                v-if="char.avatar && !avatarErrorMap[char.id]"
                :src="char.avatar"
                :alt="char.name"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover"
                @error="avatarErrorMap[char.id] = true"
              />
              <span v-else>{{ char.name.slice(0, 1) || '?' }}</span>
            </div>

            <div class="min-w-0 flex-1">
              <p class="truncate text-xs font-semibold text-[#2A2E33]">{{ char.name }}</p>
              <p
                v-if="store.islandGuestIds.value.includes(char.id) && store.islandCharacterStates.value[char.id]"
                class="truncate text-[11px] text-[#5B564D]"
              >
                {{ getCharacterLocationLabel(store.islandCharacterStates.value[char.id]) }} · {{ store.islandCharacterStates.value[char.id].statusText }}
              </p>
              <p v-else class="truncate text-[11px] text-[#7A7469]">
                {{ char.relationToUser || char.personality || '待挑选上岛' }}
              </p>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <button
              v-if="store.islandGuestIds.value.includes(char.id)"
              type="button"
              aria-label="定位查看"
              class="flex h-9 w-9 items-center justify-center rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] text-[#2A2E33] hover:bg-white"
              @click="handleFocusCharacter(char.id)"
            >
              <MapPin class="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              class="min-h-[36px] rounded-xl px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors"
              :class="
                store.islandGuestIds.value.includes(char.id)
                  ? 'border border-[#CFC8B9] bg-[#F4F1EA] text-[#8C453E]'
                  : 'bg-[#2A2E33] text-[#FFE5BA]'
              "
              @click="handleToggleGuest(char.id)"
            >
              {{ store.islandGuestIds.value.includes(char.id) ? '离开' : '上岛' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Clicked Character Face-to-Face Interaction, Family/Pregnancy, Zone/Room Teleport & Gift Modal -->
  <div
    v-if="activeGuestCharacter && activeGuestState"
    class="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-2.5"
    @pointerdown.stop
    @click.self="emit('update:activeCharacterId', null)"
  >
    <div
      role="dialog"
      aria-modal="true"
      :aria-label="`${activeGuestCharacter.name} 在小岛`"
      class="flex h-[93%] max-h-[95%] w-full max-w-[392px] flex-col overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#EAE6DC] p-3 shadow-2xl"
    >
      <div class="flex shrink-0 items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#FCFBF8] bg-[#EAEFF4] text-xs font-bold text-[#4B6277] shadow-sm">
            <img
              v-if="activeGuestCharacter.avatar && !avatarErrorMap[activeGuestCharacter.id]"
              :src="activeGuestCharacter.avatar"
              :alt="activeGuestCharacter.name"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="avatarErrorMap[activeGuestCharacter.id] = true"
            />
            <span v-else>{{ activeGuestCharacter.name.slice(0, 1) || '?' }}</span>
          </div>

          <div class="min-w-0">
            <h3 class="truncate text-sm font-semibold text-[#2A2E33]">
              {{ activeGuestCharacter.name }}
            </h3>
            <p class="truncate text-[10.5px] text-[#5B564D]">
              {{ getCharacterLocationLabel(activeGuestState) }}
            </p>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            class="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[10.5px] font-medium text-[#2A2E33] hover:bg-white"
            @click="showCharMetaPanel = !showCharMetaPanel"
          >
            <span>{{ showCharMetaPanel ? '收起信息' : '状态与权限' }}</span>
            <ChevronUp v-if="showCharMetaPanel" class="h-3.5 w-3.5" />
            <ChevronDown v-else class="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            aria-label="关闭"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5B564D] hover:bg-black/5"
            @click="emit('update:activeCharacterId', null)"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>

      <!-- Collapsible Status & Permission Strip + Compact Tab Switcher -->
      <div class="mt-2 shrink-0 space-y-1.5">
        <div v-if="showCharMetaPanel" class="space-y-1.5">
          <div class="rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] px-3 py-2 text-xs text-[#2A2E33]">
            <span class="font-medium">{{ activeGuestState.statusText }}</span>
            <span v-if="activeGuestState.kaomoji" class="ml-1 text-[#536D88]">{{ activeGuestState.kaomoji }}</span>
          </div>

          <button
            type="button"
            class="flex min-h-[32px] w-full items-center justify-between gap-2 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-2.5 text-left transition-colors hover:bg-white"
            @click="handleOpenPolicyForChar(activeGuestCharacter.id)"
          >
            <span class="flex items-center gap-1.5 text-[11px] font-medium text-[#2A2E33]">
              <ShieldCheck class="h-3.5 w-3.5 text-[#4B6277]" />
              <span>行为权限：{{ getCharPolicyBadgeText(activeGuestCharacter.id) }}</span>
            </span>
            <span class="text-[10px] text-[#5B564D]">调整 ›</span>
          </button>
        </div>

        <div
          v-if="guestActionNotice"
          class="rounded-xl bg-[#E6EDF3] px-2.5 py-1.5 text-[11px] font-medium text-[#2A2E33]"
        >
          {{ guestActionNotice }}
        </div>

        <div class="grid grid-cols-3 gap-1 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] p-1 text-[11px]">
          <button
            type="button"
            class="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg font-medium transition-colors"
            :class="cardTab === 'f2f' ? 'bg-[#2A2E33] text-[#FFE5BA]' : 'text-[#5B564D]'"
            @click="cardTab = 'f2f'"
          >
            <MessageSquareHeart class="h-3.5 w-3.5" />
            <span>面对面</span>
          </button>
          <button
            type="button"
            class="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg font-medium transition-colors"
            :class="cardTab === 'family' ? 'bg-[#2A2E33] text-[#FFE5BA]' : 'text-[#5B564D]'"
            @click="cardTab = 'family'"
          >
            <HeartHandshake class="h-3.5 w-3.5" />
            <span>备孕与家</span>
          </button>
          <button
            type="button"
            class="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg font-medium transition-colors"
            :class="cardTab === 'arrange' ? 'bg-[#2A2E33] text-[#FFE5BA]' : 'text-[#5B564D]'"
            @click="cardTab = 'arrange'"
          >
            <Gift class="h-3.5 w-3.5" />
            <span>安排送礼</span>
          </button>
        </div>
      </div>

      <!-- TAB 1: Expanded Face-to-Face Interaction (Always Scrolls to Latest) -->
      <div v-if="cardTab === 'f2f'" class="mt-2 flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        <!-- Face-to-Face Message Stream -->
        <div
          ref="f2fStreamRef"
          class="min-h-[160px] flex-1 space-y-2.5 overflow-y-auto rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-3"
        >
          <p
            v-if="activeFaceToFaceTurns.length === 0"
            class="py-6 text-center text-[11px] leading-relaxed text-[#7A7469]"
          >
            直接点击下方行动卡或自由输入，与{{ activeGuestCharacter.name }}在「{{ getCharacterLocationLabel(activeGuestState) }}」面对面互动。<br />
            对话留存本卡片，自动写入记忆库与线上/线下互通。
          </p>

          <div
            v-for="turn in activeFaceToFaceTurns"
            :key="turn.id"
            class="flex flex-col"
            :class="turn.sender === 'user' ? 'items-end' : 'items-start'"
          >
            <div
              class="max-w-[90%] rounded-xl px-3 py-2 text-[12px] leading-relaxed"
              :class="
                turn.sender === 'user'
                  ? 'bg-[#2A2E33] text-[#FFE5BA]'
                  : 'border border-[#DCD5C7] bg-[#F4F1EA] text-[#2A2E33]'
              "
            >
              <span
                v-if="turn.actionLabel"
                class="mr-1 inline-block rounded px-1 py-0.5 text-[9.5px] font-semibold"
                :class="
                  turn.tier === 'nsfw'
                    ? 'bg-[#8C453E] text-white'
                    : turn.tier === 'romance'
                      ? 'bg-[#C47C8E] text-white'
                      : 'bg-black/10 text-inherit'
                "
              >
                {{ turn.actionLabel }}
              </span>
              <span class="whitespace-pre-wrap break-words">{{ turn.text }}</span>
            </div>
          </div>
        </div>

        <!-- Collapsible Action Cards Drawer -->
        <div class="shrink-0 space-y-1.5">
          <button
            type="button"
            class="flex min-h-[28px] w-full items-center justify-between gap-2 rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] px-2.5 text-[10.5px] font-medium text-[#5B564D] hover:bg-white"
            @click="
              showActionCardsPanel = !showActionCardsPanel;
              scrollToLatestF2F();
            "
          >
            <span>行动卡（已解锁 {{ permittedActionCards.length }} 项）</span>
            <span class="flex items-center gap-1">
              <span
                v-if="activeFamilyState?.contraceptionStatus === 'trying' && activePolicy.adultConfirmed20Plus && activePolicy.allowNsfw"
                class="font-medium text-[#A44A42]"
              >
                备孕中
              </span>
              <ChevronUp v-if="showActionCardsPanel" class="h-3.5 w-3.5" />
              <ChevronDown v-else class="h-3.5 w-3.5" />
            </span>
          </button>

          <div
            v-if="showActionCardsPanel"
            class="flex max-h-[86px] flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[#CFC8B9] bg-[#F4F1EA]/70 p-2"
          >
            <button
              v-for="act in permittedActionCards"
              :key="act.id"
              type="button"
              :disabled="isSendingF2F"
              class="inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-50"
              :class="
                act.tier === 'nsfw'
                  ? 'border-[#D49797] bg-[#FBF0F0] text-[#8C3737] hover:bg-[#F7E0E0]'
                  : act.tier === 'romance'
                    ? 'border-[#DFB8C7] bg-[#FDF3F7] text-[#8A4460] hover:bg-[#F9E6EE]'
                    : 'border-[#CFC8B9] bg-[#F4F1EA] text-[#2A2E33] hover:bg-white'
              "
              :title="act.note"
              @click="handleSendFaceToFace(act)"
            >
              <span class="opacity-70 text-[9.5px]">{{ getTierTag(act.tier) }}</span>
              <span>{{ act.label }}</span>
            </button>
          </div>
        </div>

        <!-- Free Text Input -->
        <div class="flex shrink-0 gap-1.5">
          <input
            v-model="f2fInput"
            type="text"
            :placeholder="`对「${activeGuestCharacter.name}」说点什么或描述你的动作...`"
            class="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] px-2.5 text-xs text-[#2A2E33] placeholder:text-[#7A7469] focus:outline-none"
            @keyup.enter="handleSendFaceToFace()"
          />
          <button
            type="button"
            :disabled="isSendingF2F || !f2fInput.trim()"
            class="min-h-[38px] shrink-0 rounded-xl bg-[#2A2E33] px-3 text-xs font-medium text-[#FFE5BA] disabled:opacity-40"
            @click="handleSendFaceToFace()"
          >
            {{ isSendingF2F ? '回应中' : '发送' }}
          </button>
        </div>
      </div>

      <!-- TAB 2: Contraception / Trying / BG Pregnancy vs Adoption / Children -->
      <div
        v-else-if="cardTab === 'family' && activeFamilyState"
        class="mt-2.5 flex-1 space-y-2.5 overflow-y-auto pr-0.5"
      >
        <div class="rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-[11px] font-medium text-[#5B564D]">当前避孕 / 备孕状态</p>
              <p class="mt-0.5 text-[13px] font-semibold text-[#2A2E33]">
                {{ getContraceptionStatusLabel(activeFamilyState) }}
              </p>
            </div>
            <span class="rounded-lg bg-[#EAE6DC] px-2 py-1 text-[10px] font-medium text-[#5B564D]">
              {{ activeFamilyState.conceptionMode === 'bg_pregnancy' ? 'BG 孕育路线' : '收养流程路线' }}
            </span>
          </div>

          <p class="text-[11px] leading-relaxed text-[#5B564D]">
            <template v-if="activeFamilyState.conceptionMode === 'bg_pregnancy'">
              检测到双方为异性，开启备孕并在 20+ NSFW 互动后有概率自然怀孕（支持孕期反应与陪产检）。
            </template>
            <template v-else>
              未填完整二元性别或同性伴侣默认走「收养流程」，开启后在亲密互动下进入申请与迎娃阶段。
            </template>
          </p>

          <button
            v-if="
              activeFamilyState.contraceptionStatus === 'contraception' ||
              activeFamilyState.contraceptionStatus === 'trying'
            "
            type="button"
            class="min-h-[38px] w-full rounded-xl px-3 text-xs font-medium transition-colors"
            :class="
              activeFamilyState.contraceptionStatus === 'trying'
                ? 'border border-[#CFC8B9] bg-[#F4F1EA] text-[#8C453E]'
                : 'bg-[#2A2E33] text-[#FFE5BA]'
            "
            @click="handleToggleTrying"
          >
            {{
              activeFamilyState.contraceptionStatus === 'trying'
                ? '恢复安全避孕模式'
                : activeFamilyState.conceptionMode === 'bg_pregnancy'
                  ? '开启备孕（迎接新生命）'
                  : '开启收养意向（迎接宝宝）'
            }}
          </button>

          <!-- Pregnancy / Adoption Progress Controls -->
          <div
            v-else
            class="space-y-2 rounded-xl border border-[#DFC7BF] bg-[#FDF7F5] p-2.5"
          >
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-semibold text-[#7E3E3E]">
                {{ getPregnancyStageLabel(activeFamilyState.stage, activeFamilyState.conceptionMode) }}
              </span>
              <span class="tabular-nums text-[#7E3E3E]">
                进度 {{ activeFamilyState.stageProgress }}% · 已互动 {{ activeFamilyState.checkupCount }} 次
              </span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-[#EAD8D2]">
              <div
                class="h-full rounded-full bg-[#B96A6A] transition-all"
                :style="{ width: `${Math.min(100, Math.max(8, activeFamilyState.stageProgress))}%` }"
              />
            </div>
            <p
              v-if="activeFamilyState.lastReactionText"
              class="text-[11px] leading-relaxed text-[#5B4542]"
            >
              {{ activeFamilyState.lastReactionText }}
            </p>
            <div class="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                class="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#D8B9B2] bg-white px-2 text-[11px] font-medium text-[#7E3E3E] hover:bg-[#FAF0EE]"
                @click="handleCheckup"
              >
                <Stethoscope class="h-3.5 w-3.5" />
                <span>{{ activeFamilyState.conceptionMode === 'bg_pregnancy' ? '陪产检安抚' : '收养筹备' }}</span>
              </button>
              <button
                type="button"
                class="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-[#2A2E33] px-2 text-[11px] font-medium text-[#FFE5BA]"
                @click="handleAdvancePregnancyStage"
              >
                <FastForward class="h-3.5 w-3.5" />
                <span>手动推进到下一阶段</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Pair Children List (Max 2) -->
        <div class="rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-3 space-y-2">
          <div class="flex items-center justify-between text-[11px] font-medium text-[#5B564D]">
            <span class="flex items-center gap-1">
              <Baby class="h-3.5 w-3.5 text-[#4B6277]" />
              <span>你与{{ activeGuestCharacter.name }}的宝宝</span>
            </span>
            <span class="tabular-nums">{{ activePairChildren.length }}/2</span>
          </div>

          <p
            v-if="activePairChildren.length === 0"
            class="py-2 text-center text-[11px] text-[#7A7469]"
          >
            还没有共同养育的宝宝；开启备孕并在 20+ 亲密互动触发后可孕育或收养（最多 2 个）。
          </p>

          <button
            v-for="kid in activePairChildren"
            :key="kid.id"
            type="button"
            class="flex w-full items-center justify-between gap-2.5 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] p-2 text-left transition-colors hover:bg-white"
            @click="handleOpenChild(kid.id)"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <img
                :src="kid.avatar"
                :alt="kid.name"
                referrerPolicy="no-referrer"
                class="h-10 w-10 shrink-0 rounded-full border border-white object-cover"
              />
              <div class="min-w-0">
                <p class="truncate text-xs font-semibold text-[#2A2E33]">
                  {{ kid.name }} · {{ getChildStageLabel(kid.stage) }}
                </p>
                <p class="truncate text-[10.5px] text-[#5B564D]">
                  {{ kid.statusText }}
                </p>
              </div>
            </div>
            <span class="shrink-0 text-[11px] font-medium text-[#4B6277]">
              照料 ›
            </span>
          </button>
        </div>
      </div>

      <!-- TAB 3: Move Zone / Room + Refresh + Send Gift -->
      <div v-else class="mt-2.5 flex-1 space-y-3 overflow-y-auto pr-0.5">
        <div class="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            class="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[11px] font-medium text-[#2A2E33] whitespace-nowrap hover:bg-white"
            @click="handleRefreshLocal(activeGuestCharacter.id)"
          >
            <RefreshCw class="h-3.5 w-3.5 shrink-0" />
            <span>换个动作</span>
          </button>
          <button
            type="button"
            :disabled="isRefreshingAiStatus"
            class="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[11px] font-medium text-[#2A2E33] whitespace-nowrap hover:bg-white disabled:opacity-50"
            @click="handleRefreshAi(activeGuestCharacter)"
          >
            <Sparkles class="h-3.5 w-3.5 shrink-0 text-[#8C6D3F]" />
            <span>{{ isRefreshingAiStatus ? '生成中' : 'AI 动态' }}</span>
          </button>
          <button
            type="button"
            class="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-2 text-[11px] font-medium text-[#2A2E33] whitespace-nowrap hover:bg-white"
            @click="handleShareActivityToChat(activeGuestCharacter.id)"
          >
            <Send class="h-3.5 w-3.5 shrink-0 text-[#4B6277]" />
            <span>发到聊天</span>
          </button>
        </div>

        <!-- Move to Zone (Exterior) or Villa Room (Interior) -->
        <div>
          <div class="mb-1.5 flex items-center justify-between gap-2">
            <p class="text-[11px] font-medium text-[#5B564D]">安排 TA 去别处玩</p>
            <div class="flex rounded-lg border border-[#CFC8B9] bg-[#F4F1EA] p-0.5 text-[11px]">
              <button
                type="button"
                class="rounded-md px-2 py-0.5 font-medium transition-colors"
                :class="moveAreaTab === 'exterior' ? 'bg-[#2A2E33] text-[#FFE5BA]' : 'text-[#5B564D]'"
                @click="moveAreaTab = 'exterior'"
              >
                室外区域
              </button>
              <button
                type="button"
                class="rounded-md px-2 py-0.5 font-medium transition-colors"
                :class="moveAreaTab === 'interior' ? 'bg-[#2A2E33] text-[#FFE5BA]' : 'text-[#5B564D]'"
                @click="moveAreaTab = 'interior'"
              >
                别墅室内
              </button>
            </div>
          </div>

          <div v-if="moveAreaTab === 'exterior'" class="grid grid-cols-3 gap-1.5">
            <button
              v-for="z in ISLAND_ZONES"
              :key="z.id"
              type="button"
              class="min-h-[34px] rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors"
              :class="
                activeGuestState.locationArea !== 'interior' && activeGuestState.zoneId === z.id
                  ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                  : 'border-[#CFC8B9] bg-[#F4F1EA] text-[#3B3832] hover:bg-white'
              "
              @click="handleMoveToZone(activeGuestCharacter.id, z.id)"
            >
              {{ z.label }}
            </button>
          </div>

          <div v-else class="grid grid-cols-4 gap-1.5">
            <button
              v-for="r in ISLAND_INTERIOR_ROOMS"
              :key="r.id"
              type="button"
              class="min-h-[34px] rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors"
              :class="
                activeGuestState.locationArea === 'interior' && activeGuestState.interiorRoomId === r.id
                  ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                  : 'border-[#CFC8B9] bg-[#F4F1EA] text-[#3B3832] hover:bg-white'
              "
              @click="handleMoveToInteriorRoom(activeGuestCharacter.id, r.id)"
            >
              {{ r.label }}
            </button>
          </div>
        </div>

        <!-- Send Gift Section (Syncs to Chat & Memory Bank & Private Museum) -->
        <div class="space-y-2 border-t border-[#CFC8B9] pt-2.5">
          <div class="flex items-center justify-between gap-1 text-[11px] font-medium text-[#5B564D]">
            <span class="flex items-center gap-1">
              <Gift class="h-3.5 w-3.5 text-[#8C6D3F]" />
              <span>送给 TA 一份小礼物</span>
            </span>
            <span class="text-[10px] text-[#7A7469]">入记忆库与博物馆</span>
          </div>

          <div class="grid grid-cols-2 gap-1.5">
            <button
              v-for="g in ISLAND_QUICK_GIFTS"
              :key="g.id"
              type="button"
              class="min-h-[34px] rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] px-2 text-[11px] font-medium text-[#2A2E33] hover:bg-white"
              @click="handleSendGift(activeGuestCharacter.id, g.label, g.kaomoji)"
            >
              {{ g.label }}
            </button>
          </div>

          <div class="flex gap-1.5">
            <input
              v-model="customGiftInput"
              type="text"
              placeholder="或输入自定义礼物名称..."
              class="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] px-2.5 text-xs text-[#2A2E33] placeholder:text-[#7A7469] focus:outline-none"
              @keyup.enter="handleSendGift(activeGuestCharacter.id, customGiftInput)"
            />
            <button
              type="button"
              :disabled="!customGiftInput.trim()"
              class="min-h-[38px] shrink-0 rounded-xl bg-[#2A2E33] px-3 text-xs font-medium text-[#FFE5BA] disabled:opacity-40"
              @click="handleSendGift(activeGuestCharacter.id, customGiftInput)"
            >
              送出
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
