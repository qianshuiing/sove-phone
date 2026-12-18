export type WorldBookTriggerMode = 'selective' | 'constant';

export type WorldBookPosition = 'before_char' | 'after_char' | 'at_depth';

export type WorldBookSelectiveLogic = 'and_any' | 'not_all' | 'not_any' | 'and_all';

export interface WorldBookEntry {
  id: string;
  title: string;
  keys: string[];
  secondaryKeys: string[];
  triggerMode: WorldBookTriggerMode;
  position: WorldBookPosition;
  depth: number;
  order: number;
  enabled: boolean;
  content: string;
  role?: 'system' | 'user' | 'assistant';
  selectiveLogic?: WorldBookSelectiveLogic;
  caseSensitive?: boolean;
  matchWholeWords?: boolean;
  useRegex?: boolean;
}

export interface WorldBook {
  id: string;
  name: string;
  description: string;
  isGlobal: boolean;
  tags: string[];
  entries: WorldBookEntry[];
  scanDepth?: number;
  tokenBudget?: number;
  recursiveScanning?: boolean;
  updatedAt: number;
}

// ==========================================
// 社区标准 Character Card V2 / V3 类型定义
// ==========================================

export interface CardAsset {
  type: 'icon' | 'expression' | 'background' | 'misc';
  name: string;
  ext: string; // 文件扩展名
  data: string; // base64 或 embedded:// URI
  uri?: string; // 引用路径
}

export interface CharacterBookEntry {
  keys: string[];
  content: string;
  extensions: Record<string, any>;
  enabled: boolean;
  insertion_order: number;
  case_sensitive?: boolean;
  name?: string;
  priority?: number;
  id?: number;
  comment?: string;
  selective?: boolean;
  secondary_keys?: string[];
  constant?: boolean;
  position?: 'before_char' | 'after_char';
}

export interface CharacterBook {
  name?: string;
  description?: string;
  scan_depth?: number;
  token_budget?: number;
  recursive_scanning?: boolean;
  extensions: Record<string, any>;
  entries: CharacterBookEntry[];
}

export interface GroupGreeting {
  name?: string;
  greeting: string;
  extensions?: Record<string, any>;
}

export interface CharacterCard {
  spec: 'chara_card_v2' | 'chara_card_v3';
  spec_version: string;
  data: {
    // ---- V1 基础字段 ----
    name: string;
    description: string;
    personality: string;
    scenario: string;
    first_mes: string;
    mes_example: string;

    // ---- V2 新增 ----
    creator_notes: string;
    system_prompt: string;
    post_history_instructions: string;
    alternate_greetings: string[];
    character_book?: CharacterBook;
    tags: string[];
    creator: string;
    character_version: string;
    extensions: Record<string, any>;

    // ---- V3 新增（可选，编辑器需支持） ----
    nickname?: string;
    assets?: CardAsset[];
    group_greetings?: GroupGreeting[];
    creator_notes_multilingual?: Record<string, string>;
  };
}

export type CharacterVariableType = 'number' | 'string' | 'boolean';

export type CharacterVariableValue = number | string | boolean;

export interface CharacterVariableDefinition {
  id: string;
  key: string;
  label: string;
  type: CharacterVariableType;
  defaultValue: CharacterVariableValue;
  min?: number;
  max?: number;
  maxStep?: number;
  unit?: string;
  locked?: boolean;
  showInStatusBar?: boolean;
  ruleHint?: string;
  order: number;
}

export interface VariableChangeRecord {
  key: string;
  label: string;
  oldValue: CharacterVariableValue;
  newValue: CharacterVariableValue;
  delta?: number;
  reason?: string;
  clamped?: boolean;
  blockedByLock?: boolean;
}

export type VariableConversationScope = 'story' | 'chat';

export interface VariableAuditLogEntry {
  id: string;
  scope: VariableConversationScope;
  source: 'ai' | 'manual' | 'reset' | 'rollback' | 'statusbar' | 'variant';
  changes: VariableChangeRecord[];
  createdAt: number;
}

export interface VariableMessageSnapshot {
  messageId: string;
  scope: VariableConversationScope;
  before: Record<string, CharacterVariableValue>;
  afterByVariant: Record<number, Record<string, CharacterVariableValue>>;
  changesByVariant: Record<number, VariableChangeRecord[]>;
  createdAt: number;
}

export interface CharacterVariableRuntimeStore {
  characterId: string;
  syncChannels: boolean;
  values: Record<string, CharacterVariableValue>;
  chatValues: Record<string, CharacterVariableValue>;
  snapshots: Record<string, VariableMessageSnapshot>;
  logs: VariableAuditLogEntry[];
  updatedAt: number;
}

