import type {
  ApiProxyMode,
  ChatApiProfile,
  ChatApiProtocol,
  ChatPreset,
  ImageApiSettings,
  VoiceApiSettings,
} from '../types/models';
import {
  executeUnifiedChatRequest,
  extractDetailedApiError,
  readSseOrJsonPayload,
  smartFetch,
} from './apiTransportEngine';
import {
  cleanTextForTts,
  extractModelReplyText,
  normalizeChatCompletionsUrl,
  normalizeImagesUrl,
  normalizeMiniMaxT2aUrl,
  normalizeModelsUrl,
  normalizeTtsUrl,
  resolveApiProtocol,
} from './sillyTavernEngine';

function buildModelsFallbackUrls(
  rawUrl: string,
  protocol: 'openai' | 'gemini' | 'claude'
): string[] {
  const candidates: string[] = [];
  const primary = normalizeModelsUrl(rawUrl, protocol);
  if (primary) candidates.push(primary);

  try {
    const parsed = new URL(rawUrl.trim());
    const originV1 = `${parsed.origin}/v1/models${parsed.search}`;
    if (!candidates.includes(originV1) && protocol !== 'gemini') {
      candidates.push(originV1);
    }
    const originModels = `${parsed.origin}/models${parsed.search}`;
    if (!candidates.includes(originModels) && protocol !== 'gemini') {
      candidates.push(originModels);
    }
  } catch {
    // Ignore invalid URL parse
  }

  return candidates;
}

