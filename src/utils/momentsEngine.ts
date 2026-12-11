import type {
  AiSummarySettings,
  CharacterProfile,
  CharacterRelationEdge,
  ChatApiProfile,
  ImageApiSettings,
  IslandCharacterState,
  MemoryArchive,
  MomentsActivityMeta,
  MomentsComment,
  MomentsPost,
  TimeSettings,
  TokenUsageRecord,
  UserMask,
} from '../types/models';
import { executeUnifiedChatRequest } from './apiTransportEngine';
import { generateImageViaApi } from './mediaApiEngine';
import { normalizeImagesUrl, stripReasoningBlocks } from './sillyTavernEngine';
import { formatContextTimePrompt, getEffectiveNow } from './timeEngine';

export interface MomentsChatApiConfig {
  ready: boolean;
  apiUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  protocol?: ChatApiProfile['protocol'];
  useProxy?: ChatApiProfile['useProxy'];
  useStream?: boolean;
}

export function resolveMomentsChatApiConfig(
  aiSettings: AiSummarySettings,
  profile?: ChatApiProfile | null
): MomentsChatApiConfig {
  const rawUrl = (profile ? profile.apiUrl : aiSettings.apiUrl).trim();
  const apiKey = (profile ? profile.apiKey : aiSettings.apiKey).trim();
  const model = (profile ? profile.model : aiSettings.model).trim();
  const temperature = profile?.temperature ?? 0.85;

  return {
    ready: Boolean(rawUrl && apiKey && model),
    apiUrl: rawUrl,
    apiKey,
    model,
    temperature: Number.isFinite(temperature) ? temperature : 0.85,
    protocol: profile?.protocol ?? aiSettings.protocol ?? 'auto',
    useProxy: profile?.useProxy ?? aiSettings.useProxy ?? 'auto',
    useStream: profile?.useStream ?? true,
  };
}

export function isMomentsImageApiReady(settings: ImageApiSettings): boolean {
  if (!settings.enabled) return false;
  const url = normalizeImagesUrl(settings.apiUrl, settings.provider, settings.model);
  const key = settings.apiKey.trim();
  return Boolean(url && key);
}

export function shouldAutoTriggerMomentsRound(
  meta: MomentsActivityMeta,
  effectiveNowMs: number,
  postCount: number
): boolean {
  if (postCount === 0) return true;
  const realElapsed = Date.now() - (meta.lastAutoRoundRealAt || 0);
  if (realElapsed >= 3 * 60 * 1000) return true;
  const virtualDelta = Math.abs(effectiveNowMs - (meta.lastAutoRoundEffectiveAt || 0));
  if (virtualDelta >= 45 * 60 * 1000) return true;
  return false;
}

