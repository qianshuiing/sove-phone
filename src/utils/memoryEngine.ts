import type {
  AiSummarySettings,
  CharacterProfile,
  ChatMessage,
  IndexedMemory,
  MemoryArchive,
  MemoryChatSourceType,
  PermanentMemory,
  PermanentMemoryCategory,
  RawChatBinding,
  ShortTermMemory,
} from '../types/models';
import {
  extractModelReplyText,
  normalizeChatCompletionsUrl,
  stripReasoningBlocks,
} from './sillyTavernEngine';

function genId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Ombre-Brain 改良艾宾浩斯遗忘衰减与权重评分：
 * 高情绪唤醒度 (arousal)、强效价 (|valence|) 与多次唤醒巩固 (recallCount) 会减缓遗忘衰减。
 */
export function computeRetentionRatio(memory: IndexedMemory, now = Date.now()): number {
  const elapsedDays = Math.max(0, (now - memory.lastRecalledAt) / (1000 * 60 * 60 * 24));
  const stability =
    1 +
    memory.arousal * 0.9 +
    Math.abs(memory.valence) * 0.4 +
    memory.recallCount * 0.35;
  const decay = Math.exp((-memory.decayRate * elapsedDays) / stability);
  return Math.max(0.05, Math.min(1, decay));
}

export function computeRecallScore(memory: IndexedMemory, now = Date.now()): number {
  const retention = computeRetentionRatio(memory, now);
  return Number((memory.weight * retention).toFixed(4));
}

export function sortIndexedMemoriesByRecall(
  memories: IndexedMemory[],
  now = Date.now()
): IndexedMemory[] {
  return [...memories].sort(
    (a, b) => computeRecallScore(b, now) - computeRecallScore(a, now)
  );
}

export function matchIndexedMemoriesByText(
  memories: IndexedMemory[],
  text: string
): IndexedMemory[] {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return [];
  const matched = memories.filter((mem) =>
    mem.keywords.some((kw) => {
      const k = kw.trim().toLowerCase();
      return k.length > 0 && normalized.includes(k);
    })
  );
  return sortIndexedMemoriesByRecall(matched);
}

// ==========================================
// 本地浏览器端启发式分析（无外部 API 时自动运行）
// ==========================================

