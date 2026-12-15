import {
  sanitizeHtmlFragment,
  STORY_UI_THEMES,
  type StoryThemePalette,
} from './storyHtmlRenderer';
import type { StoryUiThemeId } from '../types/models';

export interface InteractiveBridgeCommand {
  kind: 'send' | 'fill' | 'trigger' | 'toast' | 'option';
  text: string;
  rawCommand?: string;
}

export type RichContentSegment =
  | { type: 'text'; content: string }
  | { type: 'html'; html: string }
  | {
      type: 'sandbox';
      id: string;
      rawHtml: string;
      sharedCss: string;
    };

export interface ParsedRichContentResult {
  segments: RichContentSegment[];
  scopedStyles: string[];
  hasInteractiveSandbox: boolean;
}

const MAX_COMMAND_TEXT_LEN = 4000;
const MAX_STORAGE_KEYS = 48;

const STATIC_OR_INTERACTIVE_SCAN_TAGS = new Set([
  'style',
  'script',
  'div',
  'section',
  'article',
  'header',
  'footer',
  'aside',
  'main',
  'nav',
  'center',
  'details',
  'form',
  'input',
  'select',
  'textarea',
  'canvas',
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
  'h5',
  'h6',
  'p',
  'svg',
  'message',
  'scenario',
  'system',
  'status',
  'ticket',
  'board',
  'menu',
  'dialog',
]);

const VOID_TAGS = new Set([
  'br',
  'hr',
  'img',
  'wbr',
  'input',
  'meta',
  'link',
  'source',
  'track',
]);

const HARD_DROP_TAGS = new Set([
  'iframe',
  'object',
  'embed',
  'applet',
  'frame',
  'frameset',
  'base',
]);