export interface CharacterProfile {
  id: string;
  avatar: string;
  avatarSource: 'local' | 'url';
  name: string;
  age: string;
  gender: string;
  appearance: string;
  relationToUser: string;
  personality: string;
  persona: string;
  background: string;
  worldBookIds: string[];
  variables?: CharacterVariableDefinition[];
  card: CharacterCard;
  updatedAt: number;
}

export type ChatMessageType = 'text' | 'voice' | 'transfer' | 'sticker' | 'image';

export type TransferStatus = 'pending' | 'accepted' | 'declined';

export interface ChatMessageVariant {
  messageType: ChatMessageType;
  content: string;
  voiceDuration?: number;
  transferAmount?: number;
  transferNote?: string;
  transferStatus?: TransferStatus;
  stickerUrl?: string;
  stickerName?: string;
  imageUrl?: string;
  imagePrompt?: string;
  varChanges?: VariableChangeRecord[];
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  senderRole: 'user' | 'character';
  senderId?: string;
  senderName: string;
  messageType?: ChatMessageType;
  content: string;
  voiceDuration?: number;
  transferAmount?: number;
  transferNote?: string;
  transferStatus?: TransferStatus;
  stickerUrl?: string;
  stickerName?: string;
  imageUrl?: string;
  imagePrompt?: string;
  varChanges?: VariableChangeRecord[];
  variants?: ChatMessageVariant[];
  activeVariantIndex?: number;
  translatedContent?: string;
  createdAt: number;
}

export interface StickerItem {
  id: string;
  name: string;
  url: string;
  isBuiltin?: boolean;
}

export interface GroupChat {
  id: string;
  name: string;
  memberIds: string[];
  messages: ChatMessage[];
  updatedAt: number;
}

// ==========================================
// 记忆库（参考 Ombre-Brain 思维方式）
// ==========================================

export type MemoryChatSourceType = 'single' | 'group' | 'story' | 'island' | 'moments';

export interface RawChatBinding {
  id: string;
  chatType: MemoryChatSourceType;
  chatId: string; // characterId (single) 或 groupId (group)
  chatTitle: string;
  messageIds: string[];
  messages: ChatMessage[];
  createdAt: number;
}

export interface ShortTermMemory {
  id: string;
  archiveId: string;
  characterId: string;
  sourceType: MemoryChatSourceType;
  sourceChatId: string;
  sourceChatTitle: string;
  summary: string;
  messageCount: number;
  rawBindingId: string;
  createdAt: number;
}

export interface IndexedMemory {
  id: string;
  archiveId: string;
  characterId: string;
  source: 'chat'; // 本次暂仅保留聊天室来源
  themeTitle: string;
  summary: string;
  keywords: string[];
  // Ombre-Brain 情绪与权重衰减维度
  valence: number; // -1.0 ~ 1.0 情绪效价
  arousal: number; // 0.0 ~ 1.0 情绪唤醒度
  emotionLabel: string;
  weight: number; // 0.1 ~ 1.0 基础权重
  decayRate: number; // 衰减系数
  recallCount: number; // 触发巩固次数
  lastRecalledAt: number;
  // 绑定对应的短时记忆总结，并支持绑定不止一份原始聊天记录
  shortTermIds: string[];
  rawBindings: RawChatBinding[];
  createdAt: number;
  updatedAt: number;
}

export type PermanentMemoryCategory =
  | 'personality_base' // 角色人格底色
  | 'emotional_attitude' // 对用户的情感态度
  | 'anniversary' // 特殊纪念日
  | 'milestone'; // 其他重要事件

export interface PermanentMemory {
  id: string;
  archiveId: string;
  characterId: string;
  category: PermanentMemoryCategory;
  title: string;
  content: string;
  importance: number; // 0.1 ~ 1.0
  createdAt: number;
  updatedAt: number;
}

export interface MemoryArchive {
  id: string;
  characterId: string;
  name: string;
  summaryThreshold: number; // 默认 50 条消息触发总结，可自定义修改
  summarizedCountByChat: Record<string, number>; // 记录每个聊天已总结到的消息数量
  shortTermMemories: ShortTermMemory[];
  indexedMemories: IndexedMemory[];
  permanentMemories: PermanentMemory[];
  createdAt: number;
  updatedAt: number;
}

export type ChatApiProtocol = 'auto' | 'openai' | 'gemini' | 'claude';

export type ApiProxyMode = 'auto' | 'proxy' | 'direct';

export interface AiSummarySettings {
  apiUrl: string;
  apiKey: string;
  model: string;
  availableModels?: string[];
  protocol?: ChatApiProtocol;
  useProxy?: ApiProxyMode;
}

