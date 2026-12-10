<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ArrowLeftRight,
  ArrowRight,
  Edit3,
  Network,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import type { CharacterProfile, CharacterRelationEdge } from '../types/models';

const store = useAppStore();

const characters = computed(() => store.characters.value);
const relations = computed(() => store.characterRelations.value);

const selectedCharId = ref<string>(characters.value[0]?.id || '');
const showEditor = ref(false);
const avatarFailed = ref<Record<string, boolean>>({});

const draftId = ref<string | undefined>(undefined);
const draftFromId = ref('');
const draftToId = ref('');
const draftCallName = ref('');
const draftRelationLabel = ref('');
const draftAttitudeNote = ref('');
const draftCloseness = ref(60);
const formNotice = ref('');

const charMap = computed(() => {
  const map = new Map<string, CharacterProfile>();
  for (const c of characters.value) {
    map.set(c.id, c);
  }
  return map;
});

const effectiveSelectedId = computed(() => {
  if (selectedCharId.value && charMap.value.has(selectedCharId.value)) {
    return selectedCharId.value;
  }
  return characters.value[0]?.id || '';
});

const selectedChar = computed(
  () => charMap.value.get(effectiveSelectedId.value) ?? null
);

// Compute circular constellation node coordinates inside a 320x250 SVG viewBox
const SVG_W = 320;
const SVG_H = 250;
const CENTER_X = SVG_W / 2;
const CENTER_Y = SVG_H / 2;

interface GraphNode {
  char: CharacterProfile;
  x: number;
  y: number;
}

const graphNodes = computed<GraphNode[]>(() => {
  const list = characters.value;
  if (list.length === 0) return [];
  if (list.length === 1) {
    return [{ char: list[0], x: CENTER_X, y: CENTER_Y }];
  }
  if (list.length === 2) {
    return [
      { char: list[0], x: 86, y: CENTER_Y },
      { char: list[1], x: 234, y: CENTER_Y },
    ];
  }
  const rx = list.length <= 4 ? 98 : 112;
  const ry = list.length <= 4 ? 74 : 84;
  return list.map((char, idx) => {
    const angle = -Math.PI / 2 + (idx / list.length) * Math.PI * 2;
    return {
      char,
      x: Math.round((CENTER_X + Math.cos(angle) * rx) * 10) / 10,
      y: Math.round((CENTER_Y + Math.sin(angle) * ry) * 10) / 10,
    };
  });
});

const nodePosMap = computed(() => {
  const map = new Map<string, GraphNode>();
  for (const n of graphNodes.value) {
    map.set(n.char.id, n);
  }
  return map;
});

interface RenderedEdge {
  edge: CharacterRelationEdge;
  pathD: string;
  labelX: number;
  labelY: number;
  isOutgoingFromSelected: boolean;
  isIncomingToSelected: boolean;
  strokeColor: string;
}

const renderedEdges = computed<RenderedEdge[]>(() => {
  const selId = effectiveSelectedId.value;
  const results: RenderedEdge[] = [];
  const nodeRadius = 21;

  for (const edge of relations.value) {
    const fromNode = nodePosMap.value.get(edge.fromCharId);
    const toNode = nodePosMap.value.get(edge.toCharId);
    if (!fromNode || !toNode) continue;

    const dx = toNode.x - fromNode.x;
    const dy = toNode.y - fromNode.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    // Perpendicular normal always curves to the right-hand side of A->B vector,
    // so A->B and B->A naturally bow apart into opposite arcs!
    const nx = -uy;
    const ny = ux;
    const curveOffset = Math.min(34, Math.max(18, dist * 0.2));

    const startX = fromNode.x + ux * nodeRadius + nx * 4;
    const startY = fromNode.y + uy * nodeRadius + ny * 4;
    const endX = toNode.x - ux * (nodeRadius + 5) + nx * 4;
    const endY = toNode.y - uy * (nodeRadius + 5) + ny * 4;

    const midX = (startX + endX) / 2 + nx * curveOffset;
    const midY = (startY + endY) / 2 + ny * curveOffset;

    const labelX = 0.25 * startX + 0.5 * midX + 0.25 * endX;
    const labelY = 0.25 * startY + 0.5 * midY + 0.25 * endY;

    const isOut = edge.fromCharId === selId;
    const isIn = edge.toCharId === selId;
    const strokeColor = isOut
      ? '#4B6E8C'
      : isIn
        ? '#B36D4B'
        : '#9AA8B5';

    results.push({
      edge,
      pathD: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      labelX: Math.round(labelX * 10) / 10,
      labelY: Math.round(labelY * 10) / 10,
      isOutgoingFromSelected: isOut,
      isIncomingToSelected: isIn,
      strokeColor,
    });
  }

  // Draw selected edges last so they sit visually on top
  return results.sort((a, b) => {
    const scoreA = a.isOutgoingFromSelected ? 2 : a.isIncomingToSelected ? 1 : 0;
    const scoreB = b.isOutgoingFromSelected ? 2 : b.isIncomingToSelected ? 1 : 0;
    return scoreA - scoreB;
  });
});

