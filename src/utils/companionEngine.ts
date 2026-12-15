import type {
  AiSummarySettings,
  CharacterProfile,
  ChatApiProfile,
  ChatMessage,
  CompanionBlindboxDaily,
  CompanionCozyRoom,
  CompanionDateSession,
  CompanionDiaryEntry,
  CompanionHighlightItem,
  CompanionKeepsakeItem,
  CompanionObservationState,
  CompanionPolaroidStub,
  CompanionScriptRun,
  ImageApiSettings,
  MemoryArchive,
  MusicTrackItem,
  TimeSettings,
  TokenUsageRecord,
  UserMask,
  WorldBook,
} from '../types/models';
import { executeUnifiedChatRequest } from './apiTransportEngine';
import { generateImageViaApi } from './mediaApiEngine';
import { formatContextTimePrompt, getEffectiveNow } from './timeEngine';
import { isChatApiConfigured } from './proactiveChatEngine';

export interface CompanionSpotOption {
  id: string;
  name: string;
  subtitle: string;
  timeHint: string;
}

export const CURATED_DATE_SPOTS: CompanionSpotOption[] = [
  {
    id: 'convenience_store',
    name: '深夜便利店',
    subtitle: '关东煮热气与玻璃窗外的路灯',
    timeHint: '适合聊近况和分一罐热饮',
  },
  {
    id: 'seaside_breakwater',
    name: '海边防波堤',
    subtitle: '潮声、海风与远处的航标灯',
    timeHint: '适合并肩吹风和说平时不好意思说的话',
  },
  {
    id: 'rooftop_breeze',
    name: '天台风口',
    subtitle: '整座城市的霓虹都在脚下慢慢闪烁',
    timeHint: '适合偷偷躲起来发呆或看星星',
  },
  {
    id: 'old_bookstore',
    name: '旧书店二楼',
    subtitle: '木地板吱呀作响，旧纸张和咖啡香交织',
    timeHint: '适合互相挑一本书并写下折角暗语',
  },
  {
    id: 'rainy_cafe',
    name: '雨天转角咖啡馆',
    subtitle: '雨滴顺着橱窗滑落，角落留着双人圆桌',
    timeHint: '适合听雨、写明信片或轻声聊天',
  },
  {
    id: 'midnight_cinema',
    name: '午夜末班影院',
    subtitle: '几乎包场的黑暗影厅与爆米花余温',
    timeHint: '适合在片尾字幕亮起时靠近一点',
  },
];

export interface CompanionScriptThemeOption {
  id: string;
  title: string;
  tagline: string;
  openingGoal: string;
}

export const CURATED_SCRIPT_THEMES: CompanionScriptThemeOption[] = [
  {
    id: 'blackout_night',
    title: '全城停电的第七小时',
    tagline: '电梯悬停与手电筒光束里的贴近距离',
    openingGoal: '只有一支手电筒和半瓶水，你们要在黑暗里找到出口或秘密',
  },
  {
    id: 'body_swap',
    title: '灵魂互换二十四小时',
    tagline: '一觉醒来成了对方，还要替彼此应付今天',
    openingGoal: '必须在露馅前完成今天的关键约定，并摸清互换的触发线索',
  },
  {
    id: 'snow_cabin',
    title: '暴雪封山的木屋守夜',
    tagline: '壁炉柴火、隔绝信号的雪夜与抽屉里的旧信',
    openingGoal: '外头大雪封路，壁炉边似乎多了一把不属于两人的钥匙',
  },
  {
    id: 'secret_exchange',
    title: '午夜秘密交换局',
    tagline: '每次翻牌都要押上一句从没讲过的真话',
    openingGoal: '天亮前各自交出三件隐秘心事，看谁先动摇',
  },
];

export interface CompanionEngineContext {
  character: CharacterProfile;
  userMask: UserMask | null;
  worldBooks: WorldBook[];
  archive: MemoryArchive | null;
  recentMessages: ChatMessage[];
  timeSettings: TimeSettings;
  aiSettings: AiSummarySettings;
  activeChatApiProfile: ChatApiProfile | null;
  musicTracks: MusicTrackItem[];
  onTokenUsage?: (record: Omit<TokenUsageRecord, 'id' | 'createdAt'>) => void;
}

