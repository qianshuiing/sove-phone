<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  ArrowLeftRight,
  Baby,
  Bell,
  BellOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FastForward,
  Image as ImageIcon,
  ImagePlus,
  Languages,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Undo2,
  User,
  Users,
  VenetianMask,
  Wallet,
  X,
} from 'lucide-vue-next';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import StoryMixedContent from '../components/StoryMixedContent.vue';
import VariableInspectorModal from '../components/VariableInspectorModal.vue';
import { useAppStore } from '../composables/useAppStore';
import type { CharacterProfile, ChatMessage, IslandChildProfile } from '../types/models';
import {
  buildChatCompletionMessages,
  requestAiChatReply,
  requestMessageTranslation,
  splitBurstVariants,
} from '../utils/chatPromptEngine';
import { requestProactiveCharacterTopicMessage } from '../utils/proactiveChatEngine';
import {
  getChildCareReaction,
  getChildStageLabel,
} from '../utils/islandFamilyEngine';
import {
  generateImageViaApi,
  synthesizeSpeechViaApi,
} from '../utils/mediaApiEngine';
import {
  applyRegexScripts,
  buildMacroContext,
  evaluateStMacros,
  formatDisplayContentWithRegex,
  mergeRegexScripts,
} from '../utils/sillyTavernEngine';
import {
  isSafeMediaUrl,
  resolveChatVisual,
  scopeChatCss,
} from '../utils/themeCssEngine';
import {
  containsRichHtmlCard,
  type InteractiveBridgeCommand,
} from '../utils/interactiveSandboxEngine';
import { getEffectiveNow } from '../utils/timeEngine';
import { formatVarValue } from '../utils/variableEngine';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  worldBooks,
  characters,
  singleChats,
  groupChats,
  storyChats,
  memoryArchives,
  activeArchiveByChar,
  aiSettings,
  activeChatApiProfile,
  imageApiSettings,
  voiceApiSettings,
  activePreset,
  stickers,
  timeSettings,
  userMasks,
  globalMask,
  globalRegexRules,
  tavernSettings,
  updateTavernSettings,
  ensureActiveArchive,
  summarizeSingleChatForCharacter,
  summarizeGroupChatForMembers,
  appendSingleRichMessage,
  createGroupChat,
  deleteGroupChat,
  appendGroupRichMessage,
  updateChatMessage,
  deleteChatMessage,
  recallChatMessageFrom,
  addMessageRegeneratedVariant,
  switchMessageVariant,
  addSticker,
  deleteSticker,
  chatThemes,
  getRoomChatThemeId,
  getRoomChatTheme,
  setRoomChatTheme,
  getCharacterBoundMaskId,
  setCharacterBoundMask,
  resolveEffectiveBehaviorPolicy,
  resolveCharacterEffectiveMask,
  getGroupBoundMaskId,
  setGroupBoundMask,
  resolveGroupEffectiveMask,
  getEffectiveQuickRepliesForCharacter,
  recordTokenUsage,
  islandChildren,
  islandChildChats,
  getPairFamilyState,
  getChildrenForCharacter,
  appendChildChatMessage,
  characterRelations,
  proactiveUnreadByChar,
  pendingOpenSingleChatId,
  lastChatActivityRealAtByChar,
  isChatAiBusy,
  setActiveSingleChatRoomId,
  consumePendingOpenSingleChat,
  consumePendingSingleChatPrefill,
  recordProactiveDelivery,
  characterVariableStates,
  resolveCharacterVarValues,
  applyAiVariableUpdates,
} = useAppStore();

const chatTab = ref<'single' | 'group'>('single');
const activeSingleId = ref<string | null>(null);
const activeGroupId = ref<string | null>(null);
const activeChildChatId = ref<string | null>(null);
const creatingGroup = ref(false);
const newGroupName = ref('');
const selectedMemberIds = ref<string[]>([]);
const draftMessage = ref('');
const avatarErrorMap = ref<Record<string, boolean>>({});
const stickerErrorMap = ref<Record<string, boolean>>({});
const imageErrorMap = ref<Record<string, boolean>>({});
const isSummarizing = ref(false);
const isReplying = ref(false);
const isTypingDelivering = ref(false);
const typingSpeakerName = ref('');
const pendingDeliveryRemaining = ref(0);
const isGeneratingImage = ref(false);
const summaryBanner = ref('');
const replyError = ref('');

let burstTimer: ReturnType<typeof setTimeout> | null = null;
let deliveryEpoch = 0;
let currentFlushDelivery: (() => void) | null = null;

const messageListRef = ref<HTMLElement | null>(null);
const showPlusTray = ref(false);
const showMaskPicker = ref(false);
const showRoomSheet = ref(false);
const showVariableInspector = ref(false);
const showProactiveSettingsSheet = ref(false);
const chatListSearch = ref('');
const selectedMessageId = ref<string | null>(null);
const confirmingRecallId = ref<string | null>(null);
const translatingMessageId = ref<string | null>(null);
const copiedMessageId = ref<string | null>(null);

// Voice playback & TTS state
const playingVoiceId = ref<string | null>(null);
const synthesizingVoiceId = ref<string | null>(null);
const expandedVoiceTextMap = ref<Record<string, boolean>>({});
const voiceAudioCache = new Map<string, string>();
const selectedGreetingIndex = ref(0);
let activeAudioEl: HTMLAudioElement | null = null;
let voiceTimer: ReturnType<typeof setTimeout> | null = null;

// Composer sheets (Voice / Transfer / Sticker / Image / Group Speaker)
const activeComposer = ref<
  'voice' | 'transfer' | 'sticker' | 'image' | 'group_speaker' | null
>(null);
const voiceDraftText = ref('');
const voiceDraftDuration = ref(4);
const transferDraftAmount = ref('52.00');
const transferDraftNote = ref('');
const imageDraftPrompt = ref('');
const customStickerName = ref('');
const customStickerUrl = ref('');
const stickerFileInput = ref<HTMLInputElement | null>(null);

// Edit message overlay
const editingMessage = ref<ChatMessage | null>(null);
const editContent = ref('');
const editVoiceDuration = ref(4);
const editTransferAmount = ref('');
const editTransferNote = ref('');

const activeCharacter = computed(() =>
  characters.value.find((c) => c.id === activeSingleId.value) ?? null
);

const activeChatVarDefs = computed(() => activeCharacter.value?.variables ?? []);

const activeChatVarValues = computed(() => {
  void characterVariableStates.value;
  if (!activeCharacter.value) return {};
  return resolveCharacterVarValues(activeCharacter.value.id, 'chat');
});

const activeChatHudSummaries = computed(() =>
  activeChatVarDefs.value
    .filter((d) => d.showInStatusBar !== false)
    .map((d) => `${d.label} ${formatVarValue(d, activeChatVarValues.value[d.key])}`)
);

const activeGroup = computed(() =>
  groupChats.value.find((g) => g.id === activeGroupId.value) ?? null
);

const activeGroupMembers = computed<CharacterProfile[]>(() => {
  if (!activeGroup.value) return [];
  return activeGroup.value.memberIds
    .map((id) => characters.value.find((c) => c.id === id))
    .filter((c): c is CharacterProfile => Boolean(c));
});

const activeChild = computed<IslandChildProfile | null>(
  () => islandChildren.value.find((c) => c.id === activeChildChatId.value) ?? null
);

const enabledChatChildren = computed<IslandChildProfile[]>(() =>
  islandChildren.value.filter((c) => c.chatEnabled)
);

const familyGroupChildren = computed<IslandChildProfile[]>(() => {
  if (!activeGroup.value) return [];
  return islandChildren.value.filter(
    (c) => c.chatEnabled && activeGroup.value!.memberIds.includes(c.parentCharacterId)
  );
});

function buildSyntheticChildProfile(kid: IslandChildProfile): CharacterProfile {
  const stageLabel = getChildStageLabel(kid.stage);
  const toneGuide =
    kid.stage === 'infant'
      ? '你还是婴儿期的小宝宝，只能发出咿咿呀呀的叠词、笑声、软乎乎的短句与可爱拟声词。'
      : kid.stage === 'toddler'
        ? '你处于幼儿期（1~3岁），会用稚嫩的奶音短句、叠词叫爸爸/妈妈，喜欢撒娇和表达简单好奇。'
        : '你处于儿童期，活泼乖巧、口吻天真童趣，会和父母分享小岛上的趣事、画画或冒险想法。';
  return {
    id: kid.id,
    name: kid.name,
    avatar: kid.avatar,
    gender: kid.gender,
    age: stageLabel,
    relationToUser: `${kid.parentCharacterName}与用户的孩子`,
    appearance: kid.personalityNote || `${stageLabel}的小宝贝`,
    personality: `天真可爱、${kid.personalityNote || '乖巧活泼'}`,
    persona: `${toneGuide}你的另一位家长是「${kid.parentCharacterName}」。成长与性格特征：${kid.personalityNote}。请严格以孩子身份简短、纯真地回复，禁止出现成人向或成熟腔调。`,
    background: `在小岛与海景别墅中由家长和「${kid.parentCharacterName}」共同陪伴长大。`,
    worldBookIds: [],
    createdAt: kid.bornAt,
    updatedAt: kid.updatedAt,
  };
}

const activeCharacterArchiveName = computed(() => {
  if (!activeCharacter.value) return '';
  const list = memoryArchives.value[activeCharacter.value.id] ?? [];
  const activeId = activeArchiveByChar.value[activeCharacter.value.id];
  return list.find((a) => a.id === activeId)?.name ?? list[0]?.name ?? '默认存档';
});

const activeMessages = computed<ChatMessage[]>(() => {
  if (activeCharacter.value) {
    return singleChats.value[activeCharacter.value.id] ?? [];
  }
  if (activeChild.value) {
    return islandChildChats.value[activeChild.value.id] ?? [];
  }
  if (activeGroup.value) {
    return activeGroup.value.messages;
  }
  return [];
});

const lastCharacterMessage = computed<ChatMessage | null>(() => {
  for (let i = activeMessages.value.length - 1; i >= 0; i -= 1) {
    if (activeMessages.value[i].senderRole === 'character') {
      return activeMessages.value[i];
    }
  }
  return null;
});

const activeRoomKey = computed(() => {
  if (activeCharacter.value) return activeCharacter.value.id;
  if (activeChild.value) return `child_${activeChild.value.id}`;
  if (activeGroup.value) return `group_${activeGroup.value.id}`;
  return '';
});

const activeRoomTheme = computed(() =>
  activeRoomKey.value ? getRoomChatTheme(activeRoomKey.value) : null
);

const activeRoomThemeId = computed(() =>
  activeRoomKey.value ? getRoomChatThemeId(activeRoomKey.value) : ''
);

const activeRoomVisual = computed(() => resolveChatVisual(activeRoomTheme.value));

const activeRoomWallpaperUrl = computed(() => {
  const url = activeRoomVisual.value.wallpaperUrl;
  return isSafeMediaUrl(url) ? url : '';
});

const activeRoomScopedCss = computed(() => {
  if (!activeRoomTheme.value || !activeRoomTheme.value.css.trim()) return '';
  return scopeChatCss(activeRoomTheme.value.css, '#chat-room-stage');
});

const isManualTriggerMode = computed(
  () => tavernSettings.value.chatManualTriggerMode !== false
);

const pendingUserCount = computed(() => {
  const msgs = activeMessages.value;
  let count = 0;
  for (let i = msgs.length - 1; i >= 0; i -= 1) {
    if (msgs[i].senderRole === 'user') count += 1;
    else break;
  }
  return count;
});

function toggleManualTriggerMode(next?: boolean) {
  const target = typeof next === 'boolean' ? next : !isManualTriggerMode.value;
  updateTavernSettings({ chatManualTriggerMode: target });
}

interface ProactiveFrequencyOption {
  key: '2h' | '6h' | '24h' | 'off';
  label: string;
  enabled: boolean;
  minutes?: number;
}

const PROACTIVE_FREQUENCY_OPTIONS: ProactiveFrequencyOption[] = [
  { key: '2h', label: '2H', enabled: true, minutes: 120 },
  { key: '6h', label: '6H', enabled: true, minutes: 360 },
  { key: '24h', label: '24H', enabled: true, minutes: 1440 },
  { key: 'off', label: '不主动', enabled: false },
];

const PROACTIVE_MAX_OPTIONS = [1, 2, 3];

const isProactiveEnabled = computed(
  () => tavernSettings.value.proactiveChatEnabled !== false
);

const proactiveIntervalMinutes = computed(
  () => tavernSettings.value.proactiveChatIntervalMinutes ?? 120
);

const activeProactiveOptionKey = computed<'2h' | '6h' | '24h' | 'off'>(() => {
  if (!isProactiveEnabled.value) return 'off';
  const mins = proactiveIntervalMinutes.value;
  if (mins >= 1440) return '24h';
  if (mins >= 360) return '6h';
  return '2h';
});

const proactiveFrequencyStatusText = computed(() => {
  switch (activeProactiveOptionKey.value) {
    case '2h':
      return '每 2H';
    case '6h':
      return '每 6H';
    case '24h':
      return '每 24H';
    case 'off':
      return '不主动';
  }
});

const proactiveMaxConsecutive = computed(
  () => tavernSettings.value.proactiveChatMaxConsecutive ?? 1
);

function selectProactiveFrequency(opt: ProactiveFrequencyOption) {
  if (!opt.enabled) {
    updateTavernSettings({ proactiveChatEnabled: false });
    return;
  }
  updateTavernSettings({
    proactiveChatEnabled: true,
    proactiveChatIntervalMinutes: opt.minutes ?? 120,
  });
}

function setProactiveMaxConsecutive(maxCount: number) {
  updateTavernSettings({ proactiveChatMaxConsecutive: maxCount });
}

const activeBoundMaskId = computed(() => {
  if (activeCharacter.value) return getCharacterBoundMaskId(activeCharacter.value.id);
  if (activeGroup.value) return getGroupBoundMaskId(activeGroup.value.id);
  return '';
});

const activeUserMask = computed(() => {
  if (activeCharacter.value) return resolveCharacterEffectiveMask(activeCharacter.value.id);
  if (activeChild.value) return resolveCharacterEffectiveMask(activeChild.value.parentCharacterId);
  if (activeGroup.value) return resolveGroupEffectiveMask(activeGroup.value.id);
  return null;
});

const activeRoomSpeaker = computed<CharacterProfile | null>(
  () =>
    activeCharacter.value ??
    (activeChild.value ? buildSyntheticChildProfile(activeChild.value) : null) ??
    activeGroupMembers.value[0] ??
    null
);

const activeQuickReplies = computed(() => {
  if (!tavernSettings.value.showQuickReplyBar) return [];
  return getEffectiveQuickRepliesForCharacter(activeRoomSpeaker.value?.id ?? null);
});

function selectMaskForCurrentRoom(maskId: string) {
  if (activeCharacter.value) {
    setCharacterBoundMask(activeCharacter.value.id, maskId);
  } else if (activeGroup.value) {
    setGroupBoundMask(activeGroup.value.id, maskId);
  }
  showMaskPicker.value = false;
}

function currentChatTarget() {
  if (activeCharacter.value) {
    return { type: 'single' as const, characterId: activeCharacter.value.id };
  }
  if (activeGroup.value) {
    return { type: 'group' as const, groupId: activeGroup.value.id };
  }
  return null;
}

function scrollToBottom() {
  void nextTick(() => {
    if (messageListRef.value) {
      messageListRef.value.scrollTop = messageListRef.value.scrollHeight;
    }
  });
}

watch(
  () => activeMessages.value.length,
  () => {
    scrollToBottom();
  }
);

function cancelBurstDelivery() {
  deliveryEpoch += 1;
  if (burstTimer) {
    clearTimeout(burstTimer);
    burstTimer = null;
  }
  isTypingDelivering.value = false;
  typingSpeakerName.value = '';
  pendingDeliveryRemaining.value = 0;
  currentFlushDelivery = null;
}

function flushPendingDelivery() {
  if (currentFlushDelivery) {
    currentFlushDelivery();
  }
}

onBeforeUnmount(() => {
  setActiveSingleChatRoomId(null);
  isChatAiBusy.value = false;
  cancelBurstDelivery();
  if (voiceTimer) clearTimeout(voiceTimer);
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl = null;
  }
  voiceAudioCache.forEach((url) => {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  });
  voiceAudioCache.clear();
});