const outgoingEdgesForSelected = computed(() =>
  relations.value.filter((e) => e.fromCharId === effectiveSelectedId.value)
);

const incomingEdgesForSelected = computed(() =>
  relations.value.filter((e) => e.toCharId === effectiveSelectedId.value)
);

function getCharName(id: string): string {
  return charMap.value.get(id)?.name || '未知角色';
}

function getCharAvatar(id: string): string {
  return charMap.value.get(id)?.avatar || '';
}

function openCreateEditor(fromId?: string, toId?: string) {
  if (characters.value.length < 2) return;
  const resolvedFrom =
    fromId && charMap.value.has(fromId)
      ? fromId
      : effectiveSelectedId.value || characters.value[0].id;
  const fallbackTo =
    characters.value.find((c) => c.id !== resolvedFrom)?.id || '';
  const resolvedTo =
    toId && toId !== resolvedFrom && charMap.value.has(toId) ? toId : fallbackTo;

  const existing = relations.value.find(
    (e) => e.fromCharId === resolvedFrom && e.toCharId === resolvedTo
  );

  if (existing) {
    loadEdgeIntoEditor(existing);
  } else {
    draftId.value = undefined;
    draftFromId.value = resolvedFrom;
    draftToId.value = resolvedTo;
    draftCallName.value = '';
    draftRelationLabel.value = '';
    draftAttitudeNote.value = '';
    draftCloseness.value = 60;
    formNotice.value = '';
    showEditor.value = true;
  }
}

function loadEdgeIntoEditor(edge: CharacterRelationEdge) {
  draftId.value = edge.id;
  draftFromId.value = edge.fromCharId;
  draftToId.value = edge.toCharId;
  draftCallName.value = edge.callName;
  draftRelationLabel.value = edge.relationLabel;
  draftAttitudeNote.value = edge.attitudeNote;
  draftCloseness.value = edge.closeness;
  formNotice.value = '';
  showEditor.value = true;
}

function handlePairChange() {
  if (draftFromId.value === draftToId.value) {
    const other = characters.value.find((c) => c.id !== draftFromId.value);
    if (other) draftToId.value = other.id;
  }
  const existing = relations.value.find(
    (e) => e.fromCharId === draftFromId.value && e.toCharId === draftToId.value
  );
  if (existing) {
    draftId.value = existing.id;
    draftCallName.value = existing.callName;
    draftRelationLabel.value = existing.relationLabel;
    draftAttitudeNote.value = existing.attitudeNote;
    draftCloseness.value = existing.closeness;
  } else {
    draftId.value = undefined;
    draftCallName.value = '';
    draftRelationLabel.value = '';
    draftAttitudeNote.value = '';
    draftCloseness.value = 60;
  }
  formNotice.value = '';
}

function swapDirection() {
  const prevFrom = draftFromId.value;
  const prevTo = draftToId.value;
  if (!prevFrom || !prevTo || prevFrom === prevTo) return;
  draftFromId.value = prevTo;
  draftToId.value = prevFrom;
  handlePairChange();
}

