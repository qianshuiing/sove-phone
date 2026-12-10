import type { ChatPreset, PresetEntry, PresetMode } from '../types/models';

function genId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultPreset(): ChatPreset {
  const now = Date.now();
  return {
    id: 'preset_default',
    mode: 'chat',
    name: '默认聊天预设',
    description: '适用于手机聊天室的自然口语角色扮演预设',
    temperature: 0.8,
    topP: 0.95,
    maxTokens: 1024,
    presencePenalty: 0,
    frequencyPenalty: 0,
    entries: [
      {
        id: 'pe_roleplay_core',
        name: '角色沉浸规则',
        role: 'system',
        content:
          '请始终严格保持角色人设、性格与过往记忆进行回复，切勿跳出角色或以AI助手口吻发言。',
        enabled: true,
        order: 1,
      },
      {
        id: 'pe_chat_style',
        name: '聊天室口语风格',
        role: 'system',
        content:
          '回复符合即时通讯软件日常聊天习惯，自然简洁、有真实情绪起伏与生活感。',
        enabled: true,
        order: 2,
      },
    ],
    updatedAt: now,
  };
}

export function createDefaultStoryPreset(): ChatPreset {
  const now = Date.now();
  return {
    id: 'preset_story_default',
    mode: 'story',
    name: '默认剧情演绎预设',
    description: '适用于剧情模式的沉浸式长文叙事与混合 HTML/CSS 视觉组件预设',
    temperature: 0.85,
    topP: 0.95,
    maxTokens: 2048,
    presencePenalty: 0.1,
    frequencyPenalty: 0.1,
    entries: [
      {
        id: 'pe_story_narrative',
        name: '剧情沉浸规则',
        role: 'system',
        content:
          '你正在进行沉浸式剧情文学演绎。请用细腻的动作、神态、环境描写与自然对话推进剧情，严禁使用聊天室表情包、语音条或转账格式。',
        enabled: true,
        order: 1,
      },
      {
        id: 'pe_story_html_mix',
        name: '混合HTML组件规范',
        role: 'system',
        content:
          '当剧情出现信件、日记、便签、状态面板、角色信息卡、剧情事件卡、物品展示、好感度进度条、游戏状态栏或剧情选项时，请在普通叙事文字之间直接穿插语义化纯 HTML/CSS 卡片（如 letter-card、diary-card、note-card、status-panel、character-card、event-card、item-card、affection-bar、game-hud、story-options / data-story-option），严禁输出 script 标签或任何 JavaScript。',
        enabled: true,
        order: 2,
      },
    ],
    updatedAt: now,
  };
}

export function exportPresetToJson(preset: ChatPreset): string {
  const sortedEntries = [...preset.entries].sort((a, b) => a.order - b.order);
  const payload = {
    mode: preset.mode ?? 'chat',
    name: preset.name,
    description: preset.description,
    temperature: preset.temperature,
    top_p: preset.topP,
    openai_max_tokens: preset.maxTokens,
    presence_penalty: preset.presencePenalty,
    frequency_penalty: preset.frequencyPenalty,
    prompts: sortedEntries.map((entry) => ({
      identifier: entry.identifier || entry.id,
      name: entry.name,
      role: entry.role,
      content: entry.content,
      enabled: entry.enabled,
      ...(entry.marker ? { marker: true } : {}),
      ...(entry.injectionPosition !== undefined
        ? { injection_position: entry.injectionPosition }
        : {}),
      ...(entry.injectionDepth !== undefined
        ? { injection_depth: entry.injectionDepth }
        : {}),
      ...(entry.injectionOrder !== undefined
        ? { injection_order: entry.injectionOrder }
        : {}),
    })),
    prompt_order: [
      {
        character_id: 100001,
        order: sortedEntries.map((entry) => ({
          identifier: entry.identifier || entry.id,
          enabled: entry.enabled,
        })),
      },
    ],
  };
  return JSON.stringify(payload, null, 2);
}

interface RawStPromptItem {
  identifier?: string;
  name?: string;
  role?: string;
  content?: string;
  enabled?: boolean;
  marker?: boolean;
  system_prompt?: boolean;
  injection_position?: number;
  injection_depth?: number;
  injection_order?: number;
}

interface RawStOrderGroup {
  character_id?: number;
  order?: Array<{ identifier?: string; enabled?: boolean }>;
}

