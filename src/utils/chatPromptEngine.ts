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
  StRegexScript,
  TavernEngineSettings,
  TimeSettings,
  TokenUsageRecord,
  UserMask,
  WorldBook,
  WorldBookSelectiveLogic,
} from '../types/models';
import { buildBehaviorPolicyPromptSection } from './behaviorWhitelist';
import { buildFamilyPromptSection } from './islandFamilyEngine';
import { MUFY_STATUS_BAR_PROMPT_SECTION } from './mufyStatusEngine';
import { buildCharacterRelationsPromptSection } from './relationPromptHelper';
import { buildVariablePromptSection, stripVarUpdateBlocks } from './variableEngine';
import {
  matchIndexedMemoriesByText,
  sortIndexedMemoriesByRecall,
} from './memoryEngine';
import {
  executeUnifiedChatRequest,
  type UnifiedChatMessage,
} from './apiTransportEngine';
import {
  applyRegexScripts,
  buildMacroContext,
  estimateMessagesTokens,
  estimateTextTokens,
  evaluateStMacros,
  getCardDepthPrompt,
  mergeRegexScripts,
  parseMesExampleTurns,
  stripReasoningBlocks,
  type StMacroContext,
} from './sillyTavernEngine';
import { formatContextTimePrompt } from './timeEngine';

function svgStickerUri(label: string, accent: string, symbol: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" rx="28" fill="#FDFBF7" stroke="#DFD7C8" stroke-width="4"/><circle cx="80" cy="64" r="32" fill="#E8EEF3" stroke="${accent}" stroke-width="3"/><text x="80" y="73" text-anchor="middle" font-size="24" font-family="sans-serif" fill="#2F3A44">${symbol}</text><text x="80" y="128" text-anchor="middle" font-size="16" font-weight="600" font-family="sans-serif" fill="#4B6277">${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_STICKERS: StickerItem[] = [
  {
    id: 'stk_hug',
    name: '抱抱',
    url: svgStickerUri('抱抱', '#6E859B', '(つд⊂)'),
    isBuiltin: true,
  },
  {
    id: 'stk_pat',
    name: '摸摸头',
    url: svgStickerUri('摸摸头', '#6E859B', '(´•ω•`)'),
    isBuiltin: true,
  },
  {
    id: 'stk_happy',
    name: '开心',
    url: svgStickerUri('开心', '#6E859B', '(≧▽≦)'),
    isBuiltin: true,
  },
  {
    id: 'stk_shy',
    name: '害羞',
    url: svgStickerUri('害羞', '#8FA3B5', '(*/ω＼*)'),
    isBuiltin: true,
  },
  {
    id: 'stk_sleepy',
    name: '晚安困困',
    url: svgStickerUri('晚安', '#5F778D', 'zzZ'),
    isBuiltin: true,
  },
  {
    id: 'stk_cheers',
    name: '干杯',
    url: svgStickerUri('干杯', '#6E859B', '✧٩(ˊωˋ*)'),
    isBuiltin: true,
  },
];

interface NormalizedBookEntry {
  uid: string;
  title: string;
  content: string;
  position: 'before_char' | 'after_char' | 'at_depth';
  depth: number;
  order: number;
  role: 'system' | 'user' | 'assistant';
  keys: string[];
  secondaryKeys: string[];
  isConstant: boolean;
  selectiveLogic: WorldBookSelectiveLogic;
  caseSensitive: boolean;
  matchWholeWords: boolean;
  useRegex: boolean;
}

function doesKeywordMatch(
  haystack: string,
  keyword: string,
  opts: { caseSensitive: boolean; matchWholeWords: boolean; useRegex: boolean }
): boolean {
  const cleanKw = keyword.trim();
  if (!cleanKw) return false;

  if (opts.useRegex || (/^\/.+\/[gimsuy]*$/.test(cleanKw) && cleanKw.length > 2)) {
    const slashMatch = cleanKw.match(/^\/([\s\S]+)\/([gimsuy]*)$/);
    try {
      const pattern = slashMatch ? slashMatch[1] : cleanKw;
      let flags = slashMatch ? slashMatch[2] : '';
      if (!opts.caseSensitive && !flags.includes('i')) flags += 'i';
      const re = new RegExp(pattern, flags.replace(/g/g, ''));
      return re.test(haystack);
    } catch {
      // Fallback to substring check if invalid regex
    }
  }

  const targetHaystack = opts.caseSensitive ? haystack : haystack.toLowerCase();
  const targetKw = opts.caseSensitive ? cleanKw : cleanKw.toLowerCase();

  if (opts.matchWholeWords && /^[a-zA-Z0-9_\s-]+$/.test(targetKw)) {
    const escaped = targetKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, opts.caseSensitive ? '' : 'i');
    return re.test(haystack);
  }

  return targetHaystack.includes(targetKw);
}

function checkSelectiveSecondary(
  haystack: string,
  secondaryKeys: string[],
  logic: WorldBookSelectiveLogic,
  opts: { caseSensitive: boolean; matchWholeWords: boolean; useRegex: boolean }
): boolean {
  const validKeys = secondaryKeys.map((k) => k.trim()).filter(Boolean);
  if (validKeys.length === 0) return true;

  const hits = validKeys.map((k) => doesKeywordMatch(haystack, k, opts));
  if (logic === 'and_all') return hits.every(Boolean);
  if (logic === 'not_any') return hits.every((h) => !h);
  if (logic === 'not_all') return !hits.every(Boolean);
  return hits.some(Boolean); // and_any default
}

