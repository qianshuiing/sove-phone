import type {
  ChatBubbleLayoutStyle,
  ChatThemePreset,
  ChatThemeVisualConfig,
  CustomWidgetTemplate,
  ExtractedThemeMediaItem,
  GlobalThemePreset,
  GlobalThemeVisualConfig,
  ThemePaletteTokens,
} from '../types/models';

export const DEFAULT_GLOBAL_THEME_ID = 'global_theme_default';
export const DEFAULT_CHAT_THEME_ID = 'chat_theme_default';

export const DEFAULT_THEME_PALETTE: ThemePaletteTokens = {
  outer: '#F0EDE5',
  bg: '#F9F7F2',
  surface: '#FCFBF8',
  surfaceSoft: '#F3EFE6',
  surfaceMuted: '#EBE6DA',
  tint: '#EAEFF4',
  tintHover: '#DDE6EF',
  border: '#DFDBD0',
  accent: '#98AFC7',
  accentDeep: '#536D88',
  accentBorder: '#B8C8D8',
  ink: '#2E3A46',
  inkMuted: '#647687',
  onAccent: '#F9F7F2',
};

export const BUILTIN_GLOBAL_THEMES: GlobalThemePreset[] = [
  {
    id: DEFAULT_GLOBAL_THEME_ID,
    name: '奶油莫兰迪蓝（默认）',
    description: '奶油白 (#F9F7F2) 与莫兰迪蓝 (#98AFC7) 全局核心主题',
    wallpaperUrl: '',
    css: '',
    palette: DEFAULT_THEME_PALETTE,
    updatedAt: 1700000000000,
  },
  {
    id: 'global_theme_pink',
    name: '樱雾干枯玫瑰粉',
    description: '柔雾奶粉与干枯玫瑰调，温润轻甜',
    wallpaperUrl: '',
    css: '',
    palette: {
      outer: '#F3EBEE',
      bg: '#FBF7F8',
      surface: '#FEFCFD',
      surfaceSoft: '#F5ECEF',
      surfaceMuted: '#EDE1E5',
      tint: '#F3E5EA',
      tintHover: '#EAD6DE',
      border: '#E5D6DC',
      accent: '#C99AA8',
      accentDeep: '#845463',
      accentBorder: '#DBBCC5',
      ink: '#3E2D33',
      inkMuted: '#7A616A',
      onAccent: '#FBF7F8',
    },
    updatedAt: 1700000000001,
  },
  {
    id: 'global_theme_green',
    name: '青岚鼠尾草绿',
    description: '米白底色搭配淡鼠尾草绿，清雅舒缓',
    wallpaperUrl: '',
    css: '',
    palette: {
      outer: '#ECEFE9',
      bg: '#F7F9F5',
      surface: '#FCFDFB',
      surfaceSoft: '#EDF2EA',
      surfaceMuted: '#E2E9DF',
      tint: '#E4EDE2',
      tintHover: '#D6E4D3',
      border: '#D5E0D2',
      accent: '#8FA996',
      accentDeep: '#4C6854',
      accentBorder: '#B6CABB',
      ink: '#2B3B30',
      inkMuted: '#5F7364',
      onAccent: '#F7F9F5',
    },
    updatedAt: 1700000000002,
  },
  {
    id: 'global_theme_yellow',
    name: '暖杏麦芽鹅黄',
    description: '暖米象牙搭配莫兰迪麦芽黄，柔和明朗',
    wallpaperUrl: '',
    css: '',
    palette: {
      outer: '#F3EFE1',
      bg: '#FAF8F0',
      surface: '#FDFCF7',
      surfaceSoft: '#F4EFE0',
      surfaceMuted: '#ECE4CE',
      tint: '#EFE7CE',
      tintHover: '#E6DBC0',
      border: '#E3DAC1',
      accent: '#CBB279',
      accentDeep: '#7A6535',
      accentBorder: '#DDD0AB',
      ink: '#3E3624',
      inkMuted: '#776C54',
      onAccent: '#FAF8F0',
    },
    updatedAt: 1700000000003,
  },
  {
    id: 'global_theme_purple',
    name: '暮雪灰调香芋紫',
    description: '清透月白搭配雾霭香芋紫，静谧温柔',
    wallpaperUrl: '',
    css: '',
    palette: {
      outer: '#EEEBF3',
      bg: '#F9F7FC',
      surface: '#FCFBFE',
      surfaceSoft: '#EFEBF6',
      surfaceMuted: '#E4DDF0',
      tint: '#E8E2F2',
      tintHover: '#DDD4EC',
      border: '#DCD4E8',
      accent: '#A69AC2',
      accentDeep: '#5D517B',
      accentBorder: '#C6BCD9',
      ink: '#322C42',
      inkMuted: '#6B6280',
      onAccent: '#F9F7FC',
    },
    updatedAt: 1700000000004,
  },
  {
    id: 'global_theme_red',
    name: '朱砂荔枝绯红',
    description: '素净暖白搭配灰调陶土绯红，典雅有致',
    wallpaperUrl: '',
    css: '',
    palette: {
      outer: '#F3EAE9',
      bg: '#FAF6F5',
      surface: '#FDFBFB',
      surfaceSoft: '#F4E9E7',
      surfaceMuted: '#EBDBD8',
      tint: '#F0DFDC',
      tintHover: '#E7CFCB',
      border: '#E3CECA',
      accent: '#C47E78',
      accentDeep: '#84443F',
      accentBorder: '#D9ABA7',
      ink: '#3F2B2A',
      inkMuted: '#795D5A',
      onAccent: '#FAF6F5',
    },
    updatedAt: 1700000000005,
  },
];

export function createDefaultGlobalTheme(): GlobalThemePreset {
  return {
    ...BUILTIN_GLOBAL_THEMES[0],
    updatedAt: Date.now(),
  };
}

export function resolveThemePalette(theme?: GlobalThemePreset | null): ThemePaletteTokens {
  if (!theme) return DEFAULT_THEME_PALETTE;
  if (theme.palette) return theme.palette;
  const builtin = BUILTIN_GLOBAL_THEMES.find((item) => item.id === theme.id);
  return builtin?.palette ?? DEFAULT_THEME_PALETTE;
}

export const DEFAULT_GLOBAL_VISUAL: Required<GlobalThemeVisualConfig> = {
  wallpaperBlur: 0,
  wallpaperOpacity: 85,
  wallpaperMaskOpacity: 12,
  iconStyle: 'solid',
  backgroundGradient: '',
  iconRadius: 18,
  iconBorderColor: '',
  iconBgColor: '',
  iconShadowCss: '',
};

export const DEFAULT_CHAT_VISUAL: Required<ChatThemeVisualConfig> = {
  bubbleStyle: 'im_bubble',
  bubbleRadius: 18,
  wallpaperUrl: '',
  wallpaperBlur: 0,
  wallpaperOpacity: 80,
  userBubbleBg: '',
  userBubbleText: '',
  charBubbleBg: '',
  charBubbleText: '',
  quoteTextColor: '',
  italicsTextColor: '',
  underlineTextColor: '',
  borderColor: '',
  fontFamily: '',
};

export interface ChatBubblePresetTemplate {
  id: string;
  name: string;
  description: string;
  visual: ChatThemeVisualConfig;
}

export const CHAT_BUBBLE_PRESET_TEMPLATES: ChatBubblePresetTemplate[] = [
  {
    id: 'tpl_cream_morandi',
    name: '奶油莫兰迪（经典）',
    description: '标准双侧圆角气泡，柔和莫兰迪蓝配奶白',
    visual: {
      bubbleStyle: 'im_bubble',
      bubbleRadius: 18,
      userBubbleBg: '',
      userBubbleText: '',
      charBubbleBg: '',
      charBubbleText: '',
    },
  },
  {
    id: 'tpl_frosted_mist',
    name: '雾面轻玻璃',
    description: '轻盈半透浮霜感气泡，适合搭配聊天室壁纸',
    visual: {
      bubbleStyle: 'im_bubble',
      bubbleRadius: 20,
      userBubbleBg: 'rgba(152, 175, 199, 0.88)',
      userBubbleText: '#F9F7F2',
      charBubbleBg: 'rgba(252, 251, 248, 0.84)',
      charBubbleText: '#2E3A46',
    },
  },
  {
    id: 'tpl_flat_stream',
    name: '极简对话流',
    description: '去框平铺对齐样式，接近轻小说阅读节奏',
    visual: {
      bubbleStyle: 'flat_stream',
      bubbleRadius: 12,
      userBubbleBg: '#EAEFF4',
      userBubbleText: '#2E3A46',
      charBubbleBg: 'transparent',
      charBubbleText: '#2E3A46',
    },
  },
  {
    id: 'tpl_letter_card',
    name: '信笺微卡片',
    description: '方正微圆角双线卡片质感，偏日记书信调性',
    visual: {
      bubbleStyle: 'card_note',
      bubbleRadius: 12,
      userBubbleBg: '#536D88',
      userBubbleText: '#F9F7F2',
      charBubbleBg: '#FAF6EE',
      charBubbleText: '#3A3228',
    },
  },
];