export interface EngineResult<T> {
  data: T;
  usedAi: boolean;
  notice?: string;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDateLabel(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${m}/${d} ${hh}:${mm}`;
}

function buildCharacterContextPrompt(ctx: CompanionEngineContext): string {
  const { character, userMask, worldBooks, archive, recentMessages, timeSettings } = ctx;
  const userName = userMask?.name?.trim() || '你';
  const userIdentity = [
    userMask?.identity,
    userMask?.personality,
    userMask?.appearance,
  ]
    .filter(Boolean)
    .join(' / ');

  const boundBooks = worldBooks.filter(
    (b) => b.isGlobal || character.worldBookIds.includes(b.id)
  );
  const worldLines = boundBooks
    .flatMap((b) => b.entries.filter((e) => e.enabled).slice(0, 6))
    .slice(0, 12)
    .map((e) => `- ${e.title || '设定'}: ${e.content.slice(0, 180)}`);

  const permMemories = (archive?.permanentMemories ?? [])
    .slice(0, 6)
    .map((m) => `- ${m.title}: ${m.content.slice(0, 140)}`);

  const indexedMemories = (archive?.indexedMemories ?? [])
    .slice(0, 6)
    .map((m) => `- ${m.themeTitle}: ${m.summary.slice(0, 140)}`);

  const chatSnippet = recentMessages
    .slice(-10)
    .map((m) => `${m.senderRole === 'user' ? userName : character.name}: ${m.content.slice(0, 120)}`)
    .join('\n');

  const timePrompt = formatContextTimePrompt(timeSettings);

  return [
    `【角色档案】`,
    `姓名：${character.name}`,
    character.age ? `年龄：${character.age}` : '',
    character.relationToUser ? `与用户关系：${character.relationToUser}` : '',
    character.personality ? `性格：${character.personality}` : '',
    character.appearance ? `外貌与气质：${character.appearance}` : '',
    character.persona ? `人设详述：${character.persona.slice(0, 900)}` : '',
    character.background ? `背景故事：${character.background.slice(0, 500)}` : '',
    `【用户身份】`,
    `称呼：${userName}`,
    userIdentity ? `补充设定：${userIdentity}` : '',
    `【当前时间环境】`,
    timePrompt,
    worldLines.length > 0 ? `【相关世界书设定】\n${worldLines.join('\n')}` : '',
    permMemories.length > 0 ? `【核心永久记忆】\n${permMemories.join('\n')}` : '',
    indexedMemories.length > 0 ? `【近期回忆碎片】\n${indexedMemories.join('\n')}` : '',
    chatSnippet ? `【最近单聊对话】\n${chatSnippet}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function resolveApiCredentials(ctx: CompanionEngineContext): {
  rawUrl: string;
  apiKey: string;
  model: string;
  protocol: ChatApiProfile['protocol'];
  proxyMode: ChatApiProfile['useProxy'];
  autoCompatRetry: boolean;
} | null {
  if (!isChatApiConfigured(ctx.aiSettings, ctx.activeChatApiProfile)) {
    return null;
  }
  const p = ctx.activeChatApiProfile;
  if (p && p.apiUrl.trim() && p.apiKey.trim() && p.model.trim()) {
    return {
      rawUrl: p.apiUrl.trim(),
      apiKey: p.apiKey.trim(),
      model: p.model.trim(),
      protocol: p.protocol ?? 'auto',
      proxyMode: p.useProxy ?? 'auto',
      autoCompatRetry: p.autoCompatRetry !== false,
    };
  }
  return {
    rawUrl: ctx.aiSettings.apiUrl.trim(),
    apiKey: ctx.aiSettings.apiKey.trim(),
    model: ctx.aiSettings.model.trim(),
    protocol: ctx.aiSettings.protocol ?? 'auto',
    proxyMode: ctx.aiSettings.useProxy ?? 'auto',
    autoCompatRetry: true,
  };
}

function parseJsonObjectFromLlm<T>(rawText: string): T | null {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const tryParse = (str: string): T | null => {
    try {
      const parsed = JSON.parse(str);
      if (parsed && typeof parsed === 'object') return parsed as T;
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(cleaned);
  if (direct) return direct;

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return tryParse(cleaned.slice(firstBrace, lastBrace + 1));
  }
  return null;
}

async function callCompanionJsonAi<T>(
  ctx: CompanionEngineContext,
  featureLabel: string,
  systemInstruction: string,
  userInstruction: string,
  maxTokens = 950
): Promise<{ parsed: T | null; usedAi: boolean; errorNotice?: string }> {
  const creds = resolveApiCredentials(ctx);
  if (!creds) {
    return {
      parsed: null,
      usedAi: false,
      errorNotice: '当前未配置聊天 API，已使用角色灵感本地生成；配置 API 后将完全由模型实时创作。',
    };
  }

  const contextBlock = buildCharacterContextPrompt(ctx);
  const res = await executeUnifiedChatRequest({
    rawUrl: creds.rawUrl,
    apiKey: creds.apiKey,
    model: creds.model,
    protocol: creds.protocol,
    proxyMode: creds.proxyMode,
    autoCompatRetry: creds.autoCompatRetry,
    useStream: false,
    temperature: 0.85,
    maxTokens,
    messages: [
      {
        role: 'system',
        content: `${systemInstruction}\n\n请严格只输出一个合法的 JSON 对象，不要附加解释文字或 Markdown 代码块包裹。\n\n${contextBlock}`,
      },
      {
        role: 'user',
        content: userInstruction,
      },
    ],
  });

  if (!res.ok) {
    return {
      parsed: null,
      usedAi: false,
      errorNotice: `${featureLabel}请求未通（${res.error}），已切换本地灵感兜底。`,
    };
  }

  ctx.onTokenUsage?.({
    mode: 'story',
    characterId: ctx.character.id,
    characterName: ctx.character.name,
    model: creds.model,
    promptTokens: res.usage.promptTokens,
    completionTokens: res.usage.completionTokens,
    cachedTokens: res.usage.cachedTokens,
    totalTokens: res.usage.totalTokens,
    isEstimated: res.usage.isEstimated,
  });

  const parsed = parseJsonObjectFromLlm<T>(res.text);
  if (!parsed) {
    return {
      parsed: null,
      usedAi: true,
      errorNotice: `${featureLabel}返回格式略有偏差，已启用本地兜底补全。`,
    };
  }
  return { parsed, usedAi: true };
}

function pickMusicHint(tracks: MusicTrackItem[]): {
  title: string;
  artist?: string;
  trackId?: string;
} {
  if (tracks.length > 0) {
    const picked = tracks[Math.floor(Math.random() * tracks.length)];
    return {
      title: picked.title,
      artist: picked.artist || '本地歌单',
      trackId: picked.id,
    };
  }
  const defaults = [
    { title: 'Rain On Windowpane', artist: 'Late Night Lo-Fi' },
    { title: '月光与十六毫米胶片', artist: 'Midnight FM' },
    { title: 'Second Hand Coffee', artist: 'Soft Acoustic' },
  ];
  return defaults[Math.floor(Math.random() * defaults.length)];
}

// ==========================================
// 1. 角色观察室 & 未寄出的草稿箱
// ==========================================

export async function generateObservationSnapshot(
  ctx: CompanionEngineContext
): Promise<EngineResult<CompanionObservationState>> {
  const now = getEffectiveNow(ctx.timeSettings);
  const hour = now.getHours();
  const trackHint = pickMusicHint(ctx.musicTracks);
  const songPoolNote =
    ctx.musicTracks.length > 0
      ? `用户歌单里有这些歌：${ctx.musicTracks.slice(0, 8).map((t) => `《${t.title}》`).join('、')}，可优先挑一首贴合此刻心情。`
      : '可自拟一首贴合氛围的歌名和歌手。';

  interface AiObsPayload {
    mood?: string;
    activity?: string;
    location?: string;
    innerMonologue?: string;
    memoNotes?: string[];
    listeningTitle?: string;
    listeningArtist?: string;
    deletedDrafts?: Array<{
      text?: string;
      deletedAtLabel?: string;
      reasonHint?: string;
    }>;
  }

  const aiRes = await callCompanionJsonAi<AiObsPayload>(
    ctx,
    '角色观察室',
    `你正在描绘「${ctx.character.name}」在没有和用户聊天时的后台私人生活切片。语气必须完全贴合 TA 的性格、记忆和与用户的关系。`,
    `现在是 ${formatShortDateLabel(now)}（${hour}点）。${songPoolNote}
请生成以下 JSON 字段：
{
  "mood": "2-6字情绪状态",
  "activity": "此刻正在做什么（12字以内）",
  "location": "所处具体位置（10字以内）",
  "innerMonologue": "一段40-80字关于此刻生活或突然想起用户的内心独白",
  "memoNotes": ["手机备忘录第1条（短句）", "手机备忘录第2条（和用户有关的琐事）"],
  "listeningTitle": "正在听的歌名",
  "listeningArtist": "歌手或电台",
  "deletedDrafts": [
    { "text": "打在输入框里又删掉的第1句未发出消息（真实、有欲言又止感）", "deletedAtLabel": "例如 23:14 撤回草稿", "reasonHint": "删掉的原因（12字内）" },
    { "text": "打在输入框里又删掉的第2句未发出消息", "deletedAtLabel": "例如 昨天 18:40", "reasonHint": "删掉的原因（12字内）" }
  ]
}`,
    850
  );

  const p = aiRes.parsed;
  const userName = ctx.userMask?.name?.trim() || '你';
  const lastUserMsg = [...ctx.recentMessages]
    .reverse()
    .find((m) => m.senderRole === 'user')?.content;

  if (p && p.activity && Array.isArray(p.deletedDrafts) && p.deletedDrafts.length > 0) {
    return {
      usedAi: true,
      notice: aiRes.errorNotice,
      data: {
        mood: p.mood || '安静出神',
        activity: p.activity,
        location: p.location || '窗边书桌',
        innerMonologue: p.innerMonologue || `窗外光影慢慢移过桌角，${ctx.character.name}下意识把手机屏幕点亮又摁灭。`,
        memoNotes: (p.memoNotes ?? []).filter(Boolean).slice(0, 3),
        listeningTitle: p.listeningTitle || trackHint.title,
        listeningArtist: p.listeningArtist || trackHint.artist,
        deletedDrafts: p.deletedDrafts.slice(0, 2).map((d) => ({
          id: makeId('draft'),
          text: d.text || `其实刚刚差点想问${userName}一句，现在在忙吗。`,
          deletedAtLabel: d.deletedAtLabel || `${String(hour).padStart(2, '0')}:18 草稿已清空`,
          reasonHint: d.reasonHint || '怕打扰到你，还是删掉了',
          followedUp: false,
          createdAt: Date.now(),
        })),
        refreshedAt: Date.now(),
      },
    };
  }

  const timePeriod = hour < 6 ? '凌晨' : hour < 12 ? '上午' : hour < 18 ? '午后' : '夜晚';
  const snippetRef = lastUserMsg
    ? `上次你提到的「${lastUserMsg.slice(0, 14)}」`
    : '手头刚忙完的一件小事';

  return {
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
    data: {
      mood: hour >= 22 || hour < 5 ? '有点想你' : '漫不经心',
      activity: hour >= 22 ? '靠在床头翻相册' : '手边放着半杯温水发呆',
      location: hour >= 20 ? '房间靠窗单人沙发' : '街角常去的那家店',
      innerMonologue: `${timePeriod}的光线很安静。${ctx.character.name}本来只是顺手回想了一下${snippetRef}，回过神时发现输入框里已经敲了一整行字，盯着光标闪了十几秒又全选删空。`,
      memoNotes: [
        `记一笔：下次见到${userName}要顺便提起的小事`,
        `备忘：${timePeriod}路过橱窗看见一个很适合${userName}的小物件`,
      ],
      listeningTitle: trackHint.title,
      listeningArtist: trackHint.artist,
      deletedDrafts: [
        {
          id: makeId('draft'),
          text: `刚刚看到天色忽然暗下来，突然很想听你说话——算了，你这会儿应该还在忙吧。`,
          deletedAtLabel: `${String(hour).padStart(2, '0')}:${String(Math.max(10, now.getMinutes() - 7)).padStart(2, '0')} 未发送`,
          reasonHint: '打了又删，怕显得太粘人',
          followedUp: false,
          createdAt: Date.now(),
        },
        {
          id: makeId('draft'),
          text: `其实那件事我一直在意着呢，只是没好意思当面问。`,
          deletedAtLabel: '稍早草稿箱',
          reasonHint: '觉得太直白，换成沉默',
          followedUp: false,
          createdAt: Date.now() - 3600_000,
        },
      ],
      refreshedAt: Date.now(),
    },
  };
}

// ==========================================
// 2. 城市约会地图
// ==========================================

export async function startCityDateSession(
  ctx: CompanionEngineContext,
  spot: { id: string; name: string; subtitle?: string }
): Promise<EngineResult<CompanionDateSession>> {
  const now = getEffectiveNow(ctx.timeSettings);
  const userName = ctx.userMask?.name?.trim() || '你';

  interface AiDateStartPayload {
    weatherLabel?: string;
    openingScene?: string;
    characterOpening?: string;
    choices?: string[];
  }

  const aiRes = await callCompanionJsonAi<AiDateStartPayload>(
    ctx,
    '城市约会开场',
    `你正在主持一场「${ctx.character.name}」与「${userName}」在城市地点「${spot.name}」的微约会剧场。画面感细腻有烟火气，禁止油腻套话。`,
    `地点：${spot.name}（${spot.subtitle || '日常约会场景'}）。时间：${formatShortDateLabel(now)}。
请生成 JSON：
{
  "weatherLabel": "2-4字天气氛围，如 微凉晚风 / 细雨",
  "openingScene": "40-70字环境与碰面氛围描写",
  "characterOpening": "${ctx.character.name}见面时说的第一句话及神态动作（60字以内）",
  "choices": ["用户可选反应1（12字内）", "用户可选反应2（12字内）", "用户可选反应3（12字内）"]
}`,
    750
  );

  const p = aiRes.parsed;
  const session: CompanionDateSession = {
    id: makeId('date'),
    characterId: ctx.character.id,
    spotId: spot.id,
    spotName: spot.name,
    weatherLabel: p?.weatherLabel || '微风轻拂',
    openingScene:
      p?.openingScene ||
      `你们约在${spot.name}碰面，空气里浮着淡淡的烟火气，路边光影正好落到肩膀上。`,
    turns: [
      {
        id: makeId('dturn'),
        sender: 'character',
        text:
          p?.characterOpening ||
          `「刚到不久，正好把最后一点热气留给你。」${ctx.character.name}朝你偏了偏头，眉眼在灯光里软下来。`,
        createdAt: Date.now(),
      },
    ],
    choices:
      p?.choices && p.choices.length >= 2
        ? p.choices.slice(0, 3)
        : ['顺势站到 TA 身旁', '递出刚买好的小东西', '故意问怎么突然约这里'],
    ended: false,
    createdAt: Date.now(),
  };

  return {
    data: session,
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
  };
}

export async function advanceCityDateSession(
  ctx: CompanionEngineContext,
  session: CompanionDateSession,
  userAction: string
): Promise<EngineResult<CompanionDateSession>> {
  const userName = ctx.userMask?.name?.trim() || '你';
  const nextTurns = [
    ...session.turns,
    {
      id: makeId('dturn'),
      sender: 'user' as const,
      text: userAction,
      createdAt: Date.now(),
    },
  ];

  const historyText = nextTurns
    .slice(-8)
    .map((t) => `${t.sender === 'user' ? userName : ctx.character.name}: ${t.text}`)
    .join('\n');

  interface AiDateTurnPayload {
    characterReply?: string;
    choices?: string[];
  }

  const aiRes = await callCompanionJsonAi<AiDateTurnPayload>(
    ctx,
    '城市约会互动',
    `你正在续写「${ctx.character.name}」与「${userName}」在「${session.spotName}」（${session.weatherLabel}）的面对面约会。对话自然撩动情绪、贴合人设。`,
    `此前片段：\n${historyText}\n\n请生成 JSON：
{
  "characterReply": "${ctx.character.name}接住对方动作/话语后的回应（含动作与台词，50-90字）",
  "choices": ["下一步可互动动作1（12字内）", "下一步可互动动作2（12字内）", "下一步可互动动作3（12字内）"]
}`,
    650
  );

  const p = aiRes.parsed;
  const replyText =
    p?.characterReply ||
    `${ctx.character.name}听完轻轻笑了一声，往你这边靠半步：“有你在的时候，连这种地方都会变得让人舍不得走。”`;

  const updated: CompanionDateSession = {
    ...session,
    turns: [
      ...nextTurns,
      {
        id: makeId('dturn'),
        sender: 'character',
        text: replyText,
        createdAt: Date.now(),
      },
    ],
    choices:
      p?.choices && p.choices.length >= 2
        ? p.choices.slice(0, 3)
        : ['牵起对方的衣袖继续走', '靠近一点低声接话', '停下来拍下这一刻'],
  };

  return {
    data: updated,
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
  };
}

export async function mintDatePolaroidStub(
  ctx: CompanionEngineContext,
  session: CompanionDateSession
): Promise<EngineResult<CompanionPolaroidStub>> {
  const now = getEffectiveNow(ctx.timeSettings);
  const transcript = session.turns
    .slice(-6)
    .map((t) => `${t.sender === 'user' ? '我' : ctx.character.name}: ${t.text}`)
    .join('\n');

  interface AiStubPayload {
    quote?: string;
    summary?: string;
  }

  const aiRes = await callCompanionJsonAi<AiStubPayload>(
    ctx,
    '拍立得票根印制',
    `请为「${ctx.character.name}」与用户在「${session.spotName}」的这次约会写一张像电影票根/拍立得背面的纪念文字。`,
    `约会记录：\n${transcript}\n\n请生成 JSON：
{
  "quote": "印在票根上的一句 ${ctx.character.name} 的心动台词（25字以内）",
  "summary": "25-45字温馨场景纪要"
}`,
    450
  );

  const lastCharLine =
    [...session.turns].reverse().find((t) => t.sender === 'character')?.text ||
    '风吹过的时候，我们的影子靠得很近。';

  const stub: CompanionPolaroidStub = {
    id: makeId('stub'),
    characterId: ctx.character.id,
    characterName: ctx.character.name,
    spotName: session.spotName,
    dateLabel: `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`,
    weatherLabel: session.weatherLabel,
    quote: aiRes.parsed?.quote || lastCharLine.slice(0, 28),
    summary:
      aiRes.parsed?.summary ||
      `在${session.spotName}度过的一段慢时光，光影与交谈都被折进票根里。`,
    ticketNo: `NO.${String(Math.floor(1000 + Math.random() * 8999))}`,
    createdAt: Date.now(),
  };

  return {
    data: stub,
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
  };
}

// ==========================================
// 3. 时光手账 & 关系羁绊（私密日记 / 聊天高光 / 信物）
// ==========================================

export async function generateSecretDiaryEntry(
  ctx: CompanionEngineContext
): Promise<EngineResult<CompanionDiaryEntry>> {
  const now = getEffectiveNow(ctx.timeSettings);
  const userName = ctx.userMask?.name?.trim() || '你';

  interface AiDiaryPayload {
    title?: string;
    moodLabel?: string;
    content?: string;
    secretWhisper?: string;
  }

  const aiRes = await callCompanionJsonAi<AiDiaryPayload>(
    ctx,
    '角色私密日记',
    `你正在撰写「${ctx.character.name}」背着「${userName}」写下的私人手账日记。第一人称“我”，真实克制又有细腻情愫，会提及近期聊天或日常细节。`,
    `日期：${formatShortDateLabel(now)}。请生成 JSON：
{
  "title": "6-14字手账标题",
  "moodLabel": "2-4字当日心境",
  "content": "80-150字第一人称日记正文",
  "secretWhisper": "藏在折页角、最不想被本人看到的一句真话（25字内）"
}`,
    700
  );

  const p = aiRes.parsed;
  const diary: CompanionDiaryEntry = {
    id: makeId('diary'),
    characterId: ctx.character.id,
    title: p?.title || '今晚月色和没说出口的事',
    dateLabel: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    moodLabel: p?.moodLabel || '微暖心事',
    content:
      p?.content ||
      `今天和${userName}聊过之后，桌上的茶已经凉了也没舍得收拾。明明平常自认是个很冷静的人，却总在对方忽然发来一句随意的话时，心里软掉一块。大概习惯这种东西，就是不知不觉长出来的。`,
    secretWhisper: p?.secretWhisper || `如果${userName}回头看一眼，大概就会发现我一直在等。`,
    createdAt: Date.now(),
  };

  return {
    data: diary,
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
  };
}

export async function extractHighlightFromRecentChat(
  ctx: CompanionEngineContext
): Promise<EngineResult<CompanionHighlightItem>> {
  const msgs = ctx.recentMessages.slice(-20);
  if (msgs.length === 0) {
    return {
      usedAi: false,
      notice: '暂时还没有聊天记录，已为你收录一条人设语录。',
      data: {
        id: makeId('hl'),
        characterId: ctx.character.id,
        sourceLabel: '初遇印象',
        quote: ctx.character.card?.data?.first_mes?.slice(0, 80) || '很高兴认识你，接下来的日子也请多关照。',
        note: '写给未来的第一页手账留白。',
        createdAt: Date.now(),
      },
    };
  }

  const formatted = msgs
    .map((m) => `${m.senderRole === 'user' ? '我' : ctx.character.name}: ${m.content}`)
    .join('\n');

  interface AiHighlightPayload {
    quote?: string;
    note?: string;
  }

  const aiRes = await callCompanionJsonAi<AiHighlightPayload>(
    ctx,
    '提取聊天高光',
    `从下面最近的对话中挑出最值得夹进恋爱手账里的一句原话，并附上一句温柔的批注。`,
    `对话记录：\n${formatted}\n\n请生成 JSON：
{
  "quote": "挑出的最具心动或羁绊感的一句话（原话或精炼短句）",
  "note": "15-30字手账边注"
}`,
    450
  );

  const fallbackMsg =
    [...msgs].reverse().find((m) => m.senderRole === 'character' && m.content.trim().length > 4) ??
    msgs[msgs.length - 1];

  return {
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
    data: {
      id: makeId('hl'),
      characterId: ctx.character.id,
      sourceLabel: '聊天高光摘录',
      quote: aiRes.parsed?.quote || fallbackMsg.content.slice(0, 90),
      note: aiRes.parsed?.note || '那一刻的语气，哪怕再过很久也还是会想起来。',
      createdAt: Date.now(),
    },
  };
}

export async function generateKeepsakeGift(
  ctx: CompanionEngineContext
): Promise<EngineResult<CompanionKeepsakeItem>> {
  const userName = ctx.userMask?.name?.trim() || '你';

  interface AiKeepsakePayload {
    name?: string;
    originLabel?: string;
    story?: string;
  }

  const aiRes = await callCompanionJsonAi<AiKeepsakePayload>(
    ctx,
    '抽取羁绊信物',
    `请以「${ctx.character.name}」的口吻或视角，挑选一件会偷偷留着、或送给「${userName}」作为羁绊见证的小物件。`,
    `请生成 JSON：
{
  "name": "信物名称（例如：折了一角的旧电影票 / 银杏叶书签，10字内）",
  "originLabel": "来源标签（例如：路过旧巷时买下 / 雨夜留下的）",
  "story": "40-75字背后的温柔故事"
}`,
    500
  );

  const p = aiRes.parsed;
  return {
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
    data: {
      id: makeId('ks'),
      characterId: ctx.character.id,
      name: p?.name || '刻着日期的铜钥匙扣',
      originLabel: p?.originLabel || `${ctx.character.name}悄悄收好的信物`,
      story:
        p?.story ||
        `随手放在大衣内袋里的小物件，每次指尖碰到都会想起那天和你并肩站在一起的温度。`,
      obtainedAt: Date.now(),
    },
  };
}

// ==========================================
// 4. 突发剧本局 / 轻量事件屋
// ==========================================

export async function startCompanionScriptRun(
  ctx: CompanionEngineContext,
  theme: { id: string; title: string; tagline?: string }
): Promise<EngineResult<CompanionScriptRun>> {
  const userName = ctx.userMask?.name?.trim() || '你';

  interface AiScriptStartPayload {
    synopsis?: string;
    narratorOpening?: string;
    characterOpening?: string;
    choices?: string[];
  }

  const aiRes = await callCompanionJsonAi<AiScriptStartPayload>(
    ctx,
    '剧本局开局',
    `你正在主持一场「${ctx.character.name}」与「${userName}」的双人 4 幕轻量互动剧本《${theme.title}》。节奏紧凑、氛围拉满，保留互动张力与角色本人性格。`,
    `剧本主题：${theme.title}（${theme.tagline || '双人突发事件挑战'}）。
请生成 JSON：
{
  "synopsis": "25-40字本局悬念导语",
  "narratorOpening": "45-80字第1幕场景铺垫",
  "characterOpening": "${ctx.character.name}在突发状况下的第一反应与台词（45-80字）",
  "choices": ["破局选择1（14字内）", "破局选择2（14字内）", "大胆试探选择3（14字内）"]
}`,
    850
  );

  const p = aiRes.parsed;
  const run: CompanionScriptRun = {
    id: makeId('script'),
    characterId: ctx.character.id,
    themeId: theme.id,
    themeTitle: theme.title,
    synopsis: p?.synopsis || `${theme.title}突然降临，只有你们两个人在场。`,
    round: 1,
    maxRounds: 4,
    tacitScore: 68,
    heartbeatScore: 65,
    suspenseScore: 72,
    turns: [
      {
        id: makeId('sturn'),
        role: 'narrator',
        text:
          p?.narratorOpening ||
          `环境忽然暗了一瞬，四周的声音被隔绝在门外。你们面前只有一盏微弱的暖光，和还未拆封的线索。`,
        createdAt: Date.now(),
      },
      {
        id: makeId('sturn'),
        role: 'character',
        text:
          p?.characterOpening ||
          `「别离我太远。」${ctx.character.name}下意识侧身护在前面，回头看了你一眼，“先听我的，还是你来拿主意？”`,
        createdAt: Date.now() + 1,
      },
    ],
    currentChoices:
      p?.choices && p.choices.length >= 2
        ? p.choices.slice(0, 3)
        : ['握住 TA 手腕先查看环境', '故意用玩笑缓和气氛', '先检查随身带着的物品'],
    status: 'playing',
    archivedToMemory: false,
    updatedAt: Date.now(),
  };

  return {
    data: run,
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
  };
}

export async function advanceCompanionScriptRun(
  ctx: CompanionEngineContext,
  run: CompanionScriptRun,
  userAction: string
): Promise<EngineResult<CompanionScriptRun>> {
  const userName = ctx.userMask?.name?.trim() || '你';
  const nextRound = run.round + 1;
  const isEnding = nextRound > run.maxRounds;

  const userTurn = {
    id: makeId('sturn'),
    role: 'user' as const,
    text: userAction,
    createdAt: Date.now(),
  };
  const updatedTurns = [...run.turns, userTurn];

  const logText = updatedTurns
    .slice(-8)
    .map((t) => {
      if (t.role === 'narrator') return `[旁白] ${t.text}`;
      if (t.role === 'user') return `[${userName}] ${t.text}`;
      return `[${ctx.character.name}] ${t.text}`;
    })
    .join('\n');

  interface AiScriptAdvancePayload {
    narratorText?: string;
    characterText?: string;
    tacitDelta?: number;
    heartbeatDelta?: number;
    suspenseDelta?: number;
    choices?: string[];
    endingTitle?: string;
    endingSummary?: string;
  }

  const aiRes = await callCompanionJsonAi<AiScriptAdvancePayload>(
    ctx,
    '剧本局推进',
    `你正在推进「${ctx.character.name}」与「${userName}」的双人剧本《${run.themeTitle}》。当前进度：第 ${Math.min(nextRound, run.maxRounds)} / ${run.maxRounds} 幕。`,
    `已有剧情：\n${logText}\n\n${
      isEnding
        ? '本幕为【最终结局】，请收束悬念并给出动人的双人结局！'
        : `请推进第 ${nextRound} 幕并给出 3 个新选择。`
    }
请生成 JSON：
{
  "narratorText": "35-70字场景推进描写",
  "characterText": "${ctx.character.name}的台词与情绪动作（45-85字）",
  "tacitDelta": 6,
  "heartbeatDelta": 8,
  "suspenseDelta": ${isEnding ? -20 : 5},
  ${
    isEnding
      ? `"endingTitle": "4-10字结局名称",
  "endingSummary": "45-80字余韵结局总结"`
      : `"choices": ["新选择1（14字内）", "新选择2（14字内）", "新选择3（14字内）"]`
  }
}`,
    850
  );

  const p = aiRes.parsed;
  const clampStat = (v: number) => Math.max(10, Math.min(100, Math.round(v)));
  const tacitScore = clampStat(run.tacitScore + (Number(p?.tacitDelta) || 6));
  const heartbeatScore = clampStat(run.heartbeatScore + (Number(p?.heartbeatDelta) || 7));
  const suspenseScore = clampStat(
    run.suspenseScore + (Number(p?.suspenseDelta) || (isEnding ? -24 : 4))
  );

  const narratorTurn = {
    id: makeId('sturn'),
    role: 'narrator' as const,
    text:
      p?.narratorText ||
      (isEnding
        ? '困局里的最后一道门咔哒一声轻响，外头的天光正一点一点漫进来。'
        : '随着你的决定落下，空气里的暗流悄悄转了个方向。'),
    createdAt: Date.now() + 1,
  };
  const charTurn = {
    id: makeId('sturn'),
    role: 'character' as const,
    text:
      p?.characterText ||
      (isEnding
        ? `${ctx.character.name}呼出一口气，眼神却一直落在你身上：“早知道和你搭档这么合拍，刚刚就不该藏那句真话。”`
        : `${ctx.character.name}挑眉看向你，顺着你的节奏靠前半步：“行，那这次我押你赢。”`),
    createdAt: Date.now() + 2,
  };

  const nextRun: CompanionScriptRun = {
    ...run,
    round: Math.min(nextRound, run.maxRounds),
    tacitScore,
    heartbeatScore,
    suspenseScore,
    turns: [...updatedTurns, narratorTurn, charTurn],
    currentChoices: isEnding
      ? []
      : p?.choices && p.choices.length >= 2
        ? p.choices.slice(0, 3)
        : ['追问对方刚刚隐瞒的细节', '并肩走向那束光源', '先确认彼此有没有擦伤'],
    status: isEnding ? 'ended' : 'playing',
    endingTitle: isEnding ? p?.endingTitle || '灯亮之后的心拍' : undefined,
    endingSummary: isEnding
      ? p?.endingSummary ||
        `你们一起走出了《${run.themeTitle}》的夜色，默契度定格在 ${tacitScore}，心跳比预想更快。`
      : undefined,
    updatedAt: Date.now(),
  };

  return {
    data: nextRun,
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
  };
}

// ==========================================
// 5. 今日心事盲盒 & 心事电台
// ==========================================

export async function drawDailyBlindboxBundle(
  ctx: CompanionEngineContext
): Promise<EngineResult<CompanionBlindboxDaily>> {
  const now = getEffectiveNow(ctx.timeSettings);
  const dateKey = getDateKey(now);
  const userName = ctx.userMask?.name?.trim() || '你';
  const trackHint = pickMusicHint(ctx.musicTracks);
  const matchedTrack = ctx.musicTracks.find((t) => t.id === trackHint.trackId);

  interface AiBlindboxPayload {
    dream?: { title?: string; fragment?: string; symbol?: string };
    letter?: { lines?: string[]; postscript?: string };
    quiz?: {
      question?: string;
      options?: string[];
      characterAnswerIndex?: number;
      reaction?: string;
    };
    radio?: {
      stationName?: string;
      quote?: string;
      songTitle?: string;
      songArtist?: string;
      hostNote?: string;
    };
  }

  const trackHintText = matchedTrack
    ? `请将 radio.songTitle 尽量设为「${matchedTrack.title}」（歌手：${matchedTrack.artist || '歌单'}），这样用户能直接点击播放！`
    : '请给 radio 编一首有画面感的深夜曲目。';

  const aiRes = await callCompanionJsonAi<AiBlindboxPayload>(
    ctx,
    '今日心事盲盒',
    `请一次性为「${ctx.character.name}」拆出送给「${userName}」的 4 张今日限定盲盒卡：昨夜怪梦、三行情书、双人默契问答、深夜心事电台。`,
    `${trackHintText}
请生成 JSON：
{
  "dream": {
    "title": "6-12字梦境标题",
    "fragment": "40-75字奇异又隐约和用户有关的梦境碎片",
    "symbol": "核心意象词（例如：蓝鲸 / 旧车站 / 没融化的雪）"
  },
  "letter": {
    "lines": ["第1行短诗", "第2行短诗", "第3行短诗"],
    "postscript": "15字以内落款附注"
  },
  "quiz": {
    "question": "${ctx.character.name}想考考${userName}的一个默契问题",
    "options": ["选项A", "选项B", "选项C"],
    "characterAnswerIndex": 0,
    "reaction": "无论选什么后，${ctx.character.name}的小评价（35字内）"
  },
  "radio": {
    "stationName": "电台名字（例如：FM 02:15 失眠频率）",
    "quote": "今晚最想播给${userName}听的一句晚安/心事独白（35字内）",
    "songTitle": "${matchedTrack?.title || trackHint.title}",
    "songArtist": "${matchedTrack?.artist || trackHint.artist || 'Midnight'}",
    "hostNote": "为什么放这首歌（25字内）"
  }
}`,
    980
  );

  const p = aiRes.parsed;
  const safeOptions =
    p?.quiz?.options && p.quiz.options.length >= 2
      ? p.quiz.options.slice(0, 3)
      : ['悄悄买两杯热饮来找你', '先假装很忙其实在偷看手机', '拉着你去吹吹风再说话'];
  const rawIdx = Number(p?.quiz?.characterAnswerIndex ?? 0);
  const safeAnswerIdx =
    Number.isFinite(rawIdx) && rawIdx >= 0 && rawIdx < safeOptions.length ? rawIdx : 0;

  const radioSongTitle = p?.radio?.songTitle?.trim() || trackHint.title;
  const linkedTrack = ctx.musicTracks.find(
    (t) => t.title.toLowerCase() === radioSongTitle.toLowerCase()
  ) ?? matchedTrack;

  const blindbox: CompanionBlindboxDaily = {
    dateKey,
    characterId: ctx.character.id,
    dream: {
      title: p?.dream?.title || '空无一人的站台与两张车票',
      fragment:
        p?.dream?.fragment ||
        `梦到站台时钟停在零点过五分，风里全是海盐味。我低头发现口袋里多出一张写着${userName}名字的车票，醒来时手心还暖着。`,
      symbol: p?.dream?.symbol || '旧站台 · 纸车票',
    },
    letter: {
      lines:
        p?.letter?.lines && p.letter.lines.length >= 3
          ? p.letter.lines.slice(0, 3)
          : [
              '霓虹和雾气都在往后退，',
              '我记性不算太好，',
              `却偏偏记清了${userName}每一次抬眼的瞬间。`,
            ],
      postscript: p?.letter?.postscript || `—— ${ctx.character.name}，写于折角`,
    },
    quiz: {
      question:
        p?.quiz?.question ||
        `如果今天突然多出两个小时完全空白的时间，你猜${ctx.character.name}最想怎么用？`,
      options: safeOptions,
      characterAnswerIndex: safeAnswerIdx,
      reaction:
        p?.quiz?.reaction ||
        `「就知道你会犹豫一下。」${ctx.character.name}勾了勾唇角，“不管猜中没猜中，现在都作数。”`,
    },
    radio: {
      stationName: p?.radio?.stationName || 'FM 23:40 · 私人信号频道',
      quote:
        p?.radio?.quote ||
        `如果今晚风有点大，就把耳机分一半给我，剩下的胡思乱想明天再说。`,
      songTitle: radioSongTitle,
      songArtist: p?.radio?.songArtist || linkedTrack?.artist || trackHint.artist || '夜色电台',
      hostNote: p?.radio?.hostNote || '前奏响起来的时候，刚好适合想起你。',
      matchedTrackId: linkedTrack?.id,
    },
    refreshedAt: Date.now(),
  };

  return {
    data: blindbox,
    usedAi: aiRes.usedAi,
    notice: aiRes.errorNotice,
  };
}

// ==========================================
// 6. 角色观察室 · 专属温馨小屋（生图 API 按人设生成）
// ==========================================

export function isCompanionImageApiReady(settings: ImageApiSettings): boolean {
  return Boolean(
    settings.enabled &&
      settings.apiUrl.trim() &&
      settings.apiKey.trim()
  );
}

export async function generateCharacterCozyRoom(
  ctx: CompanionEngineContext,
  imageApiSettings: ImageApiSettings,
  customAtmosphere?: string
): Promise<
  | { ok: true; data: CompanionCozyRoom; notice?: string }
  | { ok: false; error: string; needsImageApi?: boolean }
> {
  if (!isCompanionImageApiReady(imageApiSettings)) {
    return {
      ok: false,
      needsImageApi: true,
      error: '请先在「设置 → 生图 API」开启并配置生图接口，才能为 TA 生成专属温馨小屋。',
    };
  }

  const char = ctx.character;
  const vibeNote = customAtmosphere?.trim();

  interface AiRoomSpecPayload {
    roomTitle?: string;
    roomStyleSummary?: string;
    interiorDetails?: string[];
    imagePrompt?: string;
  }

  const aiSpecRes = await callCompanionJsonAi<AiRoomSpecPayload>(
    ctx,
    '小屋空间构思',
    `请根据「${char.name}」的性格、人设、背景和生活习惯，为 TA 设计一间完全属于 TA 自己的私人房间/温馨小屋（用作角色的私人后台空间），并写出高质量的英文生图提示词。`,
    `${vibeNote ? `用户额外希望的小屋氛围：${vibeNote}\n` : ''}请严格输出 JSON：
{
  "roomTitle": "6-14字小屋名字（例如：临窗旧书阁 / 霓虹夜色露台房）",
  "roomStyleSummary": "25-45字房间陈设与气质总结",
  "interiorDetails": [
    "书桌或工作台角落放着什么（18字内）",
    "床头或私密抽屉里藏着的小习惯（18字内）",
    "窗外光线或屋内气味细节（18字内）"
  ],
  "imagePrompt": "80-140 words detailed English architectural/anime interior illustration prompt depicting ${char.name}'s cozy private bedroom and study room matching their personality (${char.personality || char.persona.slice(0, 100)})${vibeNote ? `, atmosphere: ${vibeNote}` : ''}. No humans, warm ambient lighting, lived-in personal objects, rich textures, atmospheric perspective, high quality."
}`,
    750
  );

  const spec = aiSpecRes.parsed;
  const personaSnippet = [char.personality, char.persona, char.background]
    .filter(Boolean)
    .join(', ')
    .slice(0, 220);

  const fallbackPrompt = `Cozy anime-editorial interior illustration of a private bedroom and study sanctuary belonging to a character with personality: ${personaSnippet || 'warm, thoughtful, quiet artistic charm'}${
    vibeNote ? `, custom atmosphere: ${vibeNote}` : ''
  }. Lived-in desk with books, warm desk lamp, soft curtains at window, personal keepsakes, gentle atmospheric lighting, no people, highly detailed, tranquil private space.`;

  const promptUsed = spec?.imagePrompt?.trim() || fallbackPrompt;
  const imgRes = await generateImageViaApi(imageApiSettings, promptUsed);

  if (!imgRes.ok) {
    return { ok: false, error: imgRes.error };
  }

  const room: CompanionCozyRoom = {
    imageUrl: imgRes.url,
    roomTitle: spec?.roomTitle?.trim() || `${char.name}的私人小屋`,
    roomStyleSummary:
      spec?.roomStyleSummary?.trim() ||
      `依据「${char.personality || char.name}」的日常习惯布置的私人角落${vibeNote ? `，带着「${vibeNote}」的气息` : ''}。`,
    interiorDetails:
      spec?.interiorDetails && spec.interiorDetails.length > 0
        ? spec.interiorDetails.filter(Boolean).slice(0, 3)
        : [
            '桌面一角常亮着一盏低色温台灯，旁边摊着翻到一半的本子',
            '床头收着几件舍不得丢掉的小纪念物和随手折好的外套',
            '窗边吹进来的风里混着茶叶、纸页或淡淡木质香',
          ],
    promptUsed,
    customAtmosphere: vibeNote || undefined,
    updatedAt: Date.now(),
  };

  return {
    ok: true,
    data: room,
    notice: aiSpecRes.errorNotice,
  };
}

