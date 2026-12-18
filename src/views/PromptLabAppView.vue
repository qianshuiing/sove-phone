<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Layers,
  ShieldCheck,
  Trash2,
} from 'lucide-vue-next';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import { useAppStore } from '../composables/useAppStore';
import { inspectPromptPipeline } from '../utils/chatPromptEngine';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  characters,
  worldBooks,
  singleChats,
  storyChats,
  activeChatPreset,
  activeStoryPreset,
  imageApiSettings,
  stickers,
  timeSettings,
  globalRegexRules,
  tokenUsageLogs,
  tavernSettings,
  ensureActiveArchive,
  resolveCharacterEffectiveMask,
  clearTokenUsageLogs,
  updateTavernSettings,
  resolveEffectiveBehaviorPolicy,
  characterRelations,
  resolveCharacterVarValues,
} = useAppStore();

type LabTab = 'tokens' | 'inspector' | 'tuning';
const activeTab = ref<LabTab>('tokens');
const notice = ref('');

// Inspector state
const inspectCharId = ref<string>(characters.value[0]?.id || '');
const inspectMode = ref<'chat' | 'story'>('chat');
const expandedMessageIndices = ref<Record<number, boolean>>({});

// Token usage aggregates
const usageTotals = computed(() => {
  let prompt = 0;
  let completion = 0;
  let cached = 0;
  let total = 0;
  for (const log of tokenUsageLogs.value) {
    prompt += log.promptTokens;
    completion += log.completionTokens;
    cached += log.cachedTokens;
    total += log.totalTokens;
  }
  const cacheHitRate = prompt > 0 ? Math.round((cached / prompt) * 100) : 0;
  return {
    requests: tokenUsageLogs.value.length,
    prompt,
    completion,
    cached,
    total,
    cacheHitRate,
  };
});