function escapeScriptSafeJson(val: unknown): string {
  return JSON.stringify(val)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function findMatchingTagEnd(
  source: string,
  startIdx: number,
  tagName: string
): number {
  const openTagEnd = source.indexOf('>', startIdx);
  if (openTagEnd < 0) return -1;

  if (VOID_TAGS.has(tagName) || source[openTagEnd - 1] === '/') {
    return openTagEnd + 1;
  }

  // Raw text tags: <script> / <style> cannot contain nested same-name tags
  if (tagName === 'script' || tagName === 'style') {
    const closeRe = new RegExp(`</${tagName}\\s*>`, 'i');
    const rest = source.slice(openTagEnd + 1);
    const m = closeRe.exec(rest);
    if (!m) return source.length;
    return openTagEnd + 1 + m.index + m[0].length;
  }

  let depth = 1;
  const tagRe = new RegExp(`<(/?)(${tagName})(?=[\\s>/])[^>]*>`, 'gi');
  tagRe.lastIndex = openTagEnd + 1;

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

  return source.length;
}

export function containsInteractiveSandboxMarkup(rawHtml: string): boolean {
  if (!rawHtml || !rawHtml.trim()) return false;
  if (/<script\b/i.test(rawHtml)) return true;
  if (/\bon[a-z]{2,20}\s*=/i.test(rawHtml)) return true;
  if (/<(?:form|input|select|textarea|canvas)\b/i.test(rawHtml)) return true;
  if (/<!DOCTYPE\b|<html\b|<body\b/i.test(rawHtml)) return true;
  if (
    /\b(?:triggerSlash|TavernHelper|ST_API|MiniPhoneBridge|MufyBridge|sendMessage|sendToChat|sendChat)\b/i.test(
      rawHtml
    )
  ) {
    return true;
  }
  if (
    /\bdata-(?:send|say|message|command|slash|fill|input|prompt)\s*=/i.test(
      rawHtml
    )
  ) {
    return true;
  }
  if (/(?:mufy:\/\/|st:\/\/|#send:|#fill:|#slash:)/i.test(rawHtml)) {
    return true;
  }
  // CSS-driven interactive widgets or animations wrapped in <style>
  if (
    /<style\b/i.test(rawHtml) &&
    /(?:@keyframes|@import|:checked\b|input\b|transform:|animation:)/i.test(
      rawHtml
    )
  ) {
    return true;
  }
  return false;
}

export function containsRichHtmlCard(rawText: string): boolean {
  if (!rawText || !rawText.trim()) return false;
  if (/```(?:html|css)\s*\n/i.test(rawText)) return true;
  if (
    /<(?:div|section|article|aside|details|table|style|script|form|button|svg|message|scenario|system|status|ticket|board|menu|dialog|center|blockquote)\b[^>]*>/i.test(
      rawText
    )
  ) {
    return true;
  }
  return false;
}

interface RawChunk {
  kind: 'text' | 'style' | 'script' | 'html';
  content: string;
}

function scanChunkToRawPieces(chunk: string): RawChunk[] {
  const pieces: RawChunk[] = [];
  let cursor = 0;

  const pushText = (txt: string) => {
    if (!txt) return;
    const prev = pieces[pieces.length - 1];
    if (prev && prev.kind === 'text') {
      prev.content += txt;
    } else {
      pieces.push({ kind: 'text', content: txt });
    }
  };

  while (cursor < chunk.length) {
    const ltIdx = chunk.indexOf('<', cursor);
    if (ltIdx < 0) {
      pushText(chunk.slice(cursor));
      break;
    }

    const sliceFromLt = chunk.slice(ltIdx);

    // Handle HTML comments <!-- ... -->
    if (sliceFromLt.startsWith('<!--')) {
      const commentEnd = chunk.indexOf('-->', ltIdx + 4);
      if (commentEnd >= 0) {
        pushText(chunk.slice(cursor, ltIdx));
        cursor = commentEnd + 3;
        continue;
      }
    }

    // Handle <!DOCTYPE ...>
    if (/^<!doctype\b[^>]*>/i.test(sliceFromLt)) {
      const gt = chunk.indexOf('>', ltIdx);
      if (gt >= 0) {
        pushText(chunk.slice(cursor, ltIdx));
        cursor = gt + 1;
        continue;
      }
    }

    const tagMatch = sliceFromLt.match(
      /^<([a-zA-Z][a-zA-Z0-9-]*)(?=[\s>/])[^>]*>/
    );
    if (!tagMatch) {
      const nextLt = chunk.indexOf('<', ltIdx + 1);
      const endPos = nextLt < 0 ? chunk.length : nextLt;
      pushText(chunk.slice(cursor, endPos));
      cursor = endPos;
      continue;
    }

    const tagName = tagMatch[1].toLowerCase();
    if (
      !STATIC_OR_INTERACTIVE_SCAN_TAGS.has(tagName) &&
      !HARD_DROP_TAGS.has(tagName) &&
      tagName !== 'html' &&
      tagName !== 'head' &&
      tagName !== 'body'
    ) {
      const nextLt = chunk.indexOf('<', ltIdx + 1);
      const endPos = nextLt < 0 ? chunk.length : nextLt;
      pushText(chunk.slice(cursor, endPos));
      cursor = endPos;
      continue;
    }

    pushText(chunk.slice(cursor, ltIdx));

    const blockEnd = findMatchingTagEnd(chunk, ltIdx, tagName);
    if (blockEnd < 0) {
      pushText(chunk.slice(ltIdx));
      break;
    }

    const rawBlock = chunk.slice(ltIdx, blockEnd);
    cursor = blockEnd;

    if (HARD_DROP_TAGS.has(tagName)) {
      continue;
    }

    if (tagName === 'style') {
      const innerCss = rawBlock
        .replace(/^<style[^>]*>/i, '')
        .replace(/<\/style\s*>$/i, '')
        .trim();
      if (innerCss) {
        pieces.push({ kind: 'style', content: innerCss });
      }
      continue;
    }

    if (tagName === 'script') {
      pieces.push({ kind: 'script', content: rawBlock });
      continue;
    }

    pieces.push({ kind: 'html', content: rawBlock });
  }

  return pieces;
}

function unwrapFullHtmlDocument(rawHtml: string): {
  bodyHtml: string;
  headExtras: string;
} {
  let cleaned = rawHtml.replace(/<!DOCTYPE[^>]*>/gi, '');
  let headExtras = '';

  const headMatch = cleaned.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  if (headMatch) {
    const styleMatches = headMatch[1].match(/<style\b[^>]*>[\s\S]*?<\/style>/gi);
    if (styleMatches) {
      headExtras += styleMatches.join('\n');
    }
    const fontLinks = headMatch[1].match(
      /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']https:\/\/[^"'\s<>]+["'][^>]*>/gi
    );
    if (fontLinks) {
      headExtras += `\n${fontLinks.join('\n')}`;
    }
    cleaned = cleaned.replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, '');
  }

  const bodyMatch = cleaned.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    cleaned = bodyMatch[1];
  } else {
    cleaned = cleaned.replace(/<\/?(?:html|body)\b[^>]*>/gi, '');
  }

  return {
    bodyHtml: cleaned.trim(),
    headExtras: headExtras.trim(),
  };
}

export function parseRichContentForDisplay(
  rawText: string,
  scopeId: string
): ParsedRichContentResult {
  const source = String(rawText || '');
  if (!source.trim()) {
    return { segments: [], scopedStyles: [], hasInteractiveSandbox: false };
  }

  const rawPieces: RawChunk[] = [];
  const fenceRegex = /```(html|css)\s*\n([\s\S]*?)```/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(source)) !== null) {
    const before = source.slice(lastIndex, match.index);
    if (before.trim()) {
      rawPieces.push(...scanChunkToRawPieces(before));
    }
    const lang = match[1].toLowerCase();
    const inner = (match[2] ?? '').trim();
    if (lang === 'css') {
      if (inner) rawPieces.push({ kind: 'style', content: inner });
    } else if (inner) {
      rawPieces.push({ kind: 'html', content: inner });
    }
    lastIndex = fenceRegex.lastIndex;
  }

  const tail = source.slice(lastIndex);
  if (tail.trim()) {
    rawPieces.push(...scanChunkToRawPieces(tail));
  }

  // Collect all CSS from message-level <style> and ```css blocks so disconnected
  // style definitions still apply to both native HTML and sandbox cards.
  const collectedCss: string[] = [];
  for (const p of rawPieces) {
    if (p.kind === 'style') {
      collectedCss.push(p.content);
    } else if (p.kind === 'html') {
      const nestedRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
      let sm: RegExpExecArray | null;
      while ((sm = nestedRe.exec(p.content)) !== null) {
        if (sm[1]?.trim()) collectedCss.push(sm[1].trim());
      }
    }
  }

  // Merge adjacent html / style / script chunks (and whitespace-only text between them)
  // so SillyTavern/Mufy regex outputs like `<style>...</style>\n<div>...</div>\n<script>...</script>`
  // stay in one unified DOM sandbox.
  type BundledBlock =
    | { kind: 'text'; content: string }
    | { kind: 'bundle'; chunks: string[]; hasScriptOrInteractive: boolean };

  const bundled: BundledBlock[] = [];

  for (const piece of rawPieces) {
    if (piece.kind === 'text') {
      const trimmed = piece.content.trim();
      if (!trimmed) {
        // Whitespace-only gap between markup blocks stays transparent
        continue;
      }
      bundled.push({ kind: 'text', content: trimmed });
      continue;
    }

    if (piece.kind === 'style') {
      const last = bundled[bundled.length - 1];
      const wrapped = `<style>${piece.content}</style>`;
      if (last && last.kind === 'bundle') {
        last.chunks.push(wrapped);
      }
      // Note: message-level styles are already collected in `collectedCss`
      continue;
    }

    if (piece.kind === 'script') {
      // Attach to preceding bundle (even if trailing after prose so card scripts find their DOM)
      const targetBundle = [...bundled]
        .reverse()
        .find((b): b is Extract<BundledBlock, { kind: 'bundle' }> => b.kind === 'bundle');
      if (targetBundle) {
        targetBundle.chunks.push(piece.content);
        targetBundle.hasScriptOrInteractive = true;
      } else {
        bundled.push({
          kind: 'bundle',
          chunks: [piece.content],
          hasScriptOrInteractive: true,
        });
      }
      continue;
    }

    // piece.kind === 'html'
    const last = bundled[bundled.length - 1];
    const isInteractive = containsInteractiveSandboxMarkup(piece.content);
    if (last && last.kind === 'bundle') {
      last.chunks.push(piece.content);
      if (isInteractive) last.hasScriptOrInteractive = true;
    } else {
      bundled.push({
        kind: 'bundle',
        chunks: [piece.content],
        hasScriptOrInteractive: isInteractive,
      });
    }
  }

  const sharedCss = collectedCss.join('\n\n');
  const messageHasAdvancedCss =
    Boolean(sharedCss) &&
    /(?:@keyframes|@import|:checked\b|var\(--|linear-gradient|animation:|transition:)/i.test(
      sharedCss
    );

  const segments: RichContentSegment[] = [];
  let hasInteractiveSandbox = false;
  let sandboxSeq = 0;

  for (const block of bundled) {
    if (block.kind === 'text') {
      segments.push({ type: 'text', content: block.content });
      continue;
    }

    const combinedRaw = block.chunks.join('\n');
    const shouldUseSandbox =
      block.hasScriptOrInteractive ||
      containsInteractiveSandboxMarkup(combinedRaw) ||
      (messageHasAdvancedCss && /<(?:div|section|details|button|table)\b/i.test(combinedRaw));

    if (shouldUseSandbox) {
      hasInteractiveSandbox = true;
      sandboxSeq += 1;
      segments.push({
        type: 'sandbox',
        id: `${scopeId}_sbx_${sandboxSeq}`,
        rawHtml: combinedRaw,
        sharedCss,
      });
    } else {
      const safeHtml = sanitizeHtmlFragment(combinedRaw);
      if (safeHtml) {
        segments.push({ type: 'html', html: safeHtml });
      }
    }
  }

  return {
    segments,
    scopedStyles: collectedCss,
    hasInteractiveSandbox,
  };
}

export function resolveInteractiveBridgeCommand(payload: {
  action?: unknown;
  text?: unknown;
  command?: unknown;
}): InteractiveBridgeCommand | null {
  const clampText = (v: unknown): string =>
    typeof v === 'string'
      ? v.replace(/\0/g, '').trim().slice(0, MAX_COMMAND_TEXT_LEN)
      : '';

  const rawAction = typeof payload.action === 'string' ? payload.action : '';
  const text = clampText(payload.text);
  const command = clampText(payload.command);

  if (rawAction === 'trigger') {
    return { kind: 'trigger', text: '' };
  }

  if (rawAction === 'toast') {
    return text ? { kind: 'toast', text: text.slice(0, 220) } : null;
  }

  if (rawAction === 'fill') {
    return text ? { kind: 'fill', text } : null;
  }

  if (rawAction === 'option') {
    return text ? { kind: 'option', text } : null;
  }

  if (rawAction === 'send') {
    return text ? { kind: 'send', text } : null;
  }

  if (rawAction === 'slash' || command) {
    const rawCmd = command || text;
    if (!rawCmd) return null;
    // Parse SillyTavern slash command pipelines like "/send 你好 | /trigger"
    const parts = rawCmd
      .split(/\s*\|\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    let sendPayload = '';
    let fillPayload = '';
    let toastPayload = '';
    let hasTrigger = false;

    for (const part of parts) {
      if (/^\/trigger\b/i.test(part)) {
        hasTrigger = true;
        continue;
      }
      const sendAsMatch = part.match(
        /^\/sendas\s+(?:name=(?:"[^"]*"|'[^']*'|\S+)\s+)?([\s\S]+)$/i
      );
      if (sendAsMatch?.[1]) {
        sendPayload = sendPayload
          ? `${sendPayload}\n${sendAsMatch[1].trim()}`
          : sendAsMatch[1].trim();
        continue;
      }
      const sendMatch = part.match(/^\/(?:send|say)\s+([\s\S]+)$/i);
      if (sendMatch?.[1]) {
        sendPayload = sendPayload
          ? `${sendPayload}\n${sendMatch[1].trim()}`
          : sendMatch[1].trim();
        continue;
      }
      const inputMatch = part.match(/^\/(?:setinput|input)\s+([\s\S]+)$/i);
      if (inputMatch?.[1]) {
        fillPayload = inputMatch[1].trim();
        continue;
      }
      const echoMatch = part.match(/^\/(?:echo|sys|toast)\s+([\s\S]+)$/i);
      if (echoMatch?.[1]) {
        toastPayload = echoMatch[1].trim();
        continue;
      }
      // Unknown slash command: strip leading / if plain message-like text
      if (!part.startsWith('/')) {
        sendPayload = sendPayload ? `${sendPayload}\n${part}` : part;
      }
    }

    if (sendPayload) {
      return {
        kind: 'send',
        text: sendPayload.slice(0, MAX_COMMAND_TEXT_LEN),
        rawCommand: rawCmd,
      };
    }
    if (fillPayload) {
      return {
        kind: 'fill',
        text: fillPayload.slice(0, MAX_COMMAND_TEXT_LEN),
        rawCommand: rawCmd,
      };
    }
    if (hasTrigger) {
      return { kind: 'trigger', text: '', rawCommand: rawCmd };
    }
    if (toastPayload) {
      return {
        kind: 'toast',
        text: toastPayload.slice(0, 220),
        rawCommand: rawCmd,
      };
    }

    // Fallback: if rawCmd is non-slash plain action
    const cleanFallback = rawCmd.replace(/^\/[a-z0-9_-]+\s*/i, '').trim();
    if (cleanFallback) {
      return {
        kind: 'send',
        text: cleanFallback.slice(0, MAX_COMMAND_TEXT_LEN),
        rawCommand: rawCmd,
      };
    }
    return null;
  }

  return null;
}

export function resolveSandboxPalette(params: {
  themeId?: StoryUiThemeId;
  customPalette?: Partial<StoryThemePalette>;
  isDark?: boolean;
}): StoryThemePalette {
  const base =
    (params.themeId && STORY_UI_THEMES[params.themeId]) ||
    (params.isDark ? STORY_UI_THEMES.midnight_theater : STORY_UI_THEMES.cream_journal);
  return {
    ...base,
    ...params.customPalette,
  };
}

export function buildInteractiveCardSandboxHtml(params: {
  rawHtml: string;
  sharedCss?: string;
  bridgeToken: string;
  palette: StoryThemePalette;
  charName?: string;
  userName?: string;
  initialStorage?: Record<string, string>;
}): string {
  const { bodyHtml, headExtras } = unwrapFullHtmlDocument(params.rawHtml);
  const p = params.palette;

  const limitedStorage: Record<string, string> = {};
  if (params.initialStorage) {
    let count = 0;
    for (const [k, v] of Object.entries(params.initialStorage)) {
      if (count >= MAX_STORAGE_KEYS) break;
      if (typeof k === 'string' && typeof v === 'string' && k.length <= 120) {
        limitedStorage[k] = v.slice(0, 4000);
        count += 1;
      }
    }
  }

  const bridgeBootstrap = `(function () {
  var TOKEN = ${escapeScriptSafeJson(params.bridgeToken)};
  var CTX = ${escapeScriptSafeJson({
    charName: params.charName || 'TA',
    userName: params.userName || '我',
  })};
  var memStore = ${escapeScriptSafeJson(limitedStorage)};

  function postBridge(type, payload) {
    try {
      var msg = Object.assign({ __mpCardBridge: true, token: TOKEN, type: type }, payload || {});
      window.parent.postMessage(msg, '*');
    } catch (e) {}
  }

  // Safe localStorage / sessionStorage polyfill inside opaque sandbox
  function createStorageShim(persistParent) {
    return {
      getItem: function (key) {
        var k = String(key);
        return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null;
      },
      setItem: function (key, value) {
        var k = String(key).slice(0, 120);
        var v = String(value == null ? '' : value).slice(0, 4000);
        memStore[k] = v;
        if (persistParent) {
          postBridge('storage:set', { key: k, value: v });
        }
      },
      removeItem: function (key) {
        var k = String(key);
        delete memStore[k];
        if (persistParent) {
          postBridge('storage:remove', { key: k });
        }
      },
      clear: function () {
        memStore = {};
      },
      key: function (idx) {
        var keys = Object.keys(memStore);
        return idx >= 0 && idx < keys.length ? keys[idx] : null;
      },
      get length() {
        return Object.keys(memStore).length;
      }
    };
  }

  var safeLocal = createStorageShim(true);
  var safeSession = createStorageShim(false);
  try {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: safeLocal });
  } catch (e) {}
  try {
    Object.defineProperty(window, 'sessionStorage', { configurable: true, value: safeSession });
  } catch (e) {}

  function normalizeText(v) {
    if (v == null) return '';
    return String(v).replace(/\\0/g, '').trim();
  }

  var bridge = {
    send: function (text) {
      var t = normalizeText(text);
      if (!t) return;
      postBridge('command', { action: 'send', text: t });
    },
    fill: function (text) {
      var t = normalizeText(text);
      if (!t) return;
      postBridge('command', { action: 'fill', text: t });
    },
    option: function (text) {
      var t = normalizeText(text);
      if (!t) return;
      postBridge('command', { action: 'option', text: t });
    },
    slash: function (command) {
      var c = normalizeText(command);
      if (!c) return Promise.resolve('');
      postBridge('command', { action: 'slash', command: c });
      return Promise.resolve('');
    },
    trigger: function () {
      postBridge('command', { action: 'trigger', text: '' });
    },
    toast: function (msg) {
      var t = normalizeText(msg);
      if (!t) return;
      postBridge('command', { action: 'toast', text: t });
    },
    getContext: function () {
      return Object.assign({}, CTX);
    },
    storage: {
      get: function (k, fb) {
        var val = safeLocal.getItem(k);
        return val !== null ? val : (fb !== undefined ? fb : '');
      },
      set: function (k, v) {
        safeLocal.setItem(k, v);
      }
    }
  };

  window.MiniPhoneBridge = bridge;
  window.MufyBridge = bridge;
  window.triggerSlash = function (cmd) { return bridge.slash(cmd); };
  window.TavernHelper = {
    triggerSlash: function (cmd) { return bridge.slash(cmd); },
    sendChatAs: function (_role, text) { bridge.send(text); return Promise.resolve(); },
    setInput: function (text) { bridge.fill(text); },
    getVariables: function () { return Object.assign({}, memStore); },
    replaceVariables: function (vars) {
      if (vars && typeof vars === 'object') {
        Object.keys(vars).forEach(function (k) {
          safeLocal.setItem(k, typeof vars[k] === 'string' ? vars[k] : JSON.stringify(vars[k]));
        });
      }
    },
    substitudeMacros: function (str) {
      return String(str || '')
        .replace(/\\{\\{\\s*char\\s*\\}\\}/gi, CTX.charName)
        .replace(/\\{\\{\\s*user\\s*\\}\\}/gi, CTX.userName);
    }
  };
  window.ST_API = window.TavernHelper;
  window.sendMessage = window.sendMessage || function (t) { bridge.send(t); };
  window.sendToChat = window.sendToChat || function (t) { bridge.send(t); };
  window.sendChat = window.sendChat || function (t) { bridge.send(t); };
  window.fillInput = window.fillInput || function (t) { bridge.fill(t); };
  window.reply = window.reply || function (t) { bridge.send(t); };
  window.choose = window.choose || function (t) { bridge.option(t); };
  window.send = window.send || function (t) { bridge.send(t); };

  try {
    window.alert = function (msg) { bridge.toast(msg); };
    window.open = function () { bridge.toast('沙盒模式已拦截外部弹窗'); return null; };
  } catch (e) {}

  // Declarative attribute / link / option click bridge
  document.addEventListener('click', function (ev) {
    var target = ev.target && ev.target.closest ? ev.target : null;
    if (!target) return;

    var cmdEl = target.closest('[data-send],[data-say],[data-message],[data-prompt],[data-fill],[data-input],[data-command],[data-slash]');
    if (cmdEl) {
      var rawSend = cmdEl.getAttribute('data-send') || cmdEl.getAttribute('data-say') || cmdEl.getAttribute('data-message') || cmdEl.getAttribute('data-prompt');
      var rawFill = cmdEl.getAttribute('data-fill') || cmdEl.getAttribute('data-input');
      var rawSlash = cmdEl.getAttribute('data-command') || cmdEl.getAttribute('data-slash');
      if (rawSlash != null) {
        ev.preventDefault();
        bridge.slash(rawSlash || cmdEl.textContent || '');
        return;
      }
      if (rawFill != null) {
        ev.preventDefault();
        bridge.fill(rawFill || cmdEl.textContent || '');
        return;
      }
      if (rawSend != null) {
        ev.preventDefault();
        bridge.send(rawSend || cmdEl.textContent || '');
        return;
      }
    }

    var optEl = target.closest('[data-story-option],[data-option],[data-choice],.story-option,.choice-btn,.mufy-option,.option-btn,.story-options button,.choices button,.story-options a,.choices a');
    if (optEl) {
      ev.preventDefault();
      var optText = optEl.getAttribute('data-story-option') || optEl.getAttribute('data-option') || optEl.getAttribute('data-choice') || optEl.textContent || '';
      var cleanedOpt = String(optText).replace(/\\s+/g, ' ').trim();
      if (cleanedOpt) bridge.option(cleanedOpt);
      return;
    }

    var anchor = target.closest('a[href]');
    if (anchor) {
      var href = anchor.getAttribute('href') || '';
      if (/^(?:mufy|st):\\/\\//i.test(href) || /^#(?:send|fill|slash):/i.test(href)) {
        ev.preventDefault();
        try {
          if (href.indexOf('#send:') === 0) bridge.send(decodeURIComponent(href.slice(6)));
          else if (href.indexOf('#fill:') === 0) bridge.fill(decodeURIComponent(href.slice(6)));
          else if (href.indexOf('#slash:') === 0) bridge.slash(decodeURIComponent(href.slice(7)));
          else {
            var qIdx = href.indexOf('?');
            var qs = qIdx >= 0 ? new URLSearchParams(href.slice(qIdx + 1)) : null;
            var txt = qs ? (qs.get('text') || qs.get('msg') || qs.get('cmd') || '') : '';
            if (/\\/fill/i.test(href)) bridge.fill(txt);
            else if (/\\/slash/i.test(href)) bridge.slash(txt);
            else bridge.send(txt || anchor.textContent || '');
          }
        } catch (e) {}
        return;
      }
      // Prevent top-level navigation inside tiny card frame
      if (!href.startsWith('#')) {
        ev.preventDefault();
      }
    }

    var toggleTrigger = target.closest('[data-toggle], .collapsible-header, .letter-header, .diary-header, .note-header, .panel-header');
    if (toggleTrigger) {
      var card = toggleTrigger.closest('.letter-card, .letter-box, .diary-card, .note-card, .memo-card, .status-panel, .collapsible, [data-collapsible]');
      if (card) {
        var collapsed = card.classList.toggle('is-collapsed');
        toggleTrigger.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        scheduleHeightReport();
      }
    }
  });

  // Auto-height reporting
  var lastHeight = 0;
  var rafId = null;
  function reportHeight() {
    rafId = null;
    try {
      var root = document.getElementById('mp-card-root');
      var h1 = root ? Math.ceil(root.getBoundingClientRect().height) : 0;
      var h2 = document.body ? document.body.scrollHeight : 0;
      var h3 = document.documentElement ? document.documentElement.scrollHeight : 0;
      var next = Math.max(h1, h2, h3, 44);
      if (Math.abs(next - lastHeight) >= 2) {
        lastHeight = next;
        postBridge('resize', { height: next });
      }
    } catch (e) {}
  }
  function scheduleHeightReport() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(reportHeight);
  }

  window.addEventListener('DOMContentLoaded', function () {
    reportHeight();
    setTimeout(reportHeight, 80);
    setTimeout(reportHeight, 320);
    if (typeof ResizeObserver !== 'undefined') {
      var ro = new ResizeObserver(scheduleHeightReport);
      if (document.body) ro.observe(document.body);
      var root = document.getElementById('mp-card-root');
      if (root) ro.observe(root);
    }
    if (typeof MutationObserver !== 'undefined' && document.body) {
      var mo = new MutationObserver(scheduleHeightReport);
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
    }
  });
  window.addEventListener('load', scheduleHeightReport);
  document.addEventListener('load', function (e) {
    if (e.target && e.target.tagName === 'IMG') scheduleHeightReport();
  }, true);
})();`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline' https: data:; img-src https: http: data: blob:; font-src https: data:; media-src https: data: blob:; connect-src 'none'; form-action 'none'; frame-src 'none';" />
${headExtras}
<style>
  :root {
    --mp-bg: ${escapeHtmlAttr(p.bg)};
    --mp-surface: ${escapeHtmlAttr(p.surface)};
    --mp-border: ${escapeHtmlAttr(p.border)};
    --mp-accent: ${escapeHtmlAttr(p.accent)};
    --mp-accent-soft: ${escapeHtmlAttr(p.accentSoft)};
    --mp-text: ${escapeHtmlAttr(p.text)};
    --mp-muted: ${escapeHtmlAttr(p.muted)};
    --story-bg: ${escapeHtmlAttr(p.bg)};
    --story-surface: ${escapeHtmlAttr(p.surface)};
    --story-border: ${escapeHtmlAttr(p.border)};
    --story-accent: ${escapeHtmlAttr(p.accent)};
    --story-accent-soft: ${escapeHtmlAttr(p.accentSoft)};
    --story-text: ${escapeHtmlAttr(p.text)};
    --story-muted: ${escapeHtmlAttr(p.muted)};
  }
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: var(--story-text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    font-size: 14px;
    line-height: 1.65;
    overflow-x: hidden;
  }
  #mp-card-root {
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    padding: 2px 0;
  }
  #mp-card-root img { max-width: 100%; height: auto; border-radius: 10px; }
  #mp-card-root button { font-family: inherit; }
  #mp-card-root .is-collapsed .letter-content,
  #mp-card-root .is-collapsed .diary-content,
  #mp-card-root .is-collapsed .note-content,
  #mp-card-root .is-collapsed .panel-body,
  #mp-card-root .is-collapsed .card-body { display: none; }
</style>
${params.sharedCss?.trim() ? `<style>\n${params.sharedCss.replace(/<\/style/gi, '\\3c /style')}\n</style>` : ''}
<script>
${bridgeBootstrap}
</script>
</head>
<body>
<div id="mp-card-root">${bodyHtml}</div>
</body>
</html>`;
}
