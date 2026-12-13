import type { StoryUiThemeId } from '../types/models';

export interface StoryThemePalette {
  id: StoryUiThemeId;
  label: string;
  description: string;
  bg: string;
  surface: string;
  border: string;
  accent: string;
  accentSoft: string;
  text: string;
  muted: string;
  isDark: boolean;
}

export const STORY_UI_THEMES: Record<StoryUiThemeId, StoryThemePalette> = {
  cream_journal: {
    id: 'cream_journal',
    label: '奶油手账',
    description: '温润米白与莫兰迪蓝，日常浪漫叙事',
    bg: '#FDFBF7',
    surface: '#F6F0E5',
    border: '#E2D9C8',
    accent: '#6E859B',
    accentSoft: '#E8EEF3',
    text: '#2F3A44',
    muted: '#6B7682',
    isDark: false,
  },
  morandi_mist: {
    id: 'morandi_mist',
    label: '雾蓝诗笺',
    description: '清冷淡蓝灰调，适合都市与悬疑氛围',
    bg: '#F4F7FA',
    surface: '#E8EEF3',
    border: '#CBD6E1',
    accent: '#4B6277',
    accentSoft: '#DCE5EE',
    text: '#24323F',
    muted: '#5C6D7D',
    isDark: false,
  },
  vintage_letter: {
    id: 'vintage_letter',
    label: '旧纸信笺',
    description: '复古羊皮纸棕调，适合书信、欧风与古风',
    bg: '#FAF5EA',
    surface: '#F2E8D5',
    border: '#D9CAAE',
    accent: '#8B6343',
    accentSoft: '#EDE0C9',
    text: '#3A2E24',
    muted: '#786554',
    isDark: false,
  },
  midnight_theater: {
    id: 'midnight_theater',
    label: '暗夜剧场',
    description: '深邃夜幕与银蓝高光，适合戏剧、科幻与奇幻',
    bg: '#1E242B',
    surface: '#272F38',
    border: '#3A4552',
    accent: '#95B0C7',
    accentSoft: '#313C49',
    text: '#ECEFF2',
    muted: '#9BA7B4',
    isDark: true,
  },
  ink_bamboo: {
    id: 'ink_bamboo',
    label: '竹影素墨',
    description: '清雅鼠尾草绿调，适合治愈、田园与东方雅韵',
    bg: '#F5F7F4',
    surface: '#EAEFE8',
    border: '#CFD9CB',
    accent: '#567360',
    accentSoft: '#DDE7DF',
    text: '#28332C',
    muted: '#617066',
    isDark: false,
  },
};

const THEME_IDS: StoryUiThemeId[] = [
  'cream_journal',
  'morandi_mist',
  'vintage_letter',
  'midnight_theater',
  'ink_bamboo',
];

export function getDefaultThemeForCharacter(characterId: string): StoryUiThemeId {
  let hash = 0;
  for (let i = 0; i < characterId.length; i += 1) {
    hash = (hash * 31 + characterId.charCodeAt(i)) >>> 0;
  }
  return THEME_IDS[hash % THEME_IDS.length];
}

export type MixedStorySegment =
  | { type: 'text'; content: string }
  | { type: 'html'; html: string };

export interface ParsedMixedStoryResult {
  segments: MixedStorySegment[];
  scopedStyles: string[];
}

const BANNED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'applet',
  'frame',
  'frameset',
  'form',
  'input',
  'textarea',
  'select',
  'option',
  'link',
  'meta',
  'base',
  'noscript',
  'template',
  'math',
  'canvas',
  'audio',
  'video',
  'source',
  'track',
]);

const ALLOWED_TAGS = new Set([
  'div',
  'section',
  'article',
  'header',
  'footer',
  'aside',
  'main',
  'nav',
  'details',
  'summary',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'span',
  'br',
  'hr',
  'blockquote',
  'pre',
  'code',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'ins',
  'mark',
  'small',
  'sub',
  'sup',
  'ruby',
  'rt',
  'rp',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'figure',
  'figcaption',
  'img',
  'a',
  'button',
  'progress',
  'meter',
  'time',
  'label',
  'message',
  'scenario',
  'system',
  // Safe inline SVG tags
  'svg',
  'g',
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'text',
  'tspan',
  'symbol',
  'use',
]);

const SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'text',
  'tspan',
  'symbol',
  'use',
]);

const SVG_ALLOWED_ATTRS = new Set([
  'viewbox',
  'xmlns',
  'd',
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'width',
  'height',
  'points',
  'transform',
  'opacity',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'preserveaspectratio',
  'text-anchor',
  'dominant-baseline',
  'font-size',
  'font-weight',
  'fx',
  'fy',
]);

const BLOCK_SCAN_TAGS = new Set([
  'style',
  'div',
  'section',
  'article',
  'header',
  'footer',
  'aside',
  'nav',
  'details',
  'table',
  'blockquote',
  'figure',
  'ul',
  'ol',
  'dl',
  'progress',
  'meter',
  'button',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'p',
  'svg',
  'message',
  'scenario',
  'system',
]);

const VOID_TAGS = new Set(['br', 'hr', 'img', 'wbr']);

function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  return false;
}

function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  if (trimmed.startsWith('#')) return true;
  return /^https?:\/\//i.test(trimmed);
}

function isSafeCssUrl(urlValue: string): boolean {
  const cleaned = urlValue.trim().replace(/^['"]|['"]$/g, '');
  if (!cleaned) return false;
  if (cleaned.startsWith('#')) return true;
  if (/^https?:\/\//i.test(cleaned)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(cleaned)) {
    return true;
  }
  return false;
}

function sanitizeInlineStyle(rawStyle: string): string {
  const cleaned = rawStyle.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  if (!cleaned) return '';
  const safeDeclarations: string[] = [];

  for (const part of cleaned.split(';')) {
    const colonIdx = part.indexOf(':');
    if (colonIdx <= 0) continue;
    const prop = part.slice(0, colonIdx).trim().toLowerCase();
    let val = part.slice(colonIdx + 1).trim();
    if (!prop || !val) continue;

    // Allow standard CSS properties and CSS custom properties (--var)
    if (!/^(?:[a-z-]+|--[a-z0-9_-]+)$/.test(prop)) continue;
    if (prop === 'behavior' || prop === '-moz-binding') {
      continue;
    }

    const lowerVal = val.toLowerCase();
    if (
      lowerVal.includes('expression(') ||
      lowerVal.includes('javascript:') ||
      lowerVal.includes('vbscript:') ||
      lowerVal.includes('@import')
    ) {
      continue;
    }

    if (lowerVal.includes('url(')) {
      const urlMatches = Array.from(val.matchAll(/url\(([^)]+)\)/gi));
      const allUrlsSafe =
        urlMatches.length > 0 && urlMatches.every((m) => isSafeCssUrl(m[1] ?? ''));
      if (!allUrlsSafe) continue;
    }

    if (prop === 'position' && lowerVal.includes('fixed')) {
      val = 'relative';
    }
    if (prop === 'z-index') {
      const z = Number.parseInt(val, 10);
      if (Number.isFinite(z) && z > 20) val = '20';
    }
    val = val.replace(/\b100vw\b/gi, '100%').replace(/\b100vh\b/gi, '100%');
    safeDeclarations.push(`${prop}: ${val}`);
  }

  return safeDeclarations.join('; ');
}

function sanitizeDomNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(node.textContent ?? '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (BANNED_TAGS.has(tag)) {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    const frag = doc.createDocumentFragment();
    for (const child of Array.from(el.childNodes)) {
      const safeChild = sanitizeDomNode(child, doc);
      if (safeChild) frag.appendChild(safeChild);
    }
    return frag;
  }

  const safeEl = doc.createElement(tag);

  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    const val = attr.value;

    // Strictly reject any inline JS event handler
    if (name.startsWith('on')) continue;
    if (/javascript:|vbscript:|expression\(/i.test(val)) continue;

    if (name === 'class' || name === 'title' || name === 'role' || name === 'aria-label' || name === 'aria-expanded') {
      safeEl.setAttribute(name, val);
      continue;
    }

    if (name === 'id') {
      const cleanId = val.replace(/[^a-zA-Z0-9_-]/g, '');
      if (cleanId) safeEl.setAttribute('id', `story-el-${cleanId}`);
      continue;
    }

    if (name === 'style') {
      const safeCss = sanitizeInlineStyle(val);
      if (safeCss) safeEl.setAttribute('style', safeCss);
      continue;
    }

    if (name.startsWith('data-') && /^data-[a-z0-9-]+$/.test(name)) {
      safeEl.setAttribute(name, val);
      continue;
    }

    if (tag === 'details' && name === 'open') {
      safeEl.setAttribute('open', '');
      continue;
    }

    if ((tag === 'progress' || tag === 'meter') && (name === 'value' || name === 'max' || name === 'min' || name === 'low' || name === 'high' || name === 'optimum')) {
      safeEl.setAttribute(name, val);
      continue;
    }

    if ((tag === 'td' || tag === 'th') && (name === 'colspan' || name === 'rowspan')) {
      safeEl.setAttribute(name, val);
      continue;
    }

    if (tag === 'img' && name === 'src') {
      if (isSafeImageSrc(val)) {
        safeEl.setAttribute('src', val.trim());
        safeEl.setAttribute('referrerpolicy', 'no-referrer');
        safeEl.setAttribute('loading', 'lazy');
      }
      continue;
    }

    if (tag === 'img' && (name === 'alt' || name === 'width' || name === 'height')) {
      safeEl.setAttribute(name, val);
      continue;
    }

    if (tag === 'a' && name === 'href') {
      if (isSafeHref(val)) {
        safeEl.setAttribute('href', val.trim());
        safeEl.setAttribute('rel', 'noopener noreferrer');
      }
      continue;
    }

    if (SVG_TAGS.has(tag)) {
      if (SVG_ALLOWED_ATTRS.has(name)) {
        if (!val.toLowerCase().includes('url(') || /^url\(#[^)]+\)$/i.test(val.trim())) {
          safeEl.setAttribute(attr.name, val);
        }
        continue;
      }
      if ((name === 'href' || name === 'xlink:href') && val.trim().startsWith('#')) {
        safeEl.setAttribute('href', val.trim());
        continue;
      }
    }
  }

  if (tag === 'button') {
    safeEl.setAttribute('type', 'button');
  }
  if (tag === 'img' && !safeEl.getAttribute('src')) {
    return null;
  }

  for (const child of Array.from(el.childNodes)) {
    const safeChild = sanitizeDomNode(child, doc);
    if (safeChild) safeEl.appendChild(safeChild);
  }

  return safeEl;
}

export function sanitizeHtmlFragment(rawHtml: string): string {
  if (!rawHtml.trim()) return '';
  if (typeof DOMParser === 'undefined') return '';

  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(`<body>${rawHtml}</body>`, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const wrapper = outDoc.createElement('div');

  for (const child of Array.from(parsedDoc.body.childNodes)) {
    const safeChild = sanitizeDomNode(child, outDoc);
    if (safeChild) wrapper.appendChild(safeChild);
  }

  return wrapper.innerHTML.trim();
}

function scopeSelectorList(rawSelectors: string, scopeId: string): string {
  return rawSelectors
    .split(',')
    .map((sel) => {
      const s = sel.trim();
      if (!s) return '';
      if (/^(:root|body|html|\.story-root)$/i.test(s)) {
        return `#${scopeId}`;
      }
      const replaced = s.replace(/^(:root|body|html|\.story-root)\b/i, `#${scopeId}`);
      if (replaced.startsWith(`#${scopeId}`)) return replaced;
      return `#${scopeId} ${replaced}`;
    })
    .filter(Boolean)
    .join(', ');
}

function sanitizeDeclarationsBlock(rawBlock: string): string {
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
      const urlMatches = Array.from(val.matchAll(/url\(([^)]+)\)/gi));
      const allUrlsSafe =
        urlMatches.length > 0 && urlMatches.every((m) => isSafeCssUrl(m[1] ?? ''));
      if (!allUrlsSafe) continue;
    }

    if (prop === 'position' && lower.includes('fixed')) {
      val = 'relative';
    }
    if (prop === 'z-index') {
      const z = Number.parseInt(val, 10);
      if (Number.isFinite(z) && z > 20) val = '20';
    }
    val = val.replace(/\b100vw\b/gi, '100%').replace(/\b100vh\b/gi, '100%');
    safeParts.push(`${prop}: ${val}`);
  }
  return safeParts.join('; ');
}

