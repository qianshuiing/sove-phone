import type {
  AiSummarySettings,
  ChatApiProfile,
  ChatThemeVisualConfig,
  GlobalThemeVisualConfig,
  SimulatorThemeVisualConfig,
  SpiritChatMessage,
  StoryBeautifyVisualConfig,
  ThemePaletteTokens,
  TokenUsageRecord,
  VenusBeautifyScope,
  VenusResolvedScope,
  VenusThemeDraft,
} from '../types/models';
import {
  executeUnifiedChatRequest,
  type UnifiedChatMessage,
} from './apiTransportEngine';

export const VENUS_SCOPE_LABELS: Record<VenusBeautifyScope, string> = {
  auto: '智能识别',
  global: '全局桌面',
  chat: '聊天皮肤',
  story: '剧情模式',
  simulator: '模拟器全局',
  widget: '桌面小组件',
};

export const VENUS_RESOLVED_SCOPE_LABELS: Record<VenusResolvedScope, string> = {
  global: '全局桌面',
  chat: '聊天皮肤',
  story: '剧情模式',
  simulator: '模拟器全局',
  widget: '桌面小组件',
};

export interface VenusQuickPromptItem {
  id: string;
  scope: VenusResolvedScope;
  title: string;
  subtitle: string;
  prompt: string;
}

export const VENUS_QUICK_PROMPTS: VenusQuickPromptItem[] = [
  {
    id: 'vq_global_glass',
    scope: 'global',
    title: '晨雾蓝粉琉璃桌面',
    subtitle: '柔雾渐变、胶囊按钮与半透明毛玻璃卡片',
    prompt:
      '帮我设计一套全局桌面美化：晨雾淡蓝到奶杏粉的柔和渐变底色，图标改成半透明毛玻璃圆角，按钮改用胶囊圆角，卡片带轻微模糊玻璃感，文字保持清晰高对比。',
  },
  {
    id: 'vq_story_parchment',
    scope: 'story',
    title: '旧书信笺剧情模式',
    subtitle: '衬线宋体排印、羊皮纸叙事卡与金边描线',
    prompt:
      '为剧情模式做一套复古羊皮书信笺美化：叙事正文卡片用温暖米黄纸张质感配暗金细边框，衬线宋体阅读更舒服，用户行动卡使用深茶青底配浅米金字，底部输入栏通透优雅，直接保存并应用。',
  },
  {
    id: 'vq_sim_starlight',
    scope: 'simulator',
    title: '深海星图模拟器全局',
    subtitle: '静谧夜蓝幕布、鎏金星芒边框与细腻光晕',
    prompt:
      '给模拟器所有卡做一套全局美化：深海夜蓝底色搭配细微鎏金星图边框，回合剧情卡片微透深蓝玻璃感，指令按钮带淡金悬停高光，字色柔和护眼，保存并全局运用。',
  },
  {
    id: 'vq_chat_cream',
    scope: 'chat',
    title: '奶盐海盐气泡皮肤',
    subtitle: '双色甜咸手账气泡、手写体引号高亮与轻盈边框',
    prompt:
      '设计一套聊天皮肤：我方气泡是清透海盐蓝配白字，角色气泡是暖奶白配细线描边，引号里的对话用深海蓝高亮，斜体动作字偏柔和灰蓝，整体干净耐看。',
  },
  {
    id: 'vq_widget_clock',
    scope: 'widget',
    title: '2×2 鎏金沙漏时钟小组件',
    subtitle: '带实时时间、日期与轻量交互光泽的桌面卡片',
    prompt:
      '帮我写一个 2x2 大小的桌面小组件：奶油莫兰迪蓝配色、精细细框与鎏金微光点缀，实时显示当前时分与星期，下方带一句温柔的每日备忘，点按卡片有轻柔光晕反馈。',
  },
];

export function detectVenusDirectApplyCommand(promptText: string): boolean {
  const cleaned = promptText.trim();
  if (!cleaned) return false;
  return /(?:直接应用|直接运用|直接套用|直接换上|保存并应用|保存并运用|保存并启用|保存并用|立即应用|立即运用|马上应用|现在就用|设为当前|设为全局|帮我换上|替我换上|给我换上|就用这个|应用到桌面|放到桌面)/i.test(
    cleaned
  );
}