function makeMomentsId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function parseJsonObjectLoose<T>(rawText: string): T | null {
  const cleaned = stripReasoningBlocks(rawText).trim();
  if (!cleaned) return null;

  const candidates: string[] = [cleaned];
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    candidates.unshift(fenced[1].trim());
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as T;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function resolveCharacterByIdOrName(
  characters: CharacterProfile[],
  idOrName?: string
): CharacterProfile | null {
  const token = (idOrName || '').trim();
  if (!token) return null;
  return (
    characters.find((c) => c.id === token) ??
    characters.find((c) => c.name === token) ??
    characters.find((c) => c.name.includes(token) || token.includes(c.name)) ??
    null
  );
}

function buildCharactersDigest(params: {
  characters: CharacterProfile[];
  relations: CharacterRelationEdge[];
  getArchive: (charId: string) => MemoryArchive;
  islandStates: Record<string, IslandCharacterState>;
}): string {
  const { characters, relations, getArchive, islandStates } = params;
  const charNameMap = new Map(characters.map((c) => [c.id, c.name]));

  return characters
    .map((c) => {
      const archive = getArchive(c.id);
      const shortMem = archive.shortTermMemories
        .slice(0, 3)
        .map((m) => m.summary)
        .join('；');
      const idxMem = archive.indexedMemories
        .slice(0, 3)
        .map((m) => `${m.themeTitle}:${m.summary.slice(0, 80)}`)
        .join('；');
      const permMem = archive.permanentMemories
        .slice(0, 2)
        .map((m) => `${m.title}:${m.content.slice(0, 70)}`)
        .join('；');
      const island = islandStates[c.id];
      const islandLine = island
        ? `小岛动态：${island.locationArea === 'interior' ? '在别墅室内' : '在小岛户外'}（${island.statusText}）`
        : '';
      const outgoingRels = relations
        .filter((r) => r.fromCharId === c.id)
        .map((r) => {
          const targetName = charNameMap.get(r.toCharId) || r.toCharId;
          return `对「${targetName}」关系=${r.relationLabel}、称呼=${r.callName || targetName}、亲近度=${r.closeness}${r.attitudeNote ? `（${r.attitudeNote}）` : ''}`;
        })
        .join('；');

      return [
        `- ID: ${c.id} | 姓名: ${c.name}`,
        c.personality ? `  性格: ${c.personality.slice(0, 120)}` : '',
        c.persona ? `  设定: ${c.persona.slice(0, 140)}` : '',
        c.relationToUser ? `  与用户关系: ${c.relationToUser}` : '',
        outgoingRels ? `  角色间单向关系: ${outgoingRels}` : '',
        islandLine ? `  ${islandLine}` : '',
        permMem ? `  核心记忆: ${permMem}` : '',
        idxMem ? `  索引记忆: ${idxMem}` : '',
        shortMem ? `  近期记忆: ${shortMem}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');
}

function buildRecentPostsDigest(posts: MomentsPost[]): string {
  const recent = posts.slice(0, 10);
  if (recent.length === 0) return '（暂无历史动态）';
  return recent
    .map((p) => {
      const likes = p.likes.map((l) => l.actorName).join('、');
      const comments = p.comments
        .slice(-5)
        .map((c) => `${c.authorName}${c.replyToName ? ` 回复 ${c.replyToName}` : ''}：${c.content}`)
        .join(' | ');
      return [
        `- postId: ${p.id} | 作者: ${p.authorName} (${p.authorType === 'user' ? '用户' : p.authorId})`,
        `  内容: ${p.content.slice(0, 160)}${p.images.length > 0 ? ` [配图${p.images.length}张]` : ''}${p.location ? ` @${p.location}` : ''}`,
        likes ? `  已点赞: ${likes}` : '',
        comments ? `  已有评论: ${comments}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');
}

interface AiRoundResponse {
  newPosts?: Array<{
    characterId?: string;
    content?: string;
    location?: string;
    imagePrompt?: string;
    likeCharIds?: string[];
    comments?: Array<{
      characterId?: string;
      replyToName?: string;
      content?: string;
    }>;
  }>;
  interactions?: Array<{
    postId?: string;
    likeCharIds?: string[];
    comments?: Array<{
      characterId?: string;
      replyToName?: string;
      content?: string;
    }>;
  }>;
}

export async function runSpontaneousMomentsRound(params: {
  aiSettings: AiSummarySettings;
  activeChatApiProfile: ChatApiProfile | null;
  imageApiSettings: ImageApiSettings;
  characters: CharacterProfile[];
  relations: CharacterRelationEdge[];
  existingPosts: MomentsPost[];
  timeSettings: TimeSettings;
  userMask: UserMask | null;
  getArchive: (charId: string) => MemoryArchive;
  islandStates: Record<string, IslandCharacterState>;
  onAddPost: (post: MomentsPost) => void;
  onLikePost: (
    postId: string,
    actor: { actorType: 'user' | 'character'; actorId: string; actorName: string }
  ) => void;
  onAddComment: (postId: string, comment: MomentsComment) => void;
  onTokenUsage?: (record: Omit<TokenUsageRecord, 'id' | 'createdAt'>) => void;
}): Promise<{ ok: true; createdPosts: number; addedInteractions: number } | { ok: false; error: string }> {
  const apiCfg = resolveMomentsChatApiConfig(params.aiSettings, params.activeChatApiProfile);
  if (!apiCfg.ready) {
    return {
      ok: false,
      error: '尚未配置聊天 API，请先前往「设置 → 聊天 API」配置接口后再触发角色动态。',
    };
  }
  if (params.characters.length === 0) {
    return {
      ok: false,
      error: '通讯录中还没有角色，创建或导入角色后即可开启圈子互动。',
    };
  }

  const canGenerateImages = isMomentsImageApiReady(params.imageApiSettings);
  const userName = params.userMask?.name?.trim() || '我';
  const timeDesc = formatContextTimePrompt(params.timeSettings);
  const effectiveNowMs = getEffectiveNow(params.timeSettings).getTime();

  const charDigest = buildCharactersDigest({
    characters: params.characters,
    relations: params.relations,
    getArchive: params.getArchive,
    islandStates: params.islandStates,
  });
  const postsDigest = buildRecentPostsDigest(params.existingPosts);

  const systemPrompt = [
    `你是「圈子」（微信朋友圈风格社交动态）多角色自发动态导演系统。`,
    `请结合当前时间、角色性格、近期记忆、小岛状态与【角色单向关系网】，生成贴近各自人设的自发动态与互相点赞/评论互动。`,
    `严格要求：`,
    `1. 仅输出合法 JSON 对象，不要附加 markdown 解释。`,
    `2. 角色之间的称呼、语气与态度必须严格符合“角色间单向关系”（例如A对B冷淡或亲昵、叫特定昵称）。`,
    `3. newPosts 建议 1~2 条（若已有动态较多且更适合评论互动也可 1 条），口吻自然像真人朋友圈，不要千篇一律模板化。`,
    canGenerateImages
      ? `4. 当前已开启绘图 API：如果某条动态适合配一张照片（如咖啡、风景、猫、自拍日常等），可在 imagePrompt 填一句简短精炼的画面描述（中文或英文均可），不适合配图则留空 ""。`
      : `4. 当前未配置绘图 API：newPosts 中的 imagePrompt 必须全部留空 ""，禁止生成图片链接或占位图。`,
    `5. interactions 可以对 existingPosts 里的 postId 进行跨角色点赞或互相评论/回复（含回复已有评论者 replyToName）。`,
  ].join('\n');

  const userPrompt = [
    `【当前时间】${timeDesc}`,
    `【用户身份】${userName}${params.userMask?.identity ? `（${params.userMask.identity}）` : ''}`,
    `【角色档案与关系网】\n${charDigest}`,
    `【近期圈子动态】\n${postsDigest}`,
    `请返回以下 JSON 结构：`,
    `{`,
    `  "newPosts": [`,
    `    {`,
    `      "characterId": "发帖角色ID",`,
    `      "content": "朋友圈正文（生活化、有性格）",`,
    `      "location": "可选小地点，不填留空",`,
    `      "imagePrompt": "",`,
    `      "likeCharIds": ["其他点赞角色ID"],`,
    `      "comments": [{ "characterId": "评论角色ID", "replyToName": "", "content": "评论内容" }]`,
    `    }`,
    `  ],`,
    `  "interactions": [`,
    `    {`,
    `      "postId": "已有动态postId",`,
    `      "likeCharIds": ["点赞角色ID"],`,
    `      "comments": [{ "characterId": "评论角色ID", "replyToName": "被回复人昵称或空", "content": "回复或评论" }]`,
    `    }`,
    `  ]`,
    `}`,
  ].join('\n\n');

  const requestMessages = [
    { role: 'system' as const, content: systemPrompt },
    { role: 'user' as const, content: userPrompt },
  ];

  try {
    const res = await executeUnifiedChatRequest({
      rawUrl: apiCfg.apiUrl,
      apiKey: apiCfg.apiKey,
      model: apiCfg.model,
      protocol: apiCfg.protocol,
      proxyMode: apiCfg.useProxy,
      useStream: apiCfg.useStream,
      autoCompatRetry: true,
      messages: requestMessages,
      temperature: Math.min(1.05, Math.max(0.7, apiCfg.temperature)),
      maxTokens: 1400,
    });

    if (!res.ok) {
      return { ok: false, error: `圈子动态生成失败：${res.error}` };
    }

    const rawText = stripReasoningBlocks(res.text).trim();

    if (params.onTokenUsage && params.characters[0]) {
      params.onTokenUsage({
        characterId: params.characters[0].id,
        characterName: '圈子动态',
        mode: 'chat',
        promptTokens: res.usage.promptTokens,
        completionTokens: res.usage.completionTokens,
        cachedTokens: res.usage.cachedTokens,
        totalTokens: res.usage.totalTokens,
        isEstimated: res.usage.isEstimated,
        model: apiCfg.model,
      });
    }

    const parsed = parseJsonObjectLoose<AiRoundResponse>(rawText);
    if (!parsed) {
      return { ok: false, error: '模型返回的圈子格式无效，请稍后重试刷新。' };
    }

    let createdPosts = 0;
    let addedInteractions = 0;

    // 1. Create spontaneous new posts
    const newPosts = Array.isArray(parsed.newPosts) ? parsed.newPosts.slice(0, 3) : [];
    for (let i = 0; i < newPosts.length; i += 1) {
      const item = newPosts[i];
      const author = resolveCharacterByIdOrName(params.characters, item?.characterId);
      const content = (item?.content || '').trim();
      if (!author || !content) continue;

      const images: string[] = [];
      const imgPrompt = (item?.imagePrompt || '').trim();
      if (canGenerateImages && imgPrompt) {
        const imgRes = await generateImageViaApi(params.imageApiSettings, imgPrompt);
        if (imgRes.ok && imgRes.url) {
          images.push(imgRes.url);
        }
      }

      const postId = makeMomentsId('mom_post');
      const postTs = effectiveNowMs - (newPosts.length - 1 - i) * 60_000;
      const post: MomentsPost = {
        id: postId,
        authorType: 'character',
        authorId: author.id,
        authorName: author.name,
        authorAvatar: author.avatar || '',
        content,
        images,
        location: (item?.location || '').trim() || undefined,
        likes: [],
        comments: [],
        createdAt: postTs,
      };
      params.onAddPost(post);
      createdPosts += 1;

      const likeIds = Array.isArray(item?.likeCharIds) ? item.likeCharIds : [];
      for (const lid of likeIds) {
        const liker = resolveCharacterByIdOrName(params.characters, lid);
        if (!liker || liker.id === author.id) continue;
        params.onLikePost(postId, {
          actorType: 'character',
          actorId: liker.id,
          actorName: liker.name,
        });
        addedInteractions += 1;
      }

      const postComments = Array.isArray(item?.comments) ? item.comments : [];
      for (let cIdx = 0; cIdx < postComments.length; cIdx += 1) {
        const cm = postComments[cIdx];
        const commenter = resolveCharacterByIdOrName(params.characters, cm?.characterId);
        const cmText = (cm?.content || '').trim();
        if (!commenter || !cmText) continue;
        const replyTarget = cm?.replyToName?.trim();
        const replyChar = replyTarget
          ? resolveCharacterByIdOrName(params.characters, replyTarget)
          : null;
        params.onAddComment(postId, {
          id: makeMomentsId('mom_cmt'),
          authorType: 'character',
          authorId: commenter.id,
          authorName: commenter.name,
          authorAvatar: commenter.avatar || '',
          replyToType: replyTarget
            ? replyChar
              ? 'character'
              : replyTarget === userName || replyTarget === '我'
                ? 'user'
                : undefined
            : undefined,
          replyToId: replyChar?.id,
          replyToName: replyTarget || undefined,
          content: cmText,
          createdAt: postTs + (cIdx + 1) * 15_000,
        });
        addedInteractions += 1;
      }
    }

    // 2. Apply cross-character likes and replies on existing posts
    const interactions = Array.isArray(parsed.interactions) ? parsed.interactions.slice(0, 6) : [];
    for (const inter of interactions) {
      const targetPost = params.existingPosts.find((p) => p.id === inter?.postId);
      if (!targetPost) continue;

      const likeIds = Array.isArray(inter.likeCharIds) ? inter.likeCharIds : [];
      for (const lid of likeIds) {
        const liker = resolveCharacterByIdOrName(params.characters, lid);
        if (!liker) continue;
        const already = targetPost.likes.some(
          (l) => l.actorType === 'character' && l.actorId === liker.id
        );
        if (already) continue;
        params.onLikePost(targetPost.id, {
          actorType: 'character',
          actorId: liker.id,
          actorName: liker.name,
        });
        addedInteractions += 1;
      }

      const cmts = Array.isArray(inter.comments) ? inter.comments : [];
      for (let cIdx = 0; cIdx < cmts.length; cIdx += 1) {
        const cm = cmts[cIdx];
        const commenter = resolveCharacterByIdOrName(params.characters, cm?.characterId);
        const cmText = (cm?.content || '').trim();
        if (!commenter || !cmText) continue;
        const replyTarget = cm?.replyToName?.trim();
        const replyChar = replyTarget
          ? resolveCharacterByIdOrName(params.characters, replyTarget)
          : null;
        params.onAddComment(targetPost.id, {
          id: makeMomentsId('mom_cmt'),
          authorType: 'character',
          authorId: commenter.id,
          authorName: commenter.name,
          authorAvatar: commenter.avatar || '',
          replyToType: replyTarget
            ? replyChar
              ? 'character'
              : replyTarget === userName || replyTarget === '我'
                ? 'user'
                : undefined
            : undefined,
          replyToId: replyChar?.id,
          replyToName: replyTarget || undefined,
          content: cmText,
          createdAt: effectiveNowMs + (cIdx + 1) * 8_000,
        });
        addedInteractions += 1;
      }
    }

    return { ok: true, createdPosts, addedInteractions };
  } catch {
    return { ok: false, error: '请求圈子动态接口时发生网络异常，请检查 API 地址与跨域配置。' };
  }
}

export async function triggerReactionsToUserMomentsActivity(params: {
  aiSettings: AiSummarySettings;
  activeChatApiProfile: ChatApiProfile | null;
  characters: CharacterProfile[];
  relations: CharacterRelationEdge[];
  targetPost: MomentsPost;
  triggerType: 'user_post' | 'user_comment';
  userCommentText?: string;
  timeSettings: TimeSettings;
  userMask: UserMask | null;
  getArchive: (charId: string) => MemoryArchive;
  islandStates: Record<string, IslandCharacterState>;
  onLikePost: (
    postId: string,
    actor: { actorType: 'user' | 'character'; actorId: string; actorName: string }
  ) => void;
  onAddComment: (postId: string, comment: MomentsComment) => void;
}): Promise<void> {
  const apiCfg = resolveMomentsChatApiConfig(params.aiSettings, params.activeChatApiProfile);
  if (!apiCfg.ready || params.characters.length === 0) return;

  const userName = params.userMask?.name?.trim() || '我';
  const timeDesc = formatContextTimePrompt(params.timeSettings);
  const effectiveNowMs = getEffectiveNow(params.timeSettings).getTime();

  const charDigest = buildCharactersDigest({
    characters: params.characters,
    relations: params.relations,
    getArchive: params.getArchive,
    islandStates: params.islandStates,
  });

  const existingCommentsText = params.targetPost.comments
    .slice(-8)
    .map((c) => `${c.authorName}${c.replyToName ? ` 回复 ${c.replyToName}` : ''}：${c.content}`)
    .join('\n');

  const prompt = [
    `【当前时间】${timeDesc}`,
    `【用户身份】${userName}`,
    `【角色档案与单向关系网】\n${charDigest}`,
    `【目标动态 (postId: ${params.targetPost.id})】`,
    `作者：${params.targetPost.authorName}`,
    `正文：${params.targetPost.content}${params.targetPost.images.length > 0 ? ` [配图${params.targetPost.images.length}张]` : ''}`,
    existingCommentsText ? `【已有评论区】\n${existingCommentsText}` : '',
    params.triggerType === 'user_post'
      ? `用户「${userName}」刚刚发布了这条新动态。请挑选合适的角色进行点赞或评论（角色之间也可以顺带互相接话）。`
      : `用户「${userName}」刚刚在评论区发言：“${params.userCommentText || ''}”。请让相关角色（动态作者或被提及/熟悉的角色）自然回复或点赞。`,
    `请严格只输出 JSON：{ "likeCharIds": ["角色ID"], "comments": [{ "characterId": "角色ID", "replyToName": "被回复人昵称或空", "content": "评论内容" }] }`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const res = await executeUnifiedChatRequest({
      rawUrl: apiCfg.apiUrl,
      apiKey: apiCfg.apiKey,
      model: apiCfg.model,
      protocol: apiCfg.protocol,
      proxyMode: apiCfg.useProxy,
      useStream: apiCfg.useStream,
      autoCompatRetry: true,
      messages: [
        {
          role: 'system',
          content:
            '你是朋友圈互动响应导演，仅输出合法 JSON，严格尊重各角色性格、记忆及单向关系称呼。',
        },
        { role: 'user', content: prompt },
      ],
      temperature: Math.min(1.0, Math.max(0.7, apiCfg.temperature)),
      maxTokens: 700,
    });
    if (!res.ok) return;

    const rawText = stripReasoningBlocks(res.text).trim();
    const parsed = parseJsonObjectLoose<{
      likeCharIds?: string[];
      comments?: Array<{ characterId?: string; replyToName?: string; content?: string }>;
    }>(rawText);
    if (!parsed) return;

    const likeIds = Array.isArray(parsed.likeCharIds) ? parsed.likeCharIds : [];
    for (const lid of likeIds) {
      const liker = resolveCharacterByIdOrName(params.characters, lid);
      if (!liker) continue;
      const already = params.targetPost.likes.some(
        (l) => l.actorType === 'character' && l.actorId === liker.id
      );
      if (already) continue;
      params.onLikePost(params.targetPost.id, {
        actorType: 'character',
        actorId: liker.id,
        actorName: liker.name,
      });
    }

    const cmts = Array.isArray(parsed.comments) ? parsed.comments.slice(0, 4) : [];
    for (let idx = 0; idx < cmts.length; idx += 1) {
      const cm = cmts[idx];
      const commenter = resolveCharacterByIdOrName(params.characters, cm?.characterId);
      const cmText = (cm?.content || '').trim();
      if (!commenter || !cmText) continue;
      const replyTarget = cm?.replyToName?.trim();
      const replyChar = replyTarget
        ? resolveCharacterByIdOrName(params.characters, replyTarget)
        : null;
      params.onAddComment(params.targetPost.id, {
        id: makeMomentsId('mom_cmt'),
        authorType: 'character',
        authorId: commenter.id,
        authorName: commenter.name,
        authorAvatar: commenter.avatar || '',
        replyToType: replyTarget
          ? replyChar
            ? 'character'
            : replyTarget === userName || replyTarget === '我'
              ? 'user'
              : undefined
          : undefined,
        replyToId: replyChar?.id,
        replyToName: replyTarget || undefined,
        content: cmText,
        createdAt: effectiveNowMs + (idx + 1) * 5_000,
      });
    }
  } catch {
    // Silent background reaction failure; user post/comment itself is already saved
  }
}