function extractKeywordsLocal(messages: ChatMessage[]): string[] {
  const stopWords = new Set([
    '我们', '你们', '他们', '这里', '那里', '什么', '怎么', '为什么',
    '觉得', '知道', '时候', '今天', '明天', '现在', '已经', '可以',
    '就是', '还是', '不是', '没有', '一个', '一些', '然后', '因为',
    '所以', '但是', '如果', '这个', '那个', '真的', '比较', '非常',
  ]);
  const counts = new Map<string, number>();
  const combined = messages.map((m) => m.content).join(' ');

  // 匹配连续 2~5 字中文词组或英文单词
  const tokens = combined.match(/[\u4e00-\u9fa5]{2,5}|[a-zA-Z]{3,}/g) ?? [];
  for (const raw of tokens) {
    const token = raw.toLowerCase();
    if (stopWords.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word);
}

function estimateEmotionLocal(messages: ChatMessage[]): {
  valence: number;
  arousal: number;
  emotionLabel: string;
  weight: number;
} {
  const text = messages.map((m) => m.content).join(' ');
  const positiveHits = (text.match(/开心|高兴|喜欢|爱|温暖|期待|感谢|陪伴|笑|幸福|温柔/g) ?? []).length;
  const negativeHits = (text.match(/难过|伤心|生气|害怕|讨厌|哭|遗憾|焦虑|孤独|抱歉/g) ?? []).length;
  const intenseHits = (text.match(/！|!|永远|一定|约定|秘密|纪念|重要|第一次/g) ?? []).length;

  const valenceRaw = (positiveHits - negativeHits) * 0.22;
  const valence = Math.max(-1, Math.min(1, Number(valenceRaw.toFixed(2))));
  const arousal = Math.max(
    0.2,
    Math.min(1, Number((0.3 + (positiveHits + negativeHits + intenseHits) * 0.1).toFixed(2)))
  );

  let emotionLabel = '平静';
  if (valence >= 0.3) emotionLabel = arousal >= 0.65 ? '欣喜' : '温暖';
  else if (valence <= -0.3) emotionLabel = arousal >= 0.65 ? '激动/低落' : '忧郁';
  else if (arousal >= 0.65) emotionLabel = '专注';

  const weight = Math.max(
    0.35,
    Math.min(1, Number((0.45 + arousal * 0.35 + Math.abs(valence) * 0.2).toFixed(2)))
  );

  return { valence, arousal, emotionLabel, weight };
}

function formatMsgContent(m: ChatMessage): string {
  const type = m.messageType ?? 'text';
  if (type === 'voice') return `[语音 ${m.voiceDuration ?? 3}秒] ${m.content}`;
  if (type === 'transfer') return `[转账 ¥${(m.transferAmount ?? 0).toFixed(2)}] ${m.transferNote || m.content}`;
  if (type === 'sticker') return `[表情包:${m.stickerName || m.content}]`;
  if (type === 'image') return `[图片] ${m.imagePrompt || m.content}`;
  return m.content;
}

function buildLocalShortTermSummary(
  messages: ChatMessage[],
  sourceChatTitle: string,
  keywords: string[]
): string {
  const firstSnippet = formatMsgContent(messages[0]).slice(0, 28);
  const lastSnippet = formatMsgContent(messages[messages.length - 1]).slice(0, 28);
  const topicText = keywords.length > 0 ? `涉及「${keywords.slice(0, 3).join('、')}」` : '日常交流';
  if (messages.length === 1) {
    return `在「${sourceChatTitle}」进行了 1 条对话，${topicText}：${firstSnippet}`;
  }
  return `在「${sourceChatTitle}」共 ${messages.length} 条消息，${topicText}。起于「${firstSnippet}」，延续至「${lastSnippet}」。`;
}

interface AiIndexedOp {
  action: 'add' | 'merge' | 'delete';
  targetId?: string;
  themeTitle?: string;
  summary?: string;
  keywords?: string[];
  valence?: number;
  arousal?: number;
  emotionLabel?: string;
  weight?: number;
}

interface AiPermanentOp {
  action: 'add' | 'merge' | 'delete';
  targetId?: string;
  category?: PermanentMemoryCategory;
  title?: string;
  content?: string;
  importance?: number;
}

interface AiSummaryPayload {
  shortTermSummary: string;
  indexedOps: AiIndexedOp[];
  permanentOps: AiPermanentOp[];
}

async function requestAiSummary(
  archive: MemoryArchive,
  character: CharacterProfile,
  messages: ChatMessage[],
  sourceChatTitle: string,
  settings: AiSummarySettings
): Promise<AiSummaryPayload | null> {
  const apiUrl = normalizeChatCompletionsUrl(settings.apiUrl);
  const apiKey = settings.apiKey.trim();
  const model = settings.model.trim();
  if (!apiUrl || !apiKey || !model) return null;

  const existingIndexed = archive.indexedMemories.map((m) => ({
    id: m.id,
    themeTitle: m.themeTitle,
    summary: m.summary,
    keywords: m.keywords,
  }));

  const existingPermanent = archive.permanentMemories.map((p) => ({
    id: p.id,
    category: p.category,
    title: p.title,
    content: p.content,
  }));

  const transcript = messages
    .map((m) => `${m.senderName}: ${formatMsgContent(m)}`)
    .join('\n');

  const prompt = [
    `你是一个参考 Ombre-Brain 记忆架构的角色记忆库整理助手。`,
    `目标角色：${character.name}，来源聊天室：${sourceChatTitle}。`,
    `请根据以下新增对话记录，完成：`,
    `1. 生成一段简洁的短时记忆总结 (shortTermSummary)。`,
    `2. 对「索引记忆（主题事件）」执行增删合并操作 (indexedOps)：如果已有主题相关请用 merge 并提供 targetId；新事件用 add；过时或错误用 delete。每个主题需含 keywords、valence(-1~1)、arousal(0~1)、emotionLabel、weight(0.1~1)。`,
    `3. 若对话出现人格底色、情感态度变化、特殊纪念日或重要里程碑事件，对「永久记忆」执行增删合并操作 (permanentOps)，category 仅限 personality_base | emotional_attitude | anniversary | milestone。`,
    `严格返回纯 JSON：{ "shortTermSummary": string, "indexedOps": [...], "permanentOps": [...] }。`,
    `已有索引记忆：${JSON.stringify(existingIndexed)}`,
    `已有永久记忆：${JSON.stringify(existingPermanent)}`,
    `新增对话：\n${transcript}`,
  ].join('\n\n');

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
      }),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as unknown;
    const rawContent = stripReasoningBlocks(extractModelReplyText(json));
    if (!rawContent) return null;
    const cleaned = rawContent
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<AiSummaryPayload>;
    if (typeof parsed.shortTermSummary !== 'string') return null;
    return {
      shortTermSummary: parsed.shortTermSummary,
      indexedOps: Array.isArray(parsed.indexedOps) ? parsed.indexedOps : [],
      permanentOps: Array.isArray(parsed.permanentOps) ? parsed.permanentOps : [],
    };
  } catch {
    return null;
  }
}

