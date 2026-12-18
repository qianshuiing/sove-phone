import type {
  CharacterProfile,
  CharacterVariableValue,
  ChatMessage,
  GlobalRegexRule,
  QuickReplyItem,
  QuickReplySet,
  StDepthPrompt,
  StRegexScript,
  TimeSettings,
  UserMask,
} from '../types/models';
import { getEffectiveNow } from './timeEngine';

// ==========================================
// 1. API Endpoint Normalizers (RikkaHub / SillyTavern 兼容路径自动补全)
// ==========================================

export type ResolvedApiProtocol = 'openai' | 'gemini' | 'claude';

function sanitizeEndpointUrl(rawUrl: string): {
  baseAndPath: string;
  search: string;
  isRootPath: boolean;
} | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withoutHash = trimmed.split('#')[0].trim();
  try {
    const parsed = new URL(withoutHash);
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    const isRootPath = !cleanPath || cleanPath === '';
    return {
      baseAndPath: `${parsed.origin}${cleanPath}`,
      search: parsed.search || '',
      isRootPath,
    };
  } catch {
    const qIdx = withoutHash.indexOf('?');
    const basePart = (qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash).replace(/\/+$/, '');
    const searchPart = qIdx >= 0 ? withoutHash.slice(qIdx) : '';
    return {
      baseAndPath: basePart,
      search: searchPart,
      isRootPath: false,
    };
  }
}

export function resolveApiProtocol(
  rawUrl: string,
  configured?: 'auto' | ResolvedApiProtocol
): ResolvedApiProtocol {
  if (configured && configured !== 'auto') return configured;
  const lower = rawUrl.trim().toLowerCase();
  if (!lower) return 'openai';
  if (
    lower.includes('/v1beta/openai') ||
    lower.includes('/openai/') ||
    lower.endsWith('/openai')
  ) {
    return 'openai';
  }
  if (
    lower.includes('generativelanguage.googleapis.com') ||
    /:(stream)?generatecontent\b/i.test(lower)
  ) {
    return 'gemini';
  }
  if (
    lower.includes('api.anthropic.com') ||
    /\/v1\/messages(?:\?|$)/i.test(lower) ||
    /\/messages(?:\?|$)/i.test(lower)
  ) {
    return 'claude';
  }
  return 'openai';
}