// ==========================================
// 设置（聊天API、绘图API、语音API、预设）
// ==========================================

export interface ChatApiProfile {
  id: string;
  name: string;
  apiUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  topP: number;
  availableModels?: string[];
  protocol?: ChatApiProtocol;
  useStream?: boolean;
  useProxy?: ApiProxyMode;
  autoCompatRetry?: boolean;
  updatedAt: number;
}

export type ImageApiProvider =
  | 'auto'
  | 'openai_compatible'
  | 'chat_proxy'
  | 'gemini_native'
  | 'siliconflow'
  | 'custom';

export interface ImageApiSettings {
  enabled: boolean;
  provider: ImageApiProvider;
  apiUrl: string;
  apiKey: string;
  model: string;
  size: string;
  useProxy?: ApiProxyMode;
  availableModels?: string[];
}

export type VoiceApiProvider = 'openai_tts' | 'minimax';

export interface VoiceApiSettings {
  enabled: boolean;
  provider: VoiceApiProvider;
  apiUrl: string;
  apiKey: string;
  groupId: string;
  model: string;
  voiceId: string;
  speed: number;
}

export type PresetMode = 'chat' | 'story';

export type StoryUiThemeId =
  | 'cream_journal'
  | 'morandi_mist'
  | 'vintage_letter'
  | 'midnight_theater'
  | 'ink_bamboo';

export interface StRegexScript {
  id?: string;
  scriptName?: string;
  findRegex: string;
  replaceString: string;
  trimStrings?: string[];
  placement?: number[];
  disabled?: boolean;
  markdownOnly?: boolean;
  promptOnly?: boolean;
  runOnEdit?: boolean;
  substituteRegex?: number;
  minDepth?: number | null;
  maxDepth?: number | null;
}

export interface StDepthPrompt {
  prompt: string;
  depth?: number;
  role?: 'system' | 'user' | 'assistant';
}

export interface PresetEntry {
  id: string;
  identifier?: string;
  marker?: boolean;
  name: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  enabled: boolean;
  order: number;
  injectionPosition?: number;
  injectionDepth?: number;
  injectionOrder?: number;
}

export interface ChatPreset {
  id: string;
  mode?: PresetMode;
  name: string;
  description: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  presencePenalty: number;
  frequencyPenalty: number;
  entries: PresetEntry[];
  updatedAt: number;
}

// ==========================================
// 主题美化（全局外部美化、聊天室美化、小组件、桌面布局）
// ==========================================

export type ChatBubbleLayoutStyle = 'im_bubble' | 'flat_stream' | 'card_note';

export interface ChatThemeVisualConfig {
  bubbleStyle?: ChatBubbleLayoutStyle;
  bubbleRadius?: number;
  wallpaperUrl?: string;
  wallpaperBlur?: number;
  wallpaperOpacity?: number;
  userBubbleBg?: string;
  userBubbleText?: string;
  charBubbleBg?: string;
  charBubbleText?: string;
  quoteTextColor?: string;
  italicsTextColor?: string;
  underlineTextColor?: string;
  borderColor?: string;
  fontFamily?: string;
}

export interface ExtractedThemeMediaItem {
  url: string;
  sourceLabel: string;
}

export interface ChatThemePreset {
  id: string;
  name: string;
  description: string;
  css: string;
  visual?: ChatThemeVisualConfig;
  extractedMedia?: ExtractedThemeMediaItem[];
  updatedAt: number;
}

export type DesktopIconVisualStyle = 'solid' | 'glass' | 'outline';

export type GlobalButtonShapeStyle = 'default' | 'pill' | 'soft' | 'square';

export type GlobalCardSurfaceStyle = 'default' | 'glass' | 'flat' | 'sketch';

export interface GlobalThemeVisualConfig {
  wallpaperBlur?: number;
  wallpaperOpacity?: number;
  wallpaperMaskOpacity?: number;
  iconStyle?: DesktopIconVisualStyle;
  backgroundGradient?: string;
  iconRadius?: number;
  iconBorderColor?: string;
  iconBgColor?: string;
  iconShadowCss?: string;
  buttonShape?: GlobalButtonShapeStyle;
  cardStyle?: GlobalCardSurfaceStyle;
  fontFamily?: string;
}

export interface ThemePaletteTokens {
  outer: string;
  bg: string;
  surface: string;
  surfaceSoft: string;
  surfaceMuted: string;
  tint: string;
  tintHover: string;
  border: string;
  accent: string;
  accentDeep: string;
  accentBorder: string;
  ink: string;
  inkMuted: string;
  onAccent: string;
}