const usageByCharacter = computed(() => {
  const map = new Map<
    string,
    { characterId: string; characterName: string; calls: number; totalTokens: number; cachedTokens: number }
  >();
  for (const log of tokenUsageLogs.value) {
    const existing = map.get(log.characterId) ?? {
      characterId: log.characterId,
      characterName: log.characterName,
      calls: 0,
      totalTokens: 0,
      cachedTokens: 0,
    };
    existing.calls += 1;
    existing.totalTokens += log.totalTokens;
    existing.cachedTokens += log.cachedTokens;
    map.set(log.characterId, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.totalTokens - a.totalTokens);
});

const inspectCharacter = computed(
  () => characters.value.find((c) => c.id === inspectCharId.value) ?? characters.value[0] ?? null
);

const pipelineInspection = computed(() => {
  if (!inspectCharacter.value) return null;
  const char = inspectCharacter.value;
  const archive = ensureActiveArchive(char.id);
  const messages =
    inspectMode.value === 'story'
      ? (storyChats.value[char.id] ?? [])
      : (singleChats.value[char.id] ?? []);
  const mask = resolveCharacterEffectiveMask(char.id);
  const preset = inspectMode.value === 'story' ? activeStoryPreset.value : activeChatPreset.value;

  return inspectPromptPipeline({
    character: char,
    worldBooks: worldBooks.value,
    archive,
    messages,
    stickers: stickers.value,
    preset,
    imageApiEnabled: imageApiSettings.value.enabled,
    isStoryMode: inspectMode.value === 'story',
    timeSettings: timeSettings.value,
    userMask: mask,
    globalRegexRules: globalRegexRules.value,
    prefixCacheOptimization: tavernSettings.value.prefixCacheOptimization,
    behaviorPolicy: resolveEffectiveBehaviorPolicy(char.id),
    allCharacters: characters.value,
    characterRelations: characterRelations.value,
    variableDefs: char.variables,
    variableValues: resolveCharacterVarValues(char.id, inspectMode.value),
  });
});

function formatModeLabel(mode: 'chat' | 'story' | 'summary' | 'translate'): string {
  if (mode === 'story') return '剧情';
  if (mode === 'summary') return '记忆总结';
  if (mode === 'translate') return '翻译';
  return '聊天';
}

function formatRoleLabel(role: 'system' | 'user' | 'assistant'): string {
  if (role === 'assistant') return 'Assistant';
  if (role === 'user') return 'User';
  return 'System';
}

function toggleMessageExpand(idx: number) {
  expandedMessageIndices.value[idx] = !expandedMessageIndices.value[idx];
}

function handleResetLogs() {
  clearTokenUsageLogs();
  notice.value = '已清空 Token 统计记录';
  window.setTimeout(() => {
    notice.value = '';
  }, 1800);
}
</script>

<template>
  <section
    aria-label="上下文实验"
    class="flex h-full flex-col bg-theme-bg text-theme-ink"
  >
    <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
      <button
        type="button"
        class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
        @click="emit('back')"
      >
        <ChevronLeft :size="18" />
        <span class="whitespace-nowrap shrink-0">返回</span>
      </button>

      <h1 class="text-base font-semibold text-theme-ink truncate">上下文实验</h1>

      <button
        v-if="activeTab === 'tokens' && tokenUsageLogs.length > 0"
        type="button"
        class="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[#A44A42] hover:bg-[#FAF0EE]"
        @click="handleResetLogs"
      >
        <Trash2 :size="14" />
        <span class="whitespace-nowrap shrink-0">清空</span>
      </button>
      <div v-else class="w-[56px]" aria-hidden="true" />
    </div>

    <!-- Tab Switcher -->
    <div class="shrink-0 px-4 pt-3">
      <div class="grid grid-cols-3 gap-1 rounded-2xl bg-theme-surface-muted p-1">
        <button
          type="button"
          class="min-h-[38px] rounded-xl text-xs font-medium transition-colors"
          :class="activeTab === 'tokens' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
          @click="activeTab = 'tokens'"
        >
          Token 统计
        </button>
        <button
          type="button"
          class="min-h-[38px] rounded-xl text-xs font-medium transition-colors"
          :class="activeTab === 'inspector' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
          @click="activeTab = 'inspector'"
        >
          上下文透视
        </button>
        <button
          type="button"
          class="min-h-[38px] rounded-xl text-xs font-medium transition-colors"
          :class="activeTab === 'tuning' ? 'bg-theme-bg text-theme-ink shadow-xs' : 'text-theme-ink-muted'"
          @click="activeTab = 'tuning'"
        >
          优化调校
        </button>
      </div>
    </div>

    <div
      v-if="notice"
      class="mx-4 mt-2.5 shrink-0 rounded-xl bg-theme-tint px-3 py-2 text-xs text-theme-accent-deep"
    >
      {{ notice }}
    </div>

    <!-- TAB 1: Token Usage Statistics -->
    <div
      v-if="activeTab === 'tokens'"
      class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 pb-16"
    >
      <div class="grid grid-cols-2 gap-2.5">
        <div class="rounded-2xl border border-theme-border bg-theme-surface p-3">
          <p class="text-[11px] text-theme-ink-muted">累计消耗 (Tokens)</p>
          <p class="mt-1 text-xl font-bold text-theme-ink tabular-nums">
            {{ usageTotals.total.toLocaleString() }}
          </p>
          <p class="mt-0.5 text-[11px] text-theme-ink-muted tabular-nums">
            输入 {{ usageTotals.prompt.toLocaleString() }} · 输出 {{ usageTotals.completion.toLocaleString() }}
          </p>
        </div>

        <div class="rounded-2xl border border-theme-border bg-theme-surface p-3">
          <p class="text-[11px] text-theme-ink-muted">前缀缓存命中</p>
          <p class="mt-1 text-xl font-bold text-theme-accent-deep tabular-nums">
            {{ usageTotals.cacheHitRate }}%
          </p>
          <p class="mt-0.5 text-[11px] text-theme-ink-muted tabular-nums">
            已缓存 {{ usageTotals.cached.toLocaleString() }} · {{ usageTotals.requests }} 次请求
          </p>
        </div>
      </div>

      <div
        v-if="usageByCharacter.length > 0"
        class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface p-3"
      >
        <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
          <Activity :size="14" />
          <span>按角色分布</span>
        </div>

        <div
          v-for="row in usageByCharacter"
          :key="row.characterId"
          class="space-y-1 border-t border-theme-border pt-2 first:border-t-0 first:pt-0"
        >
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium text-theme-ink truncate">{{ row.characterName }}</span>
            <span class="shrink-0 text-theme-ink-muted tabular-nums">
              {{ row.totalTokens.toLocaleString() }} tok · {{ row.calls }} 次
            </span>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-theme-surface-muted">
            <div
              class="h-full rounded-full bg-theme-accent"
              :style="{
                width: `${Math.max(4, Math.round((row.totalTokens / Math.max(1, usageTotals.total)) * 100))}%`,
              }"
            />
          </div>
        </div>
      </div>

      <div class="space-y-2">
        <p class="px-0.5 text-xs font-medium text-theme-accent-deep">最近请求流水</p>
        <div
          v-if="tokenUsageLogs.length === 0"
          class="rounded-2xl border border-dashed border-theme-border bg-theme-surface/70 px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          暂无 API 调用记录。在聊天、剧情模式、记忆总结或翻译发起真实对话后会自动记录 Token 用量。
        </div>

        <div
          v-for="log in tokenUsageLogs.slice(0, 30)"
          :key="log.id"
          class="flex items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface px-3 py-2.5 text-xs"
        >
          <div class="min-w-0">
            <p class="font-medium text-theme-ink truncate">
              {{ log.characterName }} · {{ formatModeLabel(log.mode) }}
            </p>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted truncate">
              {{ log.model || '未命名模型' }} · {{ log.isEstimated ? '本地估算' : '接口实报' }}
            </p>
          </div>
          <div class="shrink-0 text-right tabular-nums">
            <p class="font-semibold text-theme-ink">{{ log.totalTokens.toLocaleString() }}</p>
            <p class="text-[10px] text-theme-ink-muted">
              {{ log.promptTokens }}+{{ log.completionTokens }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 2: Prompt Pipeline & Prefix Cache Inspector -->
    <div
      v-else-if="activeTab === 'inspector'"
      class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 pb-16"
    >
      <div class="grid grid-cols-3 gap-2">
        <div class="col-span-2">
          <label class="block text-[11px] font-medium text-theme-accent-deep">检查角色</label>
          <select
            v-model="inspectCharId"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
          >
            <option v-if="characters.length === 0" value="">暂无角色</option>
            <option v-for="c in characters" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <div>
          <label class="block text-[11px] font-medium text-theme-accent-deep">场景模式</label>
          <select
            v-model="inspectMode"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs text-theme-ink focus:outline-none"
          >
            <option value="chat">聊天室</option>
            <option value="story">剧情模式</option>
          </select>
        </div>
      </div>

      <div
        v-if="!pipelineInspection"
        class="rounded-2xl border border-dashed border-theme-border bg-theme-surface/70 px-4 py-8 text-center text-xs text-theme-ink-muted"
      >
        请先在通讯录创建至少一位角色，即可实时透视发给大模型的上下文序列。
      </div>

      <template v-else>
        <!-- Summary Metrics -->
        <div class="space-y-2.5 rounded-2xl border border-theme-border bg-theme-surface p-3.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
              <Layers :size="14" />
              <span>当前上下文预算与前缀结构</span>
            </div>
            <span class="text-xs font-semibold text-theme-ink tabular-nums">
              约 {{ pipelineInspection.totalTokens.toLocaleString() }} tokens
            </span>
          </div>

          <div class="space-y-1">
            <div class="flex justify-between text-[11px] text-theme-ink-muted tabular-nums">
              <span>静态可缓存前缀 {{ pipelineInspection.prefixRatio }}% ({{ pipelineInspection.prefixTokens }})</span>
              <span>动态区 {{ pipelineInspection.dynamicTokens }}</span>
            </div>
            <div class="flex h-2 w-full overflow-hidden rounded-full bg-theme-surface-muted">
              <div
                class="h-full bg-theme-accent"
                :style="{ width: `${pipelineInspection.prefixRatio}%` }"
              />
            </div>
          </div>

          <div class="grid grid-cols-5 gap-1 border-t border-theme-border pt-2 text-center text-[10px] tabular-nums">
            <div>
              <p class="text-theme-ink-muted">预设</p>
              <p class="font-semibold text-theme-ink">{{ pipelineInspection.sectionBreakdown.preset }}</p>
            </div>
            <div>
              <p class="text-theme-ink-muted">角色卡</p>
              <p class="font-semibold text-theme-ink">{{ pipelineInspection.sectionBreakdown.character }}</p>
            </div>
            <div>
              <p class="text-theme-ink-muted">世界书</p>
              <p class="font-semibold text-theme-ink">{{ pipelineInspection.sectionBreakdown.worldBook }}</p>
            </div>
            <div>
              <p class="text-theme-ink-muted">记忆库</p>
              <p class="font-semibold text-theme-ink">{{ pipelineInspection.sectionBreakdown.memory }}</p>
            </div>
            <div>
              <p class="text-theme-ink-muted">对话</p>
              <p class="font-semibold text-theme-ink">{{ pipelineInspection.sectionBreakdown.history }}</p>
            </div>
          </div>

          <p class="text-[11px] text-theme-ink-muted">
            命中世界书：{{
              pipelineInspection.matchedWorldBookTitles.length > 0
                ? pipelineInspection.matchedWorldBookTitles.join('、')
                : '无触发条目'
            }}
          </p>
        </div>

        <!-- Compiled Messages Sequence -->
        <div class="space-y-2">
          <p class="px-0.5 text-xs font-medium text-theme-accent-deep">
            实际发送消息列表（共 {{ pipelineInspection.messages.length }} 段）
          </p>

          <div
            v-for="(msg, idx) in pipelineInspection.messages"
            :key="idx"
            class="rounded-2xl border border-theme-border bg-theme-surface p-3"
          >
            <button
              type="button"
              class="flex w-full items-center justify-between gap-2 text-left"
              @click="toggleMessageExpand(idx)"
            >
              <div class="min-w-0 flex-1">
                <p class="text-xs font-semibold text-theme-ink">
                  #{{ idx + 1 }} · {{ formatRoleLabel(msg.role) }} · {{ msg.zone === 'prefix' ? '静态前缀' : '动态区' }}
                </p>
                <p v-if="!expandedMessageIndices[idx]" class="mt-0.5 truncate text-[11px] text-theme-ink-muted">
                  {{ msg.content }}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-1.5 text-[11px] text-theme-ink-muted tabular-nums">
                <span>{{ msg.tokens }} tok</span>
                <ChevronDown v-if="expandedMessageIndices[idx]" :size="14" />
                <ChevronRight v-else :size="14" />
              </div>
            </button>

            <pre
              v-if="expandedMessageIndices[idx]"
              class="mt-2 whitespace-pre-wrap break-words rounded-xl bg-theme-bg p-2.5 text-[11px] leading-relaxed text-theme-ink"
            >{{ msg.content }}</pre>
          </div>
        </div>
      </template>
    </div>

    <!-- TAB 3: RikkaHub Engine Tuning -->
    <div
      v-else
      class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 pb-16"
    >
      <div class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface p-3.5">
        <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
          <Cpu :size="14" />
          <span>RikkaHub 核心管线优化</span>
        </div>

        <div class="flex items-center justify-between gap-3 border-t border-theme-border pt-3">
          <div>
            <p class="text-xs font-semibold text-theme-ink">前缀缓存优化 (Prefix Cache)</p>
            <p class="mt-0.5 text-[11px] leading-relaxed text-theme-ink-muted">
              将动态时间与短期检索记忆沉降至动态尾部，保证系统提示词与角色卡前缀稳定不变，提升 DeepSeek/Claude/OpenAI 缓存命中率。
            </p>
          </div>
          <ElasticSwitch
            :model-value="tavernSettings.prefixCacheOptimization"
            aria-label="开启前缀缓存优化"
            size="sm"
            @update:model-value="(v) => updateTavernSettings({ prefixCacheOptimization: v })"
          />
        </div>

        <div class="flex items-center justify-between gap-3 border-t border-theme-border pt-3">
          <div>
            <p class="text-xs font-semibold text-theme-ink">自动剥离思考链 (&lt;think&gt;)</p>
            <p class="mt-0.5 text-[11px] leading-relaxed text-theme-ink-muted">
              自动过滤推理模型返回的 &lt;think&gt;、&lt;thought&gt; 与 &lt;reasoning&gt; 标签，避免污染聊天正文与语音播报。
            </p>
          </div>
          <ElasticSwitch
            :model-value="tavernSettings.stripThinking"
            aria-label="自动剥离思考链"
            size="sm"
            @update:model-value="(v) => updateTavernSettings({ stripThinking: v })"
          />
        </div>

        <div class="flex items-center justify-between gap-3 border-t border-theme-border pt-3">
          <div>
            <p class="text-xs font-semibold text-theme-ink">聊天/剧情显示快捷指令栏</p>
            <p class="mt-0.5 text-[11px] leading-relaxed text-theme-ink-muted">
              在聊天室与剧情输入框上方展示已启用的快捷指令芯片，支持单手一键发送或填入微调。
            </p>
          </div>
          <ElasticSwitch
            :model-value="tavernSettings.showQuickReplyBar"
            aria-label="显示快捷指令栏"
            size="sm"
            @update:model-value="(v) => updateTavernSettings({ showQuickReplyBar: v })"
          />
        </div>
      </div>

      <div class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface p-3.5">
        <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
          <ShieldCheck :size="14" />
          <span>防空回与翻译设置</span>
        </div>

        <div class="flex items-center justify-between gap-3 border-t border-theme-border pt-3">
          <div>
            <p class="text-xs font-semibold text-theme-ink">防空回自动重试次数</p>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted">
              模型返回空正文或仅含思考标签时自动附带引导重试
            </p>
          </div>
          <select
            :value="tavernSettings.antiBlankRetries"
            class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs font-medium text-theme-ink tabular-nums focus:outline-none"
            @change="
              updateTavernSettings({
                antiBlankRetries: Number(($event.target as HTMLSelectElement).value),
              })
            "
          >
            <option :value="0">0 次（关闭）</option>
            <option :value="1">1 次（推荐）</option>
            <option :value="2">2 次</option>
            <option :value="3">3 次</option>
          </select>
        </div>

        <div class="flex items-center justify-between gap-3 border-t border-theme-border pt-3">
          <div>
            <p class="text-xs font-semibold text-theme-ink">消息翻译目标语言</p>
            <p class="mt-0.5 text-[11px] text-theme-ink-muted">
              点击单条消息「翻译」按钮时默认翻成的语种
            </p>
          </div>
          <select
            :value="tavernSettings.translateTargetLang"
            class="rounded-xl border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs font-medium text-theme-ink focus:outline-none"
            @change="
              updateTavernSettings({
                translateTargetLang: ($event.target as HTMLSelectElement).value,
              })
            "
          >
            <option value="简体中文">简体中文</option>
            <option value="繁体中文">繁体中文</option>
            <option value="English">English</option>
            <option value="日本語">日本語</option>
            <option value="한국어">한국어</option>
          </select>
        </div>
      </div>
    </div>
  </section>
</template>