watch(
  [isReplying, isTypingDelivering],
  ([replying, delivering]) => {
    isChatAiBusy.value = replying || delivering;
  },
  { immediate: true }
);

watch(
  activeSingleId,
  (charId) => {
    setActiveSingleChatRoomId(charId ?? null);
  },
  { immediate: true }
);

function openSingleChat(characterId: string) {
  cancelBurstDelivery();
  ensureActiveArchive(characterId);
  activeGroupId.value = null;
  activeChildChatId.value = null;
  activeSingleId.value = characterId;
  setActiveSingleChatRoomId(characterId);
  resetRoomUiState();
  scrollToBottom();
}

onMounted(() => {
  const pendingId = consumePendingOpenSingleChat();
  if (pendingId && characters.value.some((c) => c.id === pendingId)) {
    chatTab.value = 'single';
    openSingleChat(pendingId);
    const prefill = consumePendingSingleChatPrefill(pendingId);
    if (prefill) draftMessage.value = prefill;
  }
});

watch(pendingOpenSingleChatId, (pendingId) => {
  if (!pendingId) return;
  const targetId = consumePendingOpenSingleChat();
  if (targetId && characters.value.some((c) => c.id === targetId)) {
    chatTab.value = 'single';
    openSingleChat(targetId);
    const prefill = consumePendingSingleChatPrefill(targetId);
    if (prefill) draftMessage.value = prefill;
  }
});

function openChildChat(childId: string) {
  cancelBurstDelivery();
  activeGroupId.value = null;
  activeSingleId.value = null;
  activeChildChatId.value = childId;
  resetRoomUiState();
  scrollToBottom();
}

function openGroupChat(groupId: string) {
  cancelBurstDelivery();
  activeSingleId.value = null;
  activeChildChatId.value = null;
  activeGroupId.value = groupId;
  resetRoomUiState();
  scrollToBottom();
}

function resetRoomUiState() {
  draftMessage.value = '';
  summaryBanner.value = '';
  replyError.value = '';
  showPlusTray.value = false;
  showMaskPicker.value = false;
  showRoomSheet.value = false;
  showVariableInspector.value = false;
  activeComposer.value = null;
  selectedMessageId.value = null;
  confirmingRecallId.value = null;
  editingMessage.value = null;
  selectedGreetingIndex.value = 0;
}

function exitConversation() {
  cancelBurstDelivery();
  activeSingleId.value = null;
  activeGroupId.value = null;
  activeChildChatId.value = null;
  resetRoomUiState();
}

function startCreateGroup() {
  newGroupName.value = '';
  selectedMemberIds.value = [];
  creatingGroup.value = true;
}

function toggleGroupMember(characterId: string) {
  if (selectedMemberIds.value.includes(characterId)) {
    selectedMemberIds.value = selectedMemberIds.value.filter((id) => id !== characterId);
  } else {
    selectedMemberIds.value.push(characterId);
  }
}

function confirmCreateGroup() {
  if (selectedMemberIds.value.length === 0) return;
  const created = createGroupChat(newGroupName.value, [...selectedMemberIds.value]);
  creatingGroup.value = false;
  openGroupChat(created.id);
}

function getMemberAvatar(senderId?: string): string {
  if (!senderId) return '';
  return (
    characters.value.find((c) => c.id === senderId)?.avatar ??
    islandChildren.value.find((k) => k.id === senderId)?.avatar ??
    ''
  );
}

function pickNextGroupSpeaker(): CharacterProfile | null {
  const members = activeGroupMembers.value;
  if (members.length === 0) return null;
  const lastCharMsg = lastCharacterMessage.value;
  if (!lastCharMsg?.senderId) return members[0];
  const idx = members.findIndex((m) => m.id === lastCharMsg.senderId);
  return members[(idx + 1) % members.length];
}

type PendingPacedPayload = {
  senderRole: 'character';
  senderId: string;
  senderName: string;
  messageType: ChatMessage['messageType'];
  content: string;
  voiceDuration?: number;
  transferAmount?: number;
  transferNote?: string;
  transferStatus?: ChatMessage['transferStatus'];
  stickerUrl?: string;
  stickerName?: string;
  imageUrl?: string;
  imagePrompt?: string;
  createdAt?: number;
};

function deliverPayloadsPaced(
  payloads: PendingPacedPayload[],
  speakerName: string,
  appendFn: (item: PendingPacedPayload) => void
) {
  if (payloads.length === 0) return;

  const baseNow = getEffectiveNow(timeSettings.value).getTime();
  const lastMsgTime = activeMessages.value[activeMessages.value.length - 1]?.createdAt ?? 0;
  let tsCursor = Math.max(baseNow, lastMsgTime + 2000);

  const stamped = payloads.map((item, idx) => {
    if (idx > 0) {
      tsCursor += 2000 + Math.min(3000, item.content.length * 80);
    }
    return {
      ...item,
      createdAt: tsCursor,
    };
  });

  if (stamped.length === 1) {
    appendFn(stamped[0]);
    scrollToBottom();
    return;
  }

  cancelBurstDelivery();
  const myEpoch = deliveryEpoch;
  let index = 0;

  isTypingDelivering.value = true;
  typingSpeakerName.value = speakerName;
  pendingDeliveryRemaining.value = stamped.length;

  const finishFlush = () => {
    if (deliveryEpoch !== myEpoch) return;
    if (burstTimer) {
      clearTimeout(burstTimer);
      burstTimer = null;
    }
    while (index < stamped.length) {
      appendFn(stamped[index]);
      index += 1;
    }
    isTypingDelivering.value = false;
    typingSpeakerName.value = '';
    pendingDeliveryRemaining.value = 0;
    currentFlushDelivery = null;
    scrollToBottom();
  };

  currentFlushDelivery = finishFlush;

  const step = () => {
    if (deliveryEpoch !== myEpoch) return;
    if (index >= stamped.length) {
      isTypingDelivering.value = false;
      typingSpeakerName.value = '';
      pendingDeliveryRemaining.value = 0;
      currentFlushDelivery = null;
      return;
    }
    const item = stamped[index];
    appendFn(item);
    index += 1;
    pendingDeliveryRemaining.value = stamped.length - index;
    scrollToBottom();

    if (index >= stamped.length) {
      isTypingDelivering.value = false;
      typingSpeakerName.value = '';
      pendingDeliveryRemaining.value = 0;
      currentFlushDelivery = null;
      return;
    }

    const nextContentLen = stamped[index].content.length;
    const delayMs = Math.max(500, Math.min(1200, 460 + nextContentLen * 24));
    burstTimer = setTimeout(step, delayMs);
  };

  // Deliver the first segment promptly, then pace subsequent bubbles realistically
  burstTimer = setTimeout(step, 520);
}

async function triggerChildReply(kid: IslandChildProfile, groupTargetId?: string) {
  if (isReplying.value || isTypingDelivering.value) return;
  replyError.value = '';
  const childProfile = buildSyntheticChildProfile(kid);
  const parentChar = characters.value.find((c) => c.id === kid.parentCharacterId) ?? null;
  const parentName = parentChar?.name ?? kid.parentCharacterName;

  const lastUserMsg = [...activeMessages.value].reverse().find((m) => m.senderRole === 'user');
  const apiMessages = buildChatCompletionMessages({
    character: childProfile,
    worldBooks: [],
    archive: ensureActiveArchive(kid.parentCharacterId),
    messages: activeMessages.value,
    stickers: stickers.value,
    preset: activePreset.value,
    imageApiEnabled: false,
    isGroup: Boolean(groupTargetId),
    groupName: activeGroup.value?.name,
    groupMembers: groupTargetId ? [...activeGroupMembers.value, childProfile] : undefined,
    timeSettings: timeSettings.value,
    userMask: activeUserMask.value,
    globalRegexRules: globalRegexRules.value,
    prefixCacheOptimization: tavernSettings.value.prefixCacheOptimization,
    familyState: getPairFamilyState(kid.parentCharacterId),
    pairChildren: getChildrenForCharacter(kid.parentCharacterId),
  });

  isReplying.value = true;
  try {
    const result = await requestAiChatReply({
      settings: aiSettings.value,
      profile: activeChatApiProfile.value,
      preset: activePreset.value,
      messages: apiMessages,
      stickers: stickers.value,
      character: childProfile,
      userMask: activeUserMask.value,
      timeSettings: timeSettings.value,
      globalRegexRules: globalRegexRules.value,
      tavernSettings: tavernSettings.value,
      onTokenUsage: recordTokenUsage,
    });

    const fallbackText = getChildCareReaction(
      kid,
      'talk',
      lastUserMsg?.content || `和${parentName}在一起`
    ).replyText;

    const rawVariants = result.ok ? splitBurstVariants(result.variants) : [];
    const replies =
      rawVariants.length > 0
        ? rawVariants.map((v) => v.content).filter(Boolean)
        : [fallbackText];

    const payloads: PendingPacedPayload[] = replies.map((content) => ({
      senderRole: 'character' as const,
      senderId: kid.id,
      senderName: kid.name,
      messageType: 'text' as const,
      content,
    }));

    deliverPayloadsPaced(payloads, kid.name, (payload) => {
      if (groupTargetId) {
        appendGroupRichMessage(groupTargetId, payload);
      } else {
        appendChildChatMessage(kid.id, payload);
      }
    });
  } finally {
    isReplying.value = false;
  }
}

async function triggerAiReply(specificMember?: CharacterProfile) {
  if (isReplying.value || isTypingDelivering.value) return;
  if (activeChild.value && !activeGroup.value && !activeCharacter.value) {
    await triggerChildReply(activeChild.value);
    return;
  }
  replyError.value = '';

  const speaker = activeCharacter.value ?? specificMember ?? pickNextGroupSpeaker();
  if (!speaker) {
    replyError.value = '当前群聊暂无可用角色成员';
    return;
  }

  const targetSingleId = activeCharacter.value?.id ?? null;
  const targetGroupId = activeGroup.value?.id ?? null;

  const archive = ensureActiveArchive(speaker.id);
  const turnVarValues = targetSingleId
    ? resolveCharacterVarValues(speaker.id, 'chat')
    : undefined;
  const apiMessages = buildChatCompletionMessages({
    character: speaker,
    worldBooks: worldBooks.value,
    archive,
    messages: activeMessages.value,
    stickers: stickers.value,
    preset: activePreset.value,
    imageApiEnabled: imageApiSettings.value.enabled,
    isGroup: Boolean(activeGroup.value),
    groupName: activeGroup.value?.name,
    groupMembers: activeGroupMembers.value,
    crossChannelMessages: storyChats.value[speaker.id] ?? [],
    timeSettings: timeSettings.value,
    userMask: activeUserMask.value,
    globalRegexRules: globalRegexRules.value,
    prefixCacheOptimization: tavernSettings.value.prefixCacheOptimization,
    behaviorPolicy: resolveEffectiveBehaviorPolicy(speaker.id),
    familyState: getPairFamilyState(speaker.id),
    pairChildren: getChildrenForCharacter(speaker.id),
    allCharacters: characters.value,
    characterRelations: characterRelations.value,
    variableDefs: targetSingleId ? speaker.variables : undefined,
    variableValues: turnVarValues,
  });

  isReplying.value = true;
  try {
    const result = await requestAiChatReply({
      settings: aiSettings.value,
      profile: activeChatApiProfile.value,
      preset: activePreset.value,
      messages: apiMessages,
      stickers: stickers.value,
      character: speaker,
      userMask: activeUserMask.value,
      timeSettings: timeSettings.value,
      globalRegexRules: globalRegexRules.value,
      tavernSettings: tavernSettings.value,
      variableValues: turnVarValues,
      onTokenUsage: recordTokenUsage,
    });

    if (!result.ok) {
      replyError.value = result.error;
      return;
    }

    const burstVariants = splitBurstVariants(result.variants);
    const payloads: PendingPacedPayload[] = [];
    for (const variant of burstVariants) {
      let resolvedImageUrl = variant.imageUrl;
      if (variant.messageType === 'image' && variant.imagePrompt && imageApiSettings.value.enabled) {
        const imgRes = await generateImageViaApi(
          imageApiSettings.value,
          variant.imagePrompt
        );
        if (imgRes.ok) {
          resolvedImageUrl = imgRes.url;
        }
      }
      payloads.push({
        senderRole: 'character' as const,
        senderId: speaker.id,
        senderName: speaker.name,
        messageType: variant.messageType,
        content: variant.content,
        voiceDuration: variant.voiceDuration,
        transferAmount: variant.transferAmount,
        transferNote: variant.transferNote,
        transferStatus: variant.transferStatus,
        stickerUrl: variant.stickerUrl,
        stickerName: variant.stickerName,
        imageUrl: resolvedImageUrl,
        imagePrompt: variant.imagePrompt,
      });
    }

    let appliedTurnVars = false;
    deliverPayloadsPaced(payloads, speaker.name, (payload) => {
      if (targetSingleId) {
        const appended = appendSingleRichMessage(targetSingleId, payload);
        if (!appliedTurnVars) {
          appliedTurnVars = true;
          applyAiVariableUpdates(speaker.id, 'chat', appended.id, result.varUpdateSourceText, {
            variantIndex: 0,
            allowStatusBarFallback: true,
          });
        }
      } else if (targetGroupId) {
        appendGroupRichMessage(targetGroupId, payload);
      }
    });
  } finally {
    isReplying.value = false;
  }
}

async function triggerProactiveTopicNow() {
  if (!activeCharacter.value) return;
  if (isReplying.value || isTypingDelivering.value) return;

  const speaker = activeCharacter.value;
  replyError.value = '';
  showPlusTray.value = false;
  showRoomSheet.value = false;

  const archive = ensureActiveArchive(speaker.id);
  const idleElapsedMs = lastChatActivityRealAtByChar.value[speaker.id]
    ? Math.max(0, Date.now() - lastChatActivityRealAtByChar.value[speaker.id])
    : 0;
  const preVarValues = resolveCharacterVarValues(speaker.id, 'chat');

  isReplying.value = true;
  try {
    const res = await requestProactiveCharacterTopicMessage({
      character: speaker,
      worldBooks: worldBooks.value,
      archive,
      messages: activeMessages.value,
      stickers: stickers.value,
      preset: activePreset.value,
      settings: aiSettings.value,
      profile: activeChatApiProfile.value,
      userMask: activeUserMask.value,
      timeSettings: timeSettings.value,
      globalRegexRules: globalRegexRules.value,
      tavernSettings: tavernSettings.value,
      behaviorPolicy: resolveEffectiveBehaviorPolicy(speaker.id),
      familyState: getPairFamilyState(speaker.id),
      pairChildren: getChildrenForCharacter(speaker.id),
      allCharacters: characters.value,
      characterRelations: characterRelations.value,
      storyMessages: storyChats.value[speaker.id] ?? [],
      idleElapsedMs,
      variableDefs: speaker.variables,
      variableValues: preVarValues,
      onTokenUsage: recordTokenUsage,
    });

    if (!res.ok) {
      replyError.value = res.error;
      return;
    }

    const payloads: PendingPacedPayload[] = [];
    for (const variant of res.variants) {
      let resolvedImageUrl = variant.imageUrl;
      if (
        variant.messageType === 'image' &&
        variant.imagePrompt &&
        imageApiSettings.value.enabled
      ) {
        const imgRes = await generateImageViaApi(
          imageApiSettings.value,
          variant.imagePrompt
        );
        if (imgRes.ok) {
          resolvedImageUrl = imgRes.url;
        }
      }
      payloads.push({
        senderRole: 'character',
        senderId: speaker.id,
        senderName: speaker.name,
        messageType: variant.messageType,
        content: variant.content,
        voiceDuration: variant.voiceDuration,
        transferAmount: variant.transferAmount,
        transferNote: variant.transferNote,
        transferStatus: variant.transferStatus,
        stickerUrl: variant.stickerUrl,
        stickerName: variant.stickerName,
        imageUrl: resolvedImageUrl,
        imagePrompt: variant.imagePrompt,
      });
    }

    let appliedTurnVars = false;
    deliverPayloadsPaced(payloads, speaker.name, (payload) => {
      const appended = appendSingleRichMessage(speaker.id, payload);
      if (!appliedTurnVars) {
        appliedTurnVars = true;
        applyAiVariableUpdates(speaker.id, 'chat', appended.id, res.varUpdateSourceText, {
          variantIndex: 0,
          allowStatusBarFallback: true,
        });
      }
    });
    recordProactiveDelivery(speaker.id, { markUnread: false });
  } finally {
    isReplying.value = false;
  }
}