export interface SummarizeResult {
  updatedArchive: MemoryArchive;
  usedAiApi: boolean;
  shortTermMemory: ShortTermMemory;
}

export async function summarizeMessagesIntoArchive(params: {
  archive: MemoryArchive;
  character: CharacterProfile;
  messages: ChatMessage[];
  sourceType: MemoryChatSourceType;
  sourceChatId: string;
  sourceChatTitle: string;
  aiSettings: AiSummarySettings;
}): Promise<SummarizeResult> {
  const {
    archive,
    character,
    messages,
    sourceType,
    sourceChatId,
    sourceChatTitle,
    aiSettings,
  } = params;

  const now = Date.now();
  const rawBinding: RawChatBinding = {
    id: genId('raw'),
    chatType: sourceType,
    chatId: sourceChatId,
    chatTitle: sourceChatTitle,
    messageIds: messages.map((m) => m.id),
    messages: JSON.parse(JSON.stringify(messages)) as ChatMessage[],
    createdAt: now,
  };

  const localKeywords = extractKeywordsLocal(messages);
  const localEmotion = estimateEmotionLocal(messages);

  const aiResult = await requestAiSummary(
    archive,
    character,
    messages,
    sourceChatTitle,
    aiSettings
  );

  const shortTermId = genId('stm');
  const shortTermSummaryText =
    aiResult?.shortTermSummary.trim() ||
    buildLocalShortTermSummary(messages, sourceChatTitle, localKeywords);

  const shortTermMemory: ShortTermMemory = {
    id: shortTermId,
    archiveId: archive.id,
    characterId: character.id,
    sourceType,
    sourceChatId,
    sourceChatTitle,
    summary: shortTermSummaryText,
    messageCount: messages.length,
    rawBindingId: rawBinding.id,
    createdAt: now,
  };

  let nextIndexed = [...archive.indexedMemories];
  let nextPermanent = [...archive.permanentMemories];

  if (aiResult && aiResult.indexedOps.length > 0) {
    for (const op of aiResult.indexedOps) {
      if (op.action === 'delete' && op.targetId) {
        nextIndexed = nextIndexed.filter((m) => m.id !== op.targetId);
      } else if (op.action === 'merge' && op.targetId) {
        const idx = nextIndexed.findIndex((m) => m.id === op.targetId);
        if (idx >= 0) {
          const existing = nextIndexed[idx];
          const mergedKeywords = Array.from(
            new Set([...existing.keywords, ...(op.keywords ?? localKeywords)])
          );
          nextIndexed[idx] = {
            ...existing,
            themeTitle: op.themeTitle || existing.themeTitle,
            summary: op.summary || `${existing.summary}\n${shortTermSummaryText}`,
            keywords: mergedKeywords,
            valence: typeof op.valence === 'number' ? op.valence : existing.valence,
            arousal: typeof op.arousal === 'number' ? op.arousal : existing.arousal,
            emotionLabel: op.emotionLabel || existing.emotionLabel,
            weight: typeof op.weight === 'number' ? op.weight : Math.min(1, existing.weight + 0.1),
            recallCount: existing.recallCount + 1,
            lastRecalledAt: now,
            shortTermIds: Array.from(new Set([...existing.shortTermIds, shortTermId])),
            rawBindings: [...existing.rawBindings, rawBinding],
            updatedAt: now,
          };
        }
      } else if (op.action === 'add') {
        nextIndexed.unshift({
          id: genId('idx'),
          archiveId: archive.id,
          characterId: character.id,
          source: 'chat',
          themeTitle: op.themeTitle || `${sourceChatTitle}主题记录`,
          summary: op.summary || shortTermSummaryText,
          keywords: op.keywords && op.keywords.length > 0 ? op.keywords : localKeywords,
          valence: typeof op.valence === 'number' ? op.valence : localEmotion.valence,
          arousal: typeof op.arousal === 'number' ? op.arousal : localEmotion.arousal,
          emotionLabel: op.emotionLabel || localEmotion.emotionLabel,
          weight: typeof op.weight === 'number' ? op.weight : localEmotion.weight,
          decayRate: 0.08,
          recallCount: 1,
          lastRecalledAt: now,
          shortTermIds: [shortTermId],
          rawBindings: [rawBinding],
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  } else {
    // 本地自动归纳合并：检查关键词重合度以合并到已有主题事件，否则创建新主题索引
    const matchIdx = nextIndexed.findIndex((existing) =>
      existing.keywords.some((k) => localKeywords.includes(k))
    );

    if (matchIdx >= 0) {
      const existing = nextIndexed[matchIdx];
      const mergedKeywords = Array.from(new Set([...existing.keywords, ...localKeywords])).slice(0, 8);
      nextIndexed[matchIdx] = {
        ...existing,
        summary: `${existing.summary}\n• ${shortTermSummaryText}`,
        keywords: mergedKeywords,
        valence: Number(((existing.valence + localEmotion.valence) / 2).toFixed(2)),
        arousal: Math.max(existing.arousal, localEmotion.arousal),
        weight: Math.min(1, Number((existing.weight + 0.08).toFixed(2))),
        recallCount: existing.recallCount + 1,
        lastRecalledAt: now,
        shortTermIds: [...existing.shortTermIds, shortTermId],
        rawBindings: [...existing.rawBindings, rawBinding],
        updatedAt: now,
      };
    } else {
      const themeTitle =
        localKeywords.length > 0
          ? `${localKeywords.slice(0, 2).join('与')}相关对话`
          : `${sourceChatTitle}记录`;
      nextIndexed.unshift({
        id: genId('idx'),
        archiveId: archive.id,
        characterId: character.id,
        source: 'chat',
        themeTitle,
        summary: shortTermSummaryText,
        keywords: localKeywords,
        valence: localEmotion.valence,
        arousal: localEmotion.arousal,
        emotionLabel: localEmotion.emotionLabel,
        weight: localEmotion.weight,
        decayRate: 0.08,
        recallCount: 1,
        lastRecalledAt: now,
        shortTermIds: [shortTermId],
        rawBindings: [rawBinding],
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  if (aiResult && aiResult.permanentOps.length > 0) {
    for (const op of aiResult.permanentOps) {
      if (op.action === 'delete' && op.targetId) {
        nextPermanent = nextPermanent.filter((p) => p.id !== op.targetId);
      } else if (op.action === 'merge' && op.targetId) {
        const idx = nextPermanent.findIndex((p) => p.id === op.targetId);
        if (idx >= 0) {
          const existing = nextPermanent[idx];
          nextPermanent[idx] = {
            ...existing,
            title: op.title || existing.title,
            content: op.content || existing.content,
            importance: typeof op.importance === 'number' ? op.importance : existing.importance,
            updatedAt: now,
          };
        }
      } else if (op.action === 'add' && op.content) {
        nextPermanent.unshift({
          id: genId('perm'),
          archiveId: archive.id,
          characterId: character.id,
          category: op.category || 'milestone',
          title: op.title || '重要记忆',
          content: op.content,
          importance: typeof op.importance === 'number' ? op.importance : 0.85,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  } else {
    // 本地检测特殊纪念日 / 约定 / 情感态度信号，自动补充或合并永久记忆
    const combinedText = messages.map((m) => m.content).join('\n');
    if (/纪念日|生日|周年|第一次|约定/.test(combinedText)) {
      const existingAnnivIdx = nextPermanent.findIndex(
        (p) => p.category === 'anniversary' && p.title === '重要纪念日与约定'
      );
      if (existingAnnivIdx >= 0) {
        const existing = nextPermanent[existingAnnivIdx];
        nextPermanent[existingAnnivIdx] = {
          ...existing,
          content: `${existing.content}\n• ${shortTermSummaryText}`,
          updatedAt: now,
        };
      } else {
        nextPermanent.unshift({
          id: genId('perm'),
          archiveId: archive.id,
          characterId: character.id,
          category: 'anniversary',
          title: '重要纪念日与约定',
          content: shortTermSummaryText,
          importance: 0.9,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  const updatedArchive: MemoryArchive = {
    ...archive,
    shortTermMemories: [shortTermMemory, ...archive.shortTermMemories],
    indexedMemories: nextIndexed,
    permanentMemories: nextPermanent,
    updatedAt: now,
  };

  return {
    updatedArchive,
    usedAiApi: Boolean(aiResult),
    shortTermMemory,
  };
}