export interface GlobalThemePreset {
  id: string;
  name: string;
  description: string;
  wallpaperUrl: string;
  css: string;
  palette?: ThemePaletteTokens;
  visual?: GlobalThemeVisualConfig;
  extractedMedia?: ExtractedThemeMediaItem[];
  updatedAt: number;
}

export type SplashEffectId = 'mist_water' | 'rain_glass' | 'brand_badge';

export type BrandIconId = 'candle_crow';

export interface SplashEffectPreset {
  id: SplashEffectId;
  name: string;
  swatchColors: [string, string];
}

export interface MistSplashSettings {
  effectId: SplashEffectId;
  brandIconId: BrandIconId;
  wallpaperUrl: string;
  showText: boolean;
  introEn: string;
  introCn: string;
  centerTitle: string;
  enterText: string;
  quotes: string[];
}

export type DesktopWidgetSize = string;

export interface CustomWidgetTemplate {
  id: string;
  name: string;
  size: DesktopWidgetSize;
  spanCols?: number;
  spanRows?: number;
  title: string;
  subtitle: string;
  imageUrl: string;
  html: string;
  css: string;
  frameless?: boolean;
  autoScale?: boolean;
  updatedAt: number;
}

export interface StoryRoomSettings {
  statusBarProtocolEnabled: boolean;
  dialogueHighlightEnabled: boolean;
  hideInlineStatusBar: boolean;
  customCss: string;
  immersiveMode: boolean;
  syncedChatThemeId?: string;
}

export interface StoryBeautifyVisualConfig {
  wallpaperUrl?: string;
  wallpaperBlur?: number;
  wallpaperOpacity?: number;
  cardBg?: string;
  cardText?: string;
  userCardBg?: string;
  userCardText?: string;
  borderColor?: string;
  accentColor?: string;
  cardRadius?: number;
  fontFamily?: string;
}

export interface StoryBeautifyPreset {
  id: string;
  name: string;
  description: string;
  css: string;
  visual?: StoryBeautifyVisualConfig;
  updatedAt: number;
}

export interface SimulatorThemeVisualConfig {
  wallpaperUrl?: string;
  wallpaperBlur?: number;
  wallpaperOpacity?: number;
  shadeColor?: 'black' | 'white' | 'none';
  shadeOpacity?: number;
  fontFamily?: string;
  textColor?: string;
  mutedColor?: string;
  accentColor?: string;
  headerBg?: string;
  inputBarBg?: string;
  userBubbleBg?: string;
  userBubbleText?: string;
  cardBg?: string;
  cardBorder?: string;
  cardRadius?: number;
}

export interface SimulatorThemePreset {
  id: string;
  name: string;
  description: string;
  css: string;
  visual?: SimulatorThemeVisualConfig;
  updatedAt: number;
}

export type VenusBeautifyScope = 'auto' | 'global' | 'chat' | 'story' | 'simulator' | 'widget';

export type VenusResolvedScope = 'global' | 'chat' | 'story' | 'simulator' | 'widget';

export interface VenusThemeDraft {
  scope: VenusResolvedScope;
  name: string;
  description: string;
  css: string;
  palette?: Partial<ThemePaletteTokens>;
  globalVisual?: GlobalThemeVisualConfig;
  wallpaperUrl?: string;
  chatVisual?: ChatThemeVisualConfig;
  storyVisual?: StoryBeautifyVisualConfig;
  simVisual?: SimulatorThemeVisualConfig;
  widgetConfig?: {
    size: string;
    title: string;
    subtitle: string;
    html: string;
  };
  autoApplyRequested?: boolean;
}

export interface SpiritChatMessage {
  id: string;
  spiritId: 'venus';
  role: 'user' | 'spirit';
  content: string;
  requestedScope?: VenusBeautifyScope;
  draft?: VenusThemeDraft;
  savedPresetId?: string;
  savedScope?: VenusResolvedScope;
  appliedLabel?: string;
  createdAt: number;
}

export type DesktopItemRef =
  | {
      instanceId: string;
      kind: 'app';
      appId: import('./navigation').HomeAppId;
      col?: number;
      row?: number;
    }
  | {
      instanceId: string;
      kind: 'widget';
      widgetId: string;
      col?: number;
      row?: number;
    }
  | {
      instanceId: string;
      kind: 'tool';
      toolId: string;
      col?: number;
      row?: number;
    };

export interface DesktopPage {
  id: string;
  items: DesktopItemRef[];
}

// ==========================================
// 时间管理（现实时间 / 虚拟时间互斥开关）
// ==========================================

export type TimeMode = 'real' | 'virtual';

export interface TimeSettings {
  mode: TimeMode;
  virtualBaseTimestamp: number;
  virtualAnchorRealTimestamp: number;
}