export function sanitizeAndScopeCss(rawCss: string, scopeId: string): string {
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
      const innerScoped = sanitizeAndScopeCss(body, scopeId);
      if (innerScoped) {
        output.push(`${header} {\n${innerScoped}\n}`);
      }
      continue;
    }

    if (header.startsWith('@keyframes') || header.startsWith('@-webkit-keyframes')) {
      if (!/expression\(|javascript:|url\(/i.test(body)) {
        output.push(`${header} { ${body.trim()} }`);
      }
      continue;
    }

    if (header.startsWith('@')) {
      // Ignore @font-face or unsupported at-rules
      continue;
    }

    const scopedSel = scopeSelectorList(header, scopeId);
    const safeDecl = sanitizeDeclarationsBlock(body);
    if (scopedSel && safeDecl) {
      output.push(`${scopedSel} { ${safeDecl}; }`);
    }
  }

  return output.join('\n');
}

function findMatchingTagEnd(source: string, startIdx: number, tagName: string): number {
  const openTagEnd = source.indexOf('>', startIdx);
  if (openTagEnd < 0) return -1;

  // Self-closing or void tag
  if (VOID_TAGS.has(tagName) || source[openTagEnd - 1] === '/') {
    return openTagEnd + 1;
  }

  let depth = 1;
  let pos = openTagEnd + 1;
  const tagRe = new RegExp(`<(/?)(${tagName})(?=[\\s>/])[^>]*>`, 'gi');
  tagRe.lastIndex = pos;

  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(source)) !== null) {
    const isClose = match[1] === '/';
    const full = match[0];
    const isSelfClose = full.endsWith('/>');
    if (isClose) {
      depth -= 1;
      if (depth === 0) {
        return tagRe.lastIndex;
      }
    } else if (!isSelfClose) {
      depth += 1;
    }
  }

  // Unclosed tag: consume to end safely so DOMParser closes it
  return source.length;
}