export function isSafeCssGradient(val?: string): boolean {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 1500) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('url(') ||
    lower.includes('expression(') ||
    lower.includes('javascript:') ||
    lower.includes('vbscript:') ||
    /[;{}<>]/.test(trimmed)
  ) {
    return false;
  }
  return /(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(/i.test(trimmed);
}

export function resolveGlobalVisual(theme?: GlobalThemePreset | null): Required<GlobalThemeVisualConfig> {
  const rawGradient = theme?.visual?.backgroundGradient?.trim() ?? '';
  const rawIconBorder = theme?.visual?.iconBorderColor?.trim() ?? '';
  const rawIconBg = theme?.visual?.iconBgColor?.trim() ?? '';
  const rawIconShadow = theme?.visual?.iconShadowCss?.trim() ?? '';
  return {
    wallpaperBlur: Math.max(0, Math.min(20, theme?.visual?.wallpaperBlur ?? DEFAULT_GLOBAL_VISUAL.wallpaperBlur)),
    wallpaperOpacity: Math.max(15, Math.min(100, theme?.visual?.wallpaperOpacity ?? DEFAULT_GLOBAL_VISUAL.wallpaperOpacity)),
    wallpaperMaskOpacity: Math.max(0, Math.min(80, theme?.visual?.wallpaperMaskOpacity ?? DEFAULT_GLOBAL_VISUAL.wallpaperMaskOpacity)),
    iconStyle: theme?.visual?.iconStyle ?? DEFAULT_GLOBAL_VISUAL.iconStyle,
    backgroundGradient: isSafeCssGradient(rawGradient) ? rawGradient : '',
    iconRadius: Math.max(0, Math.min(22, theme?.visual?.iconRadius ?? DEFAULT_GLOBAL_VISUAL.iconRadius)),
    iconBorderColor: rawIconBorder && !/[;{}<>]/.test(rawIconBorder) ? rawIconBorder : '',
    iconBgColor: rawIconBg && !/[;{}<>]/.test(rawIconBg) ? rawIconBg : '',
    iconShadowCss: rawIconShadow && !/[;{}<>]/.test(rawIconShadow) && !/url\(/i.test(rawIconShadow) ? rawIconShadow : '',
  };
}

export function resolveChatVisual(theme?: ChatThemePreset | null): Required<ChatThemeVisualConfig> {
  return {
    bubbleStyle: theme?.visual?.bubbleStyle ?? DEFAULT_CHAT_VISUAL.bubbleStyle,
    bubbleRadius: Math.max(0, Math.min(24, theme?.visual?.bubbleRadius ?? DEFAULT_CHAT_VISUAL.bubbleRadius)),
    wallpaperUrl: theme?.visual?.wallpaperUrl?.trim() ?? '',
    wallpaperBlur: Math.max(0, Math.min(20, theme?.visual?.wallpaperBlur ?? DEFAULT_CHAT_VISUAL.wallpaperBlur)),
    wallpaperOpacity: Math.max(15, Math.min(100, theme?.visual?.wallpaperOpacity ?? DEFAULT_CHAT_VISUAL.wallpaperOpacity)),
    userBubbleBg: theme?.visual?.userBubbleBg?.trim() ?? '',
    userBubbleText: theme?.visual?.userBubbleText?.trim() ?? '',
    charBubbleBg: theme?.visual?.charBubbleBg?.trim() ?? '',
    charBubbleText: theme?.visual?.charBubbleText?.trim() ?? '',
    quoteTextColor: theme?.visual?.quoteTextColor?.trim() ?? '',
    italicsTextColor: theme?.visual?.italicsTextColor?.trim() ?? '',
    underlineTextColor: theme?.visual?.underlineTextColor?.trim() ?? '',
    borderColor: theme?.visual?.borderColor?.trim() ?? '',
    fontFamily: theme?.visual?.fontFamily?.trim() ?? '',
  };
}

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  return (
    /^https?:\/\//i.test(trimmed) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)
  );
}

function sanitizeExtractedMediaList(raw: unknown): ExtractedThemeMediaItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const deduped: ExtractedThemeMediaItem[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!url || !isSafeMediaUrl(url) || seen.has(url)) continue;
    seen.add(url);
    deduped.push({
      url,
      sourceLabel: typeof obj.sourceLabel === 'string' && obj.sourceLabel.trim() ? obj.sourceLabel.trim() : '主题素材',
    });
  }
  return deduped.length > 0 ? deduped : undefined;
}

export function exportGlobalThemeJson(theme: GlobalThemePreset): string {
  return JSON.stringify(
    {
      kind: 'mini_phone_global_theme',
      version: 1,
      name: theme.name,
      description: theme.description,
      wallpaperUrl: theme.wallpaperUrl,
      css: theme.css,
      palette: theme.palette,
      visual: resolveGlobalVisual(theme),
      extractedMedia: theme.extractedMedia,
    },
    null,
    2
  );
}

export function parseGlobalThemeImportJson(rawText: string, idFactory: () => string): GlobalThemePreset {
  const obj = JSON.parse(rawText) as Record<string, any>;
  if (!obj || typeof obj !== 'object') {
    throw new Error('无效的主题 JSON 格式');
  }
  return {
    id: idFactory(),
    name: String(obj.name || '导入桌面主题').trim(),
    description: String(obj.description || ''),
    wallpaperUrl: typeof obj.wallpaperUrl === 'string' ? obj.wallpaperUrl : '',
    css: typeof obj.css === 'string' ? obj.css : '',
    palette: obj.palette && typeof obj.palette === 'object' ? obj.palette : undefined,
    visual: obj.visual && typeof obj.visual === 'object' ? obj.visual : undefined,
    extractedMedia: sanitizeExtractedMediaList(obj.extractedMedia),
    updatedAt: Date.now(),
  };
}

export function exportChatThemeJson(theme: ChatThemePreset): string {
  return JSON.stringify(
    {
      kind: 'mini_phone_chat_skin',
      version: 1,
      name: theme.name,
      description: theme.description,
      css: theme.css,
      visual: resolveChatVisual(theme),
      extractedMedia: theme.extractedMedia,
    },
    null,
    2
  );
}

export function parseChatThemeImportJson(rawText: string, idFactory: () => string): ChatThemePreset {
  const obj = JSON.parse(rawText) as Record<string, any>;
  if (!obj || typeof obj !== 'object') {
    throw new Error('无效的聊天皮肤 JSON 格式');
  }
  return {
    id: idFactory(),
    name: String(obj.name || '导入聊天皮肤').trim(),
    description: String(obj.description || ''),
    css: typeof obj.css === 'string' ? obj.css : '',
    visual: obj.visual && typeof obj.visual === 'object' ? obj.visual : undefined,
    extractedMedia: sanitizeExtractedMediaList(obj.extractedMedia),
    updatedAt: Date.now(),
  };
}

export function createDefaultChatTheme(): ChatThemePreset {
  return {
    id: DEFAULT_CHAT_THEME_ID,
    name: '默认聊天皮肤',
    description: '默认奶油白与莫兰迪蓝聊天室配色',
    css: '',
    visual: { ...DEFAULT_CHAT_VISUAL },
    updatedAt: Date.now(),
  };
}

export const GLOBAL_THEME_STARTER_CSS = `/* 仅作用于小手机内部（不影响外部网页） */
.phone-status-bar {
  color: #2E3A46;
}
.phone-bottom-nav {
  background: rgba(249, 247, 242, 0.94);
  border-color: #DFDBD0;
}
.desktop-app-icon {
  border-radius: 20px;
}
.desktop-app-label {
  color: #2E3A46;
}`;

export const CHAT_THEME_STARTER_CSS = `/* 仅作用于当前聊天室内部 */
.chat-header {
  background: rgba(249, 247, 242, 0.92);
}
.chat-message-list {
  background: transparent;
}
.chat-bubble-user {
  background: #98AFC7;
  color: #F9F7F2;
  border-radius: 18px 18px 6px 18px;
}
.chat-bubble-char {
  background: #FCFBF8;
  border-color: #DFDBD0;
  color: #2E3A46;
  border-radius: 18px 18px 18px 6px;
}
.chat-input-bar {
  background: #F3EFE6;
}`;

export const WIDGET_STARTER_HTML = `<div class="widget-box">
  <div class="widget-title">{{title}}</div>
  <div class="widget-sub">{{subtitle}}</div>
</div>`;

export const WIDGET_STARTER_CSS = `.widget-box {
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 12px;
  border-radius: 20px;
  background: rgba(252, 251, 248, 0.94);
  border: 1px solid #DFDBD0;
}
.widget-title {
  font-size: 13px;
  font-weight: 600;
  color: #2E3A46;
}
.widget-sub {
  font-size: 11px;
  color: #647687;
  line-height: 1.45;
}`;

export function unwrapCssInput(raw: string): string {
  let text = raw.trim();
  if (!text) return '';
  // Strip outer markdown code fences such as ```css ... ``` or ``` ... ```
  const fenceMatch = text.match(/^```(?:css|scss|less|style)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  } else {
    text = text.replace(/^```(?:css|scss|less|style)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }
  // Strip <style ...> and </style> wrappers if pasted from HTML/tutorials
  text = text.replace(/<style\b[^>]*>/gi, '').replace(/<\/style>/gi, '');
  return text.trim();
}

