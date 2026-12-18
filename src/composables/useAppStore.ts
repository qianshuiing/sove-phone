import { computed, nextTick, ref, watch } from 'vue';
import type {
  AiSummarySettings,
  BrandIconId,
  CharacterProfile,
  CharacterVariableDefinition,
  CharacterVariableRuntimeStore,
  CharacterVariableValue,
  ChatApiProfile,
  ChatMessage,
  ChatMessageType,
  ChatMessageVariant,
  ChatPreset,
  ChatThemePreset,
  CustomWidgetTemplate,
  DesktopItemRef,
  DesktopPage,
  GlobalRegexRule,
  GlobalThemePreset,
  GroupChat,
  ImageApiSettings,
  IndexedMemory,
  MemoryArchive,
  MistSplashSettings,
  PermanentMemory,
  PresetMode,
  QuickReplySet,
  ShortTermMemory,
  SimulatorThemePreset,
  SpiritChatMessage,
  SplashEffectPreset,
  StickerItem,
  StoryBeautifyPreset,
  StoryRoomSettings,
  StoryUiThemeId,
  TavernEngineSettings,
  TimeMode,
  TimeSettings,
  TokenUsageRecord,
  ToolboxApp,
  TransferStatus,
  UserMask,
  VoiceApiSettings,
  WorldBook,
  ZCodeProject,
  ZCodeSkinMode,
  IslandCharacterState,
  IslandUserState,
  IslandBehaviorPolicy,
  CharacterBehaviorOverride,
  IslandPairFamilyState,
  IslandChildProfile,
  IslandMuseumExhibit,
  IslandFaceToFaceTurn,
  CharacterRelationEdge,
  MomentsPost,
  MomentsLike,
  MomentsComment,
  MomentsActivityMeta,
  CompanionBlindboxDaily,
  CompanionCharacterBundle,
  CompanionCozyRoom,
  CompanionDateSession,
  CompanionDiaryEntry,
  CompanionHighlightItem,
  CompanionKeepsakeItem,
  CompanionObservationState,
  CompanionPolaroidStub,
  CompanionScriptRun,
  CompanionStateStore,
  VariableAuditLogEntry,
  VariableChangeRecord,
  VariableConversationScope,
  VariableMessageSnapshot,
} from '../types/models';
import {
  applyParsedVariableUpdates,
  normalizeVariableDefinitions,
  parseVariableUpdatesFromReply,
  resolveVariableValues,
} from '../utils/variableEngine';
import type { HomeAppId } from '../types/navigation';
import {
  matchIndexedMemoriesByText,
  summarizeMessagesIntoArchive,
} from '../utils/memoryEngine';
import { DEFAULT_STICKERS } from '../utils/chatPromptEngine';
import { createDefaultPreset, createDefaultStoryPreset } from '../utils/presetIO';
import { getDefaultThemeForCharacter } from '../utils/storyHtmlRenderer';
import {
  BUILTIN_GLOBAL_THEMES,
  BUILTIN_SIMULATOR_THEMES,
  BUILTIN_STORY_BEAUTIFY_PRESETS,
  createDefaultChatTheme,
  createDefaultGlobalTheme,
  DEFAULT_CHAT_THEME_ID,
  DEFAULT_GLOBAL_THEME_ID,
  DEFAULT_SIMULATOR_THEME_ID,
  DEFAULT_STORY_BEAUTIFY_ID,
  resolveThemePalette,
} from '../utils/themeCssEngine';
import { createDefaultTimeSettings, getEffectiveNow } from '../utils/timeEngine';
import {
  cloneDefaultPresetActions,
  createDefaultGlobalBehaviorPolicy,
  normalizeBehaviorPolicy,
  normalizeCharacterBehaviorOverride,
} from '../utils/behaviorWhitelist';
import {
  buildPregnancyReaction,
  createDefaultPairFamilyState,
  detectBgOrAdoptionMode,
  getChildCareReaction,
  getChildStageLabel,
  getDefaultChildAvatar,
  getNextChildStage,
  getNextPregnancyStage,
  getPregnancyStageLabel,
} from '../utils/islandFamilyEngine';
import { getCharacterLocationLabel } from '../utils/islandCharacters';
import {
  BUILTIN_MUSIC_PLAYER_TOOL_ID,
  createDefaultMusicPlayerTool,
} from '../utils/toolboxEngine';
import { hydrateMusicPlayerFromIdb, MUSIC_STORAGE_KEYS, useMusicPlayer } from './useMusicPlayer';
import { hydrateXuBuXueFromIdb, XUBUXUE_STORAGE_KEYS } from './useXuBuXueStore';
import {
  dismissStorageAlert,
  enqueuePersistRaw,
  ensurePersistentStoragePermission,
  flushAllPendingWrites,
  idbReadAllEntries,
  persistKeyValue,
  pruneOversizedLocalStorageMirrors,
  refreshStorageMetrics,
  storageAlert,
  storageMetrics,
} from '../utils/idbStorage';

const STORAGE_KEYS = {
  worldBooks: 'mini_phone_world_books_v1',
  characters: 'mini_phone_characters_v1',
  singleChats: 'mini_phone_single_chats_v1',
  groupChats: 'mini_phone_group_chats_v1',
  storyChats: 'mini_phone_story_chats_v1',
  storyThemes: 'mini_phone_story_themes_v1',
  storyRoomSettings: 'mini_phone_story_room_settings_v1',
  memoryArchives: 'mini_phone_memory_archives_v1',
  activeArchives: 'mini_phone_active_archives_v1',
  aiSettings: 'mini_phone_ai_summary_settings_v1',
  chatApiProfiles: 'mini_phone_chat_api_profiles_v1',
  activeChatApiId: 'mini_phone_active_chat_api_id_v1',
  imageApiSettings: 'mini_phone_image_api_settings_v1',
  voiceApiSettings: 'mini_phone_voice_api_settings_v1',
  presets: 'mini_phone_presets_v1',
  activePresetId: 'mini_phone_active_preset_id_v1',
  activeStoryPresetId: 'mini_phone_active_story_preset_id_v1',
  stickers: 'mini_phone_stickers_v1',
  globalThemes: 'mini_phone_global_themes_v1',
  activeGlobalThemeId: 'mini_phone_active_global_theme_id_v1',
  chatThemes: 'mini_phone_chat_themes_v1',
  chatThemeByChar: 'mini_phone_chat_theme_by_char_v1',
  customWidgets: 'mini_phone_custom_widgets_v1',
  customAppIcons: 'mini_phone_custom_app_icons_v1',
  mistSplashSettings: 'mini_phone_mist_splash_v1',
  desktopPages: 'mini_phone_desktop_pages_v1',
  timeSettings: 'mini_phone_time_settings_v1',
  userMasks: 'mini_phone_user_masks_v1',
  maskByChar: 'mini_phone_mask_by_char_v1',
  maskByGroup: 'mini_phone_mask_by_group_v1',
  globalRegexRules: 'mini_phone_global_regex_rules_v1',
  quickReplySets: 'mini_phone_quick_reply_sets_v1',
  tokenUsageLogs: 'mini_phone_token_usage_logs_v1',
  tavernSettings: 'mini_phone_tavern_settings_v1',
  toolboxApps: 'mini_phone_toolbox_apps_v1',
  toolboxAppData: 'mini_phone_toolbox_data_v1',
  musicToolboxSeeded: 'mini_phone_music_toolbox_seeded_v1',
  zcodeProjects: 'mini_phone_zcode_projects_v1',
  zcodeSkinMode: 'mini_phone_zcode_skin_v1',
  islandGuestIds: 'mini_phone_island_guests_v1',
  islandCharacterStates: 'mini_phone_island_char_states_v1',
  islandUserState: 'mini_phone_island_user_state_v1',
  globalBehaviorPolicy: 'mini_phone_global_behavior_policy_v1',
  characterBehaviorOverrides: 'mini_phone_char_behavior_overrides_v1',
  islandFamilyByChar: 'mini_phone_island_family_v1',
  islandChildren: 'mini_phone_island_children_v1',
  islandMuseumExhibits: 'mini_phone_island_museum_v1',
  islandFaceToFaceByChar: 'mini_phone_island_f2f_v1',
  islandChildChats: 'mini_phone_island_child_chats_v1',
  islandLastLeftAt: 'mini_phone_island_last_left_v1',
  characterRelations: 'mini_phone_character_relations_v1',
  momentsPosts: 'mini_phone_moments_posts_v1',
  momentsActivityMeta: 'mini_phone_moments_meta_v1',
  proactiveMeta: 'mini_phone_proactive_meta_v1',
  companionState: 'mini_phone_companion_state_v1',
  characterVariableStates: 'mini_phone_char_var_states_v1',
  storyBeautifyPresets: 'mini_phone_story_beautify_presets_v1',
  activeGlobalStoryBeautifyId: 'mini_phone_active_global_story_beautify_v1',
  storyBeautifyByChar: 'mini_phone_story_beautify_by_char_v1',
  simulatorThemes: 'mini_phone_simulator_themes_v1',
  activeGlobalSimulatorThemeId: 'mini_phone_active_global_simulator_theme_v1',
  simulatorThemeByWorld: 'mini_phone_simulator_theme_by_world_v1',
  spiritMessages: 'mini_phone_spirit_messages_v1',
} as const;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const SPLASH_BOOT_META_KEY = 'mini_phone_splash_boot_meta_v1';

interface SplashBootMeta {
  effectId?: MistSplashSettings['effectId'];
  brandIconId?: BrandIconId;
  hasWallpaper?: boolean;
}

function readSplashBootMeta(): SplashBootMeta {
  return readStorage<SplashBootMeta>(SPLASH_BOOT_META_KEY, {});
}

function writeSplashBootMeta(settings: MistSplashSettings) {
  try {
    window.localStorage.setItem(
      SPLASH_BOOT_META_KEY,
      JSON.stringify({
        effectId: settings.effectId,
        brandIconId: settings.brandIconId,
        hasWallpaper: Boolean(settings.wallpaperUrl?.trim()),
      })
    );
  } catch {
    // ignore storage errors
  }
}

let bootInitDone = false;
let isHydratingFromIdb = false;
const isStoreHydrated = ref(false);
const dirtyKeysDuringBoot = new Set<string>();