function splitTextAndInlineHtml(chunk: string, stylesOut: string[]): MixedStorySegment[] {
  const result: MixedStorySegment[] = [];
  let cursor = 0;

  while (cursor < chunk.length) {
    const ltIdx = chunk.indexOf('<', cursor);
    if (ltIdx < 0) {
      const tail = chunk.slice(cursor).trim();
      if (tail) result.push({ type: 'text', content: tail });
      break;
    }

    const sliceFromLt = chunk.slice(ltIdx);
    const tagMatch = sliceFromLt.match(/^<([a-zA-Z][a-zA-Z0-9-]*)(?=[\s>/])[^>]*>/);
    if (!tagMatch) {
      // Plain '<' character (e.g. math or emoticon)
      const nextLt = chunk.indexOf('<', ltIdx + 1);
      const endPos = nextLt < 0 ? chunk.length : nextLt;
      const prevText = chunk.slice(cursor, endPos);
      if (prevText.trim()) {
        const last = result[result.length - 1];
        if (last && last.type === 'text') {
          last.content = `${last.content}${prevText}`.trim();
        } else {
          result.push({ type: 'text', content: prevText.trim() });
        }
      }
      cursor = endPos;
      continue;
    }

    const tagName = tagMatch[1].toLowerCase();
    if (!BLOCK_SCAN_TAGS.has(tagName) && !BANNED_TAGS.has(tagName)) {
      // Not a top-level block/style tag; move past this '<'
      const nextLt = chunk.indexOf('<', ltIdx + 1);
      const endPos = nextLt < 0 ? chunk.length : nextLt;
      const textSegment = chunk.slice(cursor, endPos);
      if (textSegment.trim()) {
        const last = result[result.length - 1];
        if (last && last.type === 'text') {
          last.content = `${last.content}${textSegment}`.trim();
        } else {
          result.push({ type: 'text', content: textSegment.trim() });
        }
      }
      cursor = endPos;
      continue;
    }

    // Flush preceding prose
    const beforeText = chunk.slice(cursor, ltIdx).trim();
    if (beforeText) {
      const last = result[result.length - 1];
      if (last && last.type === 'text') {
        last.content = `${last.content}\n\n${beforeText}`;
      } else {
        result.push({ type: 'text', content: beforeText });
      }
    }

    const blockEnd = findMatchingTagEnd(chunk, ltIdx, tagName);
    if (blockEnd < 0) {
      const rest = chunk.slice(ltIdx).trim();
      if (rest) result.push({ type: 'text', content: rest });
      break;
    }

    const rawBlock = chunk.slice(ltIdx, blockEnd);
    cursor = blockEnd;

    if (tagName === 'style') {
      const innerCss = rawBlock
        .replace(/^<style[^>]*>/i, '')
        .replace(/<\/style>$/i, '');
      if (innerCss.trim()) stylesOut.push(innerCss);
      continue;
    }

    if (BANNED_TAGS.has(tagName)) {
      continue;
    }

    // Extract any nested <style> tags inside this block before sanitizing HTML
    const nestedStyleRe = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    let styleMatch: RegExpExecArray | null;
    while ((styleMatch = nestedStyleRe.exec(rawBlock)) !== null) {
      if (styleMatch[1]?.trim()) stylesOut.push(styleMatch[1]);
    }

    const safeHtml = sanitizeHtmlFragment(rawBlock);
    if (safeHtml) {
      result.push({ type: 'html', html: safeHtml });
    }
  }

  return result;
}