async function regenerateMessage(msg: ChatMessage) {
  const target = currentChatTarget();
  if (!target || msg.senderRole !== 'character' || isReplying.value) return;
  replyError.value = '';

  const msgIndex = activeMessages.value.findIndex((m) => m.id === msg.id);
  if (msgIndex < 0) return;

  const speaker =
    activeCharacter.value ??
    activeGroupMembers.value.find((m) => m.id === msg.senderId) ??
    activeGroupMembers.value[0];
  if (!speaker) return;

  const historyBefore = activeMessages.value.slice(0, msgIndex);
  const archive = ensureActiveArchive(speaker.id);
  const regenVarValues = !activeGroup.value
    ? resolveCharacterVarValues(speaker.id, 'chat', { beforeMessageId: msg.id })
    : undefined;
  const apiMessages = buildChatCompletionMessages({
    character: speaker,
    worldBooks: worldBooks.value,
    archive,
    messages: historyBefore,
    stickers: stickers.value,
    preset: activePreset.value,
    imageApiEnabled: imageApiSettings.value.enabled,
    isGroup: Boolean(activeGroup.value),
    groupName: activeGroup.value?.name,
    groupMembers: activeGroupMembers.value,
    crossChannelMessages: storyChats.value[speaker.id] ?? [],
    timeSettings: timeSettings.value,
    userMask: activeUserMask.value,
    globalRegexRules: globalRegexRules.value,
    prefixCacheOptimization: tavernSettings.value.prefixCacheOptimization,
    behaviorPolicy: resolveEffectiveBehaviorPolicy(speaker.id),
    familyState: getPairFamilyState(speaker.id),
    pairChildren: getChildrenForCharacter(speaker.id),
    allCharacters: characters.value,
    characterRelations: characterRelations.value,
    variableDefs: !activeGroup.value ? speaker.variables : undefined,
    variableValues: regenVarValues,
  });

  isReplying.value = true;
  selectedMessageId.value = null;
  try {
    const result = await requestAiChatReply({
      settings: aiSettings.value,
      profile: activeChatApiProfile.value,
      preset: activePreset.value,
      messages: apiMessages,
      stickers: stickers.value,
      character: speaker,
      userMask: activeUserMask.value,
      timeSettings: timeSettings.value,
      globalRegexRules: globalRegexRules.value,
      tavernSettings: tavernSettings.value,
      variableValues: regenVarValues,
      onTokenUsage: recordTokenUsage,
    });

    if (!result.ok) {
      replyError.value = result.error;
      return;
    }

    const combinedVariant =
      result.variants.length === 1
        ? result.variants[0]
        : {
            messageType: 'text' as const,
            content: result.variants.map((v) => v.content).join('\n'),
            createdAt: Date.now(),
          };
    if (
      combinedVariant.messageType === 'image' &&
      combinedVariant.imagePrompt &&
      imageApiSettings.value.enabled
    ) {
      const imgRes = await generateImageViaApi(
        imageApiSettings.value,
        combinedVariant.imagePrompt
      );
      if (imgRes.ok) {
        combinedVariant.imageUrl = imgRes.url;
      }
    }
    addMessageRegeneratedVariant(target, msg.id, combinedVariant);
    if (!activeGroup.value && activeCharacter.value) {
      const updatedMsg = (singleChats.value[speaker.id] ?? []).find((m) => m.id === msg.id);
      applyAiVariableUpdates(speaker.id, 'chat', msg.id, result.varUpdateSourceText, {
        variantIndex: updatedMsg?.activeVariantIndex ?? (msg.variants?.length ?? 1),
        baseFromMessageSnapshot: true,
        allowStatusBarFallback: true,
      });
    }
  } finally {
    isReplying.value = false;
  }
}

const availableCardGreetings = computed<string[]>(() => {
  if (!activeCharacter.value) return [];
  const data = activeCharacter.value.card?.data;
  const list = [
    data?.first_mes?.trim() || '',
    ...(Array.isArray(data?.alternate_greetings) ? data.alternate_greetings.map((g) => g.trim()) : []),
  ].filter(Boolean);
  return list;
});

function cycleGreetingOption(delta: -1 | 1) {
  const len = availableCardGreetings.value.length;
  if (len <= 1) return;
  selectedGreetingIndex.value = (selectedGreetingIndex.value + delta + len) % len;
}

function sendGreetingFromCard() {
  if (!activeCharacter.value) return;
  const list = availableCardGreetings.value;
  const rawGreeting = list[selectedGreetingIndex.value] ?? list[0] ?? '';
  if (!rawGreeting) return;
  const ctx = buildMacroContext({
    character: activeCharacter.value,
    userMask: activeUserMask.value,
    timeSettings: timeSettings.value,
    variables: activeChatVarValues.value,
  });
  const scripts = mergeRegexScripts(activeCharacter.value, globalRegexRules.value);
  const resolved = applyRegexScripts(
    evaluateStMacros(rawGreeting, ctx),
    scripts,
    2,
    { ctx, mode: 'display', depth: 0 }
  ).trim();
  appendSingleRichMessage(activeCharacter.value.id, {
    senderRole: 'character',
    senderId: activeCharacter.value.id,
    senderName: activeCharacter.value.name,
    messageType: 'text',
    content: resolved || rawGreeting,
  });
}

async function sendTextMessage() {
  const text = draftMessage.value.trim();
  if (!text) return;
  draftMessage.value = '';
  showPlusTray.value = false;
  selectedMessageId.value = null;

  const userSenderName = activeUserMask.value?.name?.trim() || '我';
  if (activeCharacter.value) {
    appendSingleRichMessage(activeCharacter.value.id, {
      senderRole: 'user',
      senderName: userSenderName,
      messageType: 'text',
      content: text,
    });
  } else if (activeChild.value) {
    appendChildChatMessage(activeChild.value.id, {
      senderRole: 'user',
      senderName: userSenderName,
      messageType: 'text',
      content: text,
    });
  } else if (activeGroup.value) {
    appendGroupRichMessage(activeGroup.value.id, {
      senderRole: 'user',
      senderName: userSenderName,
      messageType: 'text',
      content: text,
    });
  }

  if (!isManualTriggerMode.value) {
    await triggerAiReply();
  }
}

async function handleChatBridgeCommand(cmd: InteractiveBridgeCommand) {
  if (cmd.kind === 'fill') {
    if (cmd.text) draftMessage.value = cmd.text;
    return;
  }
  if (cmd.kind === 'toast' && cmd.text) {
    summaryBanner.value = cmd.text;
    window.setTimeout(() => {
      if (summaryBanner.value === cmd.text) summaryBanner.value = '';
    }, 2600);
    return;
  }
  if (isReplying.value || isTypingDelivering.value) return;
  if (cmd.kind === 'trigger') {
    await triggerAiReply();
    return;
  }
  if ((cmd.kind === 'send' || cmd.kind === 'option') && cmd.text) {
    draftMessage.value = cmd.text;
    await sendTextMessage();
  }
}

async function sendVoiceMessage() {
  const text = voiceDraftText.value.trim();
  if (!text) return;
  const duration = Math.max(1, Math.min(60, Math.round(voiceDraftDuration.value) || 3));
  activeComposer.value = null;
  showPlusTray.value = false;
  voiceDraftText.value = '';

  const payload = {
    senderRole: 'user' as const,
    senderName: activeUserMask.value?.name?.trim() || '我',
    messageType: 'voice' as const,
    content: text,
    voiceDuration: duration,
  };
  if (activeCharacter.value) {
    appendSingleRichMessage(activeCharacter.value.id, payload);
  } else if (activeChild.value) {
    appendChildChatMessage(activeChild.value.id, payload);
  } else if (activeGroup.value) {
    appendGroupRichMessage(activeGroup.value.id, payload);
  }

  if (!isManualTriggerMode.value) {
    await triggerAiReply();
  }
}

async function sendTransferMessage() {
  const amount = Number(transferDraftAmount.value);
  if (Number.isNaN(amount) || amount <= 0) return;
  const note = transferDraftNote.value.trim() || '给你转账';
  activeComposer.value = null;
  showPlusTray.value = false;
  transferDraftNote.value = '';

  const payload = {
    senderRole: 'user' as const,
    senderName: activeUserMask.value?.name?.trim() || '我',
    messageType: 'transfer' as const,
    content: note,
    transferAmount: amount,
    transferNote: note,
    transferStatus: 'pending' as const,
  };
  if (activeCharacter.value) {
    appendSingleRichMessage(activeCharacter.value.id, payload);
  } else if (activeChild.value) {
    appendChildChatMessage(activeChild.value.id, payload);
  } else if (activeGroup.value) {
    appendGroupRichMessage(activeGroup.value.id, payload);
  }

  if (!isManualTriggerMode.value) {
    await triggerAiReply();
  }
}

async function sendStickerMessage(name: string, url: string) {
  activeComposer.value = null;
  showPlusTray.value = false;

  const payload = {
    senderRole: 'user' as const,
    senderName: activeUserMask.value?.name?.trim() || '我',
    messageType: 'sticker' as const,
    content: name,
    stickerName: name,
    stickerUrl: url,
  };
  if (activeCharacter.value) {
    appendSingleRichMessage(activeCharacter.value.id, payload);
  } else if (activeChild.value) {
    appendChildChatMessage(activeChild.value.id, payload);
  } else if (activeGroup.value) {
    appendGroupRichMessage(activeGroup.value.id, payload);
  }

  if (!isManualTriggerMode.value) {
    await triggerAiReply();
  }
}

function handleStickerFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      const name = customStickerName.value.trim() || file.name.replace(/\.[^.]+$/, '');
      addSticker(name, reader.result);
      customStickerName.value = '';
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function handleAddStickerUrl() {
  if (!customStickerUrl.value.trim()) return;
  addSticker(customStickerName.value.trim() || '表情包', customStickerUrl.value.trim());
  customStickerName.value = '';
  customStickerUrl.value = '';
}

async function sendGeneratedImageMessage() {
  const prompt = imageDraftPrompt.value.trim();
  if (!prompt || isGeneratingImage.value) return;
  isGeneratingImage.value = true;
  replyError.value = '';

  try {
    const res = await generateImageViaApi(imageApiSettings.value, prompt);
    if (!res.ok) {
      replyError.value = res.error;
      return;
    }
    activeComposer.value = null;
    showPlusTray.value = false;
    imageDraftPrompt.value = '';

    const payload = {
      senderRole: 'user' as const,
      senderName: activeUserMask.value?.name?.trim() || '我',
      messageType: 'image' as const,
      content: prompt,
      imagePrompt: prompt,
      imageUrl: res.url,
    };
    if (activeCharacter.value) {
      appendSingleRichMessage(activeCharacter.value.id, payload);
    } else if (activeChild.value) {
      appendChildChatMessage(activeChild.value.id, payload);
    } else if (activeGroup.value) {
      appendGroupRichMessage(activeGroup.value.id, payload);
    }

    if (!isManualTriggerMode.value) {
      await triggerAiReply();
    }
  } finally {
    isGeneratingImage.value = false;
  }
}

async function togglePlayVoice(msg: ChatMessage) {
  expandedVoiceTextMap.value[msg.id] = !expandedVoiceTextMap.value[msg.id];
  if (playingVoiceId.value === msg.id) {
    playingVoiceId.value = null;
    if (voiceTimer) clearTimeout(voiceTimer);
    if (activeAudioEl) {
      activeAudioEl.pause();
      activeAudioEl = null;
    }
    return;
  }

  if (voiceTimer) clearTimeout(voiceTimer);
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl = null;
  }

  if (voiceApiSettings.value.enabled && voiceApiSettings.value.apiUrl && voiceApiSettings.value.apiKey) {
    const cacheKey = `${voiceApiSettings.value.provider}_${voiceApiSettings.value.voiceId}_${msg.content}`;
    let audioUrl = voiceAudioCache.get(cacheKey);
    if (!audioUrl) {
      synthesizingVoiceId.value = msg.id;
      const ttsRes = await synthesizeSpeechViaApi(voiceApiSettings.value, msg.content);
      synthesizingVoiceId.value = null;
      if (ttsRes.ok) {
        audioUrl = ttsRes.audioUrl;
        voiceAudioCache.set(cacheKey, audioUrl);
      } else {
        replyError.value = ttsRes.error;
      }
    }

    if (audioUrl) {
      playingVoiceId.value = msg.id;
      activeAudioEl = new Audio(audioUrl);
      activeAudioEl.onended = () => {
        if (playingVoiceId.value === msg.id) playingVoiceId.value = null;
      };
      activeAudioEl.onerror = () => {
        if (playingVoiceId.value === msg.id) playingVoiceId.value = null;
      };
      await activeAudioEl.play().catch(() => {
        if (playingVoiceId.value === msg.id) playingVoiceId.value = null;
      });
      return;
    }
  }

  playingVoiceId.value = msg.id;
  const ms = Math.min(8000, Math.max(1500, (msg.voiceDuration ?? 3) * 1000));
  voiceTimer = setTimeout(() => {
    if (playingVoiceId.value === msg.id) {
      playingVoiceId.value = null;
    }
  }, ms);
}

function handleTransferAction(msg: ChatMessage, status: 'accepted' | 'declined') {
  const target = currentChatTarget();
  if (!target) return;
  updateChatMessage(target, msg.id, { transferStatus: status });
}

function toggleMessageMenu(msgId: string) {
  confirmingRecallId.value = null;
  selectedMessageId.value = selectedMessageId.value === msgId ? null : msgId;
}

function openEditMessage(msg: ChatMessage) {
  editingMessage.value = msg;
  editContent.value = msg.content;
  editVoiceDuration.value = msg.voiceDuration ?? 3;
  editTransferAmount.value = msg.transferAmount ? String(msg.transferAmount) : '';
  editTransferNote.value = msg.transferNote ?? '';
  selectedMessageId.value = null;
}

function saveMessageEdit() {
  const target = currentChatTarget();
  if (!target || !editingMessage.value) return;
  const type = editingMessage.value.messageType ?? 'text';
  if (type === 'voice') {
    updateChatMessage(target, editingMessage.value.id, {
      content: editContent.value.trim() || editingMessage.value.content,
      voiceDuration: Math.max(1, Math.min(60, Math.round(editVoiceDuration.value) || 3)),
    });
  } else if (type === 'transfer') {
    const amount = Number(editTransferAmount.value);
    updateChatMessage(target, editingMessage.value.id, {
      transferAmount: !Number.isNaN(amount) && amount > 0 ? amount : editingMessage.value.transferAmount,
      transferNote: editTransferNote.value.trim() || editingMessage.value.transferNote,
      content: editTransferNote.value.trim() || editingMessage.value.content,
    });
  } else {
    updateChatMessage(target, editingMessage.value.id, {
      content: editContent.value.trim() || editingMessage.value.content,
    });
  }
  editingMessage.value = null;
}

function handleDeleteMessage(msgId: string) {
  const target = currentChatTarget();
  if (!target) return;
  deleteChatMessage(target, msgId);
  selectedMessageId.value = null;
  confirmingRecallId.value = null;
}

function handleConfirmRecall(msgId: string) {
  cancelBurstDelivery();
  const target = currentChatTarget();
  if (!target) return;
  recallChatMessageFrom(target, msgId);
  selectedMessageId.value = null;
  confirmingRecallId.value = null;
}

function handleSwitchVariant(msgId: string, delta: -1 | 1) {
  const target = currentChatTarget();
  if (!target) return;
  switchMessageVariant(target, msgId, delta);
}

function renderDisplayText(msg: ChatMessage, msgIdx: number): string {
  const depth = Math.max(0, activeMessages.value.length - 1 - msgIdx);
  return formatDisplayContentWithRegex({
    text: msg.content,
    senderRole: msg.senderRole,
    character: activeRoomSpeaker.value,
    globalRegexRules: globalRegexRules.value,
    userMask: activeUserMask.value,
    timeSettings: timeSettings.value,
    depth,
    variables: activeCharacter.value ? activeChatVarValues.value : undefined,
  });
}

interface ChatInlineToken {
  kind: 'plain' | 'quote' | 'italics';
  text: string;
}

