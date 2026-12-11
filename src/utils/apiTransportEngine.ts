import type { ApiProxyMode, ChatApiProtocol } from '../types/models';
import {
  extractModelReplyText,
  normalizeChatCompletionsUrl,
  resolveApiProtocol,
  type ResolvedApiProtocol,
} from './sillyTavernEngine';

export interface UnifiedChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface UnifiedTokenUsage {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  totalTokens: number;
  isEstimated: boolean;
}

export interface SmartFetchResult {
  response: Response;
  viaProxy: boolean;
}

export interface UnifiedChatResult {
  ok: true;
  text: string;
  reasoning?: string;
  usage: UnifiedTokenUsage;
  viaProxy: boolean;
  protocol: ResolvedApiProtocol;
  endpointUrl: string;
  compatApplied: string[];
}

export interface UnifiedChatError {
  ok: false;
  error: string;
  status?: number;
  rawDetail?: string;
  endpointUrl?: string;
  viaProxy?: boolean;
}

export function isLikelyLocalTargetUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1'
    ) {
      return true;
    }
    if (/^10\./.test(host) || /^192\.168\./.test(host)) return true;
    const m172 = host.match(/^172\.(\d+)\./);
    if (m172) {
      const n = Number(m172[1]);
      if (n >= 16 && n <= 31) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function smartFetch(
  targetUrl: string,
  init: RequestInit,
  proxyMode: ApiProxyMode = 'auto'
): Promise<SmartFetchResult> {
  const cleanTarget = targetUrl.trim();
  const isLocal = isLikelyLocalTargetUrl(cleanTarget);
  const canUseProxyEndpoint =
    typeof window !== 'undefined' && /^https?:/i.test(window.location.origin);

  const shouldTryProxyFirst =
    canUseProxyEndpoint &&
    !isLocal &&
    (proxyMode === 'proxy' || proxyMode === 'auto');

  if (shouldTryProxyFirst) {
    try {
      const proxyHeaders = new Headers(init.headers);
      proxyHeaders.set('X-Proxy-Target', cleanTarget);
      proxyHeaders.set('X-Requested-With', 'MiniPhoneClient');

      const proxyRes = await fetch('/api/proxy', {
        method: init.method || 'GET',
        headers: proxyHeaders,
        body: init.body,
        signal: init.signal,
      });

      const contentType = (proxyRes.headers.get('content-type') || '').toLowerCase();
      // If hosted on static-only environment where /api/proxy does not exist (SPA fallback HTML or 404/405), fallback to direct fetch
      const proxyUnavailable =
        proxyMode === 'auto' &&
        (proxyRes.status === 404 ||
          proxyRes.status === 405 ||
          (contentType.includes('text/html') && proxyRes.status === 200));

      if (!proxyUnavailable) {
        return { response: proxyRes, viaProxy: true };
      }
    } catch (err) {
      if (proxyMode === 'proxy') {
        throw err;
      }
      // Fall through to direct fetch when auto mode cannot reach /api/proxy
    }
  }

  const directRes = await fetch(cleanTarget, init);
  return { response: directRes, viaProxy: false };
}

export function extractDetailedApiError(status: number, rawBody: string): string {
  const trimmed = (rawBody || '').trim();
  if (!trimmed) {
    if (status === 401) return `HTTP 401：API Key 无效或未授权`;
    if (status === 402) return `HTTP 402：账户余额不足`;
    if (status === 403) return `HTTP 403：无权访问该接口或模型被渠道限制`;
    if (status === 404) return `HTTP 404：接口路径或模型不存在（请检查接口地址后缀）`;
    if (status === 429) return `HTTP 429：请求过于频繁或并发受限（限流）`;
    if (status >= 500) return `HTTP ${status}：上游服务器或中转渠道异常`;
    return `HTTP ${status}：请求被接口拒绝`;
  }

  let parsedMsg = '';
  try {
    const data = JSON.parse(trimmed) as Record<string, any>;
    const candidate =
      data?.error?.message ??
      data?.error?.msg ??
      data?.error?.detail ??
      (typeof data?.error === 'string' ? data.error : '') ??
      data?.message ??
      data?.msg ??
      data?.detail ??
      (Array.isArray(data?.errors) ? data.errors[0]?.message : '') ??
      '';
    if (candidate) {
      parsedMsg = String(candidate).trim();
    }
  } catch {
    if (/<!doctype html|<html/i.test(trimmed)) {
      const stripped = trimmed
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      parsedMsg = stripped.slice(0, 180);
    } else {
      parsedMsg = trimmed.slice(0, 220);
    }
  }

  if (!parsedMsg) {
    return `HTTP ${status}`;
  }
  const cleanMsg = parsedMsg.replace(/\s+/g, ' ').slice(0, 220);
  return `HTTP ${status}：${cleanMsg}`;
}

function estimateTokensSimple(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  let cjk = 0;
  for (let i = 0; i < clean.length; i += 1) {
    if (clean.charCodeAt(i) > 0x2e80) cjk += 1;
  }
  const other = clean.length - cjk;
  return Math.max(1, Math.ceil(cjk * 1.45 + other / 3.6));
}

function estimateMessagesTokensSimple(messages: UnifiedChatMessage[]): number {
  return messages.reduce((sum, m) => sum + estimateTokensSimple(m.content) + 4, 3);
}

export interface ParsedUnifiedPayload {
  text: string;
  reasoning: string;
  images: string[];
  rawJson: unknown;
  usage?: UnifiedTokenUsage;
  streamError?: string;
}

function collectImagesFromUnknown(node: unknown, out: string[]) {
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, any>;
  if (Array.isArray(obj.images)) {
    for (const img of obj.images) {
      if (typeof img === 'string' && img) out.push(img);
      else if (img?.image_url?.url) out.push(String(img.image_url.url));
      else if (img?.url) out.push(String(img.url));
      else if (img?.b64_json) out.push(`data:image/png;base64,${String(img.b64_json)}`);
    }
  }
  if (Array.isArray(obj.candidates)) {
    for (const cand of obj.candidates) {
      const parts = cand?.content?.parts;
      if (Array.isArray(parts)) {
        for (const p of parts) {
          if (p?.inlineData?.data) {
            const mime = p.inlineData.mimeType || 'image/png';
            out.push(`data:${mime};base64,${String(p.inlineData.data)}`);
          }
        }
      }
    }
  }
  if (Array.isArray(obj.choices)) {
    for (const c of obj.choices) {
      const msg = c?.message ?? c?.delta;
      if (Array.isArray(msg?.images)) {
        for (const img of msg.images) {
          if (typeof img === 'string' && img) out.push(img);
          else if (img?.image_url?.url) out.push(String(img.image_url.url));
          else if (img?.url) out.push(String(img.url));
        }
      }
      if (Array.isArray(msg?.content)) {
        for (const part of msg.content) {
          if (part?.type === 'image_url' && part?.image_url?.url) {
            out.push(String(part.image_url.url));
          } else if (part?.inlineData?.data) {
            const mime = part.inlineData.mimeType || 'image/png';
            out.push(`data:${mime};base64,${String(part.inlineData.data)}`);
          }
        }
      }
    }
  }
}

export async function readSseOrJsonPayload(
  response: Response,
  messagesForEstimate: UnifiedChatMessage[] = []
): Promise<ParsedUnifiedPayload> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawText = await response.text();
  const trimmed = rawText.trim();

  const looksLikeSse =
    contentType.includes('text/event-stream') ||
    /^data:\s*/m.test(trimmed) ||
    /^event:\s*/m.test(trimmed);

  if (looksLikeSse) {
    let textAcc = '';
    let reasoningAcc = '';
    const images: string[] = [];
    let lastJson: any = null;
    let promptTokens = 0;
    let completionTokens = 0;
    let cachedTokens = 0;
    let totalTokens = 0;
    let streamError = '';

    const lines = rawText.split(/\r?\n/);
    for (const line of lines) {
      const cleanLine = line.trim();
      if (!cleanLine || cleanLine.startsWith(':') || cleanLine.startsWith('event:')) {
        continue;
      }
      if (!cleanLine.startsWith('data:')) continue;
      const payloadStr = cleanLine.slice(5).trim();
      if (!payloadStr || payloadStr === '[DONE]') continue;

      try {
        const chunk = JSON.parse(payloadStr) as Record<string, any>;
        lastJson = chunk;

        if (chunk?.error?.message) {
          streamError = String(chunk.error.message);
          continue;
        }

        collectImagesFromUnknown(chunk, images);

        // OpenAI SSE delta
        if (Array.isArray(chunk.choices) && chunk.choices[0]) {
          const ch = chunk.choices[0];
          const delta = ch.delta ?? ch.message ?? {};
          if (typeof delta.content === 'string') {
            textAcc += delta.content;
          } else if (Array.isArray(delta.content)) {
            for (const part of delta.content) {
              if (typeof part === 'string') textAcc += part;
              else if (typeof part?.text === 'string') textAcc += part.text;
            }
          } else if (typeof ch.text === 'string') {
            textAcc += ch.text;
          }
          if (typeof delta.reasoning_content === 'string') {
            reasoningAcc += delta.reasoning_content;
          }
        }

        // Anthropic SSE delta
        if (chunk.type === 'content_block_delta' && chunk.delta) {
          if (typeof chunk.delta.text === 'string') textAcc += chunk.delta.text;
          if (typeof chunk.delta.thinking === 'string') reasoningAcc += chunk.delta.thinking;
        }
        if (chunk.type === 'message_start' && chunk.message?.usage) {
          promptTokens = Number(chunk.message.usage.input_tokens ?? promptTokens);
        }
        if (chunk.type === 'message_delta' && chunk.usage) {
          completionTokens = Number(chunk.usage.output_tokens ?? completionTokens);
        }

        // Gemini SSE chunk
        if (Array.isArray(chunk.candidates) && chunk.candidates[0]?.content?.parts) {
          for (const part of chunk.candidates[0].content.parts) {
            if (part?.thought && typeof part?.text === 'string') {
              reasoningAcc += part.text;
            } else if (typeof part?.text === 'string') {
              textAcc += part.text;
            }
          }
        }

        const u = chunk.usage ?? chunk.usageMetadata;
        if (u && typeof u === 'object') {
          promptTokens = Number(u.prompt_tokens ?? u.input_tokens ?? u.promptTokenCount ?? promptTokens);
          completionTokens = Number(
            u.completion_tokens ?? u.output_tokens ?? u.candidatesTokenCount ?? completionTokens
          );
          cachedTokens = Number(
            u.prompt_tokens_details?.cached_tokens ??
              u.prompt_cache_hit_tokens ??
              u.cache_read_input_tokens ??
              u.cachedContentTokenCount ??
              cachedTokens
          );
          totalTokens = Number(u.total_tokens ?? u.totalTokenCount ?? totalTokens);
        }
      } catch {
        // Ignore malformed partial SSE keep-alive lines
      }
    }

    const finalText = textAcc.trim() || reasoningAcc.trim();
    const estPrompt = estimateMessagesTokensSimple(messagesForEstimate);
    const estCompletion = estimateTokensSimple(finalText);
    const hasRealUsage = promptTokens > 0 || completionTokens > 0;

    return {
      text: finalText,
      reasoning: reasoningAcc.trim(),
      images,
      rawJson: lastJson,
      streamError: !finalText && streamError ? streamError : undefined,
      usage: {
        promptTokens: promptTokens || estPrompt,
        completionTokens: completionTokens || estCompletion,
        cachedTokens: Math.max(0, cachedTokens),
        totalTokens:
          totalTokens || (promptTokens || estPrompt) + (completionTokens || estCompletion),
        isEstimated: !hasRealUsage,
      },
    };
  }

  if (!trimmed) {
    return {
      text: '',
      reasoning: '',
      images: [],
      rawJson: null,
    };
  }

  let parsedJson: unknown = null;
  try {
    parsedJson = JSON.parse(trimmed);
  } catch {
    return {
      text: '',
      reasoning: '',
      images: [],
      rawJson: null,
      streamError: trimmed.slice(0, 180),
    };
  }

  const obj = parsedJson as Record<string, any>;
  if (obj?.error?.message) {
    return {
      text: '',
      reasoning: '',
      images: [],
      rawJson: parsedJson,
      streamError: String(obj.error.message),
    };
  }

  const images: string[] = [];
  collectImagesFromUnknown(parsedJson, images);
  const extracted = extractModelReplyText(parsedJson);

  const u = obj?.usage ?? obj?.usageMetadata;
  const estPrompt = estimateMessagesTokensSimple(messagesForEstimate);
  const estCompletion = estimateTokensSimple(extracted);
  let usage: UnifiedTokenUsage = {
    promptTokens: estPrompt,
    completionTokens: estCompletion,
    cachedTokens: 0,
    totalTokens: estPrompt + estCompletion,
    isEstimated: true,
  };
  if (u && typeof u === 'object') {
    const pt = Number(u.prompt_tokens ?? u.input_tokens ?? u.promptTokenCount ?? 0);
    const ct = Number(u.completion_tokens ?? u.output_tokens ?? u.candidatesTokenCount ?? 0);
    const cache = Number(
      u.prompt_tokens_details?.cached_tokens ??
        u.prompt_cache_hit_tokens ??
        u.cache_read_input_tokens ??
        u.cachedContentTokenCount ??
        0
    );
    const tt = Number(u.total_tokens ?? u.totalTokenCount ?? pt + ct);
    if (pt > 0 || ct > 0) {
      usage = {
        promptTokens: pt || estPrompt,
        completionTokens: ct || estCompletion,
        cachedTokens: Math.max(0, cache),
        totalTokens: tt || (pt || estPrompt) + (ct || estCompletion),
        isEstimated: false,
      };
    }
  }

  return {
    text: extracted,
    reasoning: '',
    images,
    rawJson: parsedJson,
    usage,
  };
}

