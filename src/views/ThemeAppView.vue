<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Activity,
  Aperture,
  BookOpen,
  Brain,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Contact,
  Download,
  Droplets,
  Feather,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  Palette,
  Plus,
  Regex,
  RotateCcw,
  Settings,
  Smile,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  User,
  Users,
  VenetianMask,
  Wrench,
  Zap,
} from 'lucide-vue-next';
import DesktopWidgetCard from '../components/DesktopWidgetCard.vue';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import { createId, parseWidgetSpan, SPLASH_EFFECT_PRESETS, useAppStore } from '../composables/useAppStore';
import type {
  ChatBubbleLayoutStyle,
  ChatThemePreset,
  CustomWidgetTemplate,
  DesktopIconVisualStyle,
  ExtractedThemeMediaItem,
  GlobalButtonShapeStyle,
  GlobalCardSurfaceStyle,
  GlobalThemePreset,
  SplashEffectId,
  VenusBeautifyScope,
} from '../types/models';
import { OFFICIAL_BRAND_ICON } from '../utils/brandIcons';
import type { HomeAppId } from '../types/navigation';
import {
  CHAT_BUBBLE_PRESET_TEMPLATES,
  CHAT_THEME_STARTER_CSS,
  compileGlobalBeautifyTheme,
  convertSillyTavernThemeToPresets,
  DEFAULT_CHAT_VISUAL,
  DEFAULT_GLOBAL_VISUAL,
  detectSillyTavernThemeJson,
  exportChatThemeJson,
  exportGlobalThemeJson,
  extractMediaAssetsFromThemePreset,
  GLOBAL_BEAUTIFY_SNIPPETS,
  GLOBAL_FONT_PRESETS,
  isSafeCssGradient,
  isSafeMediaUrl,
  parseChatThemeImportJson,
  parseGlobalThemeImportJson,
  resolveChatVisual,
  resolveThemePalette,
  WIDGET_STARTER_CSS,
  WIDGET_STARTER_HTML,
} from '../utils/themeCssEngine';

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'preview-splash'): void;
  (e: 'open-spirit', scope?: VenusBeautifyScope): void;
}>();

const {
  characters,
  groupChats,
  globalThemes,
  activeGlobalThemeId,
  activeThemePalette,
  chatThemes,
  customWidgets,
  customAppIcons,
  mistSplashSettings,
  saveGlobalTheme,
  deleteGlobalTheme,
  setActiveGlobalTheme,
  saveChatTheme,
  deleteChatTheme,
  getCharacterChatThemeId,
  setCharacterChatTheme,
  getRoomChatThemeId,
  setRoomChatTheme,
  saveCustomWidget,
  deleteCustomWidget,
  addWidgetToDesktop,
  setCustomAppIcon,
  resetCustomAppIcon,
  updateMistSplashSettings,
  resetMistSplashSettings,
} = useAppStore();

type ThemeTab = 'global' | 'chat' | 'widgets' | 'icons' | 'splash';
const activeTab = ref<ThemeTab>('global');
const notice = ref<{ ok: boolean; text: string } | null>(null);
const avatarErrorMap = ref<Record<string, boolean>>({});
const showGlobalCssEditor = ref(false);
const showChatCssEditor = ref(false);
const skinBindTargetTab = ref<'single' | 'group'>('single');

const APP_ICON_ITEMS: Array<{ id: HomeAppId; label: string }> = [
  { id: 'chat', label: '聊天' },
  { id: 'story', label: '剧情模式' },
  { id: 'contacts', label: '通讯录' },
  { id: 'worldbook', label: '世界书' },
  { id: 'memory', label: '记忆库' },
  { id: 'mask', label: '面具' },
  { id: 'theme', label: '主题美化' },
  { id: 'settings', label: '设置' },
  { id: 'regex', label: '正则工坊' },
  { id: 'quickreply', label: '快捷指令' },
  { id: 'promptlab', label: '上下文实验' },
  { id: 'toolbox', label: '工具箱' },
  { id: 'zcode', label: '工作吧' },
  { id: 'moments', label: '圈子' },
  { id: 'xubuxue', label: '学不学' },
  { id: 'spirit', label: '精灵' },
];
const iconFileInput = ref<HTMLInputElement | null>(null);
const uploadingIconAppId = ref<HomeAppId | null>(null);
const iconPreviewErrorMap = ref<Partial<Record<HomeAppId, boolean>>>({});

// Global theme editor
const editingGlobalId = ref<string>(
  activeGlobalThemeId.value || globalThemes.value[0]?.id || ''
);
const wallpaperFileInput = ref<HTMLInputElement | null>(null);
const globalThemeImportInput = ref<HTMLInputElement | null>(null);
const globalBeautifyFileInput = ref<HTMLInputElement | null>(null);

const selectedGlobalTheme = computed<GlobalThemePreset | null>(() => {
  return (
    globalThemes.value.find((t) => t.id === editingGlobalId.value) ??
    globalThemes.value[0] ??
    null
  );
});

const compiledPreviewGlobal = computed(() =>
  compileGlobalBeautifyTheme(selectedGlobalTheme.value, '#global-theme-preview-stage')
);

const selectedGlobalVisual = computed(() => compiledPreviewGlobal.value.visual);
const selectedGlobalPalette = computed(() => compiledPreviewGlobal.value.palette);
const selectedGlobalWallpaper = computed(() => compiledPreviewGlobal.value.wallpaperUrl);
const scopedPreviewGlobalCss = computed(() => compiledPreviewGlobal.value.scopedCss);

const previewThemeCssVars = computed<Record<string, string>>(() => {
  const p = selectedGlobalPalette.value;
  return {
    '--theme-outer': p.outer,
    '--theme-bg': p.bg,
    '--theme-surface': p.surface,
    '--theme-surface-soft': p.surfaceSoft,
    '--theme-surface-muted': p.surfaceMuted,
    '--theme-tint': p.tint,
    '--theme-tint-hover': p.tintHover,
    '--theme-border': p.border,
    '--theme-accent': p.accent,
    '--theme-accent-deep': p.accentDeep,
    '--theme-accent-border': p.accentBorder,
    '--theme-ink': p.ink,
    '--theme-ink-muted': p.inkMuted,
    '--theme-on-accent': p.onAccent,
  };
});

// Chat theme editor
const editingChatThemeId = ref<string>(chatThemes.value[0]?.id || '');
const chatWallpaperFileInput = ref<HTMLInputElement | null>(null);
const chatThemeImportInput = ref<HTMLInputElement | null>(null);

const selectedChatTheme = computed<ChatThemePreset | null>(() => {
  return (
    chatThemes.value.find((t) => t.id === editingChatThemeId.value) ??
    chatThemes.value[0] ??
    null
  );
});

const selectedChatVisual = computed(() => resolveChatVisual(selectedChatTheme.value));

// Extracted media gallery state (shared across Global / Chat / Icons tabs)
const failedMediaUrlMap = ref<Record<string, boolean>>({});
const mediaTargetAppMap = ref<Record<string, HomeAppId>>({});

const selectedGlobalExtractedMedia = computed<ExtractedThemeMediaItem[]>(() =>
  extractMediaAssetsFromThemePreset(selectedGlobalTheme.value)
);

const selectedChatExtractedMedia = computed<ExtractedThemeMediaItem[]>(() =>
  extractMediaAssetsFromThemePreset(selectedChatTheme.value)
);

const allExtractedThemeMedia = computed<ExtractedThemeMediaItem[]>(() => {
  const out: ExtractedThemeMediaItem[] = [];
  const seen = new Set<string>();
  const pushList = (list: ExtractedThemeMediaItem[]) => {
    for (const item of list) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      out.push(item);
    }
  };
  if (selectedGlobalTheme.value) {
    pushList(extractMediaAssetsFromThemePreset(selectedGlobalTheme.value));
  }
  if (selectedChatTheme.value) {
    pushList(extractMediaAssetsFromThemePreset(selectedChatTheme.value));
  }
  for (const g of globalThemes.value) {
    pushList(extractMediaAssetsFromThemePreset(g));
  }
  for (const c of chatThemes.value) {
    pushList(extractMediaAssetsFromThemePreset(c));
  }
  return out;
});

function getMediaTargetApp(url: string): HomeAppId {
  return mediaTargetAppMap.value[url] ?? 'chat';
}

function setMediaTargetApp(url: string, appId: string) {
  mediaTargetAppMap.value[url] = appId as HomeAppId;
}

function markMediaBroken(url: string) {
  failedMediaUrlMap.value[url] = true;
}

function formatMediaUrlCaption(url: string): string {
  if (url.startsWith('data:image/')) return '内嵌 Base64 图片';
  try {
    const parsed = new URL(url);
    return parsed.hostname + (parsed.pathname.length > 18 ? `${parsed.pathname.slice(0, 18)}…` : parsed.pathname);
  } catch {
    return url.slice(0, 32);
  }
}

function getPreviewIconClasses(): string {
  const iconStyle = selectedGlobalVisual.value.iconStyle;
  if (iconStyle === 'glass') {
    return 'border-theme-bg/75 bg-theme-surface/68 text-theme-ink backdrop-blur-md shadow-[0_6px_14px_rgba(46,58,70,0.10)]';
  }
  if (iconStyle === 'outline') {
    return 'border-theme-accent/70 bg-theme-bg/85 text-theme-accent-deep shadow-xs';
  }
  return 'border-theme-accent-border bg-theme-accent text-theme-on-accent';
}

function hasCustomGlobalIconFrame(): boolean {
  const v = selectedGlobalVisual.value;
  return Boolean(v.iconRadius !== 18 || v.iconBorderColor || v.iconBgColor || v.iconShadowCss);
}

function syncCompiledTokensToTheme() {
  if (!selectedGlobalTheme.value) return;
  const compiled = compiledPreviewGlobal.value;
  const nextPalette = { ...compiled.palette };
  const nextVisual = {
    ...DEFAULT_GLOBAL_VISUAL,
    ...compiled.visual,
  };
  selectedGlobalTheme.value.palette = nextPalette;
  selectedGlobalTheme.value.visual = nextVisual;
  if (compiled.wallpaperPatch) {
    selectedGlobalTheme.value.wallpaperUrl = compiled.wallpaperPatch;
  }
  saveGlobalTheme({ ...selectedGlobalTheme.value });
  setActiveGlobalTheme(selectedGlobalTheme.value.id);
  notice.value = { ok: true, text: `已提取「${compiled.formatLabel}」配色与外观到当前主题面板` };
}

function handleImportBeautifyTextFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !selectedGlobalTheme.value) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (!selectedGlobalTheme.value) return;
    selectedGlobalTheme.value.css = String(reader.result || '');
    saveGlobalTheme({ ...selectedGlobalTheme.value });
    setActiveGlobalTheme(selectedGlobalTheme.value.id);
    showGlobalCssEditor.value = true;
    notice.value = { ok: true, text: `已载入美化文件「${file.name}」并实时应用` };
  };
  reader.readAsText(file);
}

function applyExtractedMediaToDesktopWallpaper(url: string) {
  const target =
    selectedGlobalTheme.value ??
    globalThemes.value.find((t) => t.id === activeGlobalThemeId.value) ??
    globalThemes.value[0];
  if (!target) return;
  target.wallpaperUrl = url;
  saveGlobalTheme({ ...target });
  setActiveGlobalTheme(target.id);
  editingGlobalId.value = target.id;
  notice.value = { ok: true, text: `已将提取图片设为「${target.name}」的桌面壁纸` };
}

function applyExtractedMediaToChatWallpaper(url: string) {
  const target = selectedChatTheme.value ?? chatThemes.value[0];
  if (!target) return;
  editingChatThemeId.value = target.id;
  const nextVisual = {
    ...resolveChatVisual(target),
    wallpaperUrl: url,
  };
  target.visual = nextVisual;
  saveChatTheme({ ...target });
  notice.value = { ok: true, text: `已将提取图片设为「${target.name}」的聊天壁纸` };
}

function applyExtractedMediaToAppIcon(url: string) {
  const appId = getMediaTargetApp(url);
  iconPreviewErrorMap.value[appId] = false;
  setCustomAppIcon(appId, url);
  const appLabel = APP_ICON_ITEMS.find((item) => item.id === appId)?.label || '应用';
  notice.value = { ok: true, text: `已将提取图片设为「${appLabel}」桌面图标` };
}