function writeStorage<T>(key: string, value: T) {
  if (isHydratingFromIdb) return;
  if (bootInitDone) dirtyKeysDuringBoot.add(key);
  persistKeyValue(key, value);
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const worldBooks = ref<WorldBook[]>(
  readStorage<Array<WorldBook & { scope?: string }>>(STORAGE_KEYS.worldBooks, []).map((book) => ({
    id: book.id,
    name: book.name,
    description: book.description,
    isGlobal: Boolean(book.isGlobal || book.scope === 'global'),
    tags: Array.isArray(book.tags) ? book.tags : [],
    entries: Array.isArray(book.entries) ? book.entries : [],
    updatedAt: book.updatedAt ?? Date.now(),
  }))
);

const characters = ref<CharacterProfile[]>(
  readStorage<Array<Partial<CharacterProfile>>>(STORAGE_KEYS.characters, []).map((char) => {
    const spec = char.card?.spec === 'chara_card_v2' ? 'chara_card_v2' : 'chara_card_v3';
    return {
      id: char.id || createId('char'),
      avatar: char.avatar || '',
      avatarSource: char.avatarSource === 'url' ? 'url' : 'local',
      name: char.name || '',
      age: char.age || '',
      gender: char.gender || '',
      appearance: char.appearance || '',
      relationToUser: char.relationToUser || '',
      personality: char.personality || '',
      persona: char.persona || '',
      background: char.background || '',
      worldBookIds: Array.isArray(char.worldBookIds) ? char.worldBookIds : [],
      variables: normalizeVariableDefinitions(char.variables),
      card: char.card ?? {
        spec,
        spec_version: spec === 'chara_card_v3' ? '3.0' : '2.0',
        data: {
          name: char.name || '',
          description: char.persona || '',
          personality: char.personality || '',
          scenario: '',
          first_mes: '',
          mes_example: '',
          creator_notes: '',
          system_prompt: '',
          post_history_instructions: '',
          alternate_greetings: [],
          tags: [],
          creator: '',
          character_version: '1.0',
          extensions: {},
          nickname: '',
          assets: [],
          group_greetings: [],
          creator_notes_multilingual: {},
        },
      },
      updatedAt: char.updatedAt ?? Date.now(),
    };
  })
);

const singleChats = ref<Record<string, ChatMessage[]>>(
  readStorage<Record<string, ChatMessage[]>>(STORAGE_KEYS.singleChats, {})
);
const groupChats = ref<GroupChat[]>(readStorage<GroupChat[]>(STORAGE_KEYS.groupChats, []));
const storyChats = ref<Record<string, ChatMessage[]>>(
  readStorage<Record<string, ChatMessage[]>>(STORAGE_KEYS.storyChats, {})
);
const storyThemeByChar = ref<Record<string, StoryUiThemeId>>(
  readStorage<Record<string, StoryUiThemeId>>(STORAGE_KEYS.storyThemes, {})
);

const memoryArchives = ref<Record<string, MemoryArchive[]>>(
  readStorage<Record<string, MemoryArchive[]>>(STORAGE_KEYS.memoryArchives, {})
);
const activeArchiveByChar = ref<Record<string, string>>(
  readStorage<Record<string, string>>(STORAGE_KEYS.activeArchives, {})
);
const aiSettings = ref<AiSummarySettings>(
  (() => {
    const saved = readStorage<AiSummarySettings>(STORAGE_KEYS.aiSettings, {
      apiUrl: '',
      apiKey: '',
      model: '',
      availableModels: [],
      protocol: 'auto',
      useProxy: 'auto',
    });
    return {
      ...saved,
      protocol: saved.protocol ?? 'auto',
      useProxy: saved.useProxy ?? 'auto',
    };
  })()
);

const chatApiProfiles = ref<ChatApiProfile[]>(
  (() => {
    const saved = readStorage<ChatApiProfile[]>(STORAGE_KEYS.chatApiProfiles, []);
    if (saved.length > 0) {
      return saved.map((p) => ({
        ...p,
        protocol: p.protocol ?? 'auto',
        useStream: p.useStream ?? true,
        useProxy: p.useProxy ?? 'auto',
        autoCompatRetry: p.autoCompatRetry ?? true,
      }));
    }
    return [
      {
        id: 'api_default',
        name: '默认配置',
        apiUrl: '',
        apiKey: '',
        model: '',
        temperature: 0.8,
        maxTokens: 1024,
        topP: 0.95,
        availableModels: [],
        protocol: 'auto',
        useStream: true,
        useProxy: 'auto',
        autoCompatRetry: true,
        updatedAt: Date.now(),
      },
    ];
  })()
);

const activeChatApiId = ref<string>(
  readStorage<string>(STORAGE_KEYS.activeChatApiId, chatApiProfiles.value[0]?.id || 'api_default')
);

const activeChatApiProfile = computed<ChatApiProfile>(() => {
  return (
    chatApiProfiles.value.find((p) => p.id === activeChatApiId.value) ??
    chatApiProfiles.value[0]
  );
});

const imageApiSettings = ref<ImageApiSettings>(
  (() => {
    const saved = readStorage<ImageApiSettings>(STORAGE_KEYS.imageApiSettings, {
      enabled: false,
      provider: 'auto',
      apiUrl: '',
      apiKey: '',
      model: 'dall-e-3',
      size: '1024x1024',
      useProxy: 'auto',
      availableModels: [],
    });
    return {
      ...saved,
      provider: saved.provider || 'auto',
      useProxy: saved.useProxy ?? 'auto',
      availableModels: Array.isArray(saved.availableModels) ? saved.availableModels : [],
    };
  })()
);

const voiceApiSettings = ref<VoiceApiSettings>(
  readStorage<VoiceApiSettings>(STORAGE_KEYS.voiceApiSettings, {
    enabled: false,
    provider: 'openai_tts',
    apiUrl: '',
    apiKey: '',
    groupId: '',
    model: 'tts-1',
    voiceId: 'alloy',
    speed: 1,
  })
);

const presets = ref<ChatPreset[]>(
  (() => {
    const saved: ChatPreset[] = readStorage<ChatPreset[]>(STORAGE_KEYS.presets, []).map((p) => ({
      ...p,
      mode: (p.mode === 'story' ? 'story' : 'chat') as PresetMode,
    }));
    const hasChat = saved.some((p) => p.mode === 'chat');
    const hasStory = saved.some((p) => p.mode === 'story');
    const list: ChatPreset[] = [...saved];
    if (!hasChat) list.unshift(createDefaultPreset());
    if (!hasStory) list.push(createDefaultStoryPreset());
    return list;
  })()
);

const chatPresets = computed<ChatPreset[]>(() =>
  presets.value.filter((p) => (p.mode ?? 'chat') === 'chat')
);

const storyPresets = computed<ChatPreset[]>(() =>
  presets.value.filter((p) => p.mode === 'story')
);

const activePresetId = ref<string>(
  (() => {
    const savedId = readStorage<string>(STORAGE_KEYS.activePresetId, '');
    if (chatPresets.value.some((p) => p.id === savedId)) return savedId;
    return chatPresets.value[0]?.id || 'preset_default';
  })()
);

const activeStoryPresetId = ref<string>(
  (() => {
    const savedId = readStorage<string>(STORAGE_KEYS.activeStoryPresetId, '');
    if (storyPresets.value.some((p) => p.id === savedId)) return savedId;
    return storyPresets.value[0]?.id || 'preset_story_default';
  })()
);

const activeChatPreset = computed<ChatPreset | null>(() => {
  return (
    chatPresets.value.find((p) => p.id === activePresetId.value) ??
    chatPresets.value[0] ??
    null
  );
});

const activeStoryPreset = computed<ChatPreset | null>(() => {
  return (
    storyPresets.value.find((p) => p.id === activeStoryPresetId.value) ??
    storyPresets.value[0] ??
    null
  );
});

const activePreset = activeChatPreset;

const stickers = ref<StickerItem[]>(
  (() => {
    const saved = readStorage<StickerItem[]>(STORAGE_KEYS.stickers, []);
    return saved.length > 0 ? saved : [...DEFAULT_STICKERS];
  })()
);

const globalThemes = ref<GlobalThemePreset[]>(
  (() => {
    const saved = readStorage<GlobalThemePreset[]>(STORAGE_KEYS.globalThemes, []);
    const byId = new Map<string, GlobalThemePreset>();
    for (const item of saved) {
      const builtin = BUILTIN_GLOBAL_THEMES.find((b) => b.id === item.id);
      byId.set(item.id, {
        ...item,
        palette: item.palette ?? builtin?.palette,
      });
    }
    const merged: GlobalThemePreset[] = [];
    for (const builtin of BUILTIN_GLOBAL_THEMES) {
      const existing = byId.get(builtin.id);
      if (existing) {
        merged.push(existing);
        byId.delete(builtin.id);
      } else {
        merged.push({ ...builtin });
      }
    }
    for (const custom of byId.values()) {
      merged.unshift(custom);
    }
    return merged.length > 0 ? merged : [...BUILTIN_GLOBAL_THEMES];
  })()
);

const activeGlobalThemeId = ref<string>(
  (() => {
    const savedId = readStorage<string>(STORAGE_KEYS.activeGlobalThemeId, DEFAULT_GLOBAL_THEME_ID);
    return globalThemes.value.some((t) => t.id === savedId)
      ? savedId
      : globalThemes.value[0]?.id || DEFAULT_GLOBAL_THEME_ID;
  })()
);

const activeGlobalTheme = computed<GlobalThemePreset>(() => {
  return (
    globalThemes.value.find((t) => t.id === activeGlobalThemeId.value) ??
    globalThemes.value[0] ??
    createDefaultGlobalTheme()
  );
});

const activeThemePalette = computed(() => resolveThemePalette(activeGlobalTheme.value));

const chatThemes = ref<ChatThemePreset[]>(
  (() => {
    const saved = readStorage<ChatThemePreset[]>(STORAGE_KEYS.chatThemes, []);
    return saved.length > 0 ? saved : [createDefaultChatTheme()];
  })()
);

const chatThemeByChar = ref<Record<string, string>>(
  readStorage<Record<string, string>>(STORAGE_KEYS.chatThemeByChar, {})
);

const customWidgets = ref<CustomWidgetTemplate[]>(
  readStorage<CustomWidgetTemplate[]>(STORAGE_KEYS.customWidgets, [])
);

const customAppIcons = ref<Partial<Record<HomeAppId, string>>>(
  readStorage<Partial<Record<HomeAppId, string>>>(STORAGE_KEYS.customAppIcons, {})
);

function normalizeStoryBeautifyPresetsList(saved: StoryBeautifyPreset[]): StoryBeautifyPreset[] {
  const byId = new Map<string, StoryBeautifyPreset>();
  for (const item of saved) {
    if (item && item.id) byId.set(item.id, item);
  }
  const merged: StoryBeautifyPreset[] = [];
  for (const builtin of BUILTIN_STORY_BEAUTIFY_PRESETS) {
    const existing = byId.get(builtin.id);
    if (existing) {
      merged.push({ ...builtin, ...existing });
      byId.delete(builtin.id);
    } else {
      merged.push({ ...builtin });
    }
  }
  for (const custom of byId.values()) {
    merged.unshift(custom);
  }
  return merged.length > 0 ? merged : [...BUILTIN_STORY_BEAUTIFY_PRESETS];
}

function normalizeSimulatorThemesList(saved: SimulatorThemePreset[]): SimulatorThemePreset[] {
  const byId = new Map<string, SimulatorThemePreset>();
  for (const item of saved) {
    if (item && item.id) byId.set(item.id, item);
  }
  const merged: SimulatorThemePreset[] = [];
  for (const builtin of BUILTIN_SIMULATOR_THEMES) {
    const existing = byId.get(builtin.id);
    if (existing) {
      merged.push({ ...builtin, ...existing });
      byId.delete(builtin.id);
    } else {
      merged.push({ ...builtin });
    }
  }
  for (const custom of byId.values()) {
    merged.unshift(custom);
  }
  return merged.length > 0 ? merged : [...BUILTIN_SIMULATOR_THEMES];
}

const storyBeautifyPresets = ref<StoryBeautifyPreset[]>(
  normalizeStoryBeautifyPresetsList(
    readStorage<StoryBeautifyPreset[]>(STORAGE_KEYS.storyBeautifyPresets, [])
  )
);

const activeGlobalStoryBeautifyId = ref<string>(
  (() => {
    const savedId = readStorage<string>(
      STORAGE_KEYS.activeGlobalStoryBeautifyId,
      DEFAULT_STORY_BEAUTIFY_ID
    );
    return storyBeautifyPresets.value.some((t) => t.id === savedId)
      ? savedId
      : DEFAULT_STORY_BEAUTIFY_ID;
  })()
);

const activeGlobalStoryBeautify = computed<StoryBeautifyPreset | null>(
  () =>
    storyBeautifyPresets.value.find((t) => t.id === activeGlobalStoryBeautifyId.value) ??
    storyBeautifyPresets.value[0] ??
    null
);

const storyBeautifyByChar = ref<Record<string, string>>(
  readStorage<Record<string, string>>(STORAGE_KEYS.storyBeautifyByChar, {})
);

const simulatorThemes = ref<SimulatorThemePreset[]>(
  normalizeSimulatorThemesList(
    readStorage<SimulatorThemePreset[]>(STORAGE_KEYS.simulatorThemes, [])
  )
);

const activeGlobalSimulatorThemeId = ref<string>(
  (() => {
    const savedId = readStorage<string>(
      STORAGE_KEYS.activeGlobalSimulatorThemeId,
      DEFAULT_SIMULATOR_THEME_ID
    );
    return simulatorThemes.value.some((t) => t.id === savedId)
      ? savedId
      : DEFAULT_SIMULATOR_THEME_ID;
  })()
);

const activeGlobalSimulatorTheme = computed<SimulatorThemePreset | null>(
  () =>
    simulatorThemes.value.find((t) => t.id === activeGlobalSimulatorThemeId.value) ??
    simulatorThemes.value[0] ??
    null
);

const simulatorThemeByWorld = ref<Record<string, string>>(
  readStorage<Record<string, string>>(STORAGE_KEYS.simulatorThemeByWorld, {})
);

const spiritMessages = ref<SpiritChatMessage[]>(
  readStorage<SpiritChatMessage[]>(STORAGE_KEYS.spiritMessages, [])
);

export const SPLASH_EFFECT_PRESETS: SplashEffectPreset[] = [
  {
    id: 'mist_water',
    name: '水波纹起雾',
    swatchColors: ['#DCE7F3', '#719AE0'],
  },
  {
    id: 'rain_glass',
    name: '雨打毛玻璃',
    swatchColors: ['#B8C7D6', '#4D647D'],
  },
  {
    id: 'brand_badge',
    name: '小窝徽章欢迎',
    swatchColors: ['#F9F7F2', '#6E859B'],
  },
];

export const DEFAULT_MIST_SPLASH_SETTINGS: MistSplashSettings = {
  effectId: 'mist_water',
  brandIconId: 'candle_crow',
  wallpaperUrl: '',
  showText: true,
  introEn: 'TOUCH THE GLASS.',
  introCn: '用手指擦开这层雾。',
  centerTitle: 'Mist',
  enterText: 'ENTER',
  quotes: [
    '起雾了。\n你在玻璃那边，我在这边。',
    'Fog keeps every hand that touched it,\nand lets go when no one looks.',
    '擦开一点，就多一点光；\n再擦一点，就看见外面在下雨。',
    '有些东西不必看得太清楚。隔着一层雾，屋檐是软的，路灯是圆的，连走过的陌生人都像认识了很久。等雾真散了，反倒什么都硬起来——所以我只擦开一小块，刚好够看见你。',
    '雨停很久了，窗上还在滴。',
    'All night the rain writes on the glass.\nBy morning it is wiped clean.',
    '把手放上来。\n你会发现我这边，也是凉的。',
  ],
};

function normalizeBrandIconId(_raw: unknown): BrandIconId {
  return DEFAULT_MIST_SPLASH_SETTINGS.brandIconId;
}

function normalizeMistSplashSettings(
  raw: Partial<MistSplashSettings> | null | undefined
): MistSplashSettings {
  const quotes = Array.isArray(raw?.quotes)
    ? raw!.quotes.filter((item): item is string => typeof item === 'string')
    : [...DEFAULT_MIST_SPLASH_SETTINGS.quotes];
  const validEffect = SPLASH_EFFECT_PRESETS.some((item) => item.id === raw?.effectId)
    ? raw!.effectId!
    : DEFAULT_MIST_SPLASH_SETTINGS.effectId;
  const validBrandIcon = normalizeBrandIconId(raw?.brandIconId);
  return {
    effectId: validEffect,
    brandIconId: validBrandIcon,
    wallpaperUrl: typeof raw?.wallpaperUrl === 'string' ? raw.wallpaperUrl : '',
    showText:
      typeof raw?.showText === 'boolean'
        ? raw.showText
        : DEFAULT_MIST_SPLASH_SETTINGS.showText,
    introEn:
      typeof raw?.introEn === 'string'
        ? raw.introEn
        : DEFAULT_MIST_SPLASH_SETTINGS.introEn,
    introCn:
      typeof raw?.introCn === 'string'
        ? raw.introCn
        : DEFAULT_MIST_SPLASH_SETTINGS.introCn,
    centerTitle:
      typeof raw?.centerTitle === 'string'
        ? raw.centerTitle
        : DEFAULT_MIST_SPLASH_SETTINGS.centerTitle,
    enterText:
      typeof raw?.enterText === 'string'
        ? raw.enterText
        : DEFAULT_MIST_SPLASH_SETTINGS.enterText,
    quotes,
  };
}

const mistSplashSettings = ref<MistSplashSettings>(
  (() => {
    const rawLocal = readStorage<Partial<MistSplashSettings> | null>(
      STORAGE_KEYS.mistSplashSettings,
      null
    );
    const bootMeta = readSplashBootMeta();
    return normalizeMistSplashSettings(
      rawLocal ?? {
        effectId: bootMeta.effectId,
        brandIconId: bootMeta.brandIconId,
      }
    );
  })()
);

export const DESKTOP_COLS = 4;
export const DESKTOP_ROWS = 4;
export const DESKTOP_PAGE_CAPACITY = DESKTOP_COLS * DESKTOP_ROWS;

const ALL_HOME_APPS: HomeAppId[] = [
  'chat',
  'story',
  'contacts',
  'worldbook',
  'memory',
  'mask',
  'theme',
  'settings',
  'regex',
  'quickreply',
  'promptlab',
  'toolbox',
  'zcode',
  'moments',
  'xubuxue',
  'spirit',
];

export function parseWidgetSpan(
  widget?: Partial<CustomWidgetTemplate> | null
): { w: number; h: number } {
  if (!widget) return { w: 2, h: 2 };
  if (
    typeof widget.spanCols === 'number' &&
    typeof widget.spanRows === 'number' &&
    Number.isFinite(widget.spanCols) &&
    Number.isFinite(widget.spanRows)
  ) {
    return {
      w: Math.max(1, Math.min(DESKTOP_COLS, Math.round(widget.spanCols))),
      h: Math.max(1, Math.min(DESKTOP_ROWS, Math.round(widget.spanRows))),
    };
  }
  const raw = String(widget.size || '2x2').trim().toLowerCase();
  const match = raw.match(/^(\d+)\s*[x×*]\s*(\d+)$/);
  if (match) {
    return {
      w: Math.max(1, Math.min(DESKTOP_COLS, Number.parseInt(match[1], 10))),
      h: Math.max(1, Math.min(DESKTOP_ROWS, Number.parseInt(match[2], 10))),
    };
  }
  return { w: 2, h: 2 };
}

export function getDesktopItemSpan(
  item: DesktopItemRef,
  widgets: CustomWidgetTemplate[] = customWidgets.value
): { w: number; h: number } {
  if (item.kind === 'app' || item.kind === 'tool') return { w: 1, h: 1 };
  const tpl = widgets.find((w) => w.id === item.widgetId);
  return parseWidgetSpan(tpl);
}

interface GridRect {
  col: number;
  row: number;
  w: number;
  h: number;
}

function rectsOverlap(a: GridRect, b: GridRect): boolean {
  return (
    a.col < b.col + b.w &&
    a.col + a.w > b.col &&
    a.row < b.row + b.h &&
    a.row + a.h > b.row
  );
}

function isWithinGrid(col: number, row: number, w: number, h: number): boolean {
  return (
    Number.isInteger(col) &&
    Number.isInteger(row) &&
    col >= 0 &&
    row >= 0 &&
    col + w <= DESKTOP_COLS &&
    row + h <= DESKTOP_ROWS
  );
}

function findAvailableSlot(
  items: DesktopItemRef[],
  w: number,
  h: number,
  options?: {
    ignoreIds?: Set<string>;
    preferredCol?: number;
    preferredRow?: number;
    extraOccupied?: GridRect[];
    widgets?: CustomWidgetTemplate[];
  }
): { col: number; row: number } | null {
  const widgets = options?.widgets ?? customWidgets.value;
  const occupied: GridRect[] = [...(options?.extraOccupied ?? [])];

  for (const existing of items) {
    if (options?.ignoreIds?.has(existing.instanceId)) continue;
    const span = getDesktopItemSpan(existing, widgets);
    if (
      typeof existing.col === 'number' &&
      typeof existing.row === 'number' &&
      isWithinGrid(existing.col, existing.row, span.w, span.h)
    ) {
      occupied.push({
        col: existing.col,
        row: existing.row,
        w: span.w,
        h: span.h,
      });
    }
  }

  const candidates: Array<{ col: number; row: number; dist: number }> = [];
  const prefCol = options?.preferredCol;
  const prefRow = options?.preferredRow;

  for (let row = 0; row <= DESKTOP_ROWS - h; row += 1) {
    for (let col = 0; col <= DESKTOP_COLS - w; col += 1) {
      const dist =
        prefCol !== undefined && prefRow !== undefined
          ? Math.hypot(col - prefCol, row - prefRow)
          : row * DESKTOP_COLS + col;
      candidates.push({ col, row, dist });
    }
  }

  if (prefCol !== undefined && prefRow !== undefined) {
    candidates.sort((a, b) => a.dist - b.dist || a.row - b.row || a.col - b.col);
  }

  for (const cand of candidates) {
    const rect: GridRect = { col: cand.col, row: cand.row, w, h };
    if (!occupied.some((occ) => rectsOverlap(rect, occ))) {
      return { col: cand.col, row: cand.row };
    }
  }

  return null;
}

function normalizePageLayout(
  rawItems: DesktopItemRef[],
  widgets: CustomWidgetTemplate[] = customWidgets.value
): DesktopItemRef[] {
  const occupied: GridRect[] = [];
  const placed: Array<DesktopItemRef | null> = rawItems.map(() => null);
  const pendingIndices: number[] = [];

  rawItems.forEach((item, index) => {
    const span = getDesktopItemSpan(item, widgets);
    if (
      typeof item.col === 'number' &&
      typeof item.row === 'number' &&
      isWithinGrid(item.col, item.row, span.w, span.h)
    ) {
      const rect: GridRect = { col: item.col, row: item.row, w: span.w, h: span.h };
      if (!occupied.some((occ) => rectsOverlap(rect, occ))) {
        occupied.push(rect);
        placed[index] = { ...item, col: item.col, row: item.row };
        return;
      }
    }
    pendingIndices.push(index);
  });

  for (const index of pendingIndices) {
    const item = rawItems[index];
    const span = getDesktopItemSpan(item, widgets);
    const slot = findAvailableSlot([], span.w, span.h, {
      extraOccupied: occupied,
      widgets,
    });
    if (slot) {
      occupied.push({ col: slot.col, row: slot.row, w: span.w, h: span.h });
      placed[index] = { ...item, col: slot.col, row: slot.row };
    } else {
      const fallbackRow = occupied.reduce((maxR, r) => Math.max(maxR, r.row + r.h), 0);
      occupied.push({ col: 0, row: fallbackRow, w: span.w, h: span.h });
      placed[index] = { ...item, col: 0, row: fallbackRow };
    }
  }

  return placed.filter((item): item is DesktopItemRef => item !== null);
}

function buildInitialDesktopPages(): DesktopPage[] {
  return [
    {
      id: 'page_1',
      items: ALL_HOME_APPS.map((appId, idx) => ({
        instanceId: `app_${appId}`,
        kind: 'app',
        appId,
        col: idx % DESKTOP_COLS,
        row: Math.floor(idx / DESKTOP_COLS),
      })),
    },
  ];
}

function normalizeDesktopPages(rawPages: DesktopPage[]): DesktopPage[] {
  const pages: DesktopPage[] =
    rawPages.length > 0
      ? rawPages.map((p) => ({
          id: p.id || createId('page'),
          items: normalizePageLayout(Array.isArray(p.items) ? [...p.items] : []),
        }))
      : buildInitialDesktopPages();

  const presentApps = new Set<HomeAppId>();
  for (const page of pages) {
    for (const item of page.items) {
      if (item.kind === 'app') presentApps.add(item.appId);
    }
  }

  for (const appId of ALL_HOME_APPS) {
    if (!presentApps.has(appId)) {
      let placed = false;
      for (const page of pages) {
        const slot = findAvailableSlot(page.items, 1, 1);
        if (slot) {
          page.items.push({
            instanceId: `app_${appId}`,
            kind: 'app',
            appId,
            col: slot.col,
            row: slot.row,
          });
          placed = true;
          break;
        }
      }
      if (!placed) {
        pages.push({
          id: createId('page'),
          items: [
            {
              instanceId: `app_${appId}`,
              kind: 'app',
              appId,
              col: 0,
              row: 0,
            },
          ],
        });
      }
    }
  }

  return pages;
}

const desktopPages = ref<DesktopPage[]>(
  normalizeDesktopPages(readStorage<DesktopPage[]>(STORAGE_KEYS.desktopPages, []))
);

const timeSettings = ref<TimeSettings>(
  readStorage<TimeSettings>(STORAGE_KEYS.timeSettings, createDefaultTimeSettings())
);

const maskByChar = ref<Record<string, string>>(
  readStorage<Record<string, string>>(STORAGE_KEYS.maskByChar, {})
);

const maskByGroup = ref<Record<string, string>>(
  readStorage<Record<string, string>>(STORAGE_KEYS.maskByGroup, {})
);

function buildBoundRoomIdsForMask(
  maskId: string,
  charMap: Record<string, string>,
  groupMap: Record<string, string>
): string[] {
  const ids: string[] = [];
  for (const [charId, boundId] of Object.entries(charMap)) {
    if (boundId === maskId) ids.push(`char:${charId}`);
  }
  for (const [groupId, boundId] of Object.entries(groupMap)) {
    if (boundId === maskId) ids.push(`group:${groupId}`);
  }
  return ids;
}

const userMasks = ref<UserMask[]>(
  readStorage<Array<Partial<UserMask>>>(STORAGE_KEYS.userMasks, []).map((m) => {
    const id = m.id || createId('mask');
    const syncedRooms = buildBoundRoomIdsForMask(id, maskByChar.value, maskByGroup.value);
    const existingRooms = Array.isArray(m.boundRoomIds) ? m.boundRoomIds : [];
    return {
      id,
      name: m.name || '',
      avatar: m.avatar || '',
      gender: m.gender || '',
      age: m.age || '',
      identity: m.identity || '',
      appearance: m.appearance || '',
      personality: m.personality || '',
      background: m.background || '',
      isGlobal: Boolean(m.isGlobal),
      boundRoomIds: syncedRooms.length > 0 ? syncedRooms : existingRooms,
      updatedAt: m.updatedAt ?? Date.now(),
    };
  })
);

const globalMask = computed<UserMask | null>(
  () => userMasks.value.find((m) => m.isGlobal) ?? null
);

export const PROACTIVE_ALLOWED_INTERVAL_MINUTES = [120, 360, 1440] as const;

export function normalizeProactiveIntervalMinutes(raw?: number): number {
  if (raw === 120 || raw === 360 || raw === 1440) return raw;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 120;
  if (raw <= 240) return 120;
  if (raw <= 900) return 360;
  return 1440;
}

const DEFAULT_TAVERN_SETTINGS: TavernEngineSettings = {
  prefixCacheOptimization: true,
  antiBlankRetries: 1,
  stripThinking: true,
  showQuickReplyBar: true,
  translateTargetLang: '简体中文',
  chatManualTriggerMode: true,
  proactiveChatEnabled: true,
  proactiveChatIntervalMinutes: 120,
  proactiveChatMaxConsecutive: 1,
};

const DEFAULT_STARTER_REGEX_RULES: GlobalRegexRule[] = [
  {
    id: 'regex_starter_strip_state_tag',
    scriptName: '移除多余状态栏注释（示例 · 默认关闭）',
    findRegex: '/<!--\\s*status:[\\s\\S]*?-->/gi',
    replaceString: '',
    trimStrings: [],
    placement: [2],
    disabled: true,
    markdownOnly: true,
    promptOnly: false,
    substituteRegex: 0,
    minDepth: null,
    maxDepth: null,
    scope: 'global',
    characterIds: [],
    order: 1,
    updatedAt: Date.now(),
  },
  {
    id: 'regex_starter_clean_ooc',
    scriptName: '过滤括号外出戏 OOC 说明（示例 · 默认关闭）',
    findRegex: '/\\(\\s*OOC[:：][\\s\\S]*?\\)/gi',
    replaceString: '',
    trimStrings: [],
    placement: [2],
    disabled: true,
    markdownOnly: false,
    promptOnly: false,
    substituteRegex: 0,
    minDepth: null,
    maxDepth: null,
    scope: 'global',
    characterIds: [],
    order: 2,
    updatedAt: Date.now(),
  },
];

const DEFAULT_STARTER_QUICK_REPLY_SETS: QuickReplySet[] = [
  {
    id: 'qrset_default_rp',
    name: '常用 RP 快捷指令',
    scope: 'global',
    characterIds: [],
    enabled: true,
    items: [
      {
        id: 'qr_continue',
        label: '继续推进',
        message: '（请保持 {{char}} 的人设与当前节奏，自然承接上文继续推进交互。）',
        autoSend: true,
        order: 1,
      },
      {
        id: 'qr_detail',
        label: '细节描写',
        message: '（请放慢节奏，补充更多神态、微动作与环境氛围细节。）',
        autoSend: false,
        order: 2,
      },
      {
        id: 'qr_inner',
        label: '心理活动',
        message: '（在回应 {{user}} 时，展现 {{char}} 此刻内心真实的犹豫或情绪波动。）',
        autoSend: false,
        order: 3,
      },
      {
        id: 'qr_roll',
        label: '幸运骰子',
        message: '*{{user}} 试探性地做出举动（检定点数：{{roll:1d20}}）*',
        autoSend: false,
        order: 4,
      },
    ],
    updatedAt: Date.now(),
  },
];

const globalRegexRules = ref<GlobalRegexRule[]>(
  (() => {
    const saved = readStorage<GlobalRegexRule[] | null>(STORAGE_KEYS.globalRegexRules, null);
    if (Array.isArray(saved)) return saved;
    return [...DEFAULT_STARTER_REGEX_RULES];
  })()
);

const quickReplySets = ref<QuickReplySet[]>(
  (() => {
    const saved = readStorage<QuickReplySet[] | null>(STORAGE_KEYS.quickReplySets, null);
    if (Array.isArray(saved)) return saved;
    return [...DEFAULT_STARTER_QUICK_REPLY_SETS];
  })()
);

const tokenUsageLogs = ref<TokenUsageRecord[]>(
  readStorage<TokenUsageRecord[]>(STORAGE_KEYS.tokenUsageLogs, [])
);

const rawInitialTavernSettings = readStorage<Partial<TavernEngineSettings>>(
  STORAGE_KEYS.tavernSettings,
  {}
);
const tavernSettings = ref<TavernEngineSettings>({
  ...DEFAULT_TAVERN_SETTINGS,
  ...rawInitialTavernSettings,
  proactiveChatIntervalMinutes: normalizeProactiveIntervalMinutes(
    rawInitialTavernSettings.proactiveChatIntervalMinutes
  ),
});

interface PersistedProactiveMeta {
  lastChatActivityRealAtByChar?: Record<string, number>;
  proactiveConsecutiveByChar?: Record<string, number>;
  lastProactiveGlobalAt?: number;
}

const initialProactiveMeta = readStorage<PersistedProactiveMeta>(
  STORAGE_KEYS.proactiveMeta,
  {}
);

// Proactive chat runtime state (timestamps persisted so 2H/6H/24H intervals survive reloads)
const activeSingleChatRoomId = ref<string | null>(null);
const pendingOpenSingleChatId = ref<string | null>(null);
const pendingSingleChatPrefill = ref<Record<string, string>>({});
const proactiveUnreadByChar = ref<Record<string, number>>({});
const lastChatActivityRealAtByChar = ref<Record<string, number>>(
  initialProactiveMeta.lastChatActivityRealAtByChar &&
    typeof initialProactiveMeta.lastChatActivityRealAtByChar === 'object'
    ? initialProactiveMeta.lastChatActivityRealAtByChar
    : {}
);
const proactiveConsecutiveByChar = ref<Record<string, number>>(
  initialProactiveMeta.proactiveConsecutiveByChar &&
    typeof initialProactiveMeta.proactiveConsecutiveByChar === 'object'
    ? initialProactiveMeta.proactiveConsecutiveByChar
    : {}
);
const lastProactiveGlobalAt = ref<number>(
  typeof initialProactiveMeta.lastProactiveGlobalAt === 'number' &&
    Number.isFinite(initialProactiveMeta.lastProactiveGlobalAt)
    ? initialProactiveMeta.lastProactiveGlobalAt
    : 0
);
const isChatAiBusy = ref<boolean>(false);

const toolboxApps = ref<ToolboxApp[]>(
  (() => {
    const saved = readStorage<ToolboxApp[]>(STORAGE_KEYS.toolboxApps, []);
    let seeded = false;
    try {
      seeded = window.localStorage.getItem(STORAGE_KEYS.musicToolboxSeeded) === '1';
    } catch {
      seeded = false;
    }
    const hasMusic = saved.some(
      (item) => item.nativeRunner === 'music_player' || item.id === BUILTIN_MUSIC_PLAYER_TOOL_ID
    );
    if (!seeded && !hasMusic) {
      const next = [createDefaultMusicPlayerTool(), ...saved];
      writeStorage(STORAGE_KEYS.toolboxApps, next);
      try {
        window.localStorage.setItem(STORAGE_KEYS.musicToolboxSeeded, '1');
      } catch {
        // Ignore storage errors
      }
      return next;
    }
    if (!seeded) {
      try {
        window.localStorage.setItem(STORAGE_KEYS.musicToolboxSeeded, '1');
      } catch {
        // Ignore storage errors
      }
    }
    return saved;
  })()
);

const toolboxAppData = ref<Record<string, Record<string, string>>>(
  readStorage<Record<string, Record<string, string>>>(STORAGE_KEYS.toolboxAppData, {})
);

const zcodeProjects = ref<ZCodeProject[]>(
  readStorage<ZCodeProject[]>(STORAGE_KEYS.zcodeProjects, [])
);

const zcodeSkinMode = ref<ZCodeSkinMode>(
  readStorage<ZCodeSkinMode>(STORAGE_KEYS.zcodeSkinMode, 'paper_light')
);

const islandGuestIds = ref<string[]>(
  readStorage<string[]>(STORAGE_KEYS.islandGuestIds, []).slice(0, 3)
);

const islandCharacterStates = ref<Record<string, IslandCharacterState>>(
  readStorage<Record<string, IslandCharacterState>>(STORAGE_KEYS.islandCharacterStates, {})
);

const DEFAULT_ISLAND_USER_STATE: IslandUserState = {
  locationArea: 'exterior',
  zoneId: 'villa',
  interiorRoomId: 'living',
  interiorPanX: 0.42,
  interiorY: 0.68,
  x: -1.4,
  z: 9.8,
  targetX: -1.4,
  targetZ: 9.8,
  statusText: '在岛上散步中',
  updatedAt: Date.now(),
};

const islandUserState = ref<IslandUserState>({
  ...DEFAULT_ISLAND_USER_STATE,
  ...readStorage<Partial<IslandUserState>>(STORAGE_KEYS.islandUserState, {}),
});

const globalBehaviorPolicy = ref<IslandBehaviorPolicy>(
  normalizeBehaviorPolicy(
    readStorage<Partial<IslandBehaviorPolicy> | null>(STORAGE_KEYS.globalBehaviorPolicy, null)
  )
);

const characterBehaviorOverrides = ref<Record<string, CharacterBehaviorOverride>>(
  (() => {
    const raw = readStorage<Record<string, Partial<CharacterBehaviorOverride>>>(
      STORAGE_KEYS.characterBehaviorOverrides,
      {}
    );
    const normalized: Record<string, CharacterBehaviorOverride> = {};
    for (const [charId, val] of Object.entries(raw || {})) {
      normalized[charId] = normalizeCharacterBehaviorOverride(val);
    }
    return normalized;
  })()
);

const islandFamilyByChar = ref<Record<string, IslandPairFamilyState>>(
  readStorage<Record<string, IslandPairFamilyState>>(STORAGE_KEYS.islandFamilyByChar, {})
);

const islandChildren = ref<IslandChildProfile[]>(
  readStorage<IslandChildProfile[]>(STORAGE_KEYS.islandChildren, [])
);

const islandMuseumExhibits = ref<IslandMuseumExhibit[]>(
  readStorage<IslandMuseumExhibit[]>(STORAGE_KEYS.islandMuseumExhibits, [])
);

const islandFaceToFaceByChar = ref<Record<string, IslandFaceToFaceTurn[]>>(
  readStorage<Record<string, IslandFaceToFaceTurn[]>>(STORAGE_KEYS.islandFaceToFaceByChar, {})
);

const islandChildChats = ref<Record<string, ChatMessage[]>>(
  readStorage<Record<string, ChatMessage[]>>(STORAGE_KEYS.islandChildChats, {})
);

const islandLastLeftAt = ref<number>(
  readStorage<number>(STORAGE_KEYS.islandLastLeftAt, 0)
);

const characterRelations = ref<CharacterRelationEdge[]>(
  readStorage<CharacterRelationEdge[]>(STORAGE_KEYS.characterRelations, [])
);

const momentsPosts = ref<MomentsPost[]>(
  readStorage<MomentsPost[]>(STORAGE_KEYS.momentsPosts, [])
);

const momentsActivityMeta = ref<MomentsActivityMeta>(
  readStorage<MomentsActivityMeta>(STORAGE_KEYS.momentsActivityMeta, {
    lastAutoRoundRealAt: 0,
    lastAutoRoundEffectiveAt: 0,
  })
);

function createEmptyCompanionBundle(): CompanionCharacterBundle {
  return {
    observation: undefined,
    cozyRoom: null,
    activeDate: null,
    polaroids: [],
    diaries: [],
    highlights: [],
    keepsakes: [],
    activeScript: null,
    scriptHistory: [],
    blindbox: null,
  };
}

function normalizeCompanionState(raw: Partial<CompanionStateStore> | null | undefined): CompanionStateStore {
  const byChar: Record<string, CompanionCharacterBundle> = {};
  if (raw?.byChar && typeof raw.byChar === 'object') {
    for (const [charId, b] of Object.entries(raw.byChar)) {
      if (!b || typeof b !== 'object') continue;
      byChar[charId] = {
        observation: b.observation,
        cozyRoom: b.cozyRoom ?? null,
        activeDate: b.activeDate ?? null,
        polaroids: Array.isArray(b.polaroids) ? b.polaroids : [],
        diaries: Array.isArray(b.diaries) ? b.diaries : [],
        highlights: Array.isArray(b.highlights) ? b.highlights : [],
        keepsakes: Array.isArray(b.keepsakes) ? b.keepsakes : [],
        activeScript: b.activeScript ?? null,
        scriptHistory: Array.isArray(b.scriptHistory) ? b.scriptHistory : [],
        blindbox: b.blindbox ?? null,
      };
    }
  }
  return {
    selectedCharacterId:
      typeof raw?.selectedCharacterId === 'string' && raw.selectedCharacterId
        ? raw.selectedCharacterId
        : null,
    byChar,
  };
}

const companionState = ref<CompanionStateStore>(
  normalizeCompanionState(
    readStorage<Partial<CompanionStateStore> | null>(STORAGE_KEYS.companionState, null)
  )
);

const DEFAULT_STORY_ROOM_SETTINGS: StoryRoomSettings = {
  statusBarProtocolEnabled: false,
  dialogueHighlightEnabled: true,
  hideInlineStatusBar: true,
  customCss: '',
  immersiveMode: false,
  syncedChatThemeId: '',
};

const storyRoomSettingsByChar = ref<Record<string, StoryRoomSettings>>(
  readStorage<Record<string, StoryRoomSettings>>(STORAGE_KEYS.storyRoomSettings, {})
);

const characterVariableStates = ref<Record<string, CharacterVariableRuntimeStore>>(
  readStorage<Record<string, CharacterVariableRuntimeStore>>(STORAGE_KEYS.characterVariableStates, {})
);

watch(worldBooks, (val) => writeStorage(STORAGE_KEYS.worldBooks, val), { deep: true });
watch(characters, (val) => writeStorage(STORAGE_KEYS.characters, val), { deep: true });
watch(singleChats, (val) => writeStorage(STORAGE_KEYS.singleChats, val), { deep: true });
watch(groupChats, (val) => writeStorage(STORAGE_KEYS.groupChats, val), { deep: true });
watch(storyChats, (val) => writeStorage(STORAGE_KEYS.storyChats, val), { deep: true });
watch(storyThemeByChar, (val) => writeStorage(STORAGE_KEYS.storyThemes, val), { deep: true });
watch(storyRoomSettingsByChar, (val) => writeStorage(STORAGE_KEYS.storyRoomSettings, val), {
  deep: true,
});
watch(memoryArchives, (val) => writeStorage(STORAGE_KEYS.memoryArchives, val), { deep: true });
watch(activeArchiveByChar, (val) => writeStorage(STORAGE_KEYS.activeArchives, val), { deep: true });
watch(chatApiProfiles, (val) => writeStorage(STORAGE_KEYS.chatApiProfiles, val), { deep: true });
watch(activeChatApiId, (val) => writeStorage(STORAGE_KEYS.activeChatApiId, val));
watch(aiSettings, (val) => writeStorage(STORAGE_KEYS.aiSettings, val), { deep: true });
watch(imageApiSettings, (val) => writeStorage(STORAGE_KEYS.imageApiSettings, val), { deep: true });
watch(voiceApiSettings, (val) => writeStorage(STORAGE_KEYS.voiceApiSettings, val), { deep: true });
watch(presets, (val) => writeStorage(STORAGE_KEYS.presets, val), { deep: true });
watch(activePresetId, (val) => writeStorage(STORAGE_KEYS.activePresetId, val));
watch(activeStoryPresetId, (val) => writeStorage(STORAGE_KEYS.activeStoryPresetId, val));
watch(stickers, (val) => writeStorage(STORAGE_KEYS.stickers, val), { deep: true });
watch(globalThemes, (val) => writeStorage(STORAGE_KEYS.globalThemes, val), { deep: true });
watch(activeGlobalThemeId, (val) => writeStorage(STORAGE_KEYS.activeGlobalThemeId, val));
watch(chatThemes, (val) => writeStorage(STORAGE_KEYS.chatThemes, val), { deep: true });
watch(chatThemeByChar, (val) => writeStorage(STORAGE_KEYS.chatThemeByChar, val), { deep: true });
watch(customWidgets, (val) => writeStorage(STORAGE_KEYS.customWidgets, val), { deep: true });
watch(customAppIcons, (val) => writeStorage(STORAGE_KEYS.customAppIcons, val), { deep: true });
watch(
  mistSplashSettings,
  (val) => {
    writeStorage(STORAGE_KEYS.mistSplashSettings, val);
    writeSplashBootMeta(val);
  },
  { deep: true }
);
watch(desktopPages, (val) => writeStorage(STORAGE_KEYS.desktopPages, val), { deep: true });
watch(timeSettings, (val) => writeStorage(STORAGE_KEYS.timeSettings, val), { deep: true });
watch(userMasks, (val) => writeStorage(STORAGE_KEYS.userMasks, val), { deep: true });
watch(maskByChar, (val) => writeStorage(STORAGE_KEYS.maskByChar, val), { deep: true });
watch(maskByGroup, (val) => writeStorage(STORAGE_KEYS.maskByGroup, val), { deep: true });
watch(globalRegexRules, (val) => writeStorage(STORAGE_KEYS.globalRegexRules, val), { deep: true });
watch(quickReplySets, (val) => writeStorage(STORAGE_KEYS.quickReplySets, val), { deep: true });
watch(tokenUsageLogs, (val) => writeStorage(STORAGE_KEYS.tokenUsageLogs, val), { deep: true });
watch(tavernSettings, (val) => writeStorage(STORAGE_KEYS.tavernSettings, val), { deep: true });
watch(
  [lastChatActivityRealAtByChar, proactiveConsecutiveByChar, lastProactiveGlobalAt],
  ([activityMap, consecutiveMap, lastGlobal]) => {
    writeStorage(STORAGE_KEYS.proactiveMeta, {
      lastChatActivityRealAtByChar: activityMap,
      proactiveConsecutiveByChar: consecutiveMap,
      lastProactiveGlobalAt: lastGlobal,
    });
  },
  { deep: true }
);
watch(toolboxApps, (val) => writeStorage(STORAGE_KEYS.toolboxApps, val), { deep: true });
watch(toolboxAppData, (val) => writeStorage(STORAGE_KEYS.toolboxAppData, val), { deep: true });
watch(zcodeProjects, (val) => writeStorage(STORAGE_KEYS.zcodeProjects, val), { deep: true });
watch(zcodeSkinMode, (val) => writeStorage(STORAGE_KEYS.zcodeSkinMode, val));
watch(islandGuestIds, (val) => writeStorage(STORAGE_KEYS.islandGuestIds, val), { deep: true });
watch(islandCharacterStates, (val) => writeStorage(STORAGE_KEYS.islandCharacterStates, val), {
  deep: true,
});
watch(islandUserState, (val) => writeStorage(STORAGE_KEYS.islandUserState, val), {
  deep: true,
});
watch(globalBehaviorPolicy, (val) => writeStorage(STORAGE_KEYS.globalBehaviorPolicy, val), {
  deep: true,
});
watch(
  characterBehaviorOverrides,
  (val) => writeStorage(STORAGE_KEYS.characterBehaviorOverrides, val),
  { deep: true }
);
watch(islandFamilyByChar, (val) => writeStorage(STORAGE_KEYS.islandFamilyByChar, val), {
  deep: true,
});
watch(islandChildren, (val) => writeStorage(STORAGE_KEYS.islandChildren, val), {
  deep: true,
});
watch(islandMuseumExhibits, (val) => writeStorage(STORAGE_KEYS.islandMuseumExhibits, val), {
  deep: true,
});
watch(islandFaceToFaceByChar, (val) => writeStorage(STORAGE_KEYS.islandFaceToFaceByChar, val), {
  deep: true,
});
watch(islandChildChats, (val) => writeStorage(STORAGE_KEYS.islandChildChats, val), {
  deep: true,
});
watch(islandLastLeftAt, (val) => writeStorage(STORAGE_KEYS.islandLastLeftAt, val));
watch(characterRelations, (val) => writeStorage(STORAGE_KEYS.characterRelations, val), {
  deep: true,
});
watch(momentsPosts, (val) => writeStorage(STORAGE_KEYS.momentsPosts, val), { deep: true });
watch(momentsActivityMeta, (val) => writeStorage(STORAGE_KEYS.momentsActivityMeta, val), {
  deep: true,
});
watch(companionState, (val) => writeStorage(STORAGE_KEYS.companionState, val), {
  deep: true,
});
watch(
  characterVariableStates,
  (val) => writeStorage(STORAGE_KEYS.characterVariableStates, val),
  { deep: true }
);
watch(storyBeautifyPresets, (val) => writeStorage(STORAGE_KEYS.storyBeautifyPresets, val), {
  deep: true,
});
watch(activeGlobalStoryBeautifyId, (val) =>
  writeStorage(STORAGE_KEYS.activeGlobalStoryBeautifyId, val)
);
watch(storyBeautifyByChar, (val) => writeStorage(STORAGE_KEYS.storyBeautifyByChar, val), {
  deep: true,
});
watch(simulatorThemes, (val) => writeStorage(STORAGE_KEYS.simulatorThemes, val), {
  deep: true,
});
watch(activeGlobalSimulatorThemeId, (val) =>
  writeStorage(STORAGE_KEYS.activeGlobalSimulatorThemeId, val)
);
watch(simulatorThemeByWorld, (val) => writeStorage(STORAGE_KEYS.simulatorThemeByWorld, val), {
  deep: true,
});
watch(spiritMessages, (val) => writeStorage(STORAGE_KEYS.spiritMessages, val), { deep: true });
bootInitDone = true;

function parseJsonSafe<T>(raw: string | undefined): T | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function normalizeWorldBooksList(raw: Array<WorldBook & { scope?: string }>): WorldBook[] {
  return raw.map((book) => ({
    id: book.id,
    name: book.name,
    description: book.description,
    isGlobal: Boolean(book.isGlobal || book.scope === 'global'),
    tags: Array.isArray(book.tags) ? book.tags : [],
    entries: Array.isArray(book.entries) ? book.entries : [],
    updatedAt: book.updatedAt ?? Date.now(),
  }));
}

function normalizeCharactersList(raw: Array<Partial<CharacterProfile>>): CharacterProfile[] {
  return raw.map((char) => {
    const spec = char.card?.spec === 'chara_card_v2' ? 'chara_card_v2' : 'chara_card_v3';
    return {
      id: char.id || createId('char'),
      avatar: char.avatar || '',
      avatarSource: char.avatarSource === 'url' ? 'url' : 'local',
      name: char.name || '',
      age: char.age || '',
      gender: char.gender || '',
      appearance: char.appearance || '',
      relationToUser: char.relationToUser || '',
      personality: char.personality || '',
      persona: char.persona || '',
      background: char.background || '',
      worldBookIds: Array.isArray(char.worldBookIds) ? char.worldBookIds : [],
      variables: normalizeVariableDefinitions(char.variables),
      card: char.card ?? {
        spec,
        spec_version: spec === 'chara_card_v3' ? '3.0' : '2.0',
        data: {
          name: char.name || '',
          description: char.persona || '',
          personality: char.personality || '',
          scenario: '',
          first_mes: '',
          mes_example: '',
          creator_notes: '',
          system_prompt: '',
          post_history_instructions: '',
          alternate_greetings: [],
          tags: [],
          creator: '',
          character_version: '1.0',
          extensions: {},
          nickname: '',
          assets: [],
          group_greetings: [],
          creator_notes_multilingual: {},
        },
      },
      updatedAt: char.updatedAt ?? Date.now(),
    };
  });
}

function normalizeGlobalThemesList(saved: GlobalThemePreset[]): GlobalThemePreset[] {
  const byId = new Map<string, GlobalThemePreset>();
  for (const item of saved) {
    const builtin = BUILTIN_GLOBAL_THEMES.find((b) => b.id === item.id);
    byId.set(item.id, {
      ...item,
      palette: item.palette ?? builtin?.palette,
    });
  }
  const merged: GlobalThemePreset[] = [];
  for (const builtin of BUILTIN_GLOBAL_THEMES) {
    const existing = byId.get(builtin.id);
    if (existing) {
      merged.push(existing);
      byId.delete(builtin.id);
    } else {
      merged.push({ ...builtin });
    }
  }
  for (const custom of byId.values()) {
    merged.unshift(custom);
  }
  return merged.length > 0 ? merged : [...BUILTIN_GLOBAL_THEMES];
}

export async function hydrateAppStoreFromIdb(options?: { forceReload?: boolean }): Promise<void> {
  const forceReload = options?.forceReload === true;
  const entries = await idbReadAllEntries();
  const allAppKeys = Object.values(STORAGE_KEYS);

  if (!forceReload) {
    for (const key of allAppKeys) {
      if (entries[key] === undefined) {
        try {
          const legacyRaw = window.localStorage.getItem(key);
          if (legacyRaw !== null) {
            await enqueuePersistRaw(key, legacyRaw);
          }
        } catch {
          // ignore
        }
      }
    }
  }

  const canApply = (key: string) => forceReload || !dirtyKeysDuringBoot.has(key);

  isHydratingFromIdb = true;
  try {
    if (canApply(STORAGE_KEYS.worldBooks)) {
      const parsed = parseJsonSafe<Array<WorldBook & { scope?: string }>>(entries[STORAGE_KEYS.worldBooks]);
      if (Array.isArray(parsed)) worldBooks.value = normalizeWorldBooksList(parsed);
      else if (forceReload) worldBooks.value = [];
    }
    if (canApply(STORAGE_KEYS.characters)) {
      const parsed = parseJsonSafe<Array<Partial<CharacterProfile>>>(entries[STORAGE_KEYS.characters]);
      if (Array.isArray(parsed)) characters.value = normalizeCharactersList(parsed);
      else if (forceReload) characters.value = [];
    }
    if (canApply(STORAGE_KEYS.singleChats)) {
      const parsed = parseJsonSafe<Record<string, ChatMessage[]>>(entries[STORAGE_KEYS.singleChats]);
      if (parsed && typeof parsed === 'object') singleChats.value = parsed;
      else if (forceReload) singleChats.value = {};
    }
    if (canApply(STORAGE_KEYS.groupChats)) {
      const parsed = parseJsonSafe<GroupChat[]>(entries[STORAGE_KEYS.groupChats]);
      if (Array.isArray(parsed)) groupChats.value = parsed;
      else if (forceReload) groupChats.value = [];
    }
    if (canApply(STORAGE_KEYS.storyChats)) {
      const parsed = parseJsonSafe<Record<string, ChatMessage[]>>(entries[STORAGE_KEYS.storyChats]);
      if (parsed && typeof parsed === 'object') storyChats.value = parsed;
      else if (forceReload) storyChats.value = {};
    }
    if (canApply(STORAGE_KEYS.storyThemes)) {
      const parsed = parseJsonSafe<Record<string, StoryUiThemeId>>(entries[STORAGE_KEYS.storyThemes]);
      if (parsed && typeof parsed === 'object') storyThemeByChar.value = parsed;
      else if (forceReload) storyThemeByChar.value = {};
    }
    if (canApply(STORAGE_KEYS.storyRoomSettings)) {
      const parsed = parseJsonSafe<Record<string, StoryRoomSettings>>(entries[STORAGE_KEYS.storyRoomSettings]);
      if (parsed && typeof parsed === 'object') storyRoomSettingsByChar.value = parsed;
      else if (forceReload) storyRoomSettingsByChar.value = {};
    }
    if (canApply(STORAGE_KEYS.memoryArchives)) {
      const parsed = parseJsonSafe<Record<string, MemoryArchive[]>>(entries[STORAGE_KEYS.memoryArchives]);
      if (parsed && typeof parsed === 'object') memoryArchives.value = parsed;
      else if (forceReload) memoryArchives.value = {};
    }
    if (canApply(STORAGE_KEYS.activeArchives)) {
      const parsed = parseJsonSafe<Record<string, string>>(entries[STORAGE_KEYS.activeArchives]);
      if (parsed && typeof parsed === 'object') activeArchiveByChar.value = parsed;
      else if (forceReload) activeArchiveByChar.value = {};
    }
    if (canApply(STORAGE_KEYS.aiSettings)) {
      const parsed = parseJsonSafe<AiSummarySettings>(entries[STORAGE_KEYS.aiSettings]);
      if (parsed && typeof parsed === 'object') {
        aiSettings.value = {
          ...parsed,
          protocol: parsed.protocol ?? 'auto',
          useProxy: parsed.useProxy ?? 'auto',
        };
      }
    }
    if (canApply(STORAGE_KEYS.chatApiProfiles)) {
      const parsed = parseJsonSafe<ChatApiProfile[]>(entries[STORAGE_KEYS.chatApiProfiles]);
      if (Array.isArray(parsed) && parsed.length > 0) {
        chatApiProfiles.value = parsed.map((p) => ({
          ...p,
          protocol: p.protocol ?? 'auto',
          useStream: p.useStream ?? true,
          useProxy: p.useProxy ?? 'auto',
          autoCompatRetry: p.autoCompatRetry ?? true,
        }));
      }
    }
    if (canApply(STORAGE_KEYS.activeChatApiId)) {
      const parsed = parseJsonSafe<string>(entries[STORAGE_KEYS.activeChatApiId]);
      if (typeof parsed === 'string' && parsed) activeChatApiId.value = parsed;
    }
    if (canApply(STORAGE_KEYS.imageApiSettings)) {
      const parsed = parseJsonSafe<ImageApiSettings>(entries[STORAGE_KEYS.imageApiSettings]);
      if (parsed && typeof parsed === 'object') {
        imageApiSettings.value = {
          ...parsed,
          provider: parsed.provider || 'auto',
          useProxy: parsed.useProxy ?? 'auto',
          availableModels: Array.isArray(parsed.availableModels) ? parsed.availableModels : [],
        };
      }
    }
    if (canApply(STORAGE_KEYS.voiceApiSettings)) {
      const parsed = parseJsonSafe<VoiceApiSettings>(entries[STORAGE_KEYS.voiceApiSettings]);
      if (parsed && typeof parsed === 'object') voiceApiSettings.value = parsed;
    }
    if (canApply(STORAGE_KEYS.presets)) {
      const parsed = parseJsonSafe<ChatPreset[]>(entries[STORAGE_KEYS.presets]);
      if (Array.isArray(parsed)) {
        const mapped: ChatPreset[] = parsed.map((p) => ({
          ...p,
          mode: (p.mode === 'story' ? 'story' : 'chat') as PresetMode,
        }));
        if (!mapped.some((p) => p.mode === 'chat')) mapped.unshift(createDefaultPreset());
        if (!mapped.some((p) => p.mode === 'story')) mapped.push(createDefaultStoryPreset());
        presets.value = mapped;
      }
    }
    if (canApply(STORAGE_KEYS.activePresetId)) {
      const parsed = parseJsonSafe<string>(entries[STORAGE_KEYS.activePresetId]);
      if (typeof parsed === 'string' && chatPresets.value.some((p) => p.id === parsed)) {
        activePresetId.value = parsed;
      }
    }
    if (canApply(STORAGE_KEYS.activeStoryPresetId)) {
      const parsed = parseJsonSafe<string>(entries[STORAGE_KEYS.activeStoryPresetId]);
      if (typeof parsed === 'string' && storyPresets.value.some((p) => p.id === parsed)) {
        activeStoryPresetId.value = parsed;
      }
    }
    if (canApply(STORAGE_KEYS.stickers)) {
      const parsed = parseJsonSafe<StickerItem[]>(entries[STORAGE_KEYS.stickers]);
      if (Array.isArray(parsed) && parsed.length > 0) stickers.value = parsed;
      else if (forceReload) stickers.value = [...DEFAULT_STICKERS];
    }
    if (canApply(STORAGE_KEYS.globalThemes)) {
      const parsed = parseJsonSafe<GlobalThemePreset[]>(entries[STORAGE_KEYS.globalThemes]);
      if (Array.isArray(parsed)) globalThemes.value = normalizeGlobalThemesList(parsed);
      else if (forceReload) globalThemes.value = [...BUILTIN_GLOBAL_THEMES];
    }
    if (canApply(STORAGE_KEYS.activeGlobalThemeId)) {
      const parsed = parseJsonSafe<string>(entries[STORAGE_KEYS.activeGlobalThemeId]);
      if (typeof parsed === 'string' && globalThemes.value.some((t) => t.id === parsed)) {
        activeGlobalThemeId.value = parsed;
      }
    }
    if (canApply(STORAGE_KEYS.chatThemes)) {
      const parsed = parseJsonSafe<ChatThemePreset[]>(entries[STORAGE_KEYS.chatThemes]);
      if (Array.isArray(parsed) && parsed.length > 0) chatThemes.value = parsed;
      else if (forceReload) chatThemes.value = [createDefaultChatTheme()];
    }
    if (canApply(STORAGE_KEYS.chatThemeByChar)) {
      const parsed = parseJsonSafe<Record<string, string>>(entries[STORAGE_KEYS.chatThemeByChar]);
      if (parsed && typeof parsed === 'object') chatThemeByChar.value = parsed;
      else if (forceReload) chatThemeByChar.value = {};
    }
    if (canApply(STORAGE_KEYS.storyBeautifyPresets)) {
      const parsed = parseJsonSafe<StoryBeautifyPreset[]>(entries[STORAGE_KEYS.storyBeautifyPresets]);
      if (Array.isArray(parsed)) storyBeautifyPresets.value = normalizeStoryBeautifyPresetsList(parsed);
      else if (forceReload) storyBeautifyPresets.value = [...BUILTIN_STORY_BEAUTIFY_PRESETS];
    }
    if (canApply(STORAGE_KEYS.activeGlobalStoryBeautifyId)) {
      const parsed = parseJsonSafe<string>(entries[STORAGE_KEYS.activeGlobalStoryBeautifyId]);
      if (typeof parsed === 'string' && storyBeautifyPresets.value.some((t) => t.id === parsed)) {
        activeGlobalStoryBeautifyId.value = parsed;
      }
    }
    if (canApply(STORAGE_KEYS.storyBeautifyByChar)) {
      const parsed = parseJsonSafe<Record<string, string>>(entries[STORAGE_KEYS.storyBeautifyByChar]);
      if (parsed && typeof parsed === 'object') storyBeautifyByChar.value = parsed;
      else if (forceReload) storyBeautifyByChar.value = {};
    }
    if (canApply(STORAGE_KEYS.simulatorThemes)) {
      const parsed = parseJsonSafe<SimulatorThemePreset[]>(entries[STORAGE_KEYS.simulatorThemes]);
      if (Array.isArray(parsed)) simulatorThemes.value = normalizeSimulatorThemesList(parsed);
      else if (forceReload) simulatorThemes.value = [...BUILTIN_SIMULATOR_THEMES];
    }
    if (canApply(STORAGE_KEYS.activeGlobalSimulatorThemeId)) {
      const parsed = parseJsonSafe<string>(entries[STORAGE_KEYS.activeGlobalSimulatorThemeId]);
      if (typeof parsed === 'string' && simulatorThemes.value.some((t) => t.id === parsed)) {
        activeGlobalSimulatorThemeId.value = parsed;
      }
    }
    if (canApply(STORAGE_KEYS.simulatorThemeByWorld)) {
      const parsed = parseJsonSafe<Record<string, string>>(entries[STORAGE_KEYS.simulatorThemeByWorld]);
      if (parsed && typeof parsed === 'object') simulatorThemeByWorld.value = parsed;
      else if (forceReload) simulatorThemeByWorld.value = {};
    }
    if (canApply(STORAGE_KEYS.spiritMessages)) {
      const parsed = parseJsonSafe<SpiritChatMessage[]>(entries[STORAGE_KEYS.spiritMessages]);
      if (Array.isArray(parsed)) spiritMessages.value = parsed;
      else if (forceReload) spiritMessages.value = [];
    }
    if (canApply(STORAGE_KEYS.customWidgets)) {
      const parsed = parseJsonSafe<CustomWidgetTemplate[]>(entries[STORAGE_KEYS.customWidgets]);
      if (Array.isArray(parsed)) customWidgets.value = parsed;
      else if (forceReload) customWidgets.value = [];
    }
    if (canApply(STORAGE_KEYS.customAppIcons)) {
      const parsed = parseJsonSafe<Partial<Record<HomeAppId, string>>>(entries[STORAGE_KEYS.customAppIcons]);
      if (parsed && typeof parsed === 'object') customAppIcons.value = parsed;
      else if (forceReload) customAppIcons.value = {};
    }
    if (canApply(STORAGE_KEYS.mistSplashSettings)) {
      const parsed = parseJsonSafe<Partial<MistSplashSettings>>(entries[STORAGE_KEYS.mistSplashSettings]);
      if (parsed && typeof parsed === 'object') {
        const normalized = normalizeMistSplashSettings(parsed);
        mistSplashSettings.value = normalized;
        writeSplashBootMeta(normalized);
      } else if (forceReload) {
        const reset = normalizeMistSplashSettings({});
        mistSplashSettings.value = reset;
        writeSplashBootMeta(reset);
      }
    }
    if (canApply(STORAGE_KEYS.desktopPages)) {
      const parsed = parseJsonSafe<DesktopPage[]>(entries[STORAGE_KEYS.desktopPages]);
      if (Array.isArray(parsed)) desktopPages.value = normalizeDesktopPages(parsed);
      else if (forceReload) desktopPages.value = normalizeDesktopPages([]);
    }
    if (canApply(STORAGE_KEYS.timeSettings)) {
      const parsed = parseJsonSafe<TimeSettings>(entries[STORAGE_KEYS.timeSettings]);
      if (parsed && typeof parsed === 'object') timeSettings.value = parsed;
    }
    if (canApply(STORAGE_KEYS.maskByChar)) {
      const parsed = parseJsonSafe<Record<string, string>>(entries[STORAGE_KEYS.maskByChar]);
      if (parsed && typeof parsed === 'object') maskByChar.value = parsed;
      else if (forceReload) maskByChar.value = {};
    }
    if (canApply(STORAGE_KEYS.maskByGroup)) {
      const parsed = parseJsonSafe<Record<string, string>>(entries[STORAGE_KEYS.maskByGroup]);
      if (parsed && typeof parsed === 'object') maskByGroup.value = parsed;
      else if (forceReload) maskByGroup.value = {};
    }
    if (canApply(STORAGE_KEYS.userMasks)) {
      const parsed = parseJsonSafe<Array<Partial<UserMask>>>(entries[STORAGE_KEYS.userMasks]);
      if (Array.isArray(parsed)) {
        userMasks.value = parsed.map((m) => {
          const id = m.id || createId('mask');
          const syncedRooms = buildBoundRoomIdsForMask(id, maskByChar.value, maskByGroup.value);
          const existingRooms = Array.isArray(m.boundRoomIds) ? m.boundRoomIds : [];
          return {
            id,
            name: m.name || '',
            avatar: m.avatar || '',
            gender: m.gender || '',
            age: m.age || '',
            identity: m.identity || '',
            appearance: m.appearance || '',
            personality: m.personality || '',
            background: m.background || '',
            isGlobal: Boolean(m.isGlobal),
            boundRoomIds: syncedRooms.length > 0 ? syncedRooms : existingRooms,
            updatedAt: m.updatedAt ?? Date.now(),
          };
        });
      } else if (forceReload) {
        userMasks.value = [];
      }
    }
    if (canApply(STORAGE_KEYS.globalRegexRules)) {
      const parsed = parseJsonSafe<GlobalRegexRule[] | null>(entries[STORAGE_KEYS.globalRegexRules]);
      if (Array.isArray(parsed)) globalRegexRules.value = parsed;
      else if (forceReload) globalRegexRules.value = [...DEFAULT_STARTER_REGEX_RULES];
    }
    if (canApply(STORAGE_KEYS.quickReplySets)) {
      const parsed = parseJsonSafe<QuickReplySet[] | null>(entries[STORAGE_KEYS.quickReplySets]);
      if (Array.isArray(parsed)) quickReplySets.value = parsed;
      else if (forceReload) quickReplySets.value = [...DEFAULT_STARTER_QUICK_REPLY_SETS];
    }
    if (canApply(STORAGE_KEYS.tokenUsageLogs)) {
      const parsed = parseJsonSafe<TokenUsageRecord[]>(entries[STORAGE_KEYS.tokenUsageLogs]);
      if (Array.isArray(parsed)) tokenUsageLogs.value = parsed;
      else if (forceReload) tokenUsageLogs.value = [];
    }
    if (canApply(STORAGE_KEYS.tavernSettings)) {
      const parsed = parseJsonSafe<Partial<TavernEngineSettings>>(entries[STORAGE_KEYS.tavernSettings]);
      if (parsed && typeof parsed === 'object') {
        tavernSettings.value = {
          ...DEFAULT_TAVERN_SETTINGS,
          ...parsed,
          proactiveChatIntervalMinutes: normalizeProactiveIntervalMinutes(
            parsed.proactiveChatIntervalMinutes
          ),
        };
      }
    }
    if (canApply(STORAGE_KEYS.proactiveMeta)) {
      const parsed = parseJsonSafe<PersistedProactiveMeta>(entries[STORAGE_KEYS.proactiveMeta]);
      if (parsed && typeof parsed === 'object') {
        if (
          parsed.lastChatActivityRealAtByChar &&
          typeof parsed.lastChatActivityRealAtByChar === 'object'
        ) {
          lastChatActivityRealAtByChar.value = parsed.lastChatActivityRealAtByChar;
        }
        if (
          parsed.proactiveConsecutiveByChar &&
          typeof parsed.proactiveConsecutiveByChar === 'object'
        ) {
          proactiveConsecutiveByChar.value = parsed.proactiveConsecutiveByChar;
        }
        if (
          typeof parsed.lastProactiveGlobalAt === 'number' &&
          Number.isFinite(parsed.lastProactiveGlobalAt)
        ) {
          lastProactiveGlobalAt.value = parsed.lastProactiveGlobalAt;
        }
      } else if (forceReload) {
        lastChatActivityRealAtByChar.value = {};
        proactiveConsecutiveByChar.value = {};
        lastProactiveGlobalAt.value = 0;
      }
    }
    if (canApply(STORAGE_KEYS.toolboxApps)) {
      const parsed = parseJsonSafe<ToolboxApp[]>(entries[STORAGE_KEYS.toolboxApps]);
      if (Array.isArray(parsed)) toolboxApps.value = parsed;
    }
    if (canApply(STORAGE_KEYS.toolboxAppData)) {
      const parsed = parseJsonSafe<Record<string, Record<string, string>>>(entries[STORAGE_KEYS.toolboxAppData]);
      if (parsed && typeof parsed === 'object') toolboxAppData.value = parsed;
      else if (forceReload) toolboxAppData.value = {};
    }
    if (canApply(STORAGE_KEYS.zcodeProjects)) {
      const parsed = parseJsonSafe<ZCodeProject[]>(entries[STORAGE_KEYS.zcodeProjects]);
      if (Array.isArray(parsed)) zcodeProjects.value = parsed;
      else if (forceReload) zcodeProjects.value = [];
    }
    if (canApply(STORAGE_KEYS.zcodeSkinMode)) {
      const parsed = parseJsonSafe<ZCodeSkinMode>(entries[STORAGE_KEYS.zcodeSkinMode]);
      if (parsed) zcodeSkinMode.value = parsed;
    }
    if (canApply(STORAGE_KEYS.islandGuestIds)) {
      const parsed = parseJsonSafe<string[]>(entries[STORAGE_KEYS.islandGuestIds]);
      if (Array.isArray(parsed)) islandGuestIds.value = parsed.slice(0, 3);
      else if (forceReload) islandGuestIds.value = [];
    }
    if (canApply(STORAGE_KEYS.islandCharacterStates)) {
      const parsed = parseJsonSafe<Record<string, IslandCharacterState>>(entries[STORAGE_KEYS.islandCharacterStates]);
      if (parsed && typeof parsed === 'object') islandCharacterStates.value = parsed;
      else if (forceReload) islandCharacterStates.value = {};
    }
    if (canApply(STORAGE_KEYS.islandUserState)) {
      const parsed = parseJsonSafe<Partial<IslandUserState>>(entries[STORAGE_KEYS.islandUserState]);
      if (parsed && typeof parsed === 'object') {
        islandUserState.value = { ...DEFAULT_ISLAND_USER_STATE, ...parsed };
      }
    }
    if (canApply(STORAGE_KEYS.globalBehaviorPolicy)) {
      const parsed = parseJsonSafe<Partial<IslandBehaviorPolicy> | null>(entries[STORAGE_KEYS.globalBehaviorPolicy]);
      if (parsed && typeof parsed === 'object') {
        globalBehaviorPolicy.value = normalizeBehaviorPolicy(parsed);
      }
    }
    if (canApply(STORAGE_KEYS.characterBehaviorOverrides)) {
      const parsed = parseJsonSafe<Record<string, Partial<CharacterBehaviorOverride>>>(entries[STORAGE_KEYS.characterBehaviorOverrides]);
      if (parsed && typeof parsed === 'object') {
        const normalized: Record<string, CharacterBehaviorOverride> = {};
        for (const [charId, val] of Object.entries(parsed)) {
          normalized[charId] = normalizeCharacterBehaviorOverride(val);
        }
        characterBehaviorOverrides.value = normalized;
      } else if (forceReload) {
        characterBehaviorOverrides.value = {};
      }
    }
    if (canApply(STORAGE_KEYS.islandFamilyByChar)) {
      const parsed = parseJsonSafe<Record<string, IslandPairFamilyState>>(entries[STORAGE_KEYS.islandFamilyByChar]);
      if (parsed && typeof parsed === 'object') islandFamilyByChar.value = parsed;
      else if (forceReload) islandFamilyByChar.value = {};
    }
    if (canApply(STORAGE_KEYS.islandChildren)) {
      const parsed = parseJsonSafe<IslandChildProfile[]>(entries[STORAGE_KEYS.islandChildren]);
      if (Array.isArray(parsed)) islandChildren.value = parsed;
      else if (forceReload) islandChildren.value = [];
    }
    if (canApply(STORAGE_KEYS.islandMuseumExhibits)) {
      const parsed = parseJsonSafe<IslandMuseumExhibit[]>(entries[STORAGE_KEYS.islandMuseumExhibits]);
      if (Array.isArray(parsed)) islandMuseumExhibits.value = parsed;
      else if (forceReload) islandMuseumExhibits.value = [];
    }
    if (canApply(STORAGE_KEYS.islandFaceToFaceByChar)) {
      const parsed = parseJsonSafe<Record<string, IslandFaceToFaceTurn[]>>(entries[STORAGE_KEYS.islandFaceToFaceByChar]);
      if (parsed && typeof parsed === 'object') islandFaceToFaceByChar.value = parsed;
      else if (forceReload) islandFaceToFaceByChar.value = {};
    }
    if (canApply(STORAGE_KEYS.islandChildChats)) {
      const parsed = parseJsonSafe<Record<string, ChatMessage[]>>(entries[STORAGE_KEYS.islandChildChats]);
      if (parsed && typeof parsed === 'object') islandChildChats.value = parsed;
      else if (forceReload) islandChildChats.value = {};
    }
    if (canApply(STORAGE_KEYS.islandLastLeftAt)) {
      const parsed = parseJsonSafe<number>(entries[STORAGE_KEYS.islandLastLeftAt]);
      if (typeof parsed === 'number') islandLastLeftAt.value = parsed;
    }
    if (canApply(STORAGE_KEYS.characterRelations)) {
      const parsed = parseJsonSafe<CharacterRelationEdge[]>(entries[STORAGE_KEYS.characterRelations]);
      if (Array.isArray(parsed)) characterRelations.value = parsed;
      else if (forceReload) characterRelations.value = [];
    }
    if (canApply(STORAGE_KEYS.momentsPosts)) {
      const parsed = parseJsonSafe<MomentsPost[]>(entries[STORAGE_KEYS.momentsPosts]);
      if (Array.isArray(parsed)) momentsPosts.value = parsed;
      else if (forceReload) momentsPosts.value = [];
    }
    if (canApply(STORAGE_KEYS.momentsActivityMeta)) {
      const parsed = parseJsonSafe<MomentsActivityMeta>(entries[STORAGE_KEYS.momentsActivityMeta]);
      if (parsed && typeof parsed === 'object') momentsActivityMeta.value = parsed;
    }
    if (canApply(STORAGE_KEYS.companionState)) {
      const parsed = parseJsonSafe<Partial<CompanionStateStore> | null>(
        entries[STORAGE_KEYS.companionState]
      );
      if (parsed && typeof parsed === 'object') {
        companionState.value = normalizeCompanionState(parsed);
      } else if (forceReload) {
        companionState.value = normalizeCompanionState(null);
      }
    }
    if (canApply(STORAGE_KEYS.characterVariableStates)) {
      const parsed = parseJsonSafe<Record<string, CharacterVariableRuntimeStore>>(
        entries[STORAGE_KEYS.characterVariableStates]
      );
      if (parsed && typeof parsed === 'object') {
        characterVariableStates.value = parsed;
      } else if (forceReload) {
        characterVariableStates.value = {};
      }
    }

    await nextTick();
  } finally {
    isHydratingFromIdb = false;
    isStoreHydrated.value = true;
  }

  pruneOversizedLocalStorageMirrors(allAppKeys);
  await ensurePersistentStoragePermission();
  await refreshStorageMetrics();
}

void hydrateAppStoreFromIdb();

export function useAppStore() {
  function saveWorldBook(book: WorldBook) {
    const idx = worldBooks.value.findIndex((item) => item.id === book.id);
    const updated: WorldBook = {
      ...book,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      worldBooks.value[idx] = updated;
    } else {
      worldBooks.value.unshift(updated);
    }
  }

  function deleteWorldBook(bookId: string) {
    worldBooks.value = worldBooks.value.filter((item) => item.id !== bookId);
    characters.value = characters.value.map((char) => ({
      ...char,
      worldBookIds: char.worldBookIds.filter((id) => id !== bookId),
    }));
  }

  function saveCharacter(character: CharacterProfile) {
    const idx = characters.value.findIndex((item) => item.id === character.id);
    const updated: CharacterProfile = {
      ...character,
      variables: normalizeVariableDefinitions(character.variables),
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      characters.value[idx] = updated;
    } else {
      characters.value.unshift(updated);
    }
  }

  function deleteCharacter(characterId: string) {
    characters.value = characters.value.filter((item) => item.id !== characterId);
    if (singleChats.value[characterId]) {
      const next = { ...singleChats.value };
      delete next[characterId];
      singleChats.value = next;
    }
    if (storyChats.value[characterId]) {
      const nextStory = { ...storyChats.value };
      delete nextStory[characterId];
      storyChats.value = nextStory;
    }
    if (storyThemeByChar.value[characterId]) {
      const nextThemes = { ...storyThemeByChar.value };
      delete nextThemes[characterId];
      storyThemeByChar.value = nextThemes;
    }
    if (storyBeautifyByChar.value[characterId]) {
      const nextStoryBeautify = { ...storyBeautifyByChar.value };
      delete nextStoryBeautify[characterId];
      storyBeautifyByChar.value = nextStoryBeautify;
    }
    if (storyRoomSettingsByChar.value[characterId]) {
      const nextRoomSettings = { ...storyRoomSettingsByChar.value };
      delete nextRoomSettings[characterId];
      storyRoomSettingsByChar.value = nextRoomSettings;
    }
    if (chatThemeByChar.value[characterId]) {
      const nextChatThemes = { ...chatThemeByChar.value };
      delete nextChatThemes[characterId];
      chatThemeByChar.value = nextChatThemes;
    }
    if (maskByChar.value[characterId]) {
      const nextMasks = { ...maskByChar.value };
      delete nextMasks[characterId];
      maskByChar.value = nextMasks;
      syncMaskBoundRoomIds();
    }
    groupChats.value = groupChats.value.map((group) => ({
      ...group,
      memberIds: group.memberIds.filter((id) => id !== characterId),
    }));
    if (memoryArchives.value[characterId]) {
      const nextArchives = { ...memoryArchives.value };
      delete nextArchives[characterId];
      memoryArchives.value = nextArchives;
    }
    if (activeArchiveByChar.value[characterId]) {
      const nextActive = { ...activeArchiveByChar.value };
      delete nextActive[characterId];
      activeArchiveByChar.value = nextActive;
    }
    if (islandGuestIds.value.includes(characterId)) {
      islandGuestIds.value = islandGuestIds.value.filter((id) => id !== characterId);
    }
    if (islandCharacterStates.value[characterId]) {
      const nextStates = { ...islandCharacterStates.value };
      delete nextStates[characterId];
      islandCharacterStates.value = nextStates;
    }
    if (characterBehaviorOverrides.value[characterId]) {
      const nextOverrides = { ...characterBehaviorOverrides.value };
      delete nextOverrides[characterId];
      characterBehaviorOverrides.value = nextOverrides;
    }
    if (islandFamilyByChar.value[characterId]) {
      const nextFamily = { ...islandFamilyByChar.value };
      delete nextFamily[characterId];
      islandFamilyByChar.value = nextFamily;
    }
    if (islandFaceToFaceByChar.value[characterId]) {
      const nextF2F = { ...islandFaceToFaceByChar.value };
      delete nextF2F[characterId];
      islandFaceToFaceByChar.value = nextF2F;
    }
    const removedChildren = islandChildren.value.filter(
      (c) => c.parentCharacterId === characterId
    );
    if (removedChildren.length > 0) {
      const nextChildChats = { ...islandChildChats.value };
      for (const kid of removedChildren) {
        delete nextChildChats[kid.id];
      }
      islandChildChats.value = nextChildChats;
      islandChildren.value = islandChildren.value.filter(
        (c) => c.parentCharacterId !== characterId
      );
    }
    characterRelations.value = characterRelations.value.filter(
      (edge) => edge.fromCharId !== characterId && edge.toCharId !== characterId
    );
    if (characterVariableStates.value[characterId]) {
      const nextVarStates = { ...characterVariableStates.value };
      delete nextVarStates[characterId];
      characterVariableStates.value = nextVarStates;
    }
  }

  function getArchivesForCharacter(characterId: string): MemoryArchive[] {
    return memoryArchives.value[characterId] ?? [];
  }

  function ensureActiveArchive(characterId: string): MemoryArchive {
    const list = memoryArchives.value[characterId] ?? [];
    if (list.length === 0) {
      const now = Date.now();
      const created: MemoryArchive = {
        id: createId('arch'),
        characterId,
        name: '默认存档',
        summaryThreshold: 50,
        summarizedCountByChat: {},
        shortTermMemories: [],
        indexedMemories: [],
        permanentMemories: [],
        createdAt: now,
        updatedAt: now,
      };
      memoryArchives.value = {
        ...memoryArchives.value,
        [characterId]: [created],
      };
      activeArchiveByChar.value = {
        ...activeArchiveByChar.value,
        [characterId]: created.id,
      };
      return created;
    }

    const activeId = activeArchiveByChar.value[characterId];
    const found = list.find((a) => a.id === activeId);
    if (found) return found;

    activeArchiveByChar.value = {
      ...activeArchiveByChar.value,
      [characterId]: list[0].id,
    };
    return list[0];
  }

  function createMemoryArchive(characterId: string, name: string): MemoryArchive {
    const existing = memoryArchives.value[characterId] ?? [];
    const now = Date.now();
    const archive: MemoryArchive = {
      id: createId('arch'),
      characterId,
      name: name.trim() || `存档 ${existing.length + 1}`,
      summaryThreshold: 50,
      summarizedCountByChat: {},
      shortTermMemories: [],
      indexedMemories: [],
      permanentMemories: [],
      createdAt: now,
      updatedAt: now,
    };
    memoryArchives.value = {
      ...memoryArchives.value,
      [characterId]: [archive, ...existing],
    };
    activeArchiveByChar.value = {
      ...activeArchiveByChar.value,
      [characterId]: archive.id,
    };
    return archive;
  }

  function setActiveArchive(characterId: string, archiveId: string) {
    activeArchiveByChar.value = {
      ...activeArchiveByChar.value,
      [characterId]: archiveId,
    };
  }

  function saveArchive(archive: MemoryArchive) {
    const list = memoryArchives.value[archive.characterId] ?? [];
    const idx = list.findIndex((item) => item.id === archive.id);
    const updated: MemoryArchive = {
      ...archive,
      updatedAt: Date.now(),
    };
    const nextList =
      idx >= 0
        ? list.map((item, i) => (i === idx ? updated : item))
        : [updated, ...list];
    memoryArchives.value = {
      ...memoryArchives.value,
      [archive.characterId]: nextList,
    };
  }

  function deleteMemoryArchive(characterId: string, archiveId: string) {
    const list = (memoryArchives.value[characterId] ?? []).filter((a) => a.id !== archiveId);
    memoryArchives.value = {
      ...memoryArchives.value,
      [characterId]: list,
    };
    if (activeArchiveByChar.value[characterId] === archiveId) {
      const nextActive = { ...activeArchiveByChar.value };
      if (list.length > 0) {
        nextActive[characterId] = list[0].id;
      } else {
        delete nextActive[characterId];
      }
      activeArchiveByChar.value = nextActive;
    }
  }

  function updateArchiveThreshold(characterId: string, archiveId: string, threshold: number) {
    const safeThreshold = Math.max(5, Math.min(500, Math.round(threshold) || 50));
    const list = memoryArchives.value[characterId] ?? [];
    const target = list.find((a) => a.id === archiveId);
    if (!target) return;
    saveArchive({
      ...target,
      summaryThreshold: safeThreshold,
    });
  }

  function boostMatchingMemoriesForCharacter(
    characterId: string,
    text: string
  ): IndexedMemory[] {
    const archive = ensureActiveArchive(characterId);
    const matched = matchIndexedMemoriesByText(archive.indexedMemories, text);
    if (matched.length === 0) return [];

    const now = Date.now();
    const matchedIds = new Set(matched.map((m) => m.id));
    const updatedIndexed = archive.indexedMemories.map((mem) =>
      matchedIds.has(mem.id)
        ? {
            ...mem,
            recallCount: mem.recallCount + 1,
            lastRecalledAt: now,
            weight: Math.min(1, Number((mem.weight + 0.03).toFixed(2))),
          }
        : mem
    );
    saveArchive({
      ...archive,
      indexedMemories: updatedIndexed,
    });
    return matched;
  }

  function resolveEffectiveSummaryAiSettings(): AiSummarySettings {
    const s = aiSettings.value;
    if (s.apiUrl.trim() && s.apiKey.trim() && s.model.trim()) {
      return s;
    }
    const profile = activeChatApiProfile.value;
    if (profile && profile.apiUrl.trim() && profile.apiKey.trim() && profile.model.trim()) {
      return {
        ...s,
        apiUrl: profile.apiUrl,
        apiKey: profile.apiKey,
        model: profile.model,
      };
    }
    return s;
  }

  async function summarizeSingleChatForCharacter(
    characterId: string,
    options?: { archiveId?: string; force?: boolean }
  ): Promise<{ summarized: boolean; count: number; usedAiApi: boolean }> {
    const character = characters.value.find((c) => c.id === characterId);
    if (!character) return { summarized: false, count: 0, usedAiApi: false };

    const allMessages = singleChats.value[characterId] ?? [];
    if (allMessages.length === 0) return { summarized: false, count: 0, usedAiApi: false };

    const list = memoryArchives.value[characterId] ?? [];
    const archive =
      (options?.archiveId ? list.find((a) => a.id === options.archiveId) : undefined) ??
      ensureActiveArchive(characterId);

    const lastCount = archive.summarizedCountByChat[characterId] ?? 0;
    const safeLastCount = lastCount > allMessages.length ? 0 : lastCount;
    const unsummarized = allMessages.slice(safeLastCount);

    if (unsummarized.length === 0) {
      return { summarized: false, count: 0, usedAiApi: false };
    }
    if (!options?.force && unsummarized.length < archive.summaryThreshold) {
      return { summarized: false, count: 0, usedAiApi: false };
    }

    const result = await summarizeMessagesIntoArchive({
      archive,
      character,
      messages: unsummarized,
      sourceType: 'single',
      sourceChatId: characterId,
      sourceChatTitle: `${character.name}（单人聊天）`,
      aiSettings: resolveEffectiveSummaryAiSettings(),
    });

    saveArchive({
      ...result.updatedArchive,
      summarizedCountByChat: {
        ...result.updatedArchive.summarizedCountByChat,
        [characterId]: allMessages.length,
      },
    });

    return {
      summarized: true,
      count: unsummarized.length,
      usedAiApi: result.usedAiApi,
    };
  }

  async function summarizeGroupChatForMembers(
    groupId: string,
    options?: { memberIds?: string[]; force?: boolean }
  ): Promise<{ summarizedCount: number; messageCount: number }> {
    const group = groupChats.value.find((g) => g.id === groupId);
    if (!group || group.messages.length === 0) {
      return { summarizedCount: 0, messageCount: 0 };
    }

    const targetIds =
      options?.memberIds && options.memberIds.length > 0
        ? options.memberIds
        : group.memberIds;

    let summarizedCount = 0;
    let maxMessagesProcessed = 0;

    for (const memberId of targetIds) {
      const character = characters.value.find((c) => c.id === memberId);
      if (!character) continue;

      const archive = ensureActiveArchive(memberId);
      const lastCount = archive.summarizedCountByChat[groupId] ?? 0;
      const safeLastCount = lastCount > group.messages.length ? 0 : lastCount;
      const unsummarized = group.messages.slice(safeLastCount);

      if (unsummarized.length === 0) continue;
      if (!options?.force && unsummarized.length < archive.summaryThreshold) continue;

      const result = await summarizeMessagesIntoArchive({
        archive,
        character,
        messages: unsummarized,
        sourceType: 'group',
        sourceChatId: groupId,
        sourceChatTitle: `${group.name}（群聊）`,
        aiSettings: resolveEffectiveSummaryAiSettings(),
      });

      saveArchive({
        ...result.updatedArchive,
        summarizedCountByChat: {
          ...result.updatedArchive.summarizedCountByChat,
          [groupId]: group.messages.length,
        },
      });

      summarizedCount += 1;
      maxMessagesProcessed = Math.max(maxMessagesProcessed, unsummarized.length);
    }

    return { summarizedCount, messageCount: maxMessagesProcessed };
  }

  async function summarizeStoryChatForCharacter(
    characterId: string,
    options?: { archiveId?: string; force?: boolean }
  ): Promise<{ summarized: boolean; count: number; usedAiApi: boolean }> {
    const character = characters.value.find((c) => c.id === characterId);
    if (!character) return { summarized: false, count: 0, usedAiApi: false };

    const allMessages = storyChats.value[characterId] ?? [];
    if (allMessages.length === 0) return { summarized: false, count: 0, usedAiApi: false };

    const list = memoryArchives.value[characterId] ?? [];
    const archive =
      (options?.archiveId ? list.find((a) => a.id === options.archiveId) : undefined) ??
      ensureActiveArchive(characterId);

    const storyChatKey = `story_${characterId}`;
    const lastCount = archive.summarizedCountByChat[storyChatKey] ?? 0;
    const safeLastCount = lastCount > allMessages.length ? 0 : lastCount;
    const unsummarized = allMessages.slice(safeLastCount);

    if (unsummarized.length === 0) {
      return { summarized: false, count: 0, usedAiApi: false };
    }
    const effectiveStoryThreshold = Math.max(4, Math.min(archive.summaryThreshold || 8, 8));
    if (!options?.force && unsummarized.length < effectiveStoryThreshold) {
      return { summarized: false, count: 0, usedAiApi: false };
    }

    const result = await summarizeMessagesIntoArchive({
      archive,
      character,
      messages: unsummarized,
      sourceType: 'story',
      sourceChatId: storyChatKey,
      sourceChatTitle: `${character.name}（剧情模式）`,
      aiSettings: resolveEffectiveSummaryAiSettings(),
    });

    saveArchive({
      ...result.updatedArchive,
      summarizedCountByChat: {
        ...result.updatedArchive.summarizedCountByChat,
        [storyChatKey]: allMessages.length,
      },
    });

    return {
      summarized: true,
      count: unsummarized.length,
      usedAiApi: result.usedAiApi,
    };
  }

  type ChatTarget =
    | { type: 'single'; characterId: string }
    | { type: 'group'; groupId: string }
    | { type: 'story'; characterId: string };

  interface RichMessageInput {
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
    createdAt?: number;
  }

  function extractVariantFromMessage(msg: ChatMessage): ChatMessageVariant {
    return {
      messageType: msg.messageType ?? 'text',
      content: msg.content,
      voiceDuration: msg.voiceDuration,
      transferAmount: msg.transferAmount,
      transferNote: msg.transferNote,
      transferStatus: msg.transferStatus,
      stickerUrl: msg.stickerUrl,
      stickerName: msg.stickerName,
      imageUrl: msg.imageUrl,
      imagePrompt: msg.imagePrompt,
      varChanges: msg.varChanges,
      createdAt: msg.createdAt,
    };
  }

  function applyVariantToMessage(msg: ChatMessage, variant: ChatMessageVariant): ChatMessage {
    return {
      ...msg,
      messageType: variant.messageType,
      content: variant.content,
      voiceDuration: variant.voiceDuration,
      transferAmount: variant.transferAmount,
      transferNote: variant.transferNote,
      transferStatus: variant.transferStatus,
      stickerUrl: variant.stickerUrl,
      stickerName: variant.stickerName,
      imageUrl: variant.imageUrl,
      imagePrompt: variant.imagePrompt,
      varChanges: variant.varChanges,
    };
  }

  function buildChatMessage(input: RichMessageInput): ChatMessage {
    const now = input.createdAt ?? getEffectiveNow(timeSettings.value).getTime();
    const msgType = input.messageType ?? 'text';
    const initialVariant: ChatMessageVariant = {
      messageType: msgType,
      content: input.content,
      voiceDuration: input.voiceDuration,
      transferAmount: input.transferAmount,
      transferNote: input.transferNote,
      transferStatus: input.transferStatus,
      stickerUrl: input.stickerUrl,
      stickerName: input.stickerName,
      imageUrl: input.imageUrl,
      imagePrompt: input.imagePrompt,
      varChanges: input.varChanges,
      createdAt: now,
    };
    return {
      id: createId('msg'),
      senderRole: input.senderRole,
      senderId: input.senderId,
      senderName: input.senderName,
      messageType: msgType,
      content: input.content,
      voiceDuration: input.voiceDuration,
      transferAmount: input.transferAmount,
      transferNote: input.transferNote,
      transferStatus: input.transferStatus,
      stickerUrl: input.stickerUrl,
      stickerName: input.stickerName,
      imageUrl: input.imageUrl,
      imagePrompt: input.imagePrompt,
      varChanges: input.varChanges,
      variants: input.senderRole === 'character' ? [initialVariant] : undefined,
      activeVariantIndex: input.senderRole === 'character' ? 0 : undefined,
      createdAt: now,
    };
  }

  function ensureCharacterVarStore(characterId: string): CharacterVariableRuntimeStore {
    const existing = characterVariableStates.value[characterId];
    const char = characters.value.find((c) => c.id === characterId);
    const defs = char?.variables ?? [];
    if (existing) {
      return {
        characterId,
        syncChannels: existing.syncChannels !== false,
        values: resolveVariableValues(defs, existing.values ?? {}),
        chatValues: resolveVariableValues(defs, existing.chatValues ?? existing.values ?? {}),
        snapshots: existing.snapshots ?? {},
        logs: Array.isArray(existing.logs) ? existing.logs : [],
        updatedAt: existing.updatedAt ?? Date.now(),
      };
    }
    const defaults = resolveVariableValues(defs, {});
    return {
      characterId,
      syncChannels: true,
      values: { ...defaults },
      chatValues: { ...defaults },
      snapshots: {},
      logs: [],
      updatedAt: Date.now(),
    };
  }

  function getCharacterVariableState(characterId: string): CharacterVariableRuntimeStore {
    return ensureCharacterVarStore(characterId);
  }

  function readVarValuesForScope(
    store: CharacterVariableRuntimeStore,
    scope: VariableConversationScope
  ): Record<string, CharacterVariableValue> {
    if (store.syncChannels || scope === 'story') {
      return { ...store.values };
    }
    return { ...store.chatValues };
  }

  function writeVarValuesForScope(
    store: CharacterVariableRuntimeStore,
    scope: VariableConversationScope,
    nextValues: Record<string, CharacterVariableValue>
  ): CharacterVariableRuntimeStore {
    if (store.syncChannels) {
      return {
        ...store,
        values: { ...nextValues },
        chatValues: { ...nextValues },
        updatedAt: Date.now(),
      };
    }
    if (scope === 'story') {
      return {
        ...store,
        values: { ...nextValues },
        updatedAt: Date.now(),
      };
    }
    return {
      ...store,
      chatValues: { ...nextValues },
      updatedAt: Date.now(),
    };
  }

  function appendVarAuditLog(
    store: CharacterVariableRuntimeStore,
    entry: Omit<VariableAuditLogEntry, 'id' | 'createdAt'>
  ): CharacterVariableRuntimeStore {
    if (entry.changes.length === 0) return store;
    const item: VariableAuditLogEntry = {
      id: createId('vlog'),
      createdAt: Date.now(),
      ...entry,
    };
    return {
      ...store,
      logs: [item, ...store.logs].slice(0, 60),
    };
  }

  function saveCharacterVariableStore(store: CharacterVariableRuntimeStore) {
    const snapKeys = Object.keys(store.snapshots);
    let prunedSnapshots = store.snapshots;
    if (snapKeys.length > 80) {
      const sorted = snapKeys
        .map((k) => store.snapshots[k])
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 80);
      prunedSnapshots = {};
      for (const s of sorted) {
        prunedSnapshots[s.messageId] = s;
      }
    }
    characterVariableStates.value = {
      ...characterVariableStates.value,
      [store.characterId]: {
        ...store,
        snapshots: prunedSnapshots,
        updatedAt: Date.now(),
      },
    };
  }

  function resolveCharacterVarValues(
    characterId: string,
    scope: VariableConversationScope,
    options?: { beforeMessageId?: string }
  ): Record<string, CharacterVariableValue> {
    const char = characters.value.find((c) => c.id === characterId);
    const defs = char?.variables ?? [];
    if (defs.length === 0) return {};
    const store = ensureCharacterVarStore(characterId);
    if (options?.beforeMessageId) {
      const snap = store.snapshots[options.beforeMessageId];
      if (snap && (store.syncChannels || snap.scope === scope)) {
        return resolveVariableValues(defs, snap.before);
      }
    }
    return resolveVariableValues(defs, readVarValuesForScope(store, scope));
  }

  function saveCharacterVariableDefs(
    characterId: string,
    rawDefs: CharacterVariableDefinition[]
  ) {
    const defs = normalizeVariableDefinitions(rawDefs);
    characters.value = characters.value.map((c) =>
      c.id === characterId ? { ...c, variables: defs, updatedAt: Date.now() } : c
    );
    const store = ensureCharacterVarStore(characterId);
    saveCharacterVariableStore({
      ...store,
      values: resolveVariableValues(defs, store.values),
      chatValues: resolveVariableValues(defs, store.chatValues),
    });
  }

  function setCharacterVarSyncMode(characterId: string, syncChannels: boolean) {
    const store = ensureCharacterVarStore(characterId);
    const nextStore: CharacterVariableRuntimeStore = syncChannels
      ? {
          ...store,
          syncChannels: true,
          chatValues: { ...store.values },
        }
      : {
          ...store,
          syncChannels: false,
          chatValues: { ...store.values },
        };
    saveCharacterVariableStore(nextStore);
  }

  function setCharacterVarManual(
    characterId: string,
    scope: VariableConversationScope,
    key: string,
    rawValue: CharacterVariableValue
  ) {
    const char = characters.value.find((c) => c.id === characterId);
    const defs = char?.variables ?? [];
    const def = defs.find((d) => d.key === key);
    if (!def) return;
    let store = ensureCharacterVarStore(characterId);
    const curValues = resolveVariableValues(defs, readVarValuesForScope(store, scope));
    const oldVal = curValues[def.key];
    const { nextValues, changes } = applyParsedVariableUpdates(defs, curValues, [
      {
        key: def.key,
        mode: 'set',
        rawValue,
        source: 'manual',
      },
    ]);
    // Manual adjustment overrides lock intentionally
    if (def.locked) {
      const coerced = resolveVariableValues([def], { [def.key]: rawValue })[def.key];
      if (coerced !== oldVal) {
        nextValues[def.key] = coerced;
        const manualChange: VariableChangeRecord = {
          key: def.key,
          label: def.label,
          oldValue: oldVal,
          newValue: coerced,
          delta:
            def.type === 'number' && typeof coerced === 'number' && typeof oldVal === 'number'
              ? Math.round((coerced - oldVal) * 1000) / 1000
              : undefined,
          reason: '手动校准',
        };
        store = writeVarValuesForScope(store, scope, nextValues);
        store = appendVarAuditLog(store, {
          scope,
          source: 'manual',
          changes: [manualChange],
        });
        saveCharacterVariableStore(store);
      }
      return;
    }
    if (changes.length === 0) return;
    store = writeVarValuesForScope(store, scope, nextValues);
    store = appendVarAuditLog(store, {
      scope,
      source: 'manual',
      changes,
    });
    saveCharacterVariableStore(store);
  }

  function toggleCharacterVarLock(characterId: string, key: string) {
    const char = characters.value.find((c) => c.id === characterId);
    if (!char || !Array.isArray(char.variables)) return;
    const nextDefs = char.variables.map((d) =>
      d.key === key ? { ...d, locked: !d.locked } : d
    );
    characters.value = characters.value.map((c) =>
      c.id === characterId ? { ...c, variables: nextDefs, updatedAt: Date.now() } : c
    );
  }

  function resetCharacterVarsToDefault(
    characterId: string,
    scope: VariableConversationScope
  ) {
    const char = characters.value.find((c) => c.id === characterId);
    const defs = char?.variables ?? [];
    if (defs.length === 0) return;
    let store = ensureCharacterVarStore(characterId);
    const curValues = resolveVariableValues(defs, readVarValuesForScope(store, scope));
    const defaults = resolveVariableValues(defs, {});
    const changes: VariableChangeRecord[] = [];
    for (const def of defs) {
      if (curValues[def.key] !== defaults[def.key]) {
        changes.push({
          key: def.key,
          label: def.label,
          oldValue: curValues[def.key],
          newValue: defaults[def.key],
          reason: '重置为初始默认值',
        });
      }
    }
    store = writeVarValuesForScope(store, scope, defaults);
    store = appendVarAuditLog(store, {
      scope,
      source: 'reset',
      changes,
    });
    saveCharacterVariableStore(store);
  }

  function attachVarChangesToTargetMessage(
    target: ChatTarget,
    messageId: string,
    varChanges: VariableChangeRecord[],
    variantIndex?: number
  ) {
    if (varChanges.length === 0) return;
    const list = getMessagesByTarget(target);
    const next = list.map((msg) => {
      if (msg.id !== messageId) return msg;
      const targetIdx = variantIndex ?? msg.activeVariantIndex ?? 0;
      const variants = msg.variants
        ? msg.variants.map((v, i) => (i === targetIdx ? { ...v, varChanges } : v))
        : msg.variants;
      return {
        ...msg,
        varChanges: targetIdx === (msg.activeVariantIndex ?? 0) ? varChanges : msg.varChanges,
        variants,
      };
    });
    setMessagesByTarget(target, next);
  }

  function applyAiVariableUpdates(
    characterId: string,
    scope: VariableConversationScope,
    messageId: string,
    rawReply: string,
    options?: {
      variantIndex?: number;
      baseFromMessageSnapshot?: boolean;
      allowStatusBarFallback?: boolean;
    }
  ): VariableChangeRecord[] {
    const char = characters.value.find((c) => c.id === characterId);
    const defs = char?.variables ?? [];
    if (defs.length === 0) return [];

    let store = ensureCharacterVarStore(characterId);
    const existingSnap = store.snapshots[messageId];
    const baseValues =
      options?.baseFromMessageSnapshot && existingSnap
        ? resolveVariableValues(defs, existingSnap.before)
        : resolveVariableValues(defs, readVarValuesForScope(store, scope));

    const ops = parseVariableUpdatesFromReply(
      rawReply,
      defs,
      options?.allowStatusBarFallback ?? true
    );
    const { nextValues, changes } = applyParsedVariableUpdates(defs, baseValues, ops);
    const variantIdx = options?.variantIndex ?? 0;

    const nextSnap: VariableMessageSnapshot = {
      messageId,
      scope,
      before: existingSnap ? { ...existingSnap.before } : { ...baseValues },
      afterByVariant: {
        ...(existingSnap?.afterByVariant ?? {}),
        [variantIdx]: { ...nextValues },
      },
      changesByVariant: {
        ...(existingSnap?.changesByVariant ?? {}),
        [variantIdx]: changes,
      },
      createdAt: existingSnap?.createdAt ?? Date.now(),
    };

    store = {
      ...store,
      snapshots: {
        ...store.snapshots,
        [messageId]: nextSnap,
      },
    };
    store = writeVarValuesForScope(store, scope, nextValues);
    if (changes.length > 0) {
      store = appendVarAuditLog(store, {
        scope,
        source: 'ai',
        changes,
      });
    }
    saveCharacterVariableStore(store);

    const chatTarget: ChatTarget =
      scope === 'story'
        ? { type: 'story', characterId }
        : { type: 'single', characterId };
    attachVarChangesToTargetMessage(chatTarget, messageId, changes, variantIdx);
    return changes;
  }

  function buildDiffChanges(
    defs: CharacterVariableDefinition[],
    before: Record<string, CharacterVariableValue>,
    after: Record<string, CharacterVariableValue>,
    reason?: string
  ): VariableChangeRecord[] {
    const out: VariableChangeRecord[] = [];
    for (const def of defs) {
      const oldV = before[def.key];
      const newV = after[def.key];
      if (oldV !== newV && oldV !== undefined && newV !== undefined) {
        out.push({
          key: def.key,
          label: def.label,
          oldValue: oldV,
          newValue: newV,
          reason,
        });
      }
    }
    return out;
  }

  function revertVariablesForMessages(
    characterId: string,
    scope: VariableConversationScope,
    removedMessages: ChatMessage[],
    remainingMessages: ChatMessage[],
    mode: 'recall' | 'delete'
  ) {
    const char = characters.value.find((c) => c.id === characterId);
    const defs = char?.variables ?? [];
    if (defs.length === 0 || removedMessages.length === 0) return;
    let store = ensureCharacterVarStore(characterId);

    const relevantRemovedSnap = removedMessages
      .map((m) => store.snapshots[m.id])
      .find((s) => Boolean(s) && (store.syncChannels || s.scope === scope));

    const nextSnapshots = { ...store.snapshots };
    for (const m of removedMessages) {
      delete nextSnapshots[m.id];
    }

    if (!relevantRemovedSnap) {
      if (Object.keys(nextSnapshots).length !== Object.keys(store.snapshots).length) {
        saveCharacterVariableStore({ ...store, snapshots: nextSnapshots });
      }
      return;
    }

    if (mode === 'delete') {
      // Only roll back on single-message delete if no remaining message has a newer snapshot for this scope
      const hasLaterRemainingSnap = remainingMessages.some((m) => {
        const s = store.snapshots[m.id];
        return Boolean(s) && (store.syncChannels || s.scope === scope) && s.createdAt > relevantRemovedSnap.createdAt;
      });
      if (hasLaterRemainingSnap) {
        saveCharacterVariableStore({ ...store, snapshots: nextSnapshots });
        return;
      }
    }

    const curValues = resolveVariableValues(defs, readVarValuesForScope(store, scope));
    const restoredValues = resolveVariableValues(defs, relevantRemovedSnap.before);
    const diffChanges = buildDiffChanges(defs, curValues, restoredValues, '消息撤回/删除回滚');
    store = {
      ...store,
      snapshots: nextSnapshots,
    };
    store = writeVarValuesForScope(store, scope, restoredValues);
    store = appendVarAuditLog(store, {
      scope,
      source: 'rollback',
      changes: diffChanges,
    });
    saveCharacterVariableStore(store);
  }

  function syncVariablesOnVariantSwitch(
    characterId: string,
    scope: VariableConversationScope,
    messageId: string,
    nextVariantIndex: number,
    allMessages: ChatMessage[]
  ) {
    const char = characters.value.find((c) => c.id === characterId);
    const defs = char?.variables ?? [];
    if (defs.length === 0) return;
    let store = ensureCharacterVarStore(characterId);
    const snap = store.snapshots[messageId];
    if (!snap || !(store.syncChannels || snap.scope === scope)) return;

    const msgIdx = allMessages.findIndex((m) => m.id === messageId);
    if (msgIdx < 0) return;
    const hasLaterSnap = allMessages.slice(msgIdx + 1).some((m) => {
      const s = store.snapshots[m.id];
      return Boolean(s) && (store.syncChannels || s.scope === scope);
    });
    if (hasLaterSnap) return;

    const targetAfter = snap.afterByVariant[nextVariantIndex];
    if (!targetAfter) return;
    const curValues = resolveVariableValues(defs, readVarValuesForScope(store, scope));
    const resolvedTarget = resolveVariableValues(defs, targetAfter);
    const diffChanges = buildDiffChanges(defs, curValues, resolvedTarget, '切换回复版本同步');
    store = writeVarValuesForScope(store, scope, resolvedTarget);
    store = appendVarAuditLog(store, {
      scope,
      source: 'variant',
      changes: diffChanges,
    });
    saveCharacterVariableStore(store);
  }

  function getMessagesByTarget(target: ChatTarget): ChatMessage[] {
    if (target.type === 'single') {
      return singleChats.value[target.characterId] ?? [];
    }
    if (target.type === 'story') {
      return storyChats.value[target.characterId] ?? [];
    }
    return groupChats.value.find((g) => g.id === target.groupId)?.messages ?? [];
  }

  function setMessagesByTarget(target: ChatTarget, nextMessages: ChatMessage[]) {
    if (target.type === 'single') {
      singleChats.value = {
        ...singleChats.value,
        [target.characterId]: nextMessages,
      };
      return;
    }
    if (target.type === 'story') {
      storyChats.value = {
        ...storyChats.value,
        [target.characterId]: nextMessages,
      };
      return;
    }
    const group = groupChats.value.find((g) => g.id === target.groupId);
    if (!group) return;
    group.messages = nextMessages;
    group.updatedAt = Date.now();
  }

  function appendSingleRichMessage(characterId: string, input: RichMessageInput): ChatMessage {
    const msg = buildChatMessage(input);
    const existing = singleChats.value[characterId] ?? [];
    singleChats.value = {
      ...singleChats.value,
      [characterId]: [...existing, msg],
    };
    lastChatActivityRealAtByChar.value = {
      ...lastChatActivityRealAtByChar.value,
      [characterId]: Date.now(),
    };
    if (input.senderRole === 'user') {
      proactiveConsecutiveByChar.value = {
        ...proactiveConsecutiveByChar.value,
        [characterId]: 0,
      };
      if (proactiveUnreadByChar.value[characterId]) {
        const nextUnread = { ...proactiveUnreadByChar.value };
        delete nextUnread[characterId];
        proactiveUnreadByChar.value = nextUnread;
      }
    }
    const boostText = input.transferNote || input.stickerName || input.content;
    if (boostText) {
      boostMatchingMemoriesForCharacter(characterId, boostText);
    }
    void summarizeSingleChatForCharacter(characterId, { force: false });
    return msg;
  }

  function setActiveSingleChatRoomId(characterId: string | null) {
    activeSingleChatRoomId.value = characterId;
    if (characterId && proactiveUnreadByChar.value[characterId]) {
      const next = { ...proactiveUnreadByChar.value };
      delete next[characterId];
      proactiveUnreadByChar.value = next;
    }
  }

  function requestOpenSingleChat(characterId: string, prefillText?: string) {
    if (typeof prefillText === 'string' && prefillText.trim()) {
      pendingSingleChatPrefill.value = {
        ...pendingSingleChatPrefill.value,
        [characterId]: prefillText.trim(),
      };
    }
    pendingOpenSingleChatId.value = characterId;
  }

  function consumePendingOpenSingleChat(): string | null {
    const next = pendingOpenSingleChatId.value;
    pendingOpenSingleChatId.value = null;
    return next;
  }

  function consumePendingSingleChatPrefill(characterId: string): string {
    const text = pendingSingleChatPrefill.value[characterId] ?? '';
    if (text) {
      const next = { ...pendingSingleChatPrefill.value };
      delete next[characterId];
      pendingSingleChatPrefill.value = next;
    }
    return text;
  }

  function recordProactiveDelivery(characterId: string, options?: { markUnread?: boolean }) {
    const now = Date.now();
    lastProactiveGlobalAt.value = now;
    lastChatActivityRealAtByChar.value = {
      ...lastChatActivityRealAtByChar.value,
      [characterId]: now,
    };
    proactiveConsecutiveByChar.value = {
      ...proactiveConsecutiveByChar.value,
      [characterId]: (proactiveConsecutiveByChar.value[characterId] ?? 0) + 1,
    };
    if (options?.markUnread) {
      proactiveUnreadByChar.value = {
        ...proactiveUnreadByChar.value,
        [characterId]: (proactiveUnreadByChar.value[characterId] ?? 0) + 1,
      };
    }
  }

  function clearProactiveUnread(characterId: string) {
    if (!proactiveUnreadByChar.value[characterId]) return;
    const next = { ...proactiveUnreadByChar.value };
    delete next[characterId];
    proactiveUnreadByChar.value = next;
  }

  function appendSingleMessage(characterId: string, content: string) {
    const trimmed = content.trim();
    if (!trimmed) return;
    appendSingleRichMessage(characterId, {
      senderRole: 'user',
      senderName: '我',
      messageType: 'text',
      content: trimmed,
    });
  }

  function getCharacterStoryTheme(characterId: string): StoryUiThemeId {
    return storyThemeByChar.value[characterId] ?? getDefaultThemeForCharacter(characterId);
  }

  function setCharacterStoryTheme(characterId: string, themeId: StoryUiThemeId) {
    storyThemeByChar.value = {
      ...storyThemeByChar.value,
      [characterId]: themeId,
    };
  }

  function getStoryRoomSettings(characterId: string): StoryRoomSettings {
    const saved = storyRoomSettingsByChar.value[characterId];
    return {
      ...DEFAULT_STORY_ROOM_SETTINGS,
      ...(saved ?? {}),
    };
  }

  function updateStoryRoomSettings(
    characterId: string,
    patch: Partial<StoryRoomSettings>
  ) {
    const prev = getStoryRoomSettings(characterId);
    storyRoomSettingsByChar.value = {
      ...storyRoomSettingsByChar.value,
      [characterId]: {
        ...prev,
        ...patch,
      },
    };
  }

  function appendStoryMessage(
    characterId: string,
    input: {
      senderRole: 'user' | 'character';
      senderId?: string;
      senderName: string;
      content: string;
    }
  ): ChatMessage {
    const msg = buildChatMessage({
      senderRole: input.senderRole,
      senderId: input.senderId,
      senderName: input.senderName,
      messageType: 'text',
      content: input.content,
    });
    const existing = storyChats.value[characterId] ?? [];
    storyChats.value = {
      ...storyChats.value,
      [characterId]: [...existing, msg],
    };
    if (input.content.trim()) {
      boostMatchingMemoriesForCharacter(characterId, input.content);
    }
    void summarizeStoryChatForCharacter(characterId, { force: false });
    return msg;
  }

  function updateStoryMessage(characterId: string, messageId: string, content: string) {
    updateChatMessage({ type: 'story', characterId }, messageId, { content });
  }

  function updateStoryMessageTranslation(
    characterId: string,
    messageId: string,
    translatedContent?: string
  ) {
    updateChatMessage({ type: 'story', characterId }, messageId, { translatedContent });
  }

  function deleteStoryMessage(characterId: string, messageId: string) {
    deleteChatMessage({ type: 'story', characterId }, messageId);
  }

  function recallStoryMessageFrom(characterId: string, messageId: string) {
    recallChatMessageFrom({ type: 'story', characterId }, messageId);
  }

  function addStoryRegeneratedVariant(
    characterId: string,
    messageId: string,
    content: string
  ) {
    addMessageRegeneratedVariant({ type: 'story', characterId }, messageId, {
      messageType: 'text',
      content,
      createdAt: Date.now(),
    });
  }

  function switchStoryVariant(characterId: string, messageId: string, delta: -1 | 1) {
    switchMessageVariant({ type: 'story', characterId }, messageId, delta);
  }

  function createGroupChat(name: string, memberIds: string[]): GroupChat {
    const group: GroupChat = {
      id: createId('group'),
      name: name.trim() || '新建群聊',
      memberIds,
      messages: [],
      updatedAt: Date.now(),
    };
    groupChats.value.unshift(group);
    return group;
  }

  function deleteGroupChat(groupId: string) {
    groupChats.value = groupChats.value.filter((item) => item.id !== groupId);
    if (maskByGroup.value[groupId]) {
      const next = { ...maskByGroup.value };
      delete next[groupId];
      maskByGroup.value = next;
      syncMaskBoundRoomIds();
    }
  }

  function appendGroupRichMessage(groupId: string, input: RichMessageInput): ChatMessage | null {
    const target = groupChats.value.find((item) => item.id === groupId);
    if (!target) return null;
    const msg = buildChatMessage(input);
    target.messages.push(msg);
    target.updatedAt = Date.now();
    const boostText = input.transferNote || input.stickerName || input.content;
    if (boostText) {
      for (const memberId of target.memberIds) {
        boostMatchingMemoriesForCharacter(memberId, boostText);
      }
    }
    void summarizeGroupChatForMembers(groupId, { force: false });
    return msg;
  }

  function appendGroupMessage(groupId: string, content: string) {
    const trimmed = content.trim();
    if (!trimmed) return;
    appendGroupRichMessage(groupId, {
      senderRole: 'user',
      senderName: '我',
      messageType: 'text',
      content: trimmed,
    });
  }

  function updateChatMessage(
    target: ChatTarget,
    messageId: string,
    patch: Partial<Pick<ChatMessage, 'content' | 'voiceDuration' | 'transferAmount' | 'transferNote' | 'transferStatus' | 'translatedContent'>>
  ) {
    const list = getMessagesByTarget(target);
    const next = list.map((msg) => {
      if (msg.id !== messageId) return msg;
      const updated: ChatMessage = { ...msg, ...patch };
      if (updated.variants && updated.variants.length > 0) {
        const idx = updated.activeVariantIndex ?? 0;
        updated.variants = updated.variants.map((v, i) =>
          i === idx ? extractVariantFromMessage(updated) : v
        );
      }
      return updated;
    });
    setMessagesByTarget(target, next);
  }

  function deleteChatMessage(target: ChatTarget, messageId: string) {
    const list = getMessagesByTarget(target);
    const removed = list.filter((msg) => msg.id === messageId);
    const remaining = list.filter((msg) => msg.id !== messageId);
    setMessagesByTarget(target, remaining);
    if (target.type === 'single' || target.type === 'story') {
      revertVariablesForMessages(
        target.characterId,
        target.type === 'story' ? 'story' : 'chat',
        removed,
        remaining,
        'delete'
      );
    }
  }

  // 撤回：消除此条消息及其之后的所有聊天消息
  function recallChatMessageFrom(target: ChatTarget, messageId: string) {
    const list = getMessagesByTarget(target);
    const idx = list.findIndex((msg) => msg.id === messageId);
    if (idx < 0) return;
    const remaining = list.slice(0, idx);
    const removed = list.slice(idx);
    setMessagesByTarget(target, remaining);
    if (target.type === 'single' || target.type === 'story') {
      revertVariablesForMessages(
        target.characterId,
        target.type === 'story' ? 'story' : 'chat',
        removed,
        remaining,
        'recall'
      );
    }
  }

  // 重新生成：保留旧版本并追加新版本，默认切到最新版本
  function addMessageRegeneratedVariant(
    target: ChatTarget,
    messageId: string,
    newVariant: ChatMessageVariant
  ) {
    const list = getMessagesByTarget(target);
    const next = list.map((msg) => {
      if (msg.id !== messageId) return msg;
      const existingVariants =
        msg.variants && msg.variants.length > 0
          ? [...msg.variants]
          : [extractVariantFromMessage(msg)];
      existingVariants.push(newVariant);
      const nextIndex = existingVariants.length - 1;
      return {
        ...applyVariantToMessage(msg, newVariant),
        variants: existingVariants,
        activeVariantIndex: nextIndex,
      };
    });
    setMessagesByTarget(target, next);
  }

  function switchMessageVariant(target: ChatTarget, messageId: string, delta: -1 | 1) {
    const list = getMessagesByTarget(target);
    let switchedNextIndex: number | null = null;
    const next = list.map((msg) => {
      if (msg.id !== messageId || !msg.variants || msg.variants.length <= 1) return msg;
      const cur = msg.activeVariantIndex ?? 0;
      const len = msg.variants.length;
      const nextIndex = (cur + delta + len) % len;
      switchedNextIndex = nextIndex;
      const chosen = msg.variants[nextIndex];
      return {
        ...applyVariantToMessage(msg, chosen),
        variants: msg.variants,
        activeVariantIndex: nextIndex,
      };
    });
    setMessagesByTarget(target, next);
    if (switchedNextIndex !== null && (target.type === 'single' || target.type === 'story')) {
      syncVariablesOnVariantSwitch(
        target.characterId,
        target.type === 'story' ? 'story' : 'chat',
        messageId,
        switchedNextIndex,
        next
      );
    }
  }

  function addSticker(name: string, url: string) {
    const trimmedUrl = url.trim();
    if (!trimmedUrl) return;
    stickers.value.unshift({
      id: createId('stk'),
      name: name.trim() || '自定义表情',
      url: trimmedUrl,
      isBuiltin: false,
    });
  }

  function deleteSticker(stickerId: string) {
    stickers.value = stickers.value.filter((s) => s.id !== stickerId);
  }

  function upsertPermanentMemory(
    characterId: string,
    archiveId: string,
    memory: PermanentMemory
  ) {
    const list = memoryArchives.value[characterId] ?? [];
    const archive = list.find((a) => a.id === archiveId);
    if (!archive) return;
    const idx = archive.permanentMemories.findIndex((p) => p.id === memory.id);
    const nextPerm =
      idx >= 0
        ? archive.permanentMemories.map((p, i) => (i === idx ? memory : p))
        : [memory, ...archive.permanentMemories];
    saveArchive({
      ...archive,
      permanentMemories: nextPerm,
    });
  }

  function deletePermanentMemory(
    characterId: string,
    archiveId: string,
    memoryId: string
  ) {
    const list = memoryArchives.value[characterId] ?? [];
    const archive = list.find((a) => a.id === archiveId);
    if (!archive) return;
    saveArchive({
      ...archive,
      permanentMemories: archive.permanentMemories.filter((p) => p.id !== memoryId),
    });
  }

  function upsertIndexedMemory(
    characterId: string,
    archiveId: string,
    memory: IndexedMemory
  ) {
    const list = memoryArchives.value[characterId] ?? [];
    const archive = list.find((a) => a.id === archiveId);
    if (!archive) return;
    const idx = archive.indexedMemories.findIndex((m) => m.id === memory.id);
    const nextIndexed =
      idx >= 0
        ? archive.indexedMemories.map((m, i) => (i === idx ? memory : m))
        : [memory, ...archive.indexedMemories];
    saveArchive({
      ...archive,
      indexedMemories: nextIndexed,
    });
  }

  function deleteIndexedMemory(
    characterId: string,
    archiveId: string,
    memoryId: string
  ) {
    const list = memoryArchives.value[characterId] ?? [];
    const archive = list.find((a) => a.id === archiveId);
    if (!archive) return;
    saveArchive({
      ...archive,
      indexedMemories: archive.indexedMemories.filter((m) => m.id !== memoryId),
    });
  }

  function upsertShortTermMemory(
    characterId: string,
    archiveId: string,
    memory: ShortTermMemory
  ) {
    const list = memoryArchives.value[characterId] ?? [];
    const archive = list.find((a) => a.id === archiveId);
    if (!archive) return;
    const idx = archive.shortTermMemories.findIndex((s) => s.id === memory.id);
    const nextShort =
      idx >= 0
        ? archive.shortTermMemories.map((s, i) => (i === idx ? memory : s))
        : [memory, ...archive.shortTermMemories];
    saveArchive({
      ...archive,
      shortTermMemories: nextShort,
    });
  }

  function deleteShortTermMemory(
    characterId: string,
    archiveId: string,
    shortTermId: string
  ) {
    const list = memoryArchives.value[characterId] ?? [];
    const archive = list.find((a) => a.id === archiveId);
    if (!archive) return;
    saveArchive({
      ...archive,
      shortTermMemories: archive.shortTermMemories.filter((s) => s.id !== shortTermId),
      indexedMemories: archive.indexedMemories.map((m) => ({
        ...m,
        shortTermIds: m.shortTermIds.filter((id) => id !== shortTermId),
      })),
    });
  }

  function hasCharacterInteracted(characterId: string): boolean {
    if ((singleChats.value[characterId]?.length ?? 0) > 0) return true;
    if ((storyChats.value[characterId]?.length ?? 0) > 0) return true;
    const inGroupWithMsgs = groupChats.value.some(
      (g) => g.memberIds.includes(characterId) && g.messages.length > 0
    );
    if (inGroupWithMsgs) return true;
    const archives = memoryArchives.value[characterId] ?? [];
    return archives.some(
      (a) =>
        a.shortTermMemories.length > 0 ||
        a.indexedMemories.length > 0 ||
        a.permanentMemories.length > 0
    );
  }

  function saveChatApiProfile(
    profile: ChatApiProfile,
    options?: { activate?: boolean }
  ) {
    const idx = chatApiProfiles.value.findIndex((p) => p.id === profile.id);
    const updated: ChatApiProfile = {
      ...profile,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      chatApiProfiles.value[idx] = updated;
    } else {
      chatApiProfiles.value.unshift(updated);
      if (options?.activate !== false) {
        activeChatApiId.value = updated.id;
      }
    }
  }

  function deleteChatApiProfile(profileId: string) {
    if (chatApiProfiles.value.length <= 1) return;
    chatApiProfiles.value = chatApiProfiles.value.filter((p) => p.id !== profileId);
    if (activeChatApiId.value === profileId) {
      activeChatApiId.value = chatApiProfiles.value[0]?.id || '';
    }
  }

  function setActiveChatApi(profileId: string) {
    activeChatApiId.value = profileId;
  }

  function savePreset(
    preset: ChatPreset,
    options?: { activate?: boolean }
  ) {
    const resolvedMode: PresetMode = preset.mode === 'story' ? 'story' : 'chat';
    const idx = presets.value.findIndex((p) => p.id === preset.id);
    const updated: ChatPreset = {
      ...preset,
      mode: resolvedMode,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      presets.value[idx] = updated;
    } else {
      presets.value.unshift(updated);
      if (options?.activate !== false) {
        if (resolvedMode === 'story') {
          activeStoryPresetId.value = updated.id;
        } else {
          activePresetId.value = updated.id;
        }
      }
    }
  }

  function deletePreset(presetId: string) {
    const target = presets.value.find((p) => p.id === presetId);
    if (!target) return;
    const mode: PresetMode = target.mode === 'story' ? 'story' : 'chat';
    const sameModeList = presets.value.filter((p) => (p.mode ?? 'chat') === mode);
    if (sameModeList.length <= 1) return;

    presets.value = presets.value.filter((p) => p.id !== presetId);
    const remainingSameMode = presets.value.filter((p) => (p.mode ?? 'chat') === mode);
    if (mode === 'story') {
      if (activeStoryPresetId.value === presetId) {
        activeStoryPresetId.value = remainingSameMode[0]?.id || '';
      }
    } else if (activePresetId.value === presetId) {
      activePresetId.value = remainingSameMode[0]?.id || '';
    }
  }

  function setActivePreset(presetId: string, mode?: PresetMode) {
    const target = presets.value.find((p) => p.id === presetId);
    const resolvedMode: PresetMode =
      mode ?? (target?.mode === 'story' ? 'story' : 'chat');
    if (resolvedMode === 'story') {
      activeStoryPresetId.value = presetId;
    } else {
      activePresetId.value = presetId;
    }
  }

  // ==========================================
  // 主题美化（全局外部 / 聊天室按角色 / 小组件 / 桌面分屏布局）
  // ==========================================
  function saveGlobalTheme(theme: GlobalThemePreset) {
    const idx = globalThemes.value.findIndex((t) => t.id === theme.id);
    const updated: GlobalThemePreset = {
      ...theme,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      globalThemes.value[idx] = updated;
    } else {
      globalThemes.value.unshift(updated);
      activeGlobalThemeId.value = updated.id;
    }
  }

  function deleteGlobalTheme(themeId: string) {
    if (globalThemes.value.length <= 1) return;
    globalThemes.value = globalThemes.value.filter((t) => t.id !== themeId);
    if (activeGlobalThemeId.value === themeId) {
      activeGlobalThemeId.value = globalThemes.value[0]?.id || DEFAULT_GLOBAL_THEME_ID;
    }
  }

  function setActiveGlobalTheme(themeId: string) {
    activeGlobalThemeId.value = themeId;
  }

  function setCustomAppIcon(appId: HomeAppId, iconUrl: string) {
    const trimmed = iconUrl.trim();
    if (!trimmed) {
      resetCustomAppIcon(appId);
      return;
    }
    customAppIcons.value = {
      ...customAppIcons.value,
      [appId]: trimmed,
    };
  }

  function resetCustomAppIcon(appId: HomeAppId) {
    if (!customAppIcons.value[appId]) return;
    const next = { ...customAppIcons.value };
    delete next[appId];
    customAppIcons.value = next;
  }

  function updateMistSplashSettings(patch: Partial<MistSplashSettings>) {
    mistSplashSettings.value = normalizeMistSplashSettings({
      ...mistSplashSettings.value,
      ...patch,
    });
  }

  function resetMistSplashSettings() {
    mistSplashSettings.value = {
      ...DEFAULT_MIST_SPLASH_SETTINGS,
      quotes: [...DEFAULT_MIST_SPLASH_SETTINGS.quotes],
    };
  }

  function saveChatTheme(theme: ChatThemePreset) {
    const idx = chatThemes.value.findIndex((t) => t.id === theme.id);
    const updated: ChatThemePreset = {
      ...theme,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      chatThemes.value[idx] = updated;
    } else {
      chatThemes.value.unshift(updated);
    }
  }

  function deleteChatTheme(themeId: string) {
    if (chatThemes.value.length <= 1) return;
    chatThemes.value = chatThemes.value.filter((t) => t.id !== themeId);
    const fallbackId = chatThemes.value[0]?.id || DEFAULT_CHAT_THEME_ID;
    const nextMap = { ...chatThemeByChar.value };
    for (const [charId, assigned] of Object.entries(nextMap)) {
      if (assigned === themeId) {
        nextMap[charId] = fallbackId;
      }
    }
    chatThemeByChar.value = nextMap;
  }

  function getCharacterChatThemeId(characterId: string): string {
    const assigned = chatThemeByChar.value[characterId];
    if (assigned && chatThemes.value.some((t) => t.id === assigned)) {
      return assigned;
    }
    return chatThemes.value[0]?.id || DEFAULT_CHAT_THEME_ID;
  }

  function getCharacterChatTheme(characterId: string): ChatThemePreset {
    const id = getCharacterChatThemeId(characterId);
    return (
      chatThemes.value.find((t) => t.id === id) ??
      chatThemes.value[0] ??
      createDefaultChatTheme()
    );
  }

  function setCharacterChatTheme(characterId: string, themeId: string) {
    chatThemeByChar.value = {
      ...chatThemeByChar.value,
      [characterId]: themeId,
    };
  }

  function getRoomChatThemeId(roomKey: string): string {
    return getCharacterChatThemeId(roomKey);
  }

  function getRoomChatTheme(roomKey: string): ChatThemePreset {
    return getCharacterChatTheme(roomKey);
  }

  function setRoomChatTheme(roomKey: string, themeId: string) {
    setCharacterChatTheme(roomKey, themeId);
  }

  function saveStoryBeautifyPreset(preset: StoryBeautifyPreset) {
    const idx = storyBeautifyPresets.value.findIndex((t) => t.id === preset.id);
    const updated: StoryBeautifyPreset = {
      ...preset,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      storyBeautifyPresets.value[idx] = updated;
    } else {
      storyBeautifyPresets.value.unshift(updated);
    }
  }

  function deleteStoryBeautifyPreset(presetId: string) {
    if (presetId === DEFAULT_STORY_BEAUTIFY_ID) return;
    storyBeautifyPresets.value = storyBeautifyPresets.value.filter((t) => t.id !== presetId);
    if (activeGlobalStoryBeautifyId.value === presetId) {
      activeGlobalStoryBeautifyId.value = DEFAULT_STORY_BEAUTIFY_ID;
    }
    const nextMap = { ...storyBeautifyByChar.value };
    for (const [charId, assigned] of Object.entries(nextMap)) {
      if (assigned === presetId) {
        delete nextMap[charId];
      }
    }
    storyBeautifyByChar.value = nextMap;
  }

  function setGlobalStoryBeautify(presetId: string) {
    activeGlobalStoryBeautifyId.value = presetId || DEFAULT_STORY_BEAUTIFY_ID;
  }

  function getCharacterStoryBeautifyId(characterId: string): string {
    return storyBeautifyByChar.value[characterId] ?? '';
  }

  function setCharacterStoryBeautify(characterId: string, presetId: string) {
    const next = { ...storyBeautifyByChar.value };
    if (!presetId) {
      delete next[characterId];
    } else {
      next[characterId] = presetId;
    }
    storyBeautifyByChar.value = next;
  }

  function resolveEffectiveStoryBeautifyPreset(characterId: string): StoryBeautifyPreset | null {
    const overrideId = storyBeautifyByChar.value[characterId];
    if (overrideId === '__none__') return null;
    if (overrideId) {
      const found = storyBeautifyPresets.value.find((t) => t.id === overrideId);
      if (found) return found;
    }
    const globalId = activeGlobalStoryBeautifyId.value;
    if (!globalId || globalId === DEFAULT_STORY_BEAUTIFY_ID) return null;
    return storyBeautifyPresets.value.find((t) => t.id === globalId) ?? null;
  }

  function saveSimulatorTheme(theme: SimulatorThemePreset) {
    const idx = simulatorThemes.value.findIndex((t) => t.id === theme.id);
    const updated: SimulatorThemePreset = {
      ...theme,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      simulatorThemes.value[idx] = updated;
    } else {
      simulatorThemes.value.unshift(updated);
    }
  }

  function deleteSimulatorTheme(themeId: string) {
    if (themeId === DEFAULT_SIMULATOR_THEME_ID) return;
    simulatorThemes.value = simulatorThemes.value.filter((t) => t.id !== themeId);
    if (activeGlobalSimulatorThemeId.value === themeId) {
      activeGlobalSimulatorThemeId.value = DEFAULT_SIMULATOR_THEME_ID;
    }
    const nextMap = { ...simulatorThemeByWorld.value };
    for (const [worldId, assigned] of Object.entries(nextMap)) {
      if (assigned === themeId) {
        delete nextMap[worldId];
      }
    }
    simulatorThemeByWorld.value = nextMap;
  }

  function setGlobalSimulatorTheme(themeId: string) {
    activeGlobalSimulatorThemeId.value = themeId || DEFAULT_SIMULATOR_THEME_ID;
  }

  function getSimulatorWorldThemeId(worldId: string): string {
    return simulatorThemeByWorld.value[worldId] ?? '';
  }

  function setSimulatorWorldTheme(worldId: string, themeId: string) {
    const next = { ...simulatorThemeByWorld.value };
    if (!themeId) {
      delete next[worldId];
    } else {
      next[worldId] = themeId;
    }
    simulatorThemeByWorld.value = next;
  }

  function resolveEffectiveSimulatorTheme(worldId: string): SimulatorThemePreset | null {
    const overrideId = simulatorThemeByWorld.value[worldId];
    if (overrideId === '__none__') return null;
    if (overrideId) {
      const found = simulatorThemes.value.find((t) => t.id === overrideId);
      if (found) return found;
    }
    const globalId = activeGlobalSimulatorThemeId.value;
    if (!globalId || globalId === DEFAULT_SIMULATOR_THEME_ID) return null;
    return simulatorThemes.value.find((t) => t.id === globalId) ?? null;
  }

  function appendSpiritMessage(msg: SpiritChatMessage) {
    spiritMessages.value = [...spiritMessages.value, msg];
  }

  function updateSpiritMessage(messageId: string, patch: Partial<SpiritChatMessage>) {
    spiritMessages.value = spiritMessages.value.map((m) =>
      m.id === messageId ? { ...m, ...patch } : m
    );
  }

  function clearSpiritMessages() {
    spiritMessages.value = [];
  }

  function saveCustomWidget(widget: CustomWidgetTemplate) {
    const span = parseWidgetSpan(widget);
    const idx = customWidgets.value.findIndex((w) => w.id === widget.id);
    const updated: CustomWidgetTemplate = {
      ...widget,
      size: `${span.w}x${span.h}`,
      spanCols: span.w,
      spanRows: span.h,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      customWidgets.value[idx] = updated;
    } else {
      customWidgets.value.unshift(updated);
    }
    desktopPages.value = normalizeDesktopPages(desktopPages.value);
  }

  function deleteCustomWidget(widgetId: string) {
    customWidgets.value = customWidgets.value.filter((w) => w.id !== widgetId);
    desktopPages.value = desktopPages.value.map((p) => ({
      ...p,
      items: p.items.filter(
        (item) => !(item.kind === 'widget' && item.widgetId === widgetId)
      ),
    }));
  }

  function getDesktopItemCellCost(item: DesktopItemRef): number {
    const span = getDesktopItemSpan(item);
    return span.w * span.h;
  }

  function getDesktopPageUsedCells(page: DesktopPage): number {
    return page.items.reduce((sum, item) => sum + getDesktopItemCellCost(item), 0);
  }

  function addDesktopPage(): number {
    desktopPages.value.push({
      id: createId('page'),
      items: [],
    });
    return desktopPages.value.length - 1;
  }

  function removeEmptyDesktopPage(pageIndex: number): boolean {
    if (desktopPages.value.length <= 1) return false;
    const page = desktopPages.value[pageIndex];
    if (!page || page.items.length > 0) return false;
    desktopPages.value.splice(pageIndex, 1);
    return true;
  }

  function addWidgetToDesktop(widgetId: string, preferredPageIndex = 0): number {
    const tpl = customWidgets.value.find((w) => w.id === widgetId);
    const { w, h } = parseWidgetSpan(tpl);
    const instance: DesktopItemRef = {
      instanceId: createId('winst'),
      kind: 'widget',
      widgetId,
    };

    const startIdx = Math.max(0, Math.min(preferredPageIndex, desktopPages.value.length - 1));
    for (let i = startIdx; i < desktopPages.value.length; i += 1) {
      const slot = findAvailableSlot(desktopPages.value[i].items, w, h);
      if (slot) {
        desktopPages.value[i].items.push({ ...instance, col: slot.col, row: slot.row });
        return i;
      }
    }
    for (let i = 0; i < startIdx; i += 1) {
      const slot = findAvailableSlot(desktopPages.value[i].items, w, h);
      if (slot) {
        desktopPages.value[i].items.push({ ...instance, col: slot.col, row: slot.row });
        return i;
      }
    }

    const newPageIdx = addDesktopPage();
    desktopPages.value[newPageIdx].items.push({ ...instance, col: 0, row: 0 });
    return newPageIdx;
  }

  function removeDesktopWidgetInstance(pageIndex: number, instanceId: string) {
    const page = desktopPages.value[pageIndex];
    if (!page) return;
    page.items = page.items.filter(
      (item) => !(item.kind === 'widget' && item.instanceId === instanceId)
    );
  }

  function placeDesktopItemAtCell(
    pageIndex: number,
    instanceId: string,
    targetCol: number,
    targetRow: number
  ): boolean {
    const page = desktopPages.value[pageIndex];
    if (!page) return false;
    const item = page.items.find((i) => i.instanceId === instanceId);
    if (!item) return false;

    const span = getDesktopItemSpan(item);
    const clampedCol = Math.max(0, Math.min(DESKTOP_COLS - span.w, Math.round(targetCol)));
    const clampedRow = Math.max(0, Math.min(DESKTOP_ROWS - span.h, Math.round(targetRow)));

    if (item.col === clampedCol && item.row === clampedRow) {
      return true;
    }

    const targetRect: GridRect = {
      col: clampedCol,
      row: clampedRow,
      w: span.w,
      h: span.h,
    };

    const displaced: DesktopItemRef[] = [];
    const fixedOccupied: GridRect[] = [targetRect];

    for (const other of page.items) {
      if (other.instanceId === item.instanceId) continue;
      const otherSpan = getDesktopItemSpan(other);
      const otherRect: GridRect = {
        col: other.col ?? 0,
        row: other.row ?? 0,
        w: otherSpan.w,
        h: otherSpan.h,
      };
      if (rectsOverlap(targetRect, otherRect)) {
        displaced.push(other);
      } else {
        fixedOccupied.push(otherRect);
      }
    }

    if (displaced.length === 0) {
      item.col = clampedCol;
      item.row = clampedRow;
      return true;
    }

    // Relocate displaced items, preferring the vacated origin first (clean 1:1 swap)
    const workingOccupied = [...fixedOccupied];
    const newCoords = new Map<string, { col: number; row: number }>();
    newCoords.set(item.instanceId, { col: clampedCol, row: clampedRow });

    const prefOriginCol = item.col ?? 0;
    const prefOriginRow = item.row ?? 0;

    for (const d of displaced) {
      const dSpan = getDesktopItemSpan(d);
      const slot =
        findAvailableSlot([], dSpan.w, dSpan.h, {
          extraOccupied: workingOccupied,
          preferredCol: prefOriginCol,
          preferredRow: prefOriginRow,
        }) ??
        findAvailableSlot([], dSpan.w, dSpan.h, {
          extraOccupied: workingOccupied,
        });

      if (!slot) {
        return false;
      }

      workingOccupied.push({
        col: slot.col,
        row: slot.row,
        w: dSpan.w,
        h: dSpan.h,
      });
      newCoords.set(d.instanceId, slot);
    }

    for (const pageItem of page.items) {
      const next = newCoords.get(pageItem.instanceId);
      if (next) {
        pageItem.col = next.col;
        pageItem.row = next.row;
      }
    }
    return true;
  }

  function stepDesktopItem(
    pageIndex: number,
    instanceId: string,
    delta: -1 | 1
  ): boolean {
    const page = desktopPages.value[pageIndex];
    if (!page) return false;
    const item = page.items.find((i) => i.instanceId === instanceId);
    if (!item) return false;
    const span = getDesktopItemSpan(item);
    const curCol = item.col ?? 0;
    const curRow = item.row ?? 0;
    const startIdx = curRow * DESKTOP_COLS + curCol;

    for (
      let nextIdx = startIdx + delta;
      nextIdx >= 0 && nextIdx < DESKTOP_PAGE_CAPACITY;
      nextIdx += delta
    ) {
      const rawRow = Math.floor(nextIdx / DESKTOP_COLS);
      const rawCol = nextIdx % DESKTOP_COLS;
      if (rawCol + span.w > DESKTOP_COLS || rawRow + span.h > DESKTOP_ROWS) {
        continue;
      }
      if (placeDesktopItemAtCell(pageIndex, instanceId, rawCol, rawRow)) {
        return true;
      }
    }
    return false;
  }

  function moveDesktopItemWithinPage(
    pageIndex: number,
    fromIdx: number,
    toIdx: number
  ) {
    const page = desktopPages.value[pageIndex];
    if (!page) return;
    if (
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= page.items.length ||
      toIdx >= page.items.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    const source = page.items[fromIdx];
    const target = page.items[toIdx];
    if (!source || !target) return;
    placeDesktopItemAtCell(pageIndex, source.instanceId, target.col ?? 0, target.row ?? 0);
  }

  function moveDesktopItemToPage(
    fromPageIndex: number,
    instanceId: string,
    targetPageIndex: number
  ): number {
    const fromPage = desktopPages.value[fromPageIndex];
    if (!fromPage) return fromPageIndex;
    const itemIdx = fromPage.items.findIndex((i) => i.instanceId === instanceId);
    if (itemIdx < 0) return fromPageIndex;
    const item = fromPage.items[itemIdx];
    const span = getDesktopItemSpan(item);

    let resolvedTargetIdx = targetPageIndex;
    if (resolvedTargetIdx >= desktopPages.value.length) {
      resolvedTargetIdx = addDesktopPage();
    }
    if (resolvedTargetIdx < 0) return fromPageIndex;
    if (resolvedTargetIdx === fromPageIndex) return fromPageIndex;

    const targetPage = desktopPages.value[resolvedTargetIdx];
    const directSlot = findAvailableSlot(targetPage.items, span.w, span.h, {
      preferredCol: item.col,
      preferredRow: item.row,
    });
    if (directSlot) {
      fromPage.items.splice(itemIdx, 1);
      targetPage.items.push({ ...item, col: directSlot.col, row: directSlot.row });
      return resolvedTargetIdx;
    }

    for (let i = resolvedTargetIdx + 1; i < desktopPages.value.length; i += 1) {
      const slot = findAvailableSlot(desktopPages.value[i].items, span.w, span.h);
      if (slot) {
        fromPage.items.splice(itemIdx, 1);
        desktopPages.value[i].items.push({ ...item, col: slot.col, row: slot.row });
        return i;
      }
    }

    const overflowIdx = addDesktopPage();
    fromPage.items.splice(itemIdx, 1);
    desktopPages.value[overflowIdx].items.push({ ...item, col: 0, row: 0 });
    return overflowIdx;
  }

  // ==========================================
  // 时间管理（现实时间 / 虚拟时间互斥开关）
  // ==========================================
  function setTimeMode(mode: TimeMode) {
    if (mode === 'virtual') {
      const now = Date.now();
      timeSettings.value = {
        mode: 'virtual',
        virtualBaseTimestamp: timeSettings.value.virtualBaseTimestamp || now,
        virtualAnchorRealTimestamp:
          timeSettings.value.mode === 'virtual'
            ? timeSettings.value.virtualAnchorRealTimestamp
            : now,
      };
    } else {
      timeSettings.value = {
        ...timeSettings.value,
        mode: 'real',
      };
    }
  }

  function toggleExclusiveTimeSwitch(targetMode: TimeMode) {
    if (timeSettings.value.mode === targetMode) {
      // Elastic mutually-exclusive toggle: turning off current activates the other
      setTimeMode(targetMode === 'real' ? 'virtual' : 'real');
    } else {
      setTimeMode(targetMode);
    }
  }

  function setVirtualDateTime(targetTimestamp: number) {
    const now = Date.now();
    timeSettings.value = {
      mode: 'virtual',
      virtualBaseTimestamp: targetTimestamp,
      virtualAnchorRealTimestamp: now,
    };
  }

  function advanceVirtualTime(minutes: number): boolean {
    if (timeSettings.value.mode !== 'virtual' || !Number.isFinite(minutes) || minutes <= 0) {
      return false;
    }
    const realNow = Date.now();
    const currentEffectiveMs = getEffectiveNow(timeSettings.value, realNow).getTime();
    timeSettings.value = {
      mode: 'virtual',
      virtualBaseTimestamp: currentEffectiveMs + Math.round(minutes * 60 * 1000),
      virtualAnchorRealTimestamp: realNow,
    };
    return true;
  }

  function advanceVirtualTimeToNextMorning(): boolean {
    if (timeSettings.value.mode !== 'virtual') return false;
    const realNow = Date.now();
    const current = getEffectiveNow(timeSettings.value, realNow);
    const target = new Date(current.getTime());
    if (target.getHours() >= 5) {
      target.setDate(target.getDate() + 1);
    }
    target.setHours(7, 0, 0, 0);
    timeSettings.value = {
      mode: 'virtual',
      virtualBaseTimestamp: target.getTime(),
      virtualAnchorRealTimestamp: realNow,
    };
    return true;
  }

  // ==========================================
  // 面具（用户人设 / OC 设定、全局弹性开关与聊天室绑定）
  // ==========================================
  function syncMaskBoundRoomIds() {
    userMasks.value = userMasks.value.map((m) => ({
      ...m,
      boundRoomIds: buildBoundRoomIdsForMask(m.id, maskByChar.value, maskByGroup.value),
    }));
  }

  function saveUserMask(mask: UserMask) {
    const updated: UserMask = {
      ...mask,
      boundRoomIds: buildBoundRoomIdsForMask(mask.id, maskByChar.value, maskByGroup.value),
      updatedAt: Date.now(),
    };
    const exists = userMasks.value.some((m) => m.id === updated.id);
    let nextList = exists
      ? userMasks.value.map((m) => (m.id === updated.id ? updated : m))
      : [updated, ...userMasks.value];
    if (updated.isGlobal) {
      nextList = nextList.map((m) =>
        m.id === updated.id ? m : { ...m, isGlobal: false }
      );
    }
    userMasks.value = nextList;
  }

  function deleteUserMask(maskId: string) {
    userMasks.value = userMasks.value.filter((m) => m.id !== maskId);
    const nextCharMap = { ...maskByChar.value };
    for (const [charId, boundId] of Object.entries(nextCharMap)) {
      if (boundId === maskId) delete nextCharMap[charId];
    }
    maskByChar.value = nextCharMap;

    const nextGroupMap = { ...maskByGroup.value };
    for (const [groupId, boundId] of Object.entries(nextGroupMap)) {
      if (boundId === maskId) delete nextGroupMap[groupId];
    }
    maskByGroup.value = nextGroupMap;
  }

  function setGlobalUserMask(maskId: string, enabled: boolean) {
    const target = userMasks.value.find((m) => m.id === maskId);
    if (!target) return;
    userMasks.value = userMasks.value.map((m) => ({
      ...m,
      isGlobal: m.id === maskId ? enabled : false,
      updatedAt: m.id === maskId ? Date.now() : m.updatedAt,
    }));
  }

  function toggleGlobalUserMask(maskId: string) {
    const target = userMasks.value.find((m) => m.id === maskId);
    if (!target) return;
    setGlobalUserMask(maskId, !target.isGlobal);
  }

  function getCharacterBoundMaskId(characterId: string): string {
    return maskByChar.value[characterId] ?? '';
  }

  function setCharacterBoundMask(characterId: string, maskId: string) {
    const next = { ...maskByChar.value };
    if (!maskId) {
      delete next[characterId];
    } else {
      next[characterId] = maskId;
    }
    maskByChar.value = next;
    syncMaskBoundRoomIds();
  }

  function resolveCharacterEffectiveMask(characterId: string): UserMask | null {
    const bound = maskByChar.value[characterId];
    if (bound === 'none') return null;
    if (bound) {
      const matched = userMasks.value.find((m) => m.id === bound);
      if (matched) return matched;
    }
    return globalMask.value;
  }

  function getGroupBoundMaskId(groupId: string): string {
    return maskByGroup.value[groupId] ?? '';
  }

  function setGroupBoundMask(groupId: string, maskId: string) {
    const next = { ...maskByGroup.value };
    if (!maskId) {
      delete next[groupId];
    } else {
      next[groupId] = maskId;
    }
    maskByGroup.value = next;
    syncMaskBoundRoomIds();
  }

  function resolveGroupEffectiveMask(groupId: string): UserMask | null {
    const bound = maskByGroup.value[groupId];
    if (bound === 'none') return null;
    if (bound) {
      const matched = userMasks.value.find((m) => m.id === bound);
      if (matched) return matched;
    }
    return globalMask.value;
  }

  // ==========================================
  // 正则工坊、快捷指令与上下文实验室（RikkaHub 扩展）
  // ==========================================
  function saveGlobalRegexRule(rule: GlobalRegexRule) {
    const idx = globalRegexRules.value.findIndex((r) => r.id === rule.id);
    const updated: GlobalRegexRule = {
      ...rule,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      globalRegexRules.value[idx] = updated;
    } else {
      globalRegexRules.value.push(updated);
    }
  }

  function deleteGlobalRegexRule(ruleId: string) {
    globalRegexRules.value = globalRegexRules.value.filter((r) => r.id !== ruleId);
  }

  function moveGlobalRegexRule(ruleId: string, direction: -1 | 1) {
    const sorted = [...globalRegexRules.value].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((r) => r.id === ruleId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const temp = sorted[idx];
    sorted[idx] = sorted[swapIdx];
    sorted[swapIdx] = temp;
    globalRegexRules.value = sorted.map((r, i) => ({
      ...r,
      order: i + 1,
    }));
  }

  function saveQuickReplySet(setItem: QuickReplySet) {
    const idx = quickReplySets.value.findIndex((q) => q.id === setItem.id);
    const updated: QuickReplySet = {
      ...setItem,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      quickReplySets.value[idx] = updated;
    } else {
      quickReplySets.value.unshift(updated);
    }
  }

  function deleteQuickReplySet(setId: string) {
    quickReplySets.value = quickReplySets.value.filter((q) => q.id !== setId);
  }

  function getEffectiveQuickRepliesForCharacter(characterId?: string | null) {
    return quickReplySets.value
      .filter(
        (setItem) =>
          setItem.enabled &&
          (setItem.scope === 'global' ||
            (characterId ? setItem.characterIds.includes(characterId) : false))
      )
      .flatMap((setItem) =>
        [...setItem.items]
          .sort((a, b) => a.order - b.order)
          .map((item) => ({
            ...item,
            setName: setItem.name,
          }))
      );
  }

  function recordTokenUsage(entry: Omit<TokenUsageRecord, 'id' | 'createdAt'>) {
    const record: TokenUsageRecord = {
      ...entry,
      id: createId('tok'),
      createdAt: Date.now(),
    };
    tokenUsageLogs.value = [record, ...tokenUsageLogs.value].slice(0, 200);
  }

  function clearTokenUsageLogs() {
    tokenUsageLogs.value = [];
  }

  function updateTavernSettings(patch: Partial<TavernEngineSettings>) {
    const nextInterval =
      patch.proactiveChatIntervalMinutes ??
      tavernSettings.value.proactiveChatIntervalMinutes ??
      120;
    const nextMaxConsecutive =
      patch.proactiveChatMaxConsecutive ??
      tavernSettings.value.proactiveChatMaxConsecutive ??
      1;
    tavernSettings.value = {
      ...tavernSettings.value,
      ...patch,
      antiBlankRetries: Math.max(
        0,
        Math.min(3, patch.antiBlankRetries ?? tavernSettings.value.antiBlankRetries)
      ),
      proactiveChatIntervalMinutes: normalizeProactiveIntervalMinutes(nextInterval),
      proactiveChatMaxConsecutive: Math.max(1, Math.min(5, nextMaxConsecutive)),
    };
  }

  // ==========================================
  // 工具箱（AI 即时生成沙盒微应用管理，可独立移除）
  // ==========================================
  function saveToolboxApp(app: ToolboxApp) {
    const now = Date.now();
    const updated: ToolboxApp = {
      ...app,
      createdAt: app.createdAt || now,
      updatedAt: now,
    };
    const idx = toolboxApps.value.findIndex((item) => item.id === updated.id);
    if (idx >= 0) {
      toolboxApps.value[idx] = updated;
    } else {
      toolboxApps.value.unshift(updated);
    }
  }

  function unpinToolFromDesktop(toolId: string) {
    desktopPages.value = desktopPages.value.map((p) => ({
      ...p,
      items: p.items.filter(
        (item) => !(item.kind === 'tool' && item.toolId === toolId)
      ),
    }));
  }

  function isToolPinnedToDesktop(toolId: string): boolean {
    return desktopPages.value.some((p) =>
      p.items.some((item) => item.kind === 'tool' && item.toolId === toolId)
    );
  }

  function pinToolToDesktop(toolId: string, preferredPageIndex = 0): number {
    const existingIdx = desktopPages.value.findIndex((p) =>
      p.items.some((item) => item.kind === 'tool' && item.toolId === toolId)
    );
    if (existingIdx >= 0) return existingIdx;

    const instance: DesktopItemRef = {
      instanceId: createId('toolinst'),
      kind: 'tool',
      toolId,
    };

    const startIdx = Math.max(0, Math.min(preferredPageIndex, desktopPages.value.length - 1));
    for (let i = startIdx; i < desktopPages.value.length; i += 1) {
      const slot = findAvailableSlot(desktopPages.value[i].items, 1, 1);
      if (slot) {
        desktopPages.value[i].items.push({ ...instance, col: slot.col, row: slot.row });
        return i;
      }
    }
    for (let i = 0; i < startIdx; i += 1) {
      const slot = findAvailableSlot(desktopPages.value[i].items, 1, 1);
      if (slot) {
        desktopPages.value[i].items.push({ ...instance, col: slot.col, row: slot.row });
        return i;
      }
    }

    const newPageIdx = addDesktopPage();
    desktopPages.value[newPageIdx].items.push({ ...instance, col: 0, row: 0 });
    return newPageIdx;
  }

  function removeDesktopToolInstance(pageIndex: number, instanceId: string) {
    const page = desktopPages.value[pageIndex];
    if (!page) return;
    page.items = page.items.filter(
      (item) => !(item.kind === 'tool' && item.instanceId === instanceId)
    );
  }

  function deleteToolboxApp(toolId: string) {
    const target = toolboxApps.value.find((item) => item.id === toolId);
    if (target?.nativeRunner === 'music_player') {
      useMusicPlayer().stopAndDismissSession();
    }
    toolboxApps.value = toolboxApps.value.filter((item) => item.id !== toolId);
    unpinToolFromDesktop(toolId);
    if (toolboxAppData.value[toolId]) {
      const next = { ...toolboxAppData.value };
      delete next[toolId];
      toolboxAppData.value = next;
    }
  }

  function getToolboxAppStorage(toolId: string): Record<string, string> {
    return toolboxAppData.value[toolId] ?? {};
  }

  function setToolboxAppStorageKey(toolId: string, key: string, value: string) {
    const prev = toolboxAppData.value[toolId] ?? {};
    toolboxAppData.value = {
      ...toolboxAppData.value,
      [toolId]: {
        ...prev,
        [key]: value,
      },
    };
  }

  function removeToolboxAppStorageKey(toolId: string, key: string) {
    const prev = toolboxAppData.value[toolId];
    if (!prev || !(key in prev)) return;
    const nextMap = { ...prev };
    delete nextMap[key];
    toolboxAppData.value = {
      ...toolboxAppData.value,
      [toolId]: nextMap,
    };
  }

  function clearToolboxAppStorage(toolId: string) {
    if (!toolboxAppData.value[toolId]) return;
    const next = { ...toolboxAppData.value };
    delete next[toolId];
    toolboxAppData.value = next;
  }

  function saveZCodeProject(project: ZCodeProject) {
    const idx = zcodeProjects.value.findIndex((item) => item.id === project.id);
    const updated: ZCodeProject = {
      ...project,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      zcodeProjects.value[idx] = updated;
    } else {
      zcodeProjects.value.unshift(updated);
    }
  }

  function deleteZCodeProject(projectId: string) {
    zcodeProjects.value = zcodeProjects.value.filter((item) => item.id !== projectId);
  }

  function setZCodeSkinMode(mode: ZCodeSkinMode) {
    zcodeSkinMode.value = mode;
  }

  function toggleIslandGuest(characterId: string): { ok: boolean; error?: string } {
    if (islandGuestIds.value.includes(characterId)) {
      islandGuestIds.value = islandGuestIds.value.filter((id) => id !== characterId);
      const nextStates = { ...islandCharacterStates.value };
      delete nextStates[characterId];
      islandCharacterStates.value = nextStates;
      return { ok: true };
    }
    if (islandGuestIds.value.length >= 3) {
      return { ok: false, error: '小岛最多同时接入 3 位角色，请先请走一位再添加' };
    }
    islandGuestIds.value = [...islandGuestIds.value, characterId];
    return { ok: true };
  }

  function setIslandCharacterState(characterId: string, state: IslandCharacterState) {
    islandCharacterStates.value = {
      ...islandCharacterStates.value,
      [characterId]: state,
    };
  }

  function removeIslandCharacterState(characterId: string) {
    if (!islandCharacterStates.value[characterId]) return;
    const next = { ...islandCharacterStates.value };
    delete next[characterId];
    islandCharacterStates.value = next;
  }

  const lastIslandActivitySyncAt: Record<string, number> = {};

  function setIslandUserState(next: Partial<IslandUserState>) {
    islandUserState.value = {
      ...islandUserState.value,
      ...next,
      updatedAt: Date.now(),
    };
  }

  function recordIslandEventToMemoryAndChat(params: {
    characterId: string;
    eventType: 'gift' | 'activity' | 'interaction';
    locationLabel: string;
    statusText: string;
    kaomoji?: string;
    giftName?: string;
    userName?: string;
    syncToChat?: boolean;
    immediate?: boolean;
  }) {
    const char = characters.value.find((c) => c.id === params.characterId);
    if (!char) return;
    const now = Date.now();
    const cleanUser = params.userName?.trim() || globalMask.value?.name?.trim() || '我';
    const cleanKaomoji = params.kaomoji ? ` ${params.kaomoji}` : '';
    const archive = ensureActiveArchive(char.id);

    if (params.eventType === 'gift') {
      const cleanGift = params.giftName?.trim() || '小礼物';
      const summaryText = `${cleanUser}在我的小岛「${params.locationLabel}」送给${char.name}一份「${cleanGift}」，${char.name}心情愉悦${cleanKaomoji}`;

      if (params.syncToChat !== false) {
        const giftUserMsg = buildChatMessage({
          senderRole: 'user',
          senderName: cleanUser,
          messageType: 'text',
          content: `[我的小岛 · ${params.locationLabel}] 送给了${char.name}一份「${cleanGift}」`,
        });
        const giftCharMsg = buildChatMessage({
          senderRole: 'character',
          senderId: char.id,
          senderName: char.name,
          messageType: 'text',
          content: `在小岛「${params.locationLabel}」收到了${cleanUser}的「${cleanGift}」，心情愉悦${cleanKaomoji}`,
        });
        const existingMsgs = singleChats.value[char.id] ?? [];
        singleChats.value = {
          ...singleChats.value,
          [char.id]: [...existingMsgs, giftUserMsg, giftCharMsg],
        };
      }

      const stmId = createId('stm_island');
      const stm: ShortTermMemory = {
        id: stmId,
        archiveId: archive.id,
        characterId: char.id,
        sourceType: 'island',
        sourceChatId: `island_${char.id}`,
        sourceChatTitle: '我的小岛 · 赠礼记忆',
        summary: summaryText,
        messageCount: 1,
        rawBindingId: `island_gift_${now}`,
        createdAt: now,
      };

      const existingIdx = archive.indexedMemories.find(
        (m) => m.themeTitle === '小岛收到礼物与日常互动'
      );
      const nextKeywords = Array.from(
        new Set([...(existingIdx?.keywords ?? []), '小岛', params.locationLabel, cleanGift, '礼物'])
      ).slice(0, 12);

      const updatedIndexed: IndexedMemory[] = existingIdx
        ? archive.indexedMemories.map((m) =>
            m.id === existingIdx.id
              ? {
                  ...m,
                  summary: `${m.summary}；${cleanUser}在「${params.locationLabel}」送了「${cleanGift}」`.slice(-260),
                  keywords: nextKeywords,
                  valence: 0.82,
                  arousal: 0.68,
                  emotionLabel: '愉悦',
                  weight: Math.min(1, Number((m.weight + 0.06).toFixed(2))),
                  recallCount: m.recallCount + 1,
                  lastRecalledAt: now,
                  shortTermIds: [stmId, ...m.shortTermIds].slice(0, 20),
                  updatedAt: now,
                }
              : m
          )
        : [
            {
              id: createId('idx_island'),
              archiveId: archive.id,
              characterId: char.id,
              source: 'chat',
              themeTitle: '小岛收到礼物与日常互动',
              summary: summaryText,
              keywords: nextKeywords,
              valence: 0.82,
              arousal: 0.68,
              emotionLabel: '愉悦',
              weight: 0.75,
              decayRate: 0.04,
              recallCount: 1,
              lastRecalledAt: now,
              shortTermIds: [stmId],
              rawBindings: [],
              createdAt: now,
              updatedAt: now,
            },
            ...archive.indexedMemories,
          ];

      saveArchive({
        ...archive,
        shortTermMemories: [stm, ...archive.shortTermMemories],
        indexedMemories: updatedIndexed,
      });

      addMuseumExhibit({
        characterId: char.id,
        characterName: char.name,
        category: 'gift',
        title: `小岛赠礼：${cleanGift}`,
        description: summaryText,
        locationLabel: params.locationLabel,
        kaomoji: params.kaomoji,
      });
      return;
    }

    const lastSync = lastIslandActivitySyncAt[char.id] ?? 0;
    if (!params.immediate && now - lastSync < 60_000) {
      if (params.syncToChat) {
        appendSingleRichMessage(char.id, {
          senderRole: 'character',
          senderId: char.id,
          senderName: char.name,
          messageType: 'text',
          content: `[我的小岛 · ${params.locationLabel}] ${params.statusText}${cleanKaomoji}`,
        });
      }
      return;
    }
    lastIslandActivitySyncAt[char.id] = now;

    const line =
      params.eventType === 'interaction'
        ? `在「${params.locationLabel}」回应了${char.name}的邀请：${params.statusText}${cleanKaomoji}`
        : `在「${params.locationLabel}」${params.statusText}${cleanKaomoji}`;
    const latestStm = archive.shortTermMemories[0];
    const shouldMergeIntoLatest =
      params.eventType !== 'interaction' &&
      Boolean(latestStm) &&
      latestStm.sourceType === 'island' &&
      latestStm.sourceChatTitle === '我的小岛 · 自由活动' &&
      now - latestStm.createdAt < 20 * 60_000;

    let nextShortTerms: ShortTermMemory[];
    if (shouldMergeIntoLatest && latestStm) {
      const existingLines = latestStm.summary.split('\n').filter(Boolean);
      if (existingLines[0] === line) {
        nextShortTerms = archive.shortTermMemories;
      } else {
        const mergedSummary = [line, ...existingLines].slice(0, 5).join('\n');
        nextShortTerms = archive.shortTermMemories.map((s, i) =>
          i === 0
            ? {
                ...s,
                summary: mergedSummary,
                messageCount: s.messageCount + 1,
              }
            : s
        );
      }
    } else {
      const stm: ShortTermMemory = {
        id: createId('stm_island'),
        archiveId: archive.id,
        characterId: char.id,
        sourceType: 'island',
        sourceChatId: `island_${char.id}`,
        sourceChatTitle:
          params.eventType === 'interaction' ? '我的小岛 · 亲密交互' : '我的小岛 · 自由活动',
        summary: line,
        messageCount: 1,
        rawBindingId: `island_act_${now}`,
        createdAt: now,
      };
      nextShortTerms = [stm, ...archive.shortTermMemories];
    }

    saveArchive({
      ...archive,
      shortTermMemories: nextShortTerms,
    });

    if (params.eventType === 'interaction') {
      addMuseumExhibit({
        characterId: char.id,
        characterName: char.name,
        category: 'date',
        title: `小岛邀约记忆`,
        description: `${cleanUser}${line}`,
        locationLabel: params.locationLabel,
        kaomoji: params.kaomoji,
      });
    }

    if (params.syncToChat) {
      appendSingleRichMessage(char.id, {
        senderRole: 'character',
        senderId: char.id,
        senderName: char.name,
        messageType: 'text',
        content: `[我的小岛 · ${params.locationLabel}] ${params.statusText}${cleanKaomoji}`,
      });
    }
  }

  function updateGlobalBehaviorPolicy(policy: IslandBehaviorPolicy) {
    globalBehaviorPolicy.value = normalizeBehaviorPolicy({
      ...policy,
      updatedAt: Date.now(),
    });
  }

  function resetGlobalBehaviorToPreset() {
    globalBehaviorPolicy.value = createDefaultGlobalBehaviorPolicy();
  }

  function getCharacterBehaviorOverride(characterId: string): CharacterBehaviorOverride {
    const existing = characterBehaviorOverrides.value[characterId];
    if (existing) return existing;
    return {
      ...normalizeBehaviorPolicy(globalBehaviorPolicy.value),
      actions: globalBehaviorPolicy.value.actions.map((a) => ({ ...a })),
      useGlobalDefault: true,
    };
  }

  function setCharacterBehaviorOverride(
    characterId: string,
    override: CharacterBehaviorOverride
  ) {
    characterBehaviorOverrides.value = {
      ...characterBehaviorOverrides.value,
      [characterId]: normalizeCharacterBehaviorOverride({
        ...override,
        updatedAt: Date.now(),
      }),
    };
  }

  function resetCharacterBehaviorToGlobal(characterId: string) {
    if (!characterBehaviorOverrides.value[characterId]) return;
    const next = { ...characterBehaviorOverrides.value };
    delete next[characterId];
    characterBehaviorOverrides.value = next;
  }

  function resetCharacterBehaviorActionsToPreset(characterId: string) {
    const current = getCharacterBehaviorOverride(characterId);
    setCharacterBehaviorOverride(characterId, {
      ...current,
      useGlobalDefault: false,
      actions: cloneDefaultPresetActions(),
      updatedAt: Date.now(),
    });
  }

  function resolveEffectiveBehaviorPolicy(characterId?: string): IslandBehaviorPolicy {
    if (!characterId) return globalBehaviorPolicy.value;
    const override = characterBehaviorOverrides.value[characterId];
    if (!override || override.useGlobalDefault) {
      return globalBehaviorPolicy.value;
    }
    return override;
  }

  // ==========================================
  // 私人博物馆 / 家庭大事记 / 备孕孕期 / 收养与子女养育 / 面对面记忆互通
  // ==========================================

  function addMuseumExhibit(input: {
    characterId: string;
    characterName: string;
    category: IslandMuseumExhibit['category'];
    title: string;
    description: string;
    locationLabel: string;
    kaomoji?: string;
  }): IslandMuseumExhibit {
    const now = Date.now();
    const recentDup = islandMuseumExhibits.value.find(
      (item) =>
        item.characterId === input.characterId &&
        item.title === input.title &&
        now - item.createdAt < 45_000
    );
    if (recentDup) return recentDup;

    const created: IslandMuseumExhibit = {
      id: createId('exh'),
      characterId: input.characterId,
      characterName: input.characterName,
      category: input.category,
      title: input.title,
      description: input.description,
      locationLabel: input.locationLabel,
      kaomoji: input.kaomoji,
      createdAt: now,
    };
    islandMuseumExhibits.value = [created, ...islandMuseumExhibits.value].slice(0, 180);
    return created;
  }

  function recordFamilyMilestoneToMemory(
    characterId: string,
    title: string,
    summary: string,
    keywords: string[],
    category: PermanentMemory['category'] = 'milestone'
  ) {
    const char = characters.value.find((c) => c.id === characterId);
    if (!char) return;
    const archive = ensureActiveArchive(characterId);
    const now = Date.now();
    const perm: PermanentMemory = {
      id: createId('pm_family'),
      archiveId: archive.id,
      characterId,
      category,
      title: `【家庭大事记】${title}`,
      content: summary,
      importance: 0.92,
      createdAt: now,
      updatedAt: now,
    };
    const stmId = createId('stm_family');
    const stm: ShortTermMemory = {
      id: stmId,
      archiveId: archive.id,
      characterId,
      sourceType: 'island',
      sourceChatId: `island_family_${characterId}`,
      sourceChatTitle: '家庭大事记',
      summary: `${title}：${summary}`,
      messageCount: 1,
      rawBindingId: `family_${now}`,
      createdAt: now,
    };
    const idxMem: IndexedMemory = {
      id: createId('idx_family'),
      archiveId: archive.id,
      characterId,
      source: 'chat',
      themeTitle: `家庭大事记 · ${title}`,
      summary,
      keywords: Array.from(new Set(['家庭大事记', ...keywords])).slice(0, 12),
      valence: 0.9,
      arousal: 0.72,
      emotionLabel: '珍重幸福',
      weight: 0.9,
      decayRate: 0.01,
      recallCount: 1,
      lastRecalledAt: now,
      shortTermIds: [stmId],
      rawBindings: [],
      createdAt: now,
      updatedAt: now,
    };

    saveArchive({
      ...archive,
      permanentMemories: [perm, ...archive.permanentMemories],
      shortTermMemories: [stm, ...archive.shortTermMemories],
      indexedMemories: [idxMem, ...archive.indexedMemories],
    });
  }

  function getChildrenForCharacter(characterId: string): IslandChildProfile[] {
    return islandChildren.value.filter((child) => child.parentCharacterId === characterId);
  }

  function getPairFamilyState(characterId: string): IslandPairFamilyState {
    const char = characters.value.find((c) => c.id === characterId) ?? null;
    const userMask = resolveCharacterEffectiveMask(characterId);
    const existing = islandFamilyByChar.value[characterId];
    if (!existing) {
      return createDefaultPairFamilyState(characterId, char, userMask);
    }
    if (
      existing.contraceptionStatus === 'contraception' ||
      existing.contraceptionStatus === 'trying'
    ) {
      const detected = detectBgOrAdoptionMode(char, userMask);
      if (
        existing.conceptionMode !== detected.conceptionMode ||
        existing.pregnantParty !== detected.pregnantParty
      ) {
        return {
          ...existing,
          conceptionMode: detected.conceptionMode,
          pregnantParty: detected.pregnantParty,
        };
      }
    }
    return existing;
  }

  function savePairFamilyState(state: IslandPairFamilyState) {
    islandFamilyByChar.value = {
      ...islandFamilyByChar.value,
      [state.characterId]: {
        ...state,
        updatedAt: Date.now(),
      },
    };
  }

  function toggleTryingToConceive(
    characterId: string,
    enable: boolean
  ): { ok: boolean; message: string; state: IslandPairFamilyState } {
    const current = getPairFamilyState(characterId);
    const pairChildren = getChildrenForCharacter(characterId);
    if (
      current.contraceptionStatus === 'pregnant' ||
      current.contraceptionStatus === 'adopting'
    ) {
      return {
        ok: false,
        message: '当前已在孕期/收养流程中，无法直接切回避孕模式。',
        state: current,
      };
    }
    if (enable && pairChildren.length >= 2) {
      return {
        ok: false,
        message: '你与该角色最多养育 2 个宝宝，目前已经满员啦。',
        state: current,
      };
    }

    const char = characters.value.find((c) => c.id === characterId) ?? null;
    const userMask = resolveCharacterEffectiveMask(characterId);
    const detected = detectBgOrAdoptionMode(char, userMask);
    const userName = userMask?.name?.trim() || '你';

    const next: IslandPairFamilyState = {
      ...current,
      conceptionMode: detected.conceptionMode,
      pregnantParty: detected.pregnantParty,
      contraceptionStatus: enable ? 'trying' : 'contraception',
      stage: 'none',
      stageProgress: 0,
      updatedAt: Date.now(),
    };
    savePairFamilyState(next);

    if (enable && char) {
      recordFamilyMilestoneToMemory(
        characterId,
        detected.conceptionMode === 'bg_pregnancy' ? '约定开启备孕' : '约定开启收养计划',
        detected.conceptionMode === 'bg_pregnancy'
          ? `${userName}与${char.name}默契地解除避孕，决定携手迎接新生命（BG 备孕开启）。`
          : `${userName}与${char.name}共同开启了收养宝宝计划，准备一起迎接新的家庭成员。`,
        ['备孕', '家庭', detected.conceptionMode === 'bg_pregnancy' ? '孕育' : '收养'],
        'milestone'
      );
    }

    return {
      ok: true,
      message: enable
        ? detected.conceptionMode === 'bg_pregnancy'
          ? '已开启备孕模式，开启 20+ 亲密互动时有概率触发受孕。'
          : '已开启收养意向，亲密陪伴后有概率进入收养申请流程。'
        : '已恢复安全避孕模式。',
      state: next,
    };
  }

  function startPregnancyOrAdoption(
    characterId: string
  ): { ok: boolean; state: IslandPairFamilyState; message: string } {
    const current = getPairFamilyState(characterId);
    const pairChildren = getChildrenForCharacter(characterId);
    if (pairChildren.length >= 2) {
      return {
        ok: false,
        state: current,
        message: '你们已经有 2 个宝宝了，不能继续新增。',
      };
    }
    if (
      current.contraceptionStatus === 'pregnant' ||
      current.contraceptionStatus === 'adopting'
    ) {
      return {
        ok: false,
        state: current,
        message: '已经在孕期/收养流程进行中。',
      };
    }

    const char = characters.value.find((c) => c.id === characterId);
    const userMask = resolveCharacterEffectiveMask(characterId);
    const detected = detectBgOrAdoptionMode(char, userMask);
    const userName = userMask?.name?.trim() || '你';
    const effectiveNow = getEffectiveNow(timeSettings.value).getTime();

    const nextBase: IslandPairFamilyState = {
      ...current,
      conceptionMode: detected.conceptionMode,
      pregnantParty: detected.pregnantParty,
      contraceptionStatus: detected.conceptionMode === 'bg_pregnancy' ? 'pregnant' : 'adopting',
      stage: 'prep',
      stageProgress: 18,
      startedAt: effectiveNow,
      lastProgressAt: effectiveNow,
      lastStageAdvanceAt: effectiveNow,
      checkupCount: 0,
      updatedAt: Date.now(),
    };
    const reaction = char ? buildPregnancyReaction(nextBase, char, userName) : null;
    const next: IslandPairFamilyState = {
      ...nextBase,
      lastReactionText: reaction?.reactionText,
    };
    savePairFamilyState(next);

    if (char) {
      const charState = islandCharacterStates.value[char.id];
      const locationLabel = charState ? getCharacterLocationLabel(charState) : '小岛别墅';
      const title =
        detected.conceptionMode === 'bg_pregnancy' ? '新生命悄然降临' : '正式立项收养流程';
      const summary =
        detected.conceptionMode === 'bg_pregnancy'
          ? `${userName}与${char.name}在小岛相守期间确认怀上了宝宝，正式步入「${getPregnancyStageLabel(
              'prep',
              'bg_pregnancy'
            )}」。`
          : `${userName}与${char.name}正式提交了宝宝收养申请，开始筹备迎接新成员。`;

      recordFamilyMilestoneToMemory(
        char.id,
        title,
        summary,
        [detected.conceptionMode === 'bg_pregnancy' ? '怀孕' : '收养', '新生命'],
        'anniversary'
      );
      addMuseumExhibit({
        characterId: char.id,
        characterName: char.name,
        category: 'ultrasound',
        title:
          detected.conceptionMode === 'bg_pregnancy'
            ? '初遇好孕纪念卡片'
            : '小家收养意向立项卡',
        description: summary,
        locationLabel,
        kaomoji: reaction?.kaomoji || '(♡˙︶˙♡)',
      });
    }

    return {
      ok: true,
      state: next,
      message:
        detected.conceptionMode === 'bg_pregnancy'
          ? '好孕降临！已进入初期着床与孕期反应阶段。'
          : '收养流程已启动！已进入资料筹备阶段。',
    };
  }

  function spawnNewChildForPair(
    characterId: string,
    familyState: IslandPairFamilyState
  ): IslandChildProfile | null {
    const char = characters.value.find((c) => c.id === characterId);
    if (!char) return null;
    const existingKids = getChildrenForCharacter(characterId);
    if (existingKids.length >= 2) return null;

    const userMask = resolveCharacterEffectiveMask(characterId);
    const userName = userMask?.name?.trim() || '你';
    const orderNum = existingKids.length + 1;
    const gender: IslandChildProfile['gender'] =
      Math.random() < 0.5 ? '男宝宝' : '女宝宝';
    const defaultName =
      orderNum === 1 ? `${char.name.slice(0, 2)}小宝` : `${char.name.slice(0, 2)}二宝`;
    const now = Date.now();
    const effectiveNow = getEffectiveNow(timeSettings.value).getTime();

    const child: IslandChildProfile = {
      id: createId('kid'),
      parentCharacterId: char.id,
      parentCharacterName: char.name,
      conceptionMode: familyState.conceptionMode,
      name: defaultName,
      gender,
      stage: 'infant',
      stageProgress: 0,
      avatar: getDefaultChildAvatar('infant', gender),
      personalityNote: '被小岛上的温柔与海风包围着长大，眼睛亮晶晶的。',
      locationArea: 'interior',
      zoneId: 'villa',
      interiorRoomId: orderNum === 1 ? 'master' : 'guest',
      x: orderNum === 1 ? -1.8 : 1.2,
      z: 9.2,
      statusText: '正乖乖躺在婴儿摇篮里吐泡泡',
      kaomoji: '(˘ω˘)zzZ',
      chatEnabled: false,
      bornAt: effectiveNow,
      lastProgressAt: effectiveNow,
      updatedAt: now,
    };

    islandChildren.value = [child, ...islandChildren.value];

    const resetFamily: IslandPairFamilyState = {
      ...familyState,
      contraceptionStatus: 'contraception',
      stage: 'none',
      stageProgress: 0,
      lastReactionText: `迎来了和${userName}的小宝贝「${child.name}」`,
      updatedAt: now,
    };
    savePairFamilyState(resetFamily);

    const isAdoption = familyState.conceptionMode === 'adoption';
    const birthSummary = isAdoption
      ? `${userName}与${char.name}圆满接回了宝宝「${child.name}」（${gender}），正式成为三/四口之家！`
      : `${userName}与${char.name}共同迎来了宝宝「${child.name}」（${gender}）平安诞生，从此在小岛开启育儿日常！`;

    recordFamilyMilestoneToMemory(
      char.id,
      isAdoption ? `迎回宝宝「${child.name}」` : `宝宝「${child.name}」诞生`,
      birthSummary,
      ['宝宝诞生', child.name, gender, isAdoption ? '收养' : '出生'],
      'anniversary'
    );

    addMuseumExhibit({
      characterId: char.id,
      characterName: char.name,
      category: 'birth',
      title: isAdoption ? `收养证书 · ${child.name}` : `诞生脚印纪念 · ${child.name}`,
      description: birthSummary,
      locationLabel: '别墅小家',
      kaomoji: '(✿◠‿◠)',
    });

    return child;
  }

  function advancePregnancyOrAdoptionStage(
    characterId: string
  ): {
    ok: boolean;
    message: string;
    state: IslandPairFamilyState;
    bornChild?: IslandChildProfile | null;
  } {
    const current = getPairFamilyState(characterId);
    if (
      current.contraceptionStatus !== 'pregnant' &&
      current.contraceptionStatus !== 'adopting'
    ) {
      return {
        ok: false,
        message: '目前还没有进入孕期或收养流程。',
        state: current,
      };
    }

    const nextStage = getNextPregnancyStage(current.stage);
    const char = characters.value.find((c) => c.id === characterId);
    const userMask = resolveCharacterEffectiveMask(characterId);
    const userName = userMask?.name?.trim() || '你';
    const effectiveNow = getEffectiveNow(timeSettings.value).getTime();

    if (nextStage === 'birth') {
      const bornChild = spawnNewChildForPair(characterId, current);
      const latest = getPairFamilyState(characterId);
      return {
        ok: Boolean(bornChild),
        message: bornChild
          ? `恭喜！${bornChild.name}已经来到小岛别墅，可以点击迷你头像照顾陪伴啦。`
          : '当前角色宝宝名额已满（最多 2 个）。',
        state: latest,
        bornChild,
      };
    }

    const updatedBase: IslandPairFamilyState = {
      ...current,
      stage: nextStage,
      stageProgress: 10,
      lastProgressAt: effectiveNow,
      lastStageAdvanceAt: effectiveNow,
      updatedAt: Date.now(),
    };
    const reaction = char ? buildPregnancyReaction(updatedBase, char, userName) : null;
    const updated: IslandPairFamilyState = {
      ...updatedBase,
      lastReactionText: reaction?.reactionText,
    };
    savePairFamilyState(updated);

    const stageLabel = getPregnancyStageLabel(nextStage, updated.conceptionMode);
    if (char) {
      recordFamilyMilestoneToMemory(
        char.id,
        `迈入「${stageLabel}」`,
        `${userName}陪伴${char.name}一起迈入「${stageLabel}」，${reaction?.reactionText || '彼此满怀期待'}。`,
        [stageLabel, updated.conceptionMode === 'bg_pregnancy' ? '孕期' : '收养'],
        'milestone'
      );
    }

    return {
      ok: true,
      message: `已推进至「${stageLabel}」`,
      state: updated,
    };
  }

  function triggerPrenatalCheckup(characterId: string): {
    ok: boolean;
    message: string;
    state: IslandPairFamilyState;
    bornChild?: IslandChildProfile | null;
  } {
    const current = getPairFamilyState(characterId);
    if (
      current.contraceptionStatus !== 'pregnant' &&
      current.contraceptionStatus !== 'adopting'
    ) {
      return {
        ok: false,
        message: '需先处于孕期或收养流程中才能进行产检/照料互动。',
        state: current,
      };
    }

    const char = characters.value.find((c) => c.id === characterId);
    const userMask = resolveCharacterEffectiveMask(characterId);
    const userName = userMask?.name?.trim() || '你';
    const nextCheckupCount = current.checkupCount + 1;
    const nextProgress = current.stageProgress + 35;

    if (nextProgress >= 100) {
      const stageResult = advancePregnancyOrAdoptionStage(characterId);
      const after = getPairFamilyState(characterId);
      savePairFamilyState({
        ...after,
        checkupCount: nextCheckupCount,
      });
      if (char && !stageResult.bornChild) {
        const stageLabel = getPregnancyStageLabel(after.stage, after.conceptionMode);
        addMuseumExhibit({
          characterId: char.id,
          characterName: char.name,
          category: 'ultrasound',
          title:
            after.conceptionMode === 'bg_pregnancy'
              ? `第 ${nextCheckupCount} 次陪产检 B 超留念`
              : `第 ${nextCheckupCount} 次收养审核记录`,
          description: `${userName}陪${char.name}完成第 ${nextCheckupCount} 次检查与安抚，顺利迈入「${stageLabel}」。`,
          locationLabel: '海岛诊所 / 别墅',
          kaomoji: '(♡˙︶˙♡)',
        });
      }
      return {
        ok: true,
        message: stageResult.message,
        state: getPairFamilyState(characterId),
        bornChild: stageResult.bornChild,
      };
    }

    const effectiveNow = getEffectiveNow(timeSettings.value).getTime();
    const updatedBase: IslandPairFamilyState = {
      ...current,
      checkupCount: nextCheckupCount,
      stageProgress: Math.min(99, nextProgress),
      lastProgressAt: effectiveNow,
      updatedAt: Date.now(),
    };
    const reaction = char ? buildPregnancyReaction(updatedBase, char, userName) : null;
    const updated: IslandPairFamilyState = {
      ...updatedBase,
      lastReactionText: reaction?.reactionText,
    };
    savePairFamilyState(updated);

    if (char) {
      const stageLabel = getPregnancyStageLabel(updated.stage, updated.conceptionMode);
      const summary =
        updated.conceptionMode === 'bg_pregnancy'
          ? `${userName}陪${char.name}完成了第 ${nextCheckupCount} 次产检与温柔安抚（当前：${stageLabel}），宝宝状态一切安好。`
          : `${userName}与${char.name}完成了第 ${nextCheckupCount} 次收养准备与居家布置（当前：${stageLabel}）。`;
      addMuseumExhibit({
        characterId: char.id,
        characterName: char.name,
        category: 'ultrasound',
        title:
          updated.conceptionMode === 'bg_pregnancy'
            ? `产检 B 超记录 · #${nextCheckupCount}`
            : `收养准备档案 · #${nextCheckupCount}`,
        description: summary,
        locationLabel: '海岛诊所 / 别墅',
        kaomoji: reaction?.kaomoji || '(*^▽^*)',
      });
      recordFamilyMilestoneToMemory(
        char.id,
        updated.conceptionMode === 'bg_pregnancy'
          ? `第 ${nextCheckupCount} 次陪产检`
          : `第 ${nextCheckupCount} 次收养筹备`,
        summary,
        [updated.conceptionMode === 'bg_pregnancy' ? '产检' : '收养筹备', stageLabel],
        'milestone'
      );
    }

    return {
      ok: true,
      message:
        updated.conceptionMode === 'bg_pregnancy'
          ? `陪产检完成（第 ${nextCheckupCount} 次），进度 +35%`
          : `收养照料完成（第 ${nextCheckupCount} 次），进度 +35%`,
      state: updated,
    };
  }

  function updateChildProfile(childId: string, patch: Partial<IslandChildProfile>) {
    islandChildren.value = islandChildren.value.map((child) =>
      child.id === childId
        ? {
            ...child,
            ...patch,
            updatedAt: Date.now(),
          }
        : child
    );
  }

  function advanceChildStage(
    childId: string
  ): { ok: boolean; message: string; child?: IslandChildProfile } {
    const target = islandChildren.value.find((c) => c.id === childId);
    if (!target) return { ok: false, message: '未找到对应宝宝记录。' };
    const nextStage = getNextChildStage(target.stage);
    if (!nextStage) {
      return { ok: false, message: `${target.name}已经成长到儿童期啦！`, child: target };
    }

    const nextLabel = getChildStageLabel(nextStage);
    const shouldRefreshSvg = target.avatar.startsWith('data:image/svg+xml');
    const nextAvatar = shouldRefreshSvg
      ? getDefaultChildAvatar(nextStage, target.gender)
      : target.avatar;

    const updated: IslandChildProfile = {
      ...target,
      stage: nextStage,
      stageProgress: 0,
      avatar: nextAvatar,
      statusText:
        nextStage === 'toddler'
          ? '摇摇晃晃学会迈出第一步啦'
          : '背起小画板准备探索整个小岛',
      kaomoji: 'ヽ(✿ﾟ▽ﾟ)ノ',
      lastProgressAt: getEffectiveNow(timeSettings.value).getTime(),
      updatedAt: Date.now(),
    };
    islandChildren.value = islandChildren.value.map((c) => (c.id === childId ? updated : c));

    const userName = resolveCharacterEffectiveMask(target.parentCharacterId)?.name?.trim() || '你';
    const summary = `${target.name}在${userName}与${target.parentCharacterName}的悉心陪伴下顺利长大，正式进入「${nextLabel}」！`;
    addMuseumExhibit({
      characterId: target.parentCharacterId,
      characterName: target.parentCharacterName,
      category: 'growth',
      title: `成长纪念 · ${target.name}进入${nextLabel}`,
      description: summary,
      locationLabel: target.locationArea === 'interior' ? '海景别墅' : '我的小岛',
      kaomoji: '(✿◠‿◠)',
    });
    recordFamilyMilestoneToMemory(
      target.parentCharacterId,
      `${target.name}成长到${nextLabel}`,
      summary,
      [target.name, nextLabel, '成长纪念'],
      'milestone'
    );

    return {
      ok: true,
      message: `${target.name}已成长为「${nextLabel}」！`,
      child: updated,
    };
  }

  function careForChild(
    childId: string,
    careType: 'feed' | 'soothe' | 'play' | 'talk',
    customNote?: string
  ): { ok: boolean; replyText: string; stageUpMessage?: string } {
    const target = islandChildren.value.find((c) => c.id === childId);
    if (!target) return { ok: false, replyText: '宝宝不存在。' };

    const reaction = getChildCareReaction(target, careType, customNote);
    const nextProgress = target.stageProgress + reaction.progressGain;

    if (nextProgress >= 100 && getNextChildStage(target.stage)) {
      const promoted = advanceChildStage(childId);
      return {
        ok: true,
        replyText: reaction.replyText,
        stageUpMessage: promoted.message,
      };
    }

    updateChildProfile(childId, {
      statusText: reaction.statusText,
      kaomoji: reaction.kaomoji,
      stageProgress: Math.min(100, nextProgress),
      lastProgressAt: getEffectiveNow(timeSettings.value).getTime(),
    });

    return {
      ok: true,
      replyText: reaction.replyText,
    };
  }

  function appendChildChatMessage(childId: string, input: RichMessageInput): ChatMessage {
    const msg = buildChatMessage(input);
    const existing = islandChildChats.value[childId] ?? [];
    islandChildChats.value = {
      ...islandChildChats.value,
      [childId]: [...existing, msg],
    };
    return msg;
  }

  function ensureFamilyGroupChatForChar(characterId: string): string | null {
    const char = characters.value.find((c) => c.id === characterId);
    if (!char) return null;

    // 勾选该角色名下宝宝开启聊天能力，以便家庭群聊自动带入宝宝视角
    const kids = getChildrenForCharacter(characterId);
    for (const kid of kids) {
      if (!kid.chatEnabled) {
        updateChildProfile(kid.id, { chatEnabled: true });
      }
    }

    const existing = groupChats.value.find(
      (g) => g.memberIds.includes(characterId) && g.name.includes('小家')
    );
    if (existing) return existing.id;

    const created = createGroupChat(`${char.name}的小家群`, [characterId]);
    return created.id;
  }

  function syncFamilyProgressByPhoneTime() {
    const effectiveNow = getEffectiveNow(timeSettings.value).getTime();

    // 1. 推进孕期 / 收养流程（小手机时间约每 6 小时推进 100% 当前阶段，最多自动推进到孕晚期等待迎接新生命）
    for (const [charId, fam] of Object.entries(islandFamilyByChar.value)) {
      if (fam.contraceptionStatus !== 'pregnant' && fam.contraceptionStatus !== 'adopting') {
        continue;
      }
      const prevAt = fam.lastProgressAt ?? fam.startedAt ?? effectiveNow;
      const elapsedHours = Math.max(0, (effectiveNow - prevAt) / (60 * 60 * 1000));
      if (elapsedHours < 0.25) continue;

      const gain = Math.min(95, elapsedHours * 16);
      let nextStage = fam.stage;
      let nextProgress = fam.stageProgress + gain;

      while (nextProgress >= 100 && nextStage !== 'late') {
        const stepped = getNextPregnancyStage(nextStage);
        if (stepped === 'birth') break;
        nextStage = stepped;
        nextProgress -= 100;
      }
      if (nextStage === 'late') {
        nextProgress = Math.min(100, nextProgress);
      }

      const char = characters.value.find((c) => c.id === charId);
      const userMask = resolveCharacterEffectiveMask(charId);
      const userName = userMask?.name?.trim() || '你';
      const nextStateBase: IslandPairFamilyState = {
        ...fam,
        stage: nextStage,
        stageProgress: Math.round(nextProgress),
        lastProgressAt: effectiveNow,
        updatedAt: Date.now(),
      };
      const reaction = char ? buildPregnancyReaction(nextStateBase, char, userName) : null;
      savePairFamilyState({
        ...nextStateBase,
        lastReactionText: reaction?.reactionText ?? fam.lastReactionText,
      });
    }

    // 2. 推进宝宝阶段成长（每 24 小时手机有效时间约成长 100% 阶段进度）
    let childChanged = false;
    const nextKids = islandChildren.value.map((kid) => {
      const prevAt = kid.lastProgressAt || kid.bornAt || effectiveNow;
      const elapsedHours = Math.max(0, (effectiveNow - prevAt) / (60 * 60 * 1000));
      if (elapsedHours < 0.5) return kid;

      childChanged = true;
      const gain = Math.min(85, elapsedHours * 4.5);
      let nextStage = kid.stage;
      let nextProgress = kid.stageProgress + gain;
      const candidateNext = getNextChildStage(nextStage);
      if (nextProgress >= 100 && candidateNext) {
        nextStage = candidateNext;
        nextProgress = Math.min(95, nextProgress - 100);
      } else {
        nextProgress = Math.min(100, nextProgress);
      }
      const nextAvatar =
        nextStage !== kid.stage && kid.avatar.startsWith('data:image/svg+xml')
          ? getDefaultChildAvatar(nextStage, kid.gender)
          : kid.avatar;

      return {
        ...kid,
        stage: nextStage,
        stageProgress: Math.round(nextProgress),
        avatar: nextAvatar,
        lastProgressAt: effectiveNow,
        updatedAt: Date.now(),
      };
    });
    if (childChanged) {
      islandChildren.value = nextKids;
    }
  }

  function appendFaceToFaceInteraction(
    characterId: string,
    turns: IslandFaceToFaceTurn[],
    distilledSummary: string,
    options?: {
      locationLabel?: string;
      kaomoji?: string;
      isHighlight?: boolean;
      highlightTitle?: string;
    }
  ) {
    const existing = islandFaceToFaceByChar.value[characterId] ?? [];
    islandFaceToFaceByChar.value = {
      ...islandFaceToFaceByChar.value,
      [characterId]: [...existing, ...turns].slice(-40),
    };

    const char = characters.value.find((c) => c.id === characterId);
    if (!char || !distilledSummary.trim()) return;

    // 严格遵守边界：面对面对话本体保留在岛屿卡片，仅通过记忆库与线上聊天/线下剧情互通
    const archive = ensureActiveArchive(characterId);
    const now = Date.now();
    const stmId = createId('stm_f2f');
    const stm: ShortTermMemory = {
      id: stmId,
      archiveId: archive.id,
      characterId,
      sourceType: 'island',
      sourceChatId: `island_f2f_${characterId}`,
      sourceChatTitle: '我的小岛 · 面对面互动',
      summary: distilledSummary,
      messageCount: turns.length,
      rawBindingId: `f2f_${now}`,
      createdAt: now,
    };

    const existingIdx = archive.indexedMemories.find(
      (m) => m.themeTitle === '小岛面对面互动记忆'
    );
    const loc = options?.locationLabel || '我的小岛';
    const nextIdxList: IndexedMemory[] = existingIdx
      ? archive.indexedMemories.map((m) =>
          m.id === existingIdx.id
            ? {
                ...m,
                summary: `${m.summary}；${distilledSummary}`.slice(-280),
                keywords: Array.from(new Set([...m.keywords, '面对面', loc])).slice(0, 12),
                recallCount: m.recallCount + 1,
                lastRecalledAt: now,
                shortTermIds: [stmId, ...m.shortTermIds].slice(0, 20),
                updatedAt: now,
              }
            : m
        )
      : [
          {
            id: createId('idx_f2f'),
            archiveId: archive.id,
            characterId,
            source: 'chat',
            themeTitle: '小岛面对面互动记忆',
            summary: distilledSummary,
            keywords: ['小岛', '面对面', loc],
            valence: 0.78,
            arousal: 0.65,
            emotionLabel: '亲近',
            weight: 0.76,
            decayRate: 0.03,
            recallCount: 1,
            lastRecalledAt: now,
            shortTermIds: [stmId],
            rawBindings: [],
            createdAt: now,
            updatedAt: now,
          },
          ...archive.indexedMemories,
        ];

    saveArchive({
      ...archive,
      shortTermMemories: [stm, ...archive.shortTermMemories],
      indexedMemories: nextIdxList,
    });

    if (options?.isHighlight) {
      addMuseumExhibit({
        characterId: char.id,
        characterName: char.name,
        category: 'interaction',
        title: options.highlightTitle || '面对面亲密时刻',
        description: distilledSummary,
        locationLabel: loc,
        kaomoji: options.kaomoji,
      });
    }
  }

  function markIslandLeftNow() {
    islandLastLeftAt.value = Date.now();
  }

  function consumeIslandAbsenceDuration(): number {
    const prev = islandLastLeftAt.value || 0;
    const now = Date.now();
    islandLastLeftAt.value = 0;
    if (!prev || now < prev) return 0;
    return now - prev;
  }

  // ==========================================
  // 通讯录角色单向关系网（A -> B）
  // ==========================================

  function saveCharacterRelation(
    input: Omit<CharacterRelationEdge, 'id' | 'updatedAt'> & { id?: string }
  ): CharacterRelationEdge | null {
    if (!input.fromCharId || !input.toCharId || input.fromCharId === input.toCharId) {
      return null;
    }
    const existingIdx = characterRelations.value.findIndex(
      (edge) =>
        (input.id && edge.id === input.id) ||
        (edge.fromCharId === input.fromCharId && edge.toCharId === input.toCharId)
    );
    const now = Date.now();
    const record: CharacterRelationEdge = {
      id:
        existingIdx >= 0
          ? characterRelations.value[existingIdx].id
          : input.id || createId('rel'),
      fromCharId: input.fromCharId,
      toCharId: input.toCharId,
      callName: input.callName.trim(),
      relationLabel: input.relationLabel.trim() || '认识的人',
      attitudeNote: input.attitudeNote.trim(),
      closeness: Math.max(1, Math.min(100, Math.round(input.closeness || 50))),
      updatedAt: now,
    };
    if (existingIdx >= 0) {
      characterRelations.value = characterRelations.value.map((item, idx) =>
        idx === existingIdx ? record : item
      );
    } else {
      characterRelations.value = [record, ...characterRelations.value];
    }
    return record;
  }

  function deleteCharacterRelation(edgeId: string) {
    characterRelations.value = characterRelations.value.filter((edge) => edge.id !== edgeId);
  }

  function getOutgoingRelationsForCharacter(characterId: string): CharacterRelationEdge[] {
    return characterRelations.value.filter((edge) => edge.fromCharId === characterId);
  }

  function getIncomingRelationsForCharacter(characterId: string): CharacterRelationEdge[] {
    return characterRelations.value.filter((edge) => edge.toCharId === characterId);
  }

  // ==========================================
  // 圈子 APP 动态存储与记忆库双向同步
  // ==========================================

  function recordMomentsInteractionToMemory(params: {
    characterIds: string[];
    title: string;
    summary: string;
    keywords?: string[];
  }) {
    const cleanSummary = params.summary.trim();
    if (!cleanSummary) return;
    const uniqueCharIds = Array.from(new Set(params.characterIds.filter(Boolean)));
    const now = Date.now();

    for (const charId of uniqueCharIds) {
      const exists = characters.value.some((c) => c.id === charId);
      if (!exists) continue;

      const archive = ensureActiveArchive(charId);
      const stmId = createId('stm_moments');
      const stm: ShortTermMemory = {
        id: stmId,
        archiveId: archive.id,
        characterId: charId,
        sourceType: 'moments',
        sourceChatId: 'moments_feed',
        sourceChatTitle: '圈子动态',
        summary: `${params.title}：${cleanSummary}`,
        messageCount: 1,
        rawBindingId: `moments_${now}`,
        createdAt: now,
      };

      const existingIdx = archive.indexedMemories.find(
        (m) => m.themeTitle === '圈子动态与互动记忆'
      );
      const nextKeywords = Array.from(
        new Set([
          ...(existingIdx?.keywords ?? []),
          '圈子',
          '朋友圈',
          ...(params.keywords ?? []),
        ])
      ).slice(0, 14);

      const nextIdxList: IndexedMemory[] = existingIdx
        ? archive.indexedMemories.map((m) =>
            m.id === existingIdx.id
              ? {
                  ...m,
                  summary: `${m.summary}\n· ${params.title}：${cleanSummary}`.slice(-480),
                  keywords: nextKeywords,
                  recallCount: m.recallCount + 1,
                  lastRecalledAt: now,
                  shortTermIds: [stmId, ...m.shortTermIds].slice(0, 24),
                  updatedAt: now,
                }
              : m
          )
        : [
            {
              id: createId('idx_moments'),
              archiveId: archive.id,
              characterId: charId,
              source: 'chat',
              themeTitle: '圈子动态与互动记忆',
              summary: `${params.title}：${cleanSummary}`,
              keywords: nextKeywords,
              valence: 0.72,
              arousal: 0.56,
              emotionLabel: '日常共鸣',
              weight: 0.78,
              decayRate: 0.03,
              recallCount: 1,
              lastRecalledAt: now,
              shortTermIds: [stmId],
              rawBindings: [],
              createdAt: now,
              updatedAt: now,
            },
            ...archive.indexedMemories,
          ];

      saveArchive({
        ...archive,
        shortTermMemories: [stm, ...archive.shortTermMemories],
        indexedMemories: nextIdxList,
      });
    }
  }

  function addMomentsPost(post: MomentsPost) {
    momentsPosts.value = [post, ...momentsPosts.value].slice(0, 120);
    const involvedIds = new Set<string>();
    if (post.authorType === 'character') {
      involvedIds.add(post.authorId);
    } else {
      // 用户发布的动态，同步进入与用户已有关系/全部通讯录角色的近期圈子感知中
      for (const c of characters.value) {
        involvedIds.add(c.id);
      }
    }
    const locSuffix = post.location ? `（${post.location}）` : '';
    const imgSuffix = post.images.length > 0 ? ` [配图 ${post.images.length} 张]` : '';
    recordMomentsInteractionToMemory({
      characterIds: Array.from(involvedIds),
      title: `${post.authorName}发布了圈子动态`,
      summary: `${post.content}${imgSuffix}${locSuffix}`,
      keywords: [post.authorName, ...(post.location ? [post.location] : [])],
    });
  }

  function toggleMomentsLike(
    postId: string,
    actor: { actorType: 'user' | 'character'; actorId: string; actorName: string }
  ): boolean {
    const post = momentsPosts.value.find((p) => p.id === postId);
    if (!post) return false;
    const alreadyLiked = post.likes.some(
      (l) => l.actorType === actor.actorType && l.actorId === actor.actorId
    );
    const now = Date.now();
    let added = false;

    momentsPosts.value = momentsPosts.value.map((p) => {
      if (p.id !== postId) return p;
      if (alreadyLiked) {
        return {
          ...p,
          likes: p.likes.filter(
            (l) => !(l.actorType === actor.actorType && l.actorId === actor.actorId)
          ),
        };
      }
      added = true;
      const likeItem: MomentsLike = {
        actorType: actor.actorType,
        actorId: actor.actorId,
        actorName: actor.actorName,
        createdAt: now,
      };
      return {
        ...p,
        likes: [...p.likes, likeItem],
      };
    });

    if (added) {
      const syncIds: string[] = [];
      if (post.authorType === 'character') syncIds.push(post.authorId);
      if (actor.actorType === 'character') syncIds.push(actor.actorId);
      if (syncIds.length > 0) {
        recordMomentsInteractionToMemory({
          characterIds: syncIds,
          title: `${actor.actorName}点赞了${post.authorName}的圈子`,
          summary: `对「${post.content.slice(0, 36)}」点了个赞`,
          keywords: [actor.actorName, post.authorName, '点赞'],
        });
      }
    }
    return added;
  }

  function addMomentsComment(postId: string, comment: MomentsComment) {
    const post = momentsPosts.value.find((p) => p.id === postId);
    if (!post) return;

    momentsPosts.value = momentsPosts.value.map((p) =>
      p.id === postId
        ? {
            ...p,
            comments: [...p.comments, comment],
          }
        : p
    );

    const syncIds = new Set<string>();
    if (post.authorType === 'character') syncIds.add(post.authorId);
    if (comment.authorType === 'character') syncIds.add(comment.authorId);
    if (comment.replyToType === 'character' && comment.replyToId) {
      syncIds.add(comment.replyToId);
    }

    const replyTag = comment.replyToName ? `回复 ${comment.replyToName}：` : '';
    recordMomentsInteractionToMemory({
      characterIds: Array.from(syncIds),
      title: `${comment.authorName}评论了${post.authorName}的圈子`,
      summary: `${replyTag}${comment.content}（原动态：${post.content.slice(0, 32)}）`,
      keywords: [
        comment.authorName,
        post.authorName,
        ...(comment.replyToName ? [comment.replyToName] : []),
      ],
    });
  }

  function deleteMomentsPost(postId: string) {
    momentsPosts.value = momentsPosts.value.filter((p) => p.id !== postId);
  }

  function deleteMomentsComment(postId: string, commentId: string) {
    momentsPosts.value = momentsPosts.value.map((p) =>
      p.id === postId
        ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
        : p
    );
  }

  function clearAllMomentsPosts() {
    momentsPosts.value = [];
  }

  function updateMomentsActivityMeta(patch: Partial<MomentsActivityMeta>) {
    momentsActivityMeta.value = {
      ...momentsActivityMeta.value,
      ...patch,
    };
  }

  // ==========================================
  // 「他的陪伴」卡片式空间状态管理与记忆联动
  // ==========================================

  function getCompanionBundle(characterId: string): CompanionCharacterBundle {
    return companionState.value.byChar[characterId] ?? createEmptyCompanionBundle();
  }

  function patchCompanionBundle(
    characterId: string,
    updater: (prev: CompanionCharacterBundle) => CompanionCharacterBundle
  ) {
    const prev = getCompanionBundle(characterId);
    const nextBundle = updater(prev);
    companionState.value = {
      ...companionState.value,
      byChar: {
        ...companionState.value.byChar,
        [characterId]: nextBundle,
      },
    };
  }

  function setCompanionSelectedCharacterId(characterId: string | null) {
    companionState.value = {
      ...companionState.value,
      selectedCharacterId: characterId,
    };
  }

  function updateCompanionObservation(
    characterId: string,
    observation: CompanionObservationState
  ) {
    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      observation,
    }));
  }

  function updateCompanionCozyRoom(
    characterId: string,
    cozyRoom: CompanionCozyRoom | null
  ) {
    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      cozyRoom,
    }));
  }

  function markCompanionDraftFollowedUp(characterId: string, draftId: string) {
    patchCompanionBundle(characterId, (prev) => {
      if (!prev.observation) return prev;
      return {
        ...prev,
        observation: {
          ...prev.observation,
          deletedDrafts: prev.observation.deletedDrafts.map((d) =>
            d.id === draftId ? { ...d, followedUp: true } : d
          ),
        },
      };
    });
  }

  function setCompanionActiveDate(
    characterId: string,
    session: CompanionDateSession | null
  ) {
    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      activeDate: session,
    }));
  }

  function addCompanionPolaroid(characterId: string, stub: CompanionPolaroidStub) {
    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      polaroids: [stub, ...prev.polaroids].slice(0, 60),
    }));
  }

  function archiveCompanionPolaroidToMemory(
    characterId: string,
    stub: CompanionPolaroidStub
  ) {
    const char = characters.value.find((c) => c.id === characterId);
    if (!char) return;
    const archive = ensureActiveArchive(characterId);
    const now = Date.now();
    const stmId = createId('stm_date');
    const summary = `一起去了「${stub.spotName}」（${stub.dateLabel} · ${stub.weatherLabel}）：${stub.summary}。TA 说：“${stub.quote}”`;
    const stm: ShortTermMemory = {
      id: stmId,
      archiveId: archive.id,
      characterId,
      sourceType: 'island',
      sourceChatId: `companion_date_${characterId}`,
      sourceChatTitle: `他的陪伴 · ${stub.spotName}`,
      summary,
      messageCount: 1,
      rawBindingId: `date_${stub.id}`,
      createdAt: now,
    };
    const nextIdx: IndexedMemory = {
      id: createId('idx_date'),
      archiveId: archive.id,
      characterId,
      source: 'chat',
      themeTitle: `${stub.spotName}约会纪念`,
      summary,
      keywords: [stub.spotName, '约会', stub.weatherLabel],
      valence: 0.85,
      arousal: 0.68,
      emotionLabel: '心动纪念',
      weight: 0.84,
      decayRate: 0.02,
      recallCount: 1,
      lastRecalledAt: now,
      shortTermIds: [stmId],
      rawBindings: [],
      createdAt: now,
      updatedAt: now,
    };
    saveArchive({
      ...archive,
      shortTermMemories: [stm, ...archive.shortTermMemories],
      indexedMemories: [nextIdx, ...archive.indexedMemories],
    });
    addMuseumExhibit({
      characterId: char.id,
      characterName: char.name,
      category: 'date',
      title: `${stub.spotName} · ${stub.ticketNo}`,
      description: summary,
      locationLabel: stub.spotName,
      kaomoji: '♡',
    });
  }

  function addCompanionDiary(characterId: string, diary: CompanionDiaryEntry) {
    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      diaries: [diary, ...prev.diaries].slice(0, 60),
    }));
  }

  function addCompanionHighlight(characterId: string, item: CompanionHighlightItem) {
    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      highlights: [item, ...prev.highlights].slice(0, 80),
    }));
  }

  function addCompanionKeepsake(characterId: string, item: CompanionKeepsakeItem) {
    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      keepsakes: [item, ...prev.keepsakes].slice(0, 60),
    }));
  }

  function setCompanionActiveScript(
    characterId: string,
    run: CompanionScriptRun | null
  ) {
    patchCompanionBundle(characterId, (prev) => {
      let nextHistory = prev.scriptHistory;
      if (run && run.status === 'ended') {
        const exists = prev.scriptHistory.some((r) => r.id === run.id);
        nextHistory = exists
          ? prev.scriptHistory.map((r) => (r.id === run.id ? run : r))
          : [run, ...prev.scriptHistory].slice(0, 30);
      }
      return {
        ...prev,
        activeScript: run,
        scriptHistory: nextHistory,
      };
    });
  }

  function archiveCompanionScriptEnding(characterId: string, runId: string): boolean {
    const char = characters.value.find((c) => c.id === characterId);
    if (!char) return false;
    const bundle = getCompanionBundle(characterId);
    const target =
      (bundle.activeScript?.id === runId ? bundle.activeScript : undefined) ??
      bundle.scriptHistory.find((r) => r.id === runId);
    if (!target || target.archivedToMemory) return false;

    const archive = ensureActiveArchive(characterId);
    const now = Date.now();
    const stmId = createId('stm_script');
    const summaryText = `共同经历了「${target.themeTitle}」剧本局（结局：${target.endingTitle || '未完待续'}）：${target.endingSummary || target.synopsis}`;
    const stm: ShortTermMemory = {
      id: stmId,
      archiveId: archive.id,
      characterId,
      sourceType: 'island',
      sourceChatId: `companion_script_${target.id}`,
      sourceChatTitle: `突发剧本局 · ${target.themeTitle}`,
      summary: summaryText,
      messageCount: target.turns.length,
      rawBindingId: `script_${target.id}`,
      createdAt: now,
    };
    const nextIdx: IndexedMemory = {
      id: createId('idx_script'),
      archiveId: archive.id,
      characterId,
      source: 'chat',
      themeTitle: `剧本回忆：${target.themeTitle}`,
      summary: summaryText,
      keywords: [target.themeTitle, '剧本', target.endingTitle || '陪伴'].filter(Boolean),
      valence: 0.82,
      arousal: 0.74,
      emotionLabel: '共同冒险',
      weight: 0.86,
      decayRate: 0.02,
      recallCount: 1,
      lastRecalledAt: now,
      shortTermIds: [stmId],
      rawBindings: [],
      createdAt: now,
      updatedAt: now,
    };
    saveArchive({
      ...archive,
      shortTermMemories: [stm, ...archive.shortTermMemories],
      indexedMemories: [nextIdx, ...archive.indexedMemories],
    });

    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      activeScript:
        prev.activeScript?.id === runId
          ? { ...prev.activeScript, archivedToMemory: true }
          : prev.activeScript,
      scriptHistory: prev.scriptHistory.map((r) =>
        r.id === runId ? { ...r, archivedToMemory: true } : r
      ),
    }));
    return true;
  }

  function setCompanionBlindbox(
    characterId: string,
    blindbox: CompanionBlindboxDaily | null
  ) {
    patchCompanionBundle(characterId, (prev) => ({
      ...prev,
      blindbox,
    }));
  }

  async function exportFullDeviceBackup(): Promise<{
    jsonText: string;
    stats: {
      keyCount: number;
      characterCount: number;
      messageCount: number;
      archiveCount: number;
    };
  }> {
    await flushAllPendingWrites();
    const idbEntries = await idbReadAllEntries();
    const entries: Record<string, unknown> = {};

    for (const [k, raw] of Object.entries(idbEntries)) {
      try {
        entries[k] = JSON.parse(raw);
      } catch {
        entries[k] = raw;
      }
    }

    const knownKeys = [
      ...Object.values(STORAGE_KEYS),
      ...XUBUXUE_STORAGE_KEYS,
      ...MUSIC_STORAGE_KEYS,
      'mini_phone_simulator_worlds_v1',
      'mini_phone_simulator_branches_v1',
    ];
    for (const key of knownKeys) {
      if (entries[key] !== undefined) continue;
      try {
        const lsVal = window.localStorage.getItem(key);
        if (lsVal !== null) {
          try {
            entries[key] = JSON.parse(lsVal);
          } catch {
            entries[key] = lsVal;
          }
        }
      } catch {
        // ignore
      }
    }

    const singleCount = Object.values(singleChats.value).reduce((s, list) => s + list.length, 0);
    const storyCount = Object.values(storyChats.value).reduce((s, list) => s + list.length, 0);
    const groupCount = groupChats.value.reduce((s, g) => s + g.messages.length, 0);
    const archiveCount = Object.values(memoryArchives.value).reduce((s, list) => s + list.length, 0);

    const payload = {
      kind: 'mini_phone_full_backup',
      version: 1,
      exportedAt: Date.now(),
      entries,
    };

    return {
      jsonText: JSON.stringify(payload),
      stats: {
        keyCount: Object.keys(entries).length,
        characterCount: characters.value.length,
        messageCount: singleCount + storyCount + groupCount,
        archiveCount,
      },
    };
  }

  async function importFullDeviceBackup(
    rawText: string
  ): Promise<{ ok: boolean; error?: string; restoredKeys: number }> {
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: '备份文件不是有效的 JSON 对象', restoredKeys: 0 };
      }

      const rawEntries =
        parsed.kind === 'mini_phone_full_backup' && parsed.entries && typeof parsed.entries === 'object'
          ? (parsed.entries as Record<string, unknown>)
          : parsed;

      const validEntries = Object.entries(rawEntries).filter(([k]) =>
        k.startsWith('mini_phone_')
      );
      if (validEntries.length === 0) {
        return { ok: false, error: '未在文件中检测到有效的小手机整机备份数据', restoredKeys: 0 };
      }

      for (const [key, val] of validEntries) {
        const rawJson = typeof val === 'string' && key === STORAGE_KEYS.musicToolboxSeeded
          ? val
          : JSON.stringify(val);
        await enqueuePersistRaw(key, rawJson);
      }

      await flushAllPendingWrites();
      await hydrateAppStoreFromIdb({ forceReload: true });
      await hydrateXuBuXueFromIdb({ forceReload: true });
      await hydrateMusicPlayerFromIdb({ forceReload: true });
      await refreshStorageMetrics();

      return { ok: true, restoredKeys: validEntries.length };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '备份文件解析失败',
        restoredKeys: 0,
      };
    }
  }

  async function cleanupStorageMirrors(): Promise<{ freedBytes: number }> {
    const knownKeys = [
      ...Object.values(STORAGE_KEYS),
      ...XUBUXUE_STORAGE_KEYS,
      ...MUSIC_STORAGE_KEYS,
      'mini_phone_simulator_worlds_v1',
      'mini_phone_simulator_branches_v1',
    ];
    const freedBytes = pruneOversizedLocalStorageMirrors(knownKeys);
    await refreshStorageMetrics();
    return { freedBytes };
  }

  return {
    isStoreHydrated,
    storageAlert,
    storageMetrics,
    dismissStorageAlert,
    refreshStorageMetrics,
    ensurePersistentStoragePermission,
    exportFullDeviceBackup,
    importFullDeviceBackup,
    cleanupStorageMirrors,
    worldBooks,
    characters,
    singleChats,
    groupChats,
    storyChats,
    storyThemeByChar,
    memoryArchives,
    activeArchiveByChar,
    aiSettings,
    chatApiProfiles,
    activeChatApiId,
    activeChatApiProfile,
    imageApiSettings,
    voiceApiSettings,
    presets,
    chatPresets,
    storyPresets,
    activePresetId,
    activeChatPresetId: activePresetId,
    activeStoryPresetId,
    activePreset,
    activeChatPreset,
    activeStoryPreset,
    stickers,
    globalThemes,
    activeGlobalThemeId,
    activeGlobalTheme,
    activeThemePalette,
    chatThemes,
    chatThemeByChar,
    customWidgets,
    customAppIcons,
    mistSplashSettings,
    desktopPages,
    timeSettings,
    userMasks,
    maskByChar,
    maskByGroup,
    globalMask,
    globalRegexRules,
    quickReplySets,
    tokenUsageLogs,
    tavernSettings,
    saveWorldBook,
    deleteWorldBook,
    saveCharacter,
    deleteCharacter,
    getArchivesForCharacter,
    ensureActiveArchive,
    createMemoryArchive,
    setActiveArchive,
    saveArchive,
    deleteMemoryArchive,
    updateArchiveThreshold,
    boostMatchingMemoriesForCharacter,
    summarizeSingleChatForCharacter,
    summarizeGroupChatForMembers,
    summarizeStoryChatForCharacter,
    appendSingleRichMessage,
    appendSingleMessage,
    createGroupChat,
    deleteGroupChat,
    appendGroupRichMessage,
    appendGroupMessage,
    getCharacterStoryTheme,
    setCharacterStoryTheme,
    appendStoryMessage,
    updateStoryMessage,
    updateStoryMessageTranslation,
    deleteStoryMessage,
    recallStoryMessageFrom,
    addStoryRegeneratedVariant,
    switchStoryVariant,
    updateChatMessage,
    deleteChatMessage,
    recallChatMessageFrom,
    addMessageRegeneratedVariant,
    switchMessageVariant,
    addSticker,
    deleteSticker,
    saveChatApiProfile,
    deleteChatApiProfile,
    setActiveChatApi,
    savePreset,
    deletePreset,
    setActivePreset,
    saveGlobalTheme,
    deleteGlobalTheme,
    setActiveGlobalTheme,
    saveChatTheme,
    deleteChatTheme,
    getCharacterChatThemeId,
    getCharacterChatTheme,
    setCharacterChatTheme,
    getRoomChatThemeId,
    getRoomChatTheme,
    setRoomChatTheme,
    saveCustomWidget,
    deleteCustomWidget,
    setCustomAppIcon,
    resetCustomAppIcon,
    updateMistSplashSettings,
    resetMistSplashSettings,
    getDesktopItemCellCost,
    getDesktopPageUsedCells,
    addDesktopPage,
    removeEmptyDesktopPage,
    addWidgetToDesktop,
    removeDesktopWidgetInstance,
    placeDesktopItemAtCell,
    stepDesktopItem,
    moveDesktopItemWithinPage,
    moveDesktopItemToPage,
    setTimeMode,
    toggleExclusiveTimeSwitch,
    setVirtualDateTime,
    advanceVirtualTime,
    advanceVirtualTimeToNextMorning,
    saveUserMask,
    deleteUserMask,
    setGlobalUserMask,
    toggleGlobalUserMask,
    getCharacterBoundMaskId,
    setCharacterBoundMask,
    resolveCharacterEffectiveMask,
    getGroupBoundMaskId,
    setGroupBoundMask,
    resolveGroupEffectiveMask,
    saveGlobalRegexRule,
    deleteGlobalRegexRule,
    moveGlobalRegexRule,
    saveQuickReplySet,
    deleteQuickReplySet,
    getEffectiveQuickRepliesForCharacter,
    recordTokenUsage,
    clearTokenUsageLogs,
    updateTavernSettings,
    upsertPermanentMemory,
    deletePermanentMemory,
    upsertIndexedMemory,
    deleteIndexedMemory,
    upsertShortTermMemory,
    deleteShortTermMemory,
    hasCharacterInteracted,
    toolboxApps,
    toolboxAppData,
    saveToolboxApp,
    deleteToolboxApp,
    isToolPinnedToDesktop,
    pinToolToDesktop,
    unpinToolFromDesktop,
    removeDesktopToolInstance,
    getToolboxAppStorage,
    setToolboxAppStorageKey,
    removeToolboxAppStorageKey,
    clearToolboxAppStorage,
    zcodeProjects,
    zcodeSkinMode,
    saveZCodeProject,
    deleteZCodeProject,
    setZCodeSkinMode,
    islandGuestIds,
    islandCharacterStates,
    islandUserState,
    toggleIslandGuest,
    setIslandCharacterState,
    setIslandUserState,
    removeIslandCharacterState,
    recordIslandEventToMemoryAndChat,
    globalBehaviorPolicy,
    characterBehaviorOverrides,
    updateGlobalBehaviorPolicy,
    resetGlobalBehaviorToPreset,
    getCharacterBehaviorOverride,
    setCharacterBehaviorOverride,
    resetCharacterBehaviorToGlobal,
    resetCharacterBehaviorActionsToPreset,
    resolveEffectiveBehaviorPolicy,
    islandFamilyByChar,
    islandChildren,
    islandMuseumExhibits,
    islandFaceToFaceByChar,
    islandChildChats,
    islandLastLeftAt,
    addMuseumExhibit,
    recordFamilyMilestoneToMemory,
    getChildrenForCharacter,
    getPairFamilyState,
    toggleTryingToConceive,
    startPregnancyOrAdoption,
    triggerPrenatalCheckup,
    advancePregnancyOrAdoptionStage,
    updateChildProfile,
    advanceChildStage,
    careForChild,
    appendChildChatMessage,
    ensureFamilyGroupChatForChar,
    syncFamilyProgressByPhoneTime,
    appendFaceToFaceInteraction,
    markIslandLeftNow,
    consumeIslandAbsenceDuration,
    characterRelations,
    saveCharacterRelation,
    deleteCharacterRelation,
    getOutgoingRelationsForCharacter,
    getIncomingRelationsForCharacter,
    momentsPosts,
    momentsActivityMeta,
    addMomentsPost,
    toggleMomentsLike,
    addMomentsComment,
    deleteMomentsPost,
    deleteMomentsComment,
    clearAllMomentsPosts,
    updateMomentsActivityMeta,
    recordMomentsInteractionToMemory,
    storyRoomSettingsByChar,
    getStoryRoomSettings,
    updateStoryRoomSettings,
    activeSingleChatRoomId,
    pendingOpenSingleChatId,
    proactiveUnreadByChar,
    lastChatActivityRealAtByChar,
    proactiveConsecutiveByChar,
    lastProactiveGlobalAt,
    isChatAiBusy,
    setActiveSingleChatRoomId,
    requestOpenSingleChat,
    consumePendingOpenSingleChat,
    consumePendingSingleChatPrefill,
    recordProactiveDelivery,
    clearProactiveUnread,
    companionState,
    getCompanionBundle,
    setCompanionSelectedCharacterId,
    updateCompanionObservation,
    updateCompanionCozyRoom,
    markCompanionDraftFollowedUp,
    setCompanionActiveDate,
    addCompanionPolaroid,
    archiveCompanionPolaroidToMemory,
    addCompanionDiary,
    addCompanionHighlight,
    addCompanionKeepsake,
    setCompanionActiveScript,
    archiveCompanionScriptEnding,
    setCompanionBlindbox,
    characterVariableStates,
    getCharacterVariableState,
    resolveCharacterVarValues,
    saveCharacterVariableDefs,
    setCharacterVarSyncMode,
    setCharacterVarManual,
    toggleCharacterVarLock,
    resetCharacterVarsToDefault,
    applyAiVariableUpdates,
    storyBeautifyPresets,
    activeGlobalStoryBeautifyId,
    activeGlobalStoryBeautify,
    storyBeautifyByChar,
    saveStoryBeautifyPreset,
    deleteStoryBeautifyPreset,
    setGlobalStoryBeautify,
    getCharacterStoryBeautifyId,
    setCharacterStoryBeautify,
    resolveEffectiveStoryBeautifyPreset,
    simulatorThemes,
    activeGlobalSimulatorThemeId,
    activeGlobalSimulatorTheme,
    simulatorThemeByWorld,
    saveSimulatorTheme,
    deleteSimulatorTheme,
    setGlobalSimulatorTheme,
    getSimulatorWorldThemeId,
    setSimulatorWorldTheme,
    resolveEffectiveSimulatorTheme,
    spiritMessages,
    appendSpiritMessage,
    updateSpiritMessage,
    clearSpiritMessages,
  };
}
