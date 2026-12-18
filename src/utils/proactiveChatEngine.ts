import type {
  AiSummarySettings,
  CharacterProfile,
  CharacterRelationEdge,
  CharacterVariableDefinition,
  CharacterVariableValue,
  ChatApiProfile,
  ChatMessage,
  ChatMessageVariant,
  ChatPreset,
  GlobalRegexRule,
  IslandBehaviorPolicy,
  IslandChildProfile,
  IslandPairFamilyState,
  MemoryArchive,
  StickerItem,
  TavernEngineSettings,
  TimeSettings,
  TokenUsageRecord,
  UserMask,
  WorldBook,
} from '../types/models';
import {
  buildChatCompletionMessages,
  requestAiChatReply,
  splitBurstVariants,
} from './chatPromptEngine';
import { formatContextTimePrompt, getEffectiveNow } from './timeEngine';

export interface ProactiveTopicNotification {
  id: string;
  characterId: string;
  characterName: string;
  characterAvatar: string;
  previewText: string;
  createdAt: number;
}

export function isChatApiConfigured(
  aiSettings: AiSummarySettings,
  profile: ChatApiProfile | null
): boolean {
  const url = (profile ? profile.apiUrl : aiSettings.apiUrl).trim();
  const key = (profile ? profile.apiKey : aiSettings.apiKey).trim();
  const model = (profile ? profile.model : aiSettings.model).trim();
  return Boolean(url && key && model);
}

function formatIdleElapsedLabel(elapsedMs: number): string {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return '过了一会儿';
  const minutes = Math.round(elapsedMs / 60000);
  if (minutes < 2) return '刚刚安静了一小会儿';
  if (minutes < 60) return `距离上次对话已过去约 ${minutes} 分钟`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `距离上次对话已过去约 ${hours} 小时`;
  const days = Math.round(hours / 24);
  return `距离上次对话已过去约 ${days} 天`;
}

export function pickProactiveCandidateCharacter(params: {
  characters: CharacterProfile[];
  singleChats: Record<string, ChatMessage[]>;
  activeRoomCharId: string | null;
  intervalMs: number;
  maxConsecutive: number;
  lastActivityRealAtByChar: Record<string, number>;
  proactiveConsecutiveByChar: Record<string, number>;
  lastUserGlobalInteractionAt: number;
  sessionReadyAt: number;
}): CharacterProfile | null {
  const {
    characters,
    singleChats,
    activeRoomCharId,
    intervalMs,
    maxConsecutive,
    lastActivityRealAtByChar,
    proactiveConsecutiveByChar,
    lastUserGlobalInteractionAt,
    sessionReadyAt,
  } = params;

  if (characters.length === 0) return null;

  const now = Date.now();
  // Never interrupt while user is actively typing/clicking inside the active room
  if (activeRoomCharId && now - lastUserGlobalInteractionAt < Math.min(intervalMs, 45_000)) {
    return null;
  }

  // Prefer characters the user already started chatting with; fall back to any character if none have history
  const chattedChars = characters.filter((c) => (singleChats[c.id]?.length ?? 0) > 0);
  const pool = chattedChars.length > 0 ? chattedChars : characters;

  const eligible: Array<{ char: CharacterProfile; score: number }> = [];

  for (const char of pool) {
    const consecutive = proactiveConsecutiveByChar[char.id] ?? 0;
    if (consecutive >= maxConsecutive) continue;

    const msgs = singleChats[char.id] ?? [];
    const lastMsg = msgs[msgs.length - 1];
    const recordedAt = lastActivityRealAtByChar[char.id];
    // Anchor idle measurement to persisted real-clock interaction (or session start if never recorded yet)
    const anchorRealAt =
      typeof recordedAt === 'number' && Number.isFinite(recordedAt) && recordedAt > 0
        ? recordedAt
        : sessionReadyAt;
    const realElapsed = now - anchorRealAt;
    if (realElapsed < intervalMs) continue;

    // Prioritize active room if idle, otherwise pick among quietest/waiting characters with slight randomness
    const isActiveBonus = char.id === activeRoomCharId ? 1_000_000 : 0;
    const neverChattedPenalty = lastMsg ? 0 : -200_000;
    const jitter = Math.random() * 60_000;
    eligible.push({
      char,
      score: realElapsed + isActiveBonus + neverChattedPenalty + jitter,
    });
  }

  if (eligible.length === 0) return null;
  eligible.sort((a, b) => b.score - a.score);
  return eligible[0].char;
}