export function normalizeMessagesForRelay(
  rawMessages: UnifiedChatMessage[],
  mode: 'gentle' | 'strict' | 'no_system'
): UnifiedChatMessage[] {
  const cleaned = rawMessages
    .map((m) => ({
      role: (m.role === 'assistant' || m.role === 'system' ? m.role : 'user') as
        | 'system'
        | 'user'
        | 'assistant',
      content: typeof m.content === 'string' ? m.content.trim() : String(m.content ?? '').trim(),
    }))
    .filter((m) => m.content.length > 0);

  if (mode === 'gentle') {
    return cleaned.length > 0 ? cleaned : [{ role: 'user', content: '你好' }];
  }

  const systemParts: string[] = [];
  const dialogTurns: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (const m of cleaned) {
    if (m.role === 'system') {
      systemParts.push(m.content);
    } else {
      const last = dialogTurns[dialogTurns.length - 1];
      if (last && last.role === m.role) {
        last.content = `${last.content}\n\n${m.content}`;
      } else {
        dialogTurns.push({ role: m.role, content: m.content });
      }
    }
  }

  const mergedSystem = systemParts.join('\n\n').trim();

  if (mode === 'no_system') {
    if (mergedSystem) {
      if (dialogTurns.length > 0 && dialogTurns[0].role === 'user') {
        dialogTurns[0].content = `${mergedSystem}\n\n---\n\n${dialogTurns[0].content}`;
      } else {
        dialogTurns.unshift({ role: 'user', content: mergedSystem });
      }
    }
    if (dialogTurns.length === 0) {
      dialogTurns.push({ role: 'user', content: '请开始。' });
    }
    return dialogTurns;
  }

  // strict mode: single leading system + alternating user/assistant
  const result: UnifiedChatMessage[] = [];
  if (mergedSystem) {
    result.push({ role: 'system', content: mergedSystem });
  }
  if (dialogTurns.length === 0) {
    result.push({ role: 'user', content: '请开始。' });
  } else {
    if (dialogTurns[0].role === 'assistant') {
      result.push({ role: 'user', content: '（继续）' });
    }
    for (const turn of dialogTurns) {
      result.push(turn);
    }
  }
  return result;
}

