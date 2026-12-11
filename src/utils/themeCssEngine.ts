import type {
  ChatThemePreset,
  ChatThemeVisualConfig,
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

export function resolveGlobalVisual(theme?: GlobalThemePreset | null): Required<GlobalThemeVisualConfig> {
  return {
    wallpaperBlur: Math.max(0, Math.min(20, theme?.visual?.wallpaperBlur ?? DEFAULT_GLOBAL_VISUAL.wallpaperBlur)),
    wallpaperOpacity: Math.max(15, Math.min(100, theme?.visual?.wallpaperOpacity ?? DEFAULT_GLOBAL_VISUAL.wallpaperOpacity)),
    wallpaperMaskOpacity: Math.max(0, Math.min(80, theme?.visual?.wallpaperMaskOpacity ?? DEFAULT_GLOBAL_VISUAL.wallpaperMaskOpacity)),
    iconStyle: theme?.visual?.iconStyle ?? DEFAULT_GLOBAL_VISUAL.iconStyle,
  };
}

export function resolveChatVisual(theme?: ChatThemePreset | null): Required<ChatThemeVisualConfig> {
  return {
    bubbleStyle: theme?.visual?.bubbleStyle ?? DEFAULT_CHAT_VISUAL.bubbleStyle,
    bubbleRadius: Math.max(8, Math.min(24, theme?.visual?.bubbleRadius ?? DEFAULT_CHAT_VISUAL.bubbleRadius)),
    wallpaperUrl: theme?.visual?.wallpaperUrl?.trim() ?? '',
    wallpaperBlur: Math.max(0, Math.min(20, theme?.visual?.wallpaperBlur ?? DEFAULT_CHAT_VISUAL.wallpaperBlur)),
    wallpaperOpacity: Math.max(15, Math.min(100, theme?.visual?.wallpaperOpacity ?? DEFAULT_CHAT_VISUAL.wallpaperOpacity)),
    userBubbleBg: theme?.visual?.userBubbleBg?.trim() ?? '',
    userBubbleText: theme?.visual?.userBubbleText?.trim() ?? '',
    charBubbleBg: theme?.visual?.charBubbleBg?.trim() ?? '',
    charBubbleText: theme?.visual?.charBubbleText?.trim() ?? '',
    quoteTextColor: theme?.visual?.quoteTextColor?.trim() ?? '',
    italicsTextColor: theme?.visual?.italicsTextColor?.trim() ?? '',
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

function isSafeCssUrl(urlValue: string): boolean {
  const cleaned = urlValue.trim().replace(/^['"]|['"]$/g, '');
  if (/^https?:\/\//i.test(cleaned)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(cleaned)) {
    return true;
  }
  return false;
}

function sanitizeDeclarations(rawBlock: string, allowSafeUrls: boolean): string {
  const safeParts: string[] = [];
  for (const part of rawBlock.split(';')) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    let val = part.slice(idx + 1).trim();
    if (!prop || !val || !/^(?:[a-z-]+|--[a-z0-9_-]+)$/.test(prop)) continue;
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
      const urlMatches = Array.from(val.matchAll(/url\(([^)]+)\)/gi));
      const allUrlsSafe =
        urlMatches.length > 0 && urlMatches.every((m) => isSafeCssUrl(m[1] ?? ''));
      if (!allUrlsSafe) continue;
    }

    if (prop === 'position' && lower.includes('fixed')) {
      val = 'absolute';
    }
    if (prop === 'z-index') {
      const z = Number.parseInt(val, 10);
      if (Number.isFinite(z) && z > 40) val = '40';
    }
    val = val.replace(/\b100vw\b/gi, '100%').replace(/\b100vh\b/gi, '100%');

    safeParts.push(`${prop}: ${val}`);
  }
  return safeParts.join('; ');
}

function scopeSelector(rawSelectors: string, scopeSelectorRoot: string): string {
  return rawSelectors
    .split(',')
    .map((sel) => {
      const s = sel.trim();
      if (!s) return '';
      if (/^(:root|body|html|\.phone-shell|#mini-phone-shell|#chat-room-stage|#story-room-stage)$/i.test(s)) {
        return scopeSelectorRoot;
      }
      const replaced = s.replace(
        /^(:root|body|html|\.phone-shell|#mini-phone-shell|#chat-room-stage|#story-room-stage)\b/i,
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
  if (!rawCss.trim()) return '';
  const allowSafeUrls = options?.allowSafeUrls ?? true;

  const noComments = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const cleaned = noComments
    .replace(/@import[^;]*;/gi, '')
    .replace(/@charset[^;]*;/gi, '')
    .replace(/@namespace[^;]*;/gi, '');

  const output: string[] = [];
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

    if (header.startsWith('@media')) {
      const inner = scopeCssStrictly(body, scopeSelectorRoot, options);
      if (inner) output.push(`${header} {\n${inner}\n}`);
      continue;
    }

    if (header.startsWith('@keyframes') || header.startsWith('@-webkit-keyframes')) {
      if (!/expression\(|javascript:|vbscript:/i.test(body)) {
        output.push(`${header} { ${body.trim()} }`);
      }
      continue;
    }

    if (header.startsWith('@')) continue;

    const scopedSel = scopeSelector(header, scopeSelectorRoot);
    const safeDecl = sanitizeDeclarations(body, allowSafeUrls);
    if (scopedSel && safeDecl) {
      output.push(`${scopedSel} { ${safeDecl}; }`);
    }
  }

  return output.join('\n');
}

export function mapSillyTavernSelectorsForChat(rawCss: string): string {
  if (!rawCss.trim()) return '';
  return rawCss
    .replace(/#bg_custom\b|#bg1\b|#background_image\b/gi, '.chat-wallpaper-layer')
    .replace(/#sheld\b/gi, '#chat-room-stage')
    .replace(/#chat\b|\.mes_list\b/gi, '.chat-message-list')
    .replace(/#form_sheld\b|#send_form\b|#send_textarea\b/gi, '.chat-input-bar')
    .replace(/\.mes\[is_user\s*=\s*["']?true["']?\]|\.mes\.user_mes\b/gi, '.chat-bubble-user')
    .replace(
      /\.mes\[is_user\s*=\s*["']?false["']?\]|\.mes:not\(\[is_user\s*=\s*["']?true["']?\]\)|\.mes\.bot_mes\b/gi,
      '.chat-bubble-char'
    )
    .replace(/\.mes_block\b|\.mes_text\b|\.mes\b/gi, '.chat-bubble')
    .replace(/\.ch_name\b|\.name_text\b/gi, '.chat-sender-name')
    .replace(/\.avatar\b/gi, '.chat-sender-avatar')
    .replace(/\.chat-bubble\s+(?:q|\.quote)\b|\bq\b/gi, '.chat-quote-text')
    .replace(/\.chat-bubble\s+(?:em|i)\b|\bem\b/gi, '.chat-italics-text');
}

export function mapSillyTavernSelectorsForStory(rawCss: string): string {
  if (!rawCss.trim()) return '';
  return rawCss
    .replace(/#bg_custom\b|#bg1\b|#background_image\b/gi, '.story-backdrop-img')
    .replace(/#sheld\b/gi, '#story-room-stage')
    .replace(/#chat\b|\.mes_list\b/gi, '.story-scroll-stage')
    .replace(/#form_sheld\b|#send_form\b|#send_textarea\b/gi, '.story-input-bar')
    .replace(/\.mes\[is_user\s*=\s*["']?true["']?\]|\.mes\.user_mes\b/gi, '.story-card-user')
    .replace(
      /\.mes\[is_user\s*=\s*["']?false["']?\]|\.mes:not\(\[is_user\s*=\s*["']?true["']?\]\)|\.mes\.bot_mes\b/gi,
      '.story-card-ai'
    )
    .replace(/\.mes_block\b|\.mes_text\b|\.mes\b/gi, '.story-card')
    .replace(/\.story-card\s+(?:q|\.quote)\b|\bq\b/gi, '.story-dialogue')
    .replace(/\.story-card\s+(?:em|i)\b|\bem\b/gi, '.story-narration');
}

export function mapSillyTavernSelectorsForGlobal(rawCss: string): string {
  if (!rawCss.trim()) return '';
  return rawCss
    .replace(/#bg_custom\b|#bg1\b|#background_image\b/gi, '.phone-wallpaper-layer')
    .replace(/#sheld\b/gi, '#mini-phone-shell')
    .replace(/#chat\b/gi, '.phone-main-viewport')
    .replace(/#form_sheld\b|#send_form\b/gi, '.phone-bottom-nav')
    .replace(/\.mes_block\b|\.mes\b/gi, '.desktop-widget-card');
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

export function scopeStoryMufyCss(
  rawCss: string,
  scopeSelectorRoot = '#story-room-stage'
): string {
  if (!rawCss.trim()) return '';
  const mapped = mapSillyTavernSelectorsForStory(mapMufySelectorsForStory(rawCss));
  return scopeCssStrictly(mapped, scopeSelectorRoot, { allowSafeUrls: true });
}

export function scopeChatCss(
  rawCss: string,
  scopeSelectorRoot = '#chat-room-stage'
): string {
  if (!rawCss.trim()) return '';
  const mapped = mapSillyTavernSelectorsForChat(rawCss);
  return scopeCssStrictly(mapped, scopeSelectorRoot, { allowSafeUrls: true });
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

function extractBgUrlFromCustomCss(css: string): string {
  if (!css) return '';
  const targetSectionMatch = css.match(
    /(?:#bg1|#bg_custom|#background_image|body|#sheld|#chat)\s*\{([^}]*)\}/i
  );
  const searchBlocks = targetSectionMatch ? [targetSectionMatch[1], css] : [css];
  for (const block of searchBlocks) {
    const urlMatches = Array.from(block.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi));
    for (const m of urlMatches) {
      const candidate = (m[2] ?? '').trim();
      if (isSafeMediaUrl(candidate)) return candidate;
    }
  }
  return '';
}

function extractBorderRadiusFromCustomCss(css: string, jsonRadius?: unknown): number {
  if (typeof jsonRadius === 'number' && Number.isFinite(jsonRadius)) {
    return Math.max(8, Math.min(24, Math.round(jsonRadius)));
  }
  if (typeof jsonRadius === 'string') {
    const parsed = Number.parseFloat(jsonRadius);
    if (Number.isFinite(parsed)) return Math.max(8, Math.min(24, Math.round(parsed)));
  }
  if (css) {
    const blockMatch = css.match(/(?:\.mes_block|\.mes|\.mes_text)\s*\{[^}]*border-radius\s*:\s*(\d+(?:\.\d+)?)px/i);
    if (blockMatch) {
      const val = Number.parseFloat(blockMatch[1]);
      if (Number.isFinite(val)) return Math.max(8, Math.min(24, Math.round(val)));
    }
    const anyRadius = css.match(/border-radius\s*:\s*(\d+(?:\.\d+)?)px/i);
    if (anyRadius) {
      const val = Number.parseFloat(anyRadius[1]);
      if (Number.isFinite(val)) return Math.max(8, Math.min(24, Math.round(val)));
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
  const shadowRaw = parseCssColor(String(rawObj.shadow_color || '')) ?? { r: 0, g: 0, b: 0, a: 0.4 };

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
  const extractedBgUrl = extractBgUrlFromCustomCss(customCssRaw);
  const bubbleRadius = extractBorderRadiusFromCustomCss(customCssRaw, rawObj.border_radius);
  const blurStrengthRaw = Number(rawObj.blur_strength ?? rawObj.blur_effect ?? 0);
  const wallpaperBlur = Number.isFinite(blurStrengthRaw)
    ? Math.max(0, Math.min(18, Math.round(blurStrengthRaw / 2)))
    : 0;

  // Build SmartTheme CSS variable block so imported custom_css using var(--SmartTheme*) renders faithfully
  const smartThemeVarsBlock = `:root {
  --SmartThemeBodyColor: ${formatHex(mainTextRaw)};
  --SmartThemeEmColor: ${formatHex(italicsRaw)};
  --SmartThemeQuoteColor: ${formatHex(quoteRaw)};
  --SmartThemeBlurTintColor: ${formatRgba(blurTintRaw)};
  --SmartThemeChatTintColor: ${formatRgba(chatTintRaw)};
  --SmartThemeUserMesBlurTintColor: ${formatRgba(userTintRaw)};
  --SmartThemeBotMesBlurTintColor: ${formatRgba(botTintRaw)};
  --SmartThemeShadowColor: ${formatRgba(shadowRaw)};
}`;

  const combinedChatCss = [smartThemeVarsBlock, mapSillyTavernSelectorsForChat(customCssRaw)]
    .filter((s) => s.trim().length > 0)
    .join('\n\n');

  const combinedGlobalCss = [smartThemeVarsBlock, mapSillyTavernSelectorsForGlobal(customCssRaw)]
    .filter((s) => s.trim().length > 0)
    .join('\n\n');

  // Derive coherent ThemePaletteTokens for Global Theme
  const inkColor = formatHex(mainTextRaw);
  const inkMutedColor = formatHex(mixColors(mainTextRaw, chatSurfaceOpaque, 0.36));
  const bgHex = formatHex(baseOpaque);
  const surfaceHex = formatHex(chatSurfaceOpaque);
  const outerHex = formatHex(mixColors(baseOpaque, canvasIsDark ? { r: 10, g: 12, b: 16, a: 1 } : { r: 225, g: 222, b: 215, a: 1 }, 0.35));
  const surfaceSoftHex = formatHex(mixColors(chatSurfaceOpaque, botBubbleComposited, 0.5));
  const surfaceMutedHex = formatHex(mixColors(baseOpaque, botBubbleComposited, 0.65));
  const borderRgba = mixColors(
    chatSurfaceOpaque,
    mainTextRaw,
    canvasIsDark ? 0.18 : 0.14
  );
  const borderHex = formatHex(borderRgba);
  // Choose accent from quote or user bubble if vivid, fallback cleanly
  const quoteDist =
    Math.abs(quoteRaw.r - chatSurfaceOpaque.r) +
    Math.abs(quoteRaw.g - chatSurfaceOpaque.g) +
    Math.abs(quoteRaw.b - chatSurfaceOpaque.b);
  const accentSource = quoteDist > 75 ? quoteRaw : userBubbleComposited;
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
    tint: formatHex(mixColors(chatSurfaceOpaque, accentSource, 0.16)),
    tintHover: formatHex(mixColors(chatSurfaceOpaque, accentSource, 0.24)),
    border: borderHex,
    accent: accentHex,
    accentDeep: accentDeepHex,
    accentBorder: formatHex(mixColors(accentSource, borderRgba, 0.45)),
    ink: inkColor,
    inkMuted: inkMutedColor,
    onAccent: onAccentHex,
  };

  // Preserve semi-translucent rgba for chat bubbles when wallpaper is present, or solid composited color
  const userBubbleBgStr =
    userTintRaw.a < 0.98 && extractedBgUrl ? formatRgba(userTintRaw) : formatHex(userBubbleComposited);
  const charBubbleBgStr =
    botTintRaw.a < 0.98 && extractedBgUrl ? formatRgba(botTintRaw) : formatHex(botBubbleComposited);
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

  const globalTheme: GlobalThemePreset = {
    id: idFactory('gtheme'),
    name: `${themeName}（酒馆全局）`,
    description: '由 SillyTavern 主题 JSON 导入转换的全局配色与壁纸方案',
    wallpaperUrl: extractedBgUrl,
    css: combinedGlobalCss,
    palette,
    visual: {
      wallpaperBlur,
      wallpaperOpacity: 85,
      wallpaperMaskOpacity: canvasIsDark ? 24 : 14,
      iconStyle: 'glass',
    },
    updatedAt: now,
  };

  const chatTheme: ChatThemePreset = {
    id: idFactory('ctheme'),
    name: `${themeName}（酒馆气泡）`,
    description: '包含酒馆气泡配色、引号台词与斜体动作高亮的聊天皮肤',
    css: combinedChatCss,
    visual: {
      bubbleStyle: 'im_bubble',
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
    },
    updatedAt: now,
  };

  return { globalTheme, chatTheme };
}

