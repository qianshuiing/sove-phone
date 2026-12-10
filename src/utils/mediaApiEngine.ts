import type {
  ChatApiProfile,
  ImageApiSettings,
  VoiceApiSettings,
} from '../types/models';
import {
  cleanTextForTts,
  extractModelReplyText,
  normalizeChatCompletionsUrl,
  normalizeImagesUrl,
  normalizeMiniMaxT2aUrl,
  normalizeModelsUrl,
  normalizeTtsUrl,
} from './sillyTavernEngine';

export async function fetchModelsFromApi(
  apiUrl: string,
  apiKey: string
): Promise<{ ok: true; models: string[] } | { ok: false; error: string }> {
  const modelsUrl = normalizeModelsUrl(apiUrl);
  const key = apiKey.trim();
  if (!modelsUrl) {
    return { ok: false, error: '请先填写 API 接口地址' };
  }
  if (!key) {
    return { ok: false, error: '请先填写 API Key' };
  }

  try {
    const response = await fetch(modelsUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
      },
    });
    if (!response.ok) {
      return { ok: false, error: `拉取模型失败 (${response.status})` };
    }
    const json = (await response.json()) as {
      data?: Array<{ id?: string; name?: string }>;
      models?: Array<{ id?: string; name?: string } | string>;
    };

    const rawList = Array.isArray(json.data)
      ? json.data.map((item) => item.id || item.name || '')
      : Array.isArray(json.models)
        ? json.models.map((item) =>
            typeof item === 'string' ? item : item.id || item.name || ''
          )
        : [];

    const models = Array.from(new Set(rawList.map((m) => m.trim()).filter(Boolean)));
    if (models.length === 0) {
      return { ok: false, error: '接口未返回可用模型列表' };
    }
    return { ok: true, models };
  } catch {
    return { ok: false, error: '网络异常或接口不支持跨域拉取模型' };
  }
}

export async function testChatApiConnection(
  profile: ChatApiProfile
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const url = normalizeChatCompletionsUrl(profile.apiUrl);
  const key = profile.apiKey.trim();
  const model = profile.model.trim();
  if (!url || !key || !model) {
    return { ok: false, error: '请填写完整的接口地址、Key 与模型名称' };
  }

  const startedAt = Date.now();
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 16,
        temperature: profile.temperature,
      }),
    });
    if (!response.ok) {
      return { ok: false, error: `连接失败 (${response.status})` };
    }
    const json = (await response.json()) as unknown;
    const elapsed = Date.now() - startedAt;
    const reply = extractModelReplyText(json);
    return {
      ok: true,
      message: reply ? `连接正常 (${elapsed}ms)` : `接口响应成功 (${elapsed}ms)`,
    };
  } catch {
    return { ok: false, error: '网络请求失败，请检查地址或跨域设置' };
  }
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

export async function generateImageViaApi(
  settings: ImageApiSettings,
  prompt: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!settings.enabled) {
    return { ok: false, error: '请先在「设置 → 绘图 API」开启并配置接口' };
  }
  const url = normalizeImagesUrl(settings.apiUrl);
  const key = settings.apiKey.trim();
  const cleanPrompt = prompt.trim();
  if (!url || !key) {
    return { ok: false, error: '请先完善绘图 API 的接口地址与 Key' };
  }
  if (!cleanPrompt) {
    return { ok: false, error: '请输入画面描述' };
  }

  try {
    const isChatImageProxy = /\/chat\/completions$/i.test(url);
    const body: Record<string, unknown> = isChatImageProxy
      ? {
          model: settings.model.trim() || 'dall-e-3',
          messages: [{ role: 'user', content: cleanPrompt }],
        }
      : {
          prompt: cleanPrompt,
          n: 1,
          ...(settings.model.trim() ? { model: settings.model.trim() } : {}),
          ...(settings.size.trim() ? { size: settings.size.trim() } : {}),
        };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return { ok: false, error: `生图请求失败 (${response.status})` };
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.startsWith('image/')) {
      const blob = await response.blob();
      return { ok: true, url: URL.createObjectURL(blob) };
    }

    const json = (await response.json()) as Record<string, any>;

    // 1. OpenAI Images API format
    const firstData = Array.isArray(json.data) ? json.data[0] : undefined;
    if (firstData?.url) return { ok: true, url: String(firstData.url) };
    if (firstData?.b64_json) {
      return { ok: true, url: `data:image/png;base64,${String(firstData.b64_json)}` };
    }

    // 2. Proxy / Fal / SD-style images[] array
    const firstImage = Array.isArray(json.images) ? json.images[0] : undefined;
    if (typeof firstImage === 'string' && firstImage) {
      return {
        ok: true,
        url: firstImage.startsWith('http') || firstImage.startsWith('data:')
          ? firstImage
          : `data:image/png;base64,${firstImage}`,
      };
    }
    if (firstImage?.url) return { ok: true, url: String(firstImage.url) };
    if (firstImage?.b64_json) {
      return { ok: true, url: `data:image/png;base64,${String(firstImage.b64_json)}` };
    }

    // 3. Stability / NovelAI artifacts[] format
    const firstArtifact = Array.isArray(json.artifacts) ? json.artifacts[0] : undefined;
    if (firstArtifact?.base64) {
      return { ok: true, url: `data:image/png;base64,${String(firstArtifact.base64)}` };
    }

    // 4. Direct top-level image url / base64
    if (typeof json.url === 'string' && json.url) return { ok: true, url: json.url };
    if (typeof json.image === 'string' && json.image) {
      return {
        ok: true,
        url: json.image.startsWith('http') || json.image.startsWith('data:')
          ? json.image
          : `data:image/png;base64,${json.image}`,
      };
    }

    // 5. OpenAI Chat-based image model proxy fallback (extract markdown/base64 image)
    const textContent = extractModelReplyText(json);
    const extractedImg = extractImageFromChatContent(textContent);
    if (extractedImg) {
      return { ok: true, url: extractedImg };
    }

    return { ok: false, error: '接口未返回图片数据' };
  } catch {
    return { ok: false, error: '绘图接口请求失败，请检查网络或跨域设置' };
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

      const response = await fetch(targetUrl, {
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
      });

      if (!response.ok) {
        return { ok: false, error: `语音合成失败 (${response.status})` };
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
    const response = await fetch(targetUrl, {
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
    });

    if (!response.ok) {
      return { ok: false, error: `语音合成失败 (${response.status})` };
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
  } catch {
    return { ok: false, error: '语音接口请求失败，请检查网络或跨域设置' };
  }
}