function isReasoningStyleModel(model: string): boolean {
  return /\b(?:o1|o3|o4|gpt-5|deepseek-reasoner|deepseek-r1|qwq)\b/i.test(model);
}

export async function executeUnifiedChatRequest(params: {
  rawUrl: string;
  apiKey: string;
  model: string;
  messages: UnifiedChatMessage[];
  protocol?: ChatApiProtocol;
  proxyMode?: ApiProxyMode;
  useStream?: boolean;
  autoCompatRetry?: boolean;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  presencePenalty?: number;
  frequencyPenalty?: number;
}): Promise<UnifiedChatResult | UnifiedChatError> {
  const rawUrl = params.rawUrl.trim();
  const apiKey = params.apiKey.trim();
  const model = params.model.trim();
  const protocol = resolveApiProtocol(rawUrl, params.protocol ?? 'auto');
  const proxyMode: ApiProxyMode = params.proxyMode ?? 'auto';
  const endpointUrl = normalizeChatCompletionsUrl(rawUrl, protocol, model);

  if (!endpointUrl || !apiKey || !model) {
    return {
      ok: false,
      error: '请先在「设置 → 聊天 API」中填写完整的接口地址、Key 与模型名称',
    };
  }

  const compatApplied: string[] = [];
  const allowCompatRetry = params.autoCompatRetry !== false;

  const dispatchOnce = async (opts: {
    messageMode: 'gentle' | 'strict' | 'no_system';
    stream: boolean;
    omitPenalties: boolean;
    omitTopP: boolean;
    omitTemperature: boolean;
    useMaxCompletionTokens: boolean;
  }): Promise<
    | { ok: true; payload: ParsedUnifiedPayload; viaProxy: boolean; usedUrl: string }
    | { ok: false; status: number; detail: string; rawText: string; viaProxy: boolean; usedUrl: string }
  > => {
    const normalizedMsgs = normalizeMessagesForRelay(params.messages, opts.messageMode);
    let targetUrl = endpointUrl;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    let bodyObj: Record<string, unknown>;

    if (protocol === 'gemini') {
      if (opts.stream && /:generateContent(?:\?|$)/i.test(targetUrl)) {
        targetUrl = targetUrl.replace(/:generateContent/i, ':streamGenerateContent');
        targetUrl += targetUrl.includes('?') ? '&alt=sse' : '?alt=sse';
      } else if (!opts.stream && /:streamGenerateContent/i.test(targetUrl)) {
        targetUrl = targetUrl
          .replace(/:streamGenerateContent/i, ':generateContent')
          .replace(/[?&]alt=sse/i, '');
      }
      if (!/[?&]key=/i.test(targetUrl)) {
        headers['x-goog-api-key'] = apiKey;
      }

      const sysTexts: string[] = [];
      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
      for (const m of normalizedMsgs) {
        if (m.role === 'system') {
          sysTexts.push(m.content);
        } else {
          contents.push({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          });
        }
      }
      if (contents.length === 0) {
        contents.push({ role: 'user', parts: [{ text: '请开始。' }] });
      }
      const genCfg: Record<string, unknown> = {};
      if (!opts.omitTemperature && typeof params.temperature === 'number') {
        genCfg.temperature = params.temperature;
      }
      if (!opts.omitTopP && typeof params.topP === 'number') {
        genCfg.topP = params.topP;
      }
      if (typeof params.maxTokens === 'number' && params.maxTokens > 0) {
        genCfg.maxOutputTokens = params.maxTokens;
      }

      bodyObj = {
        contents,
        ...(sysTexts.length > 0
          ? { systemInstruction: { parts: [{ text: sysTexts.join('\n\n') }] } }
          : {}),
        ...(Object.keys(genCfg).length > 0 ? { generationConfig: genCfg } : {}),
      };
    } else if (protocol === 'claude') {
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
      headers['anthropic-dangerous-direct-browser-access'] = 'true';

      const sysTexts: string[] = [];
      const claudeMsgs: Array<{ role: 'user' | 'assistant'; content: string }> = [];
      for (const m of normalizedMsgs) {
        if (m.role === 'system') {
          sysTexts.push(m.content);
        } else {
          claudeMsgs.push({ role: m.role, content: m.content });
        }
      }
      if (claudeMsgs.length === 0) {
        claudeMsgs.push({ role: 'user', content: '请开始。' });
      }

      bodyObj = {
        model,
        max_tokens: Math.max(256, params.maxTokens ?? 2048),
        messages: claudeMsgs,
        ...(sysTexts.length > 0 ? { system: sysTexts.join('\n\n') } : {}),
        ...(!opts.omitTemperature && typeof params.temperature === 'number'
          ? { temperature: Math.min(1, Math.max(0, params.temperature)) }
          : {}),
        ...(opts.stream ? { stream: true } : {}),
      };
    } else {
      headers.Authorization = `Bearer ${apiKey}`;
      bodyObj = {
        model,
        messages: normalizedMsgs,
        ...(opts.stream ? { stream: true } : {}),
      };

      if (!opts.omitTemperature && typeof params.temperature === 'number') {
        bodyObj.temperature = params.temperature;
      }
      if (!opts.omitTopP && typeof params.topP === 'number') {
        bodyObj.top_p = params.topP;
      }
      if (typeof params.maxTokens === 'number' && params.maxTokens > 0) {
        if (opts.useMaxCompletionTokens) {
          bodyObj.max_completion_tokens = params.maxTokens;
        } else {
          bodyObj.max_tokens = params.maxTokens;
        }
      }
      if (!opts.omitPenalties) {
        if (typeof params.presencePenalty === 'number' && params.presencePenalty !== 0) {
          bodyObj.presence_penalty = params.presencePenalty;
        }
        if (typeof params.frequencyPenalty === 'number' && params.frequencyPenalty !== 0) {
          bodyObj.frequency_penalty = params.frequencyPenalty;
        }
      }
    }

    const { response, viaProxy } = await smartFetch(
      targetUrl,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyObj),
      },
      proxyMode
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        ok: false,
        status: response.status,
        detail: extractDetailedApiError(response.status, errText),
        rawText: errText,
        viaProxy,
        usedUrl: targetUrl,
      };
    }

    const payload = await readSseOrJsonPayload(response, normalizedMsgs);
    if (payload.streamError && !payload.text) {
      return {
        ok: false,
        status: response.status,
        detail: payload.streamError,
        rawText: payload.streamError,
        viaProxy,
        usedUrl: targetUrl,
      };
    }

    return { ok: true, payload, viaProxy, usedUrl: targetUrl };
  };

  try {
    const reasoningModel = isReasoningStyleModel(model);
    const initialStream = params.useStream ?? false;

    const firstAttempt = await dispatchOnce({
      messageMode: protocol === 'openai' ? 'gentle' : 'strict',
      stream: initialStream,
      omitPenalties: reasoningModel,
      omitTopP: reasoningModel || protocol === 'claude',
      omitTemperature: false,
      useMaxCompletionTokens: false,
    });

    if (firstAttempt.ok) {
      return {
        ok: true,
        text: firstAttempt.payload.text,
        reasoning: firstAttempt.payload.reasoning || undefined,
        usage: firstAttempt.payload.usage ?? {
          promptTokens: estimateMessagesTokensSimple(params.messages),
          completionTokens: estimateTokensSimple(firstAttempt.payload.text),
          cachedTokens: 0,
          totalTokens:
            estimateMessagesTokensSimple(params.messages) +
            estimateTokensSimple(firstAttempt.payload.text),
          isEstimated: true,
        },
        viaProxy: firstAttempt.viaProxy,
        protocol,
        endpointUrl: firstAttempt.usedUrl,
        compatApplied,
      };
    }

    const errLower = `${firstAttempt.detail} ${firstAttempt.rawText}`.toLowerCase();
    const shouldRetryCompat =
      allowCompatRetry &&
      (firstAttempt.status === 400 ||
        firstAttempt.status === 422 ||
        (initialStream && (firstAttempt.status === 502 || firstAttempt.status === 504 || firstAttempt.status === 200)));

    if (!shouldRetryCompat) {
      return {
        ok: false,
        error: firstAttempt.detail,
        status: firstAttempt.status,
        rawDetail: firstAttempt.rawText,
        endpointUrl: firstAttempt.usedUrl,
        viaProxy: firstAttempt.viaProxy,
      };
    }

    const needMaxCompletionTokens = /max_completion_tokens/.test(errLower);
    const needOmitTemp = /temperature.*(?:unsupported|not supported|only 1|must be 1)/i.test(
      errLower
    );
    const needNoSystem =
      /(?:system|developer).*(?:not supported|not enabled|invalid role|must be)/i.test(errLower);

    compatApplied.push('已精简不兼容采样参数并规范化消息序列');
    if (initialStream) compatApplied.push('已切换非流式兜底');
    if (needMaxCompletionTokens) compatApplied.push('已改用 max_completion_tokens');
    if (needOmitTemp) compatApplied.push('已省略 temperature');
    if (needNoSystem) compatApplied.push('已将 system 指令合入首条消息');

    const secondAttempt = await dispatchOnce({
      messageMode: needNoSystem ? 'no_system' : 'strict',
      stream: false,
      omitPenalties: true,
      omitTopP: true,
      omitTemperature: needOmitTemp,
      useMaxCompletionTokens: needMaxCompletionTokens,
    });

    if (secondAttempt.ok) {
      return {
        ok: true,
        text: secondAttempt.payload.text,
        reasoning: secondAttempt.payload.reasoning || undefined,
        usage: secondAttempt.payload.usage ?? {
          promptTokens: estimateMessagesTokensSimple(params.messages),
          completionTokens: estimateTokensSimple(secondAttempt.payload.text),
          cachedTokens: 0,
          totalTokens:
            estimateMessagesTokensSimple(params.messages) +
            estimateTokensSimple(secondAttempt.payload.text),
          isEstimated: true,
        },
        viaProxy: secondAttempt.viaProxy,
        protocol,
        endpointUrl: secondAttempt.usedUrl,
        compatApplied,
      };
    }

    // Pass 3: If Pass 2 used 'strict' and still got 400, try 'no_system' once
    if (!needNoSystem && (secondAttempt.status === 400 || secondAttempt.status === 422)) {
      const thirdAttempt = await dispatchOnce({
        messageMode: 'no_system',
        stream: false,
        omitPenalties: true,
        omitTopP: true,
        omitTemperature: true,
        useMaxCompletionTokens: needMaxCompletionTokens || /max_completion_tokens/.test(secondAttempt.rawText),
      });
      if (thirdAttempt.ok) {
        compatApplied.push('已合并 system 到 user 首条消息');
        return {
          ok: true,
          text: thirdAttempt.payload.text,
          reasoning: thirdAttempt.payload.reasoning || undefined,
          usage: thirdAttempt.payload.usage ?? {
            promptTokens: estimateMessagesTokensSimple(params.messages),
            completionTokens: estimateTokensSimple(thirdAttempt.payload.text),
            cachedTokens: 0,
            totalTokens:
              estimateMessagesTokensSimple(params.messages) +
              estimateTokensSimple(thirdAttempt.payload.text),
            isEstimated: true,
          },
          viaProxy: thirdAttempt.viaProxy,
          protocol,
          endpointUrl: thirdAttempt.usedUrl,
          compatApplied,
        };
      }
      return {
        ok: false,
        error: thirdAttempt.detail,
        status: thirdAttempt.status,
        rawDetail: thirdAttempt.rawText,
        endpointUrl: thirdAttempt.usedUrl,
        viaProxy: thirdAttempt.viaProxy,
      };
    }

    return {
      ok: false,
      error: secondAttempt.detail,
      status: secondAttempt.status,
      rawDetail: secondAttempt.rawText,
      endpointUrl: secondAttempt.usedUrl,
      viaProxy: secondAttempt.viaProxy,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    return {
      ok: false,
      error: msg
        ? `网络请求失败：${msg}`
        : '网络请求失败，请检查接口地址、Key 或切换“本地转发/直连”模式',
      endpointUrl,
    };
  }
}