export function normalizeChatCompletionsUrl(
  rawUrl: string,
  protocol: 'auto' | ResolvedApiProtocol = 'auto',
  model = ''
): string {
  const parts = sanitizeEndpointUrl(rawUrl);
  if (!parts) return '';
  const { baseAndPath, search, isRootPath } = parts;
  const effectiveProto = resolveApiProtocol(rawUrl, protocol);

  if (effectiveProto === 'gemini') {
    if (/:(stream)?generatecontent$/i.test(baseAndPath)) {
      return `${baseAndPath}${search}`;
    }
    const cleanModel = model.trim().replace(/^models\//i, '') || 'gemini-2.5-flash';
    let prefix = baseAndPath;
    if (/\/models$/i.test(prefix)) {
      prefix = `${prefix}/${encodeURIComponent(cleanModel)}:generateContent`;
    } else if (/\/v1(?:beta\d*|alpha\d*)?$/i.test(prefix)) {
      prefix = `${prefix}/models/${encodeURIComponent(cleanModel)}:generateContent`;
    } else if (isRootPath) {
      prefix = `${prefix}/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
    } else {
      prefix = `${prefix}/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
    }
    return `${prefix}${search}`;
  }

  if (effectiveProto === 'claude') {
    if (/\/messages$/i.test(baseAndPath)) {
      return `${baseAndPath}${search}`;
    }
    if (/\/v\d+(?:beta\d*)?$/i.test(baseAndPath)) {
      return `${baseAndPath}/messages${search}`;
    }
    if (isRootPath) {
      return `${baseAndPath}/v1/messages${search}`;
    }
    return `${baseAndPath}/messages${search}`;
  }

  if (/\/(chat\/completions|completions|responses|messages)$/i.test(baseAndPath)) {
    return `${baseAndPath}${search}`;
  }
  if (/:(stream)?generatecontent$/i.test(baseAndPath)) {
    return `${baseAndPath}${search}`;
  }
  if (/\/v\d+(?:beta\d*)?(?:\/openai)?$/i.test(baseAndPath) || /\/openai$/i.test(baseAndPath)) {
    return `${baseAndPath}/chat/completions${search}`;
  }
  if (isRootPath) {
    return `${baseAndPath}/v1/chat/completions${search}`;
  }
  return `${baseAndPath}/chat/completions${search}`;
}

export function normalizeModelsUrl(
  rawUrl: string,
  protocol: 'auto' | ResolvedApiProtocol = 'auto'
): string {
  const parts = sanitizeEndpointUrl(rawUrl);
  if (!parts) return '';
  const { baseAndPath, search, isRootPath } = parts;
  const effectiveProto = resolveApiProtocol(rawUrl, protocol);

  if (effectiveProto === 'gemini') {
    if (/\/models$/i.test(baseAndPath)) return `${baseAndPath}${search}`;
    if (/\/models\/[^/]+:(?:stream)?generatecontent$/i.test(baseAndPath)) {
      const stripped = baseAndPath.replace(/\/models\/[^/]+:(?:stream)?generatecontent$/i, '/models');
      return `${stripped}${search}`;
    }
    if (/\/v1(?:beta\d*|alpha\d*)?$/i.test(baseAndPath)) {
      return `${baseAndPath}/models${search}`;
    }
    return `${baseAndPath}/v1beta/models${search}`;
  }

  if (/\/models$/i.test(baseAndPath)) return `${baseAndPath}${search}`;
  if (/\/chat\/completions$/i.test(baseAndPath)) {
    return `${baseAndPath.replace(/\/chat\/completions$/i, '/models')}${search}`;
  }
  if (/\/completions$/i.test(baseAndPath)) {
    return `${baseAndPath.replace(/\/completions$/i, '/models')}${search}`;
  }
  if (/\/responses$/i.test(baseAndPath)) {
    return `${baseAndPath.replace(/\/responses$/i, '/models')}${search}`;
  }
  if (/\/messages$/i.test(baseAndPath)) {
    return `${baseAndPath.replace(/\/messages$/i, '/models')}${search}`;
  }
  if (/\/images\/(?:generations|edits|variations)$/i.test(baseAndPath)) {
    return `${baseAndPath.replace(/\/images\/(?:generations|edits|variations)$/i, '/models')}${search}`;
  }
  if (/\/v\d+(?:beta\d*)?(?:\/openai)?$/i.test(baseAndPath) || /\/openai$/i.test(baseAndPath)) {
    return `${baseAndPath}/models${search}`;
  }
  if (isRootPath) {
    return `${baseAndPath}/v1/models${search}`;
  }
  return `${baseAndPath}/models${search}`;
}

export function normalizeImagesUrl(
  rawUrl: string,
  provider: string = 'auto',
  model: string = ''
): string {
  const parts = sanitizeEndpointUrl(rawUrl);
  if (!parts) return '';
  const { baseAndPath, search, isRootPath } = parts;

  if (provider === 'gemini_native') {
    if (/:(stream)?generatecontent$/i.test(baseAndPath)) {
      return `${baseAndPath}${search}`;
    }
    const cleanModel = model.trim().replace(/^models\//i, '') || 'gemini-2.5-flash-image';
    if (/\/models$/i.test(baseAndPath)) {
      return `${baseAndPath}/${encodeURIComponent(cleanModel)}:generateContent${search}`;
    }
    if (/\/v1(?:beta\d*|alpha\d*)?$/i.test(baseAndPath)) {
      return `${baseAndPath}/models/${encodeURIComponent(cleanModel)}:generateContent${search}`;
    }
    return `${baseAndPath}/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent${search}`;
  }

  if (provider === 'chat_proxy') {
    return normalizeChatCompletionsUrl(rawUrl, 'openai', model);
  }

  if (/\/images\/(generations|edits|variations)$/i.test(baseAndPath)) {
    return `${baseAndPath}${search}`;
  }
  if (/\/chat\/completions$/i.test(baseAndPath)) {
    return `${baseAndPath}${search}`;
  }
  if (/:(stream)?generatecontent$/i.test(baseAndPath)) {
    return `${baseAndPath}${search}`;
  }
  if (/\/v\d+(?:beta\d*)?(?:\/openai)?$/i.test(baseAndPath) || /\/openai$/i.test(baseAndPath)) {
    return `${baseAndPath}/images/generations${search}`;
  }
  if (isRootPath) {
    return `${baseAndPath}/v1/images/generations${search}`;
  }
  return `${baseAndPath}/images/generations${search}`;
}

export function normalizeTtsUrl(rawUrl: string): string {
  const parts = sanitizeEndpointUrl(rawUrl);
  if (!parts) return '';
  const { baseAndPath, search, isRootPath } = parts;
  if (/\/(audio\/speech|tts|synthesize)$/i.test(baseAndPath)) {
    return `${baseAndPath}${search}`;
  }
  if (/\/v\d+(?:beta\d*)?$/i.test(baseAndPath)) {
    return `${baseAndPath}/audio/speech${search}`;
  }
  if (isRootPath) {
    return `${baseAndPath}/v1/audio/speech${search}`;
  }
  return `${baseAndPath}/audio/speech${search}`;
}

export function normalizeMiniMaxT2aUrl(rawUrl: string, groupId?: string): string {
  let target = rawUrl.trim().replace(/\/+$/, '');
  if (!target) return '';
  if (!/\/t2a(_v2)?(\?|$)/i.test(target)) {
    if (/\/v1$/i.test(target)) {
      target = `${target}/t2a_v2`;
    } else {
      target = `${target}/v1/t2a_v2`;
    }
  }
  const gid = (groupId || '').trim();
  if (gid && !target.includes('GroupId=')) {
    target = `${target}${target.includes('?') ? '&' : '?'}GroupId=${encodeURIComponent(gid)}`;
  }
  return target;
}

// ==========================================
// 2. SillyTavern Macro Engine 2.0
// ==========================================

export interface StMacroContext {
  charName: string;
  charNickname?: string;
  charVersion?: string;
  userName: string;
  userPersona: string;
  description: string;
  personality: string;
  scenario: string;
  now: Date;
  lastMessage: string;
  lastUserMessage: string;
  lastCharMessage: string;
  variables?: Record<string, CharacterVariableValue>;
}

const WEEKDAYS_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

function hashStringSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildMacroContext(params: {
  character: CharacterProfile;
  userMask?: UserMask | null;
  timeSettings?: TimeSettings;
  messages?: ChatMessage[];
  variables?: Record<string, CharacterVariableValue>;
}): StMacroContext {
  const { character, userMask, timeSettings, messages = [], variables } = params;
  const cardData = character.card?.data;
  const charName = character.name?.trim() || cardData?.name?.trim() || '角色';
  const userName = userMask?.name?.trim() || '用户';

  const maskParts: string[] = [];
  if (userMask) {
    if (userMask.gender?.trim()) maskParts.push(`性别：${userMask.gender.trim()}`);
    if (userMask.age?.trim()) maskParts.push(`年龄：${userMask.age.trim()}`);
    if (userMask.identity?.trim()) maskParts.push(`身份：${userMask.identity.trim()}`);
    if (userMask.appearance?.trim()) maskParts.push(`外貌：${userMask.appearance.trim()}`);
    if (userMask.personality?.trim()) maskParts.push(`性格：${userMask.personality.trim()}`);
    if (userMask.background?.trim()) maskParts.push(`背景：${userMask.background.trim()}`);
  }

  let lastMessage = '';
  let lastUserMessage = '';
  let lastCharMessage = '';

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    const txt = m.content || '';
    if (!lastMessage && txt) lastMessage = txt;
    if (!lastUserMessage && m.senderRole === 'user' && txt) lastUserMessage = txt;
    if (!lastCharMessage && m.senderRole === 'character' && txt) lastCharMessage = txt;
    if (lastMessage && lastUserMessage && lastCharMessage) break;
  }

  const now = timeSettings ? getEffectiveNow(timeSettings) : new Date();

  return {
    charName,
    charNickname: cardData?.nickname?.trim() || undefined,
    charVersion: cardData?.character_version?.trim() || undefined,
    userName,
    userPersona: maskParts.join('；'),
    description: cardData?.description?.trim() || character.persona?.trim() || '',
    personality: cardData?.personality?.trim() || character.personality?.trim() || '',
    scenario: cardData?.scenario?.trim() || '',
    now,
    lastMessage,
    lastUserMessage,
    lastCharMessage,
    variables: variables ? { ...variables } : undefined,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function evaluateStMacros(rawText: string, ctx: StMacroContext): string {
  if (!rawText) return '';

  let result = rawText;

  // Strip SillyTavern comments {{// ...}}
  result = result.replace(/\{\{\/\/[\s\S]*?\}\}/g, '');

  // Legacy angle-bracket tags
  result = result
    .replace(/<BOT>/gi, ctx.charName)
    .replace(/<USER>/gi, ctx.userName);

  const d = ctx.now;
  const isoDate = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const isoTime = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const cnDate = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  const weekday = WEEKDAYS_CN[d.getDay()] ?? '';

  // Core curly-brace macros
  result = result.replace(/\{\{([^{}]+)\}\}/g, (full, innerRaw: string) => {
    const inner = innerRaw.trim();
    const lower = inner.toLowerCase();

    if (lower === 'char') return ctx.charName;
    if (lower === 'char_nickname' || lower === 'nickname') {
      return ctx.charNickname || ctx.charName;
    }
    if (lower === 'char_version') return ctx.charVersion || '1.0';
    if (lower === 'user') return ctx.userName;
    if (lower === 'persona') return ctx.userPersona;
    if (lower === 'description') return ctx.description;
    if (lower === 'personality') return ctx.personality;
    if (lower === 'scenario') return ctx.scenario;
    if (lower === 'time') return isoTime;
    if (lower === 'isotime') return `${isoTime}:${pad2(d.getSeconds())}`;
    if (lower === 'date') return cnDate;
    if (lower === 'isodate') return isoDate;
    if (lower === 'weekday') return weekday;
    if (lower === 'idle_duration') return '刚刚';
    if (lower === 'lastmessage') return ctx.lastMessage;
    if (lower === 'lastusermessage') return ctx.lastUserMessage;
    if (lower === 'lastcharmessage') return ctx.lastCharMessage;
    if (lower === 'newline') return '\n';
    if (lower === 'space') return ' ';
    if (lower === 'trim') return '';

    if (lower.startsWith('random:') || lower.startsWith('random::')) {
      const sep = inner.includes('::') ? '::' : ',';
      const body = inner.replace(/^random::?/i, '');
      const opts = body.split(sep).map((s) => s.trim()).filter(Boolean);
      if (opts.length === 0) return '';
      return opts[Math.floor(Math.random() * opts.length)];
    }

    if (lower.startsWith('pick:') || lower.startsWith('pick::')) {
      const sep = inner.includes('::') ? '::' : ',';
      const body = inner.replace(/^pick::?/i, '');
      const opts = body.split(sep).map((s) => s.trim()).filter(Boolean);
      if (opts.length === 0) return '';
      const idx = hashStringSeed(body + ctx.lastMessage) % opts.length;
      return opts[idx];
    }

    if (lower.startsWith('roll:')) {
      const expr = inner.slice(5).trim();
      const m = expr.match(/^(\d*)d(\d+)([+-]\d+)?$/i);
      if (m) {
        const count = Math.min(20, Math.max(1, Number(m[1] || 1)));
        const sides = Math.max(2, Number(m[2] || 6));
        const mod = m[3] ? Number(m[3]) : 0;
        let total = mod;
        for (let i = 0; i < count; i += 1) {
          total += Math.floor(Math.random() * sides) + 1;
        }
        return String(total);
      }
    }

    if (lower.startsWith('reverse:')) {
      return inner.slice(8).split('').reverse().join('');
    }

    if (lower.startsWith('datetimeformat ')) {
      return `${isoDate} ${isoTime}`;
    }

    const vars = ctx.variables;
    if (vars) {
      const lookupVar = (rawKey: string): CharacterVariableValue | undefined => {
        const key = rawKey.trim();
        if (key in vars) return vars[key];
        const lowerKey = key.toLowerCase();
        const found = Object.keys(vars).find((k) => k.toLowerCase() === lowerKey);
        return found ? vars[found] : undefined;
      };

      if (lower.startsWith('getvar::') || lower.startsWith('getglobalvar::') || lower.startsWith('var::')) {
        const key = inner.replace(/^(?:getvar|getglobalvar|var)::/i, '').trim();
        const val = lookupVar(key);
        return val !== undefined && val !== null ? String(val) : '';
      }

      if (lower.startsWith('setvar::') || lower.startsWith('setglobalvar::')) {
        const rest = inner.replace(/^(?:setvar|setglobalvar)::/i, '');
        const sepIdx = rest.indexOf('::');
        if (sepIdx > 0) {
          const key = rest.slice(0, sepIdx).trim();
          const valRaw = rest.slice(sepIdx + 2).trim();
          const num = Number(valRaw);
          vars[key] =
            valRaw !== '' && Number.isFinite(num)
              ? num
              : valRaw === 'true'
                ? true
                : valRaw === 'false'
                  ? false
                  : valRaw;
          return '';
        }
      }

      if (lower.startsWith('addvar::') || lower.startsWith('addglobalvar::')) {
        const rest = inner.replace(/^(?:addvar|addglobalvar)::/i, '');
        const sepIdx = rest.indexOf('::');
        if (sepIdx > 0) {
          const key = rest.slice(0, sepIdx).trim();
          const delta = Number(rest.slice(sepIdx + 2).trim());
          if (Number.isFinite(delta)) {
            const cur = Number(lookupVar(key) ?? 0);
            vars[key] = (Number.isFinite(cur) ? cur : 0) + delta;
          }
          return '';
        }
      }

      if (lower.startsWith('incvar::') || lower.startsWith('incglobalvar::')) {
        const key = inner.replace(/^(?:incvar|incglobalvar)::/i, '').trim();
        const cur = Number(lookupVar(key) ?? 0);
        vars[key] = (Number.isFinite(cur) ? cur : 0) + 1;
        return '';
      }

      if (lower.startsWith('decvar::') || lower.startsWith('decglobalvar::')) {
        const key = inner.replace(/^(?:decvar|decglobalvar)::/i, '').trim();
        const cur = Number(lookupVar(key) ?? 0);
        vars[key] = (Number.isFinite(cur) ? cur : 0) - 1;
        return '';
      }
    }

    return full;
  });

  return result;
}

// ==========================================
// 3. <START> Example Dialogue Splitter
// ==========================================

export interface ExampleTurn {
  role: 'user' | 'assistant';
  content: string;
}

export function parseMesExampleTurns(
  mesExample: string,
  ctx: StMacroContext
): ExampleTurn[] {
  const raw = mesExample?.trim();
  if (!raw) return [];

  const blocks = raw
    .split(/<START>/i)
    .map((b) => b.trim())
    .filter(Boolean);

  const turns: ExampleTurn[] = [];
  const escapedChar = ctx.charName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedUser = ctx.userName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const speakerRegex = new RegExp(
    `^(\\{\\{user\\}\\}|<USER>|You|用户|我|${escapedUser}|\\{\\{char\\}\\}|<BOT>|${escapedChar})\\s*[:：]\\s*(.*)$`,
    'i'
  );

  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    let currentRole: 'user' | 'assistant' | null = null;
    let buffer: string[] = [];

    const flush = () => {
      if (currentRole && buffer.length > 0) {
        const text = evaluateStMacros(buffer.join('\n').trim(), ctx).trim();
        if (text) {
          turns.push({ role: currentRole, content: text });
        }
      }
      buffer = [];
    };

    for (const line of lines) {
      const m = line.match(speakerRegex);
      if (m) {
        flush();
        const tag = m[1].toLowerCase();
        const isUserTag =
          tag === '{{user}}' ||
          tag === '<user>' ||
          tag === 'you' ||
          tag === '用户' ||
          tag === '我' ||
          tag === ctx.userName.toLowerCase();
        currentRole = isUserTag ? 'user' : 'assistant';
        if (m[2]) {
          buffer.push(m[2]);
        }
      } else if (currentRole) {
        buffer.push(line);
      } else {
        // Unlabeled example lines default to assistant demonstration
        currentRole = 'assistant';
        buffer.push(line);
      }
    }
    flush();
  }

  return turns;
}

// ==========================================
// 4. SillyTavern Card Extensions & Regex Scripts
// ==========================================

export function getCardDepthPrompt(character: CharacterProfile): StDepthPrompt | null {
  const raw = character.card?.data?.extensions?.depth_prompt;
  if (!raw || typeof raw !== 'object') return null;
  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
  if (!prompt) return null;
  const depth = typeof raw.depth === 'number' && Number.isFinite(raw.depth) ? Math.max(0, raw.depth) : 4;
  const role: 'system' | 'user' | 'assistant' =
    raw.role === 'user' || raw.role === 'assistant' ? raw.role : 'system';
  return { prompt, depth, role };
}

export function getCardRegexScripts(character: CharacterProfile): StRegexScript[] {
  const rawList = character.card?.data?.extensions?.regex_scripts;
  if (!Array.isArray(rawList)) return [];
  return rawList.filter(
    (item): item is StRegexScript =>
      Boolean(item && typeof item === 'object' && typeof item.findRegex === 'string')
  );
}

export function mergeRegexScripts(
  character: CharacterProfile | null | undefined,
  globalRegexRules: GlobalRegexRule[] = []
): StRegexScript[] {
  const charId = character?.id;
  const scopedGlobals = [...globalRegexRules]
    .filter(
      (rule) =>
        !rule.disabled &&
        (rule.scope === 'global' || (charId ? rule.characterIds.includes(charId) : false))
    )
    .sort((a, b) => a.order - b.order);

  const cardScripts = character ? getCardRegexScripts(character) : [];
  return [...scopedGlobals, ...cardScripts];
}

export function compileStRegex(rawPattern: string, ctx?: StMacroContext, substituteMode?: number): RegExp | null {
  let patternStr = rawPattern;
  if (substituteMode === 1 && ctx) {
    patternStr = evaluateStMacros(patternStr, ctx);
  } else if (substituteMode === 2 && ctx) {
    // Escaped macro substitution
    patternStr = evaluateStMacros(patternStr, ctx).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  const slashMatch = patternStr.match(/^\/([\s\S]+)\/([gimsuy]*)$/);
  try {
    if (slashMatch) {
      return new RegExp(slashMatch[1], slashMatch[2] || 'g');
    }
    return new RegExp(patternStr, 'g');
  } catch {
    return null;
  }
}

export function applyRegexScripts(
  text: string,
  scripts: StRegexScript[],
  targetPlacement: 1 | 2 | 3 | 5 | 6,
  options?: {
    ctx?: StMacroContext;
    mode?: 'prompt' | 'display';
    depth?: number;
  }
): string {
  if (!text || scripts.length === 0) return text;
  let output = text;

  for (const script of scripts) {
    if (script.disabled) continue;

    // placement check: [1]=user input, [2]=ai output, [3]=slash, [5]=world info, [6]=reasoning
    if (Array.isArray(script.placement) && script.placement.length > 0) {
      if (!script.placement.includes(targetPlacement)) continue;
    }

    if (options?.mode === 'prompt' && script.markdownOnly) continue;
    if (options?.mode === 'display' && script.promptOnly) continue;

    if (typeof options?.depth === 'number') {
      if (typeof script.minDepth === 'number' && options.depth < script.minDepth) continue;
      if (typeof script.maxDepth === 'number' && options.depth > script.maxDepth) continue;
    }

    const regex = compileStRegex(script.findRegex, options?.ctx, script.substituteRegex);
    if (!regex) continue;

    const rawReplace =
      typeof script.replaceString === 'string' ? script.replaceString : '';

    output = output.replace(regex, (...args) => {
      const fullMatch = String(args[0] ?? '');
      let trimmedMatch = fullMatch;
      if (Array.isArray(script.trimStrings) && script.trimStrings.length > 0) {
        for (const t of script.trimStrings) {
          if (t) trimmedMatch = trimmedMatch.split(t).join('');
        }
      }

      let replaced = rawReplace.replace(/\{\{match\}\}/gi, trimmedMatch);
      replaced = replaced.replace(/\$(\d+)/g, (_, gIdx) => {
        const idx = Number(gIdx);
        return typeof args[idx] === 'string' ? args[idx] : '';
      });

      if (options?.ctx) {
        replaced = evaluateStMacros(replaced, options.ctx);
      }
      return replaced;
    });
  }

  return output;
}

export function formatDisplayContentWithRegex(params: {
  text: string;
  senderRole: 'user' | 'character';
  character?: CharacterProfile | null;
  globalRegexRules?: GlobalRegexRule[];
  userMask?: UserMask | null;
  timeSettings?: TimeSettings;
  depth?: number;
  variables?: Record<string, CharacterVariableValue>;
}): string {
  const {
    text,
    senderRole,
    character,
    globalRegexRules = [],
    userMask = null,
    timeSettings,
    depth = 0,
    variables,
  } = params;
  if (!text) return '';
  const scripts = mergeRegexScripts(character, globalRegexRules);
  if (scripts.length === 0) return text;

  const ctx = character
    ? buildMacroContext({ character, userMask, timeSettings, variables })
    : undefined;

  return applyRegexScripts(text, scripts, senderRole === 'user' ? 1 : 2, {
    ctx,
    mode: 'display',
    depth,
  });
}

// ==========================================
// 5. SillyTavern Regex & Quick Reply JSON IO
// ==========================================

export function parseRegexImportJson(rawText: string): GlobalRegexRule[] {
  const parsed = JSON.parse(rawText) as unknown;
  const list = Array.isArray(parsed) ? parsed : [parsed];
  const now = Date.now();
  const imported: GlobalRegexRule[] = [];

  list.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const obj = raw as Record<string, any>;
    if (typeof obj.findRegex !== 'string' || !obj.findRegex.trim()) return;

    imported.push({
      id: `regex_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      scriptName: String(obj.scriptName || `导入正则 ${idx + 1}`),
      findRegex: obj.findRegex,
      replaceString: typeof obj.replaceString === 'string' ? obj.replaceString : '',
      trimStrings: Array.isArray(obj.trimStrings) ? obj.trimStrings.map(String) : [],
      placement: Array.isArray(obj.placement)
        ? obj.placement.map(Number).filter((n: number) => Number.isFinite(n))
        : [2],
      disabled: Boolean(obj.disabled),
      markdownOnly: Boolean(obj.markdownOnly),
      promptOnly: Boolean(obj.promptOnly),
      runOnEdit: Boolean(obj.runOnEdit),
      substituteRegex: typeof obj.substituteRegex === 'number' ? obj.substituteRegex : 0,
      minDepth: typeof obj.minDepth === 'number' ? obj.minDepth : null,
      maxDepth: typeof obj.maxDepth === 'number' ? obj.maxDepth : null,
      scope: 'global',
      characterIds: [],
      order: idx + 1,
      updatedAt: now,
    });
  });

  return imported;
}

export function exportRegexRulesJson(rules: GlobalRegexRule[]): string {
  const payload = rules.map((r) => ({
    id: r.id,
    scriptName: r.scriptName || '未命名正则',
    findRegex: r.findRegex,
    replaceString: r.replaceString,
    trimStrings: r.trimStrings ?? [],
    placement: r.placement ?? [2],
    disabled: Boolean(r.disabled),
    markdownOnly: Boolean(r.markdownOnly),
    promptOnly: Boolean(r.promptOnly),
    runOnEdit: Boolean(r.runOnEdit),
    substituteRegex: r.substituteRegex ?? 0,
    minDepth: r.minDepth ?? null,
    maxDepth: r.maxDepth ?? null,
  }));
  return JSON.stringify(payload.length === 1 ? payload[0] : payload, null, 2);
}

export function parseQuickReplyImportJson(rawText: string, fallbackName = '导入快捷指令集'): QuickReplySet {
  const parsed = JSON.parse(rawText) as Record<string, any>;
  const now = Date.now();
  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.qrList)
      ? parsed.qrList
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];

  const items: QuickReplyItem[] = rawList
    .map((entry: any, idx: number): QuickReplyItem | null => {
      if (!entry || typeof entry !== 'object') return null;
      const label = String(entry.label || entry.title || `指令 ${idx + 1}`).trim();
      const message = String(entry.message || entry.content || '').trim();
      if (!label || !message) return null;
      return {
        id: `qr_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        label,
        message,
        autoSend: entry.autoSend !== undefined ? Boolean(entry.autoSend) : !entry.preventAutoExecute,
        order: idx + 1,
      };
    })
    .filter((item): item is QuickReplyItem => item !== null);

  return {
    id: `qrset_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: String((!Array.isArray(parsed) && parsed?.name) || fallbackName),
    scope: 'global',
    characterIds: [],
    enabled: true,
    items,
    updatedAt: now,
  };
}

export function exportQuickReplySetJson(setItem: QuickReplySet): string {
  const payload = {
    version: 2,
    name: setItem.name,
    disableSend: false,
    placeBeforeInput: false,
    injectInput: false,
    qrList: [...setItem.items]
      .sort((a, b) => a.order - b.order)
      .map((item, idx) => ({
        id: idx + 1,
        label: item.label,
        title: item.label,
        message: item.message,
        preventAutoExecute: !item.autoSend,
      })),
  };
  return JSON.stringify(payload, null, 2);
}

// ==========================================
// 6. Token Estimation & Real Usage Extraction
// ==========================================

export function estimateTextTokens(text: string): number {
  if (!text) return 0;
  let cjkCount = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3040 && code <= 0x30ff) ||
      (code >= 0xac00 && code <= 0xd7af)
    ) {
      cjkCount += 1;
    }
  }
  const nonCjkCount = text.length - cjkCount;
  // Calibrated heuristic matching RikkaHub CJK + BPE estimation
  return Math.max(1, Math.ceil(cjkCount * 0.68 + nonCjkCount * 0.28));
}

export function estimateMessagesTokens(
  messages: Array<{ role: string; content: string }>
): number {
  return messages.reduce((sum, msg) => sum + estimateTextTokens(msg.content) + 4, 3);
}

export interface ExtractedTokenUsage {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  totalTokens: number;
  isEstimated: boolean;
}

export function extractTokenUsage(
  json: unknown,
  promptMessages: Array<{ role: string; content: string }>,
  replyText: string
): ExtractedTokenUsage {
  const estPrompt = estimateMessagesTokens(promptMessages);
  const estCompletion = estimateTextTokens(replyText);

  if (json && typeof json === 'object') {
    const data = json as Record<string, any>;
    const usage = data.usage ?? data.usageMetadata;
    if (usage && typeof usage === 'object') {
      const promptTokens = Number(
        usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokenCount ?? 0
      );
      const completionTokens = Number(
        usage.completion_tokens ?? usage.output_tokens ?? usage.candidatesTokenCount ?? 0
      );
      const cachedTokens = Number(
        usage.prompt_tokens_details?.cached_tokens ??
          usage.prompt_cache_hit_tokens ??
          usage.cache_read_input_tokens ??
          usage.cachedContentTokenCount ??
          0
      );
      const totalTokens = Number(
        usage.total_tokens ?? usage.totalTokenCount ?? promptTokens + completionTokens
      );
      if (promptTokens > 0 || completionTokens > 0) {
        return {
          promptTokens: promptTokens || estPrompt,
          completionTokens: completionTokens || estCompletion,
          cachedTokens: Math.max(0, cachedTokens),
          totalTokens: totalTokens || (promptTokens || estPrompt) + (completionTokens || estCompletion),
          isEstimated: false,
        };
      }
    }
  }

  return {
    promptTokens: estPrompt,
    completionTokens: estCompletion,
    cachedTokens: 0,
    totalTokens: estPrompt + estCompletion,
    isEstimated: true,
  };
}

// ==========================================
// 7. Dialogue API Response Parser & Reasoning / TTS Cleaners
// ==========================================

export function stripReasoningBlocks(rawText: string): string {
  if (!rawText) return '';
  return rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .trim();
}

export function extractModelReplyText(json: unknown): string {
  if (!json || typeof json !== 'object') return '';
  const data = json as Record<string, any>;

  // 1. OpenAI Chat Completions (including multimodal array content or reasoning_content)
  if (Array.isArray(data.choices) && data.choices.length > 0) {
    const choice = data.choices[0] ?? {};
    const msg = choice.message ?? choice.delta ?? {};

    if (typeof msg.content === 'string' && msg.content.trim()) {
      return msg.content.trim();
    }
    if (Array.isArray(msg.content)) {
      const joined = msg.content
        .map((part: any) => (typeof part === 'string' ? part : part?.text ?? part?.content ?? ''))
        .join('')
        .trim();
      if (joined) return joined;
    }
    if (typeof choice.text === 'string' && choice.text.trim()) {
      return choice.text.trim();
    }
    if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) {
      return msg.reasoning_content.trim();
    }
  }

  // 2. OpenAI Responses API
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }

  // 3. Anthropic Messages API / Proxy
  if (Array.isArray(data.content)) {
    const textPart = data.content
      .filter((p: any) => !p?.type || p.type === 'text')
      .map((p: any) => p?.text ?? '')
      .join('')
      .trim();
    if (textPart) return textPart;
  }

  // 4. Google Gemini GenerateContent API / Proxy
  if (Array.isArray(data.candidates) && data.candidates.length > 0) {
    const parts = data.candidates[0]?.content?.parts;
    if (Array.isArray(parts)) {
      const geminiText = parts
        .filter((p: any) => !p?.thought && typeof p?.text === 'string')
        .map((p: any) => p.text)
        .join('')
        .trim();
      if (geminiText) return geminiText;
    }
  }

  // 5. Generic content / text fallback
  if (typeof data.reply === 'string' && data.reply.trim()) return data.reply.trim();
  if (typeof data.result === 'string' && data.result.trim()) return data.result.trim();
  if (typeof data.message === 'string' && data.message.trim()) return data.message.trim();

  return '';
}

export function cleanTextForTts(rawText: string): string {
  const withoutReasoning = stripReasoningBlocks(rawText);
  return withoutReasoning
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\[(?:语音|转账|表情|表情包|生图|图片)\|[^\]]*\]/g, ' ')
    .replace(/[*_~`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