export function unwrapHtmlInput(raw: string): string {
  const text = raw.trim();
  if (!text) return '';
  const fenceMatch = text.match(/^```(?:html|htm|svg|xml)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }
  return text;
}

function isSafeCssUrl(urlValue: string): boolean {
  const cleaned = urlValue.trim().replace(/^['"]|['"]$/g, '');
  if (/^https?:\/\//i.test(cleaned)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml|avif);base64,[a-z0-9+/=\s]+$/i.test(cleaned)) {
    return true;
  }
  if (/^data:image\/svg\+xml(?:;charset=[^;,]+)?(?:;utf8)?,/i.test(cleaned)) {
    const lower = cleaned.toLowerCase();
    return (
      !lower.includes('<script') &&
      !lower.includes('javascript:') &&
      !lower.includes('vbscript:') &&
      !/\bon[a-z]+\s*=/i.test(cleaned)
    );
  }
  if (
    /^data:(?:font\/(?:woff|woff2|ttf|otf)|application\/(?:font-woff|font-woff2|x-font-ttf|vnd\.ms-fontobject));base64,[a-z0-9+/=\s]+$/i.test(
      cleaned
    )
  ) {
    return true;
  }
  return false;
}

function splitDeclarationsSafely(rawBlock: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;

  for (let i = 0; i < rawBlock.length; i += 1) {
    const ch = rawBlock[i];
    const prev = i > 0 ? rawBlock[i - 1] : '';

    if (quote) {
      current += ch;
      if (ch === quote && prev !== '\\') {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') {
      parenDepth += 1;
      current += ch;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      current += ch;
      continue;
    }
    if (ch === ';' && parenDepth === 0) {
      if (current.trim()) parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }

  if (current.trim()) parts.push(current);
  return parts;
}

function sanitizeDeclarations(rawBlock: string, allowSafeUrls: boolean): string {
  const safeParts: string[] = [];
  for (const part of splitDeclarationsSafely(rawBlock)) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const rawProp = part.slice(0, idx).trim();
    const isCustomVar = rawProp.startsWith('--');
    // CSS custom properties are strictly case-sensitive (--SmartThemeBodyColor != --smartthemebodycolor)
    const prop = isCustomVar ? rawProp : rawProp.toLowerCase();
    let val = part.slice(idx + 1).trim();
    if (!prop || !val) continue;
    if (isCustomVar) {
      if (!/^--[A-Za-z0-9_-]+$/.test(prop)) continue;
    } else if (!/^[a-z-]+$/.test(prop)) {
      continue;
    }
    if (prop === 'behavior' || prop === '-moz-binding') continue;

    const lower = val.toLowerCase();
    if (
      lower.includes('expression(') ||
      lower.includes('javascript:') ||
      lower.includes('vbscript:') ||
      lower.includes('@import')
    ) {
      continue;
    }

    if (lower.includes('url(')) {
      if (!allowSafeUrls) continue;
      const urlMatches = Array.from(
        val.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi)
      );
      const allUrlsSafe =
        urlMatches.length > 0 &&
        urlMatches.every((m) => isSafeCssUrl(m[1] ?? m[2] ?? m[3] ?? ''));
      if (!allUrlsSafe) continue;
    }

    if (prop === 'position' && lower.includes('fixed')) {
      val = 'absolute';
    }
    if (prop === 'z-index') {
      const z = Number.parseInt(val, 10);
      if (Number.isFinite(z) && z > 40) val = '40';
    }
    val = val
      .replace(/\b100vw\b/gi, '100%')
      .replace(/\b100d?vh\b/gi, '100%');

    // Clamp oversized desktop widths from PC SillyTavern themes so mobile shell doesn't overflow horizontally
    if (prop === 'width' || prop === 'min-width') {
      const pxMatch = val.match(/^(\d+(?:\.\d+)?)px(?:\s*!important)?$/i);
      if (pxMatch) {
        const pxVal = Number.parseFloat(pxMatch[1]);
        if (Number.isFinite(pxVal) && pxVal > 360) {
          val = prop === 'min-width' ? '0' : '100%';
        }
      }
    }

    safeParts.push(`${prop}: ${val}`);
  }
  return safeParts.join('; ');
}

function isSafeCssImportRule(importLine: string): boolean {
  const trimmed = importLine.trim();
  const urlMatch = trimmed.match(/^@import\s+(?:url\(\s*(['"]?)([^)'"]+)\1\s*\)|(['"])([^'"]+)\3)/i);
  if (!urlMatch) return false;
  const targetUrl = (urlMatch[2] || urlMatch[4] || '').trim();
  return /^https:\/\//i.test(targetUrl);
}

function splitSelectorsAtTopLevel(rawSelectors: string): string[] {
  const parts: string[] = [];
  let current = '';
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < rawSelectors.length; i += 1) {
    const ch = rawSelectors[i];
    const prev = i > 0 ? rawSelectors[i - 1] : '';
    if (quote) {
      current += ch;
      if (ch === quote && prev !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') {
      parenDepth += 1;
      current += ch;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      current += ch;
      continue;
    }
    if (ch === '[') {
      bracketDepth += 1;
      current += ch;
      continue;
    }
    if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      current += ch;
      continue;
    }
    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function scopeSelector(rawSelectors: string, scopeSelectorRoot: string): string {
  return splitSelectorsAtTopLevel(rawSelectors)
    .map((sel) => {
      const s = sel.trim();
      if (!s) return '';
      if (/^(:root|body|html|#app|\.app|#root|\.phone-shell|#mini-phone-shell|#chat-room-stage|#story-room-stage)$/i.test(s)) {
        return scopeSelectorRoot;
      }
      const replaced = s.replace(
        /^(:root|body|html|#app|\.app|#root|\.phone-shell|#mini-phone-shell|#chat-room-stage|#story-room-stage)(?=[\s.:#\[>+~]|$)/i,
        scopeSelectorRoot
      );
      if (replaced.startsWith(scopeSelectorRoot)) return replaced;
      return `${scopeSelectorRoot} ${replaced}`;
    })
    .filter(Boolean)
    .join(', ');
}

export function scopeCssStrictly(
  rawCss: string,
  scopeSelectorRoot: string,
  options?: { allowSafeUrls?: boolean }
): string {
  const unwrapped = unwrapCssInput(rawCss);
  if (!unwrapped) return '';
  const allowSafeUrls = options?.allowSafeUrls ?? true;

  const noComments = unwrapped.replace(/\/\*[\s\S]*?\*\//g, '');
  const safeImports: string[] = [];
  const cleaned = noComments
    .replace(/@import[^;]*;/gi, (match) => {
      if (allowSafeUrls && isSafeCssImportRule(match)) {
        safeImports.push(match.trim());
      }
      return '';
    })
    .replace(/@charset[^;]*;/gi, '')
    .replace(/@namespace[^;]*;/gi, '');

  const output: string[] = [...safeImports];
  let i = 0;
  const len = cleaned.length;

  while (i < len) {
    const braceOpen = cleaned.indexOf('{', i);
    if (braceOpen < 0) break;
    const header = cleaned.slice(i, braceOpen).trim();

    let depth = 1;
    let cursor = braceOpen + 1;
    while (cursor < len && depth > 0) {
      if (cleaned[cursor] === '{') depth += 1;
      else if (cleaned[cursor] === '}') depth -= 1;
      cursor += 1;
    }
    if (depth !== 0) break;

    const body = cleaned.slice(braceOpen + 1, cursor - 1);
    i = cursor;

    if (!header) continue;
    const headerLower = header.toLowerCase();

    if (headerLower.startsWith('@media') || headerLower.startsWith('@supports')) {
      const inner = scopeCssStrictly(body, scopeSelectorRoot, options);
      if (inner) output.push(`${header} {\n${inner}\n}`);
      continue;
    }

    if (headerLower.startsWith('@layer')) {
      const inner = scopeCssStrictly(body, scopeSelectorRoot, options);
      if (inner) output.push(inner);
      continue;
    }

    if (headerLower.startsWith('@font-face')) {
      const safeDecl = sanitizeDeclarations(body, allowSafeUrls);
      if (safeDecl) {
        output.push(`@font-face { ${safeDecl}; }`);
      }
      continue;
    }

    if (headerLower.startsWith('@keyframes') || headerLower.startsWith('@-webkit-keyframes')) {
      if (!/expression\(|javascript:|vbscript:/i.test(body)) {
        output.push(`${header} { ${body.trim()} }`);
      }
      continue;
    }

    if (header.startsWith('@')) continue;

    // Skip rules explicitly scoped only to removed PC drawer panels
    if (header.includes('__mp_pc_ignored__')) {
      const remaining = header
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && !s.includes('__mp_pc_ignored__'))
        .join(', ');
      if (!remaining) continue;
      const scopedSel = scopeSelector(remaining, scopeSelectorRoot);
      const safeDecl = sanitizeDeclarations(body, allowSafeUrls);
      if (scopedSel && safeDecl) {
        output.push(`${scopedSel} { ${safeDecl}; }`);
      }
      continue;
    }

    const scopedSel = scopeSelector(header, scopeSelectorRoot);
    const safeDecl = sanitizeDeclarations(body, allowSafeUrls);
    if (scopedSel && safeDecl) {
      output.push(`${scopedSel} { ${safeDecl}; }`);
    }
  }

  return output.join('\n');
}

const UNSAFE_ST_RUNTIME_VAR_RE =
  /--(?:mainFontSize|topBarBlockSize|bottomFormBlockSize|sheldWidth|top-distance|bottom-distance|chat-send-spacing|leftRight-chat-spacing|scroll-width|icon-size|topBarIconSize|swipeCounterHeight|swipeCounterMargin|avatar-base-height|big-avatar-height-factor|mes-width|mes-block-width|paper-meta|paper-title|paper-affiliation|crimson70a|white20a|white100)\b/i;

const RAW_ST_CSS_DETECTOR_RE =
  /#sheld\b|#top-settings-holder\b|#left-nav-panel\b|#right-nav-panel\b|#form_sheld\b|\.mes_block\b|\.mes\[is_user|\.ch_name\b|\.mesAvatarWrapper\b/i;

const PC_DRAWER_SELECTOR_RE =
  /#left-nav-panel\b|#right-nav-panel\b|#WorldInfo\b|#rm_extensions_block\b|#extensions_settings\b|#rm_api_block\b|#user-settings-block\b|#ai-config-button\b|#drawer-content\b|#movingDivs\b|#expression-holder\b|#character_popup\b|#shadow_popup\b|#dialogue_popup\b|#select_chat_popup\b|#world_popup\b|#Backgrounds\b|#HotSwapWrapper\b|#completion_prompt_manager\b|#openai_settings\b|#qr--|#top-settings-holder\s+\.drawer\b|\.drawer-content\b|\.drawer-icon\b|\.online_status\b|\.select2|\.standoutHeader\b|\.inline-drawer-header\b|\.popup\b|\.menu_button\b|\.range-block\b|\.text_pole\b|\.character_select\b|\.bogus_folder_select\b|\.avatar-container\b|\.bg_example\b|\.swipe_left\b|\.swipeRightBlock\b|\.swipes-counter\b|\.mesAvatarWrapper\b|\.mesIDDisplay\b|\.mes_timer\b|\.tokenCounterDisplay\b|\.mes_ghost\b|\.mes_buttons\b|\.mes_edit_buttons\b|\.extraMesButtons\b/i;

const GENERIC_FORM_SELECTOR_RE =
  /(?:^|[\s,>+~])(?:input|select|option|textarea|button|label)(?:$|[\s,>+~.:#[])/i;

const CARD_SAFE_PROPS = new Set([
  'background',
  'background-color',
  'background-image',
  'color',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-color',
  'border-width',
  'border-style',
  'border-radius',
  'box-shadow',
  'backdrop-filter',
  '-webkit-backdrop-filter',
  'font-family',
  'letter-spacing',
]);

const PROSE_SAFE_PROPS = new Set([
  'color',
  'background',
  'background-color',
  'background-image',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-color',
  'border-width',
  'border-style',
  'border-radius',
  'border-collapse',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'line-height',
  'letter-spacing',
  'text-decoration',
  'text-underline-offset',
  'padding',
  'padding-top',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'margin',
  'margin-top',
  'margin-bottom',
]);

function stripCssImportant(val: string): string {
  return val.replace(/\s*!important\s*$/i, '').trim();
}

function parseTopLevelCssRules(rawCss: string): {
  imports: string[];
  fontFaces: string[];
  rules: Array<{ selector: string; body: string }>;
} {
  const noComments = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const imports: string[] = [];
  const cleaned = noComments
    .replace(/@import[^;]*;/gi, (match) => {
      if (isSafeCssImportRule(match)) imports.push(match.trim());
      return '';
    })
    .replace(/@charset[^;]*;/gi, '')
    .replace(/@namespace[^;]*;/gi, '');

  const fontFaces: string[] = [];
  const rules: Array<{ selector: string; body: string }> = [];

  let i = 0;
  const len = cleaned.length;
  while (i < len) {
    const braceOpen = cleaned.indexOf('{', i);
    if (braceOpen < 0) break;
    const header = cleaned.slice(i, braceOpen).trim();

    let depth = 1;
    let cursor = braceOpen + 1;
    while (cursor < len && depth > 0) {
      if (cleaned[cursor] === '{') depth += 1;
      else if (cleaned[cursor] === '}') depth -= 1;
      cursor += 1;
    }
    if (depth !== 0) break;
    const body = cleaned.slice(braceOpen + 1, cursor - 1);
    i = cursor;

    if (!header) continue;
    const lower = header.toLowerCase();
    if (lower.startsWith('@font-face')) {
      const safeDecl = sanitizeDeclarations(body, true);
      if (safeDecl) fontFaces.push(`@font-face { ${safeDecl}; }`);
      continue;
    }
    if (lower.startsWith('@')) {
      // Skip @media / @supports PC responsive blocks to protect 400px mobile layout
      continue;
    }
    rules.push({ selector: header, body });
  }

  return { imports, fontFaces, rules };
}

function resolveCssVarsInValue(
  rawValue: string,
  varMap: Map<string, string>,
  depth = 0
): string {
  if (depth > 4 || !rawValue.includes('var(')) return rawValue;
  return rawValue.replace(/var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g, (full, varName, fallback) => {
    const resolved = varMap.get(varName);
    if (resolved) return resolveCssVarsInValue(resolved, varMap, depth + 1);
    if (fallback) return resolveCssVarsInValue(fallback.trim(), varMap, depth + 1);
    return full;
  });
}

function clampTypographyCssDecl(prop: string, rawVal: string): string | null {
  const withoutImportant = stripCssImportant(rawVal);
  if (!withoutImportant) return null;
  if (UNSAFE_ST_RUNTIME_VAR_RE.test(withoutImportant)) return null;
  if (/\bcalc\s*\(/i.test(withoutImportant)) return null;

  if (prop === 'font-size') {
    const clampMatch = withoutImportant.match(/clamp\(\s*([^,]+),[^,]+,\s*([^)]+)\)/i);
    if (clampMatch) {
      const maxPx = Number.parseFloat(clampMatch[2]);
      if (Number.isFinite(maxPx)) {
        const clamped = Math.max(12, Math.min(22, maxPx));
        return `${clamped}px`;
      }
    }
    const pxMatch = withoutImportant.match(/^(\d+(?:\.\d+)?)px$/i);
    if (pxMatch) {
      const n = Number.parseFloat(pxMatch[1]);
      if (n <= 1) return null; // Reject font-size: 0 hacks
      return `${Math.max(11, Math.min(22, Math.round(n * 10) / 10))}px`;
    }
    if (/^\d+(?:\.\d+)?(?:rem|em)$/i.test(withoutImportant)) {
      const n = Number.parseFloat(withoutImportant);
      if (n <= 0.1 || n > 1.8) return null;
      return withoutImportant;
    }
    return null;
  }

  if (prop === 'line-height') {
    const num = Number.parseFloat(withoutImportant);
    if (Number.isFinite(num) && !withoutImportant.endsWith('px')) {
      return String(Math.max(1.3, Math.min(2.0, num)));
    }
    return null;
  }

  if (prop === 'color' && /^transparent$/i.test(withoutImportant)) {
    return null;
  }

  if (prop === 'background-image' || prop === 'background') {
    if (/url\(/i.test(withoutImportant)) {
      // Drop pseudo/element image hacks; only preserve gradients or colors in distilled rules
      return null;
    }
  }

  if (prop === 'border-radius') {
    const px = Number.parseFloat(withoutImportant);
    if (Number.isFinite(px) && !withoutImportant.includes('var(')) {
      return `${Math.max(0, Math.min(24, Math.round(px)))}px`;
    }
  }

  return withoutImportant;
}

interface DistilledSillyTavernVisualResult {
  imports: string[];
  fontFaces: string[];
  safeRootVars: Map<string, string>;
  bgGradient: string;
  headerBg: string;
  headerTextColor: string;
  headerMutedColor: string;
  headerBorderBottom: string;
  inputBarBg: string;
  inputBarBorderTop: string;
  cardBorderColor: string;
  hasCardBorder: boolean;
  primaryFontFamily: string;
  accentHintColor: string;
  distilledRules: string[];
}

function distillSillyTavernCustomCss(
  rawCss: string,
  smartThemeVars: Map<string, string>
): DistilledSillyTavernVisualResult {
  const result: DistilledSillyTavernVisualResult = {
    imports: [],
    fontFaces: [],
    safeRootVars: new Map(smartThemeVars),
    bgGradient: '',
    headerBg: '',
    headerTextColor: '',
    headerMutedColor: '',
    headerBorderBottom: '',
    inputBarBg: '',
    inputBarBorderTop: '',
    cardBorderColor: '',
    hasCardBorder: false,
    primaryFontFamily: '',
    accentHintColor: '',
    distilledRules: [],
  };

  if (!rawCss.trim()) return result;

  const { imports, fontFaces, rules } = parseTopLevelCssRules(rawCss);
  result.imports = imports;
  result.fontFaces = fontFaces;

  // Pass 1: Collect safe :root CSS variables
  for (const rule of rules) {
    if (!/(?:^|,)\s*:root\s*(?:,|$)/i.test(rule.selector)) continue;
    for (const part of splitDeclarationsSafely(rule.body)) {
      const idx = part.indexOf(':');
      if (idx <= 0) continue;
      const prop = part.slice(0, idx).trim();
      const val = stripCssImportant(part.slice(idx + 1));
      if (!prop.startsWith('--') || !/^--[A-Za-z0-9_-]+$/.test(prop) || !val) continue;
      if (UNSAFE_ST_RUNTIME_VAR_RE.test(prop) || UNSAFE_ST_RUNTIME_VAR_RE.test(val)) continue;
      if (/\bcalc\s*\(/i.test(val)) continue;
      // Fix missing comma bug often seen in ST themes like `"Source Han Serif CN" serif`
      const cleanedVal = val.replace(/(["'])\s+(serif|sans-serif|monospace)\b/gi, '$1, $2');
      result.safeRootVars.set(prop, cleanedVal);
    }
  }

  // Extract useful accent & border hints from :root variables
  for (const [varName, rawVal] of result.safeRootVars.entries()) {
    const resolved = resolveCssVarsInValue(rawVal, result.safeRootVars);
    const parsed = parseCssColor(resolved);
    if (!result.accentHintColor && parsed && /--.*(?:blue|accent|primary|brand|link|theme-color-1)\b/i.test(varName)) {
      if (parsed.a >= 0.6) result.accentHintColor = formatHex(parsed);
    }
    if (!result.cardBorderColor && parsed && /--.*border\b/i.test(varName) && !/radius/i.test(varName)) {
      if (parsed.a >= 0.4) result.cardBorderColor = formatRgba(parsed);
    }
  }

  // Pass 2: Distill semantic cosmetic layers from rules
  const emittedRules: string[] = [];
  let explicitBodyFont = '';
  let bodyOrChatBg = '';

  for (const rule of rules) {
    const selectors = rule.selector
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const decls = splitDeclarationsSafely(rule.body)
      .map((part) => {
        const idx = part.indexOf(':');
        if (idx <= 0) return null;
        const prop = part.slice(0, idx).trim().toLowerCase();
        const val = part.slice(idx + 1).trim();
        return { prop, val };
      })
      .filter((d): d is { prop: string; val: string } => Boolean(d));

    if (decls.length === 0) continue;

    for (const sel of selectors) {
      if (!sel || sel === ':root' || sel === 'body' || sel === 'html') continue;
      if (PC_DRAWER_SELECTOR_RE.test(sel)) continue;
      if (/::before|::after|::selection|:has\(/i.test(sel)) continue;
      if (GENERIC_FORM_SELECTOR_RE.test(sel)) continue;

      // 1) Background gradients / solid canvas
      if (/^(?:#bg1|#bg2|#bg_custom|#background_image)$/i.test(sel)) {
        for (const d of decls) {
          if (d.prop === 'background' || d.prop === 'background-image' || d.prop === 'background-color') {
            const resolved = resolveCssVarsInValue(stripCssImportant(d.val), result.safeRootVars);
            if (/gradient\(/i.test(resolved) && !/url\(/i.test(resolved)) {
              result.bgGradient = resolved;
            } else if (!result.bgGradient && !/url\(/i.test(resolved) && !/transparent/i.test(resolved)) {
              const c = parseCssColor(resolved);
              if (c && c.a > 0.05) result.bgGradient = formatRgba(c);
            }
          }
        }
        continue;
      }

      if (/^#chat$/i.test(sel)) {
        for (const d of decls) {
          if (d.prop === 'background' || d.prop === 'background-color') {
            const resolved = resolveCssVarsInValue(stripCssImportant(d.val), result.safeRootVars);
            if (/gradient\(/i.test(resolved) && !/url\(/i.test(resolved)) {
              bodyOrChatBg = resolved;
            } else if (!/transparent|none/i.test(resolved) && !/url\(/i.test(resolved)) {
              const c = parseCssColor(resolved);
              if (c && c.a > 0.05) bodyOrChatBg = formatRgba(c);
            }
          }
        }
        continue;
      }

      // 2) Top bar cosmetic tint
      if (/^(?:#top-bar|#top-settings-holder|body\.no-blur\s+#top-bar)$/i.test(sel)) {
        for (const d of decls) {
          const resolved = resolveCssVarsInValue(stripCssImportant(d.val), result.safeRootVars);
          if ((d.prop === 'background' || d.prop === 'background-color') && !/url\(/i.test(resolved)) {
            if (!/transparent|none/i.test(resolved)) {
              result.headerBg = resolved;
            }
          }
          if (d.prop === 'border-bottom') {
            if (/^(?:0|none)$/i.test(resolved)) {
              result.headerBorderBottom = '';
            } else {
              result.headerBorderBottom = resolved;
            }
          }
        }
        continue;
      }

      // 3) Input bar cosmetic tint
      if (/^(?:#send_form|#form_sheld|body\.no-blur\s+#send_form)$/i.test(sel)) {
        for (const d of decls) {
          const resolved = resolveCssVarsInValue(stripCssImportant(d.val), result.safeRootVars);
          if ((d.prop === 'background' || d.prop === 'background-color') && !/url\(/i.test(resolved) && !/transparent/i.test(resolved)) {
            result.inputBarBg = resolved;
          }
          if (d.prop === 'border-top' || d.prop === 'border') {
            if (!/^(?:0|none)$/i.test(resolved)) {
              result.inputBarBorderTop = resolved;
            }
          }
        }
        continue;
      }

      // 4) Message card / bubble container styling (NO layout/padding/width/height!)
      const isUserCardSel =
        /^(?:div|\.mes)?\[is_user\s*=\s*["']?true["']?\]$/i.test(sel) ||
        /^\.mes\.user_mes$/i.test(sel) ||
        /^(?:div|\.mes)?\[is_user\s*=\s*["']?true["']?\]\s+(?:\.mes_block|\.mes_text)$/i.test(sel);
      const isAiCardSel =
        /^(?:div|\.mes)?\[is_user\s*=\s*["']?false["']?\]$/i.test(sel) ||
        /^\.mes\.bot_mes$/i.test(sel) ||
        /^(?:div|\.mes)?\[is_user\s*=\s*["']?false["']?\]\s+(?:\.mes_block|\.mes_text)$/i.test(sel);
      const isGenericCardSel = /^(?:\.mes|\.mes_block|\.mes_text)$/i.test(sel);

      if (isUserCardSel || isAiCardSel || isGenericCardSel) {
        const hasFullBorderInRule = decls.some(
          (d) => d.prop === 'border' && !/^(?:0|none)$/i.test(stripCssImportant(d.val))
        );
        const safeParts: string[] = [];

        for (const d of decls) {
          if (!CARD_SAFE_PROPS.has(d.prop)) continue;
          // If a theme stripped border-top solely to attach a ::before banner image, restore clean closed card border
          if (d.prop === 'border-top' && hasFullBorderInRule && /^(?:0|none)/i.test(stripCssImportant(d.val))) {
            continue;
          }
          const resolved = resolveCssVarsInValue(d.val, result.safeRootVars);
          const clamped = clampTypographyCssDecl(d.prop, resolved);
          if (!clamped) continue;

          if (d.prop === 'border' || d.prop === 'border-color') {
            if (!/none|0px/i.test(clamped)) {
              result.hasCardBorder = true;
              const borderHexMatch = clamped.match(/#[0-9a-f]{3,8}|rgba?\([^)]+\)/i);
              if (borderHexMatch && !result.cardBorderColor) {
                result.cardBorderColor = borderHexMatch[0];
              }
            }
          }
          if (d.prop === 'font-family' && !explicitBodyFont) {
            explicitBodyFont = clamped;
          }
          safeParts.push(`${d.prop}: ${clamped}`);
        }

        if (safeParts.length > 0) {
          const targetSel = isUserCardSel
            ? '.chat-bubble-user, .story-card-user'
            : isAiCardSel
              ? '.chat-bubble-char, .story-card-ai'
              : '.chat-bubble, .story-card';
          emittedRules.push(`${targetSel} { ${safeParts.join('; ')}; }`);
        }
        continue;
      }

      // 5) In-prose Markdown & Typography rules (h1..h4, p, li, a, strong, del, hr, table, th, td, blockquote, pre, code, .hljs*)
      const mappedProseSel = mapSafeProseSelector(sel);
      if (mappedProseSel) {
        const safeParts: string[] = [];
        for (const d of decls) {
          if (!PROSE_SAFE_PROPS.has(d.prop)) continue;
          const resolved = resolveCssVarsInValue(d.val, result.safeRootVars);
          const clamped = clampTypographyCssDecl(d.prop, resolved);
          if (!clamped) continue;
          if (d.prop === 'font-family' && !explicitBodyFont && /(?:^|\s)(?:p|li|\.chat-bubble|\.story-card)\b/i.test(mappedProseSel)) {
            explicitBodyFont = clamped;
          }
          safeParts.push(`${d.prop}: ${clamped}`);
        }
        if (safeParts.length > 0) {
          emittedRules.push(`${mappedProseSel} { ${safeParts.join('; ')}; }`);
        }
      }
    }
  }

  if (!result.bgGradient && bodyOrChatBg) {
    result.bgGradient = bodyOrChatBg;
  }

  // Compute crisp header foreground contrast when headerBg is specified
  if (result.headerBg) {
    const parsedHeader = parseCssColor(result.headerBg);
    if (parsedHeader) {
      const dark = isDarkColor(parsedHeader);
      result.headerTextColor = dark ? '#FFFFFF' : '#1F2937';
      result.headerMutedColor = dark ? 'rgba(255, 255, 255, 0.78)' : 'rgba(31, 41, 55, 0.68)';
    }
  }

  if (!explicitBodyFont) {
    const fontVar =
      result.safeRootVars.get('--pubmed-sans') ||
      result.safeRootVars.get('--nat-font-sans') ||
      result.safeRootVars.get('--font-sans');
    if (fontVar) explicitBodyFont = fontVar;
  }
  result.primaryFontFamily = explicitBodyFont;
  result.distilledRules = emittedRules;

  return result;
}

function mapSafeProseSelector(rawSel: string): string | null {
  const s = rawSel.trim();
  if (!s) return null;

  // Reject anything targeting drawers, buttons, avatars, timestamps, ch_name, swipes, pseudos
  if (/(?:avatar|ch_name|name_text|timestamp|mes_buttons|mes_edit|swipe|drawer|popup|select2|qr--)/i.test(s)) {
    return null;
  }

  // Reasoning / thinking collapsible blocks
  if (/^\.mes_reasoning_header$/i.test(s)) {
    return '.story-card details > summary, .chat-bubble details > summary';
  }
  if (/^\.mes_reasoning$/i.test(s)) {
    return '.story-card details, .chat-bubble details';
  }

  // Highlight.js & global code/blockquote blocks
  if (/^\.(?:hljs(?:-[a-z-]+)?|custom-mermaid)$/i.test(s)) {
    return `.story-card ${s}, .chat-bubble ${s}`;
  }
  if (/^(?:code|blockquote|pre)$/i.test(s)) {
    return `.story-card ${s}, .chat-bubble ${s}`;
  }

  // Explicit .mes_text <tag> / .markdown-body <tag> / .mes[is_user=...] .mes_text <tag>
  const proseTagMatch = s.match(
    /^(?:(?:\.mes(?:\[is_user\s*=\s*["']?(true|false)["']?\])?\s+)?(?:\.mes_text|\.markdown-body))(?:\s+(p|li|h[1-6]|a|strong|b|em|i|u|del|s|hr|table|th|td|tr|thead|tbody|blockquote|pre|code))?$/i
  );
  if (proseTagMatch) {
    const roleFlag = proseTagMatch[1]?.toLowerCase();
    const tag = proseTagMatch[2]?.toLowerCase() ?? '';
    const storyRoot =
      roleFlag === 'false' ? '.story-card-ai' : roleFlag === 'true' ? '.story-card-user' : '.story-card';
    const chatRoot =
      roleFlag === 'false' ? '.chat-bubble-char' : roleFlag === 'true' ? '.chat-bubble-user' : '.chat-bubble';
    if (!tag) {
      return `${storyRoot}, ${chatRoot}`;
    }
    return `${storyRoot} ${tag}, ${chatRoot} ${tag}`;
  }

  return null;
}

function buildDistilledChatAndStoryCss(distilled: DistilledSillyTavernVisualResult): string {
  const sections: string[] = [];

  if (distilled.imports.length > 0) {
    sections.push(distilled.imports.join('\n'));
  }
  if (distilled.fontFaces.length > 0) {
    sections.push(distilled.fontFaces.join('\n'));
  }

  if (distilled.safeRootVars.size > 0) {
    const varLines = Array.from(distilled.safeRootVars.entries())
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n');
    sections.push(`:root {\n${varLines}\n}`);
  }

  if (distilled.bgGradient) {
    sections.push(
      `.chat-message-list, .story-scroll-stage {\n  background: ${distilled.bgGradient};\n}`
    );
  }

  if (distilled.headerBg) {
    const borderCss = distilled.headerBorderBottom
      ? `\n  border-bottom: ${distilled.headerBorderBottom};`
      : '\n  border-bottom-color: transparent;';
    sections.push(`.chat-header, .story-header {\n  background: ${distilled.headerBg};${borderCss}\n}`);
    if (distilled.headerTextColor) {
      sections.push(
        `.chat-header > button:first-child, .chat-header h1, .story-header > button:first-child, .story-header h1 {\n  color: ${distilled.headerTextColor};\n}\n.chat-header p, .story-header p {\n  color: ${distilled.headerMutedColor || distilled.headerTextColor};\n}`
      );
    }
  }

  if (distilled.inputBarBg) {
    const borderCss = distilled.inputBarBorderTop
      ? `\n  border-top: ${distilled.inputBarBorderTop};`
      : '';
    sections.push(`.chat-input-bar, .story-input-bar {\n  background: ${distilled.inputBarBg};${borderCss}\n}`);
  }

  if (distilled.primaryFontFamily) {
    sections.push(
      `.chat-bubble, .story-card {\n  font-family: ${distilled.primaryFontFamily};\n}`
    );
  }

  if (distilled.distilledRules.length > 0) {
    sections.push(distilled.distilledRules.join('\n'));
  }

  return sections.join('\n\n');
}

export function mapMufySelectorsForStory(rawCss: string): string {
  if (!rawCss.trim()) return '';
  return rawCss
    .replace(/#mufy_background_image\b/g, '.story-backdrop-img')
    .replace(/#mufy_background_overlay\b/g, '.story-backdrop-overlay')
    .replace(/#mufy_chat_header\b/g, '.story-header')
    .replace(/#mufy_chat_input_container\b/g, '.story-input-bar')
    .replace(/#mufy_author_note\b/g, '.story-statusbar-drawer')
    .replace(/\.mufy_ai_message_bubble\b/g, '.story-card-ai')
    .replace(/\.mufy_user_message_bubble\b/g, '.story-card-user')
    .replace(/\.mufy_message_bubble\b/g, '.story-card');
}

export function mapSillyTavernSelectorsForGlobal(rawCss: string): string {
  const normalized = unwrapCssInput(rawCss);
  if (!normalized) return '';
  if (!RAW_ST_CSS_DETECTOR_RE.test(normalized) && !/[.#]mufy_/i.test(normalized) && !PC_DRAWER_SELECTOR_RE.test(normalized)) {
    return normalized;
  }
  // Map common SillyTavern / Mufy global selectors onto mini-phone equivalents and tag PC-only drawer selectors for skipping
  return normalized
    .replace(
      /(?:#left-nav-panel|#right-nav-panel|#WorldInfo|#rm_extensions_block|#extensions_settings|#rm_api_block|#user-settings-block|#ai-config-button|#drawer-content|#movingDivs|#expression-holder|#character_popup|#shadow_popup|#dialogue_popup|#select_chat_popup|#world_popup|#Backgrounds|#HotSwapWrapper|#completion_prompt_manager|#openai_settings|#qr--[^,\s{]*|\.drawer-content|\.drawer-icon|\.online_status|\.select2[^,\s{]*|\.standoutHeader|\.inline-drawer-header|\.popup[^,\s{]*|\.range-block|\.character_select|\.bogus_folder_select|\.avatar-container|\.bg_example|\.swipe_left|\.swipeRightBlock|\.swipes-counter|\.mesAvatarWrapper|\.mesIDDisplay|\.mes_timer|\.tokenCounterDisplay|\.mes_ghost|\.mes_buttons|\.mes_edit_buttons|\.extraMesButtons)\b/gi,
      '__mp_pc_ignored__'
    )
    .replace(/(?:#bg1|#bg2|#bg_custom|#background_image|#sheld|#mufy_background_image)\b/gi, '#mini-phone-shell')
    .replace(/#mufy_background_overlay\b/gi, '.phone-wallpaper-layer')
    .replace(/#chat\b/gi, '.phone-main-viewport, .chat-message-list, .story-scroll-stage')
    .replace(/(?:#top-bar|#top-settings-holder|#mufy_chat_header)\b/gi, '.phone-status-bar, .chat-header, .story-header')
    .replace(/(?:#send_form|#form_sheld|#mufy_chat_input_container)\b/gi, '.phone-bottom-nav, .chat-input-bar, .story-input-bar')
    .replace(/\.menu_button\b/gi, 'button')
    .replace(/(?:div|\.mes)?\[is_user\s*=\s*["']?true["']?\]|\.mes\.user_mes|\.mufy_user_message_bubble\b/gi, '.chat-bubble-user, .story-card-user')
    .replace(/(?:div|\.mes)?\[is_user\s*=\s*["']?false["']?\]|\.mes\.bot_mes|\.mufy_ai_message_bubble\b/gi, '.chat-bubble-char, .story-card-ai')
    .replace(/(?:\.mes_block|\.mes|\.mufy_message_bubble)\b/gi, '.chat-bubble, .story-card');
}

export function scopeStoryMufyCss(
  rawCss: string,
  scopeSelectorRoot = '#story-room-stage'
): string {
  if (!rawCss.trim()) return '';
  let normalized = mapMufySelectorsForStory(rawCss);
  if (RAW_ST_CSS_DETECTOR_RE.test(normalized)) {
    const distilled = distillSillyTavernCustomCss(normalized, new Map());
    normalized = buildDistilledChatAndStoryCss(distilled);
  }
  return scopeCssStrictly(normalized, scopeSelectorRoot, { allowSafeUrls: true });
}

export function scopeChatCss(
  rawCss: string,
  scopeSelectorRoot = '#chat-room-stage'
): string {
  if (!rawCss.trim()) return '';
  let normalized = rawCss;
  if (RAW_ST_CSS_DETECTOR_RE.test(normalized)) {
    const distilled = distillSillyTavernCustomCss(normalized, new Map());
    normalized = buildDistilledChatAndStoryCss(distilled);
  }
  return scopeCssStrictly(normalized, scopeSelectorRoot, { allowSafeUrls: true });
}

// ==========================================
// SillyTavern 主题 JSON 解析与色彩混合引擎（参考 rikkahub-sillytavern-android）
// ==========================================

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function parseCssColor(input?: string): RgbaColor | null {
  if (!input || typeof input !== 'string') return null;
  const s = input.trim();
  if (!s) return null;

  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = Number.parseInt(hex[0] + hex[0], 16);
      const g = Number.parseInt(hex[1] + hex[1], 16);
      const b = Number.parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? Number.parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b, a].some((v) => Number.isNaN(v))) return null;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b, a].some((v) => Number.isNaN(v))) return null;
      return { r, g, b, a };
    }
    return null;
  }

  const rgbaMatch = s.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?%?))?\s*\)$/i
  );
  if (rgbaMatch) {
    const r = clampByte(Number(rgbaMatch[1]));
    const g = clampByte(Number(rgbaMatch[2]));
    const b = clampByte(Number(rgbaMatch[3]));
    let a = 1;
    if (rgbaMatch[4] !== undefined) {
      a = rgbaMatch[4].endsWith('%')
        ? Math.max(0, Math.min(1, Number.parseFloat(rgbaMatch[4]) / 100))
        : Math.max(0, Math.min(1, Number.parseFloat(rgbaMatch[4])));
    }
    if ([r, g, b, a].some((v) => Number.isNaN(v))) return null;
    return { r, g, b, a };
  }

  return null;
}

function formatRgba(c: RgbaColor): string {
  const alpha = Math.round(Math.max(0, Math.min(1, c.a)) * 1000) / 1000;
  if (alpha >= 0.999) return formatHex(c);
  return `rgba(${clampByte(c.r)}, ${clampByte(c.g)}, ${clampByte(c.b)}, ${alpha})`;
}

function formatHex(c: RgbaColor): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

function sourceOverBlend(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const fa = Math.max(0, Math.min(1, fg.a));
  const ba = Math.max(0, Math.min(1, bg.a));
  const outA = fa + ba * (1 - fa);
  if (outA <= 0.0001) return { r: 0, g: 0, b: 0, a: 0 };
  const r = (fg.r * fa + bg.r * ba * (1 - fa)) / outA;
  const g = (fg.g * fa + bg.g * ba * (1 - fa)) / outA;
  const b = (fg.b * fa + bg.b * ba * (1 - fa)) / outA;
  return { r: clampByte(r), g: clampByte(g), b: clampByte(b), a: outA };
}

function mixColors(a: RgbaColor, b: RgbaColor, t: number): RgbaColor {
  const ratio = Math.max(0, Math.min(1, t));
  return {
    r: clampByte(a.r * (1 - ratio) + b.r * ratio),
    g: clampByte(a.g * (1 - ratio) + b.g * ratio),
    b: clampByte(a.b * (1 - ratio) + b.b * ratio),
    a: a.a * (1 - ratio) + b.a * ratio,
  };
}

function getRelativeLuminance(c: RgbaColor): number {
  const conv = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * conv(c.r) + 0.7152 * conv(c.g) + 0.0722 * conv(c.b);
}

function isDarkColor(c: RgbaColor): boolean {
  return getRelativeLuminance(c) < 0.42;
}

function isLikelyNonImageMediaUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (/\.(?:woff2?|ttf|otf|eot|css|js|json|mp3|wav|ogg)(?:[?#]|$)/i.test(lower)) {
    return true;
  }
  if (/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(lower)) {
    return true;
  }
  return false;
}

function classifySelectorMediaLabel(selector: string): string {
  if (/^(?:#bg1|#bg2|#bg_custom|\.bg_custom|#background_image|body|html|#chat)\b/i.test(selector)) {
    return '全局背景图';
  }
  if (/\.mes|message/i.test(selector)) {
    return '消息卡片装饰图';
  }
  if (/\.ch_name|avatar|portrait/i.test(selector)) {
    return '头像/角色栏装饰';
  }
  if (/top-bar|top-settings|send_form|form_sheld/i.test(selector)) {
    return '顶底栏装饰图';
  }
  return '主题附图素材';
}

export function extractAllSillyTavernMediaAssets(
  css: string,
  rawObj?: Record<string, unknown>
): ExtractedThemeMediaItem[] {
  const found: ExtractedThemeMediaItem[] = [];
  const seen = new Set<string>();

  const pushCandidate = (rawUrl: string, sourceLabel: string) => {
    const cleaned = rawUrl.trim().replace(/^['"]|['"]$/g, '');
    if (!cleaned || seen.has(cleaned)) return;
    if (!isSafeMediaUrl(cleaned) || isLikelyNonImageMediaUrl(cleaned)) return;
    seen.add(cleaned);
    found.push({ url: cleaned, sourceLabel });
  };

  if (rawObj) {
    const directCandidates: Array<[unknown, string]> = [
      [rawObj.bg_custom, '酒馆自定义壁纸'],
      [rawObj.background, '酒馆背景图'],
      [rawObj.wallpaper, '酒馆壁纸字段'],
      [rawObj.bg_url, '酒馆背景链接'],
    ];
    for (const [val, label] of directCandidates) {
      if (typeof val === 'string') {
        pushCandidate(val, label);
      }
    }
  }

  if (css && css.trim()) {
    const { rules } = parseTopLevelCssRules(css);
    for (const rule of rules) {
      const label = classifySelectorMediaLabel(rule.selector);
      const urlMatches = Array.from(rule.body.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi));
      for (const um of urlMatches) {
        pushCandidate(um[2] ?? '', label);
      }
    }

    // Fallback scan across raw CSS (skipping @font-face blocks) in case any url() appeared inside @media or nested syntax
    const cssWithoutFonts = css.replace(/@font-face\s*\{[^}]*\}/gi, '');
    const allMatches = Array.from(cssWithoutFonts.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi));
    for (const m of allMatches) {
      pushCandidate(m[2] ?? '', '主题附图素材');
    }
  }

  return found;
}

export function extractMediaAssetsFromThemePreset(
  theme?: {
    wallpaperUrl?: string;
    css?: string;
    extractedMedia?: ExtractedThemeMediaItem[];
    visual?: { wallpaperUrl?: string };
  } | null
): ExtractedThemeMediaItem[] {
  if (!theme) return [];
  const out: ExtractedThemeMediaItem[] = [];
  const seen = new Set<string>();

  const add = (url?: string, sourceLabel = '主题素材') => {
    const clean = url?.trim() ?? '';
    if (!clean || seen.has(clean) || !isSafeMediaUrl(clean) || isLikelyNonImageMediaUrl(clean)) return;
    seen.add(clean);
    out.push({ url: clean, sourceLabel });
  };

  if (Array.isArray(theme.extractedMedia)) {
    for (const item of theme.extractedMedia) {
      add(item.url, item.sourceLabel);
    }
  }
  add(theme.wallpaperUrl, '当前桌面壁纸');
  add(theme.visual?.wallpaperUrl, '当前聊天壁纸');
  if (theme.css) {
    for (const item of extractAllSillyTavernMediaAssets(theme.css)) {
      add(item.url, item.sourceLabel);
    }
  }
  return out;
}

function extractBgUrlFromCustomCss(css: string, rawObj?: Record<string, unknown>): string {
  if (rawObj) {
    const directCandidates = [rawObj.bg_custom, rawObj.background, rawObj.wallpaper, rawObj.bg_url];
    for (const c of directCandidates) {
      if (typeof c === 'string' && isSafeMediaUrl(c)) return c.trim();
    }
  }
  if (!css) return '';
  // Only inspect explicit background containers (#bg1/#bg2/#bg_custom/body/html/#chat), never .mes::before banners
  const bgBlocks = Array.from(
    css.matchAll(/(?:^|[}\s,])(?:#bg1|#bg2|#bg_custom|\.bg_custom|#background_image|body|html|#chat)\b[^{]*\{([^}]*)\}/gi)
  );
  for (const m of bgBlocks) {
    const block = m[1] ?? '';
    const urlMatches = Array.from(block.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi));
    for (const um of urlMatches) {
      const candidate = (um[2] ?? '').trim();
      if (isSafeMediaUrl(candidate)) return candidate;
    }
  }
  return '';
}

function extractBorderRadiusFromCustomCss(css: string, jsonRadius?: unknown): number {
  if (typeof jsonRadius === 'number' && Number.isFinite(jsonRadius)) {
    return Math.max(0, Math.min(24, Math.round(jsonRadius)));
  }
  if (typeof jsonRadius === 'string') {
    const parsed = Number.parseFloat(jsonRadius);
    if (Number.isFinite(parsed)) return Math.max(0, Math.min(24, Math.round(parsed)));
  }
  if (css) {
    // Prefer explicit message card border-radius (supports `0` as well as `16px`)
    const roleCardMatches = Array.from(
      css.matchAll(/(?:\.mes\[is_user\s*=\s*["']?(?:false|true)["']?\]|\.mes_block|\.mes|\.mes_text)\s*\{[^}]*border-radius\s*:\s*(\d+(?:\.\d+)?)(?:px)?\b/gi)
    );
    if (roleCardMatches.length > 0) {
      const last = roleCardMatches[roleCardMatches.length - 1];
      const val = Number.parseFloat(last[1]);
      if (Number.isFinite(val)) return Math.max(0, Math.min(24, Math.round(val)));
    }
    const rootVarMatch = css.match(/--(?:box-border-radius|mes-border-radius)\s*:\s*(\d+(?:\.\d+)?)(?:px)?\b/i);
    if (rootVarMatch) {
      const val = Number.parseFloat(rootVarMatch[1]);
      if (Number.isFinite(val)) return Math.max(0, Math.min(24, Math.round(val)));
    }
  }
  return 18;
}

export function detectSillyTavernThemeJson(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.kind === 'mini_phone_global_theme' || obj.kind === 'mini_phone_chat_skin') {
    return false;
  }
  const stKeys = [
    'blur_tint_color',
    'chat_tint_color',
    'user_mes_blur_tint_color',
    'bot_mes_blur_tint_color',
    'main_text_color',
    'italics_text_color',
    'quote_text_color',
    'shadow_color',
    'custom_css',
  ];
  return stKeys.some((k) => k in obj);
}

export interface SillyTavernConvertedThemes {
  globalTheme: GlobalThemePreset;
  chatTheme: ChatThemePreset;
}

export function convertSillyTavernThemeToPresets(
  rawObj: Record<string, unknown>,
  idFactory: (prefix: 'gtheme' | 'ctheme') => string
): SillyTavernConvertedThemes {
  const themeName = String(rawObj.name || '酒馆导入主题').trim() || '酒馆导入主题';
  const mainTextRaw = parseCssColor(String(rawObj.main_text_color || '')) ?? { r: 225, g: 229, b: 235, a: 1 };
  const italicsRaw = parseCssColor(String(rawObj.italics_text_color || '')) ?? mixColors(mainTextRaw, { r: 150, g: 162, b: 178, a: 1 }, 0.35);
  const quoteRaw = parseCssColor(String(rawObj.quote_text_color || '')) ?? mainTextRaw;
  const underlineRaw = parseCssColor(String(rawObj.underline_text_color || '')) ?? quoteRaw;
  const shadowRaw = parseCssColor(String(rawObj.shadow_color || '')) ?? { r: 0, g: 0, b: 0, a: 0.4 };
  const jsonBorderRaw = parseCssColor(String(rawObj.border_color || ''));

  const blurTintRaw = parseCssColor(String(rawObj.blur_tint_color || '')) ?? { r: 28, g: 31, b: 39, a: 0.85 };
  const chatTintRaw = parseCssColor(String(rawObj.chat_tint_color || '')) ?? { r: 34, g: 38, b: 48, a: 0.78 };
  const userTintRaw = parseCssColor(String(rawObj.user_mes_blur_tint_color || '')) ?? { r: 66, g: 82, b: 108, a: 0.82 };
  const botTintRaw = parseCssColor(String(rawObj.bot_mes_blur_tint_color || '')) ?? { r: 42, g: 46, b: 58, a: 0.82 };

  // Infer canvas darkness from main_text_color and blur_tint_color
  const canvasIsDark = !isDarkColor(mainTextRaw) || isDarkColor(blurTintRaw);
  const opaqueFallback: RgbaColor = canvasIsDark
    ? { r: 20, g: 23, b: 30, a: 1 }
    : { r: 247, g: 245, b: 240, a: 1 };

  const baseOpaque = sourceOverBlend(blurTintRaw, opaqueFallback);
  const chatSurfaceOpaque = sourceOverBlend(chatTintRaw, baseOpaque);
  const userBubbleComposited = sourceOverBlend(userTintRaw, chatSurfaceOpaque);
  const botBubbleComposited = sourceOverBlend(botTintRaw, chatSurfaceOpaque);

  const customCssRaw = typeof rawObj.custom_css === 'string' ? rawObj.custom_css : '';
  const extractedBgUrl = extractBgUrlFromCustomCss(customCssRaw, rawObj);
  const bubbleRadius = extractBorderRadiusFromCustomCss(customCssRaw, rawObj.border_radius);
  const blurStrengthRaw = Number(rawObj.blur_strength ?? rawObj.blur_effect ?? 0);
  const wallpaperBlur = Number.isFinite(blurStrengthRaw)
    ? Math.max(0, Math.min(18, Math.round(blurStrengthRaw / 2)))
    : 0;
  const isFlatChatDisplay =
    rawObj.chat_display === 1 || rawObj.chat_display === '1' || rawObj.chat_display === 'document';
  const glassBlurPx = Math.max(
    6,
    Math.min(18, Number.isFinite(blurStrengthRaw) && blurStrengthRaw > 0 ? Math.round(blurStrengthRaw) : 10)
  );
  const needsGlassFx =
    userTintRaw.a < 0.98 ||
    botTintRaw.a < 0.98 ||
    blurTintRaw.a < 0.98 ||
    chatTintRaw.a < 0.98 ||
    blurStrengthRaw > 0;

  const smartThemeVarsMap = new Map<string, string>([
    ['--SmartThemeBodyColor', formatHex(mainTextRaw)],
    ['--SmartThemeEmColor', formatHex(italicsRaw)],
    ['--SmartThemeQuoteColor', formatHex(quoteRaw)],
    ['--SmartThemeUnderlineColor', formatHex(underlineRaw)],
    ['--SmartThemeBorderColor', jsonBorderRaw ? formatRgba(jsonBorderRaw) : formatRgba(mixColors(chatSurfaceOpaque, mainTextRaw, 0.14))],
    ['--SmartThemeBlurTintColor', formatRgba(blurTintRaw)],
    ['--SmartThemeChatTintColor', formatRgba(chatTintRaw)],
    ['--SmartThemeUserMesBlurTintColor', formatRgba(userTintRaw)],
    ['--SmartThemeBotMesBlurTintColor', formatRgba(botTintRaw)],
    ['--SmartThemeShadowColor', formatRgba(shadowRaw)],
  ]);

  const distilled = distillSillyTavernCustomCss(customCssRaw, smartThemeVarsMap);
  const distilledCoreCss = buildDistilledChatAndStoryCss(distilled);

  const glassAtmosphereParts: string[] = [];
  if (needsGlassFx) {
    glassAtmosphereParts.push(`.chat-bubble, .story-card {
  backdrop-filter: blur(${glassBlurPx}px);
  -webkit-backdrop-filter: blur(${glassBlurPx}px);
  box-shadow: 0 4px 16px ${formatRgba({ ...shadowRaw, a: Math.min(0.28, Math.max(0.08, shadowRaw.a * 0.45)) })};
}`);
    if (!distilled.headerBg) {
      glassAtmosphereParts.push(`.chat-header, .story-header {
  background: ${formatRgba(blurTintRaw)};
  backdrop-filter: blur(${glassBlurPx}px);
  -webkit-backdrop-filter: blur(${glassBlurPx}px);
}`);
    }
    if (!distilled.inputBarBg) {
      glassAtmosphereParts.push(`.chat-input-bar, .story-input-bar {
  background: ${formatRgba(blurTintRaw)};
  backdrop-filter: blur(${glassBlurPx}px);
  -webkit-backdrop-filter: blur(${glassBlurPx}px);
}`);
    }
  }

  const combinedChatCss = [distilledCoreCss, ...glassAtmosphereParts]
    .filter((s) => s.trim().length > 0)
    .join('\n\n');

  // Derive coherent ThemePaletteTokens for Global Theme (NO raw custom_css injected into phone shell)
  const inkColor = formatHex(mainTextRaw);
  const inkMutedColor = formatHex(mixColors(mainTextRaw, chatSurfaceOpaque, 0.36));

  // If distilled gradient contains a subtle canvas hex (e.g. PubMed #edf2f8), tint outer/bg harmoniously
  const gradientColorMatch = distilled.bgGradient.match(/#[0-9a-f]{3,8}|rgba?\([^)]+\)/i);
  const gradientTintRgba = gradientColorMatch ? parseCssColor(gradientColorMatch[0]) : null;
  const effectiveBgBase =
    gradientTintRgba && gradientTintRgba.a >= 0.6 && isDarkColor(gradientTintRgba) === canvasIsDark
      ? mixColors(baseOpaque, gradientTintRgba, 0.55)
      : baseOpaque;

  const bgHex = formatHex(effectiveBgBase);
  const surfaceHex = formatHex(chatSurfaceOpaque);
  const outerHex = formatHex(
    mixColors(
      effectiveBgBase,
      canvasIsDark ? { r: 10, g: 12, b: 16, a: 1 } : { r: 225, g: 228, b: 235, a: 1 },
      0.35
    )
  );
  const surfaceSoftHex = formatHex(mixColors(effectiveBgBase, botBubbleComposited, 0.5));
  const surfaceMutedHex = formatHex(mixColors(effectiveBgBase, botBubbleComposited, 0.65));

  const parsedCardBorder = parseCssColor(distilled.cardBorderColor) ?? jsonBorderRaw;
  const borderRgba =
    parsedCardBorder && parsedCardBorder.a >= 0.45
      ? parsedCardBorder
      : mixColors(chatSurfaceOpaque, mainTextRaw, canvasIsDark ? 0.18 : 0.14);
  const borderHex = formatHex(borderRgba);

  const cssAccentRaw = distilled.accentHintColor ? parseCssColor(distilled.accentHintColor) : null;
  const quoteDist =
    Math.abs(quoteRaw.r - chatSurfaceOpaque.r) +
    Math.abs(quoteRaw.g - chatSurfaceOpaque.g) +
    Math.abs(quoteRaw.b - chatSurfaceOpaque.b);
  const accentSource = cssAccentRaw ?? (quoteDist > 75 ? quoteRaw : userBubbleComposited);
  const accentHex = formatHex(accentSource);
  const accentDeepHex = formatHex(
    mixColors(accentSource, canvasIsDark ? { r: 255, g: 255, b: 255, a: 1 } : { r: 0, g: 0, b: 0, a: 1 }, 0.25)
  );
  const onAccentHex = isDarkColor(accentSource) ? '#F9F7F2' : '#1E242B';

  const palette: ThemePaletteTokens = {
    outer: outerHex,
    bg: bgHex,
    surface: surfaceHex,
    surfaceSoft: surfaceSoftHex,
    surfaceMuted: surfaceMutedHex,
    tint: formatHex(mixColors(chatSurfaceOpaque, accentSource, 0.14)),
    tintHover: formatHex(mixColors(chatSurfaceOpaque, accentSource, 0.22)),
    border: borderHex,
    accent: accentHex,
    accentDeep: accentDeepHex,
    accentBorder: formatHex(mixColors(accentSource, borderRgba, 0.45)),
    ink: inkColor,
    inkMuted: inkMutedColor,
    onAccent: onAccentHex,
  };

  // Preserve semi-translucent rgba glassmorphism even if wallpaper is applied globally or later
  const userBubbleBgStr =
    userTintRaw.a < 0.98 ? formatRgba(userTintRaw) : formatHex(userBubbleComposited);
  const charBubbleBgStr =
    botTintRaw.a < 0.98 ? formatRgba(botTintRaw) : formatHex(botBubbleComposited);
  const userBubbleTextHex =
    Math.abs(getRelativeLuminance(mainTextRaw) - getRelativeLuminance(userBubbleComposited)) >= 0.22
      ? inkColor
      : isDarkColor(userBubbleComposited)
        ? '#F4F6F9'
        : '#1E2630';
  const charBubbleTextHex =
    Math.abs(getRelativeLuminance(mainTextRaw) - getRelativeLuminance(botBubbleComposited)) >= 0.22
      ? inkColor
      : isDarkColor(botBubbleComposited)
        ? '#F4F6F9'
        : '#1E2630';

  const now = Date.now();
  const extractedMedia = extractAllSillyTavernMediaAssets(customCssRaw, rawObj);
  const safeDesktopGradient = isSafeCssGradient(distilled.bgGradient) ? distilled.bgGradient : '';
  const noShadows = Boolean(rawObj.noShadows || rawObj.no_shadows);
  const syncedIconRadius = Math.max(0, Math.min(22, bubbleRadius));
  const syncedIconBorderColor = distilled.cardBorderColor || borderHex;
  const syncedIconBgColor =
    userTintRaw.a < 0.98 || botTintRaw.a < 0.98 || distilled.hasCardBorder
      ? (botTintRaw.a < 0.98 ? formatRgba(botTintRaw) : formatHex(botBubbleComposited))
      : '';
  const syncedIconShadowCss = noShadows
    ? 'none'
    : shadowRaw.a > 0.02
      ? `0 6px 16px ${formatRgba({ ...shadowRaw, a: Math.min(0.28, Math.max(0.08, shadowRaw.a * 0.45)) })}`
      : '';

  const globalTheme: GlobalThemePreset = {
    id: idFactory('gtheme'),
    name: `${themeName}（酒馆全局）`,
    description: '由 SillyTavern 主题安全同步的全局色板、渐变背景、图标框质感与壁纸（防变形）',
    wallpaperUrl: extractedBgUrl,
    css: '',
    palette,
    visual: {
      wallpaperBlur,
      wallpaperOpacity: 85,
      wallpaperMaskOpacity: canvasIsDark ? 24 : 14,
      iconStyle: needsGlassFx ? 'glass' : distilled.hasCardBorder ? 'outline' : 'solid',
      backgroundGradient: safeDesktopGradient,
      iconRadius: syncedIconRadius,
      iconBorderColor: syncedIconBorderColor,
      iconBgColor: syncedIconBgColor,
      iconShadowCss: syncedIconShadowCss,
    },
    extractedMedia,
    updatedAt: now,
  };

  const resolvedBubbleStyle: ChatBubbleLayoutStyle = distilled.hasCardBorder
    ? 'card_note'
    : isFlatChatDisplay
      ? 'flat_stream'
      : 'im_bubble';

  const chatTheme: ChatThemePreset = {
    id: idFactory('ctheme'),
    name: `${themeName}（酒馆皮肤）`,
    description: '提炼自酒馆主题的色板、字体、卡片质感、背景渐变与正文排版样式',
    css: combinedChatCss,
    visual: {
      bubbleStyle: resolvedBubbleStyle,
      bubbleRadius,
      wallpaperUrl: extractedBgUrl,
      wallpaperBlur,
      wallpaperOpacity: 82,
      userBubbleBg: userBubbleBgStr,
      userBubbleText: userBubbleTextHex,
      charBubbleBg: charBubbleBgStr,
      charBubbleText: charBubbleTextHex,
      quoteTextColor: formatHex(quoteRaw),
      italicsTextColor: formatHex(italicsRaw),
      underlineTextColor: formatHex(underlineRaw),
      borderColor: borderHex,
      fontFamily: distilled.primaryFontFamily,
    },
    extractedMedia,
    updatedAt: now,
  };

  return { globalTheme, chatTheme };
}

function escapeWidgetText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeWidgetScriptData(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function buildDesktopWidgetSandboxHtml(params: {
  widget: CustomWidgetTemplate;
  palette: ThemePaletteTokens;
  scopeId: string;
}): string {
  const { widget, palette, scopeId } = params;
  const titleText = escapeWidgetText(widget.title || widget.name || '');
  const subtitleText = escapeWidgetText(widget.subtitle || '');
  const rawImage = widget.imageUrl?.trim() || '';
  const safeImageAttr = rawImage && isSafeMediaUrl(rawImage) ? escapeWidgetText(rawImage) : '';

  const rawHtml = unwrapHtmlInput(widget.html || '');
  const hydratedHtml = rawHtml
    .replace(/\{\{\s*title\s*\}\}/g, titleText)
    .replace(/\{\{\s*subtitle\s*\}\}/g, subtitleText)
    .replace(/\{\{\s*image\s*\}\}/g, safeImageAttr);

  const rawCss = unwrapCssInput(widget.css || '');
  const autoScale = widget.autoScale !== false;

  const baseHeadCss = `
<style id="__mp_widget_base_style">
:root {
  --theme-outer: ${palette.outer};
  --theme-bg: ${palette.bg};
  --theme-surface: ${palette.surface};
  --theme-surface-soft: ${palette.surfaceSoft};
  --theme-surface-muted: ${palette.surfaceMuted};
  --theme-tint: ${palette.tint};
  --theme-tint-hover: ${palette.tintHover};
  --theme-border: ${palette.border};
  --theme-accent: ${palette.accent};
  --theme-accent-deep: ${palette.accentDeep};
  --theme-accent-border: ${palette.accentBorder};
  --theme-ink: ${palette.ink};
  --theme-ink-muted: ${palette.inkMuted};
  --theme-on-accent: ${palette.onAccent};
}
*, *::before, *::after {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: transparent;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  touch-action: manipulation;
  user-select: none;
}
#__mp_widget_stage {
  position: relative;
  width: 100%;
  height: 100%;
}
#__mp_widget_bg_photo {
  pointer-events: none;
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.35;
  z-index: 0;
}
</style>`;

  const userCssBlock = rawCss
    ? `<style id="__mp_widget_user_style">\n${rawCss.replace(/<\/style/gi, '<\\/style')}\n</style>`
    : '';

  const bgImgBlock =
    safeImageAttr && !rawHtml.includes('{{image}}')
      ? `<img id="__mp_widget_bg_photo" src="${safeImageAttr}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none'" />`
      : '';

  const runtimeScript = `
