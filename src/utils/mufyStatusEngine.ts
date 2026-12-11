import type { ChatMessage, GlobalRegexRule } from '../types/models';

export interface ParsedStatusBar {
  scene?: string;
  time?: string;
  location?: string;
  mood?: string;
  affection?: string;
  affectionPercent?: number;
  outfit?: string;
  innerThought?: string;
  fields: Array<{ label: string; value: string }>;
  rawBlock: string;
}

export const MUFY_STATUS_BAR_PROMPT_SECTION = [
  `【Mufy 实时状态栏协议】`,
  `每次剧情回复末尾，请严格附带一个 <StatusBar> 状态块用于顶部实时状态栏同步（勿包裹在代码块反引号中），格式如下：`,
  `<StatusBar>`,
  `<Time>当前时间与天气/光线</Time>`,
  `<Location>当前所处具体地点</Location>`,
  `<Mood>当前心境与情绪状态</Mood>`,
  `<Affection>好感度数值(0-100%)及简短关系备注</Affection>`,
  `<Outfit>当前衣着打扮或携带物品</Outfit>`,
  `<InnerThought>未说出口的一句真实心声</InnerThought>`,
  `</StatusBar>`,
].join('\n');

export const MUFY_STATUS_REGEX_TEMPLATE_ID = 'preset_mufy_status_bar_render';

export function createMufyStatusRegexTemplate(order = 1): GlobalRegexRule {
  return {
    id: MUFY_STATUS_REGEX_TEMPLATE_ID,
    scriptName: 'Mufy 状态栏组件渲染',
    findRegex: '/<StatusBar>([\\s\\S]*?)<\\/StatusBar>/gi',
    replaceString:
      '<div class="status-panel mufy-status-card" data-mufy-status="1"><div class="status-title">实时状态</div><div class="panel-body">$1</div></div>',
    trimStrings: [],
    placement: [2],
    disabled: false,
    markdownOnly: true,
    promptOnly: false,
    substituteRegex: 0,
    minDepth: null,
    maxDepth: null,
    scope: 'global',
    characterIds: [],
    order,
    updatedAt: Date.now(),
  };
}

export function hasMufyStatusRegexInstalled(rules: GlobalRegexRule[]): boolean {
  return rules.some(
    (r) =>
      r.id === MUFY_STATUS_REGEX_TEMPLATE_ID ||
      r.scriptName === 'Mufy 状态栏组件渲染' ||
      r.findRegex.toLowerCase().includes('<statusbar>')
  );
}