export function importPresetFromJson(
  rawText: string,
  fallbackName = '导入预设',
  targetMode?: PresetMode
): ChatPreset {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const now = Date.now();

  const resolvedMode: PresetMode =
    targetMode ?? (parsed.mode === 'story' ? 'story' : 'chat');

  const temperature =
    typeof parsed.temperature === 'number' ? parsed.temperature : 0.8;
  const topP =
    typeof parsed.top_p === 'number'
      ? parsed.top_p
      : typeof parsed.topP === 'number'
        ? parsed.topP
        : 0.95;
  const maxTokens =
    typeof parsed.openai_max_tokens === 'number'
      ? parsed.openai_max_tokens
      : typeof parsed.maxTokens === 'number'
        ? parsed.maxTokens
        : resolvedMode === 'story'
          ? 2048
          : 1024;
  const presencePenalty =
    typeof parsed.presence_penalty === 'number'
      ? parsed.presence_penalty
      : typeof parsed.presencePenalty === 'number'
        ? parsed.presencePenalty
        : 0;
  const frequencyPenalty =
    typeof parsed.frequency_penalty === 'number'
      ? parsed.frequency_penalty
      : typeof parsed.frequencyPenalty === 'number'
        ? parsed.frequencyPenalty
        : 0;

  let entries: PresetEntry[] = [];

  if (Array.isArray(parsed.entries)) {
    entries = (parsed.entries as Array<Partial<PresetEntry>>).map((item, idx) => ({
      id: item.id || genId('pe'),
      identifier: item.identifier,
      marker: item.marker,
      name: String(item.name || `条目 ${idx + 1}`),
      role: item.role === 'user' || item.role === 'assistant' ? item.role : 'system',
      content: String(item.content || ''),
      enabled: item.enabled !== false,
      order: typeof item.order === 'number' ? item.order : idx + 1,
      injectionPosition: item.injectionPosition,
      injectionDepth: item.injectionDepth,
      injectionOrder: item.injectionOrder,
    }));
  } else if (Array.isArray(parsed.prompts)) {
    const promptList = parsed.prompts as RawStPromptItem[];
    const orderMap = new Map<string, { order: number; enabled?: boolean }>();

    if (Array.isArray(parsed.prompt_order)) {
      const orderGroups = parsed.prompt_order as RawStOrderGroup[];
      // Prefer character_id 100001 (SillyTavern OpenAI preset default) or last non-empty group
      const targetGroup =
        orderGroups.find((g) => g.character_id === 100001 && Array.isArray(g.order) && g.order.length > 0) ??
        [...orderGroups].reverse().find((g) => Array.isArray(g.order) && g.order.length > 0) ??
        null;
      targetGroup?.order?.forEach((o, idx) => {
        if (o.identifier) {
          orderMap.set(o.identifier, { order: idx + 1, enabled: o.enabled });
        }
      });
    }

    entries = promptList
      .filter((p) => {
        if (p.marker) return true;
        return typeof p.content === 'string' && p.content.trim().length > 0;
      })
      .map((p, idx): PresetEntry => {
        const orderInfo = p.identifier ? orderMap.get(p.identifier) : undefined;
        const enabled =
          orderInfo?.enabled !== undefined
            ? orderInfo.enabled
            : p.enabled !== undefined
              ? p.enabled
              : true;
        const role: PresetEntry['role'] =
          p.role === 'user' || p.role === 'assistant' ? p.role : 'system';
        return {
          id: p.identifier || genId('pe'),
          identifier: p.identifier,
          marker: Boolean(p.marker),
          name: String(p.name || p.identifier || `预设条目 ${idx + 1}`),
          role,
          content: String(p.content || ''),
          enabled,
          order: orderInfo?.order ?? 1000 + idx + 1,
          injectionPosition:
            typeof p.injection_position === 'number' ? p.injection_position : undefined,
          injectionDepth:
            typeof p.injection_depth === 'number' ? p.injection_depth : undefined,
          injectionOrder:
            typeof p.injection_order === 'number' ? p.injection_order : undefined,
        };
      })
      .sort((a, b) => a.order - b.order);
  }

  return {
    id: genId('preset'),
    mode: resolvedMode,
    name:
      typeof parsed.name === 'string' && parsed.name.trim()
        ? parsed.name.trim()
        : fallbackName,
    description:
      typeof parsed.description === 'string' ? parsed.description.trim() : '',
    temperature,
    topP,
    maxTokens,
    presencePenalty,
    frequencyPenalty,
    entries,
    updatedAt: now,
  };
}