// Custom widget editor
const WIDGET_SIZE_PRESETS: Array<{ w: number; h: number; label: string }> = [
  { w: 4, h: 1, label: '4×1 窄横条' },
  { w: 2, h: 2, label: '2×2 方格' },
  { w: 4, h: 2, label: '4×2 横条' },
  { w: 2, h: 3, label: '2×3 竖卡' },
  { w: 2, h: 4, label: '2×4 长竖卡' },
  { w: 4, h: 3, label: '4×3 大卡' },
  { w: 4, h: 4, label: '4×4 整屏' },
];

const editingWidgetId = ref<string | null>(null);
const widgetDraft = ref<CustomWidgetTemplate>({
  id: '',
  name: '',
  size: '2x2',
  spanCols: 2,
  spanRows: 2,
  title: '',
  subtitle: '',
  imageUrl: '',
  html: WIDGET_STARTER_HTML,
  css: WIDGET_STARTER_CSS,
  frameless: true,
  autoScale: true,
  updatedAt: Date.now(),
});
const widgetFileInput = ref<HTMLInputElement | null>(null);

const widgetDraftSpan = computed(() => parseWidgetSpan(widgetDraft.value));

const widgetPreviewStyle = computed(() => {
  const { w, h } = widgetDraftSpan.value;
  // Base phone grid cell size ~ 76px wide x 88px tall with 10px/12px gaps
  const widthPct = Math.round((w / 4) * 100);
  const heightPx = Math.round(h * 74 + Math.max(0, h - 1) * 10);
  return {
    width: `${widthPct}%`,
    height: `${heightPx}px`,
  };
});

// Splash screen customization draft
const splashFileInput = ref<HTMLInputElement | null>(null);
const splashDraft = ref({
  effectId: mistSplashSettings.value.effectId,
  wallpaperUrl: mistSplashSettings.value.wallpaperUrl,
  showText: mistSplashSettings.value.showText,
  introEn: mistSplashSettings.value.introEn,
  introCn: mistSplashSettings.value.introCn,
  centerTitle: mistSplashSettings.value.centerTitle,
  enterText: mistSplashSettings.value.enterText,
  quotesText: mistSplashSettings.value.quotes.join('\n\n'),
});

function syncSplashDraftFromStore() {
  splashDraft.value = {
    effectId: mistSplashSettings.value.effectId,
    wallpaperUrl: mistSplashSettings.value.wallpaperUrl,
    showText: mistSplashSettings.value.showText,
    introEn: mistSplashSettings.value.introEn,
    introCn: mistSplashSettings.value.introCn,
    centerTitle: mistSplashSettings.value.centerTitle,
    enterText: mistSplashSettings.value.enterText,
    quotesText: mistSplashSettings.value.quotes.join('\n\n'),
  };
}

function switchTab(tab: ThemeTab) {
  activeTab.value = tab;
  notice.value = null;
  if (tab === 'splash') {
    syncSplashDraftFromStore();
  }
}

function handleCreateItem() {
  notice.value = null;
  if (activeTab.value === 'global') {
    const created: GlobalThemePreset = {
      id: createId('gtheme'),
      name: `桌面主题 ${globalThemes.value.length + 1}`,
      description: '',
      wallpaperUrl: '',
      css: '',
      palette: { ...activeThemePalette.value },
      visual: { ...DEFAULT_GLOBAL_VISUAL },
      updatedAt: Date.now(),
    };
    saveGlobalTheme(created);
    editingGlobalId.value = created.id;
    notice.value = { ok: true, text: `已新建并启用「${created.name}」` };
    return;
  }

  if (activeTab.value === 'chat') {
    const created: ChatThemePreset = {
      id: createId('ctheme'),
      name: `气泡皮肤 ${chatThemes.value.length + 1}`,
      description: '',
      css: '',
      visual: { ...DEFAULT_CHAT_VISUAL },
      updatedAt: Date.now(),
    };
    saveChatTheme(created);
    editingChatThemeId.value = created.id;
    notice.value = { ok: true, text: `已新建聊天皮肤「${created.name}」` };
    return;
  }

  startNewWidget();
}

function patchSelectedGlobalVisual(patch: Partial<typeof DEFAULT_GLOBAL_VISUAL>) {
  if (!selectedGlobalTheme.value) return;
  const next = {
    ...selectedGlobalTheme.value,
    visual: {
      ...resolveGlobalVisual(selectedGlobalTheme.value),
      ...patch,
    },
  };
  selectedGlobalTheme.value.visual = next.visual;
  saveGlobalTheme(next);
}

function handleCustomAccentPick(event: Event) {
  if (!selectedGlobalTheme.value) return;
  const color = (event.target as HTMLInputElement).value;
  if (!color) return;
  const basePalette = resolveThemePalette(selectedGlobalTheme.value);
  selectedGlobalTheme.value.palette = {
    ...basePalette,
    accent: color,
    accentDeep: color,
    accentBorder: color,
  };
  saveGlobalTheme({ ...selectedGlobalTheme.value });
}

function handleWallpaperUpload(event: Event) {
  if (!selectedGlobalTheme.value) return;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string' && selectedGlobalTheme.value) {
      selectedGlobalTheme.value.wallpaperUrl = reader.result;
      saveGlobalTheme({ ...selectedGlobalTheme.value });
      notice.value = { ok: true, text: '已载入桌面壁纸图片' };
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function handleSaveGlobalTheme() {
  if (!selectedGlobalTheme.value) return;
  saveGlobalTheme({ ...selectedGlobalTheme.value });
  setActiveGlobalTheme(selectedGlobalTheme.value.id);
  notice.value = { ok: true, text: `已保存并启用「${selectedGlobalTheme.value.name}」` };
}

function downloadJsonFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function handleExportGlobalTheme() {
  if (!selectedGlobalTheme.value) return;
  downloadJsonFile(
    `${selectedGlobalTheme.value.name || 'desktop-theme'}.json`,
    exportGlobalThemeJson(selectedGlobalTheme.value)
  );
  notice.value = { ok: true, text: '已导出桌面主题 JSON' };
}

function tryImportSillyTavernTheme(rawText: string): boolean {
  const parsed = JSON.parse(rawText) as unknown;
  if (!detectSillyTavernThemeJson(parsed)) return false;
  const { globalTheme, chatTheme } = convertSillyTavernThemeToPresets(
    parsed as Record<string, unknown>,
    (prefix) => createId(prefix)
  );
  failedMediaUrlMap.value = {};
  saveGlobalTheme(globalTheme);
  setActiveGlobalTheme(globalTheme.id);
  editingGlobalId.value = globalTheme.id;
  saveChatTheme(chatTheme);
  editingChatThemeId.value = chatTheme.id;
  const rawName = String((parsed as Record<string, unknown>).name || '酒馆主题').trim();
  const extractedCount = globalTheme.extractedMedia?.length ?? 0;
  const extras: string[] = ['色板', '图标外框'];
  if (globalTheme.visual?.backgroundGradient) extras.push('渐变背景');
  if (extractedCount > 0) extras.push(`${extractedCount} 张附图素材`);
  notice.value = {
    ok: true,
    text: `已导入酒馆主题「${rawName}」：桌面已同步${extras.join('、')}（防变形）`,
  };
  return true;
}

function handleImportGlobalThemeFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const rawText = String(reader.result || '').trim();
      const baseName = file.name.replace(/\.[^.]+$/, '') || '导入全局美化';
      if (rawText.startsWith('{') || file.name.toLowerCase().endsWith('.json')) {
        if (tryImportSillyTavernTheme(rawText)) return;
        const parsedObj = JSON.parse(rawText) as Record<string, unknown>;
        if (parsedObj && (parsedObj.kind === 'mini_phone_global_theme' || parsedObj.palette)) {
          const imported = parseGlobalThemeImportJson(rawText, () => createId('gtheme'));
          saveGlobalTheme(imported);
          setActiveGlobalTheme(imported.id);
          editingGlobalId.value = imported.id;
          notice.value = { ok: true, text: `已导入并应用「${imported.name}」` };
          return;
        }
      }

      // Support importing .css / .scss / .txt / .yaml / .html / .svg or simplified JSON directly
      const created: GlobalThemePreset = {
        id: createId('gtheme'),
        name: baseName,
        description: `从文件 ${file.name} 导入`,
        wallpaperUrl: '',
        css: rawText,
        palette: { ...activeThemePalette.value },
        visual: { ...DEFAULT_GLOBAL_VISUAL },
        updatedAt: Date.now(),
      };
      const compiled = compileGlobalBeautifyTheme(created, '#mini-phone-shell');
      created.palette = compiled.palette;
      created.visual = compiled.visual;
      if (compiled.wallpaperPatch) {
        created.wallpaperUrl = compiled.wallpaperPatch;
      }
      saveGlobalTheme(created);
      setActiveGlobalTheme(created.id);
      editingGlobalId.value = created.id;
      showGlobalCssEditor.value = true;
      notice.value = {
        ok: true,
        text: `已导入${compiled.formatLabel}「${created.name}」并实时启用`,
      };
    } catch (err) {
      notice.value = {
        ok: false,
        text: err instanceof Error ? err.message : '主题文件解析失败',
      };
    }
  };
  reader.readAsText(file);
}

function patchSelectedChatVisual(patch: Partial<typeof DEFAULT_CHAT_VISUAL>) {
  if (!selectedChatTheme.value) return;
  const nextVisual = {
    ...resolveChatVisual(selectedChatTheme.value),
    ...patch,
  };
  selectedChatTheme.value.visual = nextVisual;
  saveChatTheme({ ...selectedChatTheme.value });
}

function applyChatBubbleTemplate(visual: Partial<typeof DEFAULT_CHAT_VISUAL>) {
  if (!selectedChatTheme.value) return;
  const current = resolveChatVisual(selectedChatTheme.value);
  selectedChatTheme.value.visual = {
    ...current,
    ...visual,
  };
  saveChatTheme({ ...selectedChatTheme.value });
  notice.value = { ok: true, text: '已套用气泡工坊模板样式' };
}

function handleChatWallpaperUpload(event: Event) {
  if (!selectedChatTheme.value) return;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string' && selectedChatTheme.value) {
      patchSelectedChatVisual({ wallpaperUrl: reader.result });
      notice.value = { ok: true, text: '已载入聊天室壁纸' };
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function handleSaveChatTheme() {
  if (!selectedChatTheme.value) return;
  saveChatTheme({ ...selectedChatTheme.value });
  notice.value = { ok: true, text: `已保存皮肤「${selectedChatTheme.value.name}」` };
}

function handleExportChatTheme() {
  if (!selectedChatTheme.value) return;
  downloadJsonFile(
    `${selectedChatTheme.value.name || 'chat-skin'}.json`,
    exportChatThemeJson(selectedChatTheme.value)
  );
  notice.value = { ok: true, text: '已导出聊天室皮肤 JSON' };
}

function handleImportChatThemeFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const rawText = String(reader.result || '');
      if (tryImportSillyTavernTheme(rawText)) return;
      const imported = parseChatThemeImportJson(rawText, () =>
        createId('ctheme')
      );
      saveChatTheme(imported);
      editingChatThemeId.value = imported.id;
      notice.value = { ok: true, text: `已导入皮肤「${imported.name}」` };
    } catch (err) {
      notice.value = {
        ok: false,
        text: err instanceof Error ? err.message : '聊天皮肤 JSON 解析失败',
      };
    }
  };
  reader.readAsText(file);
}

function handleCharSkinChange(charId: string, event: Event) {
  const themeId = (event.target as HTMLSelectElement).value;
  setCharacterChatTheme(charId, themeId);
}

function handleGroupSkinChange(groupId: string, event: Event) {
  const themeId = (event.target as HTMLSelectElement).value;
  setRoomChatTheme(`group_${groupId}`, themeId);
}

function startNewWidget() {
  editingWidgetId.value = 'NEW';
  widgetDraft.value = {
    id: createId('widget'),
    name: `小组件 ${customWidgets.value.length + 1}`,
    size: '2x2',
    spanCols: 2,
    spanRows: 2,
    title: '今日心情',
    subtitle: '长按桌面可自由移动或跨屏放置',
    imageUrl: '',
    html: WIDGET_STARTER_HTML,
    css: WIDGET_STARTER_CSS,
    frameless: true,
    autoScale: true,
    updatedAt: Date.now(),
  };
}