function tokenizeChatInline(raw: string): ChatInlineToken[] {
  const hasQuoteOrItalicsColors = Boolean(
    activeRoomVisual.value.quoteTextColor || activeRoomVisual.value.italicsTextColor
  );
  if (!raw || !hasQuoteOrItalicsColors) {
    return [{ kind: 'plain', text: raw }];
  }
  const tokens: ChatInlineToken[] = [];
  const pattern = /(“[^”\n]+”|「[^」\n]+」|『[^』\n]+』|"[^"\n]+"|（[^）\n]+）|\([^)\n]+\)|\*[^*\n]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ kind: 'plain', text: raw.slice(lastIdx, match.index) });
    }
    const piece = match[0];
    const isQuote =
      piece.startsWith('“') ||
      piece.startsWith('「') ||
      piece.startsWith('『') ||
      piece.startsWith('"');
    tokens.push({
      kind: isQuote ? 'quote' : 'italics',
      text: piece,
    });
    lastIdx = match.index + piece.length;
  }
  if (lastIdx < raw.length) {
    tokens.push({ kind: 'plain', text: raw.slice(lastIdx) });
  }
  return tokens.length > 0 ? tokens : [{ kind: 'plain', text: raw }];
}

async function handleQuickReplyTap(qr: { message: string; autoSend: boolean }) {
  if (isReplying.value || isTypingDelivering.value) return;
  const resolved = activeRoomSpeaker.value
    ? evaluateStMacros(
        qr.message,
        buildMacroContext({
          character: activeRoomSpeaker.value,
          userMask: activeUserMask.value,
          timeSettings: timeSettings.value,
          messages: activeMessages.value,
          variables: activeCharacter.value ? activeChatVarValues.value : undefined,
        })
      )
    : qr.message;

  if (!resolved.trim()) return;
  draftMessage.value = resolved;
  if (qr.autoSend) {
    await sendTextMessage();
  }
}

async function handleTranslateMessage(msg: ChatMessage) {
  const target = currentChatTarget();
  if (!target || translatingMessageId.value) return;
  selectedMessageId.value = null;
  translatingMessageId.value = msg.id;
  replyError.value = '';
  try {
    const res = await requestMessageTranslation({
      text: msg.content,
      targetLang: tavernSettings.value.translateTargetLang,
      settings: aiSettings.value,
      profile: activeChatApiProfile.value,
      characterId: activeRoomSpeaker.value?.id,
      characterName: activeRoomSpeaker.value?.name,
      onTokenUsage: recordTokenUsage,
    });
    if (!res.ok) {
      replyError.value = res.error;
      return;
    }
    updateChatMessage(target, msg.id, { translatedContent: res.translated });
  } finally {
    translatingMessageId.value = null;
  }
}

function clearMessageTranslation(msgId: string) {
  const target = currentChatTarget();
  if (!target) return;
  updateChatMessage(target, msgId, { translatedContent: undefined });
}

async function handleSummarizeInChat() {
  if (isSummarizing.value) return;
  isSummarizing.value = true;
  summaryBanner.value = '';
  try {
    if (activeCharacter.value) {
      const res = await summarizeSingleChatForCharacter(activeCharacter.value.id, {
        force: true,
      });
      summaryBanner.value = res.summarized
        ? `已总结 ${res.count} 条消息并存入「${activeCharacterArchiveName.value}」`
        : '当前暂无新增消息可总结';
    } else if (activeGroup.value) {
      const res = await summarizeGroupChatForMembers(activeGroup.value.id, {
        force: true,
      });
      summaryBanner.value =
        res.summarizedCount > 0
          ? `已为 ${res.summarizedCount} 位群成员绑定总结 ${res.messageCount} 条群聊记忆`
          : '当前暂无新增群聊消息可总结';
    }
  } finally {
    isSummarizing.value = false;
  }
}

function formatMessagePreview(msg: ChatMessage): string {
  const type = msg.messageType ?? 'text';
  if (type === 'voice') return `[语音 ${msg.voiceDuration ?? 3}"] ${msg.content}`;
  if (type === 'transfer') return `[转账 ¥${(msg.transferAmount ?? 0).toFixed(2)}]`;
  if (type === 'sticker') return `[表情包] ${msg.stickerName || msg.content}`;
  if (type === 'image') return `[图片] ${msg.imagePrompt || msg.content}`;
  return msg.content;
}

function getLastSinglePreview(characterId: string): string {
  const list = singleChats.value[characterId];
  if (!list || list.length === 0) return '暂无消息';
  return formatMessagePreview(list[list.length - 1]);
}

function getLastGroupPreview(groupId: string): string {
  const group = groupChats.value.find((g) => g.id === groupId);
  if (!group || group.messages.length === 0) return '暂无消息';
  const last = group.messages[group.messages.length - 1];
  return `${last.senderName}: ${formatMessagePreview(last)}`;
}

function getSingleLastTime(characterId: string): number {
  const list = singleChats.value[characterId];
  if (!list || list.length === 0) return 0;
  return list[list.length - 1].createdAt;
}

function getSingleMessageCount(characterId: string): number {
  return (singleChats.value[characterId] ?? []).length;
}

function getGroupLastTime(groupId: string): number {
  const group = groupChats.value.find((g) => g.id === groupId);
  if (!group) return 0;
  if (group.messages.length > 0) {
    return group.messages[group.messages.length - 1].createdAt;
  }
  return group.updatedAt;
}

function getGroupMembersPreview(memberIds: string[]): CharacterProfile[] {
  return memberIds
    .slice(0, 4)
    .map((id) => characters.value.find((c) => c.id === id))
    .filter((c): c is CharacterProfile => Boolean(c));
}

function getLastChildPreview(childId: string): string {
  const list = islandChildChats.value[childId];
  if (!list || list.length === 0) return '点我陪小宝宝说说话吧';
  return formatMessagePreview(list[list.length - 1]);
}

function getChildLastTime(childId: string): number {
  const list = islandChildChats.value[childId];
  if (!list || list.length === 0) return 0;
  return list[list.length - 1].createdAt;
}

const sortedFilteredEnabledChildren = computed(() => {
  const q = chatListSearch.value.trim().toLowerCase();
  const sorted = [...enabledChatChildren.value].sort(
    (a, b) => (getChildLastTime(b.id) || b.updatedAt) - (getChildLastTime(a.id) || a.updatedAt)
  );
  if (!q) return sorted;
  return sorted.filter(
    (k) =>
      k.name.toLowerCase().includes(q) ||
      k.parentCharacterName.toLowerCase().includes(q) ||
      getLastChildPreview(k.id).toLowerCase().includes(q)
  );
});

const sortedFilteredSingles = computed(() => {
  const q = chatListSearch.value.trim().toLowerCase();
  const sorted = [...characters.value].sort((a, b) => {
    const timeA = getSingleLastTime(a.id) || a.updatedAt;
    const timeB = getSingleLastTime(b.id) || b.updatedAt;
    return timeB - timeA;
  });
  if (!q) return sorted;
  return sorted.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.relationToUser ?? '').toLowerCase().includes(q) ||
      getLastSinglePreview(c.id).toLowerCase().includes(q)
  );
});

const sortedFilteredGroups = computed(() => {
  const q = chatListSearch.value.trim().toLowerCase();
  const sorted = [...groupChats.value].sort((a, b) => getGroupLastTime(b.id) - getGroupLastTime(a.id));
  if (!q) return sorted;
  return sorted.filter(
    (g) =>
      g.name.toLowerCase().includes(q) ||
      getLastGroupPreview(g.id).toLowerCase().includes(q)
  );
});

function formatListTimestamp(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const now = getEffectiveNow(timeSettings.value);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) {
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return '昨天';
  }
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function shouldShowTimeDivider(msg: ChatMessage, idx: number): boolean {
  if (idx === 0) return true;
  const prev = activeMessages.value[idx - 1];
  if (!prev) return true;
  if (msg.createdAt - prev.createdAt > 10 * 60 * 1000) return true;
  return new Date(prev.createdAt).toDateString() !== new Date(msg.createdAt).toDateString();
}

function isGroupedWithPrev(msg: ChatMessage, idx: number): boolean {
  if (idx === 0 || shouldShowTimeDivider(msg, idx)) return false;
  const prev = activeMessages.value[idx - 1];
  if (!prev) return false;
  return (
    prev.senderRole === msg.senderRole &&
    prev.senderId === msg.senderId &&
    prev.senderName === msg.senderName &&
    msg.createdAt - prev.createdAt <= 3 * 60 * 1000
  );
}