function collectMatchedWorldBookEntries(params: {
  character: CharacterProfile;
  worldBooks: WorldBook[];
  messages: ChatMessage[];
  macroCtx: StMacroContext;
  regexScripts: StRegexScript[];
}): NormalizedBookEntry[] {
  const { character, worldBooks, messages, macroCtx, regexScripts } = params;
  const activeBooks = worldBooks.filter(
    (b) => b.isGlobal || character.worldBookIds.includes(b.id)
  );

  let maxScanDepth = 8;
  let recursiveEnabled = false;
  let tokenBudget = 0;

  const pool: NormalizedBookEntry[] = [];

  for (const book of activeBooks) {
    if (typeof book.scanDepth === 'number' && book.scanDepth > 0) {
      maxScanDepth = Math.max(maxScanDepth, book.scanDepth);
    }
    if (book.recursiveScanning) recursiveEnabled = true;
    if (typeof book.tokenBudget === 'number' && book.tokenBudget > 0) {
      tokenBudget = Math.max(tokenBudget, book.tokenBudget);
    }

    for (const entry of book.entries) {
      if (!entry.enabled || !entry.content.trim()) continue;
      pool.push({
        uid: `wb_${book.id}_${entry.id}`,
        title: entry.title || entry.keys[0] || '世界书条目',
        content: entry.content.trim(),
        position: entry.position,
        depth: entry.depth ?? 4,
        order: entry.order ?? 100,
        role: entry.role ?? 'system',
        keys: entry.keys ?? [],
        secondaryKeys: entry.secondaryKeys ?? [],
        isConstant: entry.triggerMode === 'constant',
        selectiveLogic: entry.selectiveLogic ?? 'and_any',
        caseSensitive: Boolean(entry.caseSensitive),
        matchWholeWords: Boolean(entry.matchWholeWords),
        useRegex: Boolean(entry.useRegex),
      });
    }
  }

  // Embedded Character Card V2/V3 character_book
  const charBook = character.card?.data?.character_book;
  if (charBook && Array.isArray(charBook.entries)) {
    if (typeof charBook.scan_depth === 'number' && charBook.scan_depth > 0) {
      maxScanDepth = Math.max(maxScanDepth, charBook.scan_depth);
    }
    if (charBook.recursive_scanning) recursiveEnabled = true;
    if (typeof charBook.token_budget === 'number' && charBook.token_budget > 0) {
      tokenBudget = Math.max(tokenBudget, charBook.token_budget);
    }

    charBook.entries.forEach((entry, idx) => {
      if (!entry.enabled || !entry.content?.trim()) return;
      const ext = (entry.extensions ?? {}) as Record<string, unknown>;
      const rawPos = ext.position_mode ?? ext.position ?? entry.position;
      const position: NormalizedBookEntry['position'] =
        rawPos === 'at_depth' || rawPos === 4
          ? 'at_depth'
          : rawPos === 'after_char' || rawPos === 1
            ? 'after_char'
            : 'before_char';
      const rawRole = ext.role;
      const role: NormalizedBookEntry['role'] =
        rawRole === 1 || rawRole === 'user'
          ? 'user'
          : rawRole === 2 || rawRole === 'assistant'
            ? 'assistant'
            : 'system';
      const rawLogic = ext.selectiveLogic;
      const selectiveLogic: WorldBookSelectiveLogic =
        rawLogic === 1 || rawLogic === 'not_all'
          ? 'not_all'
          : rawLogic === 2 || rawLogic === 'not_any'
            ? 'not_any'
            : rawLogic === 3 || rawLogic === 'and_all'
              ? 'and_all'
              : 'and_any';

      pool.push({
        uid: `cb_${entry.id ?? idx}`,
        title: entry.name || entry.comment || (Array.isArray(entry.keys) && entry.keys[0] ? String(entry.keys[0]) : '内嵌世界书'),
        content: entry.content.trim(),
        position,
        depth: typeof ext.depth === 'number' ? ext.depth : 4,
        order: entry.insertion_order ?? 100,
        role,
        keys: Array.isArray(entry.keys) ? entry.keys.map(String) : [],
        secondaryKeys: Array.isArray(entry.secondary_keys) ? entry.secondary_keys.map(String) : [],
        isConstant: Boolean(entry.constant),
        selectiveLogic: entry.selective === false ? 'and_any' : selectiveLogic,
        caseSensitive: Boolean(entry.case_sensitive ?? ext.case_sensitive),
        matchWholeWords: Boolean(ext.match_whole_words),
        useRegex: Boolean(ext.use_regex),
      });
    });
  }

  let scanHaystack = messages
    .slice(-Math.min(40, maxScanDepth))
    .map((m) => formatMessageForContext(m))
    .join('\n');

  const triggeredIds = new Set<string>();
  const triggered: NormalizedBookEntry[] = [];
  const maxPasses = recursiveEnabled ? 3 : 1;

  for (let pass = 0; pass < maxPasses; pass += 1) {
    let addedInPass = false;
    for (const item of pool) {
      if (triggeredIds.has(item.uid)) continue;

      const matchOpts = {
        caseSensitive: item.caseSensitive,
        matchWholeWords: item.matchWholeWords,
        useRegex: item.useRegex,
      };
      const primaryMatch = item.keys.some((k) => doesKeywordMatch(scanHaystack, k, matchOpts));
      const secondaryPass = checkSelectiveSecondary(
        scanHaystack,
        item.secondaryKeys,
        item.selectiveLogic,
        matchOpts
      );

      if (item.isConstant || (primaryMatch && secondaryPass)) {
        const evaluatedContent = applyRegexScripts(
          evaluateStMacros(item.content, macroCtx),
          regexScripts,
          5,
          { ctx: macroCtx, mode: 'prompt' }
        ).trim();

        if (!evaluatedContent) continue;

        triggeredIds.add(item.uid);
        triggered.push({
          ...item,
          content: evaluatedContent,
        });
        scanHaystack += `\n${evaluatedContent}`;
        addedInPass = true;
      }
    }
    if (!addedInPass) break;
  }

  const sorted = triggered.sort((a, b) => a.order - b.order);

  // Respect rough character ceiling if tokenBudget is configured
  if (tokenBudget > 0) {
    const maxChars = tokenBudget * 3;
    let usedChars = 0;
    const budgeted: NormalizedBookEntry[] = [];
    for (const item of sorted) {
      if (item.isConstant || usedChars + item.content.length <= maxChars || budgeted.length === 0) {
        budgeted.push(item);
        usedChars += item.content.length;
      }
    }
    return budgeted;
  }

  return sorted;
}

export interface WorldBookMatchTestItem {
  id: string;
  title: string;
  isConstant: boolean;
  position: NormalizedBookEntry['position'];
  tokens: number;
  pass: number;
}

export interface WorldBookMatchTestResult {
  matched: WorldBookMatchTestItem[];
  totalTokens: number;
  budgetTokens: number;
  trimmedCount: number;
}

export function simulateWorldBookMatch(
  book: WorldBook,
  sampleText: string
): WorldBookMatchTestResult {
  const pool = book.entries
    .filter((e) => e.enabled && e.content.trim().length > 0)
    .map((e) => ({
      id: e.id,
      title: e.title || e.keys[0] || '未命名条目',
      content: e.content.trim(),
      position: e.position,
      order: e.order ?? 100,
      keys: e.keys ?? [],
      secondaryKeys: e.secondaryKeys ?? [],
      isConstant: e.triggerMode === 'constant',
      selectiveLogic: e.selectiveLogic ?? 'and_any',
      caseSensitive: Boolean(e.caseSensitive),
      matchWholeWords: Boolean(e.matchWholeWords),
      useRegex: Boolean(e.useRegex),
    }));

  let haystack = sampleText;
  const triggeredIds = new Set<string>();
  const rawMatched: Array<{
    id: string;
    title: string;
    isConstant: boolean;
    position: NormalizedBookEntry['position'];
    order: number;
    content: string;
    tokens: number;
    pass: number;
  }> = [];

  const maxPasses = book.recursiveScanning ? 3 : 1;
  for (let pass = 1; pass <= maxPasses; pass += 1) {
    let added = false;
    for (const item of pool) {
      if (triggeredIds.has(item.id)) continue;
      const matchOpts = {
        caseSensitive: item.caseSensitive,
        matchWholeWords: item.matchWholeWords,
        useRegex: item.useRegex,
      };
      const primaryMatch = item.keys.some((k) => doesKeywordMatch(haystack, k, matchOpts));
      const secondaryPass = checkSelectiveSecondary(
        haystack,
        item.secondaryKeys,
        item.selectiveLogic,
        matchOpts
      );
      if (item.isConstant || (primaryMatch && secondaryPass)) {
        triggeredIds.add(item.id);
        rawMatched.push({
          id: item.id,
          title: item.title,
          isConstant: item.isConstant,
          position: item.position,
          order: item.order,
          content: item.content,
          tokens: estimateTextTokens(item.content),
          pass,
        });
        haystack += `\n${item.content}`;
        added = true;
      }
    }
    if (!added) break;
  }

  rawMatched.sort((a, b) => a.order - b.order);

  const budgetTokens = typeof book.tokenBudget === 'number' && book.tokenBudget > 0 ? book.tokenBudget : 0;
  let finalList = rawMatched;
  let trimmedCount = 0;

  if (budgetTokens > 0) {
    const maxChars = budgetTokens * 3;
    let usedChars = 0;
    const kept: typeof rawMatched = [];
    for (const item of rawMatched) {
      if (item.isConstant || usedChars + item.content.length <= maxChars || kept.length === 0) {
        kept.push(item);
        usedChars += item.content.length;
      } else {
        trimmedCount += 1;
      }
    }
    finalList = kept;
  }

  return {
    matched: finalList.map(({ id, title, isConstant, position, tokens, pass }) => ({
      id,
      title,
      isConstant,
      position,
      tokens,
      pass,
    })),
    totalTokens: finalList.reduce((acc, item) => acc + item.tokens, 0),
    budgetTokens,
    trimmedCount,
  };
}