// ==========================================
// 面具（用户人设 / OC 设定与绑定）
// ==========================================

export interface UserMask {
  id: string;
  name: string;
  avatar: string;
  gender: string;
  age: string;
  identity: string;
  appearance: string;
  personality: string;
  background: string;
  isGlobal: boolean;
  boundRoomIds: string[];
  updatedAt: number;
}

export type Persona = UserMask;

// ==========================================
// RikkaHub / SillyTavern 扩展模块（正则工坊、快捷指令、上下文与 Token 实验室）
// ==========================================

export interface GlobalRegexRule extends StRegexScript {
  id: string;
  scope: 'global' | 'character';
  characterIds: string[];
  order: number;
  updatedAt: number;
}

export interface QuickReplyItem {
  id: string;
  label: string;
  message: string;
  autoSend: boolean;
  order: number;
}

export interface QuickReplySet {
  id: string;
  name: string;
  scope: 'global' | 'character';
  characterIds: string[];
  enabled: boolean;
  items: QuickReplyItem[];
  updatedAt: number;
}

export interface TokenUsageRecord {
  id: string;
  characterId: string;
  characterName: string;
  mode: 'chat' | 'story' | 'summary' | 'translate';
  model: string;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  totalTokens: number;
  isEstimated: boolean;
  createdAt: number;
}

export interface TavernEngineSettings {
  prefixCacheOptimization: boolean;
  antiBlankRetries: number;
  stripThinking: boolean;
  showQuickReplyBar: boolean;
  translateTargetLang: string;
  chatManualTriggerMode?: boolean;
  proactiveChatEnabled?: boolean;
  proactiveChatIntervalMinutes?: number;
  proactiveChatMaxConsecutive?: number;
}

// ==========================================
// 工具箱（AI 即时生成沙盒微应用模块，可独立移除）
// ==========================================

export type ToolboxIconKey =
  | 'wrench'
  | 'timer'
  | 'sparkles'
  | 'dice'
  | 'notepad'
  | 'calculator'
  | 'compass'
  | 'calendar'
  | 'heart'
  | 'music';

export interface ToolboxApp {
  id: string;
  name: string;
  description: string;
  iconName: ToolboxIconKey;
  accentColor?: string;
  prompt: string;
  html: string;
  isBuiltin?: boolean;
  nativeRunner?: 'music_player';
  createdAt: number;
  updatedAt: number;
}

export type MusicPlayMode = 'sequence' | 'shuffle' | 'repeat_one';

export type MusicTrackSource = 'local' | 'url';

export interface MusicTrackItem {
  id: string;
  title: string;
  artist?: string;
  sourceType: MusicTrackSource;
  audioUrl?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  durationSec?: number;
  addedAt: number;
}

// ==========================================
// 涂鸦 ZCode 工作台（参考 TANGZHUO12/zcode-android）
// ==========================================

export type ZCodeSkinMode = 'paper_light' | 'paper_dark';

export type ZCodeAgentMode = 'build' | 'plan';

export interface ZCodeFile {
  path: string;
  content: string;
  language: string;
  updatedAt: number;
}

export interface ZCodeToolTrace {
  id: string;
  action: 'read' | 'write' | 'delete' | 'preview' | 'plan' | 'compact';
  target: string;
  summary: string;
  status: 'done' | 'error';
}

export interface ZCodeMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  reasoningSummary?: string;
  toolTraces?: ZCodeToolTrace[];
  modeUsed?: ZCodeAgentMode;
  createdAt: number;
}

export interface ZCodeQueuedItem {
  id: string;
  text: string;
  createdAt: number;
}

export interface ZCodeProject {
  id: string;
  name: string;
  goal: string;
  agentMode: ZCodeAgentMode;
  files: ZCodeFile[];
  messages: ZCodeMessage[];
  queue: ZCodeQueuedItem[];
  createdAt: number;
  updatedAt: number;
}

// ==========================================
// 小岛角色自由活动与悬浮状态
// ==========================================

export type IslandZoneId = 'farm' | 'orchard' | 'villa' | 'harbor' | 'lakeside' | 'ginkgo';

export type IslandInteriorRoomId =
  | 'living'
  | 'dining'
  | 'kitchen'
  | 'master'
  | 'study'
  | 'guest'
  | 'bath'
  | 'terrace';

export interface IslandCharacterState {
  characterId: string;
  locationArea?: 'exterior' | 'interior';
  zoneId: IslandZoneId;
  interiorRoomId?: IslandInteriorRoomId;
  interiorPanX?: number;
  interiorY?: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  statusText: string;
  kaomoji: string;
  lastGiftName?: string;
  giftMoodUntil?: number;
  updatedAt: number;
}