<script>
(function() {
  var SCOPE_ID = ${escapeWidgetScriptData(scopeId)};
  var AUTO_SCALE = ${autoScale ? 'true' : 'false'};

  function getScaleTarget() {
    return document.getElementById('__mp_widget_stage') || document.body;
  }

  function applyAutoFit() {
    if (!AUTO_SCALE) return;
    var target = getScaleTarget();
    if (!target) return;
    target.style.transform = '';
    target.style.transformOrigin = '';
    target.style.width = '100%';
    target.style.height = '100%';

    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    if (vw <= 0 || vh <= 0) return;

    var sw = Math.max(vw, target.scrollWidth, document.documentElement.scrollWidth);
    var sh = Math.max(vh, target.scrollHeight, document.documentElement.scrollHeight);

    if (sw <= vw + 2 && sh <= vh + 2) return;

    var scale = Math.max(0.28, Math.min(1, vw / sw, vh / sh));
    scale = Math.round(scale * 1000) / 1000;
    target.style.width = sw + 'px';
    target.style.height = sh + 'px';
    target.style.transformOrigin = 'top left';
    target.style.transform = 'scale(' + scale + ')';
  }

  window.addEventListener('DOMContentLoaded', function() {
    requestAnimationFrame(applyAutoFit);
    setTimeout(applyAutoFit, 120);
  });
  window.addEventListener('load', function() {
    requestAnimationFrame(applyAutoFit);
  });
  window.addEventListener('resize', function() {
    requestAnimationFrame(applyAutoFit);
  });

  // Gesture bridge: preserve normal clicks inside widget, forward long-press (edit mode) and horizontal swipe (page switch)
  var pressTimer = null;
  var startX = 0;
  var startY = 0;
  var tracking = false;

  function clearPress() {
    if (pressTimer !== null) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
  }

  document.addEventListener('pointerdown', function(e) {
    if (e.button && e.button !== 0) return;
    startX = e.clientX;
    startY = e.clientY;
    tracking = true;
    clearPress();
    pressTimer = setTimeout(function() {
      pressTimer = null;
      try {
        window.parent.postMessage({ __widgetBridge: true, scopeId: SCOPE_ID, type: 'longpress' }, '*');
      } catch (_) {}
    }, 460);
  }, { passive: true });

  document.addEventListener('pointermove', function(e) {
    if (!tracking) return;
    if (Math.abs(e.clientX - startX) > 8 || Math.abs(e.clientY - startY) > 8) {
      clearPress();
    }
  }, { passive: true });

  document.addEventListener('pointerup', function(e) {
    clearPress();
    if (!tracking) return;
    tracking = false;
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;
    if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.45) {
      try {
        window.parent.postMessage({ __widgetBridge: true, scopeId: SCOPE_ID, type: 'swipe', deltaX: dx }, '*');
      } catch (_) {}
    }
  }, { passive: true });

  document.addEventListener('pointercancel', function() {
    clearPress();
    tracking = false;
  }, { passive: true });
})();
<\/script>`;

  const isFullHtmlDoc = /<!doctype\s+html>/i.test(hydratedHtml) || /<html[\s>]/i.test(hydratedHtml);

  if (isFullHtmlDoc) {
    let doc = hydratedHtml;
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, `${baseHeadCss}\n</head>`);
    } else if (/<body[\s>]/i.test(doc)) {
      doc = doc.replace(/<body([\s>])/i, `<head>${baseHeadCss}</head><body$1`);
    } else {
      doc = `<head>${baseHeadCss}</head>${doc}`;
    }

    if (bgImgBlock && /<body[^>]*>/i.test(doc)) {
      doc = doc.replace(/<body([^>]*)>/i, `<body$1>\n${bgImgBlock}`);
    }

    const tailInjection = `${userCssBlock ? `${userCssBlock}\n` : ''}${runtimeScript}`;
    if (/<\/body>/i.test(doc)) {
      doc = doc.replace(/<\/body>/i, `${tailInjection}\n</body>`);
    } else {
      doc = `${doc}\n${tailInjection}`;
    }
    return doc;
  }

  const contentBody =
    hydratedHtml ||
    `<div style="height:100%;width:100%;display:flex;flex-direction:column;justify-content:space-between;padding:12px;">
      <div style="font-size:12px;font-weight:600;color:var(--theme-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${titleText}</div>
      ${subtitleText ? `<div style="font-size:11px;line-height:1.4;color:var(--theme-ink-muted);white-space:pre-wrap;overflow:hidden;">${subtitleText}</div>` : ''}
    </div>`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${baseHeadCss}
</head>
<body>
${bgImgBlock}
<div id="__mp_widget_stage">
${contentBody}
</div>
${userCssBlock}
${runtimeScript}
</body>
</html>`;
}