function formatChatDividerTime(ts: number): string {
  const d = new Date(ts);
  const now = getEffectiveNow(timeSettings.value);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) {
    return hhmm;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return `昨天 ${hhmm}`;
  }
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`;
}

function formatBubbleTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getBubbleStyleClass(role: 'user' | 'character'): string {
  const mode = activeRoomVisual.value.bubbleStyle;
  if (mode === 'flat_stream') {
    return role === 'user'
      ? 'chat-bubble chat-bubble-user border border-theme-border bg-theme-tint text-theme-ink'
      : 'chat-bubble chat-bubble-char border border-theme-border/60 bg-theme-surface/85 text-theme-ink';
  }
  if (mode === 'card_note') {
    return role === 'user'
      ? 'chat-bubble chat-bubble-user bg-theme-accent/95 text-theme-on-accent shadow-sm'
      : 'chat-bubble chat-bubble-char border border-theme-border bg-theme-surface/95 text-theme-ink shadow-sm';
  }
  return role === 'user'
    ? 'chat-bubble chat-bubble-user bg-theme-accent text-theme-on-accent shadow-xs'
    : 'chat-bubble chat-bubble-char border border-theme-border bg-theme-surface/95 text-theme-ink shadow-xs';
}

function getBubbleInlineStyle(role: 'user' | 'character'): Record<string, string> {
  const visual = activeRoomVisual.value;
  const radius =
    visual.bubbleStyle === 'card_note' && visual.bubbleRadius > 4
      ? Math.max(0, visual.bubbleRadius - 2)
      : visual.bubbleRadius;
  const scopedCss = activeRoomScopedCss.value;
  const hasCustomBubbleBg =
    role === 'user'
      ? /(?:\.chat-bubble-user|\.chat-bubble\b)[^}]*background(?:-color|-image)?\s*:/i.test(scopedCss)
      : /(?:\.chat-bubble-char|\.chat-bubble\b)[^}]*background(?:-color|-image)?\s*:/i.test(scopedCss);
  const hasCustomBubbleBorder =
    role === 'user'
      ? /(?:\.chat-bubble-user|\.chat-bubble\b)[^}]*border(?:-color)?\s*:/i.test(scopedCss)
      : /(?:\.chat-bubble-char|\.chat-bubble\b)[^}]*border(?:-color)?\s*:/i.test(scopedCss);
  const style: Record<string, string> = {
    borderRadius: `${radius}px`,
  };
  const bg = role === 'user' ? visual.userBubbleBg : visual.charBubbleBg;
  const fg = role === 'user' ? visual.userBubbleText : visual.charBubbleText;
  if (bg && !hasCustomBubbleBg) {
    style.backgroundColor = bg;
  }
  if (!hasCustomBubbleBorder && visual.borderColor && visual.bubbleStyle !== 'flat_stream') {
    style.borderColor = visual.borderColor;
    if (role === 'user' && visual.bubbleStyle === 'card_note') {
      style.borderWidth = '1px';
      style.borderStyle = 'solid';
    }
  }
  if (visual.fontFamily) {
    style.fontFamily = visual.fontFamily;
  }
  if (bg && /rgba?\(|hsla?\(/i.test(bg)) {
    style.backdropFilter = 'blur(10px)';
    style.WebkitBackdropFilter = 'blur(10px)';
  }
  if (fg) style.color = fg;
  return style;
}

async function copyMessageContent(msg: ChatMessage) {
  const text = msg.content || '';
  if (!text) return;
  try {
    await navigator.clipboard?.writeText(text);
    copiedMessageId.value = msg.id;
    setTimeout(() => {
      if (copiedMessageId.value === msg.id) copiedMessageId.value = null;
    }, 1500);
  } catch {
    // ignore clipboard block
  }
}

function selectRoomTheme(themeId: string) {
  if (!activeRoomKey.value) return;
  setRoomChatTheme(activeRoomKey.value, themeId);
}

function exportCurrentChatHistory(format: 'txt' | 'json') {
  const roomTitle = activeCharacter.value?.name ?? activeGroup.value?.name ?? 'chat';
  let content = '';
  let mime = 'text/plain;charset=utf-8';
  if (format === 'json') {
    content = JSON.stringify(
      {
        room: roomTitle,
        exportedAt: new Date().toISOString(),
        messages: activeMessages.value,
      },
      null,
      2
    );
    mime = 'application/json;charset=utf-8';
  } else {
    content = activeMessages.value
      .map(
        (m) =>
          `[${formatChatDividerTime(m.createdAt)}] ${m.senderName}: ${formatMessagePreview(m)}`
      )
      .join('\n');
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${roomTitle}-chat.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <section
    :id="activeCharacter || activeGroup || activeChild ? 'chat-room-stage' : undefined"
    aria-label="聊天应用"
    class="relative flex h-full flex-col overflow-hidden"
  >
    <component
      :is="'style'"
      v-if="(activeCharacter || activeGroup || activeChild) && activeRoomScopedCss"
      v-text="activeRoomScopedCss"
    />
    <!-- Conversation Room View -->
    <template v-if="activeCharacter || activeGroup || activeChild">
      <!-- Per-Room Custom Chat Wallpaper -->
      <div
        v-if="activeRoomWallpaperUrl"
        aria-hidden="true"
        class="chat-wallpaper-layer pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <img
          :src="activeRoomWallpaperUrl"
          alt=""
          referrerPolicy="no-referrer"
          class="h-full w-full object-cover transition-all duration-300"
          :style="{
            opacity: activeRoomVisual.wallpaperOpacity / 100,
            filter: activeRoomVisual.wallpaperBlur > 0 ? `blur(${activeRoomVisual.wallpaperBlur}px)` : undefined,
            transform: activeRoomVisual.wallpaperBlur > 0 ? 'scale(1.06)' : undefined,
          }"
        />
        <div class="absolute inset-0 bg-theme-bg/25" />
      </div>

      <div class="chat-header relative z-10 flex h-12 shrink-0 items-center justify-between border-b border-theme-border bg-theme-bg/85 px-2.5 backdrop-blur-md sm:px-3.5">
        <button
          type="button"
          class="flex min-h-[44px] items-center gap-0.5 rounded-xl px-1.5 text-sm font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
          @click="exitConversation"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <div class="flex min-w-0 flex-1 items-center justify-center gap-2 px-1">
          <div
            v-if="activeCharacter || activeChild"
            class="chat-sender-avatar flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-theme-border bg-theme-tint text-theme-ink-muted"
          >
            <img
              v-if="activeCharacter && activeCharacter.avatar && !avatarErrorMap[activeCharacter.id]"
              :src="activeCharacter.avatar"
              :alt="activeCharacter.name"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="avatarErrorMap[activeCharacter.id] = true"
            />
            <img
              v-else-if="activeChild && activeChild.avatar"
              :src="activeChild.avatar"
              :alt="activeChild.name"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
            />
            <User v-else :size="14" />
          </div>
          <div class="min-w-0 text-center">
            <h1 class="text-sm font-semibold text-theme-ink truncate">
              {{ activeCharacter ? activeCharacter.name : activeChild ? activeChild.name : activeGroup?.name }}
            </h1>
            <p
              v-if="isReplying || isTypingDelivering"
              class="text-[10.5px] font-medium text-theme-accent-deep truncate"
            >
              {{
                activeGroup && typingSpeakerName
                  ? `${typingSpeakerName} 正在输入…`
                  : '对方正在输入…'
              }}
            </p>
            <p v-else-if="activeCharacter" class="text-[10px] text-theme-ink-muted truncate">
              {{ activeCharacterArchiveName }}{{ activeUserMask ? ` · ${activeUserMask.name}` : '' }}
            </p>
            <p v-else-if="activeChild" class="text-[10px] text-theme-ink-muted truncate">
              {{ getChildStageLabel(activeChild.stage) }} · 来自 {{ activeChild.parentCharacterName }} 的小家
            </p>
            <p v-else-if="activeGroup" class="text-[10px] text-theme-ink-muted truncate tabular-nums">
              {{ activeGroup.memberIds.length + familyGroupChildren.length }}人群聊{{ activeUserMask ? ` · ${activeUserMask.name}` : '' }}
            </p>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <button
            v-if="activeCharacter"
            type="button"
            title="变量与数值控制台"
            aria-label="变量与数值控制台"
            class="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors active:scale-95"
            :class="
              showVariableInspector
                ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                : 'border-theme-border bg-theme-tint text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="showVariableInspector = true"
          >
            <SlidersHorizontal :size="15" />
          </button>

          <button
            v-if="activeCharacter || activeGroup"
            type="button"
            title="绑定用户面具"
            aria-label="绑定用户面具"
            class="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors active:scale-95"
            :class="
              activeBoundMaskId && activeBoundMaskId !== 'none'
                ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                : 'border-theme-border bg-theme-tint text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="showMaskPicker = true"
          >
            <VenetianMask :size="15" />
          </button>

          <button
            v-if="activeCharacter || activeGroup"
            type="button"
            title="总结记忆"
            aria-label="总结记忆"
            :disabled="isSummarizing"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95 disabled:opacity-50"
            @click="handleSummarizeInChat"
          >
            <RefreshCw :size="14" :class="isSummarizing ? 'animate-spin' : ''" />
          </button>

          <button
            type="button"
            title="外观与聊天导出"
            aria-label="外观与聊天导出"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors active:scale-95"
            :class="
              showRoomSheet
                ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                : 'border-theme-border bg-theme-tint text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="showRoomSheet = true"
          >
            <Palette :size="15" />
          </button>
        </div>
      </div>

      <!-- Compact Live Variable Strip for Single Chat -->
      <button
        v-if="activeCharacter && activeChatHudSummaries.length > 0"
        type="button"
        class="relative z-10 flex w-full shrink-0 items-center justify-between gap-2 border-b border-theme-border bg-theme-surface-soft/90 px-3.5 py-1.5 text-left text-[11px] backdrop-blur-xs hover:bg-theme-tint-hover/40"
        @click="showVariableInspector = true"
      >
        <span class="min-w-0 flex-1 truncate text-theme-ink tabular-nums">
          {{ activeChatHudSummaries.join(' · ') }}
        </span>
        <span class="shrink-0 whitespace-nowrap font-medium text-theme-accent-deep">
          校准
        </span>
      </button>

      <!-- Summary Status Banner -->
      <div
        v-if="summaryBanner"
        class="relative z-10 shrink-0 border-b border-theme-border bg-theme-tint/85 px-4 py-1.5 text-center text-xs text-theme-accent-deep backdrop-blur-sm"
      >
        {{ summaryBanner }}
      </div>

      <!-- API / Reply Error Banner -->
      <div
        v-if="replyError"
        class="relative z-10 flex shrink-0 items-center justify-between gap-2 border-b border-[#E8D6D3] bg-[#F7ECEA] px-3 py-1.5 text-xs text-[#8C453E]"
      >
        <span class="min-w-0 flex-1 truncate">{{ replyError }}</span>
        <button
          type="button"
          aria-label="关闭提示"
          class="shrink-0 p-1 text-[#8C453E]"
          @click="replyError = ''"
        >
          <X :size="14" />
        </button>
      </div>

      <!-- Message List -->
      <div
        ref="messageListRef"
        class="chat-message-list relative z-10 flex-1 overflow-y-auto overscroll-contain px-3.5 py-4"
        @click.self="selectedMessageId = null; confirmingRecallId = null"
      >
        <div
          v-if="activeMessages.length === 0"
          class="flex h-full flex-col items-center justify-center text-center"
        >
          <div class="flex h-14 w-14 items-center justify-center rounded-[20px] border border-theme-border bg-theme-tint text-theme-ink-muted">
            <Baby v-if="activeChild" :size="24" :stroke-width="1.8" />
            <MessageCircle v-else-if="activeCharacter" :size="24" :stroke-width="1.8" />
            <Users v-else :size="24" :stroke-width="1.8" />
          </div>
          <p class="mt-3 text-sm text-theme-ink-muted">
            {{
              activeChild
                ? `${activeChild.name}（${getChildStageLabel(activeChild.stage)}）的小窗已开启`
                : activeCharacter
                  ? '单人聊天室已就绪'
                  : '群聊聊天室已就绪'
            }}
          </p>
          <div
            v-if="activeCharacter"
            class="mt-4 flex flex-col items-center gap-2"
          >
            <template v-if="availableCardGreetings.length > 0">
              <button
                type="button"
                class="min-h-[40px] rounded-xl border border-theme-border bg-theme-tint px-4 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
                @click="sendGreetingFromCard"
              >
                载入角色开场白{{ availableCardGreetings.length > 1 ? ` (${selectedGreetingIndex + 1}/${availableCardGreetings.length})` : '' }}
              </button>
              <div v-if="availableCardGreetings.length > 1" class="flex items-center gap-2 text-[11px] text-theme-ink-muted">
                <button type="button" class="rounded-lg border border-theme-border bg-theme-surface px-2 py-0.5 hover:bg-theme-tint-hover" @click="cycleGreetingOption(-1)">
                  上一条备选
                </button>
                <button type="button" class="rounded-lg border border-theme-border bg-theme-surface px-2 py-0.5 hover:bg-theme-tint-hover" @click="cycleGreetingOption(1)">
                  下一条备选
                </button>
              </div>
            </template>
            <button
              type="button"
              :disabled="isReplying || isTypingDelivering"
              class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-theme-accent/50 bg-theme-surface px-4 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-45"
              @click="triggerProactiveTopicNow"
            >
              <Sparkles :size="14" />
              <span>让TA主动找个新话题</span>
            </button>
          </div>
        </div>

        <div v-else>
          <template
            v-for="(msg, msgIdx) in activeMessages"
            :key="msg.id"
          >
            <!-- Time Gap Divider -->
            <div
              v-if="shouldShowTimeDivider(msg, msgIdx)"
              class="my-3 text-center text-[11px] text-theme-ink-muted tabular-nums"
            >
              {{ formatChatDividerTime(msg.createdAt) }}
            </div>

            <div
              class="flex flex-col"
              :class="[
                msg.senderRole === 'user' ? 'items-end' : 'items-start',
                isGroupedWithPrev(msg, msgIdx) ? 'mt-1' : 'mt-3.5',
              ]"
            >
              <!-- Sender header row (hidden when consecutively grouped) -->
              <div
                v-if="!isGroupedWithPrev(msg, msgIdx)"
                class="mb-1 flex items-center gap-1.5 text-[11px] text-theme-ink-muted"
                :class="msg.senderRole === 'user' ? 'flex-row-reverse' : 'flex-row'"
              >
                <div
                  v-if="msg.senderRole === 'character'"
                  class="chat-sender-avatar flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-md border border-theme-border bg-theme-tint text-theme-ink-muted"
                >
                  <img
                    v-if="(activeCharacter?.avatar || activeChild?.avatar || getMemberAvatar(msg.senderId)) && !avatarErrorMap[msg.senderId || activeCharacter?.id || activeChild?.id || '']"
                    :src="activeCharacter?.avatar || activeChild?.avatar || getMemberAvatar(msg.senderId)"
                    :alt="msg.senderName"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                    @error="avatarErrorMap[msg.senderId || activeCharacter?.id || activeChild?.id || ''] = true"
                  />
                  <User v-else :size="11" />
                </div>
                <span class="chat-sender-name">{{ msg.senderName }}</span>
                <span class="text-[10px] opacity-75 tabular-nums">{{ formatBubbleTime(msg.createdAt) }}</span>
              </div>

            <!-- Message Bubble Body (click to toggle action menu) -->
            <div
              :class="
                (!msg.messageType || msg.messageType === 'text') &&
                containsRichHtmlCard(renderDisplayText(msg, msgIdx))
                  ? 'w-full max-w-[92%]'
                  : 'max-w-[82%]'
              "
            >
              <!-- 1. Voice Bubble -->
              <div
                v-if="msg.messageType === 'voice'"
                class="cursor-pointer rounded-2xl border px-3.5 py-2.5 transition-colors"
                :class="
                  msg.senderRole === 'user'
                    ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                    : 'border-theme-border bg-theme-surface text-theme-ink'
                "
                @click="togglePlayVoice(msg)"
              >
                <div class="flex min-w-[130px] items-center justify-between gap-3">
                  <div class="flex items-center gap-2">
                    <span
                      class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                      :class="msg.senderRole === 'user' ? 'bg-theme-bg/20' : 'bg-theme-tint text-theme-accent-deep'"
                    >
                      <RefreshCw v-if="synthesizingVoiceId === msg.id" :size="13" class="animate-spin" />
                      <Pause v-else-if="playingVoiceId === msg.id" :size="13" />
                      <Play v-else :size="13" />
                    </span>
                    <div class="flex items-end gap-0.5 h-4" aria-hidden="true">
                      <span
                        v-for="bar in [10, 16, 12, 18, 9, 14]"
                        :key="bar"
                        class="w-0.5 rounded-full transition-opacity"
                        :class="[
                          msg.senderRole === 'user' ? 'bg-theme-bg/85' : 'bg-theme-accent',
                          playingVoiceId === msg.id ? 'opacity-100' : 'opacity-65',
                        ]"
                        :style="{ height: `${bar}px` }"
                      />
                    </div>
                  </div>
                  <span class="text-xs font-medium tabular-nums">
                    {{ msg.voiceDuration ?? 3 }}"
                  </span>
                </div>

                <p
                  v-if="expandedVoiceTextMap[msg.id]"
                  class="mt-2 border-t pt-1.5 text-xs leading-relaxed"
                  :class="
                    msg.senderRole === 'user'
                      ? 'border-[#F4F8FE]/25 text-theme-on-accent/95'
                      : 'border-dashed border-theme-border text-theme-accent-deep'
                  "
                >
                  {{ msg.content }}
                </p>
              </div>

              <!-- 2. Transfer Card -->
              <div
                v-else-if="msg.messageType === 'transfer'"
                class="w-[228px] overflow-hidden rounded-2xl border shadow-[0_4px_12px_rgba(46,58,70,0.06)]"
                :class="
                  msg.transferStatus === 'accepted' || msg.transferStatus === 'declined'
                    ? 'border-theme-border bg-theme-surface-soft'
                    : 'border-theme-border bg-theme-tint'
                "
              >
                <div class="flex items-center gap-2.5 px-3.5 py-3">
                  <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-theme-accent text-theme-on-accent">
                    <ArrowLeftRight :size="16" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold text-theme-ink tabular-nums">
                      ¥{{ (msg.transferAmount ?? 0).toFixed(2) }}
                    </p>
                    <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
                      {{ msg.transferNote || msg.content }}
                    </p>
                  </div>
                </div>

                <div class="flex items-center justify-between border-t border-dashed border-theme-border bg-theme-surface/75 px-3 py-2 text-[11px]">
                  <span class="text-theme-ink-muted">
                    {{
                      msg.transferStatus === 'accepted'
                        ? '已收款'
                        : msg.transferStatus === 'declined'
                          ? '已退回'
                          : '待确认收款'
                    }}
                  </span>
                  <div
                    v-if="(msg.transferStatus ?? 'pending') === 'pending'"
                    class="flex items-center gap-1.5"
                  >
                    <button
                      type="button"
                      class="rounded-lg bg-theme-accent px-2 py-1 font-medium text-theme-on-accent"
                      @click.stop="handleTransferAction(msg, 'accepted')"
                    >
                      收款
                    </button>
                    <button
                      type="button"
                      class="rounded-lg border border-theme-border bg-theme-surface px-2 py-1 font-medium text-theme-ink-muted"
                      @click.stop="handleTransferAction(msg, 'declined')"
                    >
                      退回
                    </button>
                  </div>
                </div>
              </div>

              <!-- 3. Sticker Message -->
              <div
                v-else-if="msg.messageType === 'sticker'"
                class="flex flex-col items-center rounded-2xl border border-theme-border bg-theme-surface p-2 shadow-[0_3px_10px_rgba(46,58,70,0.05)]"
              >
                <img
                  v-if="msg.stickerUrl && !stickerErrorMap[msg.id]"
                  :src="msg.stickerUrl"
                  :alt="msg.stickerName || msg.content"
                  referrerPolicy="no-referrer"
                  class="h-24 w-24 rounded-xl object-contain"
                  @error="stickerErrorMap[msg.id] = true"
                />
                <div
                  v-else
                  class="flex h-20 w-24 flex-col items-center justify-center rounded-xl bg-theme-tint text-theme-accent-deep"
                >
                  <Smile :size="24" />
                  <span class="mt-1 text-[11px]">{{ msg.stickerName || msg.content }}</span>
                </div>
                <span class="mt-1 text-[11px] text-theme-ink-muted">
                  {{ msg.stickerName || msg.content }}
                </span>
              </div>

              <!-- 4. Generated Image Bubble -->
              <div
                v-else-if="msg.messageType === 'image'"
                class="w-[220px] overflow-hidden rounded-2xl border border-theme-border bg-theme-surface shadow-[0_3px_12px_rgba(46,58,70,0.06)]"
              >
                <img
                  v-if="msg.imageUrl && !imageErrorMap[msg.id]"
                  :src="msg.imageUrl"
                  :alt="msg.imagePrompt || msg.content"
                  referrerPolicy="no-referrer"
                  class="aspect-square w-full object-cover"
                  @error="imageErrorMap[msg.id] = true"
                />
                <div
                  v-else
                  class="flex aspect-square w-full flex-col items-center justify-center bg-theme-tint px-3 text-center text-theme-accent-deep"
                >
                  <ImageIcon :size="26" />
                  <span class="mt-1.5 text-[11px] leading-snug">
                    {{ msg.imagePrompt || msg.content }}
                  </span>
                </div>
                <p
                  v-if="msg.imageUrl && !imageErrorMap[msg.id] && (msg.imagePrompt || msg.content)"
                  class="border-t border-dashed border-theme-border px-2.5 py-1.5 text-[11px] text-theme-ink-muted truncate"
                >
                  {{ msg.imagePrompt || msg.content }}
                </p>
              </div>

              <!-- 5. Rich HTML / Interactive Sandbox Card or Plain Text Bubble -->
              <div
                v-else-if="containsRichHtmlCard(renderDisplayText(msg, msgIdx))"
                class="w-full cursor-pointer px-3 py-2.5 text-sm leading-relaxed transition-all"
                :class="getBubbleStyleClass(msg.senderRole)"
                :style="getBubbleInlineStyle(msg.senderRole)"
                @click="toggleMessageMenu(msg.id)"
              >
                <StoryMixedContent
                  :raw-content="renderDisplayText(msg, msgIdx)"
                  :scope-id="`chat-msg-${msg.id}`"
                  theme-id="cream_journal"
                  :char-name="activeRoomSpeaker?.name || 'TA'"
                  :user-name="activeUserMask?.name?.trim() || '我'"
                  :hide-status-bar="false"
                  :dialogue-highlight="false"
                  :quote-color="activeRoomVisual.quoteTextColor || ''"
                  :italics-color="activeRoomVisual.italicsTextColor || ''"
                  @bridge-command="handleChatBridgeCommand"
                />
              </div>

              <div
                v-else
                class="cursor-pointer px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words transition-all"
                :class="getBubbleStyleClass(msg.senderRole)"
                :style="getBubbleInlineStyle(msg.senderRole)"
                @click="toggleMessageMenu(msg.id)"
              >
                <span
                  v-for="(tok, tIdx) in tokenizeChatInline(renderDisplayText(msg, msgIdx))"
                  :key="tIdx"
                  :class="
                    tok.kind === 'quote'
                      ? 'chat-quote-text'
                      : tok.kind === 'italics'
                        ? 'chat-italics-text italic'
                        : ''
                  "
                  :style="
                    tok.kind === 'quote' && activeRoomVisual.quoteTextColor
                      ? { color: activeRoomVisual.quoteTextColor }
                      : tok.kind === 'italics' && activeRoomVisual.italicsTextColor
                        ? { color: activeRoomVisual.italicsTextColor }
                        : undefined
                  "
                  >{{ tok.text }}</span
                >
              </div>

              <!-- Optional Translated Content -->
              <div
                v-if="msg.translatedContent"
                class="mt-1.5 rounded-xl border border-theme-border bg-theme-surface-soft/90 px-3 py-2 text-xs leading-relaxed text-theme-ink"
              >
                <div class="mb-1 flex items-center justify-between gap-2 text-[10px] text-theme-ink-muted">
                  <span class="flex items-center gap-1 font-medium text-theme-accent-deep">
                    <Languages :size="11" />
                    译文
                  </span>
                  <button
                    type="button"
                    aria-label="隐藏译文"
                    class="rounded px-1 hover:bg-theme-tint-hover"
                    @click.stop="clearMessageTranslation(msg.id)"
                  >
                    收起
                  </button>
                </div>
                <p class="whitespace-pre-wrap break-words">{{ msg.translatedContent }}</p>
              </div>

              <!-- Subtle Variable Delta Indicator -->
              <p
                v-if="msg.senderRole === 'character' && msg.varChanges && msg.varChanges.length > 0"
                class="mt-1 px-1 text-[10.5px] leading-snug text-theme-ink-muted tabular-nums"
              >
                {{
                  msg.varChanges
                    .map((ch) =>
                      ch.blockedByLock
                        ? `${ch.label} ${ch.oldValue}(已锁拦截)`
                        : `${ch.label} ${ch.oldValue}→${ch.newValue}${typeof ch.delta === 'number' && ch.delta !== 0 ? `(${ch.delta > 0 ? `+${ch.delta}` : ch.delta})` : ''}`
                    )
                    .join(' · ')
                }}
              </p>

              <!-- Version Switcher (preserved old versions on Regenerate) + Message Action Trigger -->
              <div
                class="mt-1 flex items-center gap-2 text-[11px] text-theme-ink-muted"
                :class="msg.senderRole === 'user' ? 'justify-end' : 'justify-start'"
              >
                <div
                  v-if="msg.senderRole === 'character' && msg.variants && msg.variants.length > 1"
                  class="flex items-center gap-1 rounded-lg border border-theme-border bg-theme-surface px-1.5 py-0.5 tabular-nums"
                >
                  <button
                    type="button"
                    aria-label="上一版本"
                    class="p-0.5 text-theme-accent-deep hover:text-theme-ink"
                    @click.stop="handleSwitchVariant(msg.id, -1)"
                  >
                    <ChevronLeft :size="12" />
                  </button>
                  <span>{{ (msg.activeVariantIndex ?? 0) + 1 }} / {{ msg.variants.length }}</span>
                  <button
                    type="button"
                    aria-label="下一版本"
                    class="p-0.5 text-theme-accent-deep hover:text-theme-ink"
                    @click.stop="handleSwitchVariant(msg.id, 1)"
                  >
                    <ChevronRight :size="12" />
                  </button>
                </div>

                <button
                  type="button"
                  :aria-label="selectedMessageId === msg.id ? '收起消息操作' : '消息操作'"
                  class="flex h-6 w-6 items-center justify-center rounded-md text-theme-ink-muted/75 transition-colors hover:bg-theme-tint-hover hover:text-theme-ink"
                  @click.stop="toggleMessageMenu(msg.id)"
                >
                  <X v-if="selectedMessageId === msg.id" :size="12" />
                  <MoreHorizontal v-else :size="13" />
                </button>
              </div>

              <!-- Per-Message Action Bar: 复制 / 编辑 / 翻译 / 重生成 / 撤回 / 删除 -->
              <div
                v-if="selectedMessageId === msg.id"
                class="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-theme-border bg-theme-surface/95 p-1.5 text-xs shadow-xs backdrop-blur-sm"
              >
                <button
                  v-if="msg.content"
                  type="button"
                  class="flex items-center gap-1 rounded-lg px-2 py-1 text-theme-accent-deep hover:bg-theme-tint-hover"
                  @click="copyMessageContent(msg)"
                >
                  <Check v-if="copiedMessageId === msg.id" :size="12" />
                  <Copy v-else :size="12" />
                  <span>{{ copiedMessageId === msg.id ? '已复制' : '复制' }}</span>
                </button>

                <button
                  type="button"
                  class="flex items-center gap-1 rounded-lg px-2 py-1 text-theme-accent-deep hover:bg-theme-tint-hover"
                  @click="openEditMessage(msg)"
                >
                  <Edit3 :size="12" />
                  <span>编辑</span>
                </button>

                <button
                  v-if="!msg.messageType || msg.messageType === 'text' || msg.messageType === 'voice'"
                  type="button"
                  :disabled="translatingMessageId === msg.id"
                  class="flex items-center gap-1 rounded-lg px-2 py-1 text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-50"
                  @click="handleTranslateMessage(msg)"
                >
                  <Languages :size="12" />
                  <span>{{ translatingMessageId === msg.id ? '翻译中' : '翻译' }}</span>
                </button>

                <button
                  v-if="msg.senderRole === 'character'"
                  type="button"
                  :disabled="isReplying"
                  class="flex items-center gap-1 rounded-lg px-2 py-1 text-theme-accent-deep hover:bg-theme-tint-hover disabled:opacity-50"
                  @click="regenerateMessage(msg)"
                >
                  <RotateCcw :size="12" />
                  <span>重生成</span>
                </button>

                <button
                  v-if="confirmingRecallId !== msg.id"
                  type="button"
                  class="flex items-center gap-1 rounded-lg px-2 py-1 text-[#8A6240] hover:bg-theme-tint-hover"
                  @click="confirmingRecallId = msg.id"
                >
                  <Undo2 :size="12" />
                  <span>撤回</span>
                </button>
                <button
                  v-else
                  type="button"
                  class="flex items-center gap-1 rounded-lg bg-[#8A6240] px-2 py-1 font-medium text-theme-on-accent"
                  @click="handleConfirmRecall(msg.id)"
                >
                  <Undo2 :size="12" />
                  <span>确认撤回(清后续)</span>
                </button>

                <button
                  type="button"
                  class="flex items-center gap-1 rounded-lg px-2 py-1 text-[#B4534B] hover:bg-[#F7ECEA]"
                  @click="handleDeleteMessage(msg.id)"
                >
                  <Trash2 :size="12" />
                  <span>删除</span>
                </button>
              </div>
            </div>
          </div>
          </template>

          <!-- Typing / Waiting Bubble -->
          <div v-if="isReplying || isTypingDelivering" class="mt-3.5 flex items-center gap-2">
            <div
              class="flex items-center gap-1.5 px-3.5 py-3"
              :class="getBubbleStyleClass('character')"
              :style="getBubbleInlineStyle('character')"
              aria-label="对方正在输入"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-current opacity-65 motion-safe:animate-bounce" style="animation-delay: 0ms" />
              <span class="h-1.5 w-1.5 rounded-full bg-current opacity-65 motion-safe:animate-bounce" style="animation-delay: 150ms" />
              <span class="h-1.5 w-1.5 rounded-full bg-current opacity-65 motion-safe:animate-bounce" style="animation-delay: 300ms" />
            </div>
          </div>
        </div>
      </div>

      <!-- Plus Expansion Tray -->
      <div
        v-if="showPlusTray"
        class="relative z-10 shrink-0 space-y-2 border-t border-theme-border bg-theme-surface-soft/90 px-3 py-3 backdrop-blur-md"
      >
        <button
          v-if="activeCharacter"
          type="button"
          :disabled="isReplying || isTypingDelivering"
          class="flex min-h-[40px] w-full items-center justify-between rounded-2xl border border-theme-accent/45 bg-theme-tint px-3.5 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-50"
          @click="triggerProactiveTopicNow"
        >
          <span class="flex items-center gap-1.5">
            <Sparkles :size="15" />
            <span>让 {{ activeCharacter.name }} 主动找新话题</span>
          </span>
          <span class="text-[11px] text-theme-ink-muted">
            {{ proactiveFrequencyStatusText }}
          </span>
        </button>

        <div class="grid grid-cols-3 gap-2">
          <button
            type="button"
            :disabled="isReplying || isTypingDelivering"
            class="flex flex-col items-center gap-1 rounded-2xl border border-theme-border bg-theme-surface py-2.5 text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-50"
            @click="
              activeGroup
                ? (activeComposer = 'group_speaker')
                : triggerAiReply()
            "
          >
            <MessageCircle :size="17" />
            <span class="whitespace-nowrap">{{ activeGroup ? '选成员回复' : '让TA回复' }}</span>
          </button>

          <button
            type="button"
            :disabled="!lastCharacterMessage || isReplying || isTypingDelivering"
            class="flex flex-col items-center gap-1 rounded-2xl border border-theme-border bg-theme-surface py-2.5 text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-45"
            @click="lastCharacterMessage && regenerateMessage(lastCharacterMessage)"
          >
            <RotateCcw :size="17" />
            <span class="whitespace-nowrap">重生成</span>
          </button>

          <button
            type="button"
            class="flex flex-col items-center gap-1 rounded-2xl border border-theme-border bg-theme-surface py-2.5 text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
            @click="activeComposer = 'voice'"
          >
            <Mic :size="17" />
            <span class="whitespace-nowrap">语音</span>
          </button>

          <button
            type="button"
            class="flex flex-col items-center gap-1 rounded-2xl border border-theme-border bg-theme-surface py-2.5 text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
            @click="activeComposer = 'transfer'"
          >
            <Wallet :size="17" />
            <span class="whitespace-nowrap">转账</span>
          </button>

          <button
            type="button"
            class="flex flex-col items-center gap-1 rounded-2xl border border-theme-border bg-theme-surface py-2.5 text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
            @click="activeComposer = 'sticker'"
          >
            <Smile :size="17" />
            <span class="whitespace-nowrap">表情包</span>
          </button>

          <button
            type="button"
            class="flex flex-col items-center gap-1 rounded-2xl border border-theme-border bg-theme-surface py-2.5 text-[11px] font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
            @click="activeComposer = 'image'"
          >
            <ImageIcon :size="17" />
            <span class="whitespace-nowrap">生图</span>
          </button>
        </div>
      </div>

      <!-- Segmented Status / Burst Queue Strip -->
      <div
        v-if="isTypingDelivering || (isManualTriggerMode && pendingUserCount > 0 && !isReplying)"
        class="relative z-10 flex shrink-0 items-center justify-between gap-2 border-t border-theme-border bg-theme-surface-soft/92 px-3.5 py-1.5 text-[11px] backdrop-blur-md"
      >
        <template v-if="isTypingDelivering">
          <span class="min-w-0 flex-1 truncate font-medium text-theme-accent-deep">
            {{ typingSpeakerName ? `${typingSpeakerName} 正在逐条发送…` : '对方正在逐条发送…' }} · 剩 {{ pendingDeliveryRemaining }} 条
          </span>
          <button
            type="button"
            class="flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg border border-theme-border bg-theme-surface px-2 font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="flushPendingDelivery"
          >
            <FastForward :size="12" />
            <span>跳过等待</span>
          </button>
        </template>
        <template v-else>
          <span class="min-w-0 flex-1 truncate text-theme-ink-muted">
            已攒 <strong class="text-theme-ink tabular-nums">{{ pendingUserCount }}</strong> 条连发消息 · 点击「让TA回」一并读取
          </span>
          <button
            type="button"
            class="min-h-[28px] shrink-0 rounded-lg border border-theme-accent/60 bg-theme-tint px-2.5 font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="triggerAiReply()"
          >
            让TA回复
          </button>
        </template>
      </div>

      <!-- Quick Reply Strip -->
      <div
        v-if="activeQuickReplies.length > 0 && !showPlusTray"
        class="relative z-10 flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-theme-border bg-theme-surface-soft/85 px-3 py-1.5 backdrop-blur-md"
      >
        <button
          v-for="qr in activeQuickReplies"
          :key="qr.id"
          type="button"
          :disabled="isReplying || isTypingDelivering"
          class="min-h-[30px] shrink-0 whitespace-nowrap rounded-xl border border-theme-border bg-theme-surface px-2.5 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95 disabled:opacity-45"
          @click="handleQuickReplyTap(qr)"
        >
          {{ qr.label }}
        </button>
      </div>

      <!-- Message Input Bar -->
      <form
        class="chat-input-bar relative z-10 flex shrink-0 items-center gap-1.5 border-t border-theme-border bg-theme-surface-soft/88 px-2.5 pb-14 pt-2 backdrop-blur-md"
        @submit.prevent="sendTextMessage"
      >
        <button
          type="button"
          aria-label="展开聊天工具栏"
          class="flex h-11 w-10 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-surface text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
          @click="showPlusTray = !showPlusTray"
        >
          <X v-if="showPlusTray" :size="18" />
          <Plus v-else :size="18" />
        </button>

        <input
          v-model="draftMessage"
          type="text"
          :placeholder="isManualTriggerMode ? '可连发多条，再点右侧让TA读...' : '输入消息...'"
          class="chat-input-field min-h-[44px] min-w-0 flex-1 rounded-2xl border border-theme-border bg-theme-bg/90 px-3 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
        />

        <button
          type="submit"
          aria-label="发送"
          class="chat-send-btn flex h-11 w-10 shrink-0 items-center justify-center rounded-2xl bg-theme-accent text-theme-on-accent transition-colors duration-150 hover:bg-theme-accent-deep active:scale-95 disabled:opacity-45"
          :disabled="!draftMessage.trim() || (!isManualTriggerMode && (isReplying || isTypingDelivering))"
        >
          <Send :size="16" :stroke-width="2" />
        </button>

        <button
          v-if="isManualTriggerMode"
          type="button"
          title="让 AI 读取已发消息并回复"
          aria-label="触发对方读取回复"
          :disabled="isReplying || isTypingDelivering"
          class="flex h-11 shrink-0 items-center justify-center gap-1 rounded-2xl border px-2.5 text-xs font-medium whitespace-nowrap transition-colors active:scale-95 disabled:opacity-45"
          :class="
            pendingUserCount > 0
              ? 'border-theme-accent bg-theme-tint text-theme-accent-deep hover:bg-theme-tint-hover'
              : 'border-theme-border bg-theme-surface text-theme-ink-muted hover:text-theme-ink'
          "
          @click="triggerAiReply()"
        >
          <MessageCircle :size="15" />
          <span v-if="pendingUserCount > 0" class="tabular-nums">{{ pendingUserCount }}</span>
          <span v-else>回</span>
        </button>
      </form>
    </template>

    <!-- Create Group View -->
    <template v-else-if="creatingGroup">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95"
          @click="creatingGroup = false"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">取消</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">
          新建群聊
        </h1>

        <button
          type="button"
          class="min-h-[44px] rounded-xl bg-theme-accent px-4 text-sm font-medium text-theme-on-accent transition-colors hover:bg-theme-accent-deep disabled:opacity-45"
          :disabled="selectedMemberIds.length === 0"
          @click="confirmCreateGroup"
        >
          <span class="whitespace-nowrap shrink-0">创建</span>
        </button>
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            群聊名称
          </label>
          <input
            v-model="newGroupName"
            type="text"
            placeholder="例如：海边小屋群聊"
            class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-surface-soft/60 px-3 py-2.5 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            选择通讯录角色成员
          </label>
          <p
            v-if="characters.length === 0"
            class="mt-2 rounded-xl border border-dashed border-theme-border px-3 py-4 text-center text-xs text-theme-ink-muted"
          >
            通讯录暂无角色，请先前往「通讯录」创建角色
          </p>

          <div v-else class="mt-2 space-y-2">
            <button
              v-for="char in characters"
              :key="char.id"
              type="button"
              class="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-3 py-2 text-left transition-colors"
              :class="
                selectedMemberIds.includes(char.id)
                  ? 'border-theme-accent bg-theme-tint'
                  : 'border-theme-border bg-theme-surface-soft/70'
              "
              @click="toggleGroupMember(char.id)"
            >
              <span class="text-sm font-medium text-theme-ink truncate">
                {{ char.name }}
              </span>
              <span
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                :class="
                  selectedMemberIds.includes(char.id)
                    ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                    : 'border-theme-border'
                "
              >
                <Check v-if="selectedMemberIds.includes(char.id)" :size="13" :stroke-width="2.5" />
              </span>
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Chat List View (Single & Group Tabs) -->
    <template v-else>
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
          @click="emit('back')"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">
          聊天
        </h1>

        <button
          v-if="chatTab === 'group'"
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
          @click="startCreateGroup"
        >
          <Plus :size="16" :stroke-width="2.2" />
          <span class="whitespace-nowrap shrink-0">建群</span>
        </button>
        <button
          v-else
          type="button"
          title="角色主动找话题设置"
          aria-label="角色主动找话题设置"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
          @click="showProactiveSettingsSheet = true"
        >
          <Bell v-if="isProactiveEnabled" :size="15" />
          <BellOff v-else :size="15" class="text-theme-ink-muted" />
          <span class="whitespace-nowrap shrink-0">主动</span>
        </button>
      </div>

      <!-- Segmented Switch & Search: 单人 / 群聊 -->
      <div class="shrink-0 space-y-2.5 px-4 pt-3">
        <div class="grid grid-cols-2 gap-1 rounded-2xl bg-theme-surface-muted p-1">
          <button
            type="button"
            class="min-h-[40px] rounded-xl text-sm font-medium transition-all duration-150"
            :class="
              chatTab === 'single'
                ? 'bg-theme-bg text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="chatTab = 'single'"
          >
            <span class="whitespace-nowrap shrink-0">单人</span>
          </button>

          <button
            type="button"
            class="min-h-[40px] rounded-xl text-sm font-medium transition-all duration-150"
            :class="
              chatTab === 'group'
                ? 'bg-theme-bg text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="chatTab = 'group'"
          >
            <span class="whitespace-nowrap shrink-0">群聊</span>
          </button>
        </div>

        <label class="relative block">
          <Search :size="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-theme-ink-muted" />
          <input
            v-model="chatListSearch"
            type="text"
            placeholder="搜索联系人、群聊或最近消息..."
            class="min-h-[38px] w-full rounded-xl border border-theme-border bg-theme-surface/90 pl-9 pr-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </label>
      </div>

      <!-- Single Chat List -->
      <div
        v-if="chatTab === 'single'"
        class="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5"
      >
        <div
          v-if="characters.length === 0 && enabledChatChildren.length === 0"
          class="flex h-full flex-col items-center justify-center py-8 text-center"
        >
          <div class="flex h-15 w-15 items-center justify-center rounded-[20px] border border-theme-border bg-theme-tint text-theme-ink-muted">
            <MessageCircle :size="26" :stroke-width="1.8" />
          </div>
          <h2 class="mt-4 text-base font-semibold text-theme-ink">
            暂无单人对话
          </h2>
          <p class="mt-1.5 max-w-[230px] text-sm leading-relaxed text-theme-ink-muted">
            请先前往「通讯录」创建单人角色，即可在此进入聊天室
          </p>
        </div>

        <div
          v-else-if="sortedFilteredSingles.length === 0 && sortedFilteredEnabledChildren.length === 0"
          class="py-10 text-center text-xs text-theme-ink-muted"
        >
          未找到匹配的联系人或聊天记录
        </div>

        <div v-else class="space-y-2.5">
          <button
            v-for="char in sortedFilteredSingles"
            :key="char.id"
            type="button"
            class="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-theme-border bg-theme-surface-soft/75 p-3 text-left transition-colors duration-150 hover:bg-theme-tint-hover active:scale-[0.99]"
            @click="openSingleChat(char.id)"
          >
            <div class="relative shrink-0">
              <div class="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-tint text-theme-ink-muted">
                <img
                  v-if="char.avatar && !avatarErrorMap[char.id]"
                  :src="char.avatar"
                  :alt="char.name"
                  referrerPolicy="no-referrer"
                  class="h-full w-full object-cover"
                  @error="avatarErrorMap[char.id] = true"
                />
                <User v-else :size="22" :stroke-width="1.8" />
              </div>
              <span
                v-if="(proactiveUnreadByChar[char.id] ?? 0) > 0"
                class="pointer-events-none absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-theme-surface bg-[#DC4C42] px-1 text-[10px] font-semibold text-white tabular-nums"
              >
                {{ (proactiveUnreadByChar[char.id] ?? 0) > 99 ? '99+' : proactiveUnreadByChar[char.id] }}
              </span>
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-1.5">
                  <h2 class="text-sm font-semibold text-theme-ink truncate">
                    {{ char.name }}
                  </h2>
                  <span v-if="char.relationToUser" class="shrink-0 text-[11px] text-theme-ink-muted">
                    · {{ char.relationToUser }}
                  </span>
                </div>
                <span class="shrink-0 text-[11px] text-theme-ink-muted tabular-nums">
                  {{ formatListTimestamp(getSingleLastTime(char.id)) }}
                </span>
              </div>
              <div class="mt-0.5 flex items-center justify-between gap-2">
                <p class="min-w-0 flex-1 text-xs text-theme-ink-muted truncate">
                  {{ getLastSinglePreview(char.id) }}
                </p>
                <span
                  v-if="getSingleMessageCount(char.id) > 0"
                  class="shrink-0 text-[10px] text-theme-ink-muted tabular-nums"
                >
                  {{ getSingleMessageCount(char.id) }}条
                </span>
              </div>
            </div>
          </button>

          <!-- Optional Child Standalone Chats (when chatEnabled is toggled on) -->
          <div v-if="sortedFilteredEnabledChildren.length > 0" class="pt-2">
            <div class="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-medium text-theme-ink-muted">
              <Baby :size="12" class="text-[#C2787F]" />
              <span>小岛宝宝私聊（可选开启）</span>
            </div>
            <div class="space-y-2">
              <button
                v-for="kid in sortedFilteredEnabledChildren"
                :key="kid.id"
                type="button"
                class="flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-[#EED9DB] bg-[#FDF7F7] p-3 text-left transition-colors hover:bg-[#FAF0F1] active:scale-[0.99]"
                @click="openChildChat(kid.id)"
              >
                <div class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#FDF0F3] shadow-xs">
                  <img
                    :src="kid.avatar"
                    :alt="kid.name"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                  />
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex min-w-0 items-center gap-1.5">
                      <h2 class="text-sm font-semibold text-theme-ink truncate">{{ kid.name }}</h2>
                      <span class="shrink-0 text-[10px] font-medium text-[#A05B62]">
                        · {{ getChildStageLabel(kid.stage) }}
                      </span>
                    </div>
                    <span class="shrink-0 text-[11px] text-theme-ink-muted tabular-nums">
                      {{ formatListTimestamp(getChildLastTime(kid.id)) }}
                    </span>
                  </div>
                  <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
                    {{ kid.parentCharacterName }}的小家 · {{ getLastChildPreview(kid.id) }}
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Group Chat List -->
      <div
        v-else
        class="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5"
      >
        <div
          v-if="groupChats.length === 0"
          class="flex h-full flex-col items-center justify-center py-8 text-center"
        >
          <div class="flex h-15 w-15 items-center justify-center rounded-[20px] border border-theme-border bg-theme-tint text-theme-ink-muted">
            <Users :size="26" :stroke-width="1.8" />
          </div>
          <h2 class="mt-4 text-base font-semibold text-theme-ink">
            暂无群聊
          </h2>
          <p class="mt-1.5 max-w-[230px] text-sm leading-relaxed text-theme-ink-muted">
            可选择通讯录中的多位角色组建群聊聊天室
          </p>
          <button
            type="button"
            class="mt-5 flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-theme-accent px-5 text-sm font-medium text-theme-on-accent transition-colors hover:bg-theme-accent-deep"
            @click="startCreateGroup"
          >
            <Plus :size="16" :stroke-width="2" />
            <span class="whitespace-nowrap shrink-0">新建群聊</span>
          </button>
        </div>

        <div
          v-else-if="sortedFilteredGroups.length === 0"
          class="py-10 text-center text-xs text-theme-ink-muted"
        >
          未找到匹配的群聊
        </div>

        <div v-else class="space-y-2.5">
          <div
            v-for="group in sortedFilteredGroups"
            :key="group.id"
            class="flex items-center gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft/75 p-3"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-3 text-left"
              @click="openGroupChat(group.id)"
            >
              <!-- 2x2 Member Mini-Avatar Collage -->
              <div class="grid h-12 w-12 shrink-0 grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-2xl border border-theme-border bg-theme-tint p-0.5">
                <template v-if="getGroupMembersPreview(group.memberIds).length > 0">
                  <div
                    v-for="m in getGroupMembersPreview(group.memberIds)"
                    :key="m.id"
                    class="flex items-center justify-center overflow-hidden rounded-md bg-theme-surface text-theme-ink-muted"
                  >
                    <img
                      v-if="m.avatar && !avatarErrorMap[m.id]"
                      :src="m.avatar"
                      :alt="m.name"
                      referrerPolicy="no-referrer"
                      class="h-full w-full object-cover"
                      @error="avatarErrorMap[m.id] = true"
                    />
                    <span v-else class="text-[9px] font-semibold">{{ m.name.slice(0, 1) }}</span>
                  </div>
                </template>
                <div v-else class="col-span-2 row-span-2 flex items-center justify-center text-theme-ink-muted">
                  <Users :size="20" :stroke-width="1.8" />
                </div>
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex min-w-0 items-center gap-1.5">
                    <h2 class="text-sm font-semibold text-theme-ink truncate">
                      {{ group.name }}
                    </h2>
                    <span class="shrink-0 text-[11px] text-theme-ink-muted tabular-nums">
                      · {{ group.memberIds.length }}人
                    </span>
                  </div>
                  <span class="shrink-0 text-[11px] text-theme-ink-muted tabular-nums">
                    {{ formatListTimestamp(getGroupLastTime(group.id)) }}
                  </span>
                </div>
                <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
                  {{ getLastGroupPreview(group.id) }}
                </p>
              </div>
            </button>

            <button
              type="button"
              aria-label="删除群聊"
              class="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#B4534B]"
              @click="deleteGroupChat(group.id)"
            >
              <Trash2 :size="16" :stroke-width="1.9" />
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Composer Overlay: Voice -->
    <div
      v-if="activeComposer === 'voice'"
      class="absolute inset-0 z-30 flex items-end bg-theme-ink/25"
      @click.self="activeComposer = null"
    >
      <form
        class="w-full space-y-3 rounded-t-[28px] border-t border-theme-border bg-theme-bg p-4 shadow-lg"
        @submit.prevent="sendVoiceMessage"
      >
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-theme-ink">发送语音消息</h2>
          <button
            type="button"
            aria-label="关闭"
            class="p-1 text-theme-ink-muted"
            @click="activeComposer = null"
          >
            <X :size="18" />
          </button>
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">语音内容（用于对话与转文字展示）</label>
          <textarea
            v-model="voiceDraftText"
            rows="3"
            placeholder="输入想说的语音内容..."
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="flex items-center justify-between gap-3">
          <label class="text-xs font-medium text-theme-accent-deep">时长（秒）</label>
          <input
            v-model.number="voiceDraftDuration"
            type="number"
            min="1"
            max="60"
            class="w-20 rounded-xl border border-theme-border bg-theme-surface px-2.5 py-1.5 text-center text-sm text-theme-ink tabular-nums focus:outline-none"
          />
        </div>

        <button
          type="submit"
          :disabled="!voiceDraftText.trim()"
          class="min-h-[44px] w-full rounded-2xl bg-theme-accent text-sm font-medium text-theme-on-accent disabled:opacity-45"
        >
          发送语音
        </button>
      </form>
    </div>

    <!-- Composer Overlay: Transfer -->
    <div
      v-if="activeComposer === 'transfer'"
      class="absolute inset-0 z-30 flex items-end bg-theme-ink/25"
      @click.self="activeComposer = null"
    >
      <form
        class="w-full space-y-3 rounded-t-[28px] border-t border-theme-border bg-theme-bg p-4 shadow-lg"
        @submit.prevent="sendTransferMessage"
      >
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-theme-ink">发起转账</h2>
          <button
            type="button"
            aria-label="关闭"
            class="p-1 text-theme-ink-muted"
            @click="activeComposer = null"
          >
            <X :size="18" />
          </button>
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">金额（元）</label>
          <input
            v-model="transferDraftAmount"
            type="number"
            step="0.01"
            min="0.01"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-base font-semibold text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">转账附言</label>
          <input
            v-model="transferDraftNote"
            type="text"
            placeholder="例如：拿去买奶茶"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
          />
        </div>

        <button
          type="submit"
          class="min-h-[44px] w-full rounded-2xl bg-theme-accent text-sm font-medium text-theme-on-accent"
        >
          确认转账
        </button>
      </form>
    </div>

    <!-- Composer Overlay: Sticker Picker & Custom Sticker Upload -->
    <div
      v-if="activeComposer === 'sticker'"
      class="absolute inset-0 z-30 flex items-end bg-theme-ink/25"
      @click.self="activeComposer = null"
    >
      <div class="flex max-h-[75%] w-full flex-col rounded-t-[28px] border-t border-theme-border bg-theme-bg p-4 shadow-lg">
        <div class="flex items-center justify-between pb-2">
          <h2 class="text-sm font-semibold text-theme-ink">表情包</h2>
          <button
            type="button"
            aria-label="关闭"
            class="p-1 text-theme-ink-muted"
            @click="activeComposer = null"
          >
            <X :size="18" />
          </button>
        </div>

        <!-- Sticker Grid -->
        <div class="grid flex-1 grid-cols-3 gap-2.5 overflow-y-auto py-2">
          <div
            v-for="stk in stickers"
            :key="stk.id"
            class="relative flex flex-col items-center rounded-2xl border border-theme-border bg-theme-surface p-2"
          >
            <button
              type="button"
              class="flex w-full flex-col items-center"
              @click="sendStickerMessage(stk.name, stk.url)"
            >
              <img
                :src="stk.url"
                :alt="stk.name"
                referrerPolicy="no-referrer"
                class="h-16 w-16 rounded-xl object-contain"
              />
              <span class="mt-1 w-full truncate text-center text-[11px] text-theme-accent-deep">
                {{ stk.name }}
              </span>
            </button>
            <button
              v-if="!stk.isBuiltin"
              type="button"
              aria-label="删除自定义表情"
              class="absolute right-1 top-1 rounded-full bg-theme-bg/90 p-1 text-theme-ink-muted hover:text-[#B4534B]"
              @click.stop="deleteSticker(stk.id)"
            >
              <X :size="11" />
            </button>
          </div>
        </div>

        <!-- Add Custom Sticker (Local Upload or URL) -->
        <div class="mt-2 space-y-2 border-t border-dashed border-theme-border pt-3">
          <div class="flex gap-2">
            <input
              v-model="customStickerName"
              type="text"
              placeholder="表情名称"
              class="min-h-[38px] w-24 rounded-xl border border-theme-border bg-theme-surface px-2.5 text-xs text-theme-ink focus:outline-none"
            />
            <input
              v-model="customStickerUrl"
              type="url"
              placeholder="粘贴图片 URL 添加"
              class="min-h-[38px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-2.5 text-xs text-theme-ink focus:outline-none"
            />
            <button
              type="button"
              :disabled="!customStickerUrl.trim()"
              class="min-h-[38px] shrink-0 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent disabled:opacity-45"
              @click="handleAddStickerUrl"
            >
              添加
            </button>
          </div>

          <input
            ref="stickerFileInput"
            type="file"
            accept="image/*"
            class="hidden"
            @change="handleStickerFileChange"
          />
          <button
            type="button"
            class="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep"
            @click="stickerFileInput?.click()"
          >
            <ImagePlus :size="14" />
            <span>从本地图库上传表情包</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Composer Overlay: Image Generation -->
    <div
      v-if="activeComposer === 'image'"
      class="absolute inset-0 z-30 flex items-end bg-theme-ink/25"
      @click.self="activeComposer = null"
    >
      <form
        class="w-full space-y-3 rounded-t-[28px] border-t border-theme-border bg-theme-bg p-4 shadow-lg"
        @submit.prevent="sendGeneratedImageMessage"
      >
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-theme-ink">发送生图</h2>
          <button
            type="button"
            aria-label="关闭"
            class="p-1 text-theme-ink-muted"
            @click="activeComposer = null"
          >
            <X :size="18" />
          </button>
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">画面描述提示词</label>
          <textarea
            v-model="imageDraftPrompt"
            rows="3"
            placeholder="例如：傍晚海边栈道与温柔的晚霞，胶片摄影质感..."
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
          />
          <p v-if="!imageApiSettings.enabled" class="mt-1 text-[11px] text-[#8A6240]">
            请先前往「设置 → 绘图 API」开启并配置生图接口
          </p>
        </div>

        <button
          type="submit"
          :disabled="!imageDraftPrompt.trim() || isGeneratingImage"
          class="min-h-[44px] w-full rounded-2xl bg-theme-accent text-sm font-medium text-theme-on-accent disabled:opacity-45"
        >
          {{ isGeneratingImage ? '正在生成图片...' : '生成并发送图片' }}
        </button>
      </form>
    </div>

    <!-- Composer Overlay: Group Chat Member Reply Picker -->
    <div
      v-if="activeComposer === 'group_speaker' && activeGroup"
      class="absolute inset-0 z-30 flex items-end bg-theme-ink/25"
      @click.self="activeComposer = null"
    >
      <div class="w-full space-y-2.5 rounded-t-[28px] border-t border-theme-border bg-theme-bg p-4 shadow-lg">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-theme-ink">选择群聊回复成员</h2>
          <button
            type="button"
            aria-label="关闭"
            class="p-1 text-theme-ink-muted"
            @click="activeComposer = null"
          >
            <X :size="18" />
          </button>
        </div>

        <button
          type="button"
          class="min-h-[44px] w-full rounded-2xl bg-theme-accent text-sm font-medium text-theme-on-accent"
          @click="
            activeComposer = null;
            triggerAiReply();
          "
        >
          自动轮替下一位成员回复
        </button>

        <div class="grid grid-cols-2 gap-2 pt-1">
          <button
            v-for="member in activeGroupMembers"
            :key="member.id"
            type="button"
            class="flex min-h-[44px] items-center gap-2 rounded-2xl border border-theme-border bg-theme-surface px-3 text-left text-xs font-medium text-theme-ink hover:bg-theme-tint-hover"
            @click="
              activeComposer = null;
              triggerAiReply(member);
            "
          >
            <User :size="14" class="shrink-0 text-theme-accent" />
            <span class="truncate">{{ member.name }}</span>
          </button>
        </div>

        <div v-if="familyGroupChildren.length > 0" class="border-t border-theme-border pt-2">
          <p class="mb-1.5 text-[11px] font-medium text-theme-ink-muted">小家宝宝发言（已开启群聊发言能力）</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="kid in familyGroupChildren"
              :key="kid.id"
              type="button"
              class="flex min-h-[42px] items-center gap-2 rounded-2xl border border-[#EED9DB] bg-[#FDF7F7] px-3 text-left text-xs font-medium text-[#7D4B4E] hover:bg-[#FAF0F1]"
              @click="
                activeComposer = null;
                triggerChildReply(kid, activeGroup.id);
              "
            >
              <Baby :size="14" class="shrink-0 text-[#C2787F]" />
              <span class="truncate">{{ kid.name }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Edit Message Overlay -->
    <div
      v-if="editingMessage"
      class="absolute inset-0 z-30 flex flex-col bg-theme-bg"
    >
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="min-h-[44px] px-2 text-sm font-medium text-theme-accent-deep"
          @click="editingMessage = null"
        >
          取消
        </button>
        <h2 class="text-sm font-semibold text-theme-ink">编辑消息</h2>
        <button
          type="button"
          class="min-h-[40px] rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent"
          @click="saveMessageEdit"
        >
          保存
        </button>
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <template v-if="(editingMessage.messageType ?? 'text') === 'voice'">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">语音时长（秒）</label>
            <input
              v-model.number="editVoiceDuration"
              type="number"
              min="1"
              max="60"
              class="mt-1 w-24 rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink tabular-nums focus:outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">语音文字内容</label>
            <textarea
              v-model="editContent"
              rows="5"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm leading-relaxed text-theme-ink focus:outline-none"
            />
          </div>
        </template>

        <template v-else-if="editingMessage.messageType === 'transfer'">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">转账金额</label>
            <input
              v-model="editTransferAmount"
              type="number"
              step="0.01"
              min="0.01"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink tabular-nums focus:outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">转账附言</label>
            <input
              v-model="editTransferNote"
              type="text"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:outline-none"
            />
          </div>
        </template>

        <div v-else>
          <label class="block text-xs font-medium text-theme-accent-deep">消息内容</label>
          <textarea
            v-model="editContent"
            rows="6"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm leading-relaxed text-theme-ink focus:outline-none"
          />
        </div>
      </div>
    </div>

    <!-- Mask Binding Picker Overlay -->
    <div
      v-if="showMaskPicker && (activeCharacter || activeGroup)"
      class="absolute inset-0 z-30 flex items-end bg-theme-ink/25"
      @click.self="showMaskPicker = false"
    >
      <div class="max-h-[75%] w-full space-y-3 overflow-y-auto rounded-t-[28px] border-t border-theme-border bg-theme-bg p-4 shadow-lg">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-theme-ink">
              {{ activeCharacter ? `为「${activeCharacter.name}」绑定用户面具` : '为当前群聊绑定用户面具' }}
            </h2>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted">
              {{
                activeCharacter
                  ? '单独绑定会同步影响「剧情模式」中 TA 对你的认知'
                  : '决定群聊成员当前对你的身份与 OC 认知'
              }}
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭"
            class="p-1 text-theme-ink-muted"
            @click="showMaskPicker = false"
          >
            <X :size="18" />
          </button>
        </div>

        <div class="space-y-2">
          <!-- Follow Global Mask -->
          <button
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition-colors"
            :class="
              activeBoundMaskId === ''
                ? 'border-theme-accent bg-theme-tint'
                : 'border-theme-border bg-theme-surface'
            "
            @click="selectMaskForCurrentRoom('')"
          >
            <div class="min-w-0">
              <p class="text-xs font-semibold text-theme-ink">跟随全局面具（默认）</p>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted truncate">
                {{ globalMask ? `当前全局：${globalMask.name}` : '当前未开启全局面具' }}
              </p>
            </div>
            <Check v-if="activeBoundMaskId === ''" :size="16" class="shrink-0 text-theme-accent-deep" />
          </button>

          <!-- Disable Mask for this Room -->
          <button
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition-colors"
            :class="
              activeBoundMaskId === 'none'
                ? 'border-theme-accent bg-theme-tint'
                : 'border-theme-border bg-theme-surface'
            "
            @click="selectMaskForCurrentRoom('none')"
          >
            <div class="min-w-0">
              <p class="text-xs font-semibold text-theme-ink">暂不使用面具</p>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted">
                即使开启了全局面具，也不对当前聊天生效
              </p>
            </div>
            <Check v-if="activeBoundMaskId === 'none'" :size="16" class="shrink-0 text-theme-accent-deep" />
          </button>

          <!-- Saved User Masks -->
          <div
            v-if="userMasks.length === 0"
            class="rounded-2xl border border-dashed border-theme-border bg-theme-surface/70 px-4 py-4 text-center text-xs text-theme-ink-muted"
          >
            暂无面具预设，请先返回桌面打开「面具」应用新建人设 / OC
          </div>

          <button
            v-for="mask in userMasks"
            :key="mask.id"
            type="button"
            class="flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-colors"
            :class="
              activeBoundMaskId === mask.id
                ? 'border-theme-accent bg-theme-tint'
                : 'border-theme-border bg-theme-surface'
            "
            @click="selectMaskForCurrentRoom(mask.id)"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-semibold text-theme-ink truncate">{{ mask.name }}</span>
                <span v-if="mask.isGlobal" class="shrink-0 text-[10px] text-theme-ink-muted">· 全局</span>
              </div>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted truncate">
                {{ [mask.identity, mask.personality, mask.background].filter(Boolean).join(' · ') || '用户人设 / OC' }}
              </p>
            </div>
            <Check v-if="activeBoundMaskId === mask.id" :size="16" class="shrink-0 text-theme-accent-deep" />
          </button>
        </div>
      </div>
    </div>

    <!-- Room Appearance & Export Drawer -->
    <div
      v-if="showRoomSheet && (activeCharacter || activeGroup || activeChild)"
      class="absolute inset-0 z-30 flex items-end bg-theme-ink/25"
      @click.self="showRoomSheet = false"
    >
      <div class="max-h-[75%] w-full space-y-4 overflow-y-auto rounded-t-[28px] border-t border-theme-border bg-theme-bg p-4 shadow-lg">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-theme-ink">聊天外观与导出</h2>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted">
              为当前聊天室快速切换气泡皮肤或导出对话记录
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭"
            class="p-1 text-theme-ink-muted"
            @click="showRoomSheet = false"
          >
            <X :size="18" />
          </button>
        </div>

        <!-- Manual Burst Trigger vs Auto Reply Toggle -->
        <div class="flex items-center justify-between gap-3 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <div class="min-w-0 flex-1">
            <p class="text-xs font-semibold text-theme-ink">
              {{ isManualTriggerMode ? '连发手动触发（已开启）' : '发完即回（单条自动回复）' }}
            </p>
            <p class="mt-0.5 text-[11px] leading-relaxed text-theme-ink-muted">
              开启后支持连续发送文字、语音、表情包或图片，点「让TA回」再让对方一并读取并一截一截回复
            </p>
          </div>
          <ElasticSwitch
            :model-value="isManualTriggerMode"
            size="sm"
            aria-label="切换连发手动触发或发完即回"
            @update:model-value="toggleManualTriggerMode($event)"
          />
        </div>

        <!-- Proactive Character Topic Messaging -->
        <div class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface p-3">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <p class="text-xs font-semibold text-theme-ink">
                角色主动找话题（{{ proactiveFrequencyStatusText }}）
              </p>
              <p class="mt-0.5 text-[11px] leading-relaxed text-theme-ink-muted">
                可手动选择间隔 2H、6H、24H 自动找你搭话，或设为「不主动」
              </p>
            </div>
          </div>

          <div class="grid grid-cols-4 gap-1.5">
            <button
              v-for="opt in PROACTIVE_FREQUENCY_OPTIONS"
              :key="opt.key"
              type="button"
              class="min-h-[36px] rounded-xl border text-xs font-medium transition-colors"
              :class="
                activeProactiveOptionKey === opt.key
                  ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                  : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink'
              "
              @click="selectProactiveFrequency(opt)"
            >
              {{ opt.label }}
            </button>
          </div>

          <div
            v-if="isProactiveEnabled"
            class="flex items-center justify-between gap-2 border-t border-theme-border pt-2.5"
          >
            <span class="text-[11px] font-medium text-theme-accent-deep">未回前最多连续发起</span>
            <div class="flex items-center gap-1.5">
              <button
                v-for="cnt in PROACTIVE_MAX_OPTIONS"
                :key="cnt"
                type="button"
                class="min-h-[30px] min-w-[38px] rounded-lg border px-2 text-[11px] font-medium tabular-nums transition-colors"
                :class="
                  proactiveMaxConsecutive === cnt
                    ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
                    : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'
                "
                @click="setProactiveMaxConsecutive(cnt)"
              >
                {{ cnt }}次
              </button>
            </div>
          </div>

          <button
            v-if="activeCharacter"
            type="button"
            :disabled="isReplying || isTypingDelivering"
            class="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-theme-accent/50 bg-theme-tint text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-45"
            @click="triggerProactiveTopicNow"
          >
            <Sparkles :size="14" />
            <span>让 {{ activeCharacter.name }} 立即找个新话题</span>
          </button>
        </div>

        <!-- Character Variable Console Quick Entry -->
        <button
          v-if="activeCharacter"
          type="button"
          class="flex w-full items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface p-3 text-left transition-colors hover:bg-theme-tint-hover"
          @click="showRoomSheet = false; showVariableInspector = true"
        >
          <div class="min-w-0">
            <p class="text-xs font-semibold text-theme-ink">
              变量控制台与防跑偏校准
            </p>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted truncate">
              {{
                activeChatVarDefs.length > 0
                  ? `已跟踪 ${activeChatVarDefs.length} 项变量 · 可微调、锁定或查看变更日志`
                  : '点击一键启用好感度/心情/RPG 数值防跑偏跟踪'
              }}
            </p>
          </div>
          <SlidersHorizontal :size="16" class="shrink-0 text-theme-accent-deep" />
        </button>

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-theme-accent-deep">聊天气泡皮肤</span>
            <span class="text-[11px] text-theme-ink-muted">可在「美化 → 气泡」深度定制</span>
          </div>
          <div class="space-y-1.5">
            <button
              type="button"
              class="flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors"
              :class="
                !activeRoomThemeId
                  ? 'border-theme-accent bg-theme-tint'
                  : 'border-theme-border bg-theme-surface'
              "
              @click="selectRoomTheme('')"
            >
              <span class="text-xs font-medium text-theme-ink">跟随默认全局样式</span>
              <Check v-if="!activeRoomThemeId" :size="15" class="text-theme-accent-deep" />
            </button>

            <button
              v-for="skin in chatThemes"
              :key="skin.id"
              type="button"
              class="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition-colors"
              :class="
                activeRoomThemeId === skin.id
                  ? 'border-theme-accent bg-theme-tint'
                  : 'border-theme-border bg-theme-surface'
              "
              @click="selectRoomTheme(skin.id)"
            >
              <div class="min-w-0 flex-1">
                <p class="text-xs font-semibold text-theme-ink truncate">{{ skin.name }}</p>
                <p v-if="skin.visual" class="mt-0.5 text-[10px] text-theme-ink-muted">
                  {{
                    skin.visual.bubbleStyle === 'flat_stream'
                      ? '极简流式'
                      : skin.visual.bubbleStyle === 'card_note'
                        ? '信笺卡片'
                        : '标准气泡'
                  }} · 圆角 {{ skin.visual.bubbleRadius }}px
                </p>
              </div>
              <Check v-if="activeRoomThemeId === skin.id" :size="15" class="shrink-0 text-theme-accent-deep" />
            </button>
          </div>
        </div>

        <div class="border-t border-theme-border pt-3">
          <span class="block text-xs font-medium text-theme-accent-deep">导出当前对话记录</span>
          <div class="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              :disabled="activeMessages.length === 0"
              class="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-surface text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-45"
              @click="exportCurrentChatHistory('txt')"
            >
              <Download :size="14" />
              <span>导出 TXT</span>
            </button>
            <button
              type="button"
              :disabled="activeMessages.length === 0"
              class="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-surface text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-45"
              @click="exportCurrentChatHistory('json')"
            >
              <Download :size="14" />
              <span>导出 JSON</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Chat List Proactive Topic Settings Sheet -->
    <div
      v-if="showProactiveSettingsSheet"
      class="absolute inset-0 z-30 flex items-end bg-theme-ink/25"
      @click.self="showProactiveSettingsSheet = false"
    >
      <div class="max-h-[75%] w-full space-y-4 overflow-y-auto rounded-t-[28px] border-t border-theme-border bg-theme-bg p-4 pb-10 shadow-lg">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-theme-ink">角色主动找话题</h2>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted">
              后台待机或聊天窗安静时，角色会自己找新话题来联系你
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭"
            class="p-1 text-theme-ink-muted"
            @click="showProactiveSettingsSheet = false"
          >
            <X :size="18" />
          </button>
        </div>

        <div class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface p-3.5">
          <div>
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-theme-accent-deep">触发间隔设置（手动选择）</span>
              <span class="text-[11px] font-medium text-theme-ink-muted tabular-nums">
                {{ proactiveFrequencyStatusText }}
              </span>
            </div>
            <p class="mt-1 text-[11px] leading-relaxed text-theme-ink-muted">
              开启后，即使切到桌面或其他应用，角色空闲到达设定时长也会弹窗提示并在聊天图标展示未读数
            </p>
            <div class="mt-2.5 grid grid-cols-4 gap-1.5">
              <button
                v-for="opt in PROACTIVE_FREQUENCY_OPTIONS"
                :key="opt.key"
                type="button"
                class="min-h-[38px] rounded-xl border text-xs font-medium transition-colors"
                :class="
                  activeProactiveOptionKey === opt.key
                    ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                    : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink'
                "
                @click="selectProactiveFrequency(opt)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div
            v-if="isProactiveEnabled"
            class="flex items-center justify-between border-t border-theme-border pt-3"
          >
            <div>
              <p class="text-xs font-medium text-theme-accent-deep">未回前最多连续发起</p>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted">你回复任意消息后会自动重置计数</p>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                v-for="cnt in PROACTIVE_MAX_OPTIONS"
                :key="cnt"
                type="button"
                class="min-h-[32px] min-w-[40px] rounded-xl border px-2 text-xs font-medium tabular-nums transition-colors"
                :class="
                  proactiveMaxConsecutive === cnt
                    ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
                    : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'
                "
                @click="setProactiveMaxConsecutive(cnt)"
              >
                {{ cnt }}次
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Character Variable Inspector Modal -->
    <VariableInspectorModal
      :open="showVariableInspector"
      :character-id="activeCharacter?.id || ''"
      scope="chat"
      @close="showVariableInspector = false"
    />
  </section>
</template>