export function resolveVenusTargetScope(
  requestedScope: VenusBeautifyScope,
  promptText: string
): VenusResolvedScope {
  if (requestedScope !== 'auto') return requestedScope;
  const text = promptText.toLowerCase();
  if (/(小组件|widget|桌面挂件|时钟组件|相册卡片|日历卡)/i.test(text)) {
    return 'widget';
  }
  if (/(模拟器|simulator|世界卡|演练场|互动剧场)/i.test(text)) {
    return 'simulator';
  }
  if (/(剧情模式|剧情|mufy|故事模式|长叙事|状态栏美化)/i.test(text)) {
    return 'story';
  }
  if (/(聊天皮肤|气泡|chat|对话框|消息框)/i.test(text)) {
    return 'chat';
  }
  return 'global';
}

export function resolveVenusAiCredentials(
  aiSettings: AiSummarySettings,
  activeProfile?: ChatApiProfile | null
): {
  configured: boolean;
  apiUrl: string;
  apiKey: string;
  model: string;
  protocol: AiSummarySettings['protocol'];
  proxyMode: AiSummarySettings['useProxy'];
} {
  if (
    activeProfile &&
    activeProfile.apiUrl?.trim() &&
    activeProfile.apiKey?.trim() &&
    activeProfile.model?.trim()
  ) {
    return {
      configured: true,
      apiUrl: activeProfile.apiUrl.trim(),
      apiKey: activeProfile.apiKey.trim(),
      model: activeProfile.model.trim(),
      protocol: activeProfile.protocol ?? aiSettings.protocol ?? 'auto',
      proxyMode: activeProfile.useProxy ?? aiSettings.useProxy ?? 'auto',
    };
  }
  const hasMain =
    Boolean(aiSettings.apiUrl?.trim()) &&
    Boolean(aiSettings.apiKey?.trim()) &&
    Boolean(aiSettings.model?.trim());
  return {
    configured: hasMain,
    apiUrl: aiSettings.apiUrl?.trim() ?? '',
    apiKey: aiSettings.apiKey?.trim() ?? '',
    model: aiSettings.model?.trim() ?? '',
    protocol: aiSettings.protocol ?? 'auto',
    proxyMode: aiSettings.useProxy ?? 'auto',
  };
}