export async function requestProactiveCharacterTopicMessage(params: {
  character: CharacterProfile;
  worldBooks: WorldBook[];
  archive: MemoryArchive;
  messages: ChatMessage[];
  stickers: StickerItem[];
  preset: ChatPreset | null;
  settings: AiSummarySettings;
  profile: ChatApiProfile | null;
  userMask: UserMask | null;
  timeSettings: TimeSettings;
  globalRegexRules: GlobalRegexRule[];
  tavernSettings?: Partial<TavernEngineSettings>;
  behaviorPolicy?: IslandBehaviorPolicy;
  familyState?: IslandPairFamilyState;
  pairChildren?: IslandChildProfile[];
  allCharacters?: CharacterProfile[];
  characterRelations?: CharacterRelationEdge[];
  storyMessages?: ChatMessage[];
  idleElapsedMs?: number;
  variableDefs?: CharacterVariableDefinition[];
  variableValues?: Record<string, CharacterVariableValue>;
  onTokenUsage?: (record: Omit<TokenUsageRecord, 'id' | 'createdAt'>) => void;
}): Promise<
  | {
      ok: true;
      variants: ChatMessageVariant[];
      previewText: string;
      varUpdateSourceText: string;
    }
  | { ok: false; error: string }
> {
  const {
    character,
    worldBooks,
    archive,
    messages,
    stickers,
    preset,
    settings,
    profile,
    userMask,
    timeSettings,
    globalRegexRules,
    tavernSettings,
    behaviorPolicy,
    familyState,
    pairChildren,
    allCharacters,
    characterRelations,
    storyMessages,
    idleElapsedMs = 0,
    variableDefs,
    variableValues,
    onTokenUsage,
  } = params;

  const baseMessages = buildChatCompletionMessages({
    character,
    worldBooks,
    archive,
    messages,
    stickers,
    preset,
    imageApiEnabled: false,
    isGroup: false,
    crossChannelMessages: storyMessages ?? [],
    timeSettings,
    userMask,
    globalRegexRules,
    prefixCacheOptimization: tavernSettings?.prefixCacheOptimization,
    behaviorPolicy,
    familyState,
    pairChildren,
    allCharacters,
    characterRelations,
    variableDefs,
    variableValues,
  });

  const effectiveNow = getEffectiveNow(timeSettings);
  const timePrompt = formatContextTimePrompt(timeSettings);
  const elapsedLabel = formatIdleElapsedLabel(idleElapsedMs);
  const userName = userMask?.name?.trim() || '对方';
  const hasHistory = messages.length > 0;

  const proactiveInstruction = [
    '【角色主动找话题指令（重要）】',
    `当前状态：${hasHistory ? `${elapsedLabel}，聊天窗暂时安静了下来` : `你们刚加上好友/还未开启对话`}。`,
    `时间环境参考：${timePrompt}（当前小时 ${effectiveNow.getHours()} 点）。`,
    `请你以「${character.name}」的身份，主动给「${userName}」发消息开启一个自然的新话题！`,
    '创作要求：',
    '1. 严禁机械重复“在吗”“你好”“刚刚聊到哪了”或接续已经冷掉的旧话头，要真的像真人突然想到一件事那样主动搭话；',
    '2. 可以结合你的日常作息、此刻时间点（如早安分享、午间随感、深夜睡不着、刚看到的趣事/天气/美食/音乐）、近期记忆里的细节、或对对方的轻度关心/小吐槽/突如其来的问题来找话题；',
    '3. 控制为 1～3 条简短自然的气泡（多条可用 [MSG] 分隔，也可偶尔附带 [VOICE] 或 [STICKER]），语气贴合你的人设与亲密度，不要长篇大论说教。',
  ].join('\n');

  const promptMessages = [
    ...baseMessages,
    {
      role: 'system' as const,
      content: proactiveInstruction,
    },
  ];

  const result = await requestAiChatReply({
    settings,
    profile,
    preset,
    messages: promptMessages,
    stickers,
    character,
    userMask,
    timeSettings,
    globalRegexRules,
    tavernSettings,
    variableValues,
    onTokenUsage,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  const variants = splitBurstVariants(result.variants).slice(0, 3);
  if (variants.length === 0) {
    return { ok: false, error: '未生成有效的主动话题内容' };
  }

  const first = variants[0];
  const previewText =
    first.messageType === 'voice'
      ? `[语音 ${first.voiceDuration ?? 3}″] ${first.content}`
      : first.messageType === 'sticker'
        ? `[表情包] ${first.stickerName || first.content}`
        : variants.map((v) => v.content).join(' ');

  return {
    ok: true,
    variants,
    previewText: previewText.trim() || `${character.name} 发来了一条新消息`,
    varUpdateSourceText: result.varUpdateSourceText,
  };
}