export function formatMessageForContext(msg: ChatMessage): string {
  const type = msg.messageType ?? 'text';
  if (type === 'voice') {
    return `[语音 ${msg.voiceDuration ?? 3}秒] ${msg.content}`;
  }
  if (type === 'transfer') {
    const statusMap = {
      pending: '待收款',
      accepted: '已收款',
      declined: '已退回',
    } as const;
    const statusLabel = statusMap[msg.transferStatus ?? 'pending'];
    const note = msg.transferNote || msg.content || '转账';
    return `[转账 ¥${(msg.transferAmount ?? 0).toFixed(2)} · ${statusLabel}] ${note}`;
  }
  if (type === 'sticker') {
    return `[表情包: ${msg.stickerName || msg.content || '表情'}]`;
  }
  if (type === 'image') {
    return `[图片: ${msg.imagePrompt || msg.content || '照片'}]`;
  }
  return msg.content;
}

export interface ApiMessagePayload {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface PromptPipelineInspection {
  messages: Array<ApiMessagePayload & { zone: 'prefix' | 'dynamic'; tokens: number }>;
  totalTokens: number;
  prefixTokens: number;
  dynamicTokens: number;
  prefixRatio: number;
  matchedWorldBookTitles: string[];
  sectionBreakdown: {
    preset: number;
    character: number;
    worldBook: number;
    memory: number;
    history: number;
  };
  prefixCacheOptimized: boolean;
}

const ST_SLOT_IDENTIFIERS = new Set([
  'charDescription',
  'charPersonality',
  'scenario',
  'personaDescription',
  'worldInfoBefore',
  'worldInfoAfter',
  'dialogueExamples',
  'chatHistory',
]);

export function inspectPromptPipeline(params: {
  character: CharacterProfile;
  worldBooks: WorldBook[];
  archive: MemoryArchive | null;
  messages: ChatMessage[];
  stickers: StickerItem[];
  preset?: ChatPreset | null;
  imageApiEnabled?: boolean;
  isGroup?: boolean;
  groupName?: string;
  groupMembers?: CharacterProfile[];
  isStoryMode?: boolean;
  crossChannelMessages?: ChatMessage[];
  timeSettings?: TimeSettings;
  userMask?: UserMask | null;
  globalRegexRules?: GlobalRegexRule[];
  prefixCacheOptimization?: boolean;
  behaviorPolicy?: IslandBehaviorPolicy | null;
  familyState?: IslandPairFamilyState | null;
  pairChildren?: IslandChildProfile[];
  allCharacters?: CharacterProfile[];
  characterRelations?: CharacterRelationEdge[];
  storyStatusBarProtocol?: boolean;
  variableDefs?: CharacterVariableDefinition[];
  variableValues?: Record<string, CharacterVariableValue>;
}): PromptPipelineInspection {
  const {
    character,
    worldBooks,
    archive,
    messages,
    stickers,
    preset = null,
    imageApiEnabled = false,
    isGroup = false,
    groupName,
    groupMembers = [],
    isStoryMode = false,
    crossChannelMessages = [],
    timeSettings,
    userMask = null,
    globalRegexRules = [],
    prefixCacheOptimization = true,
    behaviorPolicy = null,
    familyState = null,
    pairChildren = [],
    allCharacters = [],
    characterRelations = [],
    storyStatusBarProtocol = false,
    variableDefs,
    variableValues,
  } = params;

  const resolvedVarDefs = variableDefs ?? character.variables ?? [];
  const variableBlock =
    !isGroup && resolvedVarDefs.length > 0
      ? buildVariablePromptSection(resolvedVarDefs, variableValues ?? {})
      : '';

  const recentSlice = messages.slice(-30);
  const recentScanText = recentSlice
    .slice(-8)
    .map((m) => formatMessageForContext(m))
    .join('\n');

  const macroCtx = buildMacroContext({
    character,
    userMask,
    timeSettings,
    messages: recentSlice,
    variables: variableValues,
  });
  const regexScripts = mergeRegexScripts(character, globalRegexRules);

  const wbEntries = collectMatchedWorldBookEntries({
    character,
    worldBooks,
    messages: recentSlice,
    macroCtx,
    regexScripts,
  });
  const beforeCharWb = wbEntries
    .filter((e) => e.position === 'before_char')
    .map((e) => e.content)
    .join('\n');
  const afterCharWb = wbEntries
    .filter((e) => e.position === 'after_char')
    .map((e) => e.content)
    .join('\n');
  const atDepthWb = wbEntries.filter((e) => e.position === 'at_depth');

  // Assemble Character Card V2/V3 info with macro resolution
  const cardData = character.card?.data;
  const evalMacro = (raw?: string) => evaluateStMacros((raw || '').trim(), macroCtx).trim();

  const cardSystemPrompt = evalMacro(cardData?.system_prompt);
  const resolvedPersonality = evalMacro(character.personality || cardData?.personality);
  const resolvedDescription = evalMacro(character.persona || cardData?.description);
  const resolvedScenario = evalMacro(cardData?.scenario);
  const resolvedPostHistory = evalMacro(cardData?.post_history_instructions);
  const exampleTurns = parseMesExampleTurns(cardData?.mes_example || '', macroCtx);
  const depthPrompt = getCardDepthPrompt(character);

  const charBioLines: string[] = [];
  if (cardSystemPrompt) charBioLines.push(cardSystemPrompt);
  charBioLines.push(`角色姓名：${character.name}${cardData?.nickname ? `（昵称：${cardData.nickname}）` : ''}`);
  if (character.age) charBioLines.push(`年龄：${evalMacro(character.age)}`);
  if (character.gender) charBioLines.push(`性别：${evalMacro(character.gender)}`);
  if (character.relationToUser) charBioLines.push(`与用户关系：${evalMacro(character.relationToUser)}`);
  if (character.appearance) charBioLines.push(`外貌特征：${evalMacro(character.appearance)}`);
  if (resolvedPersonality) charBioLines.push(`性格特点：${resolvedPersonality}`);
  if (resolvedDescription) charBioLines.push(`个人设定：${resolvedDescription}`);
  if (character.background) charBioLines.push(`角色经历：${evalMacro(character.background)}`);
  if (resolvedScenario) charBioLines.push(`当前场景：${resolvedScenario}`);
  if (characterRelations.length > 0 && allCharacters.length > 0) {
    const relationsContextBlock = buildCharacterRelationsPromptSection({
      character,
      allCharacters,
      relations: characterRelations,
      activeGroupMemberIds: isGroup ? groupMembers.map((m) => m.id) : undefined,
    });
    if (relationsContextBlock) {
      charBioLines.push(relationsContextBlock);
    }
  }

  // Split Static Permanent Memories (Prefix-safe) from Dynamic Indexed/Short-Term Memories
  const staticMemorySections: string[] = [];
  const dynamicMemorySections: string[] = [];
  if (archive) {
    if (archive.permanentMemories.length > 0) {
      const topPerm = [...archive.permanentMemories]
        .sort((a, b) => b.importance - a.importance)
        .slice(0, 8)
        .map((p) => `- [${p.title}] ${p.content}`);
      staticMemorySections.push(`【永久记忆（人格底色与重要羁绊）】\n${topPerm.join('\n')}`);
    }

    if (archive.indexedMemories.length > 0) {
      const matched = matchIndexedMemoriesByText(archive.indexedMemories, recentScanText);
      const topRecall = sortIndexedMemoriesByRecall(archive.indexedMemories).slice(0, 4);
      const mergedMap = new Map<string, (typeof topRecall)[number]>();
      for (const m of [...matched, ...topRecall]) {
        if (!mergedMap.has(m.id)) mergedMap.set(m.id, m);
      }
      const selectedIndexed = Array.from(mergedMap.values()).slice(0, 5);
      if (selectedIndexed.length > 0) {
        const lines = selectedIndexed.map(
          (m) => `- 「${m.themeTitle}」(${m.emotionLabel})：${m.summary}`
        );
        dynamicMemorySections.push(`【索引记忆（检索唤醒的主题事件）】\n${lines.join('\n')}`);
      }
    }

    if (archive.shortTermMemories.length > 0) {
      const recentShort = archive.shortTermMemories
        .slice(0, 4)
        .map((s) => `- (${s.sourceChatTitle}) ${s.summary}`);
      dynamicMemorySections.push(`【短时记忆（近期对话延续）】\n${recentShort.join('\n')}`);
    }
  }

  const crossSlice = crossChannelMessages.slice(-10);
  if (crossSlice.length > 0) {
    const crossLines = crossSlice.map((m) => {
      const speaker =
        m.senderRole === 'user'
          ? macroCtx.userName
          : m.senderName || character.name;
      const body = evaluateStMacros(formatMessageForContext(m), macroCtx).trim();
      return `- ${speaker}：${body}`;
    });
    dynamicMemorySections.push(
      isStoryMode
        ? `【近期线上聊天 APP 对话（记忆互通 · 线下仍记得线上交流内容）】\n${crossLines.join('\n')}`
        : `【近期线下剧情模式互动（记忆互通 · 线上仍记得线下发生的事）】\n${crossLines.join('\n')}`
    );
  }

  const allMemorySections = [...staticMemorySections, ...dynamicMemorySections];

  const behaviorPolicyBlock = behaviorPolicy
    ? buildBehaviorPolicyPromptSection(behaviorPolicy, character.name, macroCtx.userName)
    : '';
  const familyContextBlock =
    familyState || pairChildren.length > 0
      ? buildFamilyPromptSection(familyState, pairChildren)
      : '';

  const stickerNames = stickers.map((s) => s.name).join('、');
  const formatGuide = isStoryMode
    ? [
        `【剧情模式混合叙事与 HTML/CSS 渲染规范】`,
        `【线上线下与记忆互通设定】当前为「剧情模式」（你与用户正处于线下面对面互动中，非手机聊天软件）。你与手机「聊天 APP」记忆完全互通，自然记得双方在线上聊天里说过的话与约定。`,
        `你正在以「${character.name}」的视角与用户进行沉浸式长篇互动剧情演绎（非手机聊天软件）。`,
        `1. 叙事与对话结合：穿插环境描写、动作神态、心理活动与角色台词，禁止使用 [语音|...]、[转账|...]、[表情|...] 等聊天软件气泡格式。`,
        `2. 混合 HTML/CSS 组件：在合适剧情节点穿插安全 HTML 卡片与 CSS 样式（可直接输出 <div class="...">...</div> 或 <style>...</style>，不要用反引号包成纯代码说明）。支持：信件(.letter-card)、日记(.diary-card)、便签(.note-card)、状态面板(.status-panel)、角色信息卡(.character-card)、剧情事件卡(.event-card)、物品展示(.item-card)、好感度进度条(.affection-bar)、游戏状态栏(.game-hud)、折叠面板(<details>)、以及剧情选项(.story-options 内放 <button data-story-option="选项文本">选项文本</button>)。`,
        `3. 安全限制：绝对禁止输出 <script>、<iframe>、on* 事件属性或任何 JavaScript 代码，仅使用纯 HTML、<svg> 图标与 <style> CSS。`,
        storyStatusBarProtocol ? MUFY_STATUS_BAR_PROMPT_SECTION : '',
      ]
        .filter(Boolean)
        .join('\n')
    : [
        `【聊天室回复规范】`,
        `【线上线下与记忆互通设定】当前为手机「聊天 APP」线上对话（双方目前并不在线下面对面相处）。你与「剧情模式」线下互动记忆完全互通，自然记得双方在线下经历过的事件、细节与约定。`,
        `你正在手机聊天室中以「${character.name}」的身份与用户实时对话，请保持口语化、自然真实的角色扮演口吻。`,
        `请像真人发微信一样「一截一截」自然回复：将一次回应拆成 2～5 条简短连贯的消息（用换行分隔每条气泡，每次发几字到一两句话，避免堆砌成大段长文；切忌用长篇小说体）。`,
        isGroup
          ? `当前为群聊「${groupName || '群聊'}」，群成员有：${groupMembers.map((m) => m.name).join('、')}、${macroCtx.userName}（用户）。本次仅由「${character.name}」发言，请直接输出「${character.name}」的回复，不要代其他角色发言，也不要加“${character.name}:”前缀。`
          : `当前为单人私聊窗口。`,
        `如需发送语音、转账、表情包或图片，可在独立行使用以下格式（正常文字无需标签）：`,
        `- 语音条：[语音|秒数|语音转文字内容]（例：[语音|4|今天风好大，你出门记得带外套]）`,
        `- 转账卡片：[转账|金额|备注]（例：[转账|52.00|拿去买杯热饮]）`,
        stickerNames ? `- 表情包：[表情|表情名称]（可用表情：${stickerNames}）` : '',
        imageApiEnabled
          ? `- 发送图片：[生图|画面描述]（例：[生图|夕阳下的海边咖啡馆窗边，暖色胶片质感]）`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

  const userMaskSections: string[] = [];
  if (userMask) {
    if (userMask.name.trim()) userMaskSections.push(`用户名称 / OC 姓名：${userMask.name.trim()}`);
    if (userMask.gender.trim()) userMaskSections.push(`性别：${userMask.gender.trim()}`);
    if (userMask.age.trim()) userMaskSections.push(`年龄：${userMask.age.trim()}`);
    if (userMask.identity.trim()) userMaskSections.push(`身份定位：${userMask.identity.trim()}`);
    if (userMask.appearance.trim()) userMaskSections.push(`外貌特征：${userMask.appearance.trim()}`);
    if (userMask.personality.trim()) userMaskSections.push(`性格特点：${userMask.personality.trim()}`);
    if (userMask.background.trim()) userMaskSections.push(`背景与补充人设：${userMask.background.trim()}`);
  }

  // Build history messages with user regex + macro evaluation
  const historyMsgs: ApiMessagePayload[] = recentSlice.map((msg, idx) => {
    const depthFromEnd = recentSlice.length - 1 - idx;
    let formatted = evaluateStMacros(formatMessageForContext(msg), macroCtx);
    formatted = applyRegexScripts(
      formatted,
      regexScripts,
      msg.senderRole === 'user' ? 1 : 2,
      { ctx: macroCtx, mode: 'prompt', depth: depthFromEnd }
    );

    if (msg.senderRole === 'user') {
      const userLabel =
        msg.senderName && msg.senderName !== '我'
          ? msg.senderName
          : userMask?.name?.trim() || '我';
      return {
        role: 'user',
        content: isGroup || userLabel !== '我' ? `${userLabel}：${formatted}` : formatted,
      };
    }
    if (isGroup && msg.senderId !== character.id) {
      return {
        role: 'user',
        content: `${msg.senderName}：${formatted}`,
      };
    }
    return {
      role: 'assistant',
      content: formatted,
    };
  });

  // Collect all in-chat depth injections
  interface DepthInjection {
    depth: number;
    order: number;
    role: 'system' | 'user' | 'assistant';
    content: string;
  }
  const depthInjections: DepthInjection[] = [];

  for (const item of atDepthWb) {
    depthInjections.push({
      depth: item.depth,
      order: item.order,
      role: item.role,
      content: item.content,
    });
  }

  if (depthPrompt) {
    const evaluatedDepth = applyRegexScripts(
      evaluateStMacros(depthPrompt.prompt, macroCtx),
      regexScripts,
      5,
      { ctx: macroCtx, mode: 'prompt' }
    ).trim();
    if (evaluatedDepth) {
      depthInjections.push({
        depth: depthPrompt.depth ?? 4,
        order: 500,
        role: depthPrompt.role ?? 'system',
        content: evaluatedDepth,
      });
    }
  }

  const presetEntries = preset
    ? [...preset.entries]
        .filter((e) => e.enabled && (e.marker || e.content.trim().length > 0))
        .sort((a, b) => a.order - b.order)
    : [];

  for (const entry of presetEntries) {
    if (entry.injectionPosition === 1 && entry.content.trim()) {
      depthInjections.push({
        depth: entry.injectionDepth ?? 4,
        order: entry.injectionOrder ?? entry.order,
        role: entry.role,
        content: evaluateStMacros(entry.content.trim(), macroCtx),
      });
    }
  }

  if (depthInjections.length > 0) {
    depthInjections.sort((a, b) => (b.depth !== a.depth ? b.depth - a.depth : a.order - b.order));
    for (const inj of depthInjections) {
      const insertIdx = Math.max(0, historyMsgs.length - inj.depth);
      historyMsgs.splice(insertIdx, 0, {
        role: inj.role,
        content: inj.content,
      });
    }
  }

  const usesStSlots = presetEntries.some(
    (e) => e.marker || (e.identifier && ST_SLOT_IDENTIFIERS.has(e.identifier))
  );

  const taggedMessages: Array<ApiMessagePayload & { zone: 'prefix' | 'dynamic' }> = [];
  const timeBlock = timeSettings ? `【当前时间】\n${formatContextTimePrompt(timeSettings)}` : '';

  const pushTagged = (role: ApiMessagePayload['role'], text: string, zone: 'prefix' | 'dynamic') => {
    const t = text.trim();
    if (t) taggedMessages.push({ role, content: t, zone });
  };

  let presetTokens = 0;

  if (usesStSlots) {
    let insertedChatHistory = false;
    let insertedWorldBefore = false;
    let insertedCharBio = false;
    let insertedUserPersona = false;
    let insertedWorldAfter = false;
    let insertedExamples = false;

    if (!prefixCacheOptimization && timeBlock) {
      pushTagged('system', timeBlock, 'dynamic');
    }

    for (const entry of presetEntries) {
      if (entry.injectionPosition === 1) continue;

      const ident = entry.identifier || entry.id;

      if (ident === 'worldInfoBefore') {
        insertedWorldBefore = true;
        if (beforeCharWb) pushTagged('system', `【世界书设定（前置）】\n${beforeCharWb}`, 'prefix');
        continue;
      }
      if (ident === 'charDescription') {
        insertedCharBio = true;
        pushTagged('system', `【角色档案】\n${charBioLines.join('\n')}`, 'prefix');
        continue;
      }
      if (ident === 'charPersonality' || ident === 'scenario') {
        if (!insertedCharBio) {
          if (ident === 'charPersonality' && resolvedPersonality) {
            pushTagged('system', `性格特点：${resolvedPersonality}`, 'prefix');
          } else if (ident === 'scenario' && resolvedScenario) {
            pushTagged('system', `当前场景：${resolvedScenario}`, 'prefix');
          }
        }
        continue;
      }
      if (ident === 'personaDescription') {
        insertedUserPersona = true;
        if (userMaskSections.length > 0) {
          pushTagged(
            'system',
            `【当前用户面具（User / OC 设定）】\n${userMaskSections.join('\n')}`,
            'prefix'
          );
        }
        continue;
      }
      if (ident === 'worldInfoAfter') {
        insertedWorldAfter = true;
        if (afterCharWb) pushTagged('system', `【世界书设定（后置）】\n${afterCharWb}`, 'prefix');
        if (staticMemorySections.length > 0) {
          pushTagged('system', staticMemorySections.join('\n\n'), 'prefix');
        }
        if (!prefixCacheOptimization && dynamicMemorySections.length > 0) {
          pushTagged('system', dynamicMemorySections.join('\n\n'), 'dynamic');
        }
        continue;
      }
      if (ident === 'dialogueExamples') {
        insertedExamples = true;
        for (const turn of exampleTurns) {
          pushTagged(turn.role, turn.content, 'prefix');
        }
        continue;
      }
      if (ident === 'chatHistory') {
        insertedChatHistory = true;
        if (prefixCacheOptimization) {
          if (timeBlock) pushTagged('system', timeBlock, 'dynamic');
          if (dynamicMemorySections.length > 0) {
            pushTagged('system', dynamicMemorySections.join('\n\n'), 'dynamic');
          }
        }
        pushTagged('system', formatGuide, 'dynamic');
        if (variableBlock) pushTagged('system', variableBlock, 'dynamic');
        if (behaviorPolicyBlock) pushTagged('system', behaviorPolicyBlock, 'dynamic');
        if (familyContextBlock) pushTagged('system', familyContextBlock, 'dynamic');
        for (const hm of historyMsgs) {
          taggedMessages.push({ ...hm, zone: 'dynamic' });
        }
        continue;
      }

      const evaluated = evaluateStMacros(entry.content.trim(), macroCtx).trim();
      if (evaluated) {
        presetTokens += estimateTextTokens(evaluated);
        pushTagged(entry.role, evaluated, insertedChatHistory ? 'dynamic' : 'prefix');
      }
    }

    if (!insertedWorldBefore && beforeCharWb) {
      taggedMessages.unshift({
        role: 'system',
        content: `【世界书设定（前置）】\n${beforeCharWb}`,
        zone: 'prefix',
      });
    }
    if (!insertedCharBio) {
      taggedMessages.unshift({
        role: 'system',
        content: `【角色档案】\n${charBioLines.join('\n')}`,
        zone: 'prefix',
      });
    }
    if (!insertedUserPersona && userMaskSections.length > 0) {
      taggedMessages.splice(1, 0, {
        role: 'system',
        content: `【当前用户面具（User / OC 设定）】\n${userMaskSections.join('\n')}`,
        zone: 'prefix',
      });
    }
    if (!insertedWorldAfter && (afterCharWb || allMemorySections.length > 0)) {
      const staticExtra = [
        afterCharWb ? `【世界书设定（后置）】\n${afterCharWb}` : '',
        ...staticMemorySections,
      ]
        .filter(Boolean)
        .join('\n\n');
      if (staticExtra) pushTagged('system', staticExtra, 'prefix');
      if (!prefixCacheOptimization && dynamicMemorySections.length > 0) {
        pushTagged('system', dynamicMemorySections.join('\n\n'), 'dynamic');
      }
    }
    if (!insertedExamples && exampleTurns.length > 0) {
      for (const t of exampleTurns) {
        pushTagged(t.role, t.content, 'prefix');
      }
    }
    if (!insertedChatHistory) {
      if (prefixCacheOptimization) {
        if (timeBlock) pushTagged('system', timeBlock, 'dynamic');
        if (dynamicMemorySections.length > 0) {
          pushTagged('system', dynamicMemorySections.join('\n\n'), 'dynamic');
        }
      }
      pushTagged('system', formatGuide, 'dynamic');
      if (variableBlock) pushTagged('system', variableBlock, 'dynamic');
      if (behaviorPolicyBlock) pushTagged('system', behaviorPolicyBlock, 'dynamic');
      if (familyContextBlock) pushTagged('system', familyContextBlock, 'dynamic');
      for (const hm of historyMsgs) {
        taggedMessages.push({ ...hm, zone: 'dynamic' });
      }
    }
  } else {
    for (const entry of presetEntries) {
      if (entry.injectionPosition === 1) continue;
      const evaluated = evaluateStMacros(entry.content.trim(), macroCtx).trim();
      if (evaluated) {
        presetTokens += estimateTextTokens(evaluated);
        pushTagged(entry.role, evaluated, 'prefix');
      }
    }

    if (prefixCacheOptimization) {
      // Static prefix block (cache-invariant across turns)
      const staticParts: string[] = [];
      if (beforeCharWb) staticParts.push(`【世界书设定（前置）】\n${beforeCharWb}`);
      staticParts.push(`【角色档案】\n${charBioLines.join('\n')}`);
      if (userMaskSections.length > 0) {
        staticParts.push(
          `【当前用户面具（User / OC 设定，这是你对当前用户的认知）】\n${userMaskSections.join('\n')}`
        );
      }
      if (afterCharWb) staticParts.push(`【世界书设定（后置）】\n${afterCharWb}`);
      if (staticMemorySections.length > 0) staticParts.push(staticMemorySections.join('\n\n'));
      pushTagged('system', staticParts.join('\n\n'), 'prefix');

      for (const turn of exampleTurns) {
        pushTagged(turn.role, turn.content, 'prefix');
      }

      // Dynamic suffix block (volatile timestamps, recalled memories & recent history)
      const dynamicParts: string[] = [];
      if (timeBlock) dynamicParts.push(timeBlock);
      if (dynamicMemorySections.length > 0) dynamicParts.push(dynamicMemorySections.join('\n\n'));
      dynamicParts.push(formatGuide);
      if (variableBlock) dynamicParts.push(variableBlock);
      if (behaviorPolicyBlock) dynamicParts.push(behaviorPolicyBlock);
      if (familyContextBlock) dynamicParts.push(familyContextBlock);
      pushTagged('system', dynamicParts.join('\n\n'), 'dynamic');

      for (const hm of historyMsgs) {
        taggedMessages.push({ ...hm, zone: 'dynamic' });
      }
    } else {
      const systemParts: string[] = [];
      if (timeBlock) systemParts.push(timeBlock);
      if (beforeCharWb) systemParts.push(`【世界书设定（前置）】\n${beforeCharWb}`);
      systemParts.push(`【角色档案】\n${charBioLines.join('\n')}`);
      if (userMaskSections.length > 0) {
        systemParts.push(
          `【当前用户面具（User / OC 设定，这是你对当前用户的认知）】\n${userMaskSections.join('\n')}`
        );
      }
      if (afterCharWb) systemParts.push(`【世界书设定（后置）】\n${afterCharWb}`);
      if (allMemorySections.length > 0) systemParts.push(allMemorySections.join('\n\n'));
      systemParts.push(formatGuide);
      if (variableBlock) systemParts.push(variableBlock);
      if (behaviorPolicyBlock) systemParts.push(behaviorPolicyBlock);
      if (familyContextBlock) systemParts.push(familyContextBlock);

      pushTagged('system', systemParts.join('\n\n'), 'dynamic');

      for (const turn of exampleTurns) {
        pushTagged(turn.role, turn.content, 'dynamic');
      }

      for (const hm of historyMsgs) {
        taggedMessages.push({ ...hm, zone: 'dynamic' });
      }
    }
  }

  if (resolvedPostHistory) {
    pushTagged('system', resolvedPostHistory, 'dynamic');
  }

  // Ensure monotonic prefix zone boundary before first dynamic message
  let hitDynamic = false;
  const messagesWithStats = taggedMessages.map((msg) => {
    if (msg.zone === 'dynamic') hitDynamic = true;
    const effectiveZone: 'prefix' | 'dynamic' = hitDynamic ? 'dynamic' : 'prefix';
    return {
      role: msg.role,
      content: msg.content,
      zone: effectiveZone,
      tokens: estimateTextTokens(msg.content) + 4,
    };
  });

  const prefixTokens = messagesWithStats
    .filter((m) => m.zone === 'prefix')
    .reduce((sum, m) => sum + m.tokens, 0);
  const dynamicTokens = messagesWithStats
    .filter((m) => m.zone === 'dynamic')
    .reduce((sum, m) => sum + m.tokens, 0);
  const totalTokens = Math.max(1, prefixTokens + dynamicTokens + 3);

  return {
    messages: messagesWithStats,
    totalTokens,
    prefixTokens,
    dynamicTokens,
    prefixRatio: Math.round((prefixTokens / totalTokens) * 100),
    matchedWorldBookTitles: wbEntries.map((e) => e.title),
    sectionBreakdown: {
      preset: presetTokens,
      character: estimateTextTokens(charBioLines.join('\n')),
      worldBook: estimateTextTokens([beforeCharWb, afterCharWb, ...atDepthWb.map((w) => w.content)].join('\n')),
      memory: estimateTextTokens(allMemorySections.join('\n\n')),
      history: estimateMessagesTokens(historyMsgs),
    },
    prefixCacheOptimized: prefixCacheOptimization,
  };
}

export function buildChatCompletionMessages(params: {
  character: CharacterProfile;
  worldBooks: WorldBook[];
  archive: MemoryArchive | null;
  messages: ChatMessage[];
  stickers: StickerItem[];
  preset?: ChatPreset | null;
  imageApiEnabled?: boolean;
  isGroup?: boolean;
  groupName?: string;
  groupMembers?: CharacterProfile[];
  isStoryMode?: boolean;
  crossChannelMessages?: ChatMessage[];
  timeSettings?: TimeSettings;
  userMask?: UserMask | null;
  globalRegexRules?: GlobalRegexRule[];
  prefixCacheOptimization?: boolean;
  behaviorPolicy?: IslandBehaviorPolicy | null;
  familyState?: IslandPairFamilyState | null;
  pairChildren?: IslandChildProfile[];
  allCharacters?: CharacterProfile[];
  characterRelations?: CharacterRelationEdge[];
  storyStatusBarProtocol?: boolean;
  variableDefs?: CharacterVariableDefinition[];
  variableValues?: Record<string, CharacterVariableValue>;
}): ApiMessagePayload[] {
  const inspected = inspectPromptPipeline(params);
  return inspected.messages.map(({ role, content }) => ({ role, content }));
}

export function parseAiReplyToVariants(
  rawText: string,
  stickers: StickerItem[]
): ChatMessageVariant[] {
  const now = Date.now();
  const lines = rawText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return [
      {
        messageType: 'text',
        content: '...',
        createdAt: now,
      },
    ];
  }

  const parsedItems: ChatMessageVariant[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // Match [语音|4|内容]
    const voicePipeMatch = line.match(/^\[语音\s*\|\s*(\d+)\s*\|\s*(.+)\]$/);
    if (voicePipeMatch) {
      parsedItems.push({
        messageType: 'voice',
        voiceDuration: Math.max(1, Math.min(60, Number(voicePipeMatch[1]) || 4)),
        content: voicePipeMatch[2].trim(),
        createdAt: now + i,
      });
      continue;
    }

    // Match [转账|金额|备注]
    const transferMatch = line.match(/^\[转账\s*\|\s*([\d.]+)\s*\|?\s*(.*)\]$/);
    if (transferMatch) {
      const amount = Math.max(0.01, Number(transferMatch[1]) || 1);
      const note = transferMatch[2]?.trim() || '给你转账';
      parsedItems.push({
        messageType: 'transfer',
        transferAmount: amount,
        transferNote: note,
        transferStatus: 'pending',
        content: note,
        createdAt: now + i,
      });
      continue;
    }

    // Match [表情|名称] or [表情包|名称]
    const stickerMatch = line.match(/^\[表情(?:包)?\s*\|\s*(.+)\]$/);
    if (stickerMatch) {
      const name = stickerMatch[1].trim();
      const found =
        stickers.find((s) => s.name === name) ??
        stickers.find((s) => s.name.includes(name) || name.includes(s.name));
      if (found) {
        parsedItems.push({
          messageType: 'sticker',
          stickerName: found.name,
          stickerUrl: found.url,
          content: found.name,
          createdAt: now + i,
        });
        continue;
      }
    }

    // Match [生图|画面描述]
    const imageMatch = line.match(/^\[(?:生图|图片)\s*\|\s*(.+)\]$/);
    if (imageMatch) {
      const prompt = imageMatch[1].trim();
      parsedItems.push({
        messageType: 'image',
        imagePrompt: prompt,
        content: prompt,
        createdAt: now + i,
      });
      continue;
    }

    // Normal text line: merge consecutive plain text lines into one bubble
    const prev = parsedItems[parsedItems.length - 1];
    if (prev && prev.messageType === 'text') {
      prev.content = `${prev.content}\n${line}`;
    } else {
      parsedItems.push({
        messageType: 'text',
        content: line,
        createdAt: now + i,
      });
    }
  }

  return parsedItems;
}

export function splitBurstVariants(variants: ChatMessageVariant[]): ChatMessageVariant[] {
  const expanded: ChatMessageVariant[] = [];
  for (const variant of variants) {
    if (variant.messageType !== 'text') {
      expanded.push(variant);
      continue;
    }
    const subLines = variant.content
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (subLines.length <= 1) {
      expanded.push(variant);
      continue;
    }
    subLines.forEach((line, idx) => {
      expanded.push({
        ...variant,
        content: line,
        createdAt: variant.createdAt + idx,
      });
    });
  }
  return expanded;
}

async function performDialogueRequestWithAntiBlankRetry(params: {
  rawUrl: string;
  apiKey: string;
  model: string;
  protocol?: ChatApiProfile['protocol'];
  proxyMode?: ChatApiProfile['useProxy'];
  useStream?: boolean;
  autoCompatRetry?: boolean;
  messages: ApiMessagePayload[];
  temperature: number;
  topP: number;
  maxTokens: number;
  presencePenalty: number;
  frequencyPenalty: number;
  antiBlankRetries?: number;
  stripThinking?: boolean;
}): Promise<
  | {
      ok: true;
      text: string;
      usage: {
        promptTokens: number;
        completionTokens: number;
        cachedTokens: number;
        totalTokens: number;
        isEstimated: boolean;
      };
      compatApplied: string[];
    }
  | { ok: false; error: string }
> {
  const maxRetries = Math.max(0, Math.min(3, params.antiBlankRetries ?? 1));
  const shouldStripThinking = params.stripThinking !== false;

  const callOnce = async (
    msgs: ApiMessagePayload[],
    tempOverride?: number
  ) => {
    const res = await executeUnifiedChatRequest({
      rawUrl: params.rawUrl,
      apiKey: params.apiKey,
      model: params.model,
      protocol: params.protocol,
      proxyMode: params.proxyMode,
      useStream: params.useStream ?? true,
      autoCompatRetry: params.autoCompatRetry ?? true,
      messages: msgs as UnifiedChatMessage[],
      temperature: tempOverride ?? params.temperature,
      topP: params.topP,
      maxTokens: params.maxTokens,
      presencePenalty: params.presencePenalty,
      frequencyPenalty: params.frequencyPenalty,
    });

    if (!res.ok) return res;
    const cleaned = (shouldStripThinking ? stripReasoningBlocks(res.text) : res.text).trim();
    return {
      ok: true as const,
      text: cleaned,
      usage: res.usage,
      compatApplied: res.compatApplied,
    };
  };

  let attempt = await callOnce(params.messages);
  if (!attempt.ok) return attempt;
  if (attempt.text.length > 0) return attempt;

  for (let r = 0; r < maxRetries; r += 1) {
    const retryMessages: ApiMessagePayload[] = [
      ...params.messages,
      {
        role: 'system',
        content: '请注意：请直接输出角色的有效正文回复，不要留空或仅输出思考过程。',
      },
    ];
    attempt = await callOnce(
      retryMessages,
      Math.min(1.15, (params.temperature || 0.8) + 0.08 * (r + 1))
    );
    if (!attempt.ok) return attempt;
    if (attempt.text.length > 0) return attempt;
  }

  return { ok: false, error: '模型返回为空（已触发防空回重试仍无有效内容）' };
}

export type TokenUsageCallback = (record: Omit<TokenUsageRecord, 'id' | 'createdAt'>) => void;

export async function requestAiChatReply(params: {
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
  preset?: ChatPreset | null;
  messages: ApiMessagePayload[];
  stickers: StickerItem[];
  character?: CharacterProfile | null;
  userMask?: UserMask | null;
  timeSettings?: TimeSettings;
  globalRegexRules?: GlobalRegexRule[];
  tavernSettings?: Partial<TavernEngineSettings>;
  variableValues?: Record<string, CharacterVariableValue>;
  onTokenUsage?: TokenUsageCallback;
}): Promise<{ ok: true; variants: ChatMessageVariant[]; varUpdateSourceText: string } | { ok: false; error: string }> {
  const rawUrl = (params.profile ? params.profile.apiUrl : params.settings.apiUrl).trim();
  const apiKey = (params.profile ? params.profile.apiKey : params.settings.apiKey).trim();
  const model = (params.profile ? params.profile.model : params.settings.model).trim();

  if (!rawUrl || !apiKey || !model) {
    return {
      ok: false,
      error: '请先在桌面「设置 → 聊天 API」中配置接口地址、Key 与模型名称',
    };
  }

  const temperature = params.preset?.temperature ?? params.profile?.temperature ?? 0.8;
  const topP = params.preset?.topP ?? params.profile?.topP ?? 0.95;
  const maxTokens = params.preset?.maxTokens ?? params.profile?.maxTokens ?? 1024;
  const presencePenalty = params.preset?.presencePenalty ?? 0;
  const frequencyPenalty = params.preset?.frequencyPenalty ?? 0;

  try {
    const res = await performDialogueRequestWithAntiBlankRetry({
      rawUrl,
      apiKey,
      model,
      protocol: params.profile?.protocol ?? params.settings.protocol ?? 'auto',
      proxyMode: params.profile?.useProxy ?? params.settings.useProxy ?? 'auto',
      useStream: params.profile?.useStream ?? true,
      autoCompatRetry: params.profile?.autoCompatRetry ?? true,
      messages: params.messages,
      temperature,
      topP,
      maxTokens,
      presencePenalty,
      frequencyPenalty,
      antiBlankRetries: params.tavernSettings?.antiBlankRetries,
      stripThinking: params.tavernSettings?.stripThinking,
    });

    if (!res.ok) return res;

    params.onTokenUsage?.({
      characterId: params.character?.id || 'unknown',
      characterName: params.character?.name || '角色',
      mode: 'chat',
      model,
      ...res.usage,
    });

    let finalContent = res.text;
    const scripts = mergeRegexScripts(params.character, params.globalRegexRules);
    if (params.character || scripts.length > 0) {
      const ctx = params.character
        ? buildMacroContext({
            character: params.character,
            userMask: params.userMask,
            timeSettings: params.timeSettings,
            variables: params.variableValues,
          })
        : undefined;
      finalContent = applyRegexScripts(finalContent, scripts, 2, {
        ctx,
        mode: 'prompt',
        depth: 0,
      });
      if (ctx) {
        finalContent = evaluateStMacros(finalContent, ctx).trim() || res.text;
      }
    }

    const varUpdateSourceText = finalContent;
    const visibleText = stripVarUpdateBlocks(finalContent) || finalContent;

    return {
      ok: true,
      variants: parseAiReplyToVariants(visibleText, params.stickers),
      varUpdateSourceText,
    };
  } catch (err) {
    return {
      ok: false,
      error: `网络请求失败：${err instanceof Error ? err.message : '请检查接口地址或连接方式'}`,
    };
  }
}

export async function requestStoryAiReply(params: {
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
  preset?: ChatPreset | null;
  messages: ApiMessagePayload[];
  character?: CharacterProfile | null;
  userMask?: UserMask | null;
  timeSettings?: TimeSettings;
  globalRegexRules?: GlobalRegexRule[];
  tavernSettings?: Partial<TavernEngineSettings>;
  variableValues?: Record<string, CharacterVariableValue>;
  onTokenUsage?: TokenUsageCallback;
}): Promise<{ ok: true; content: string; varUpdateSourceText: string; compatApplied?: string[] } | { ok: false; error: string }> {
  const rawUrl = (params.profile ? params.profile.apiUrl : params.settings.apiUrl).trim();
  const apiKey = (params.profile ? params.profile.apiKey : params.settings.apiKey).trim();
  const model = (params.profile ? params.profile.model : params.settings.model).trim();

  if (!rawUrl || !apiKey || !model) {
    return {
      ok: false,
      error: '请先在桌面「设置 → 聊天 API」中配置接口地址、Key 与模型名称',
    };
  }

  const temperature = params.preset?.temperature ?? params.profile?.temperature ?? 0.85;
  const topP = params.preset?.topP ?? params.profile?.topP ?? 0.95;
  const maxTokens = params.preset?.maxTokens ?? params.profile?.maxTokens ?? 2048;
  const presencePenalty = params.preset?.presencePenalty ?? 0;
  const frequencyPenalty = params.preset?.frequencyPenalty ?? 0;

  try {
    const res = await performDialogueRequestWithAntiBlankRetry({
      rawUrl,
      apiKey,
      model,
      protocol: params.profile?.protocol ?? params.settings.protocol ?? 'auto',
      proxyMode: params.profile?.useProxy ?? params.settings.useProxy ?? 'auto',
      useStream: params.profile?.useStream ?? true,
      autoCompatRetry: params.profile?.autoCompatRetry ?? true,
      messages: params.messages,
      temperature,
      topP,
      maxTokens,
      presencePenalty,
      frequencyPenalty,
      antiBlankRetries: params.tavernSettings?.antiBlankRetries,
      stripThinking: params.tavernSettings?.stripThinking,
    });

    if (!res.ok) return res;

    params.onTokenUsage?.({
      characterId: params.character?.id || 'unknown',
      characterName: params.character?.name || '角色',
      mode: 'story',
      model,
      ...res.usage,
    });

    let finalContent = res.text;
    const scripts = mergeRegexScripts(params.character, params.globalRegexRules);
    if (params.character || scripts.length > 0) {
      const ctx = params.character
        ? buildMacroContext({
            character: params.character,
            userMask: params.userMask,
            timeSettings: params.timeSettings,
            variables: params.variableValues,
          })
        : undefined;
      finalContent = applyRegexScripts(finalContent, scripts, 2, {
        ctx,
        mode: 'prompt',
        depth: 0,
      });
      if (ctx) {
        finalContent = evaluateStMacros(finalContent, ctx).trim() || res.text;
      }
    }

    const varUpdateSourceText = finalContent;
    const visibleContent = stripVarUpdateBlocks(finalContent) || finalContent;

    return {
      ok: true,
      content: visibleContent,
      varUpdateSourceText,
      compatApplied: res.compatApplied,
    };
  } catch (err) {
    return {
      ok: false,
      error: `网络请求失败：${err instanceof Error ? err.message : '请检查接口地址或连接方式'}`,
    };
  }
}

export async function requestMessageTranslation(params: {
  text: string;
  targetLang?: string;
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
  characterId?: string;
  characterName?: string;
  onTokenUsage?: TokenUsageCallback;
}): Promise<{ ok: true; translated: string } | { ok: false; error: string }> {
  const cleanText = params.text.trim();
  if (!cleanText) return { ok: false, error: '没有可翻译的内容' };

  const rawUrl = (params.profile ? params.profile.apiUrl : params.settings.apiUrl).trim();
  const apiKey = (params.profile ? params.profile.apiKey : params.settings.apiKey).trim();
  const model = (params.profile ? params.profile.model : params.settings.model).trim();

  if (!rawUrl || !apiKey || !model) {
    return {
      ok: false,
      error: '请先在「设置 → 聊天 API」配置接口后再使用翻译',
    };
  }

  const targetLang = params.targetLang?.trim() || '简体中文';
  const promptMessages: ApiMessagePayload[] = [
    {
      role: 'system',
      content: `你是一个专业文学与角色对话翻译助手。请将用户输入精准、自然地翻译为「${targetLang}」，保留语气、人称代词与必要动作描写，仅输出译文，不要附加解释。`,
    },
    {
      role: 'user',
      content: cleanText,
    },
  ];

  try {
    const res = await performDialogueRequestWithAntiBlankRetry({
      rawUrl,
      apiKey,
      model,
      protocol: params.profile?.protocol ?? params.settings.protocol ?? 'auto',
      proxyMode: params.profile?.useProxy ?? params.settings.useProxy ?? 'auto',
      useStream: params.profile?.useStream ?? true,
      autoCompatRetry: params.profile?.autoCompatRetry ?? true,
      messages: promptMessages,
      temperature: 0.3,
      topP: 0.95,
      maxTokens: 1500,
      presencePenalty: 0,
      frequencyPenalty: 0,
      antiBlankRetries: 0,
      stripThinking: true,
    });

    if (!res.ok) return res;

    params.onTokenUsage?.({
      characterId: params.characterId || 'translate',
      characterName: params.characterName || '翻译',
      mode: 'translate',
      model,
      ...res.usage,
    });

    return { ok: true, translated: res.text };
  } catch (err) {
    return {
      ok: false,
      error: `翻译请求失败：${err instanceof Error ? err.message : '请检查网络或接口设置'}`,
    };
  }
}
