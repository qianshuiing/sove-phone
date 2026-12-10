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
    if (!prop || !val || !/^[a-z-]+$/.test(prop)) continue;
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
      if (/^(:root|body|html|\.phone-shell|#mini-phone-shell|#chat-room-stage)$/i.test(s)) {
        return scopeSelectorRoot;
      }
      const replaced = s.replace(
        /^(:root|body|html|\.phone-shell|#mini-phone-shell|#chat-room-stage)\b/i,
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