export interface IslandUserState {
  locationArea: 'exterior' | 'interior';
  zoneId: IslandZoneId;
  interiorRoomId: IslandInteriorRoomId;
  interiorPanX: number;
  interiorY: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  statusText: string;
  updatedAt: number;
}

export interface IslandInteractionRequest {
  id: string;
  characterId: string;
  characterName: string;
  tier: IslandBehaviorTier;
  actionLabel: string;
  messageText: string;
  kaomoji: string;
  locationArea: 'exterior' | 'interior';
  zoneId: IslandZoneId;
  interiorRoomId?: IslandInteriorRoomId;
  locationLabel: string;
  createdAt: number;
}

// ==========================================
// 20+ 人生恋爱模拟器 · 行为权限与动作白名单设定
// ==========================================

export type IslandBehaviorTier = 'daily' | 'romance' | 'nsfw';

export interface IslandBehaviorActionItem {
  id: string;
  label: string;
  note: string;
  tier: IslandBehaviorTier;
  enabled: boolean;
  kaomoji?: string;
  isPreset?: boolean;
}

export interface IslandBehaviorPolicy {
  adultConfirmed20Plus: boolean;
  allowRomance: boolean;
  allowNsfw: boolean;
  strictWhitelist: boolean;
  actions: IslandBehaviorActionItem[];
  updatedAt: number;
}

export interface CharacterBehaviorOverride extends IslandBehaviorPolicy {
  useGlobalDefault: boolean;
}

// ==========================================
// 备孕 / BG孕期 / 收养 / 子女养育 / 私人博物馆 / 面对面互动
// ==========================================

export type IslandContraceptionStatus = 'contraception' | 'trying' | 'pregnant' | 'adopting';
export type IslandConceptionMode = 'bg_pregnancy' | 'adoption';
export type IslandPregnancyStage = 'none' | 'prep' | 'early' | 'mid' | 'late';
export type IslandChildStage = 'infant' | 'toddler' | 'child';

export interface IslandPairFamilyState {
  characterId: string;
  contraceptionStatus: IslandContraceptionStatus;
  conceptionMode: IslandConceptionMode;
  pregnantParty: 'character' | 'user' | null;
  stage: IslandPregnancyStage;
  stageProgress: number; // 0-100
  startedAt?: number;
  lastProgressAt?: number;
  lastStageAdvanceAt?: number;
  checkupCount: number;
  lastReactionText?: string;
  updatedAt: number;
}

export interface IslandChildProfile {
  id: string;
  parentCharacterId: string;
  parentCharacterName: string;
  conceptionMode: IslandConceptionMode;
  name: string;
  gender: '男宝宝' | '女宝宝' | '小宝贝';
  stage: IslandChildStage;
  stageProgress: number; // 0-100
  avatar: string;
  personalityNote: string;
  locationArea: 'exterior' | 'interior';
  zoneId: IslandZoneId;
  interiorRoomId: IslandInteriorRoomId;
  x: number;
  z: number;
  statusText: string;
  kaomoji: string;
  chatEnabled: boolean;
  bornAt: number;
  lastProgressAt: number;
  updatedAt: number;
}

export type IslandMuseumExhibitCategory =
  | 'gift'
  | 'date'
  | 'ultrasound'
  | 'birth'
  | 'growth'
  | 'interaction';

export interface IslandMuseumExhibit {
  id: string;
  characterId: string;
  characterName: string;
  category: IslandMuseumExhibitCategory;
  title: string;
  description: string;
  locationLabel: string;
  kaomoji?: string;
  createdAt: number;
}

export interface IslandFaceToFaceTurn {
  id: string;
  sender: 'user' | 'character';
  text: string;
  actionLabel?: string;
  tier?: IslandBehaviorTier;
  kaomoji?: string;
  createdAt: number;
}

export interface IslandReturnNote {
  characterId: string;
  characterName: string;
  avatar: string;
  locationLabel: string;
  noteText: string;
  kaomoji: string;
  tag?: string;
}

// ==========================================
// 通讯录角色单向关系网（A -> B 称呼、关系、态度）
// ==========================================

export interface CharacterRelationEdge {
  id: string;
  fromCharId: string;
  toCharId: string;
  callName: string;
  relationLabel: string;
  attitudeNote: string;
  closeness: number;
  updatedAt: number;
}

// ==========================================
// 圈子 APP（朋友圈时间线与角色自发动态）
// ==========================================

export interface MomentsLike {
  actorType: 'user' | 'character';
  actorId: string;
  actorName: string;
  createdAt: number;
}