function editExistingWidget(widget: CustomWidgetTemplate) {
  const span = parseWidgetSpan(widget);
  editingWidgetId.value = widget.id;
  widgetDraft.value = {
    ...widget,
    size: `${span.w}x${span.h}`,
    spanCols: span.w,
    spanRows: span.h,
    frameless: widget.frameless ?? Boolean(widget.html.trim() || widget.css.trim()),
    autoScale: widget.autoScale !== false,
  };
  notice.value = null;
}

function setWidgetSpan(cols: number, rows: number) {
  const w = Math.max(1, Math.min(4, Math.round(cols)));
  const h = Math.max(1, Math.min(4, Math.round(rows)));
  widgetDraft.value.spanCols = w;
  widgetDraft.value.spanRows = h;
  widgetDraft.value.size = `${w}x${h}`;
}

function handleWidgetImageUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      widgetDraft.value.imageUrl = reader.result;
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function handleSaveWidget() {
  const cleanName = widgetDraft.value.name.trim() || '自定义小组件';
  const payload: CustomWidgetTemplate = {
    ...widgetDraft.value,
    id: widgetDraft.value.id || createId('widget'),
    name: cleanName,
    updatedAt: Date.now(),
  };
  saveCustomWidget(payload);
  editingWidgetId.value = null;
  notice.value = { ok: true, text: `已保存小组件「${payload.name}」` };
}

function handlePlaceWidgetOnDesktop(widget: CustomWidgetTemplate) {
  const pageIdx = addWidgetToDesktop(widget.id, 0);
  notice.value = {
    ok: true,
    text: `已将「${widget.name}」放到桌面第 ${pageIdx + 1} 页（长按桌面可自由拖拽移动）`,
  };
}

function triggerIconUpload(appId: HomeAppId) {
  uploadingIconAppId.value = appId;
  iconFileInput.value?.click();
}