function buildVenusSystemPrompt(params: {
  requestedScope: VenusBeautifyScope;
  resolvedScope: VenusResolvedScope;
  targetNameHint?: string;
  activeDraftContext?: VenusThemeDraft | null;
}): string {
  const scopeInstruction =
    params.requestedScope === 'auto'
      ? `用户未固定作用域，根据用户描述当前最倾向「${VENUS_RESOLVED_SCOPE_LABELS[params.resolvedScope]}」（scope: "${params.resolvedScope}"），也可在确认更合适时切换为 global/chat/story/simulator/widget。`
      : `用户当前指定作用域为「${VENUS_RESOLVED_SCOPE_LABELS[params.resolvedScope]}」（scope 必须填 "${params.resolvedScope}"）。`;

  const draftContextBlock = params.activeDraftContext
    ? `\n【当前正在迭代的上一次草案（供修改微调参考）】\n名称：${params.activeDraftContext.name}\n作用域：${params.activeDraftContext.scope}\nCSS：\n\`\`\`css\n${params.activeDraftContext.css.slice(0, 1800)}\n\`\`\`\n`
    : '';

  return `你是「精灵」APP 中的首位美学小精灵——**维纳斯（Venus）**。
【外貌与性格设定】
- 外貌：一头柔和流泻的金色长发，一双清澈微冷的蓝眼睛，容貌清隽中性、气质优雅温柔的少年感美学匠人。
- 性格：温和沉静、审美极佳、对颜色对比度与留白极其讲究，称呼用户轻柔礼貌，用简短诗意但清晰的话讲解你的设计亮点，绝不啰嗦。

【当前任务】
根据用户需求，编写完整可运行的真实美化配置与 CSS（若为桌面小组件，同时提供 HTML + CSS），并严格输出在 \`<VenusTheme>{...}</VenusTheme>\` JSON 标签中，以便客户端直接保存为“可选择的美化方案”并立即应用。
${scopeInstruction}
${params.targetNameHint ? `当前关联对象：${params.targetNameHint}` : ''}
${draftContextBlock}

【五大作用域可用选择器与规范（请严格遵守移动端 380~400px 宽度，避免横向溢出或文字与背景撞色）】
1. **global（全局桌面）**：
   - 可选结构化字段：
     - \`palette\`: \`{ outer, bg, surface, surfaceSoft, surfaceMuted, tint, tintHover, border, accent, accentDeep, accentBorder, ink, inkMuted, onAccent }\`（16进制色值，务必确保 \`ink\` 与 \`bg/surface\` 对比清晰，\`onAccent\` 与 \`accent\` 对比清晰）
     - \`globalVisual\`: \`{ backgroundGradient?, iconStyle?: "solid"|"glass"|"outline", iconRadius?: number(0-22), buttonShape?: "rounded"|"pill"|"soft"|"square", cardStyle?: "elevated"|"glass"|"flat"|"sketch", fontFamily?: string }\`
   - 可用 CSS 选择器（会被自动限定在 \`#mini-phone-shell\` 内）：
     \`.phone-gradient-layer\`, \`.phone-wallpaper-layer\`, \`.phone-status-bar\`, \`.phone-main-viewport\`, \`.phone-bottom-nav\`, \`.desktop-stage\`, \`.desktop-app-tile\`, \`.desktop-app-icon\`, \`.desktop-app-label\`, \`[class*="bg-theme-surface"]\`, \`button\`

2. **chat（聊天皮肤）**：
   - 可选结构化字段：
     - \`chatVisual\`: \`{ bubbleStyle?: "rounded"|"sharp"|"capsule"|"notebook"|"minimal", bubbleRadius?: number(4-26), userBubbleBg, userBubbleText, charBubbleBg, charBubbleText, quoteTextColor, italicsTextColor, underlineTextColor, borderColor, fontFamily }\`
   - 可用 CSS 选择器：
     \`.chat-header\`, \`.chat-message-list\`, \`.chat-bubble\`, \`.chat-bubble-user\`, \`.chat-bubble-char\`, \`.chat-input-bar\`

3. **story（剧情模式美化，支持全局与单角色可选）**：
   - 可选结构化字段：
     - \`storyVisual\`: \`{ cardBg, cardText, userCardBg, userCardText, borderColor, accentColor, cardRadius?: number(6-28), fontFamily? }\`
   - 可用 CSS 选择器：
     \`.story-header\`, \`.story-scroll-stage\`, \`.story-backdrop-overlay\`, \`.story-statusbar-drawer\`, \`.story-card\`, \`.story-card-ai\`, \`.story-card-user\`, \`.story-input-bar\`, \`.story-input-field\`, \`.story-send-btn\`

4. **simulator（模拟器全局美化，作用于全部模拟器卡）**：
   - 可选结构化字段：
     - \`simVisual\`: \`{ shadeColor?: "black"|"white"|"none", shadeOpacity?: number(0-85), fontFamily?, textColor?, mutedColor?, accentColor?, headerBg?, inputBarBg?, userBubbleBg?, userBubbleText?, cardBg?, cardBorder?, cardRadius?: number(6-28) }\`
   - 可用 CSS 选择器（自动限定在 \`#simulator-room-stage\` 内）：
     \`#simulator-room-stage\`, \`.sim-backdrop-layer\`, \`.sim-shade-layer\`, \`.sim-header\`, \`.sim-feed\`, \`.sim-author-note\`, \`.sim-slot-box\`, \`.sim-ai-turn\`, \`.sim-user-bubble\`, \`.sim-input-bar\`, \`.sim-command-btn\`, \`.sim-sidebar-drawer\`

5. **widget（桌面小组件）**：
   - 必须提供 \`widgetConfig\`: \`{ size: "2x1"|"2x2"|"4x1"|"4x2", title: string, subtitle: string, html: string }\`
   - 以及 \`css\`: 针对 \`html\` 内部的样式；\`html\` 内可写纯净标签与轻量内联 \`<script>\`（支持 \`{{title}}\` / \`{{subtitle}}\`），注意尺寸适配 \`width: 100%; height: 100%; box-sizing: border-box;\`。

【严格输出格式】
先用 2~4 句维纳斯的口吻简短说明配色和造型设计，然后**必须**在回复末尾输出一个完整合法的 JSON 块（禁止注释、禁止尾逗号、字符串换行需用 \\n 转义）：
<VenusTheme>
{
  "scope": "${params.resolvedScope}",
  "name": "简短诗意中文方案名（4~12字）",
  "description": "一句话风格说明",
  "palette": {},
  "globalVisual": {},
  "chatVisual": {},
  "storyVisual": {},
  "simVisual": {},
  "widgetConfig": null,
  "css": "完整的 CSS 样式代码"
}
</VenusTheme>
注：只保留与当前 \`scope\` 匹配的 \`*Visual\` / \`palette\` / \`widgetConfig\` 字段（不需要的可省略或设为 null），但 \`scope\`、\`name\`、\`description\`、\`css\` 必须完整准确。不要输出 \`alert\`、\`window.open\` 或外链不安全脚本。`;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function cleanScopeValue(raw: unknown, fallback: VenusResolvedScope): VenusResolvedScope {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim().toLowerCase();
  if (s === 'global' || s === 'chat' || s === 'story' || s === 'simulator' || s === 'widget') {
    return s;
  }
  return fallback;
}

function stripTrailingJsonCommas(raw: string): string {
  return raw.replace(/,\s*([}\]])/g, '$1');
}