export function parseMixedStoryContent(
  rawText: string,
  scopeId: string
): ParsedMixedStoryResult {
  const rawStyles: string[] = [];
  const segments: MixedStorySegment[] = [];

  // Pass 1: handle fenced ```html / ```css blocks
  const fenceRegex = /```(html|css)\s*\n([\s\S]*?)```/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(rawText)) !== null) {
    const before = rawText.slice(lastIndex, match.index);
    if (before.trim()) {
      segments.push(...splitTextAndInlineHtml(before, rawStyles));
    }

    const lang = match[1].toLowerCase();
    const inner = match[2] ?? '';
    if (lang === 'css') {
      if (inner.trim()) rawStyles.push(inner);
    } else {
      const nestedStyleRe = /<style[^>]*>([\s\S]*?)<\/style>/gi;
      let sm: RegExpExecArray | null;
      while ((sm = nestedStyleRe.exec(inner)) !== null) {
        if (sm[1]?.trim()) rawStyles.push(sm[1]);
      }
      const safeHtml = sanitizeHtmlFragment(inner);
      if (safeHtml) {
        segments.push({ type: 'html', html: safeHtml });
      }
    }

    lastIndex = fenceRegex.lastIndex;
  }

  const remaining = rawText.slice(lastIndex);
  if (remaining.trim()) {
    segments.push(...splitTextAndInlineHtml(remaining, rawStyles));
  }

  const scopedStyles = rawStyles
    .map((css) => sanitizeAndScopeCss(css, scopeId))
    .filter(Boolean);

  return {
    segments,
    scopedStyles,
  };
}