function handleIconFileUpload(event: Event) {
  const targetAppId = uploadingIconAppId.value;
  uploadingIconAppId.value = null;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !targetAppId) {
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      iconPreviewErrorMap.value[targetAppId] = false;
      setCustomAppIcon(targetAppId, reader.result);
      const appLabel = APP_ICON_ITEMS.find((item) => item.id === targetAppId)?.label || '应用';
      notice.value = { ok: true, text: `已替换「${appLabel}」图标` };
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function handleIconUrlChange(appId: HomeAppId, value: string) {
  iconPreviewErrorMap.value[appId] = false;
  setCustomAppIcon(appId, value);
}

function handleResetIcon(appId: HomeAppId) {
  iconPreviewErrorMap.value[appId] = false;
  resetCustomAppIcon(appId);
  const appLabel = APP_ICON_ITEMS.find((item) => item.id === appId)?.label || '应用';
  notice.value = { ok: true, text: `已恢复「${appLabel}」默认图标` };
}

function handleSplashWallpaperUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      splashDraft.value.wallpaperUrl = reader.result;
      updateMistSplashSettings({ wallpaperUrl: reader.result });
      notice.value = { ok: true, text: '已载入开屏壁纸' };
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function parseSplashQuotes(rawText: string): string[] {
  return rawText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
}

function selectSplashEffect(effectId: SplashEffectId) {
  splashDraft.value.effectId = effectId;
  updateMistSplashSettings({ effectId });
  notice.value = null;
}

function previewSplashEffect(effectId: SplashEffectId) {
  splashDraft.value.effectId = effectId;
  handleSaveSplashSettings(true);
}

function applyBrandIconToDesktopApp(src: string, appId: HomeAppId) {
  iconPreviewErrorMap.value[appId] = false;
  setCustomAppIcon(appId, src);
  const appLabel = APP_ICON_ITEMS.find((item) => item.id === appId)?.label || '应用';
  notice.value = { ok: true, text: `已将图标应用到桌面「${appLabel}」` };
}

function toggleSplashText(enabled: boolean) {
  splashDraft.value.showText = enabled;
  updateMistSplashSettings({ showText: enabled });
}

function handleSaveSplashSettings(previewAfter = false) {
  updateMistSplashSettings({
    effectId: splashDraft.value.effectId,
    wallpaperUrl: splashDraft.value.wallpaperUrl.trim(),
    showText: splashDraft.value.showText,
    introEn: splashDraft.value.introEn,
    introCn: splashDraft.value.introCn,
    centerTitle: splashDraft.value.centerTitle,
    enterText: splashDraft.value.enterText,
    quotes: parseSplashQuotes(splashDraft.value.quotesText),
  });
  if (previewAfter) {
    emit('preview-splash');
    return;
  }
  notice.value = { ok: true, text: '已保存开屏美化设置' };
}

function handleResetSplashSettings() {
  resetMistSplashSettings();
  syncSplashDraftFromStore();
  notice.value = { ok: true, text: '已恢复开屏默认壁纸与文字' };
}
</script>

<template>
  <section aria-label="主题美化应用" class="flex h-full flex-col">
    <!-- Top Header -->
    <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
      <button
        type="button"
        class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint active:scale-95"
        @click="emit('back')"
      >
        <ChevronLeft :size="18" />
        <span class="whitespace-nowrap shrink-0">返回</span>
      </button>

      <h1 class="text-base font-semibold text-theme-ink truncate">主题美化</h1>

      <button
        v-if="activeTab !== 'icons' && activeTab !== 'splash'"
        type="button"
        class="flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint"
        @click="handleCreateItem"
      >
        <Plus :size="16" />
        <span class="whitespace-nowrap shrink-0">新建</span>
      </button>
      <div v-else class="w-[68px]" aria-hidden="true" />
    </div>

    <!-- Segmented Tabs: 全局 / 聊天室 / 小组件 / 图标 / 开屏 -->
    <div class="shrink-0 px-3 pt-3">
      <div class="grid grid-cols-5 gap-1 rounded-2xl border border-theme-border bg-theme-surface-soft p-1">
        <button
          type="button"
          class="flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors"
          :class="
            activeTab === 'global'
              ? 'bg-theme-surface text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="switchTab('global')"
        >
          <Palette :size="12" class="shrink-0" />
          <span class="whitespace-nowrap">全局</span>
        </button>

        <button
          type="button"
          class="flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors"
          :class="
            activeTab === 'chat'
              ? 'bg-theme-surface text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="switchTab('chat')"
        >
          <MessageSquare :size="12" class="shrink-0" />
          <span class="whitespace-nowrap">聊天室</span>
        </button>

        <button
          type="button"
          class="flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors"
          :class="
            activeTab === 'widgets'
              ? 'bg-theme-surface text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="switchTab('widgets')"
        >
          <LayoutGrid :size="12" class="shrink-0" />
          <span class="whitespace-nowrap">小组件</span>
        </button>

        <button
          type="button"
          class="flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors"
          :class="
            activeTab === 'icons'
              ? 'bg-theme-surface text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="switchTab('icons')"
        >
          <Smile :size="12" class="shrink-0" />
          <span class="whitespace-nowrap">图标</span>
        </button>

        <button
          type="button"
          class="flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors"
          :class="
            activeTab === 'splash'
              ? 'bg-theme-surface text-theme-ink shadow-xs'
              : 'text-theme-ink-muted hover:text-theme-ink'
          "
          @click="switchTab('splash')"
        >
          <Droplets :size="12" class="shrink-0" />
          <span class="whitespace-nowrap">开屏</span>
        </button>
      </div>
    </div>

    <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
      <p
        v-if="notice"
        class="rounded-xl px-3 py-2 text-xs"
        :class="notice.ok ? 'bg-theme-tint text-theme-accent-deep' : 'bg-[#F7ECEA] text-[#8C453E]'"
      >
        {{ notice.text }}
      </p>

      <!-- Venus Spirit Quick Atelier Shortcut -->
      <div class="flex items-center justify-between gap-2.5 rounded-2xl border border-theme-accent-border bg-theme-surface p-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <Sparkles :size="14" class="shrink-0 text-theme-accent-deep" />
            <p class="truncate text-xs font-semibold text-theme-ink">美化小精灵 · 维纳斯</p>
          </div>
          <p class="mt-0.5 text-[11px] text-theme-ink-muted">
            不会写 CSS？告诉维纳斯你要的风格，自动写入全局/剧情/模拟器/小组件并存为可选项
          </p>
        </div>
        <button
          type="button"
          class="min-h-[36px] shrink-0 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent whitespace-nowrap active:scale-95"
          @click="emit('open-spirit', activeTab === 'chat' ? 'chat' : activeTab === 'widgets' ? 'widget' : 'global')"
        >
          去找维纳斯
        </button>
      </div>

      <!-- ========================================== -->
      <!-- TAB 1: 全局桌面美化（SullyOS 风格外观与壁纸工坊） -->
      <!-- ========================================== -->
      <template v-if="activeTab === 'global'">
        <input
          ref="globalThemeImportInput"
          type="file"
          accept=".json,.css,.scss,.txt,.yaml,.yml,.html,.htm,.svg,application/json,text/css,text/plain"
          class="hidden"
          @change="handleImportGlobalThemeFile"
        />

        <!-- Live Mini Desktop Preview (vars live on outer wrapper so scoped CSS :root overrides work!) -->
        <div v-if="selectedGlobalTheme" :style="previewThemeCssVars">
          <div
            id="global-theme-preview-stage"
            class="relative overflow-hidden rounded-3xl border border-theme-border bg-theme-bg p-3.5 text-theme-ink"
          >
            <component :is="'style'" v-if="scopedPreviewGlobalCss" v-text="scopedPreviewGlobalCss" />
            <div
              v-if="selectedGlobalVisual.backgroundGradient && isSafeCssGradient(selectedGlobalVisual.backgroundGradient)"
              aria-hidden="true"
              class="phone-gradient-layer pointer-events-none absolute inset-0 transition-all duration-200"
              :style="{ background: selectedGlobalVisual.backgroundGradient }"
            />
            <div
              v-if="isSafeMediaUrl(selectedGlobalWallpaper)"
              aria-hidden="true"
              class="phone-wallpaper-layer pointer-events-none absolute inset-0 bg-cover bg-center transition-all duration-200"
              :style="{
                backgroundImage: `url(&quot;${selectedGlobalWallpaper.replace(/&quot;/g, '%22')}&quot;)`,
                opacity: selectedGlobalVisual.wallpaperOpacity / 100,
                filter: selectedGlobalVisual.wallpaperBlur > 0 ? `blur(${selectedGlobalVisual.wallpaperBlur}px)` : undefined,
                transform: selectedGlobalVisual.wallpaperBlur > 0 ? 'scale(1.06)' : undefined,
              }"
            />
            <div
              v-if="isSafeMediaUrl(selectedGlobalWallpaper) && selectedGlobalVisual.wallpaperMaskOpacity > 0"
              aria-hidden="true"
              class="pointer-events-none absolute inset-0 bg-theme-bg"
              :style="{ opacity: selectedGlobalVisual.wallpaperMaskOpacity / 100 }"
            />

            <div class="relative z-10 space-y-2.5">
              <div class="phone-status-bar flex items-center justify-between text-[11px] font-medium text-theme-ink">
                <span>桌面实时预览</span>
                <span class="tabular-nums opacity-75">
                  {{ selectedGlobalTheme.name }}
                </span>
              </div>

              <div class="desktop-stage grid grid-cols-4 gap-2 py-1">
                <div
                  v-for="label in ['聊天', '世界书', '记忆库', '美化']"
                  :key="label"
                  class="desktop-app-tile flex flex-col items-center gap-1"
                >
                  <span
                    class="desktop-app-icon flex h-10 w-10 items-center justify-center rounded-[18px] border transition-all"
                    :class="getPreviewIconClasses()"
                  >
                    <Palette v-if="label === '美化'" :size="16" />
                    <MessageCircle v-else-if="label === '聊天'" :size="16" />
                    <BookOpen v-else-if="label === '世界书'" :size="16" />
                    <Brain v-else :size="16" />
                  </span>
                  <span class="desktop-app-label text-[10px] font-medium text-theme-ink">
                    {{ label }}
                  </span>
                </div>
              </div>

              <div class="phone-bottom-nav flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface/90 px-3 py-1.5">
                <span class="text-[10px] text-theme-ink-muted">卡片 · 字体 · 按钮效果</span>
                <button
                  type="button"
                  class="bg-theme-accent px-3 py-1 text-[10px] font-medium text-theme-on-accent rounded-xl transition-all"
                >
                  示例按钮
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Theme Preset Swatches -->
        <div class="grid grid-cols-3 gap-2.5">
          <button
            v-for="theme in globalThemes"
            :key="theme.id"
            type="button"
            class="flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all active:scale-95"
            :class="
              activeGlobalThemeId === theme.id
                ? 'border-theme-accent bg-theme-surface ring-2 ring-theme-accent/40'
                : 'border-theme-border bg-theme-surface-soft/75 hover:bg-theme-surface'
            "
            @click="setActiveGlobalTheme(theme.id); editingGlobalId = theme.id; notice = null"
          >
            <span
              aria-hidden="true"
              class="flex h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-theme-border"
            >
              <span
                class="h-full w-1/2"
                :style="{ backgroundColor: (theme.palette ?? activeThemePalette).bg }"
              />
              <span
                class="h-full w-1/2"
                :style="{ backgroundColor: (theme.palette ?? activeThemePalette).accent }"
              />
            </span>
            <span class="line-clamp-2 w-full text-[11px] font-medium leading-tight text-theme-ink">
              {{ theme.name }}
            </span>
          </button>
        </div>

        <div
          v-if="selectedGlobalTheme"
          class="space-y-4 rounded-3xl border border-theme-border bg-theme-surface p-4 pb-6"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1">
              <label class="block text-xs font-medium text-theme-accent-deep">主题名称</label>
              <input
                v-model="selectedGlobalTheme.name"
                type="text"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>

            <div class="shrink-0 pt-5 flex items-center gap-1.5">
              <button
                type="button"
                title="导出主题 JSON"
                class="flex min-h-[38px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="handleExportGlobalTheme"
              >
                <Download :size="13" />
                <span>导出</span>
              </button>
              <button
                type="button"
                title="导入桌面或 SillyTavern 酒馆主题 JSON"
                class="flex min-h-[38px] items-center gap-1 rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs font-medium text-theme-ink-muted hover:bg-theme-tint-hover hover:text-theme-ink"
                @click="globalThemeImportInput?.click()"
              >
                <Upload :size="13" />
                <span>导入/酒馆</span>
              </button>
              <button
                v-if="globalThemes.length > 1"
                type="button"
                aria-label="删除当前主题"
                class="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-theme-ink-muted hover:text-[#B4534B]"
                @click="deleteGlobalTheme(selectedGlobalTheme.id); editingGlobalId = activeGlobalThemeId"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>

          <!-- Icon Visual Style + Custom Accent -->
          <div class="grid grid-cols-2 gap-3 border-t border-theme-border pt-3">
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">桌面图标质感</label>
              <div class="mt-1.5 grid grid-cols-3 gap-1 rounded-xl border border-theme-border bg-theme-surface-soft p-1">
                <button
                  v-for="opt in ([
                    { id: 'solid', label: '实色' },
                    { id: 'glass', label: '玻璃' },
                    { id: 'outline', label: '描边' },
                  ] as Array<{ id: DesktopIconVisualStyle; label: string }>)"
                  :key="opt.id"
                  type="button"
                  class="min-h-[30px] rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors"
                  :class="
                    selectedGlobalVisual.iconStyle === opt.id
                      ? 'bg-theme-surface text-theme-ink shadow-xs'
                      : 'text-theme-ink-muted'
                  "
                  @click="patchSelectedGlobalVisual({ iconStyle: opt.id })"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">点缀主色微调</label>
              <div class="mt-1.5 flex items-center gap-2 rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5">
                <input
                  type="color"
                  :value="selectedGlobalPalette.accent"
                  aria-label="选择主题主色"
                  class="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                  @input="handleCustomAccentPick"
                />
                <span class="font-mono text-xs text-theme-ink-muted tabular-nums">
                  {{ selectedGlobalPalette.accent }}
                </span>
              </div>
            </div>
          </div>

          <!-- Icon Frame Radius & Reset (synced from SillyTavern or manual) -->
          <div class="space-y-2 border-t border-theme-border pt-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-xs font-medium text-theme-accent-deep">
                <span>图标外框圆角</span>
                <span class="font-mono text-[11px] text-theme-ink-muted tabular-nums">
                  {{ selectedGlobalVisual.iconRadius }}px
                </span>
              </div>
              <button
                v-if="hasCustomGlobalIconFrame()"
                type="button"
                class="flex items-center gap-1 text-[11px] text-theme-ink-muted hover:text-theme-ink whitespace-nowrap"
                @click="patchSelectedGlobalVisual({ iconRadius: 18, iconBorderColor: '', iconBgColor: '', iconShadowCss: '' })"
              >
                <RotateCcw :size="11" />
                <span>还原图标框默认</span>
              </button>
            </div>
            <input
              type="range"
              min="0"
              max="22"
              :value="selectedGlobalVisual.iconRadius"
              class="w-full accent-theme-accent"
              @input="patchSelectedGlobalVisual({ iconRadius: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>

          <!-- Wallpaper + Gradient + Blur & Scrim Controls -->
          <div class="space-y-2.5 border-t border-theme-border pt-3">
            <div class="flex items-center justify-between">
              <label class="text-xs font-medium text-theme-accent-deep">桌面壁纸与磨砂</label>
              <button
                v-if="selectedGlobalTheme.wallpaperUrl"
                type="button"
                class="text-[11px] text-[#8C453E]"
                @click="selectedGlobalTheme.wallpaperUrl = ''; handleSaveGlobalTheme()"
              >
                清除壁纸
              </button>
            </div>

            <div
              v-if="selectedGlobalVisual.backgroundGradient"
              class="flex items-center justify-between gap-2 rounded-xl border border-theme-border bg-theme-surface-soft/80 px-2.5 py-2"
            >
              <div class="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  class="h-6 w-6 shrink-0 rounded-lg border border-theme-border"
                  :style="{ background: selectedGlobalVisual.backgroundGradient }"
                />
                <span class="truncate text-[11px] font-medium text-theme-ink">
                  已启用酒馆主题渐变背景
                </span>
              </div>
              <button
                type="button"
                class="shrink-0 text-[11px] font-medium text-[#8C453E] whitespace-nowrap"
                @click="patchSelectedGlobalVisual({ backgroundGradient: '' })"
              >
                清除渐变
              </button>
            </div>

            <div class="flex gap-2">
              <input
                v-model="selectedGlobalTheme.wallpaperUrl"
                type="url"
                placeholder="粘贴壁纸图片 URL 或上传本地图"
                class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
              <input
                ref="wallpaperFileInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="handleWallpaperUpload"
              />
              <button
                type="button"
                class="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="wallpaperFileInput?.click()"
              >
                <ImagePlus :size="14" />
                <span class="whitespace-nowrap">上传</span>
              </button>
            </div>

            <div v-if="isSafeMediaUrl(selectedGlobalTheme.wallpaperUrl)" class="grid grid-cols-3 gap-2.5 pt-1">
              <label class="space-y-1 text-[11px] text-theme-ink-muted">
                <span class="flex justify-between tabular-nums">
                  <span>模糊</span>
                  <span>{{ selectedGlobalVisual.wallpaperBlur }}px</span>
                </span>
                <input
                  type="range"
                  min="0"
                  max="18"
                  :value="selectedGlobalVisual.wallpaperBlur"
                  class="w-full accent-theme-accent"
                  @input="patchSelectedGlobalVisual({ wallpaperBlur: Number(($event.target as HTMLInputElement).value) })"
                />
              </label>

              <label class="space-y-1 text-[11px] text-theme-ink-muted">
                <span class="flex justify-between tabular-nums">
                  <span>亮度/透明</span>
                  <span>{{ selectedGlobalVisual.wallpaperOpacity }}%</span>
                </span>
                <input
                  type="range"
                  min="20"
                  max="100"
                  :value="selectedGlobalVisual.wallpaperOpacity"
                  class="w-full accent-theme-accent"
                  @input="patchSelectedGlobalVisual({ wallpaperOpacity: Number(($event.target as HTMLInputElement).value) })"
                />
              </label>

              <label class="space-y-1 text-[11px] text-theme-ink-muted">
                <span class="flex justify-between tabular-nums">
                  <span>柔雾遮罩</span>
                  <span>{{ selectedGlobalVisual.wallpaperMaskOpacity }}%</span>
                </span>
                <input
                  type="range"
                  min="0"
                  max="70"
                  :value="selectedGlobalVisual.wallpaperMaskOpacity"
                  class="w-full accent-theme-accent"
                  @input="patchSelectedGlobalVisual({ wallpaperMaskOpacity: Number(($event.target as HTMLInputElement).value) })"
                />
              </label>
            </div>
          </div>

          <!-- Button Shape + Card Surface Style -->
          <div class="grid grid-cols-2 gap-3 border-t border-theme-border pt-3">
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">全局按钮形状</label>
              <div class="mt-1.5 grid grid-cols-4 gap-1 rounded-xl border border-theme-border bg-theme-surface-soft p-1">
                <button
                  v-for="opt in ([
                    { id: 'default', label: '默认' },
                    { id: 'pill', label: '胶囊' },
                    { id: 'soft', label: '微方' },
                    { id: 'square', label: '方框' },
                  ] as Array<{ id: GlobalButtonShapeStyle; label: string }>)"
                  :key="opt.id"
                  type="button"
                  class="min-h-[30px] rounded-lg text-[10px] font-medium whitespace-nowrap transition-colors"
                  :class="
                    selectedGlobalVisual.buttonShape === opt.id
                      ? 'bg-theme-surface text-theme-ink shadow-xs'
                      : 'text-theme-ink-muted'
                  "
                  @click="patchSelectedGlobalVisual({ buttonShape: opt.id })"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">全局卡片质感</label>
              <div class="mt-1.5 grid grid-cols-4 gap-1 rounded-xl border border-theme-border bg-theme-surface-soft p-1">
                <button
                  v-for="opt in ([
                    { id: 'default', label: '默认' },
                    { id: 'glass', label: '玻璃' },
                    { id: 'flat', label: '扁平' },
                    { id: 'sketch', label: '手账' },
                  ] as Array<{ id: GlobalCardSurfaceStyle; label: string }>)"
                  :key="opt.id"
                  type="button"
                  class="min-h-[30px] rounded-lg text-[10px] font-medium whitespace-nowrap transition-colors"
                  :class="
                    selectedGlobalVisual.cardStyle === opt.id
                      ? 'bg-theme-surface text-theme-ink shadow-xs'
                      : 'text-theme-ink-muted'
                  "
                  @click="patchSelectedGlobalVisual({ cardStyle: opt.id })"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>
          </div>

          <!-- Global Font Presets -->
          <div class="space-y-2 border-t border-theme-border pt-3">
            <label class="block text-xs font-medium text-theme-accent-deep">全局字体风格</label>
            <div class="grid grid-cols-4 gap-1 rounded-xl border border-theme-border bg-theme-surface-soft p-1">
              <button
                v-for="fontOpt in GLOBAL_FONT_PRESETS"
                :key="fontOpt.id"
                type="button"
                class="min-h-[30px] rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors"
                :class="
                  selectedGlobalVisual.fontFamily === fontOpt.value
                    ? 'bg-theme-surface text-theme-ink shadow-xs'
                    : 'text-theme-ink-muted'
                "
                @click="patchSelectedGlobalVisual({ fontFamily: fontOpt.value })"
              >
                {{ fontOpt.label }}
              </button>
            </div>
          </div>

          <!-- Collapsible Multi-Format Global Beautification Editor -->
          <div class="border-t border-theme-border pt-3">
            <input
              ref="globalBeautifyFileInput"
              type="file"
              accept=".css,.scss,.less,.txt,.html,.htm,.json,.yaml,.yml,.svg,text/css,text/plain,application/json"
              class="hidden"
              @change="handleImportBeautifyTextFile"
            />
            <button
              type="button"
              class="flex w-full items-center justify-between text-xs font-medium text-theme-accent-deep"
              @click="showGlobalCssEditor = !showGlobalCssEditor"
            >
              <span>多格式全局美化（CSS · SCSS · HTML · JSON · 配置清单）</span>
              <ChevronUp v-if="showGlobalCssEditor" :size="15" />
              <ChevronDown v-else :size="15" />
            </button>

            <div v-if="showGlobalCssEditor" class="mt-2.5 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <button
                    v-for="snippet in GLOBAL_BEAUTIFY_SNIPPETS"
                    :key="snippet.id"
                    type="button"
                    class="rounded-lg border border-theme-border bg-theme-surface-soft px-2 py-1 text-[11px] font-medium text-theme-ink hover:bg-theme-tint"
                    @click="selectedGlobalTheme.css = snippet.content"
                  >
                    {{ snippet.label }}
                  </button>
                </div>
                <button
                  type="button"
                  class="flex items-center gap-1 rounded-lg bg-theme-tint px-2.5 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                  @click="globalBeautifyFileInput?.click()"
                >
                  <Upload :size="11" />
                  <span>导入文件</span>
                </button>
              </div>

              <textarea
                v-model="selectedGlobalTheme.css"
                rows="7"
                placeholder="可直接粘贴：&#10;1) CSS / SCSS / <style> 代码（支持 body / button / .card / .desktop-app-icon）&#10;2) 中文配置清单（如：背景颜色: #FFF5F8 / 按钮形状: 胶囊 / 卡片质感: 毛玻璃）&#10;3) JSON 主题包或酒馆主题 JSON · 纯渐变 · SVG 纹理"
                class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 font-mono text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />

              <div
                v-if="selectedGlobalTheme.css.trim()"
                class="flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <p
                  class="font-medium"
                  :class="compiledPreviewGlobal.warning ? 'text-[#8C453E]' : 'text-theme-accent-deep'"
                >
                  <template v-if="compiledPreviewGlobal.warning">
                    {{ compiledPreviewGlobal.warning }}
                  </template>
                  <template v-else>
                    已识别：{{ compiledPreviewGlobal.formatLabel }} · {{ compiledPreviewGlobal.ruleCount }} 项规则已实时生效
                  </template>
                </p>

                <button
                  v-if="compiledPreviewGlobal.hasTokenOverrides && !compiledPreviewGlobal.warning"
                  type="button"
                  class="shrink-0 font-medium text-theme-accent-deep underline-offset-2 hover:underline"
                  @click="syncCompiledTokensToTheme"
                >
                  同步配色/外观到面板
                </button>
              </div>

              <p class="text-[11px] leading-relaxed text-theme-ink-muted">
                全格式兼容：支持 CSS/SCSS 嵌套、&lt;style&gt; 标签、JSON 主题、纯 CSS 渐变、SVG 纹理，以及中文键值清单（背景颜色 / 卡片背景 / 主题色 / 文字颜色 / 按钮形状 / 卡片质感 / 图标风格 / 全局字体 / 壁纸）。
              </p>
            </div>
          </div>

          <div class="flex gap-2">
            <button
              type="button"
              class="min-h-[42px] flex-1 rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent"
              @click="handleSaveGlobalTheme"
            >
              保存并启用全局主题
            </button>
            <button
              v-if="activeGlobalThemeId !== selectedGlobalTheme.id"
              type="button"
              class="min-h-[42px] rounded-xl border border-theme-border bg-theme-tint px-4 text-xs font-medium text-theme-accent-deep"
              @click="setActiveGlobalTheme(selectedGlobalTheme.id)"
            >
              立即使用
            </button>
          </div>
        </div>

        <!-- Extracted Theme Media Gallery (Global Tab) -->
        <div
          v-if="selectedGlobalExtractedMedia.length > 0"
          class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4"
        >
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-xs font-semibold text-theme-accent-deep">主题图片素材提取区</h2>
            <span class="text-[11px] text-theme-ink-muted tabular-nums">
              {{ selectedGlobalExtractedMedia.length }} 项
            </span>
          </div>
          <div class="space-y-2.5">
            <div
              v-for="media in selectedGlobalExtractedMedia"
              :key="`gmedia_${media.url}`"
              class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft/75 p-2.5"
            >
              <div class="flex items-center gap-2.5">
                <div class="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-theme-border bg-theme-bg">
                  <img
                    v-if="!failedMediaUrlMap[media.url]"
                    :src="media.url"
                    :alt="media.sourceLabel"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                    @error="markMediaBroken(media.url)"
                  />
                  <span v-else class="px-1 text-center text-[10px] font-medium text-[#8C453E]">失效</span>
                </div>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-medium text-theme-ink truncate">{{ media.sourceLabel }}</p>
                  <p class="mt-0.5 truncate font-mono text-[10px] text-theme-ink-muted">
                    {{ formatMediaUrlCaption(media.url) }}
                  </p>
                  <p v-if="failedMediaUrlMap[media.url]" class="mt-0.5 text-[10px] font-medium text-[#8C453E]">
                    外链已失效或被图床拦截（无法设为壁纸/图标）
                  </p>
                </div>
              </div>

              <div v-if="!failedMediaUrlMap[media.url]" class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  class="min-h-[32px] rounded-xl border border-theme-border bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover whitespace-nowrap"
                  @click="applyExtractedMediaToDesktopWallpaper(media.url)"
                >
                  设为桌面壁纸
                </button>
                <button
                  type="button"
                  class="min-h-[32px] rounded-xl border border-theme-border bg-theme-surface px-2.5 text-[11px] font-medium text-theme-ink hover:bg-theme-tint whitespace-nowrap"
                  @click="applyExtractedMediaToChatWallpaper(media.url)"
                >
                  设为聊天壁纸
                </button>
                <div class="ml-auto flex items-center gap-1">
                  <select
                    :value="getMediaTargetApp(media.url)"
                    aria-label="选择要替换图标的应用"
                    class="min-h-[32px] rounded-xl border border-theme-border bg-theme-surface px-2 text-[11px] text-theme-ink focus:outline-none"
                    @change="setMediaTargetApp(media.url, ($event.target as HTMLSelectElement).value)"
                  >
                    <option v-for="app in APP_ICON_ITEMS" :key="app.id" :value="app.id">
                      {{ app.label }}
                    </option>
                  </select>
                  <button
                    type="button"
                    class="min-h-[32px] rounded-xl bg-theme-accent px-2.5 text-[11px] font-medium text-theme-on-accent whitespace-nowrap"
                    @click="applyExtractedMediaToAppIcon(media.url)"
                  >
                    设为图标
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="h-10" aria-hidden="true" />
      </template>

      <!-- ========================================== -->
      <!-- TAB 2: 聊天室气泡工坊（SullyOS 风格可视化气泡与房间皮肤） -->
      <!-- ========================================== -->
      <template v-else-if="activeTab === 'chat'">
        <input
          ref="chatThemeImportInput"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleImportChatThemeFile"
        />

        <!-- Saved Chat Skins Selector -->
        <div class="flex items-center gap-2 overflow-x-auto pb-1">
          <div
            v-for="skin in chatThemes"
            :key="skin.id"
            class="flex shrink-0 items-center gap-1.5 rounded-2xl border px-3 py-2 transition-colors"
            :class="
              editingChatThemeId === skin.id
                ? 'border-theme-accent bg-theme-surface shadow-xs'
                : 'border-theme-border bg-theme-surface-soft/75'
            "
          >
            <button
              type="button"
              class="text-left text-xs font-semibold text-theme-ink whitespace-nowrap"
              @click="editingChatThemeId = skin.id; notice = null"
            >
              {{ skin.name }}
            </button>
            <button
              v-if="chatThemes.length > 1"
              type="button"
              aria-label="删除聊天皮肤"
              class="flex h-5 w-5 items-center justify-center rounded-md text-theme-ink-muted hover:text-[#B4534B]"
              @click="deleteChatTheme(skin.id); editingChatThemeId = chatThemes[0]?.id || ''"
            >
              <Trash2 :size="12" />
            </button>
          </div>
        </div>

        <div
          v-if="selectedChatTheme"
          class="space-y-4 rounded-3xl border border-theme-border bg-theme-surface p-4"
        >
          <!-- Live Bubble Preview Window -->
          <div class="relative overflow-hidden rounded-2xl border border-theme-border bg-theme-bg p-3.5">
            <div
              v-if="isSafeMediaUrl(selectedChatVisual.wallpaperUrl)"
              aria-hidden="true"
              class="pointer-events-none absolute inset-0 bg-cover bg-center"
              :style="{
                backgroundImage: `url(&quot;${selectedChatVisual.wallpaperUrl.replace(/&quot;/g, '%22')}&quot;)`,
                opacity: selectedChatVisual.wallpaperOpacity / 100,
                filter: selectedChatVisual.wallpaperBlur > 0 ? `blur(${selectedChatVisual.wallpaperBlur}px)` : undefined,
                transform: selectedChatVisual.wallpaperBlur > 0 ? 'scale(1.06)' : undefined,
              }"
            />
            <div class="relative z-10 space-y-2.5">
              <div class="text-center text-[10px] font-medium text-theme-ink-muted">
                今天 21:08 · 气泡效果实时预览
              </div>

              <!-- Character sample bubble -->
              <div class="flex flex-col items-start">
                <div
                  class="max-w-[82%] px-3 py-2 text-xs leading-relaxed transition-all"
                  :class="
                    selectedChatVisual.bubbleStyle === 'flat_stream'
                      ? 'border-0 shadow-none'
                      : selectedChatVisual.bubbleStyle === 'card_note'
                        ? 'border border-theme-border shadow-xs'
                        : 'border border-theme-border'
                  "
                  :style="{
                    borderRadius:
                      selectedChatVisual.bubbleStyle === 'im_bubble'
                        ? `${selectedChatVisual.bubbleRadius}px ${selectedChatVisual.bubbleRadius}px ${selectedChatVisual.bubbleRadius}px ${Math.min(6, selectedChatVisual.bubbleRadius)}px`
                        : `${selectedChatVisual.bubbleRadius}px`,
                    backgroundColor:
                      selectedChatVisual.charBubbleBg ||
                      (selectedChatVisual.bubbleStyle === 'flat_stream' ? 'transparent' : 'var(--theme-surface)'),
                    borderColor: selectedChatVisual.borderColor || undefined,
                    color: selectedChatVisual.charBubbleText || 'var(--theme-ink)',
                    fontFamily: selectedChatVisual.fontFamily || undefined,
                  }"
                >
                  <span
                    class="italic"
                    :style="selectedChatVisual.italicsTextColor ? { color: selectedChatVisual.italicsTextColor } : undefined"
                  >*他推开窗看了一眼雨幕*</span>
                  <span :style="selectedChatVisual.quoteTextColor ? { color: selectedChatVisual.quoteTextColor } : undefined">“窗外起雾了，要一起去热饮店吗？”</span>
                </div>
              </div>

              <!-- User sample bubble -->
              <div class="flex flex-col items-end">
                <div
                  class="max-w-[82%] px-3 py-2 text-xs leading-relaxed transition-all"
                  :class="
                    selectedChatVisual.bubbleStyle === 'card_note'
                      ? 'border border-theme-accent-border shadow-xs'
                      : ''
                  "
                  :style="{
                    borderRadius:
                      selectedChatVisual.bubbleStyle === 'im_bubble'
                        ? `${selectedChatVisual.bubbleRadius}px ${selectedChatVisual.bubbleRadius}px ${Math.min(6, selectedChatVisual.bubbleRadius)}px ${selectedChatVisual.bubbleRadius}px`
                        : `${selectedChatVisual.bubbleRadius}px`,
                    backgroundColor: selectedChatVisual.userBubbleBg || 'var(--theme-accent)',
                    borderColor: selectedChatVisual.borderColor || undefined,
                    color: selectedChatVisual.userBubbleText || 'var(--theme-on-accent)',
                    fontFamily: selectedChatVisual.fontFamily || undefined,
                  }"
                >
                  好啊，我刚好带了两把伞。
                </div>
              </div>
            </div>
          </div>

          <!-- Name + Export/Import -->
          <div class="flex items-end gap-2">
            <div class="min-w-0 flex-1">
              <label class="block text-xs font-medium text-theme-accent-deep">皮肤名称</label>
              <input
                v-model="selectedChatTheme.name"
                type="text"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>
            <button
              type="button"
              class="flex min-h-[38px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep"
              @click="handleExportChatTheme"
            >
              <Download :size="13" />
              <span>导出</span>
            </button>
            <button
              type="button"
              title="导入聊天皮肤或 SillyTavern 酒馆主题 JSON"
              class="flex min-h-[38px] items-center gap-1 rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs font-medium text-theme-ink-muted hover:text-theme-ink"
              @click="chatThemeImportInput?.click()"
            >
              <Upload :size="13" />
              <span>导入/酒馆</span>
            </button>
          </div>

          <!-- One-tap Bubble Workshop Templates -->
          <div class="space-y-1.5 border-t border-theme-border pt-3">
            <p class="text-xs font-medium text-theme-accent-deep">气泡工坊预设</p>
            <div class="grid grid-cols-2 gap-1.5">
              <button
                v-for="tpl in CHAT_BUBBLE_PRESET_TEMPLATES"
                :key="tpl.id"
                type="button"
                class="rounded-xl border border-theme-border bg-theme-surface-soft/80 px-2.5 py-2 text-left transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
                @click="applyChatBubbleTemplate(tpl.visual)"
              >
                <p class="text-xs font-medium text-theme-ink truncate">{{ tpl.name }}</p>
                <p class="mt-0.5 text-[10px] text-theme-ink-muted truncate">{{ tpl.description }}</p>
              </button>
            </div>
          </div>

          <!-- Bubble Style + Radius -->
          <div class="grid grid-cols-2 gap-3 border-t border-theme-border pt-3">
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">气泡版式</label>
              <div class="mt-1.5 grid grid-cols-3 gap-1 rounded-xl border border-theme-border bg-theme-surface-soft p-1">
                <button
                  v-for="opt in ([
                    { id: 'im_bubble', label: '气泡' },
                    { id: 'flat_stream', label: '流式' },
                    { id: 'card_note', label: '信笺' },
                  ] as Array<{ id: ChatBubbleLayoutStyle; label: string }>)"
                  :key="opt.id"
                  type="button"
                  class="min-h-[30px] rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors"
                  :class="
                    selectedChatVisual.bubbleStyle === opt.id
                      ? 'bg-theme-surface text-theme-ink shadow-xs'
                      : 'text-theme-ink-muted'
                  "
                  @click="patchSelectedChatVisual({ bubbleStyle: opt.id })"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-xs font-medium text-theme-accent-deep">
                <span>气泡圆角</span>
                <span class="tabular-nums text-theme-ink-muted">{{ selectedChatVisual.bubbleRadius }}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="24"
                :value="selectedChatVisual.bubbleRadius"
                class="mt-3 w-full accent-theme-accent"
                @input="patchSelectedChatVisual({ bubbleRadius: Number(($event.target as HTMLInputElement).value) })"
              />
            </div>
          </div>

          <!-- Bubble Color Overrides -->
          <div class="space-y-2 border-t border-theme-border pt-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-theme-accent-deep">气泡与台词配色（兼容酒馆引号 / 斜体色）</span>
              <button
                type="button"
                class="flex items-center gap-1 text-[11px] text-theme-ink-muted hover:text-theme-ink"
                @click="patchSelectedChatVisual({ userBubbleBg: '', userBubbleText: '', charBubbleBg: '', charBubbleText: '', quoteTextColor: '', italicsTextColor: '', underlineTextColor: '', borderColor: '', fontFamily: '' })"
              >
                <RotateCcw :size="11" />
                <span>还原配色</span>
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <label class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-[11px] text-theme-ink">
                <span>己方气泡底</span>
                <input
                  type="color"
                  :value="selectedChatVisual.userBubbleBg.startsWith('#') ? selectedChatVisual.userBubbleBg : activeThemePalette.accent"
                  class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  @input="patchSelectedChatVisual({ userBubbleBg: ($event.target as HTMLInputElement).value })"
                />
              </label>
              <label class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-[11px] text-theme-ink">
                <span>己方文字</span>
                <input
                  type="color"
                  :value="selectedChatVisual.userBubbleText.startsWith('#') ? selectedChatVisual.userBubbleText : activeThemePalette.onAccent"
                  class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  @input="patchSelectedChatVisual({ userBubbleText: ($event.target as HTMLInputElement).value })"
                />
              </label>
              <label class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-[11px] text-theme-ink">
                <span>对方气泡底</span>
                <input
                  type="color"
                  :value="selectedChatVisual.charBubbleBg.startsWith('#') ? selectedChatVisual.charBubbleBg : activeThemePalette.surface"
                  class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  @input="patchSelectedChatVisual({ charBubbleBg: ($event.target as HTMLInputElement).value })"
                />
              </label>
              <label class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-[11px] text-theme-ink">
                <span>对方文字</span>
                <input
                  type="color"
                  :value="selectedChatVisual.charBubbleText.startsWith('#') ? selectedChatVisual.charBubbleText : activeThemePalette.ink"
                  class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  @input="patchSelectedChatVisual({ charBubbleText: ($event.target as HTMLInputElement).value })"
                />
              </label>
              <label class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-[11px] text-theme-ink">
                <span>引号台词色</span>
                <input
                  type="color"
                  :value="selectedChatVisual.quoteTextColor.startsWith('#') ? selectedChatVisual.quoteTextColor : activeThemePalette.accentDeep"
                  class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  @input="patchSelectedChatVisual({ quoteTextColor: ($event.target as HTMLInputElement).value })"
                />
              </label>
              <label class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-[11px] text-theme-ink">
                <span>斜体动作色</span>
                <input
                  type="color"
                  :value="selectedChatVisual.italicsTextColor.startsWith('#') ? selectedChatVisual.italicsTextColor : activeThemePalette.inkMuted"
                  class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  @input="patchSelectedChatVisual({ italicsTextColor: ($event.target as HTMLInputElement).value })"
                />
              </label>
            </div>
          </div>

          <!-- Per-Skin Chat Wallpaper -->
          <div class="space-y-2 border-t border-theme-border pt-3">
            <div class="flex items-center justify-between">
              <label class="text-xs font-medium text-theme-accent-deep">聊天室专属壁纸</label>
              <button
                v-if="selectedChatVisual.wallpaperUrl"
                type="button"
                class="text-[11px] text-[#8C453E]"
                @click="patchSelectedChatVisual({ wallpaperUrl: '' })"
              >
                清除壁纸
              </button>
            </div>
            <div class="flex gap-2">
              <input
                :value="selectedChatVisual.wallpaperUrl"
                type="url"
                placeholder="聊天背景图 URL 或本地上传"
                class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                @change="patchSelectedChatVisual({ wallpaperUrl: ($event.target as HTMLInputElement).value })"
              />
              <input
                ref="chatWallpaperFileInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="handleChatWallpaperUpload"
              />
              <button
                type="button"
                class="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep"
                @click="chatWallpaperFileInput?.click()"
              >
                <ImagePlus :size="14" />
                <span>上传</span>
              </button>
            </div>

            <div v-if="isSafeMediaUrl(selectedChatVisual.wallpaperUrl)" class="grid grid-cols-2 gap-3 pt-1">
              <label class="space-y-1 text-[11px] text-theme-ink-muted">
                <span class="flex justify-between tabular-nums">
                  <span>背景模糊</span>
                  <span>{{ selectedChatVisual.wallpaperBlur }}px</span>
                </span>
                <input
                  type="range"
                  min="0"
                  max="16"
                  :value="selectedChatVisual.wallpaperBlur"
                  class="w-full accent-theme-accent"
                  @input="patchSelectedChatVisual({ wallpaperBlur: Number(($event.target as HTMLInputElement).value) })"
                />
              </label>

              <label class="space-y-1 text-[11px] text-theme-ink-muted">
                <span class="flex justify-between tabular-nums">
                  <span>壁纸透明度</span>
                  <span>{{ selectedChatVisual.wallpaperOpacity }}%</span>
                </span>
                <input
                  type="range"
                  min="20"
                  max="100"
                  :value="selectedChatVisual.wallpaperOpacity"
                  class="w-full accent-theme-accent"
                  @input="patchSelectedChatVisual({ wallpaperOpacity: Number(($event.target as HTMLInputElement).value) })"
                />
              </label>
            </div>
          </div>

          <!-- Collapsible Advanced Chat CSS -->
          <div class="border-t border-theme-border pt-3">
            <button
              type="button"
              class="flex w-full items-center justify-between text-xs font-medium text-theme-accent-deep"
              @click="showChatCssEditor = !showChatCssEditor"
            >
              <span>高级 CSS 自定义（气泡 / 顶栏 / 输入框）</span>
              <ChevronUp v-if="showChatCssEditor" :size="15" />
              <ChevronDown v-else :size="15" />
            </button>

            <div v-if="showChatCssEditor" class="mt-2 space-y-2">
              <div class="flex justify-end">
                <button
                  type="button"
                  class="rounded-lg bg-theme-tint px-2 py-1 text-[11px] font-medium text-theme-accent-deep"
                  @click="selectedChatTheme.css = CHAT_THEME_STARTER_CSS"
                >
                  填入参考样式
                </button>
              </div>
              <textarea
                v-model="selectedChatTheme.css"
                rows="6"
                placeholder=".chat-message-list { ... } .chat-bubble-user { ... } .chat-bubble-char { ... }"
                class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 font-mono text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
              <p class="text-[11px] leading-relaxed text-theme-ink-muted">
                可用选择器：.chat-header · .chat-message-list · .chat-bubble-user · .chat-bubble-char · .story-header · .story-card-ai · .chat-input-bar（导入酒馆主题会自动提炼安全视觉样式，也可在此自行追加微调 CSS）
              </p>
            </div>
          </div>

          <button
            type="button"
            class="min-h-[42px] w-full rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent"
            @click="handleSaveChatTheme"
          >
            保存皮肤方案
          </button>
        </div>

        <!-- Extracted Theme Media Gallery (Chat Tab) -->
        <div
          v-if="selectedChatExtractedMedia.length > 0"
          class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4"
        >
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-xs font-semibold text-theme-accent-deep">主题图片素材提取区</h2>
            <span class="text-[11px] text-theme-ink-muted tabular-nums">
              {{ selectedChatExtractedMedia.length }} 项
            </span>
          </div>
          <div class="space-y-2.5">
            <div
              v-for="media in selectedChatExtractedMedia"
              :key="`cmedia_${media.url}`"
              class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft/75 p-2.5"
            >
              <div class="flex items-center gap-2.5">
                <div class="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-theme-border bg-theme-bg">
                  <img
                    v-if="!failedMediaUrlMap[media.url]"
                    :src="media.url"
                    :alt="media.sourceLabel"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                    @error="markMediaBroken(media.url)"
                  />
                  <span v-else class="px-1 text-center text-[10px] font-medium text-[#8C453E]">失效</span>
                </div>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-medium text-theme-ink truncate">{{ media.sourceLabel }}</p>
                  <p class="mt-0.5 truncate font-mono text-[10px] text-theme-ink-muted">
                    {{ formatMediaUrlCaption(media.url) }}
                  </p>
                  <p v-if="failedMediaUrlMap[media.url]" class="mt-0.5 text-[10px] font-medium text-[#8C453E]">
                    外链已失效或被图床拦截（无法设为壁纸/图标）
                  </p>
                </div>
              </div>

              <div v-if="!failedMediaUrlMap[media.url]" class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  class="min-h-[32px] rounded-xl border border-theme-border bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover whitespace-nowrap"
                  @click="applyExtractedMediaToDesktopWallpaper(media.url)"
                >
                  设为桌面壁纸
                </button>
                <button
                  type="button"
                  class="min-h-[32px] rounded-xl border border-theme-border bg-theme-surface px-2.5 text-[11px] font-medium text-theme-ink hover:bg-theme-tint whitespace-nowrap"
                  @click="applyExtractedMediaToChatWallpaper(media.url)"
                >
                  设为聊天壁纸
                </button>
                <div class="ml-auto flex items-center gap-1">
                  <select
                    :value="getMediaTargetApp(media.url)"
                    aria-label="选择要替换图标的应用"
                    class="min-h-[32px] rounded-xl border border-theme-border bg-theme-surface px-2 text-[11px] text-theme-ink focus:outline-none"
                    @change="setMediaTargetApp(media.url, ($event.target as HTMLSelectElement).value)"
                  >
                    <option v-for="app in APP_ICON_ITEMS" :key="app.id" :value="app.id">
                      {{ app.label }}
                    </option>
                  </select>
                  <button
                    type="button"
                    class="min-h-[32px] rounded-xl bg-theme-accent px-2.5 text-[11px] font-medium text-theme-on-accent whitespace-nowrap"
                    @click="applyExtractedMediaToAppIcon(media.url)"
                  >
                    设为图标
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Per-Character & Group Chatroom Theme Binding -->
        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4 mb-10">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-xs font-semibold text-theme-accent-deep">按聊天室切换皮肤</h2>
            <div class="grid grid-cols-2 gap-1 rounded-xl bg-theme-surface-soft p-0.5 text-[11px]">
              <button
                type="button"
                class="rounded-lg px-2.5 py-1 font-medium transition-colors"
                :class="skinBindTargetTab === 'single' ? 'bg-theme-surface text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
                @click="skinBindTargetTab = 'single'"
              >
                单人
              </button>
              <button
                type="button"
                class="rounded-lg px-2.5 py-1 font-medium transition-colors"
                :class="skinBindTargetTab === 'group' ? 'bg-theme-surface text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
                @click="skinBindTargetTab = 'group'"
              >
                群聊
              </button>
            </div>
          </div>

          <template v-if="skinBindTargetTab === 'single'">
            <p v-if="characters.length === 0" class="py-3 text-center text-xs text-theme-ink-muted">
              通讯录暂无角色，创建角色后可在此为其单独指定聊天皮肤
            </p>
            <div v-else class="space-y-2">
              <div
                v-for="char in characters"
                :key="char.id"
                class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft/80 px-3 py-2"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <div class="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-theme-border bg-theme-tint text-theme-accent-deep">
                    <img
                      v-if="char.avatar && !avatarErrorMap[char.id]"
                      :src="char.avatar"
                      :alt="char.name"
                      referrerPolicy="no-referrer"
                      class="h-full w-full object-cover"
                      @error="avatarErrorMap[char.id] = true"
                    />
                    <User v-else :size="14" />
                  </div>
                  <span class="text-xs font-medium text-theme-ink truncate">{{ char.name }}</span>
                </div>

                <select
                  :value="getCharacterChatThemeId(char.id)"
                  aria-label="选择角色聊天室皮肤"
                  class="max-w-[145px] rounded-xl border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink focus:outline-none"
                  @change="handleCharSkinChange(char.id, $event)"
                >
                  <option v-for="skin in chatThemes" :key="skin.id" :value="skin.id">
                    {{ skin.name }}
                  </option>
                </select>
              </div>
            </div>
          </template>

          <template v-else>
            <p v-if="groupChats.length === 0" class="py-3 text-center text-xs text-theme-ink-muted">
              暂无群聊，前往「聊天 → 建群」创建群聊后可绑定专属皮肤
            </p>
            <div v-else class="space-y-2">
              <div
                v-for="group in groupChats"
                :key="group.id"
                class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft/80 px-3 py-2"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-theme-accent-deep">
                    <Users :size="14" />
                  </div>
                  <span class="text-xs font-medium text-theme-ink truncate">{{ group.name }}</span>
                </div>

                <select
                  :value="getRoomChatThemeId(`group_${group.id}`)"
                  aria-label="选择群聊聊天室皮肤"
                  class="max-w-[145px] rounded-xl border border-theme-border bg-theme-surface px-2.5 py-1.5 text-xs text-theme-ink focus:outline-none"
                  @change="handleGroupSkinChange(group.id, $event)"
                >
                  <option v-for="skin in chatThemes" :key="skin.id" :value="skin.id">
                    {{ skin.name }}
                  </option>
                </select>
              </div>
            </div>
          </template>
        </div>
      </template>

      <!-- ========================================== -->
      <!-- TAB 3: 自定义桌面小组件（保存多个 & 放到桌面） -->
      <!-- ========================================== -->
      <template v-else-if="activeTab === 'widgets'">
        <!-- Widget Editor -->
        <div
          v-if="editingWidgetId"
          class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4"
        >
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold text-theme-ink">
              {{ editingWidgetId === 'NEW' ? '新建自定义小组件' : '编辑小组件' }}
            </h2>
            <button
              type="button"
              class="text-xs font-medium text-theme-ink-muted"
              @click="editingWidgetId = null"
            >
              收起
            </button>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">小组件名称</label>
            <input
              v-model="widgetDraft.name"
              type="text"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:outline-none"
            />
          </div>

          <div>
            <div class="flex items-center justify-between gap-2">
              <label class="block text-xs font-medium text-theme-accent-deep">组件网格尺寸（自由适配小手机）</label>
              <span class="text-[11px] font-semibold text-theme-ink tabular-nums">
                {{ widgetDraftSpan.w }} 列 × {{ widgetDraftSpan.h }} 行
              </span>
            </div>

            <!-- Flexible Cols x Rows Steppers -->
            <div class="mt-1.5 grid grid-cols-2 gap-2">
              <div class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5">
                <span class="text-[11px] text-theme-ink-muted">横向占列</span>
                <div class="flex items-center gap-1">
                  <button
                    v-for="c in [1, 2, 3, 4]"
                    :key="`col_${c}`"
                    type="button"
                    class="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-semibold transition-colors"
                    :class="
                      widgetDraftSpan.w === c
                        ? 'bg-theme-accent text-theme-on-accent'
                        : 'bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink'
                    "
                    @click="setWidgetSpan(c, widgetDraftSpan.h)"
                  >
                    {{ c }}
                  </button>
                </div>
              </div>

              <div class="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5">
                <span class="text-[11px] text-theme-ink-muted">纵向占行</span>
                <div class="flex items-center gap-1">
                  <button
                    v-for="r in [1, 2, 3, 4]"
                    :key="`row_${r}`"
                    type="button"
                    class="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-semibold transition-colors"
                    :class="
                      widgetDraftSpan.h === r
                        ? 'bg-theme-accent text-theme-on-accent'
                        : 'bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink'
                    "
                    @click="setWidgetSpan(widgetDraftSpan.w, r)"
                  >
                    {{ r }}
                  </button>
                </div>
              </div>
            </div>

            <!-- Quick Presets -->
            <div class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="preset in WIDGET_SIZE_PRESETS"
                :key="preset.label"
                type="button"
                class="min-h-[28px] rounded-lg border px-2 text-[11px] font-medium transition-colors"
                :class="
                  widgetDraftSpan.w === preset.w && widgetDraftSpan.h === preset.h
                    ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
                    : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:text-theme-ink'
                "
                @click="setWidgetSpan(preset.w, preset.h)"
              >
                {{ preset.label }}
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">标题文字</label>
              <input
                v-model="widgetDraft.title"
                type="text"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">副标题 / 文本</label>
              <input
                v-model="widgetDraft.subtitle"
                type="text"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between">
              <label class="text-xs font-medium text-theme-accent-deep">配图 URL 或本地上传（可选）</label>
              <button
                v-if="widgetDraft.imageUrl"
                type="button"
                class="text-[11px] text-[#8C453E]"
                @click="widgetDraft.imageUrl = ''"
              >
                清除图片
              </button>
            </div>
            <div class="mt-1 flex gap-2">
              <input
                v-model="widgetDraft.imageUrl"
                type="url"
                placeholder="https://..."
                class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink focus:outline-none"
              />
              <input
                ref="widgetFileInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="handleWidgetImageUpload"
              />
              <button
                type="button"
                class="shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep"
                @click="widgetFileInput?.click()"
              >
                上传
              </button>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between">
              <label class="text-xs font-medium text-theme-accent-deep">美化代码 / HTML（支持 &lt;style&gt; 与 &lt;script&gt;）</label>
              <button
                type="button"
                class="text-[11px] font-medium text-theme-accent-deep"
                @click="widgetDraft.html = WIDGET_STARTER_HTML; widgetDraft.css = WIDGET_STARTER_CSS"
              >
                重置模板
              </button>
            </div>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted">
              可直接粘贴完整美化代码或 Mufy 小组件代码，完整兼容 &lt;style&gt;、&lt;script&gt; 动效、实时时间/点按交互与 &#123;&#123;title&#125;&#125; / &#123;&#123;subtitle&#125;&#125; / &#123;&#123;image&#125;&#125;。
            </p>
            <textarea
              v-model="widgetDraft.html"
              rows="5"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg p-2 font-mono text-xs text-theme-ink focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">附加 CSS 样式（可选，仅作用于该小组件）</label>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted">
              优先级高于上方 HTML 内嵌 &lt;style&gt;，可直接覆盖背景、文字、圆角与按钮形状（支持直接粘贴 &lt;style&gt; 或代码块）。
            </p>
            <textarea
              v-model="widgetDraft.css"
              rows="3"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg p-2 font-mono text-xs text-theme-ink focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-1 gap-2 rounded-2xl border border-theme-border bg-theme-bg/70 p-2.5 sm:grid-cols-2">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-xs font-medium text-theme-ink">去除外框边距</p>
                <p class="text-[10px] text-theme-ink-muted">透明底直显美化代码，贴合桌面</p>
              </div>
              <ElasticSwitch
                :model-value="Boolean(widgetDraft.frameless)"
                size="sm"
                aria-label="去除外框边距"
                @update:model-value="widgetDraft.frameless = $event"
              />
            </div>

            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-xs font-medium text-theme-ink">容器自适应缩放</p>
                <p class="text-[10px] text-theme-ink-muted">固定像素代码自动缩放防裁剪</p>
              </div>
              <ElasticSwitch
                :model-value="widgetDraft.autoScale !== false"
                size="sm"
                aria-label="容器自适应缩放"
                @update:model-value="widgetDraft.autoScale = $event"
              />
            </div>
          </div>

          <!-- Live Preview -->
          <div>
            <p class="mb-1.5 text-[11px] font-medium text-theme-ink-muted">
              实时预览（{{ widgetDraftSpan.w }}×{{ widgetDraftSpan.h }} · 可直接点按测试内部交互）
            </p>
            <div class="flex justify-center rounded-2xl border border-dashed border-theme-border/70 bg-theme-bg/60 p-2.5">
              <div :style="widgetPreviewStyle">
                <DesktopWidgetCard
                  :widget="widgetDraft"
                  scope-id="widget_editor_preview"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            class="min-h-[42px] w-full rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent"
            @click="handleSaveWidget"
          >
            保存小组件
          </button>
        </div>

        <!-- Saved Widgets List -->
        <div
          v-if="customWidgets.length === 0 && !editingWidgetId"
          class="rounded-3xl border border-dashed border-theme-border bg-theme-surface/80 px-5 py-10 text-center"
        >
          <p class="text-sm font-medium text-theme-ink">暂无自定义小组件</p>
          <p class="mt-1 text-xs text-theme-ink-muted">
            可创建图文、HTML/CSS 卡片并随时放到桌面不同分屏
          </p>
          <button
            type="button"
            class="mt-4 min-h-[40px] rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent"
            @click="startNewWidget"
          >
            新建小组件
          </button>
        </div>

        <div v-else class="space-y-2.5">
          <div
            v-for="w in customWidgets"
            :key="w.id"
            class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface p-3"
          >
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="editExistingWidget(w)"
            >
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-semibold text-theme-ink truncate">{{ w.name }}</span>
                <span class="shrink-0 text-[11px] text-theme-ink-muted tabular-nums">
                  · {{ parseWidgetSpan(w).w }}×{{ parseWidgetSpan(w).h }}
                </span>
              </div>
              <p class="mt-0.5 text-xs text-theme-ink-muted truncate">
                {{ w.title || w.subtitle || '自定义 HTML/CSS 组件' }}
              </p>
            </button>

            <div class="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                class="min-h-[36px] rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep"
                @click="handlePlaceWidgetOnDesktop(w)"
              >
                放到桌面
              </button>
              <button
                type="button"
                aria-label="删除小组件"
                class="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-theme-ink-muted hover:text-[#B4534B]"
                @click="deleteCustomWidget(w.id)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
        </div>
      </template>

      <!-- ========================================== -->
      <!-- TAB 4: 自定义替换桌面应用图标                -->
      <!-- ========================================== -->
      <template v-else-if="activeTab === 'icons'">
        <input
          ref="iconFileInput"
          type="file"
          accept="image/*"
          class="hidden"
          @change="handleIconFileUpload"
        />

        <!-- Official Brand App Icon -->
        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
          <div class="flex items-center gap-3">
            <div class="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-theme-border bg-[#FAF9F7]">
              <img
                :src="OFFICIAL_BRAND_ICON.src"
                :alt="OFFICIAL_BRAND_ICON.name"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover"
                :class="OFFICIAL_BRAND_ICON.imageClass"
              />
            </div>
            <div class="min-w-0 flex-1">
              <h2 class="text-xs font-semibold text-theme-accent-deep">
                小窝专属图标 · {{ OFFICIAL_BRAND_ICON.name }}
              </h2>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted leading-snug">
                {{ OFFICIAL_BRAND_ICON.description }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1.5">
            <select
              :value="getMediaTargetApp(OFFICIAL_BRAND_ICON.src)"
              aria-label="选择要替换桌面图标的应用"
              class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-2.5 text-[11px] text-theme-ink focus:outline-none"
              @change="setMediaTargetApp(OFFICIAL_BRAND_ICON.src, ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="app in APP_ICON_ITEMS" :key="app.id" :value="app.id">
                应用到桌面图标：{{ app.label }}
              </option>
            </select>
            <button
              type="button"
              class="min-h-[36px] shrink-0 rounded-xl bg-theme-accent px-3 text-[11px] font-medium text-theme-on-accent whitespace-nowrap"
              @click="applyBrandIconToDesktopApp(OFFICIAL_BRAND_ICON.src, getMediaTargetApp(OFFICIAL_BRAND_ICON.src))"
            >
              设为图标
            </button>
          </div>
        </div>

        <!-- Extracted Theme Media Picker (Icons Tab) -->
        <div
          v-if="allExtractedThemeMedia.length > 0"
          class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4"
        >
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-xs font-semibold text-theme-accent-deep">主题图片素材（可直接换图标）</h2>
            <span class="text-[11px] text-theme-ink-muted tabular-nums">
              {{ allExtractedThemeMedia.length }} 项
            </span>
          </div>
          <div class="space-y-2.5">
            <div
              v-for="media in allExtractedThemeMedia"
              :key="`imedia_${media.url}`"
              class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft/75 p-2.5"
            >
              <div class="flex items-center gap-2.5">
                <div class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-theme-border bg-theme-bg">
                  <img
                    v-if="!failedMediaUrlMap[media.url]"
                    :src="media.url"
                    :alt="media.sourceLabel"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                    @error="markMediaBroken(media.url)"
                  />
                  <span v-else class="px-1 text-center text-[10px] font-medium text-[#8C453E]">失效</span>
                </div>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-medium text-theme-ink truncate">{{ media.sourceLabel }}</p>
                  <p class="mt-0.5 truncate font-mono text-[10px] text-theme-ink-muted">
                    {{ formatMediaUrlCaption(media.url) }}
                  </p>
                  <p v-if="failedMediaUrlMap[media.url]" class="mt-0.5 text-[10px] font-medium text-[#8C453E]">
                    外链已失效或被图床拦截（无法使用）
                  </p>
                </div>
              </div>

              <div v-if="!failedMediaUrlMap[media.url]" class="flex flex-wrap items-center justify-end gap-1.5">
                <select
                  :value="getMediaTargetApp(media.url)"
                  aria-label="选择要替换图标的应用"
                  class="min-h-[34px] flex-1 rounded-xl border border-theme-border bg-theme-surface px-2.5 text-xs text-theme-ink focus:outline-none"
                  @change="setMediaTargetApp(media.url, ($event.target as HTMLSelectElement).value)"
                >
                  <option v-for="app in APP_ICON_ITEMS" :key="app.id" :value="app.id">
                    替换「{{ app.label }}」图标
                  </option>
                </select>
                <button
                  type="button"
                  class="min-h-[34px] shrink-0 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent whitespace-nowrap"
                  @click="applyExtractedMediaToAppIcon(media.url)"
                >
                  设为图标
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="space-y-2.5 pb-12">
          <div
            v-for="app in APP_ICON_ITEMS"
            :key="app.id"
            class="space-y-2.5 rounded-2xl border border-theme-border bg-theme-surface p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2.5">
                <div
                  class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep"
                  :style="{
                    borderRadius: `${Math.max(0, Math.min(20, selectedGlobalVisual.iconRadius))}px`,
                    borderColor: selectedGlobalVisual.iconBorderColor || undefined,
                  }"
                >
                  <img
                    v-if="customAppIcons[app.id] && !iconPreviewErrorMap[app.id]"
                    :src="customAppIcons[app.id]"
                    :alt="app.label"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                    @error="iconPreviewErrorMap[app.id] = true"
                  />
                  <template v-else>
                    <MessageCircle v-if="app.id === 'chat'" :size="20" :stroke-width="1.9" />
                    <Feather v-else-if="app.id === 'story'" :size="20" :stroke-width="1.9" />
                    <Contact v-else-if="app.id === 'contacts'" :size="20" :stroke-width="1.9" />
                    <BookOpen v-else-if="app.id === 'worldbook'" :size="20" :stroke-width="1.9" />
                    <Brain v-else-if="app.id === 'memory'" :size="20" :stroke-width="1.9" />
                    <VenetianMask v-else-if="app.id === 'mask'" :size="20" :stroke-width="1.9" />
                    <Palette v-else-if="app.id === 'theme'" :size="20" :stroke-width="1.9" />
                    <Regex v-else-if="app.id === 'regex'" :size="20" :stroke-width="1.9" />
                    <Zap v-else-if="app.id === 'quickreply'" :size="20" :stroke-width="1.9" />
                    <Activity v-else-if="app.id === 'promptlab'" :size="20" :stroke-width="1.9" />
                    <Wrench v-else-if="app.id === 'toolbox'" :size="20" :stroke-width="1.9" />
                    <Terminal v-else-if="app.id === 'zcode'" :size="20" :stroke-width="1.9" />
                    <Aperture v-else-if="app.id === 'moments'" :size="20" :stroke-width="1.9" />
                    <GraduationCap v-else-if="app.id === 'xubuxue'" :size="20" :stroke-width="1.9" />
                    <Sparkles v-else-if="app.id === 'spirit'" :size="20" :stroke-width="1.9" />
                    <Settings v-else :size="20" :stroke-width="1.9" />
                  </template>
                </div>

                <span class="text-sm font-semibold text-theme-ink truncate">{{ app.label }}</span>
              </div>

              <button
                v-if="customAppIcons[app.id]"
                type="button"
                class="min-h-[32px] shrink-0 rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-[11px] font-medium text-theme-ink-muted hover:text-[#8C453E]"
                @click="handleResetIcon(app.id)"
              >
                恢复默认
              </button>
            </div>

            <div class="flex gap-2">
              <input
                :value="customAppIcons[app.id] || ''"
                type="url"
                placeholder="粘贴图标图片 URL 或上传图片"
                class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                @change="handleIconUrlChange(app.id, ($event.target as HTMLInputElement).value)"
              />
              <button
                type="button"
                class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="triggerIconUpload(app.id)"
              >
                <ImagePlus :size="13" />
                <span>上传</span>
              </button>
            </div>
          </div>
        </div>
      </template>

      <!-- ========================================== -->
      <!-- TAB 5: 开屏动画自定义美化（效果 + 壁纸 + 文字）-->
      <!-- ========================================== -->
      <template v-else>
        <!-- 开屏效果选择（3 款开屏样式切换与一键试看） -->
        <div class="space-y-2">
          <div class="flex items-center justify-between px-1">
            <p class="text-xs font-medium text-theme-accent-deep">开屏效果（点击选择，点试看预览）</p>
            <button
              type="button"
              class="text-[11px] font-medium text-theme-accent-deep hover:underline"
              @click="previewSplashEffect('brand_badge')"
            >
              试看第 3 个徽章开屏
            </button>
          </div>
          <div class="grid grid-cols-3 gap-2.5">
            <button
              v-for="effect in SPLASH_EFFECT_PRESETS"
              :key="effect.id"
              type="button"
              class="flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all active:scale-95"
              :class="
                splashDraft.effectId === effect.id
                  ? 'border-theme-accent bg-theme-surface ring-2 ring-theme-accent/40'
                  : 'border-theme-border bg-theme-surface-soft/75 hover:bg-theme-surface'
              "
              @click="selectSplashEffect(effect.id)"
            >
              <span
                aria-hidden="true"
                class="flex h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-theme-border"
              >
                <span
                  class="h-full w-1/2"
                  :style="{ backgroundColor: effect.swatchColors[0] }"
                />
                <span
                  class="h-full w-1/2"
                  :style="{ backgroundColor: effect.swatchColors[1] }"
                />
              </span>
              <span class="line-clamp-2 w-full text-[11px] font-medium leading-tight text-theme-ink">
                {{ effect.name }}
              </span>
            </button>
          </div>
        </div>

        <!-- 开屏壁纸与文字自定义 -->

        <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4 pb-5">
          <div>
            <div class="flex items-center justify-between">
              <label class="text-xs font-medium text-theme-accent-deep">开屏壁纸</label>
              <button
                v-if="splashDraft.wallpaperUrl"
                type="button"
                class="text-[11px] text-[#8C453E]"
                @click="splashDraft.wallpaperUrl = ''; handleSaveSplashSettings(false)"
              >
                恢复默认壁纸
              </button>
            </div>

            <input
              v-model="splashDraft.wallpaperUrl"
              type="url"
              placeholder="粘贴开屏壁纸 URL，或点击下方上传本地图片"
              class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />

            <input
              ref="splashFileInput"
              type="file"
              accept="image/*"
              class="hidden"
              @change="handleSplashWallpaperUpload"
            />
            <button
              type="button"
              class="mt-2 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="splashFileInput?.click()"
            >
              <ImagePlus :size="14" />
              <span>上传本地开屏壁纸</span>
            </button>
          </div>

          <div class="border-t border-theme-border pt-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-theme-accent-deep">显示开屏文字</span>
              <ElasticSwitch
                :model-value="splashDraft.showText"
                aria-label="是否开启开屏文字"
                size="sm"
                @update:model-value="toggleSplashText"
              />
            </div>

            <div v-if="splashDraft.showText" class="mt-3 space-y-3">
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-[11px] font-medium text-theme-accent-deep">顶部英文提示</label>
                  <input
                    v-model="splashDraft.introEn"
                    type="text"
                    placeholder="TOUCH THE GLASS."
                    class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label class="block text-[11px] font-medium text-theme-accent-deep">顶部中文提示</label>
                  <input
                    v-model="splashDraft.introCn"
                    type="text"
                    placeholder="用手指擦开这层雾。"
                    class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-[11px] font-medium text-theme-accent-deep">中央标题文字</label>
                  <input
                    v-model="splashDraft.centerTitle"
                    type="text"
                    placeholder="Mist"
                    class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label class="block text-[11px] font-medium text-theme-accent-deep">进入按钮文字</label>
                  <input
                    v-model="splashDraft.enterText"
                    type="text"
                    placeholder="ENTER"
                    class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">雾面擦拭文字（段落之间空一行）</label>
                <textarea
                  v-model="splashDraft.quotesText"
                  rows="7"
                  placeholder="每段短句之间空一行即可"
                  class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div class="flex gap-2">
            <button
              type="button"
              class="min-h-[42px] flex-1 rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent"
              @click="handleSaveSplashSettings(false)"
            >
              保存开屏设置
            </button>
            <button
              type="button"
              class="min-h-[42px] rounded-xl border border-theme-border bg-theme-tint px-3.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="handleSaveSplashSettings(true)"
            >
              预览开屏
            </button>
            <button
              type="button"
              class="min-h-[42px] rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs font-medium text-theme-ink-muted hover:text-[#8C453E]"
              @click="handleResetSplashSettings"
            >
              重置
            </button>
          </div>
        </div>
        <div class="h-10" aria-hidden="true" />
      </template>
    </div>
  </section>
</template>