export interface MomentsComment {
  id: string;
  authorType: 'user' | 'character';
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  replyToType?: 'user' | 'character';
  replyToId?: string;
  replyToName?: string;
  content: string;
  createdAt: number;
}

export interface MomentsPost {
  id: string;
  authorType: 'user' | 'character';
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  content: string;
  images: string[];
  location?: string;
  likes: MomentsLike[];
  comments: MomentsComment[];
  createdAt: number;
}

export interface MomentsActivityMeta {
  lastAutoRoundRealAt: number;
  lastAutoRoundEffectiveAt: number;
}

// ==========================================
// 模拟器世界卡数据类型
// ==========================================

export interface SimulatorWorldNpc {
  id: string;
  name: string;
  description: string;
}

export interface SimulatorStatusItem {
  id: string;
  label: string;
  value: string;
}

export interface SimulatorDisplaySettings {
  brightness: number;
  blur: number;
  shadeColor: 'black' | 'white' | 'none';
  shadeOpacity: number;
}

export interface SimulatorMemoryUpdates {
  short: string[];
  nodes: string[];
  archive?: string;
}

export interface SimulatorMemoryState {
  rules: string;
  keyNodes: string[];
  shortTerm: string[];
  longTerm: Array<{ vol: number; summary: string }>;
}

export interface SimulatorInventoryItem {
  id: string;
  name: string;
  category?: string;
  description: string;
  unlockDescription?: string;
  unlockType: 'initial' | 'hidden_round' | 'hidden_condition' | 'ai_trigger';
  unlockRound?: number;
  unlockCondition?: string;
  consumable?: boolean;
}

export interface SimulatorBranchInventoryEntry {
  itemId: string;
  name: string;
  category?: string;
  description: string;
  unlockDescription?: string;
  unlocked: boolean;
  unlockedAtRound?: number;
  count?: number;
  lost?: boolean;
  lostReason?: string;
}

export interface SimulatorCommandPreset {
  id: string;
  command: string;
  description: string;
  timePause?: boolean;
  outputTemplate?: string;
}

export interface SimulatorTurnInventoryEvent {
  action: 'get' | 'use' | 'lost' | 'update';
  name: string;
  detail?: string;
}

export interface SimulatorTurnItem {
  id: string;
  role: 'opening' | 'character' | 'user';
  content: string;
  createdAt: number;
  memUpdates?: SimulatorMemoryUpdates;
  slots?: Record<string, string>;
  inventoryEvents?: SimulatorTurnInventoryEvent[];
}

export interface SimulatorSaveBranch {
  id: string;
  name: string;
  turns: SimulatorTurnItem[];
  extraWorldBookIds?: string[];
  userExtraPrompt?: string;
  memory?: SimulatorMemoryState;
  sidebarHtml?: string;
  statusBarsSnapshot?: SimulatorStatusItem[];
  inventory?: SimulatorBranchInventoryEntry[];
  updatedAt: number;
}

export interface SimulatorWorldData {
  id: string;
  name: string;
  summary: string;
  authorNote?: string;
  defaultPlayerCognition?: string;
  ageRating?: 'all' | '18+';
  styleOutputNote?: string;
  cover: string;
  tags: string[];
  characters: SimulatorWorldNpc[];
  openingSetting: string;
  alternateGreetings?: string[];
  activeGreetingIndex?: number;
  statusBars: SimulatorStatusItem[];
  commandPanels?: SimulatorCommandPreset[];
  inventoryItems?: SimulatorInventoryItem[];
  systemInstruction: string;
  worldBook: WorldBook;
  extraWorldBookIds?: string[];
  regexScripts?: StRegexScript[];
  winLossRules: string;
  antiLeak?: boolean;
  displaySettings?: SimulatorDisplaySettings;
  customCss?: string;
  selectedApiId: string;
  selectedPresetId: string;
  selectedMaskId: string;
  sourceCard?: CharacterCard;
}

// ==========================================
// 学不学 APP（英日双语背单词小游戏 + 白泽精灵）
// ==========================================

export type StudyLanguage = 'en' | 'ja';

export type StudyWordLevel = 1 | 2 | 3 | 4;

export type StudyDeckCategory = 'builtin' | 'custom' | 'ai';

export interface StudyWordEntry {
  id: string;
  language: StudyLanguage;
  word: string;
  reading?: string;
  meaning: string;
  example?: string;
  exampleMeaning?: string;
  level: StudyWordLevel;
  deckId: string;
}

export interface StudyWordDeck {
  id: string;
  name: string;
  language: StudyLanguage;
  level: StudyWordLevel;
  category: StudyDeckCategory;
  description?: string;
  createdAt: number;
}