function stripTagsAndTrim(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPercent(raw: string): number | undefined {
  const pctMatch = raw.match(/(\d{1,3})\s*%/);
  if (pctMatch) {
    const val = Number.parseInt(pctMatch[1], 10);
    if (Number.isFinite(val)) return Math.max(0, Math.min(100, val));
  }
  const slashMatch = raw.match(/(\d{1,3})\s*\/\s*100/);
  if (slashMatch) {
    const val = Number.parseInt(slashMatch[1], 10);
    if (Number.isFinite(val)) return Math.max(0, Math.min(100, val));
  }
  const numMatch = raw.match(/\b(\d{1,3})\b/);
  if (numMatch) {
    const val = Number.parseInt(numMatch[1], 10);
    if (Number.isFinite(val) && val <= 100) return Math.max(0, val);
  }
  return undefined;
}

function assignKnownField(
  result: ParsedStatusBar,
  rawKey: string,
  cleanVal: string
) {
  if (!cleanVal) return;
  const k = rawKey.trim().toLowerCase();

  if (k === 'time' || k.includes('时间')) {
    result.time = cleanVal;
    return;
  }
  if (k === 'location' || k === 'place' || k.includes('地点') || k.includes('位置')) {
    result.location = cleanVal;
    return;
  }
  if (k === 'scene' || k.includes('场景')) {
    result.scene = cleanVal;
    return;
  }
  if (k === 'mood' || k === 'emotion' || k === 'charstate' || k.includes('心情') || k.includes('情绪') || k.includes('状态')) {
    result.mood = cleanVal;
    return;
  }
  if (k === 'affection' || k === 'favor' || k.includes('好感') || k.includes('亲密')) {
    result.affection = cleanVal;
    result.affectionPercent = extractPercent(cleanVal);
    return;
  }
  if (k === 'outfit' || k === 'clothes' || k === 'attire' || k.includes('衣着') || k.includes('穿搭') || k.includes('服装')) {
    result.outfit = cleanVal;
    return;
  }
  if (
    k === 'innerthought' ||
    k === 'inner_thought' ||
    k === 'thought' ||
    k.includes('心声') ||
    k.includes('内心') ||
    k.includes('想法')
  ) {
    result.innerThought = cleanVal;
    return;
  }

  result.fields.push({ label: rawKey.trim(), value: cleanVal });
}

export function parseStatusBarFromText(text: string): ParsedStatusBar | null {
  if (!text || !text.trim()) return null;

  const statusMatches = Array.from(text.matchAll(/<StatusBar\b[^>]*>([\s\S]*?)<\/StatusBar>/gi));
  let rawBlock = '';
  let inner = '';

  if (statusMatches.length > 0) {
    const last = statusMatches[statusMatches.length - 1];
    rawBlock = last[0];
    inner = last[1] ?? '';
  } else {
    const divMatches = Array.from(
      text.matchAll(/<div\b[^>]*(?:data-mufy-status=["']1["']|class=["'][^"']*\bmufy-status-card\b[^"']*["'])[^>]*>([\s\S]*?)<\/div>/gi)
    );
    if (divMatches.length === 0) return null;
    const last = divMatches[divMatches.length - 1];
    rawBlock = last[0];
    inner = last[1] ?? '';
  }

  const parsed: ParsedStatusBar = {
    fields: [],
    rawBlock,
  };

  // 1. Try XML subtags first: <Time>...</Time>, <Mood>...</Mood>, etc.
  const subTagRegex = /<([a-zA-Z0-9_-]+)>([\s\S]*?)<\/\1>/gi;
  let tagHitCount = 0;
  let m: RegExpExecArray | null;
  while ((m = subTagRegex.exec(inner)) !== null) {
    const tag = m[1];
    if (/^(div|span|p|b|strong|em|i|small|br|status-title|panel-body)$/i.test(tag)) {
      continue;
    }
    const cleanVal = stripTagsAndTrim(m[2] ?? '');
    if (cleanVal) {
      assignKnownField(parsed, tag, cleanVal);
      tagHitCount += 1;
    }
  }

  // 2. Fallback / supplement for Key: Value lines inside StatusBar
  const plainInner = inner
    .replace(/<\/(?:p|div|li|tr|br)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  for (const rawLine of plainInner.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const kvMatch = line.match(/^([^：:\n]{1,18})[：:]\s*(.+)$/);
    if (kvMatch) {
      const label = kvMatch[1].trim();
      const val = kvMatch[2].trim();
      if (label && val && label !== '实时状态') {
        assignKnownField(parsed, label, val);
        tagHitCount += 1;
      }
    }
  }

  if (
    tagHitCount === 0 &&
    !parsed.time &&
    !parsed.location &&
    !parsed.scene &&
    !parsed.mood &&
    !parsed.affection &&
    !parsed.outfit &&
    !parsed.innerThought &&
    parsed.fields.length === 0
  ) {
    const fallbackText = stripTagsAndTrim(inner);
    if (!fallbackText) return null;
    parsed.scene = fallbackText;
  }

  return parsed;
}

export function extractLatestStoryStatus(messages: ChatMessage[]): ParsedStatusBar | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.senderRole !== 'character') continue;
    const parsed = parseStatusBarFromText(msg.content);
    if (parsed) return parsed;
  }
  return null;
}

export function stripStatusBarBlocks(text: string): string {
  if (!text) return '';
  let cleaned = text.replace(/<StatusBar\b[^>]*>[\s\S]*?<\/StatusBar>/gi, '');

  // Strip balanced <div data-mufy-status="1"...>...</div> if Regex Workshop already transformed it
  cleaned = cleaned.replace(
    /<div\b[^>]*data-mufy-status=["']1["'][^>]*>[\s\S]*?<div\b[^>]*class=["'][^"']*panel-body[^"']*["'][^>]*>[\s\S]*?<\/div>\s*<\/div>/gi,
    ''
  );
  cleaned = cleaned.replace(
    /<div\b[^>]*(?:data-mufy-status=["']1["']|class=["'][^"']*\bmufy-status-card\b[^"']*["'])[^>]*>[\s\S]*?<\/div>/gi,
    ''
  );

  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}