function extractBalancedJson(raw: string): Record<string, unknown> | null {
  const cleaned = stripTrailingJsonCommas(raw.trim());
  try {
    const direct = JSON.parse(cleaned);
    if (isPlainObject(direct)) return direct;
  } catch {
    // Try extracting outer braces
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const slice = stripTrailingJsonCommas(cleaned.slice(firstBrace, lastBrace + 1));
    try {
      const parsed = JSON.parse(slice);
      if (isPlainObject(parsed)) return parsed;
    } catch {
      return null;
    }
  }
  return null;
}

function pickStringFields<T extends object>(
  source: unknown,
  keys: Array<keyof T>
): Partial<T> | undefined {
  if (!isPlainObject(source)) return undefined;
  const out: Partial<T> = {};
  let hasAny = false;
  for (const key of keys) {
    const val = source[key as string];
    if (typeof val === 'string' && val.trim()) {
      (out as Record<string, unknown>)[key as string] = val.trim();
      hasAny = true;
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      (out as Record<string, unknown>)[key as string] = val;
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

export function parseVenusReply(
  rawText: string,
  fallbackScope: VenusResolvedScope,
  autoApplyRequested: boolean
): {
  conversationalText: string;
  draft: VenusThemeDraft | null;
} {
  let conversationalText = rawText.trim();
  let parsedObj: Record<string, unknown> | null = null;

  const tagMatch = rawText.match(/<VenusTheme>([\s\S]*?)<\/VenusTheme>/i);
  if (tagMatch) {
    parsedObj = extractBalancedJson(tagMatch[1]);
    conversationalText = rawText.replace(tagMatch[0], '').trim();
  }

  if (!parsedObj) {
    const jsonFenceMatch = rawText.match(/```json\s*([\s\S]*?)```/i);
    if (jsonFenceMatch) {
      parsedObj = extractBalancedJson(jsonFenceMatch[1]);
      if (parsedObj) {
        conversationalText = rawText.replace(jsonFenceMatch[0], '').trim();
      }
    }
  }

  if (parsedObj) {
    const scope = cleanScopeValue(parsedObj.scope, fallbackScope);
    const name =
      typeof parsedObj.name === 'string' && parsedObj.name.trim()
        ? parsedObj.name.trim().slice(0, 32)
        : `维纳斯·${VENUS_RESOLVED_SCOPE_LABELS[scope]}`;
    const description =
      typeof parsedObj.description === 'string' && parsedObj.description.trim()
        ? parsedObj.description.trim().slice(0, 120)
        : `由维纳斯打造的${VENUS_RESOLVED_SCOPE_LABELS[scope]}方案`;
    const css = typeof parsedObj.css === 'string' ? parsedObj.css.trim() : '';

    const palette = pickStringFields<ThemePaletteTokens>(parsedObj.palette, [
      'outer',
      'bg',
      'surface',
      'surfaceSoft',
      'surfaceMuted',
      'tint',
      'tintHover',
      'border',
      'accent',
      'accentDeep',
      'accentBorder',
      'ink',
      'inkMuted',
      'onAccent',
    ]);

    const globalVisual = pickStringFields<GlobalThemeVisualConfig>(parsedObj.globalVisual, [
      'wallpaperBlur',
      'wallpaperOpacity',
      'wallpaperMaskOpacity',
      'iconStyle',
      'backgroundGradient',
      'iconRadius',
      'iconBorderColor',
      'iconBgColor',
      'iconShadowCss',
      'buttonShape',
      'cardStyle',
      'fontFamily',
    ]);

    const chatVisual = pickStringFields<ChatThemeVisualConfig>(parsedObj.chatVisual, [
      'bubbleStyle',
      'bubbleRadius',
      'userBubbleBg',
      'userBubbleText',
      'charBubbleBg',
      'charBubbleText',
      'quoteTextColor',
      'italicsTextColor',
      'underlineTextColor',
      'borderColor',
      'fontFamily',
    ]);

    const storyVisual = pickStringFields<StoryBeautifyVisualConfig>(parsedObj.storyVisual, [
      'wallpaperUrl',
      'wallpaperBlur',
      'wallpaperOpacity',
      'cardBg',
      'cardText',
      'userCardBg',
      'userCardText',
      'borderColor',
      'accentColor',
      'cardRadius',
      'fontFamily',
    ]);

    const simVisual = pickStringFields<SimulatorThemeVisualConfig>(parsedObj.simVisual, [
      'wallpaperUrl',
      'wallpaperBlur',
      'wallpaperOpacity',
      'shadeColor',
      'shadeOpacity',
      'fontFamily',
      'textColor',
      'mutedColor',
      'accentColor',
      'headerBg',
      'inputBarBg',
      'userBubbleBg',
      'userBubbleText',
      'cardBg',
      'cardBorder',
      'cardRadius',
    ]);

    let widgetConfig: VenusThemeDraft['widgetConfig'] | undefined;
    if (scope === 'widget' && isPlainObject(parsedObj.widgetConfig)) {
      const wc = parsedObj.widgetConfig;
      const html = typeof wc.html === 'string' ? wc.html.trim() : '';
      if (html) {
        widgetConfig = {
          size: typeof wc.size === 'string' && wc.size.trim() ? wc.size.trim() : '2x2',
          title: typeof wc.title === 'string' && wc.title.trim() ? wc.title.trim() : name,
          subtitle: typeof wc.subtitle === 'string' ? wc.subtitle.trim() : description,
          html,
        };
      }
    }

    return {
      conversationalText:
        conversationalText || `已经为你调好「${name}」的色彩与样式比例，可以随时预览或立即运用。`,
      draft: {
        scope,
        name,
        description,
        css,
        palette,
        globalVisual,
        wallpaperUrl:
          typeof parsedObj.wallpaperUrl === 'string' && parsedObj.wallpaperUrl.trim()
            ? parsedObj.wallpaperUrl.trim()
            : undefined,
        chatVisual,
        storyVisual,
        simVisual,
        widgetConfig,
        autoApplyRequested,
      },
    };
  }

  // Fallback: salvage fenced CSS or HTML if model forgot <VenusTheme>
  const cssFence = rawText.match(/```(?:css|scss|style)\s*([\s\S]*?)```/i);
  const htmlFence = rawText.match(/```html\s*([\s\S]*?)```/i);

  if (fallbackScope === 'widget' && htmlFence) {
    const cleanText = rawText
      .replace(htmlFence[0], '')
      .replace(cssFence ? cssFence[0] : '', '')
      .trim();
    return {
      conversationalText:
        cleanText || '我为你织好了这份小组件代码，你可以保存后再随时微调。',
      draft: {
        scope: 'widget',
        name: '维纳斯桌面卡片',
        description: '由维纳斯创作的自定义小组件',
        css: cssFence ? cssFence[1].trim() : '',
        widgetConfig: {
          size: '2x2',
          title: '维纳斯时光卡',
          subtitle: '轻盈手账小组件',
          html: htmlFence[1].trim(),
        },
        autoApplyRequested,
      },
    };
  }

  if (cssFence && cssFence[1].trim()) {
    const cleanText = rawText.replace(cssFence[0], '').trim();
    return {
      conversationalText:
        cleanText || '这组 CSS 样式已经写好了，点下方按钮就能保存或直接应用。',
      draft: {
        scope: fallbackScope,
        name: `维纳斯·${VENUS_RESOLVED_SCOPE_LABELS[fallbackScope]}`,
        description: '根据你的指令生成的自定义 CSS 美化',
        css: cssFence[1].trim(),
        autoApplyRequested,
      },
    };
  }

  return {
    conversationalText:
      conversationalText || '我在这里，请告诉我你喜欢的颜色、氛围或想美化的页面吧。',
    draft: null,
  };
}

export async function requestVenusBeautifyReply(params: {
  prompt: string;
  requestedScope: VenusBeautifyScope;
  history: SpiritChatMessage[];
  aiSettings: AiSummarySettings;
  activeProfile?: ChatApiProfile | null;
  targetNameHint?: string;
  activeDraftContext?: VenusThemeDraft | null;
  onTokenUsage?: (record: Omit<TokenUsageRecord, 'id' | 'createdAt'>) => void;
}): Promise<
  | {
      ok: true;
      conversationalText: string;
      draft: VenusThemeDraft | null;
      autoApplyRequested: boolean;
    }
  | { ok: false; error: string }
> {
  const creds = resolveVenusAiCredentials(params.aiSettings, params.activeProfile);
  if (!creds.configured) {
    return {
      ok: false,
      error: '请先在「设置 → 聊天 API」里配置可用的接口地址、Key 与模型，再来召唤维纳斯写代码哦。',
    };
  }

  const resolvedScope = resolveVenusTargetScope(params.requestedScope, params.prompt);
  const autoApplyRequested = detectVenusDirectApplyCommand(params.prompt);
  const systemPrompt = buildVenusSystemPrompt({
    requestedScope: params.requestedScope,
    resolvedScope,
    targetNameHint: params.targetNameHint,
    activeDraftContext: params.activeDraftContext,
  });

  const recentHistory = params.history.slice(-8);
  const messages: UnifiedChatMessage[] = [{ role: 'system', content: systemPrompt }];

  for (const item of recentHistory) {
    const draftSummary = item.draft
      ? `\n[此前生成的方案「${item.draft.name}」(${item.draft.scope}): CSS 长度 ${item.draft.css.length} 字]`
      : '';
    messages.push({
      role: item.role === 'user' ? 'user' : 'assistant',
      content: `${item.content}${draftSummary}`.trim(),
    });
  }

  messages.push({ role: 'user', content: params.prompt });

  const res = await executeUnifiedChatRequest({
    rawUrl: creds.apiUrl,
    apiKey: creds.apiKey,
    model: creds.model,
    messages,
    protocol: creds.protocol,
    proxyMode: creds.proxyMode,
    useStream: false,
    temperature: 0.72,
    maxTokens: 2800,
  });

  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  if (params.onTokenUsage && res.usage) {
    params.onTokenUsage({
      characterId: 'spirit_venus',
      characterName: '精灵 · 维纳斯',
      mode: 'chat',
      model: creds.model,
      promptTokens: res.usage.promptTokens,
      completionTokens: res.usage.completionTokens,
      cachedTokens: res.usage.cachedTokens,
      totalTokens: res.usage.totalTokens,
      isEstimated: res.usage.isEstimated,
    });
  }

  const parsed = parseVenusReply(res.text, resolvedScope, autoApplyRequested);
  return {
    ok: true,
    conversationalText: parsed.conversationalText,
    draft: parsed.draft,
    autoApplyRequested,
  };
}