export async function fetchModelsFromApi(
  apiUrl: string,
  apiKey: string,
  options?: {
    protocol?: ChatApiProtocol;
    proxyMode?: ApiProxyMode;
  }
): Promise<{ ok: true; models: string[]; viaProxy?: boolean } | { ok: false; error: string }> {
  const raw = apiUrl.trim();
  const key = apiKey.trim();
  if (!raw) {
    return { ok: false, error: '请先填写 API 接口地址' };
  }
  if (!key) {
    return { ok: false, error: '请先填写 API Key' };
  }

  const protocol = resolveApiProtocol(raw, options?.protocol ?? 'auto');
  const proxyMode: ApiProxyMode = options?.proxyMode ?? 'auto';
  const candidateUrls = buildModelsFallbackUrls(raw, protocol);

  let lastError = '拉取模型失败';
  try {
    for (const targetUrl of candidateUrls) {
      const headers: Record<string, string> = {};
      if (protocol === 'gemini') {
        if (!/[?&]key=/i.test(targetUrl)) {
          headers['x-goog-api-key'] = key;
        }
      } else if (protocol === 'claude') {
        headers['x-api-key'] = key;
        headers['anthropic-version'] = '2023-06-01';
        headers['anthropic-dangerous-direct-browser-access'] = 'true';
      } else {
        headers.Authorization = `Bearer ${key}`;
      }

      let { response, viaProxy } = await smartFetch(
        targetUrl,
        { method: 'GET', headers },
        proxyMode
      );

      // Some Claude relays expect Bearer instead of x-api-key on /v1/models
      if (protocol === 'claude' && (response.status === 401 || response.status === 403)) {
        const retryRes = await smartFetch(
          targetUrl,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${key}`,
              'anthropic-version': '2023-06-01',
            },
          },
          proxyMode
        );
        response = retryRes.response;
        viaProxy = retryRes.viaProxy;
      }

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        lastError = extractDetailedApiError(response.status, errBody);
        if (response.status === 404 || response.status === 405) {
          continue;
        }
        return { ok: false, error: lastError };
      }

      const rawText = await response.text();
      let json: any = null;
      try {
        json = JSON.parse(rawText);
      } catch {
        lastError = '接口返回的模型列表不是有效 JSON 格式';
        continue;
      }

      const rawItems: Array<{ id?: string; name?: string } | string> = Array.isArray(json)
        ? json
        : Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.models)
            ? json.models
            : [];

      const rawList = rawItems.map((item) => {
        const name = typeof item === 'string' ? item : item?.id || item?.name || '';
        return name.replace(/^models\//i, '').trim();
      });

      const models = Array.from(new Set(rawList.filter(Boolean)));
      if (models.length === 0) {
        return { ok: false, error: '接口成功响应但未返回可用模型列表' };
      }
      return { ok: true, models, viaProxy };
    }

    return { ok: false, error: lastError };
  } catch (err) {
    return {
      ok: false,
      error: `拉取模型请求失败：${err instanceof Error ? err.message : '请检查地址或转发设置'}`,
    };
  }
}

export async function testChatApiConnection(
  profile: ChatApiProfile,
  options?: {
    storyPreset?: ChatPreset | null;
  }
): Promise<
  | {
      ok: true;
      message: string;
      compatApplied: string[];
      viaProxy: boolean;
      protocol: 'openai' | 'gemini' | 'claude';
    }
  | { ok: false; error: string }
> {
  const rawUrl = profile.apiUrl.trim();
  const key = profile.apiKey.trim();
  const model = profile.model.trim();
  if (!rawUrl || !key || !model) {
    return { ok: false, error: '请填写完整的接口地址、Key 与模型名称' };
  }

  const startedAt = Date.now();
  const preset = options?.storyPreset;

  // Test with multi-system + Story Preset parameters so "Test OK -> Story fails" is caught upfront!
  const res = await executeUnifiedChatRequest({
    rawUrl,
    apiKey: key,
    model,
    protocol: profile.protocol ?? 'auto',
    proxyMode: profile.useProxy ?? 'auto',
    useStream: profile.useStream ?? true,
    autoCompatRetry: profile.autoCompatRetry ?? true,
    temperature: preset?.temperature ?? profile.temperature ?? 0.8,
    topP: preset?.topP ?? profile.topP ?? 0.95,
    maxTokens: 48,
    presencePenalty: preset?.presencePenalty ?? 0,
    frequencyPenalty: preset?.frequencyPenalty ?? 0,
    messages: [
      { role: 'system', content: '你是一个连通性与剧情参数测试助手。' },
      { role: 'system', content: '请简短回复“ok”。' },
      { role: 'user', content: 'ping' },
    ],
  });

  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  const elapsed = Date.now() - startedAt;
  const protoLabel =
    res.protocol === 'gemini' ? 'Gemini' : res.protocol === 'claude' ? 'Claude' : 'OpenAI兼容';
  const modeNote = res.viaProxy ? ' · 本地转发' : ' · 直连';
  const compatNote =
    res.compatApplied.length > 0 ? `（已自动兼容：${res.compatApplied.join('、')}）` : ' · 剧情参数兼容通过';

  return {
    ok: true,
    message: `${res.text ? '连接正常' : '接口响应成功'} (${elapsed}ms · ${protoLabel}${modeNote})${compatNote}`,
    compatApplied: res.compatApplied,
    viaProxy: res.viaProxy,
    protocol: res.protocol,
  };
}

function extractImageFromChatContent(text: string): string | null {
  if (!text) return null;
  const dataUriMatch = text.match(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/);
  if (dataUriMatch) return dataUriMatch[0];

  const mdImgMatch = text.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i);
  if (mdImgMatch) return mdImgMatch[1];

  const bareUrlMatch = text.match(/https?:\/\/\S+\.(?:png|jpe?g|webp|gif)(?:\?\S*)?/i);
  if (bareUrlMatch) return bareUrlMatch[0];

  return null;
}

function sizeToAspectRatio(size: string): string | undefined {
  const s = size.trim();
  if (!s || s === 'none' || s === 'auto') return undefined;
  if (/^\d+:\d+$/.test(s)) return s;
  if (s === '1024x1024') return '1:1';
  if (s === '768x1024' || s === '1024x1365') return '3:4';
  if (s === '1024x768' || s === '1365x1024') return '4:3';
  if (s === '1024x1792' || s === '720x1280') return '9:16';
  if (s === '1792x1024' || s === '1280x720') return '16:9';
  return undefined;
}

function aspectRatioToPixelSize(size: string): string | undefined {
  const s = size.trim();
  if (!s || s === 'none' || s === 'auto') return undefined;
  if (/^\d+x\d+$/i.test(s)) return s;
  if (s === '1:1') return '1024x1024';
  if (s === '3:4') return '768x1024';
  if (s === '4:3') return '1024x768';
  if (s === '9:16') return '720x1280';
  if (s === '16:9') return '1280x720';
  return undefined;
}

function isNanoBananaOrGeminiImageModel(model: string): boolean {
  return /(?:banana|gemini.*image|imagen)/i.test(model.trim());
}

function extractImageUrlFromJsonPayload(json: Record<string, any>): string | null {
  // 1. OpenAI Images API format
  const firstData = Array.isArray(json.data) ? json.data[0] : undefined;
  if (firstData?.url) return String(firstData.url);
  if (firstData?.b64_json) {
    return `data:image/png;base64,${String(firstData.b64_json)}`;
  }

  // 2. Proxy / Fal / OpenRouter / SD-style images[] array
  const firstImage = Array.isArray(json.images) ? json.images[0] : undefined;
  if (typeof firstImage === 'string' && firstImage) {
    return firstImage.startsWith('http') || firstImage.startsWith('data:')
      ? firstImage
      : `data:image/png;base64,${firstImage}`;
  }
  if (firstImage?.image_url?.url) return String(firstImage.image_url.url);
  if (firstImage?.url) return String(firstImage.url);
  if (firstImage?.b64_json) {
    return `data:image/png;base64,${String(firstImage.b64_json)}`;
  }

  // 3. Stability / NovelAI artifacts[] format
  const firstArtifact = Array.isArray(json.artifacts) ? json.artifacts[0] : undefined;
  if (firstArtifact?.base64) {
    return `data:image/png;base64,${String(firstArtifact.base64)}`;
  }

  // 4. Gemini GenerateContent native image format
  if (Array.isArray(json.candidates)) {
    for (const cand of json.candidates) {
      const parts = cand?.content?.parts;
      if (Array.isArray(parts)) {
        for (const p of parts) {
          if (p?.inlineData?.data) {
            const mime = p.inlineData.mimeType || 'image/png';
            return `data:${mime};base64,${String(p.inlineData.data)}`;
          }
          if (p?.fileData?.fileUri) {
            return String(p.fileData.fileUri);
          }
        }
      }
    }
  }

  // 5. OpenAI Chat-based image relay (choices[0].message.images[] or content[])
  if (Array.isArray(json.choices)) {
    for (const ch of json.choices) {
      const msg = ch?.message ?? ch?.delta;
      if (Array.isArray(msg?.images) && msg.images[0]) {
        const img0 = msg.images[0];
        if (typeof img0 === 'string') return img0;
        if (img0?.image_url?.url) return String(img0.image_url.url);
        if (img0?.url) return String(img0.url);
      }
      if (Array.isArray(msg?.content)) {
        for (const part of msg.content) {
          if (part?.type === 'image_url' && part?.image_url?.url) {
            return String(part.image_url.url);
          }
          if (part?.inlineData?.data) {
            const mime = part.inlineData.mimeType || 'image/png';
            return `data:${mime};base64,${String(part.inlineData.data)}`;
          }
        }
      }
    }
  }

  // 6. Direct top-level image url / base64
  if (typeof json.url === 'string' && json.url) return json.url;
  if (typeof json.image === 'string' && json.image) {
    return json.image.startsWith('http') || json.image.startsWith('data:')
      ? json.image
      : `data:image/png;base64,${json.image}`;
  }

  // 7. Markdown / dataURI inside text reply
  const textContent = extractModelReplyText(json);
  const extractedImg = extractImageFromChatContent(textContent);
  if (extractedImg) return extractedImg;

  return null;
}

export async function generateImageViaApi(
  settings: ImageApiSettings,
  prompt: string,
  options?: { allowDisabledForTest?: boolean }
): Promise<{ ok: true; url: string; note?: string } | { ok: false; error: string }> {
  if (!options?.allowDisabledForTest && !settings.enabled) {
    return { ok: false, error: '请先在「设置 → 绘图 API」开启并配置接口' };
  }
  const rawUrl = settings.apiUrl.trim();
  const key = settings.apiKey.trim();
  const model = settings.model.trim();
  const cleanPrompt = prompt.trim();
  const proxyMode: ApiProxyMode = settings.useProxy ?? 'auto';
  const provider = settings.provider || 'auto';

  if (!rawUrl || !key) {
    return { ok: false, error: '请先完善绘图 API 的接口地址与 Key' };
  }
  if (!cleanPrompt) {
    return { ok: false, error: '请输入画面描述' };
  }

  const normalizedUrl = normalizeImagesUrl(rawUrl, provider, model);
  const isGeminiEndpoint =
    provider === 'gemini_native' || /:(stream)?generatecontent(?:\?|$)/i.test(normalizedUrl);
  const isChatEndpoint =
    provider === 'chat_proxy' || /\/chat\/completions(?:\?|$)/i.test(normalizedUrl);
  const isSiliconFlow =
    provider === 'siliconflow' || /siliconflow\.cn/i.test(rawUrl);

  const sendImageRequest = async (
    targetUrl: string,
    mode: 'openai' | 'chat' | 'gemini' | 'siliconflow',
    minimalBody = false
  ): Promise<{ ok: true; url: string } | { ok: false; status: number; error: string; rawText: string }> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    let bodyObj: Record<string, unknown>;

    if (mode === 'gemini') {
      if (!/[?&]key=/i.test(targetUrl)) {
        headers['x-goog-api-key'] = key;
      }
      const ratio = sizeToAspectRatio(settings.size || '');
      bodyObj = {
        contents: [{ role: 'user', parts: [{ text: cleanPrompt }] }],
        generationConfig: {
          responseModalities: ['IMAGE', 'TEXT'],
          ...(ratio && !minimalBody ? { imageConfig: { aspectRatio: ratio } } : {}),
        },
      };
    } else if (mode === 'chat') {
      headers.Authorization = `Bearer ${key}`;
      const ratio = sizeToAspectRatio(settings.size || '');
      const promptWithRatio =
        ratio && !minimalBody
          ? `${cleanPrompt}\n(Aspect ratio: ${ratio})`
          : cleanPrompt;
      bodyObj = {
        model: model || 'nano-banana',
        messages: [{ role: 'user', content: promptWithRatio }],
      };
    } else if (mode === 'siliconflow') {
      headers.Authorization = `Bearer ${key}`;
      const pxSize = aspectRatioToPixelSize(settings.size || '');
      bodyObj = {
        model: model || 'black-forest-labs/FLUX.1-schnell',
        prompt: cleanPrompt,
        ...(!minimalBody && pxSize ? { image_size: pxSize } : {}),
      };
    } else {
      headers.Authorization = `Bearer ${key}`;
      const rawSize = (settings.size || '').trim();
      const nanoModel = isNanoBananaOrGeminiImageModel(model);
      const pxSize = aspectRatioToPixelSize(rawSize);
      const ratio = sizeToAspectRatio(rawSize);

      bodyObj = {
        prompt: cleanPrompt,
        ...(model ? { model } : { model: 'dall-e-3' }),
      };
      if (!minimalBody) {
        if (!nanoModel) {
          bodyObj.n = 1;
        }
        if (rawSize && rawSize !== 'none' && rawSize !== 'auto') {
          if (nanoModel && /^\d+:\d+$/.test(rawSize)) {
            bodyObj.aspect_ratio = rawSize;
          } else if (nanoModel && ratio) {
            bodyObj.aspect_ratio = ratio;
          } else if (pxSize) {
            bodyObj.size = pxSize;
          }
        }
      }
    }

    let { response } = await smartFetch(
      targetUrl,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyObj),
      },
      proxyMode
    );

    // Some relay stations expose Gemini :generateContent behind Bearer auth instead of x-goog-api-key
    if (mode === 'gemini' && (response.status === 401 || response.status === 403) && !/googleapis\.com/i.test(targetUrl)) {
      const retry = await smartFetch(
        targetUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify(bodyObj),
        },
        proxyMode
      );
      response = retry.response;
    }

    if (!response.ok) {
      const rawErr = await response.text().catch(() => '');
      return {
        ok: false,
        status: response.status,
        error: extractDetailedApiError(response.status, rawErr),
        rawText: rawErr,
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.startsWith('image/')) {
      const blob = await response.blob();
      return { ok: true, url: URL.createObjectURL(blob) };
    }

    if (mode === 'chat' || contentType.includes('text/event-stream')) {
      const parsed = await readSseOrJsonPayload(response);
      if (parsed.images[0]) return { ok: true, url: parsed.images[0] };
      if (parsed.rawJson && typeof parsed.rawJson === 'object') {
        const fromObj = extractImageUrlFromJsonPayload(parsed.rawJson as Record<string, any>);
        if (fromObj) return { ok: true, url: fromObj };
      }
      const fromText = extractImageFromChatContent(parsed.text);
      if (fromText) return { ok: true, url: fromText };
      if (parsed.streamError) {
        return {
          ok: false,
          status: 400,
          error: parsed.streamError,
          rawText: parsed.streamError,
        };
      }
      return {
        ok: false,
        status: 200,
        error: parsed.text
          ? `模型仅返回了文字而无图片：${parsed.text.slice(0, 120)}`
          : '接口响应成功但未提取到图片链接或 Base64',
        rawText: parsed.text,
      };
    }

    const json = (await response.json()) as Record<string, any>;
    const extracted = extractImageUrlFromJsonPayload(json);
    if (extracted) return { ok: true, url: extracted };

    return {
      ok: false,
      status: 200,
      error: '接口响应成功但未返回可识别的图片字段',
      rawText: JSON.stringify(json).slice(0, 200),
    };
  };

  try {
    const primaryMode: 'openai' | 'chat' | 'gemini' | 'siliconflow' = isGeminiEndpoint
      ? 'gemini'
      : isChatEndpoint
        ? 'chat'
        : isSiliconFlow
          ? 'siliconflow'
          : 'openai';

    const first = await sendImageRequest(normalizedUrl, primaryMode, false);
    if (first.ok) {
      return { ok: true, url: first.url };
    }

    // Retry 1: If standard OpenAI/Gemini/SiliconFlow rejected size/n/aspect_ratio (400/422), retry minimal payload without size/n
    if ((first.status === 400 || first.status === 422) && primaryMode !== 'chat') {
      const minimalRetry = await sendImageRequest(normalizedUrl, primaryMode, true);
      if (minimalRetry.ok) {
        return {
          ok: true,
          url: minimalRetry.url,
          note: '已自动省略不兼容的尺寸/数量参数并生图成功',
        };
      }

      // Retry 2: In auto mode (especially Nano-Banana / relay), fallback to /chat/completions if /images/generations fails
      if (
        (provider === 'auto' || provider === 'custom') &&
        primaryMode === 'openai' &&
        (minimalRetry.status === 400 ||
          minimalRetry.status === 404 ||
          minimalRetry.status === 405 ||
          minimalRetry.status === 501 ||
          isNanoBananaOrGeminiImageModel(model))
      ) {
        const chatUrl = normalizeChatCompletionsUrl(rawUrl, 'openai', model);
        if (chatUrl && chatUrl !== normalizedUrl) {
          const chatFallback = await sendImageRequest(chatUrl, 'chat', true);
          if (chatFallback.ok) {
            return {
              ok: true,
              url: chatFallback.url,
              note: '已自动切换为对话生图模式 (/chat/completions) 生图成功',
            };
          }
          return {
            ok: false,
            error: `${minimalRetry.error}（自动尝试对话生图模式亦失败：${chatFallback.error}）`,
          };
        }
      }

      return { ok: false, error: minimalRetry.error };
    }

    // Retry for 404/405/501 in auto mode (e.g. relay doesn't have /images/generations, uses /chat/completions for nano-banana)
    if (
      (provider === 'auto' || provider === 'custom') &&
      primaryMode === 'openai' &&
      (first.status === 404 || first.status === 405 || first.status === 501)
    ) {
      const chatUrl = normalizeChatCompletionsUrl(rawUrl, 'openai', model);
      if (chatUrl && chatUrl !== normalizedUrl) {
        const chatFallback = await sendImageRequest(chatUrl, 'chat', true);
        if (chatFallback.ok) {
          return {
            ok: true,
            url: chatFallback.url,
            note: '已自动通过对话生图通道生图成功',
          };
        }
      }
    }

    return { ok: false, error: first.error };
  } catch (err) {
    return {
      ok: false,
      error: `绘图接口请求失败：${err instanceof Error ? err.message : '请检查地址或转发模式'}`,
    };
  }
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/\s+/g, '');
  const len = Math.floor(clean.length / 2);
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function synthesizeSpeechViaApi(
  settings: VoiceApiSettings,
  text: string
): Promise<{ ok: true; audioUrl: string } | { ok: false; error: string }> {
  if (!settings.enabled) {
    return { ok: false, error: '语音 API 未启用' };
  }
  const rawUrl = settings.apiUrl.trim();
  const key = settings.apiKey.trim();
  const cleanText = cleanTextForTts(text);
  if (!rawUrl || !key) {
    return { ok: false, error: '请先完善语音 API 的接口地址与 Key' };
  }
  if (!cleanText) {
    return { ok: false, error: '可朗读的语音内容为空' };
  }

  try {
    if (settings.provider === 'minimax') {
      const targetUrl = normalizeMiniMaxT2aUrl(rawUrl, settings.groupId);

      const { response } = await smartFetch(
        targetUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: settings.model.trim() || 'speech-01-turbo',
            text: cleanText,
            stream: false,
            voice_setting: {
              voice_id: settings.voiceId.trim() || 'male-qn-qingse',
              speed: settings.speed || 1,
              vol: 1,
              pitch: 0,
            },
            audio_setting: {
              sample_rate: 32000,
              format: 'mp3',
            },
          }),
        },
        'auto'
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        return { ok: false, error: extractDetailedApiError(response.status, errText) };
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('audio') || contentType.includes('octet-stream')) {
        const blob = await response.blob();
        return { ok: true, audioUrl: URL.createObjectURL(blob) };
      }

      const json = (await response.json()) as {
        data?: { audio?: string; audio_file?: string };
        audio_file?: string;
        audio_url?: string;
        base_resp?: { status_code?: number; status_msg?: string };
      };

      if (json.base_resp?.status_code && json.base_resp.status_code !== 0) {
        return {
          ok: false,
          error: json.base_resp.status_msg || 'MiniMax 接口返回错误',
        };
      }

      const fileUrl = json.data?.audio_file || json.audio_file || json.audio_url;
      if (fileUrl) {
        return { ok: true, audioUrl: fileUrl };
      }

      const rawAudio = json.data?.audio?.trim();
      if (rawAudio) {
        if (/^[0-9a-fA-F]+$/.test(rawAudio)) {
          const bytes = hexToBytes(rawAudio);
          const buffer = new ArrayBuffer(bytes.byteLength);
          new Uint8Array(buffer).set(bytes);
          const blob = new Blob([buffer], { type: 'audio/mpeg' });
          return { ok: true, audioUrl: URL.createObjectURL(blob) };
        }
        return { ok: true, audioUrl: `data:audio/mp3;base64,${rawAudio}` };
      }

      return { ok: false, error: '语音接口未返回音频数据' };
    }

    // OpenAI TTS compatible (/audio/speech)
    const targetUrl = normalizeTtsUrl(rawUrl);
    const { response } = await smartFetch(
      targetUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: settings.model.trim() || 'tts-1',
          input: cleanText,
          voice: settings.voiceId.trim() || 'alloy',
          speed: settings.speed || 1,
        }),
      },
      'auto'
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return { ok: false, error: extractDetailedApiError(response.status, errText) };
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = (await response.json()) as Record<string, any>;
      const urlVal = json.audio_url || json.url || json.data?.audio_file;
      if (typeof urlVal === 'string' && urlVal) {
        return { ok: true, audioUrl: urlVal };
      }
      const b64 = json.audio || json.data?.audio;
      if (typeof b64 === 'string' && b64) {
        return {
          ok: true,
          audioUrl: b64.startsWith('data:') ? b64 : `data:audio/mp3;base64,${b64}`,
        };
      }
      return { ok: false, error: '语音接口未返回可用音频数据' };
    }

    const blob = await response.blob();
    return { ok: true, audioUrl: URL.createObjectURL(blob) };
  } catch (err) {
    return {
      ok: false,
      error: `语音接口请求失败：${err instanceof Error ? err.message : '请检查网络或转发设置'}`,
    };
  }
}