export type BaizeExpressionKey = 'idle' | 'happy' | 'encourage' | 'proud';

export type ShopThemeStyle = 'cream' | 'candy';

export interface ShopMenuItem {
  id: string;
  name: string;
  categoryLabel: string;
  minLevel: StudyWordLevel;
  basePrice: number;
  unlockCost: number;
  dishKind: 'latte' | 'bun' | 'cake' | 'ramen' | 'bento' | 'parfait' | 'steak' | 'tea';
}

export interface ShopGameState {
  coins: number;
  day: number;
  shopTier: 1 | 2 | 3;
  themeStyle: ShopThemeStyle;
  unlockedMenuIds: string[];
  reputation: number;
  totalServed: number;
}

// ==========================================
// 「他的陪伴」卡片式伴侣空间数据类型
// ==========================================

export interface CompanionDeletedDraft {
  id: string;
  text: string;
  deletedAtLabel: string;
  reasonHint: string;
  followedUp?: boolean;
  createdAt: number;
}

export interface CompanionObservationState {
  mood: string;
  activity: string;
  location: string;
  innerMonologue: string;
  memoNotes: string[];
  deletedDrafts: CompanionDeletedDraft[];
  listeningTitle: string;
  listeningArtist?: string;
  refreshedAt: number;
}

export interface CompanionDateTurn {
  id: string;
  sender: 'user' | 'character';
  text: string;
  choiceLabel?: string;
  createdAt: number;
}

export interface CompanionDateSession {
  id: string;
  characterId: string;
  spotId: string;
  spotName: string;
  weatherLabel: string;
  openingScene: string;
  turns: CompanionDateTurn[];
  choices: string[];
  ended: boolean;
  createdAt: number;
}

export interface CompanionPolaroidStub {
  id: string;
  characterId: string;
  characterName: string;
  spotName: string;
  dateLabel: string;
  weatherLabel: string;
  quote: string;
  summary: string;
  ticketNo: string;
  createdAt: number;
}

export interface CompanionDiaryEntry {
  id: string;
  characterId: string;
  title: string;
  dateLabel: string;
  moodLabel: string;
  content: string;
  secretWhisper: string;
  createdAt: number;
}

export interface CompanionHighlightItem {
  id: string;
  characterId: string;
  sourceLabel: string;
  quote: string;
  note: string;
  createdAt: number;
}

export interface CompanionKeepsakeItem {
  id: string;
  characterId: string;
  name: string;
  originLabel: string;
  story: string;
  obtainedAt: number;
}

export interface CompanionScriptTurn {
  id: string;
  role: 'narrator' | 'character' | 'user';
  text: string;
  choiceLabel?: string;
  createdAt: number;
}

export interface CompanionScriptRun {
  id: string;
  characterId: string;
  themeId: string;
  themeTitle: string;
  synopsis: string;
  round: number;
  maxRounds: number;
  tacitScore: number;
  heartbeatScore: number;
  suspenseScore: number;
  turns: CompanionScriptTurn[];
  currentChoices: string[];
  status: 'playing' | 'ended';
  endingTitle?: string;
  endingSummary?: string;
  archivedToMemory: boolean;
  updatedAt: number;
}

export interface CompanionBlindboxDaily {
  dateKey: string;
  characterId: string;
  dream?: {
    title: string;
    fragment: string;
    symbol: string;
  };
  letter?: {
    lines: string[];
    postscript: string;
  };
  quiz?: {
    question: string;
    options: string[];
    selectedIndex?: number;
    characterAnswerIndex: number;
    reaction: string;
  };
  radio?: {
    stationName: string;
    quote: string;
    songTitle: string;
    songArtist: string;
    hostNote: string;
    matchedTrackId?: string;
  };
  refreshedAt: number;
}

export interface CompanionCozyRoom {
  imageUrl: string;
  roomTitle: string;
  roomStyleSummary: string;
  promptUsed: string;
  interiorDetails: string[];
  customAtmosphere?: string;
  updatedAt: number;
}

export interface CompanionCharacterBundle {
  observation?: CompanionObservationState;
  cozyRoom?: CompanionCozyRoom | null;
  activeDate?: CompanionDateSession | null;
  polaroids: CompanionPolaroidStub[];
  diaries: CompanionDiaryEntry[];
  highlights: CompanionHighlightItem[];
  keepsakes: CompanionKeepsakeItem[];
  activeScript?: CompanionScriptRun | null;
  scriptHistory: CompanionScriptRun[];
  blindbox?: CompanionBlindboxDaily | null;
}

export interface CompanionStateStore {
  selectedCharacterId: string | null;
  byChar: Record<string, CompanionCharacterBundle>;
}