function handleSaveEdge() {
  if (!draftFromId.value || !draftToId.value || draftFromId.value === draftToId.value) {
    formNotice.value = '请选择两个不同的角色。';
    return;
  }
  if (!draftRelationLabel.value.trim() && !draftAttitudeNote.value.trim() && !draftCallName.value.trim()) {
    formNotice.value = '请至少填写称呼、关系标签或态度描述中的一项。';
    return;
  }
  store.saveCharacterRelation({
    id: draftId.value,
    fromCharId: draftFromId.value,
    toCharId: draftToId.value,
    callName: draftCallName.value,
    relationLabel: draftRelationLabel.value || '相识',
    attitudeNote: draftAttitudeNote.value,
    closeness: draftCloseness.value,
  });
  selectedCharId.value = draftFromId.value;
  showEditor.value = false;
}

function handleDeleteEdge(edgeId: string) {
  store.deleteCharacterRelation(edgeId);
  if (draftId.value === edgeId) {
    showEditor.value = false;
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- Empty / < 2 chars state -->
    <div
      v-if="characters.length < 2"
      class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-surface-soft/75 px-5 py-12 text-center"
    >
      <div class="flex h-14 w-14 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
        <Network :size="26" :stroke-width="1.8" />
      </div>
      <h2 class="mt-4 text-base font-semibold text-theme-ink">至少需要 2 位角色</h2>
      <p class="mt-1.5 max-w-[250px] text-xs leading-relaxed text-theme-ink-muted">
        在通讯录创建或导入 2 位以上角色后，即可绘制并设定「A 对 B」与「B 对 A」各自独立的单向称呼、关系与态度，自动同步至聊天、群聊、剧情与圈子。
      </p>
    </div>

    <template v-else>
      <!-- Top Action Strip -->
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <p class="text-xs font-semibold text-theme-ink">游戏感人际关系图谱</p>
          <p class="text-[11px] text-theme-ink-muted truncate">
            点击头像聚焦视角 · 蓝线为TA看别人，暖橙线为别人看TA
          </p>
        </div>
        <button
          type="button"
          class="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent transition hover:bg-theme-accent-deep active:scale-95"
          @click="openCreateEditor(effectiveSelectedId)"
        >
          <Plus :size="14" />
          <span class="whitespace-nowrap">设定关系</span>
        </button>
      </div>

      <!-- Interactive Game-Style Relationship Web SVG -->
      <div class="relative overflow-hidden rounded-3xl border border-theme-border bg-theme-surface p-2 shadow-[0_6px_20px_rgba(46,58,70,0.06)]">
        <svg
          :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
          class="block h-[250px] w-full select-none"
          role="img"
          aria-label="角色单向关系网络图"
        >
          <defs>
            <radialGradient id="relGridBg" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stop-color="rgba(110, 133, 155, 0.10)" />
              <stop offset="100%" stop-color="rgba(110, 133, 155, 0.01)" />
            </radialGradient>
            <marker
              id="arrow-out"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#4B6E8C" />
            </marker>
            <marker
              id="arrow-in"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#B36D4B" />
            </marker>
            <marker
              id="arrow-muted"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#9AA8B5" />
            </marker>
            <clipPath
              v-for="node in graphNodes"
              :id="`clip_${node.char.id}`"
              :key="`clip_${node.char.id}`"
            >
              <circle :cx="node.x" :cy="node.y" r="18" />
            </clipPath>
          </defs>

          <!-- Subtle constellation orbit rings -->
          <rect x="0" y="0" :width="SVG_W" :height="SVG_H" rx="18" fill="url(#relGridBg)" />
          <ellipse
            :cx="CENTER_X"
            :cy="CENTER_Y"
            rx="105"
            ry="78"
            fill="none"
            stroke="rgba(110,133,155,0.16)"
            stroke-dasharray="4 4"
          />
          <circle
            :cx="CENTER_X"
            :cy="CENTER_Y"
            r="38"
            fill="none"
            stroke="rgba(110,133,155,0.12)"
            stroke-dasharray="3 4"
          />

          <!-- Directed curved arrows -->
          <g v-for="item in renderedEdges" :key="item.edge.id">
            <path
              :d="item.pathD"
              fill="none"
              :stroke="item.strokeColor"
              :stroke-width="item.isOutgoingFromSelected || item.isIncomingToSelected ? 2.1 : 1.25"
              :stroke-opacity="item.isOutgoingFromSelected || item.isIncomingToSelected ? 0.92 : 0.42"
              :marker-end="
                item.isOutgoingFromSelected
                  ? 'url(#arrow-out)'
                  : item.isIncomingToSelected
                    ? 'url(#arrow-in)'
                    : 'url(#arrow-muted)'
              "
              class="cursor-pointer transition-opacity"
              @click="loadEdgeIntoEditor(item.edge)"
            />
            <!-- Edge tag on focused arrows -->
            <g
              v-if="item.isOutgoingFromSelected || item.isIncomingToSelected"
              class="cursor-pointer"
              @click="loadEdgeIntoEditor(item.edge)"
            >
              <rect
                :x="item.labelX - 24"
                :y="item.labelY - 9"
                width="48"
                height="18"
                rx="6"
                fill="#FCFBF8"
                :stroke="item.strokeColor"
                stroke-width="1"
              />
              <text
                :x="item.labelX"
                :y="item.labelY + 3.5"
                text-anchor="middle"
                font-size="9"
                font-weight="600"
                :fill="item.strokeColor"
              >
                {{ item.edge.relationLabel.slice(0, 4) || '关系' }}
              </text>
            </g>
          </g>

          <!-- Character Avatar Nodes -->
          <g
            v-for="node in graphNodes"
            :key="node.char.id"
            class="cursor-pointer"
            @click="selectedCharId = node.char.id"
          >
            <circle
              :cx="node.x"
              :cy="node.y"
              r="21"
              fill="#FFFFFF"
              :stroke="effectiveSelectedId === node.char.id ? '#4B6E8C' : '#D4CEC2'"
              :stroke-width="effectiveSelectedId === node.char.id ? 2.6 : 1.5"
            />
            <image
              v-if="node.char.avatar && !avatarFailed[node.char.id]"
              :href="node.char.avatar"
              :x="node.x - 18"
              :y="node.y - 18"
              width="36"
              height="36"
              preserveAspectRatio="xMidYMid slice"
              :clip-path="`url(#clip_${node.char.id})`"
              @error="avatarFailed[node.char.id] = true"
            />
            <text
              v-else
              :x="node.x"
              :y="node.y + 4.5"
              text-anchor="middle"
              font-size="13"
              font-weight="700"
              fill="#4B6277"
            >
              {{ node.char.name.slice(0, 1) || '?' }}
            </text>

            <text
              :x="node.x"
              :y="node.y + 32"
              text-anchor="middle"
              font-size="10.5"
              :font-weight="effectiveSelectedId === node.char.id ? '700' : '500'"
              :fill="effectiveSelectedId === node.char.id ? '#2D3C4A' : '#5E6873'"
            >
              {{ node.char.name.slice(0, 6) }}
            </text>
          </g>
        </svg>

        <!-- Legend -->
        <div class="flex items-center justify-center gap-4 border-t border-theme-border/70 pt-2 pb-1 text-[11px] text-theme-ink-muted">
          <span class="inline-flex items-center gap-1.5">
            <span class="h-0.5 w-4 rounded bg-[#4B6E8C]" />
            <span>{{ selectedChar?.name || '选中角色' }} → 他人</span>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-0.5 w-4 rounded bg-[#B36D4B]" />
            <span>他人 → {{ selectedChar?.name || '选中角色' }}</span>
          </span>
        </div>
      </div>

      <!-- Selected Character Perspective Card: Outgoing & Incoming One-Way Relations -->
      <div v-if="selectedChar" class="space-y-3">
        <!-- Outgoing: Selected Char -> Others -->
        <div class="rounded-2xl border border-theme-border bg-theme-surface-soft/80 p-3.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold text-[#3C5C78]">
              {{ selectedChar.name }} 对他人的单向态度（{{ outgoingEdgesForSelected.length }}）
            </h3>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-lg bg-theme-tint px-2.5 py-1 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="openCreateEditor(selectedChar.id)"
            >
              <Plus :size="12" />
              <span>添加</span>
            </button>
          </div>

          <p
            v-if="outgoingEdgesForSelected.length === 0"
            class="mt-2.5 text-xs text-theme-ink-muted"
          >
            尚未设定 {{ selectedChar.name }} 对其他角色的称呼或单向看法。
          </p>

          <div v-else class="mt-2.5 space-y-2">
            <div
              v-for="edge in outgoingEdgesForSelected"
              :key="edge.id"
              class="rounded-xl border border-theme-border bg-theme-surface p-2.5"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-theme-ink">
                  <span class="truncate">{{ selectedChar.name }}</span>
                  <ArrowRight :size="13" class="shrink-0 text-[#4B6E8C]" />
                  <span class="truncate">{{ getCharName(edge.toCharId) }}</span>
                  <span class="shrink-0 text-[11px] font-medium text-[#4B6E8C]">
                    · {{ edge.relationLabel }}
                  </span>
                </div>
                <div class="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label="编辑该单向关系"
                    class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink"
                    @click="loadEdgeIntoEditor(edge)"
                  >
                    <Edit3 :size="13" />
                  </button>
                  <button
                    type="button"
                    aria-label="删除该单向关系"
                    class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-[#FAF0EE] hover:text-[#A44A42]"
                    @click="handleDeleteEdge(edge.id)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </div>
              </div>

              <div class="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-theme-ink-muted tabular-nums">
                <span>称呼：{{ edge.callName || getCharName(edge.toCharId) }}</span>
                <span aria-hidden="true">·</span>
                <span>亲近度 {{ edge.closeness }}</span>
              </div>
              <p v-if="edge.attitudeNote" class="mt-1 text-xs leading-relaxed text-theme-ink">
                {{ edge.attitudeNote }}
              </p>
            </div>
          </div>
        </div>

        <!-- Incoming: Others -> Selected Char -->
        <div class="rounded-2xl border border-theme-border bg-theme-surface-soft/60 p-3.5">
          <h3 class="text-xs font-semibold text-[#9A593C]">
            他人对 {{ selectedChar.name }} 的单向态度（{{ incomingEdgesForSelected.length }}）
          </h3>

          <p
            v-if="incomingEdgesForSelected.length === 0"
            class="mt-2 text-xs text-theme-ink-muted"
          >
            暂无其他角色对 {{ selectedChar.name }} 的单向描述。
          </p>

          <div v-else class="mt-2.5 space-y-2">
            <div
              v-for="edge in incomingEdgesForSelected"
              :key="edge.id"
              class="rounded-xl border border-theme-border bg-theme-surface p-2.5"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-theme-ink">
                  <span class="truncate">{{ getCharName(edge.fromCharId) }}</span>
                  <ArrowRight :size="13" class="shrink-0 text-[#B36D4B]" />
                  <span class="truncate">{{ selectedChar.name }}</span>
                  <span class="shrink-0 text-[11px] font-medium text-[#B36D4B]">
                    · {{ edge.relationLabel }}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="编辑反向关系"
                  class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink"
                  @click="loadEdgeIntoEditor(edge)"
                >
                  <Edit3 :size="13" />
                </button>
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-theme-ink-muted tabular-nums">
                <span>称呼：{{ edge.callName || selectedChar.name }}</span>
                <span aria-hidden="true">·</span>
                <span>亲近度 {{ edge.closeness }}</span>
              </div>
              <p v-if="edge.attitudeNote" class="mt-1 text-xs leading-relaxed text-theme-ink">
                {{ edge.attitudeNote }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- One-Way Relationship Editor Modal -->
    <div
      v-if="showEditor"
      class="absolute inset-0 z-30 flex items-end justify-center bg-black/45 p-3 backdrop-blur-xs sm:items-center"
      @click.self="showEditor = false"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="编辑角色单向关系"
        class="w-full max-w-[372px] rounded-3xl border border-theme-border bg-theme-bg p-4 shadow-2xl"
      >
        <div class="flex items-center justify-between border-b border-theme-border pb-2.5">
          <h2 class="text-sm font-semibold text-theme-ink">设定单向关系（A → B）</h2>
          <button
            type="button"
            aria-label="关闭弹窗"
            class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint"
            @click="showEditor = false"
          >
            <X :size="16" />
          </button>
        </div>

        <div class="mt-3 space-y-3">
          <!-- Direction selector with quick A <-> B swap -->
          <div class="flex items-center gap-2">
            <div class="min-w-0 flex-1">
              <label class="block text-[11px] font-medium text-theme-ink-muted">发起方 A</label>
              <select
                v-model="draftFromId"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs font-medium text-theme-ink focus:border-theme-accent focus:outline-none"
                @change="handlePairChange"
              >
                <option v-for="c in characters" :key="c.id" :value="c.id">
                  {{ c.name }}
                </option>
              </select>
            </div>

            <button
              type="button"
              aria-label="对调方向填写对方视角"
              title="对调 A → B 为 B → A"
              class="mt-5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="swapDirection"
            >
              <ArrowLeftRight :size="15" />
            </button>

            <div class="min-w-0 flex-1">
              <label class="block text-[11px] font-medium text-theme-ink-muted">目标方 B</label>
              <select
                v-model="draftToId"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs font-medium text-theme-ink focus:border-theme-accent focus:outline-none"
                @change="handlePairChange"
              >
                <option
                  v-for="c in characters"
                  :key="c.id"
                  :value="c.id"
                  :disabled="c.id === draftFromId"
                >
                  {{ c.name }}
                </option>
              </select>
            </div>
          </div>

          <div class="flex items-center gap-2 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2 text-xs text-theme-ink">
            <div class="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-theme-tint">
              <img
                v-if="getCharAvatar(draftFromId)"
                :src="getCharAvatar(draftFromId)"
                :alt="getCharName(draftFromId)"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover"
              />
              <User v-else :size="12" />
            </div>
            <span class="truncate font-semibold">{{ getCharName(draftFromId) }}</span>
            <ArrowRight :size="14" class="shrink-0 text-theme-accent" />
            <span class="truncate font-semibold">{{ getCharName(draftToId) }}</span>
            <span class="ml-auto shrink-0 text-[11px] text-theme-ink-muted">仅代表 A 对 B</span>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">A 对 B 的称呼</label>
              <input
                v-model="draftCallName"
                type="text"
                placeholder="如：阿彻 / 师兄"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-[11px] font-medium text-theme-accent-deep">关系标签</label>
              <input
                v-model="draftRelationLabel"
                type="text"
                placeholder="如：损友 / 暗恋 / 宿敌"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-[11px]">
              <label class="font-medium text-theme-accent-deep">亲近程度</label>
              <span class="font-semibold text-theme-ink tabular-nums">{{ draftCloseness }} / 100</span>
            </div>
            <input
              v-model.number="draftCloseness"
              type="range"
              min="1"
              max="100"
              class="mt-1 w-full accent-[#5F778D]"
            />
          </div>

          <div>
            <label class="block text-[11px] font-medium text-theme-accent-deep">
              {{ getCharName(draftFromId) }} 对 {{ getCharName(draftToId) }} 的单向态度与印象
            </label>
            <textarea
              v-model="draftAttitudeNote"
              rows="3"
              placeholder="例如：嘴上总嫌对方麻烦，其实每次对方遇到事都会悄悄帮忙兜底。"
              class="mt-1 w-full resize-none rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-xs leading-relaxed text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <p v-if="formNotice" class="text-xs text-[#A44A42]">{{ formNotice }}</p>

          <div class="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              class="min-h-[38px] rounded-xl border border-theme-border bg-theme-surface px-3.5 text-xs font-medium text-theme-ink-muted"
              @click="showEditor = false"
            >
              取消
            </button>
            <button
              type="button"
              class="min-h-[38px] rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
              @click="handleSaveEdge"
            >
              保存关系
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