export function buildScopedStoryStyles(
  scopeId: string,
  themeId: StoryUiThemeId,
  customScopedCssList: string[]
): string {
  const theme = STORY_UI_THEMES[themeId] ?? STORY_UI_THEMES.cream_journal;
  const s = `#${scopeId}`;

  const baseCss = `
${s} {
  --story-bg: ${theme.bg};
  --story-surface: ${theme.surface};
  --story-border: ${theme.border};
  --story-accent: ${theme.accent};
  --story-accent-soft: ${theme.accentSoft};
  --story-text: ${theme.text};
  --story-muted: ${theme.muted};
  color: var(--story-text);
  max-width: 100%;
  overflow-wrap: anywhere;
}
${s} *, ${s} *::before, ${s} *::after {
  box-sizing: border-box;
  max-width: 100%;
}
${s} img {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: 12px;
}
${s} a {
  color: var(--story-accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* 1. 信件卡片 */
${s} .letter-card,
${s} .letter-box {
  position: relative;
  margin: 10px 0;
  padding: 16px 16px 14px;
  border-radius: 16px;
  border: 1px solid var(--story-border);
  background: var(--story-bg);
  box-shadow: 0 4px 16px rgba(47, 58, 68, 0.06);
}
${s} .letter-header,
${s} .diary-header,
${s} .note-header,
${s} [data-toggle] {
  cursor: pointer;
  user-select: none;
}
${s} .letter-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--story-accent);
  padding-bottom: 8px;
  margin-bottom: 10px;
  border-bottom: 1px dashed var(--story-border);
}
${s} .letter-content {
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--story-text);
  white-space: pre-wrap;
}
${s} .letter-date,
${s} .letter-sign {
  margin-top: 10px;
  font-size: 11.5px;
  color: var(--story-muted);
  text-align: right;
}

/* 2. 日记与便签 */
${s} .diary-card,
${s} .note-card,
${s} .memo-card {
  margin: 10px 0;
  padding: 14px 15px;
  border-radius: 16px;
  border: 1px solid var(--story-border);
  background: var(--story-surface);
}
${s} .diary-title,
${s} .note-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--story-text);
  margin-bottom: 6px;
}
${s} .diary-content,
${s} .note-content {
  font-size: 13px;
  line-height: 1.7;
  color: var(--story-text);
  white-space: pre-wrap;
}
${s} .is-collapsed .letter-content,
${s} .is-collapsed .letter-date,
${s} .is-collapsed .diary-content,
${s} .is-collapsed .note-content,
${s} .is-collapsed .panel-body,
${s} .is-collapsed .card-body {
  display: none;
}

/* 3. 状态面板 & 角色信息卡 & 游戏状态栏 */
${s} .status-panel,
${s} .character-card,
${s} .info-card,
${s} .game-hud,
${s} .hud-bar {
  margin: 10px 0;
  padding: 12px 14px;
  border-radius: 16px;
  border: 1px solid var(--story-border);
  background: var(--story-surface);
}
${s} .status-title,
${s} .panel-title,
${s} .character-name,
${s} .hud-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--story-accent);
  margin-bottom: 8px;
}
${s} .status-row,
${s} .hud-row,
${s} .info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  font-size: 12.5px;
  border-bottom: 1px dashed var(--story-border);
}
${s} .status-row:last-child,
${s} .hud-row:last-child,
${s} .info-row:last-child {
  border-bottom: none;
}

/* 4. 剧情事件卡 & 物品展示 */
${s} .event-card,
${s} .story-event,
${s} .item-card,
${s} .inventory-card {
  margin: 10px 0;
  padding: 13px 14px;
  border-radius: 16px;
  border: 1px solid var(--story-border);
  background: var(--story-bg);
}
${s} .event-title,
${s} .item-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--story-text);
  margin-bottom: 4px;
}
${s} .event-desc,
${s} .item-desc {
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--story-muted);
}

/* 5. 好感度进度条 */
${s} .affection-bar,
${s} .progress-bar {
  margin: 8px 0;
  padding: 10px 12px;
  border-radius: 14px;
  border: 1px solid var(--story-border);
  background: var(--story-surface);
}
${s} .progress-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: var(--story-border);
  overflow: hidden;
  margin-top: 6px;
}
${s} .progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--story-accent);
}
${s} progress {
  width: 100%;
  height: 8px;
  accent-color: var(--story-accent);
}

/* 6. 剧情选项 */
${s} .story-options,
${s} .choices {
  margin: 12px 0 4px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
${s} .story-option,
${s} .choice-btn,
${s} [data-story-option],
${s} .story-options button,
${s} .choices button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 40px;
  padding: 9px 13px;
  border-radius: 14px;
  border: 1px solid var(--story-border);
  background: var(--story-accent-soft);
  color: var(--story-text);
  font-size: 13px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: transform 0.12s ease, border-color 0.15s ease;
}
${s} .story-option:hover,
${s} .choice-btn:hover,
${s} [data-story-option]:hover,
${s} .story-options button:hover,
${s} .choices button:hover {
  border-color: var(--story-accent);
}
${s} .story-option:active,
${s} .choice-btn:active,
${s} [data-story-option]:active {
  transform: scale(0.99);
}

/* 7. 原生折叠 details & 表格 & 引用 */
${s} details {
  margin: 10px 0;
  padding: 10px 13px;
  border-radius: 14px;
  border: 1px solid var(--story-border);
  background: var(--story-surface);
}
${s} summary {
  font-size: 13px;
  font-weight: 600;
  color: var(--story-accent);
  cursor: pointer;
}
${s} table {
  width: 100%;
  border-collapse: collapse;
  margin: 10px 0;
  font-size: 12.5px;
  border: 1px solid var(--story-border);
  border-radius: 12px;
  overflow: hidden;
}
${s} th, ${s} td {
  padding: 7px 9px;
  border: 1px solid var(--story-border);
  text-align: left;
}
${s} th {
  background: var(--story-accent-soft);
  color: var(--story-text);
  font-weight: 600;
}
${s} blockquote {
  margin: 8px 0;
  padding: 8px 12px;
  border-left: 3px solid var(--story-accent);
  background: var(--story-surface);
  border-radius: 0 12px 12px 0;
  font-size: 13px;
  color: var(--story-muted);
}

/* 8. Mufy 风格台词高亮与旁白层次 */
${s} .story-dialogue {
  color: var(--story-accent);
  font-weight: 600;
}
${s} .story-narration {
  color: var(--story-muted);
  font-style: italic;
}
${s} .story-scene-divider {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0;
  color: var(--story-muted);
  font-size: 11px;
}
${s} .story-scene-divider::before,
${s} .story-scene-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--story-border);
}
${s} details > summary::-webkit-details-marker {
  display: none;
}
${s} details[open] > summary {
  margin-bottom: 6px;
}
${s} .progress-fill-gradient {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--story-accent), color-mix(in srgb, var(--story-accent) 65%, #ffffff));
}

/* 9. Mufy 开场与正文语义标签 (<message> / <scenario> / <system>) */
${s} message {
  display: block;
  margin: 8px 0;
  padding: 10px 14px;
  border-radius: 14px;
  border: 1px solid var(--story-border);
  background: var(--story-accent-soft);
  color: var(--story-text);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.75;
}
${s} scenario {
  display: block;
  margin: 8px 0;
  padding: 10px 13px;
  border-radius: 12px;
  border: 1px dashed var(--story-border);
  background: var(--story-surface);
  color: var(--story-muted);
  font-size: 13.5px;
  line-height: 1.75;
}
${s} system {
  display: block;
  margin: 8px 0;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--story-border);
  background: var(--story-bg);
  color: var(--story-accent);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.6;
}

/* 10. Mufy 指令面板模板 D-1 ~ D-5 */
${s} .panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--story-border);
}
${s} .panel-header .title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--story-accent);
}
${s} .panel-header .time,
${s} .panel-footer {
  font-size: 11.5px;
  color: var(--story-muted);
}
${s} .panel-footer {
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px dashed var(--story-border);
}
${s} .status-row .label {
  color: var(--story-muted);
}
${s} .status-row .value {
  font-weight: 500;
  color: var(--story-text);
  text-align: right;
}

/* D-2 社交帖子 */
${s} .social-post {
  margin: 10px 0;
  padding: 13px 14px;
  border-radius: 16px;
  border: 1px solid var(--story-border);
  background: var(--story-surface);
}
${s} .post-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 12px;
}
${s} .post-header .avatar {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--story-accent-soft);
  color: var(--story-accent);
  font-weight: 600;
  font-size: 11px;
}
${s} .post-header .username {
  font-weight: 600;
  color: var(--story-text);
}
${s} .post-header .time {
  margin-left: auto;
  color: var(--story-muted);
  font-size: 11px;
}
${s} .post-body {
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--story-text);
}
${s} .post-stats {
  display: flex;
  gap: 14px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--story-border);
  font-size: 11.5px;
  color: var(--story-muted);
}
${s} .comments {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--story-bg);
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
}
${s} .commenter {
  font-weight: 600;
  color: var(--story-accent);
}

/* D-3 聊天窗 */
${s} .chat-container {
  margin: 10px 0;
  padding: 12px;
  border-radius: 16px;
  border: 1px solid var(--story-border);
  background: var(--story-surface);
}
${s} .chat-window {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
${s} .timestamp-divider {
  text-align: center;
  font-size: 11px;
  color: var(--story-muted);
  margin: 2px 0;
}
${s} .message-row {
  display: flex;
  flex-direction: column;
  max-width: 86%;
}
${s} .message-row.ai {
  align-self: flex-start;
}
${s} .message-row.user {
  align-self: flex-end;
  align-items: flex-end;
}
${s} .message-bubble {
  padding: 8px 12px;
  border-radius: 14px;
  font-size: 13px;
  line-height: 1.55;
  border: 1px solid var(--story-border);
  background: var(--story-bg);
  color: var(--story-text);
}
${s} .message-row.user .message-bubble {
  background: var(--story-accent-soft);
}
${s} .message-info {
  margin-top: 3px;
  font-size: 10.5px;
  color: var(--story-muted);
}

/* D-4 排行榜 */
${s} .leaderboard {
  margin: 10px 0;
  padding: 12px;
  border-radius: 16px;
  border: 1px solid var(--story-border);
  background: var(--story-surface);
}
${s} .board-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
${s} .board-header .title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--story-accent);
}
${s} .board-header .update-time {
  font-size: 11px;
  color: var(--story-muted);
}
${s} .leaderboard .header-row,
${s} .leaderboard .data-row {
  display: grid;
  grid-template-columns: 44px 1.4fr 1fr 1fr;
  gap: 6px;
  align-items: center;
  padding: 6px 4px;
  font-size: 12px;
  border-bottom: 1px dashed var(--story-border);
  font-variant-numeric: tabular-nums;
}
${s} .leaderboard .header-row {
  font-weight: 600;
  color: var(--story-muted);
  border-bottom: 1px solid var(--story-border);
}
${s} .leaderboard .data-row:last-child {
  border-bottom: none;
}
${s} .leaderboard .rank {
  font-weight: 700;
  color: var(--story-accent);
}

/* D-5 商店菜单 */
${s} .shop-container ul {
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
${s} .shop-container li {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--story-border);
  background: var(--story-bg);
  font-size: 12.5px;
}
${s} .shop-container li p {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--story-muted);
}
${s} .shop-container summary h3 {
  display: inline;
  margin: 0;
  font-size: 13px;
}
`;

  if (customScopedCssList.length === 0) {
    return baseCss;
  }
  return `${baseCss}\n${customScopedCssList.join('\n')}`;
}

export function extractStylesAndSanitizeHtml(rawHtml: string): {
  html: string;
  extractedCssList: string[];
} {
  const extractedCssList: string[] = [];
  const withoutStyles = rawHtml.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_, css) => {
    if (typeof css === 'string' && css.trim()) {
      extractedCssList.push(css.trim());
    }
    return '';
  });
  return {
    html: sanitizeHtmlFragment(withoutStyles),
    extractedCssList,
  };
}

