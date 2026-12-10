<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Map as MapIcon,
  ShieldCheck,
  Users,
  X,
} from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import type {
  CharacterProfile,
  IslandCharacterState,
  IslandChildProfile,
  IslandInteriorRoomId,
} from '../types/models';
import type { IslandSeason, IslandTimeOfDay, IslandWeather } from '../utils/islandAtmosphere';
import { getIslandInteriorRoomMeta } from '../utils/islandCharacters';
import { getChildStageLabel } from '../utils/islandFamilyEngine';
import IslandGuestModals from './IslandGuestModals.vue';
import IslandBehaviorPolicyModal from './IslandBehaviorPolicyModal.vue';
import IslandChildModal from './IslandChildModal.vue';
import modernLivingImg from '../assets/images/room_living_view_1796048134134.jpg';
import modernStudyImg from '../assets/images/room_study_view_1796048134584.jpg';
import modernMasterImg from '../assets/images/room_master_view_1796048135801.jpg';
import modernGuestImg from '../assets/images/room_guest_view_1796048136299.jpg';
import modernBathImg from '../assets/images/room_bath_plumbing_view_1796049242638.jpg';
import modernKitchenDiningImg from '../assets/images/interior_kitchen_dining_1796047519532.jpg';

import frenchLivingImg from '../assets/images/french_living_view_1796050614609.jpg';
import frenchKitchenDiningImg from '../assets/images/french_kitchen_dining_view_1796050615434.jpg';
import frenchMasterImg from '../assets/images/french_master_view_1796050616236.jpg';
import frenchStudyImg from '../assets/images/french_study_view_1796050617614.jpg';
import frenchGuestImg from '../assets/images/french_guest_view_1796050617743.jpg';
import frenchBathImg from '../assets/images/french_bath_view_1796050618687.jpg';
import frenchTerraceImg from '../assets/images/french_terrace_view_1796052722889.jpg';

import creamBathImg from '../assets/images/cream_bath_view_1796052724569.jpg';
import creamTerraceImg from '../assets/images/cream_terrace_view_1796052726624.jpg';
import creamKitchenDiningImg from '../assets/images/cream_kitchen_dining_view_1796052725300.jpg';
import creamLivingGuestImg from '../assets/images/cream_living_guest_view_1796052728199.jpg';
import creamStudyMasterImg from '../assets/images/cream_study_master_view_1796052728597.jpg';

import modernTerraceImg from '../assets/images/room_terrace_drying_view_1796048622446.jpg';

import chineseLivingImg from '../assets/images/chinese_living_view_1796053348883.jpg';
import chineseKitchenDiningImg from '../assets/images/chinese_kitchen_dining_view_1796053349765.jpg';
import chineseMasterImg from '../assets/images/chinese_master_view_1796053351010.jpg';
import chineseStudyImg from '../assets/images/chinese_study_view_1796053350644.jpg';
import chineseGuestImg from '../assets/images/chinese_guest_view_1796053351869.jpg';
import chineseBathImg from '../assets/images/chinese_bath_view_1796053351707.jpg';
import chineseTerraceImg from '../assets/images/chinese_terrace_view_1796053352100.jpg';

import pastoralLivingImg from '../assets/images/pastoral_living_view_1796053380383.jpg';
import pastoralKitchenDiningImg from '../assets/images/pastoral_kitchen_dining_view_1796053380337.jpg';
import pastoralMasterImg from '../assets/images/pastoral_master_view_1796053382196.jpg';
import pastoralStudyImg from '../assets/images/pastoral_study_view_1796053382464.jpg';
import pastoralGuestImg from '../assets/images/pastoral_guest_view_1796053382134.jpg';
import pastoralBathImg from '../assets/images/pastoral_bath_view_1796053472057.jpg';
import pastoralTerraceImg from '../assets/images/pastoral_terrace_view_1796053384857.jpg';

import japaneseLivingImg from '../assets/images/japanese_living_view_1796053472607.jpg';
import japaneseKitchenDiningImg from '../assets/images/japanese_kitchen_dining_view_1796053473849.jpg';
import japaneseMasterImg from '../assets/images/japanese_master_view_1796053473778.jpg';
import japaneseStudyImg from '../assets/images/japanese_study_view_1796053474339.jpg';
import japaneseGuestImg from '../assets/images/japanese_guest_view_1796053475094.jpg';
import japaneseBathImg from '../assets/images/japanese_bath_view_1796053475128.jpg';
import japaneseTerraceImg from '../assets/images/japanese_terrace_view_1796053476886.jpg';

const props = withDefaults(
  defineProps<{
    initialRoomId?: IslandInteriorRoomId;
    weather?: IslandWeather;
    timeOfDay?: IslandTimeOfDay;
    season?: IslandSeason;
  }>(),
  {
    initialRoomId: 'living',
    weather: 'clear',
    timeOfDay: 'day',
    season: 'spring',
  }
);

const emit = defineEmits<{
  (e: 'exit'): void;
  (e: 'focusExterior', characterId: string): void;
}>();

const store = useAppStore();
const showGuestManager = ref(false);
const showBehaviorPolicyModal = ref(false);
const policyInitialCharacterId = ref<string | null>(null);
const activeGuestCardId = ref<string | null>(null);
const activeChildId = ref<string | null>(null);
const avatarErrorMap = ref<Record<string, boolean>>({});
const userAvatarError = ref(false);
const expandedMapSize = ref({ w: 340, h: 240 });

const userDisplayName = computed(
  () => store.globalMask.value?.name?.trim() || '我'
);

const userDisplayAvatar = computed(
  () => store.globalMask.value?.avatar || ''
);

function openBehaviorPolicy(characterId?: string) {
  policyInitialCharacterId.value = characterId ?? null;
  showBehaviorPolicyModal.value = true;
}

type InteriorStyleId = 'chinese' | 'pastoral' | 'japanese' | 'cream' | 'french' | 'modern';

type RoomId =
  | 'living'
  | 'dining'
  | 'kitchen'
  | 'master'
  | 'study'
  | 'guest'
  | 'bath'
  | 'terrace';

interface RoomSpec {
  id: RoomId;
  label: string;
  leftZone: string;
  centerZone: string;
  rightZone: string;
  images: Record<InteriorStyleId, string>;
  panWindow: [number, number];
  panWindows?: Partial<Record<InteriorStyleId, [number, number]>>;
  defaultPan: number;
  defaultPans?: Partial<Record<InteriorStyleId, number>>;
  bounds: { x1: number; z1: number; x2: number; z2: number };
  labelPos: { x: number; z: number };
  vantage: { x: number; z: number; baseAngle: number; sweepHalfAngle: number; coneRadius: number };
  neighbors: { up?: RoomId; down?: RoomId; left?: RoomId; right?: RoomId };
}

const INTERIOR_STYLES: Array<{ id: InteriorStyleId; label: string }> = [
  { id: 'chinese', label: '新中式' },
  { id: 'pastoral', label: '田园风' },
  { id: 'japanese', label: '日式风' },
  { id: 'cream', label: '少女奶油' },
  { id: 'french', label: '法式轻奢' },
  { id: 'modern', label: '现代自然' },
];

const WORLD_BOUNDS = {
  minX: -8.35,
  maxX: 8.35,
  minZ: -4.7,
  maxZ: 6.45,
};

const ROOMS: RoomSpec[] = [
  {
    id: 'bath',
    label: '洗浴房',
    leftZone: '玻璃淋浴区',
    centerZone: '靠墙浴缸与双台盆',
    rightZone: '洗衣烘干区与高窗',
    images: {
      chinese: chineseBathImg,
      pastoral: pastoralBathImg,
      japanese: japaneseBathImg,
      cream: creamBathImg,
      french: frenchBathImg,
      modern: modernBathImg,
    },
    panWindow: [0, 1],
    defaultPan: 0.5,
    bounds: { x1: -7.6, z1: -3.8, x2: -3.3, z2: -0.35 },
    labelPos: { x: -5.45, z: -1.6 },
    vantage: { x: -5.3, z: -0.75, baseAngle: -Math.PI * 0.5, sweepHalfAngle: 0.62, coneRadius: 2.55 },
    neighbors: { down: 'master', right: 'guest' },
  },
  {
    id: 'master',
    label: '主卧',
    leftZone: '通向露台推拉门',
    centerZone: '主卧休息区',
    rightZone: '主卧床头与壁灯',
    images: {
      chinese: chineseMasterImg,
      pastoral: pastoralMasterImg,
      japanese: japaneseMasterImg,
      cream: creamStudyMasterImg,
      french: frenchMasterImg,
      modern: modernMasterImg,
    },
    panWindow: [0, 1],
    panWindows: { cream: [0.52, 1.0] },
    defaultPan: 0.5,
    defaultPans: { cream: 0.5 },
    bounds: { x1: -7.6, z1: -0.35, x2: -3.3, z2: 2.9 },
    labelPos: { x: -5.45, z: 2.15 },
    vantage: { x: -3.7, z: 1.55, baseAngle: Math.PI, sweepHalfAngle: 0.65, coneRadius: 2.85 },
    neighbors: { up: 'bath', down: 'terrace', right: 'living' },
  },
  {
    id: 'terrace',
    label: '露台小院',
    leftZone: '玻璃护栏与休闲区',
    centerZone: '露台小院 · 廊架户外区',
    rightZone: '晾衣架与绿植花池',
    images: {
      chinese: chineseTerraceImg,
      pastoral: pastoralTerraceImg,
      japanese: japaneseTerraceImg,
      cream: creamTerraceImg,
      french: frenchTerraceImg,
      modern: modernTerraceImg,
    },
    panWindow: [0, 1],
    defaultPan: 0.5,
    bounds: { x1: -7.6, z1: 2.9, x2: 0.4, z2: 5.4 },
    labelPos: { x: -3.7, z: 4.9 },
    vantage: { x: -0.35, z: 4.15, baseAngle: Math.PI, sweepHalfAngle: 0.55, coneRadius: 3.4 },
    neighbors: { up: 'master', right: 'living' },
  },
  {
    id: 'guest',
    label: '次卧',
    leftZone: '嵌入式衣柜与共浴门',
    centerZone: '次卧休息区',
    rightZone: '北向花园采光窗',
    images: {
      chinese: chineseGuestImg,
      pastoral: pastoralGuestImg,
      japanese: japaneseGuestImg,
      cream: creamLivingGuestImg,
      french: frenchGuestImg,
      modern: modernGuestImg,
    },
    panWindow: [0, 1],
    panWindows: { cream: [0.57, 1.0] },
    defaultPan: 0.5,
    defaultPans: { cream: 0.52 },
    bounds: { x1: -3.3, z1: -3.9, x2: 0.1, z2: -1.25 },
    labelPos: { x: -1.6, z: -1.7 },
    vantage: { x: -0.65, z: -1.6, baseAngle: -Math.PI * 0.58, sweepHalfAngle: 0.62, coneRadius: 2.25 },
    neighbors: { left: 'bath', down: 'living' },
  },
  {
    id: 'study',
    label: '书房',
    leftZone: '书柜墙与办公区',
    centerZone: '书房 · 电脑办公桌',
    rightZone: '北向花园采光窗',
    images: {
      chinese: chineseStudyImg,
      pastoral: pastoralStudyImg,
      japanese: japaneseStudyImg,
      cream: creamStudyMasterImg,
      french: frenchStudyImg,
      modern: modernStudyImg,
    },
    panWindow: [0, 1],
    panWindows: { cream: [0.0, 0.48] },
    defaultPan: 0.5,
    defaultPans: { cream: 0.48 },
    bounds: { x1: 0.1, z1: -3.9, x2: 3.2, z2: -1.25 },
    labelPos: { x: 1.65, z: -1.7 },
    vantage: { x: 1.65, z: -1.55, baseAngle: -Math.PI * 0.5, sweepHalfAngle: 0.62, coneRadius: 2.2 },
    neighbors: { right: 'kitchen' },
  },
  {
    id: 'living',
    label: '客厅',
    leftZone: '南向全景露台窗',
    centerZone: '客厅 · 沙发与壁炉',
    rightZone: '入户门厅通道',
    images: {
      chinese: chineseLivingImg,
      pastoral: pastoralLivingImg,
      japanese: japaneseLivingImg,
      cream: creamLivingGuestImg,
      french: frenchLivingImg,
      modern: modernLivingImg,
    },
    panWindow: [0, 1],
    panWindows: { cream: [0.0, 0.56] },
    defaultPan: 0.5,
    defaultPans: { cream: 0.46 },
    bounds: { x1: -3.3, z1: -1.25, x2: 3.2, z2: 3.3 },
    labelPos: { x: -0.75, z: 2.65 },
    vantage: { x: 1.45, z: 1.85, baseAngle: -Math.PI * 0.88, sweepHalfAngle: 0.62, coneRadius: 3.15 },
    neighbors: { up: 'guest', down: 'terrace', left: 'master', right: 'dining' },
  },
  {
    id: 'kitchen',
    label: '厨房',
    leftZone: '厨房备餐操作区',
    centerZone: '开放厨房与大理石岛台',
    rightZone: '连通餐厅视角',
    images: {
      chinese: chineseKitchenDiningImg,
      pastoral: pastoralKitchenDiningImg,
      japanese: japaneseKitchenDiningImg,
      cream: creamKitchenDiningImg,
      french: frenchKitchenDiningImg,
      modern: modernKitchenDiningImg,
    },
    panWindow: [0.0, 0.57],
    panWindows: {
      chinese: [0.0, 0.55],
      pastoral: [0.0, 0.56],
      japanese: [0.0, 0.56],
      cream: [0.0, 0.5],
    },
    defaultPan: 0.4,
    defaultPans: {
      chinese: 0.42,
      pastoral: 0.42,
      japanese: 0.42,
      cream: 0.44,
    },
    bounds: { x1: 3.2, z1: -4.2, x2: 7.6, z2: -0.2 },
    labelPos: { x: 5.4, z: -3.7 },
    vantage: { x: 3.65, z: -2.0, baseAngle: -0.18, sweepHalfAngle: 0.5, coneRadius: 2.75 },
    neighbors: { left: 'study', down: 'dining' },
  },
  {
    id: 'dining',
    label: '餐厅',
    leftZone: '厨房岛台吧椅',
    centerZone: '餐厅 · 实木餐桌区',
    rightZone: '东南向花园落地窗',
    images: {
      chinese: chineseKitchenDiningImg,
      pastoral: pastoralKitchenDiningImg,
      japanese: japaneseKitchenDiningImg,
      cream: creamKitchenDiningImg,
      french: frenchKitchenDiningImg,
      modern: modernKitchenDiningImg,
    },
    panWindow: [0.43, 1.0],
    panWindows: {
      chinese: [0.45, 1.0],
      pastoral: [0.44, 1.0],
      japanese: [0.44, 1.0],
      cream: [0.5, 1.0],
    },
    defaultPan: 0.58,
    defaultPans: {
      chinese: 0.58,
      pastoral: 0.58,
      japanese: 0.58,
      cream: 0.56,
    },
    bounds: { x1: 3.2, z1: -0.2, x2: 7.6, z2: 4.1 },
    labelPos: { x: 5.4, z: 3.55 },
    vantage: { x: 3.65, z: 1.65, baseAngle: 0.14, sweepHalfAngle: 0.52, coneRadius: 2.95 },
    neighbors: { left: 'living', up: 'kitchen' },
  },
];

const ROOM_LABELS: Record<RoomId, string> = ROOMS.reduce(
  (acc, r) => {
    acc[r.id] = r.label;
    return acc;
  },
  {} as Record<RoomId, string>
);

const interiorStyle = ref<InteriorStyleId>('chinese');
const activeRoomId = ref<RoomId>(props.initialRoomId ?? 'living');
const activeRoom = computed(() => ROOMS.find((r) => r.id === activeRoomId.value) ?? ROOMS[5]);
const activeRoomImage = computed(() => activeRoom.value.images[interiorStyle.value]);
const activePanWindow = computed<[number, number]>(
  () => activeRoom.value.panWindows?.[interiorStyle.value] ?? activeRoom.value.panWindow
);
const activeDefaultPan = computed<number>(
  () => activeRoom.value.defaultPans?.[interiorStyle.value] ?? activeRoom.value.defaultPan
);

const currentPan = ref(activeDefaultPan.value);
const targetPan = ref(activeDefaultPan.value);
const isDragging = ref(false);
const imageLoadFailed = ref(false);
const isMapExpanded = ref(false);

const viewportRef = ref<HTMLDivElement | null>(null);
const expandedCanvasRef = ref<HTMLCanvasElement | null>(null);
const viewportSize = ref({ w: 380, h: 680 });

const IMAGE_ASPECT = 16 / 9;

const panGeometry = computed(() => {
  const { w, h } = viewportSize.value;
  const safeH = Math.max(h, 1);
  const safeW = Math.max(w, 1);
  const [panMin, panMax] = activePanWindow.value;
  const span = Math.max(panMax - panMin, 0.25);

  const imgW = Math.round(Math.max(safeH * IMAGE_ASPECT, (safeW * 1.55) / span));
  const startX = panMin * imgW;
  const endX = Math.max(startX, panMax * imgW - safeW);

  return {
    width: imgW,
    height: Math.round(safeH),
    startX,
    travel: Math.max(0, endX - startX),
  };
});

const panTranslateX = computed(() => {
  const { startX, travel } = panGeometry.value;
  return -(startX + currentPan.value * travel);
});

const currentFacingLabel = computed(() => {
  const p = currentPan.value;
  const r = activeRoom.value;
  if (p < 0.36) return r.leftZone;
  if (p > 0.64) return r.rightZone;
  return r.centerZone;
});

const guestCharacters = computed<CharacterProfile[]>(() =>
  store.characters.value
    .filter((c) => store.islandGuestIds.value.includes(c.id))
    .slice(0, 3)
);

const indoorGuestCount = computed(() =>
  guestCharacters.value.filter(
    (c) => store.islandCharacterStates.value[c.id]?.locationArea === 'interior'
  ).length
);

interface InteriorRoomMarker {
  character: CharacterProfile;
  state: IslandCharacterState;
  screenX: number;
  screenY: number;
}

const driftPhase = ref(0);
let driftTimerId: number | null = null;

const currentRoomMarkers = computed<InteriorRoomMarker[]>(() => {
  const [panMin, panMax] = activePanWindow.value;
  const { width, height } = panGeometry.value;
  const tx = panTranslateX.value;
  const phase = driftPhase.value;
  const markers: InteriorRoomMarker[] = [];

  guestCharacters.value.forEach((char, idx) => {
    const st = store.islandCharacterStates.value[char.id];
    if (!st || st.locationArea !== 'interior') return;
    if ((st.interiorRoomId ?? 'living') !== activeRoomId.value) return;

    const basePanX = st.interiorPanX ?? 0.5;
    const gentleDrift = Math.sin(phase + idx * 2.1) * 0.045;
    const clampedRoomPan = Math.max(0.16, Math.min(0.84, basePanX + gentleDrift));
    const imgNormX = panMin + clampedRoomPan * (panMax - panMin);
    const screenX = Math.round(tx + imgNormX * width);
    const screenY = Math.round((st.interiorY ?? 0.64) * height);

    markers.push({
      character: char,
      state: st,
      screenX,
      screenY,
    });
  });

  return markers;
});

const currentRoomUserMarker = computed<{
  screenX: number;
  screenY: number;
  statusText: string;
} | null>(() => {
  const u = store.islandUserState.value;
  if (!store.globalMask.value || u.locationArea !== 'interior' || u.interiorRoomId !== activeRoomId.value) {
    return null;
  }
  const [panMin, panMax] = activePanWindow.value;
  const { width, height } = panGeometry.value;
  const tx = panTranslateX.value;
  const clampedPan = Math.max(0.18, Math.min(0.82, u.interiorPanX ?? 0.42));
  const imgNormX = panMin + clampedPan * (panMax - panMin);
  return {
    screenX: Math.round(tx + imgNormX * width),
    screenY: Math.round((u.interiorY ?? 0.68) * height),
    statusText: u.statusText || '在别墅室内活动',
  };
});

interface InteriorChildMarker {
  child: IslandChildProfile;
  screenX: number;
  screenY: number;
}

const currentRoomChildMarkers = computed<InteriorChildMarker[]>(() => {
  const [panMin, panMax] = activePanWindow.value;
  const { width, height } = panGeometry.value;
  const tx = panTranslateX.value;
  const list: InteriorChildMarker[] = [];

  store.islandChildren.value.forEach((child, idx) => {
    if (child.locationArea !== 'interior') return;
    if ((child.interiorRoomId ?? 'master') !== activeRoomId.value) return;

    const basePan = 0.36 + (idx % 3) * 0.16;
    const clampedPan = Math.max(0.18, Math.min(0.82, basePan));
    const imgNormX = panMin + clampedPan * (panMax - panMin);
    list.push({
      child,
      screenX: Math.round(tx + imgNormX * width),
      screenY: Math.round(0.76 * height),
    });
  });

  return list;
});

interface FloorplanAvatarPin {
  key: string;
  isUser: boolean;
  isChild?: boolean;
  characterId?: string;
  childId?: string;
  roomId: IslandInteriorRoomId;
  name: string;
  avatar: string;
  leftPx: number;
  topPx: number;
}

const floorplanAvatarPins = computed<FloorplanAvatarPin[]>(() => {
  if (!isMapExpanded.value) return [];
  const { wx, wy } = computeFloorplanTransform(
    expandedMapSize.value.w,
    expandedMapSize.value.h,
    false
  );

  const byRoom = new Map<
    IslandInteriorRoomId,
    Array<{
      key: string;
      isUser: boolean;
      isChild?: boolean;
      characterId?: string;
      childId?: string;
      name: string;
      avatar: string;
    }>
  >();

  for (const char of guestCharacters.value) {
    const st = store.islandCharacterStates.value[char.id];
    if (st?.locationArea === 'interior') {
      const rid = (st.interiorRoomId ?? 'living') as IslandInteriorRoomId;
      const list = byRoom.get(rid) ?? [];
      list.push({
        key: `char_${char.id}`,
        isUser: false,
        characterId: char.id,
        name: char.name,
        avatar: char.avatar || '',
      });
      byRoom.set(rid, list);
    }
  }

  for (const kid of store.islandChildren.value) {
    if (kid.locationArea === 'interior') {
      const rid = (kid.interiorRoomId ?? 'master') as IslandInteriorRoomId;
      const list = byRoom.get(rid) ?? [];
      list.push({
        key: `kid_${kid.id}`,
        isUser: false,
        isChild: true,
        childId: kid.id,
        name: kid.name,
        avatar: kid.avatar || '',
      });
      byRoom.set(rid, list);
    }
  }

  const u = store.islandUserState.value;
  if (store.globalMask.value && u.locationArea === 'interior') {
    const urid = (u.interiorRoomId ?? activeRoomId.value) as IslandInteriorRoomId;
    const list = byRoom.get(urid) ?? [];
    list.push({
      key: 'user_self',
      isUser: true,
      name: userDisplayName.value,
      avatar: userDisplayAvatar.value,
    });
    byRoom.set(urid, list);
  }

  const pins: FloorplanAvatarPin[] = [];
  for (const [rid, items] of byRoom.entries()) {
    const meta = getIslandInteriorRoomMeta(rid);
    items.forEach((item, idx) => {
      const offsetX = (idx - (items.length - 1) * 0.5) * 26;
      pins.push({
        key: item.key,
        isUser: item.isUser,
        isChild: item.isChild,
        characterId: item.characterId,
        childId: item.childId,
        roomId: rid,
        name: item.name,
        avatar: item.avatar,
        leftPx: Math.round(wx(meta.mapX) + offsetX),
        topPx: Math.round(wy(meta.mapZ)),
      });
    });
  }
  return pins;
});

function handleInteriorFocusCharacter(charId: string) {
  const st = store.islandCharacterStates.value[charId];
  if (st?.locationArea === 'interior') {
    const targetRoom = st.interiorRoomId ?? 'living';
    selectRoom(targetRoom, true);
    const roomPan = st.interiorPanX ?? 0.5;
    targetPan.value = clampPan(roomPan);
    schedulePanAnimation();
    return;
  }
  emit('focusExterior', charId);
}

let dragStartX = 0;
let dragStartPan = 0.5;
let animRafId = 0;
let resizeObserver: ResizeObserver | null = null;

function clampPan(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function redrawAllMaps() {
  if (isMapExpanded.value && expandedCanvasRef.value) {
    renderFloorplanToCanvas(expandedCanvasRef.value, false);
  }
}

function stepPanAnimation() {
  const diff = targetPan.value - currentPan.value;
  if (Math.abs(diff) < 0.0008) {
    currentPan.value = targetPan.value;
    animRafId = 0;
    redrawAllMaps();
    return;
  }
  currentPan.value += diff * 0.18;
  redrawAllMaps();
  animRafId = window.requestAnimationFrame(stepPanAnimation);
}

function schedulePanAnimation() {
  if (!animRafId) {
    animRafId = window.requestAnimationFrame(stepPanAnimation);
  }
}

function handlePointerDown(e: PointerEvent) {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  isDragging.value = true;
  dragStartX = e.clientX;
  dragStartPan = targetPan.value;
  (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);
}

function handlePointerMove(e: PointerEvent) {
  if (!isDragging.value) return;
  const travel = Math.max(panGeometry.value.travel, 180);
  const dx = e.clientX - dragStartX;
  targetPan.value = clampPan(dragStartPan - dx / travel);
  schedulePanAnimation();
}

function handlePointerUp(e: PointerEvent) {
  if (!isDragging.value) return;
  isDragging.value = false;
  (e.currentTarget as HTMLElement)?.releasePointerCapture?.(e.pointerId);
}

function handleWheel(e: WheelEvent) {
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (Math.abs(delta) < 0.5) return;
  e.preventDefault();
  targetPan.value = clampPan(targetPan.value + delta / 850);
  schedulePanAnimation();
}

function selectRoom(id: RoomId, closeExpanded = false) {
  const next = ROOMS.find((r) => r.id === id);
  if (!next) return;
  if (closeExpanded) {
    isMapExpanded.value = false;
  }
  store.setIslandUserState({
    locationArea: 'interior',
    zoneId: 'villa',
    interiorRoomId: id,
  });
  if (activeRoomId.value === id) return;
  imageLoadFailed.value = false;
  activeRoomId.value = id;
  const nextPan = next.defaultPans?.[interiorStyle.value] ?? next.defaultPan;
  currentPan.value = nextPan;
  targetPan.value = nextPan;
  redrawAllMaps();
}

function setInteriorStyle(styleId: InteriorStyleId) {
  if (interiorStyle.value === styleId) return;
  imageLoadFailed.value = false;
  interiorStyle.value = styleId;
  const nextPan = activeRoom.value.defaultPans?.[styleId] ?? activeRoom.value.defaultPan;
  currentPan.value = nextPan;
  targetPan.value = nextPan;
  redrawAllMaps();
}

function computeFloorplanTransform(cssW: number, cssH: number, compact: boolean) {
  const pad = compact ? 3 : 10;
  const availW = Math.max(cssW - pad * 2, 1);
  const availH = Math.max(cssH - pad * 2, 1);
  const worldW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
  const worldH = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
  const scale = Math.min(availW / worldW, availH / worldH);
  const offsetX = (cssW - worldW * scale) * 0.5;
  const offsetY = (cssH - worldH * scale) * 0.5;
  return {
    scale,
    offsetX,
    offsetY,
    wx: (x: number) => offsetX + (x - WORLD_BOUNDS.minX) * scale,
    wy: (z: number) => offsetY + (z - WORLD_BOUNDS.minZ) * scale,
    ws: (meters: number) => meters * scale,
  };
}

function handleExpandedFloorplanClick(e: MouseEvent) {
  const canvas = expandedCanvasRef.value;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const { scale, offsetX, offsetY } = computeFloorplanTransform(rect.width, rect.height, false);
  const worldX = WORLD_BOUNDS.minX + (e.clientX - rect.left - offsetX) / scale;
  const worldZ = WORLD_BOUNDS.minZ + (e.clientY - rect.top - offsetY) / scale;

  for (const room of ROOMS) {
    const b = room.bounds;
    if (worldX >= b.x1 && worldX <= b.x2 && worldZ >= b.z1 && worldZ <= b.z2) {
      selectRoom(room.id, true);
      return;
    }
  }
}

function renderFloorplanToCanvas(canvas: HTMLCanvasElement, compact: boolean) {
  const parent = canvas.parentElement;
  if (!parent) return;

  const cssW = Math.max(parent.clientWidth, 1);
  const cssH = Math.max(parent.clientHeight, 1);
  if (
    !compact &&
    (expandedMapSize.value.w !== cssW || expandedMapSize.value.h !== cssH)
  ) {
    expandedMapSize.value = { w: cssW, h: cssH };
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { wx, wy, ws } = computeFloorplanTransform(cssW, cssH, compact);
  const styleFloorMap: Record<
    InteriorStyleId,
    { oak: string; living: string; stone: string; kitchen: string }
  > = {
    chinese: { oak: '#CCA77F', living: '#D1AE88', stone: '#DFD9CE', kitchen: '#D8D4CC' },
    pastoral: { oak: '#DCBD8F', living: '#DFC397', stone: '#E9E2D4', kitchen: '#E4DAC6' },
    japanese: { oak: '#E5CFAF', living: '#E8D5B8', stone: '#ECE7DC', kitchen: '#E7DAC2' },
    cream: { oak: '#EFE3D1', living: '#F2E7D7', stone: '#F4EFE6', kitchen: '#F1E8DA' },
    french: { oak: '#DFC7A5', living: '#E2CCA9', stone: '#EAE5DC', kitchen: '#E2CBA7' },
    modern: { oak: '#D3B590', living: '#D4B792', stone: '#DFD6C5', kitchen: '#E5DFCE' },
  };
  const isFrench = interiorStyle.value === 'french';
  const floorPalette = styleFloorMap[interiorStyle.value];

  ctx.save();
  ctx.scale(dpr, dpr);

  // Outer architectural lawn stage
  ctx.fillStyle = '#D5D8CE';
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.fillStyle = '#8FA07B';
  ctx.fillRect(wx(-8.2), wy(-4.55), ws(16.4), ws(10.85));

  ctx.fillStyle = '#6A6D70';
  ctx.fillRect(wx(-7.95), wy(-4.35), ws(15.9), ws(8.95));

  // Soft building drop shadow
  ctx.fillStyle = 'rgba(24, 28, 30, 0.22)';
  ctx.fillRect(wx(-7.6) + 1.5, wy(-3.8) + 2, ws(4.3), ws(6.7));
  ctx.fillRect(wx(-3.3) + 1.5, wy(-3.9) + 2, ws(6.5), ws(7.2));
  ctx.fillRect(wx(3.2) + 1.5, wy(-4.2) + 2, ws(4.4), ws(8.3));

  const fillWorldRect = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    fill: string,
    stroke?: string,
    lineW = 0.8
  ) => {
    const x = wx(x1);
    const y = wy(z1);
    const w = ws(x2 - x1);
    const h = ws(z2 - z1);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      ctx.strokeRect(x, y, w, h);
    }
  };

  const drawFurn = (x1: number, z1: number, x2: number, z2: number, fill: string, stroke = '#7A7063') => {
    if (!compact) {
      ctx.fillStyle = 'rgba(28, 25, 21, 0.16)';
      ctx.fillRect(wx(x1) + 1.1, wy(z1) + 1.4, ws(x2 - x1), ws(z2 - z1));
    }
    fillWorldRect(x1, z1, x2, z2, fill, stroke, compact ? 0.5 : 0.75);
  };

  // --- 1. ROOM FLOOR FINISHES (Synced subtly with active interior theme) ---
  const oakTone = floorPalette.oak;
  const oakLiving = floorPalette.living;
  const stoneTone = floorPalette.stone;
  const kitchenFloor = floorPalette.kitchen;

  fillWorldRect(-7.6, -3.8, -3.3, -0.35, stoneTone); // Shared Bathroom (NW)
  fillWorldRect(-7.6, -0.35, -3.3, 2.9, oakTone); // Master Bedroom (SW)
  fillWorldRect(-3.3, -3.9, 0.1, -1.25, oakTone); // Guest Bedroom (North-Center-West)
  fillWorldRect(0.1, -3.9, 3.2, -1.25, oakTone); // Study (North-Center-East)
  fillWorldRect(-3.3, -1.25, 3.2, 3.3, oakLiving); // Living Room (South-Center)
  fillWorldRect(0.65, 1.35, 2.85, 3.3, '#EAE4DA'); // Entry Foyer inside front door
  fillWorldRect(3.2, -4.2, 7.6, -0.2, kitchenFloor); // Kitchen (NE)
  fillWorldRect(3.2, -0.2, 7.6, 4.1, kitchenFloor); // Dining Room (SE)

  if (!compact) {
    ctx.strokeStyle = 'rgba(128, 96, 62, 0.18)';
    ctx.lineWidth = 0.55;
    for (let z = -3.5; z < 3.2; z += 0.35) {
      if (z < 2.85) {
        ctx.beginPath();
        ctx.moveTo(wx(-7.55), wy(z));
        ctx.lineTo(wx(-3.35), wy(z));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(wx(-3.25), wy(z));
      ctx.lineTo(wx(3.15), wy(z));
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(148, 138, 118, 0.25)';
    for (let x = 3.5; x < 7.5; x += 0.7) {
      ctx.beginPath();
      ctx.moveTo(wx(x), wy(-4.15));
      ctx.lineTo(wx(x), wy(4.05));
      ctx.stroke();
    }
  }

  // --- 2. EXTERIOR VERANDA TERRACE, DRYING RACK & ENTRY STEPS ---
  fillWorldRect(-7.6, 2.9, 3.2, 5.4, '#C9C4BA', '#A29C90', compact ? 0.5 : 0.8);
  fillWorldRect(0.55, 5.4, 2.8, 5.95, '#B7B2A8', '#8F8A80', 0.65);
  fillWorldRect(0.55, 5.95, 2.8, 6.45, '#ABA69C', '#878279', 0.65);

  fillWorldRect(-7.55, 3.05, -6.45, 5.2, '#D7CEBE', '#9B9180', 0.6);
  for (const [gx, gz, r, c] of [
    [-7.0, 3.6, 0.42, '#5F7D4C'],
    [-7.0, 4.35, 0.34, '#6F8B59'],
    [-6.95, 4.9, 0.28, '#536E43'],
  ] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(wx(gx), wy(gz), ws(r), 0, Math.PI * 2);
    ctx.fill();
  }

  drawFurn(-5.5, 3.35, -3.75, 4.0, '#4E5359', '#2E3236');
  drawFurn(-4.35, 3.35, -3.75, 4.6, '#4E5359', '#2E3236');
  drawFurn(-5.25, 4.15, -4.55, 4.65, '#DED8CC', '#9E9689');

  // Clothes Drying Rack (晾衣架)
  drawFurn(-3.05, 3.35, -1.75, 3.9, '#ECE9E1', '#2B2F34');
  if (!compact) {
    ctx.strokeStyle = '#31353B';
    ctx.lineWidth = 1.0;
    for (let rz = 3.47; rz <= 3.82; rz += 0.16) {
      ctx.beginPath();
      ctx.moveTo(wx(-2.98), wy(rz));
      ctx.lineTo(wx(-1.82), wy(rz));
      ctx.stroke();
    }
  }

  ctx.strokeStyle = 'rgba(138, 88, 48, 0.42)';
  ctx.lineWidth = compact ? 0.7 : 1.3;
  for (let px = -7.35; px <= -3.45; px += 0.55) {
    ctx.beginPath();
    ctx.moveTo(wx(px), wy(2.95));
    ctx.lineTo(wx(px), wy(4.9));
    ctx.stroke();
  }
  ctx.strokeStyle = '#6A94AE';
  ctx.lineWidth = compact ? 1.0 : 1.8;
  ctx.beginPath();
  ctx.moveTo(wx(-7.5), wy(5.35));
  ctx.lineTo(wx(0.45), wy(5.35));
  ctx.stroke();

  // --- 3. FURNITURE & ARCHITECTURAL EQUIPMENT ---
  // (A) Shared Bathroom (NW) — Shower West + Wall-Plumbed Tub North + Vanity North + Washer/Dryer
  fillWorldRect(-7.5, -3.7, -6.2, -1.75, '#EAE6DF', isFrench ? '#A68852' : '#7090A3', compact ? 0.7 : 1.1);
  drawFurn(-6.08, -3.76, -4.75, -2.88, '#FAF8F3', '#9E9689');
  ctx.fillStyle = '#A8D0DC';
  ctx.fillRect(wx(-5.96), wy(-3.62), ws(1.08), ws(0.62));
  if (!compact) {
    ctx.fillStyle = '#B89456';
    ctx.fillRect(wx(-5.48), wy(-3.76), ws(0.16), ws(0.1));
  }
  drawFurn(-4.6, -3.76, -3.4, -3.05, '#6B4B35', '#442E20');
  ctx.fillStyle = '#F7F4EE';
  ctx.fillRect(wx(-4.48), wy(-3.62), ws(0.44), ws(0.38));
  ctx.fillRect(wx(-3.94), wy(-3.62), ws(0.44), ws(0.38));

  drawFurn(-4.15, -1.35, -3.42, -0.68, '#F6F7F8', '#525860');
  drawFurn(-4.95, -1.35, -4.22, -0.68, '#F6F7F8', '#525860');
  if (!compact) {
    ctx.strokeStyle = '#68737E';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(wx(-3.78), wy(-1.01), ws(0.18), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(wx(-4.58), wy(-1.01), ws(0.18), 0, Math.PI * 2);
    ctx.stroke();
  }

  // (B) Master Bedroom (SW)
  drawFurn(-6.8, -0.05, -4.3, 2.05, '#EBE5DA', '#C4BAA9');
  drawFurn(-6.35, -0.25, -4.75, 1.55, '#F7F5F0', '#ABA294');
  ctx.fillStyle = '#CEC6B8';
  ctx.fillRect(wx(-6.35), wy(-0.25), ws(1.6), ws(0.35));
  drawFurn(-6.85, -0.25, -6.42, 0.25, '#684934');
  drawFurn(-4.68, -0.25, -4.25, 0.25, '#684934');

  // (C) Guest Bedroom (North-Center-West)
  drawFurn(-3.22, -3.8, -2.65, -2.5, '#EFEBE3', '#B5AEA0');
  drawFurn(-2.4, -3.7, -0.35, -1.9, '#EBE5DA', '#C4BAA9');
  drawFurn(-2.05, -3.82, -0.75, -2.1, '#F5F2EA', '#ABA294');
  ctx.fillStyle = '#CBC3B5';
  ctx.fillRect(wx(-2.05), wy(-3.82), ws(1.3), ws(0.32));
  drawFurn(-2.48, -3.82, -2.1, -3.38, '#684934');
  drawFurn(-0.7, -3.82, -0.32, -3.38, '#684934');

  // (D) Study (North-Center-East) — Backlit bookcase + walnut desk + Desktop Computer
  drawFurn(0.18, -3.78, 2.75, -3.3, isFrench ? '#EDE6D8' : '#735139', '#4A3322');
  drawFurn(0.7, -3.05, 2.45, -1.85, '#DDD4C6', '#BEB3A2');
  drawFurn(0.9, -2.85, 2.25, -2.1, '#664631', '#3E291C');
  ctx.fillStyle = '#3A4048';
  ctx.fillRect(wx(1.25), wy(-2.7), ws(0.72), ws(0.08));
  ctx.fillStyle = '#DCE4EC';
  ctx.fillRect(wx(1.27), wy(-2.62), ws(0.68), ws(0.04));
  ctx.fillStyle = '#ECEFF2';
  ctx.fillRect(wx(1.38), wy(-2.42), ws(0.42), ws(0.14));
  drawFurn(1.35, -2.02, 1.82, -1.65, '#995E3D', '#5E3822');

  // (E) Living Room (South-Center)
  drawFurn(-2.85, -1.55, -1.85, -0.95, isFrench ? '#EAE2D6' : '#CBBBA4', '#7D705F');
  drawFurn(-2.4, -0.6, 0.15, 2.1, '#EDE7DC', '#C6BEB0');
  drawFurn(-1.55, 1.15, 0.2, 1.85, '#F7F4ED', '#BDB5A7');
  drawFurn(-0.45, 0.1, 0.2, 1.85, '#F7F4ED', '#BDB5A7');
  drawFurn(-1.95, 0.15, -1.05, 0.8, '#E4DDD1', '#AEA494');
  ctx.fillStyle = '#627E4F';
  ctx.beginPath();
  ctx.arc(wx(-2.85), wy(2.3), ws(0.32), 0, Math.PI * 2);
  ctx.fill();
  drawFurn(2.45, 1.4, 2.95, 2.65, '#5E412E', '#3A271B');

  // (F) Kitchen (NE)
  drawFurn(3.35, -4.12, 7.48, -3.45, '#EFEBE2', '#B4AC9E');
  drawFurn(6.8, -4.12, 7.48, -1.3, isFrench ? '#EDE7DC' : '#6B4D38', '#483324');
  drawFurn(4.3, -2.35, 6.05, -1.45, '#F6F3EC', '#B4ADA0');
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#925B3B';
    ctx.beginPath();
    ctx.arc(wx(4.65 + i * 0.52), wy(-1.18), ws(0.15), 0, Math.PI * 2);
    ctx.fill();
  }

  // (G) Dining Room (SE)
  drawFurn(4.6, 0.75, 6.25, 2.55, isFrench ? '#EAE3D8' : '#5D402E', '#382519');
  for (let i = 0; i < 3; i++) {
    const cz = 1.08 + i * 0.56;
    drawFurn(4.18, cz - 0.18, 4.52, cz + 0.18, '#C8AE8A');
    drawFurn(6.33, cz - 0.18, 6.67, cz + 0.18, '#C8AE8A');
  }

  // --- 4. ARCHITECTURAL WALLS, DOORS & WINDOWS ---
  ctx.strokeStyle = '#25292E';
  ctx.lineWidth = compact ? 1.4 : 2.6;
  ctx.lineJoin = 'miter';

  ctx.beginPath();
  ctx.moveTo(wx(-7.6), wy(-3.8));
  ctx.lineTo(wx(-3.3), wy(-3.8));
  ctx.lineTo(wx(-3.3), wy(-3.9));
  ctx.lineTo(wx(3.2), wy(-3.9));
  ctx.lineTo(wx(3.2), wy(-4.2));
  ctx.lineTo(wx(7.6), wy(-4.2));
  ctx.lineTo(wx(7.6), wy(4.1));
  ctx.lineTo(wx(3.2), wy(4.1));
  ctx.lineTo(wx(3.2), wy(3.3));
  ctx.lineTo(wx(-3.3), wy(3.3));
  ctx.lineTo(wx(-3.3), wy(2.9));
  ctx.lineTo(wx(-7.6), wy(2.9));
  ctx.closePath();
  ctx.stroke();

  ctx.lineWidth = compact ? 1.0 : 2.0;
  ctx.beginPath();
  ctx.moveTo(wx(-7.6), wy(-0.35));
  ctx.lineTo(wx(-6.6), wy(-0.35));
  ctx.moveTo(wx(-5.75), wy(-0.35));
  ctx.lineTo(wx(-3.3), wy(-0.35));

  ctx.moveTo(wx(-3.3), wy(-3.8));
  ctx.lineTo(wx(-3.3), wy(-2.35));
  ctx.moveTo(wx(-3.3), wy(-1.5));
  ctx.lineTo(wx(-3.3), wy(0.45));
  ctx.moveTo(wx(-3.3), wy(1.3));
  ctx.lineTo(wx(-3.3), wy(2.9));

  ctx.moveTo(wx(-3.3), wy(-1.25));
  ctx.lineTo(wx(-1.2), wy(-1.25));
  ctx.moveTo(wx(-0.4), wy(-1.25));
  ctx.lineTo(wx(3.2), wy(-1.25));

  ctx.moveTo(wx(0.1), wy(-3.9));
  ctx.lineTo(wx(0.1), wy(-1.25));

  ctx.moveTo(wx(3.2), wy(-3.9));
  ctx.lineTo(wx(3.2), wy(-2.65));
  ctx.moveTo(wx(3.2), wy(-1.8));
  ctx.lineTo(wx(3.2), wy(-0.2));

  ctx.moveTo(wx(3.2), wy(1.45));
  ctx.lineTo(wx(3.2), wy(3.3));
  ctx.stroke();

  if (!compact) {
    ctx.strokeStyle = 'rgba(42, 46, 51, 0.45)';
    ctx.lineWidth = 0.85;
    const drawDoorArc = (hx: number, hz: number, r: number, a1: number, a2: number) => {
      ctx.beginPath();
      ctx.arc(wx(hx), wy(hz), ws(r), a1, a2);
      ctx.stroke();
    };
    drawDoorArc(-6.6, -0.35, 0.8, -Math.PI * 0.5, 0);
    drawDoorArc(-3.3, -2.35, 0.8, 0, Math.PI * 0.5);
    drawDoorArc(-3.3, 0.45, 0.8, 0, Math.PI * 0.5);
    drawDoorArc(-1.2, -1.25, 0.78, -Math.PI * 0.5, 0);
    drawDoorArc(3.2, -2.65, 0.8, 0, Math.PI * 0.5);
  }

  ctx.strokeStyle = '#6C98B3';
  ctx.lineWidth = compact ? 1.4 : 2.6;
  const drawGlazing = (x1: number, z1: number, x2: number, z2: number) => {
    ctx.beginPath();
    ctx.moveTo(wx(x1), wy(z1));
    ctx.lineTo(wx(x2), wy(z2));
    ctx.stroke();
  };
  drawGlazing(-7.6, -2.5, -7.6, -0.75);
  drawGlazing(-7.6, 0.25, -7.6, 2.35);
  drawGlazing(-6.45, 2.9, -4.15, 2.9);
  drawGlazing(-2.75, -3.9, -0.55, -3.9);
  drawGlazing(0.8, -3.9, 2.9, -3.9);
  drawGlazing(-2.6, 3.3, 0.1, 3.3);
  drawGlazing(4.1, -4.2, 6.7, -4.2);
  drawGlazing(7.6, -3.1, 7.6, -1.0);
  drawGlazing(7.6, 0.75, 7.6, 3.45);
  drawGlazing(3.85, 4.1, 6.85, 4.1);

  ctx.strokeStyle = '#9D673A';
  ctx.lineWidth = compact ? 1.6 : 3.2;
  ctx.beginPath();
  ctx.moveTo(wx(0.95), wy(3.3));
  ctx.lineTo(wx(2.35), wy(3.3));
  ctx.stroke();

  // --- 5. ACTIVE ROOM HIGHLIGHT & LIVE FOV VIEWING CONE ---
  for (const room of ROOMS) {
    const b = room.bounds;
    if (room.id !== activeRoomId.value) {
      ctx.fillStyle = 'rgba(26, 30, 34, 0.16)';
      ctx.fillRect(wx(b.x1), wy(b.z1), ws(b.x2 - b.x1), ws(b.z2 - b.z1));
    }
  }
  const activeB = activeRoom.value.bounds;
  ctx.strokeStyle = '#D6913B';
  ctx.lineWidth = compact ? 1.5 : 2.2;
  ctx.strokeRect(
    wx(activeB.x1) + 0.8,
    wy(activeB.z1) + 0.8,
    ws(activeB.x2 - activeB.x1) - 1.6,
    ws(activeB.z2 - activeB.z1) - 1.6
  );

  const v = activeRoom.value.vantage;
  const vx = wx(v.x);
  const vy = wy(v.z);
  const offsetRatio = (currentPan.value - 0.5) * 2;
  const lookAngle = v.baseAngle + offsetRatio * v.sweepHalfAngle;
  const coneR = ws(v.coneRadius);
  const halfCone = 0.42;

  const fovGrad = ctx.createRadialGradient(vx, vy, 1.5, vx, vy, coneR);
  fovGrad.addColorStop(0, 'rgba(222, 150, 54, 0.58)');
  fovGrad.addColorStop(0.68, 'rgba(222, 150, 54, 0.24)');
  fovGrad.addColorStop(1, 'rgba(222, 150, 54, 0.02)');

  ctx.fillStyle = fovGrad;
  ctx.beginPath();
  ctx.moveTo(vx, vy);
  ctx.arc(vx, vy, coneR, lookAngle - halfCone, lookAngle + halfCone);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(206, 128, 34, 0.78)';
  ctx.lineWidth = compact ? 0.65 : 1.1;
  ctx.beginPath();
  ctx.moveTo(vx, vy);
  ctx.lineTo(vx + Math.cos(lookAngle - halfCone) * coneR, vy + Math.sin(lookAngle - halfCone) * coneR);
  ctx.moveTo(vx, vy);
  ctx.lineTo(vx + Math.cos(lookAngle + halfCone) * coneR, vy + Math.sin(lookAngle + halfCone) * coneR);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(vx, vy, compact ? 2.8 : 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#C97B24';
  ctx.beginPath();
  ctx.arc(vx, vy, compact ? 1.8 : 3.0, 0, Math.PI * 2);
  ctx.fill();

  // --- 6. ROOM LABELS & INDOOR GUEST PINS ON EXPANDED MAP ---
  if (!compact) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 10.5px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';

    ctx.fillStyle = 'rgba(42, 46, 51, 0.75)';
    ctx.fillText('入口', wx(1.65), wy(5.72));

    for (const room of ROOMS) {
      const isActive = room.id === activeRoomId.value;
      const lx = wx(room.labelPos.x);
      const ly = wy(room.labelPos.z);
      const textW = ctx.measureText(room.label).width + 11;

      ctx.fillStyle = isActive ? 'rgba(28, 32, 36, 0.90)' : 'rgba(28, 32, 36, 0.64)';
      ctx.fillRect(lx - textW * 0.5, ly - 8, textW, 16);

      ctx.fillStyle = isActive ? '#FFE5BA' : '#F4F1EA';
      ctx.fillText(room.label, lx, ly + 0.5);
    }
  }

  ctx.restore();
}

watch([activeRoomId, interiorStyle, () => store.islandCharacterStates.value], () => {
  redrawAllMaps();
}, { deep: true });

watch(
  () => props.initialRoomId,
  (nextRoom) => {
    if (nextRoom) selectRoom(nextRoom);
  }
);

watch(isMapExpanded, async (expanded) => {
  if (expanded) {
    await nextTick();
    if (expandedCanvasRef.value) {
      renderFloorplanToCanvas(expandedCanvasRef.value, false);
    }
  }
});

onMounted(() => {
  store.setIslandUserState({
    locationArea: 'interior',
    zoneId: 'villa',
    interiorRoomId: activeRoomId.value,
  });
  const vp = viewportRef.value;
  if (vp) {
    viewportSize.value = { w: vp.clientWidth, h: vp.clientHeight };
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        viewportSize.value = {
          w: Math.max(entry.contentRect.width, 1),
          h: Math.max(entry.contentRect.height, 1),
        };
      }
      redrawAllMaps();
    });
    resizeObserver.observe(vp);
  }
  driftTimerId = window.setInterval(() => {
    driftPhase.value += 0.14;
  }, 120);
  redrawAllMaps();
});

onBeforeUnmount(() => {
  if (animRafId) window.cancelAnimationFrame(animRafId);
  if (driftTimerId !== null) window.clearInterval(driftTimerId);
  resizeObserver?.disconnect();
});
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-[#1E2226]">
    <!-- Full-Screen First-Person Draggable Left/Right Room View -->
    <div
      ref="viewportRef"
      class="relative h-full w-full cursor-grab select-none overflow-hidden active:cursor-grabbing"
      style="touch-action: pan-y"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="handlePointerUp"
      @pointercancel="handlePointerUp"
      @wheel="handleWheel"
    >
      <Transition
        mode="out-in"
        enter-active-class="transition-opacity duration-200 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition-opacity duration-150 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="imageLoadFailed"
          :key="`fallback-${interiorStyle}-${activeRoom.id}`"
          class="flex h-full w-full flex-col items-center justify-center bg-[#25292E] px-6 text-center text-white/85"
        >
          <span class="text-sm font-semibold">{{ activeRoom.label }}</span>
          <span class="mt-1 text-xs text-white/60">{{ currentFacingLabel }}</span>
        </div>
        <img
          v-else
          :key="`${interiorStyle}-${activeRoom.id}`"
          :src="activeRoomImage"
          :alt="activeRoom.label"
          referrerpolicy="no-referrer"
          draggable="false"
          class="pointer-events-none block max-w-none select-none object-cover object-center will-change-transform"
          :style="{
            width: `${panGeometry.width}px`,
            height: `${panGeometry.height}px`,
            transform: `translate3d(${panTranslateX}px, 0, 0)`,
          }"
          @error="imageLoadFailed = true"
        />
      </Transition>

      <!-- Subtle top contrast scrim -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 via-black/20 to-transparent"
      />

      <!-- Panoramic Room Roaming Characters (Circular Cropped Avatar + Overhead Action / Mood + Kaomoji Bubble) -->
      <div class="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        <button
          v-for="marker in currentRoomMarkers"
          :key="marker.character.id"
          type="button"
          :aria-label="`${marker.character.name}：${marker.state.statusText}`"
          :style="{
            transform: `translate3d(${marker.screenX}px, ${marker.screenY}px, 0) translate(-50%, -100%)`,
          }"
          class="pointer-events-auto absolute left-0 top-0 flex flex-col items-center transition-transform duration-150 focus-visible:outline-none group"
          @pointerdown.stop
          @click.stop="activeGuestCardId = marker.character.id"
        >
          <div
            class="mb-1.5 max-w-[196px] rounded-xl border border-[#CFC8B9] bg-[#FCFBF8]/95 px-2.5 py-1 text-[11px] font-medium text-[#2A2E33] shadow-[0_6px_16px_rgba(20,25,30,0.28)] backdrop-blur-xs transition-transform group-hover:scale-[1.03]"
          >
            <div class="truncate">
              {{ marker.state.statusText }}
              <span v-if="marker.state.kaomoji" class="ml-0.5 text-[#536D88]">{{ marker.state.kaomoji }}</span>
            </div>
          </div>

          <div
            class="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#FCFBF8] bg-[#EAEFF4] text-sm font-bold text-[#4B6277] shadow-[0_6px_16px_rgba(20,25,30,0.38)] ring-1 ring-[#4B6277]/45 transition-transform group-active:scale-95"
          >
            <img
              v-if="marker.character.avatar && !avatarErrorMap[marker.character.id]"
              :src="marker.character.avatar"
              :alt="marker.character.name"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="avatarErrorMap[marker.character.id] = true"
            />
            <span v-else>{{ marker.character.name.slice(0, 1) || '?' }}</span>
          </div>

          <span
            class="mt-0.5 max-w-[84px] truncate rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white whitespace-nowrap"
          >
            {{ marker.character.name }}
          </span>
        </button>

        <!-- User's Own Circular Avatar Marker inside the Room Panorama -->
        <div
          v-if="currentRoomUserMarker"
          :style="{
            transform: `translate3d(${currentRoomUserMarker.screenX}px, ${currentRoomUserMarker.screenY}px, 0) translate(-50%, -100%)`,
          }"
          class="pointer-events-none absolute left-0 top-0 flex flex-col items-center transition-transform duration-150"
        >
          <div
            class="mb-1.5 max-w-[180px] rounded-xl border border-[#D6913B]/60 bg-[#2A2E33]/92 px-2.5 py-1 text-[11px] font-medium text-[#FFE5BA] shadow-[0_6px_16px_rgba(20,25,30,0.34)] backdrop-blur-xs"
          >
            <div class="truncate">{{ currentRoomUserMarker.statusText }}</div>
          </div>

          <div
            class="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#FFE5BA] bg-[#3A4047] text-sm font-bold text-[#FFE5BA] shadow-[0_6px_16px_rgba(20,25,30,0.42)] ring-2 ring-[#D6913B]/75"
          >
            <img
              v-if="userDisplayAvatar && !userAvatarError"
              :src="userDisplayAvatar"
              :alt="userDisplayName"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="userAvatarError = true"
            />
            <span v-else>{{ userDisplayName.slice(0, 1) || '我' }}</span>
          </div>

          <span
            class="mt-0.5 max-w-[84px] truncate rounded-md bg-[#2A2E33]/85 px-1.5 py-0.5 text-[10px] font-semibold text-[#FFE5BA] whitespace-nowrap"
          >
            {{ userDisplayName }}
          </span>
        </div>

        <!-- Mini Circular Cropped Avatar Markers for Children Inside Room -->
        <button
          v-for="cMarker in currentRoomChildMarkers"
          :key="cMarker.child.id"
          type="button"
          :aria-label="`${cMarker.child.name}（${getChildStageLabel(cMarker.child.stage)}）：${cMarker.child.statusText}`"
          :style="{
            transform: `translate3d(${cMarker.screenX}px, ${cMarker.screenY}px, 0) translate(-50%, -100%)`,
          }"
          class="pointer-events-auto absolute left-0 top-0 flex flex-col items-center transition-transform duration-150 focus-visible:outline-none group"
          @pointerdown.stop
          @click.stop="activeChildId = cMarker.child.id"
        >
          <div
            class="mb-1 max-w-[164px] rounded-xl border border-[#DFC7BF] bg-[#FFF8F6]/95 px-2 py-0.5 text-[10px] font-medium text-[#5A3E3B] shadow-md transition-transform group-hover:scale-[1.03]"
          >
            <div class="truncate">
              {{ cMarker.child.statusText }}
              <span v-if="cMarker.child.kaomoji" class="ml-0.5 text-[#A06262]">{{ cMarker.child.kaomoji }}</span>
            </div>
          </div>

          <div
            class="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#FDF0F3] shadow-md ring-1 ring-[#D99B9B]/70 transition-transform group-active:scale-95"
          >
            <img
              :src="cMarker.child.avatar"
              :alt="cMarker.child.name"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
            />
          </div>

          <span
            class="mt-0.5 max-w-[74px] truncate rounded-md bg-[#5A3E3B]/80 px-1.5 py-0.5 text-[9.5px] font-medium text-white whitespace-nowrap"
          >
            {{ cMarker.child.name }}
          </span>
        </button>
      </div>

      <!-- Top-Left: Back to Exterior -->
      <button
        type="button"
        class="absolute left-3 top-2.5 z-20 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-3 py-1.5 text-xs font-medium text-[#1D252D] shadow-[0_8px_22px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/50 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @pointerdown.stop
        @click="emit('exit')"
      >
        <ArrowLeft :size="15" :stroke-width="2" />
        <span class="whitespace-nowrap">返回外观</span>
      </button>

      <!-- Top-Right: Clickable Room Info (Opens Big Map) -->
      <button
        type="button"
        aria-label="点击房间信息展开2D平面图"
        class="absolute right-3 top-2.5 z-20 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-2.5 py-1.5 text-right text-[#1D252D] shadow-[0_8px_22px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/50 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @pointerdown.stop
        @click="isMapExpanded = true"
      >
        <div class="flex flex-col items-end leading-tight">
          <span class="whitespace-nowrap text-xs font-semibold">{{ currentFacingLabel }}</span>
          <span class="mt-0.5 text-[10px] text-[#45515E]">左右拖动 · 点击展开地图</span>
        </div>
        <MapIcon :size="15" :stroke-width="2" class="shrink-0 text-[#9A5E1A]" />
      </button>

      <!-- Top-Right Secondary Button: Island/Indoor Guest Characters -->
      <button
        type="button"
        aria-label="管理在岛与屋内角色"
        class="absolute right-3 top-14 z-20 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-2.5 py-1 text-[11px] font-medium text-[#1D252D] shadow-[0_8px_22px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/50 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @pointerdown.stop
        @click="showGuestManager = true"
      >
        <Users :size="14" class="text-[#9A5E1A]" />
        <span class="tabular-nums whitespace-nowrap">在岛 {{ guestCharacters.length }}/3 · 屋内 {{ indoorGuestCount }}</span>
      </button>

      <!-- Top-Right Third Button: 20+ Behavior Permissions & Whitelist -->
      <button
        type="button"
        aria-label="行为权限与动作白名单"
        class="absolute right-3 top-[98px] z-20 inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-2.5 py-1 text-[11px] font-medium text-[#1D252D] shadow-[0_8px_22px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/50 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @pointerdown.stop
        @click="openBehaviorPolicy()"
      >
        <ShieldCheck :size="14" class="text-[#9A5E1A]" />
        <span class="whitespace-nowrap">行为权限</span>
      </button>

      <!-- Directional Path Arrows (Up / Down / Left / Right Room Walkways) -->
      <button
        v-if="activeRoom.neighbors.up"
        type="button"
        class="absolute left-1/2 top-14 z-10 inline-flex min-h-[40px] -translate-x-1/2 items-center gap-1 rounded-xl border border-white/70 bg-white/42 px-2.5 py-1.5 text-xs font-medium text-[#1D252D] shadow-[0_8px_20px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/55 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @pointerdown.stop
        @click="selectRoom(activeRoom.neighbors.up)"
      >
        <ChevronUp :size="15" :stroke-width="2.2" />
        <span class="whitespace-nowrap">{{ ROOM_LABELS[activeRoom.neighbors.up] }}</span>
      </button>

      <button
        v-if="activeRoom.neighbors.left"
        type="button"
        class="absolute left-2.5 top-1/2 z-10 inline-flex min-h-[40px] -translate-y-1/2 items-center gap-1 rounded-xl border border-white/70 bg-white/42 px-2.5 py-1.5 text-xs font-medium text-[#1D252D] shadow-[0_8px_20px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/55 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @pointerdown.stop
        @click="selectRoom(activeRoom.neighbors.left)"
      >
        <ChevronLeft :size="15" :stroke-width="2.2" />
        <span class="whitespace-nowrap">{{ ROOM_LABELS[activeRoom.neighbors.left] }}</span>
      </button>

      <button
        v-if="activeRoom.neighbors.right"
        type="button"
        class="absolute right-2.5 top-1/2 z-10 inline-flex min-h-[40px] -translate-y-1/2 items-center gap-1 rounded-xl border border-white/70 bg-white/42 px-2.5 py-1.5 text-xs font-medium text-[#1D252D] shadow-[0_8px_20px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/55 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @pointerdown.stop
        @click="selectRoom(activeRoom.neighbors.right)"
      >
        <span class="whitespace-nowrap">{{ ROOM_LABELS[activeRoom.neighbors.right] }}</span>
        <ChevronRight :size="15" :stroke-width="2.2" />
      </button>

      <button
        v-if="activeRoom.neighbors.down"
        type="button"
        class="absolute bottom-[68px] left-1/2 z-10 inline-flex min-h-[40px] -translate-x-1/2 items-center gap-1 rounded-xl border border-white/70 bg-white/42 px-2.5 py-1.5 text-xs font-medium text-[#1D252D] shadow-[0_8px_20px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/55 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @pointerdown.stop
        @click="selectRoom(activeRoom.neighbors.down)"
      >
        <ChevronDown :size="15" :stroke-width="2.2" />
        <span class="whitespace-nowrap">{{ ROOM_LABELS[activeRoom.neighbors.down] }}</span>
      </button>
    </div>

    <!-- Expanded Interactive 2D Floorplan Modal (Direct Floorplan Click + Style Switcher Underneath) -->
    <Transition
      enter-active-class="transition-opacity duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-120 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isMapExpanded"
        class="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm"
        @click.self="isMapExpanded = false"
      >
        <div
          class="flex w-full max-w-[372px] flex-col overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#EAE6DC] shadow-2xl"
        >
          <div class="flex items-center justify-between border-b border-[#D5CEC0] px-3.5 py-2.5">
            <div class="flex items-center gap-2 text-xs">
              <span class="font-semibold text-[#2A2E33]">一层别墅 2D 平面图</span>
              <span class="text-[#756E63]">点击平面图切换房间</span>
            </div>
            <button
              type="button"
              aria-label="收起平面图"
              class="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#46423B] transition-colors hover:bg-black/10 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
              @click="isMapExpanded = false"
            >
              <X :size="17" :stroke-width="2" />
            </button>
          </div>

          <div class="relative h-[256px] w-full p-2">
            <canvas
              ref="expandedCanvasRef"
              aria-label="放大版2D平面图"
              class="block h-full w-full cursor-pointer rounded-lg border border-[#CCC5B6]"
              @click="handleExpandedFloorplanClick"
            />

            <!-- Circular Cropped Avatar Icons for Indoor Characters & User on 2D Floorplan Map -->
            <div class="pointer-events-none absolute inset-2 overflow-hidden rounded-lg">
              <button
                v-for="pin in floorplanAvatarPins"
                :key="pin.key"
                type="button"
                :aria-label="`${pin.name} 在室内地图位置`"
                :style="{
                  left: `${pin.leftPx}px`,
                  top: `${pin.topPx}px`,
                  transform: 'translate(-50%, -50%)',
                }"
                class="pointer-events-auto absolute flex flex-col items-center focus-visible:outline-none"
                @click.stop="
                  pin.isChild && pin.childId
                    ? ((activeChildId = pin.childId), selectRoom(pin.roomId, true))
                    : selectRoom(pin.roomId, true)
                "
              >
                <div
                  class="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border-2 shadow-md"
                  :class="
                    pin.isUser
                      ? 'border-[#FFE5BA] bg-[#3A4047] text-[10px] font-bold text-[#FFE5BA] ring-2 ring-[#D6913B]'
                      : pin.isChild
                        ? 'border-white bg-[#FDF0F3] text-[10px] font-bold text-[#A06262] ring-1 ring-[#D99B9B]/75'
                        : 'border-[#FCFBF8] bg-[#EAEFF4] text-[10px] font-bold text-[#4B6277] ring-1 ring-[#4B6277]/65'
                  "
                >
                  <img
                    v-if="pin.avatar && !(pin.isUser ? userAvatarError : ((pin.characterId || pin.childId) && avatarErrorMap[pin.characterId || pin.childId || '']))"
                    :src="pin.avatar"
                    :alt="pin.name"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                    @error="pin.isUser ? (userAvatarError = true) : ((pin.characterId || pin.childId) && (avatarErrorMap[pin.characterId || pin.childId || ''] = true))"
                  />
                  <span v-else>{{ pin.name.slice(0, 1) || '?' }}</span>
                </div>
                <span
                  class="mt-0.5 max-w-[44px] truncate rounded px-1 py-0.2 text-[8px] font-semibold leading-tight whitespace-nowrap"
                  :class="
                    pin.isUser
                      ? 'bg-[#2A2E33]/90 text-[#FFE5BA]'
                      : 'bg-black/65 text-white'
                  "
                >
                  {{ pin.name }}
                </span>
              </button>
            </div>
          </div>

          <!-- Interior Style Switcher Directly Below Expanded 2D Floorplan -->
          <div
            role="group"
            aria-label="室内主题风格切换"
            class="grid grid-cols-3 gap-1.5 border-t border-[#D5CEC0] bg-[#E3DDD0] p-2.5"
          >
            <button
              v-for="styleOption in INTERIOR_STYLES"
              :key="styleOption.id"
              type="button"
              class="flex min-h-[38px] items-center justify-center rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
              :class="
                interiorStyle === styleOption.id
                  ? 'bg-[#2A2E33] text-[#FFE5BA] shadow-sm'
                  : 'bg-[#F4F1EA] text-[#3B3832] hover:bg-white'
              "
              @click="setInteriorStyle(styleOption.id)"
            >
              {{ styleOption.label }}
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <IslandGuestModals
      v-model:show-manager="showGuestManager"
      v-model:active-character-id="activeGuestCardId"
      :weather="weather"
      :time-of-day="timeOfDay"
      :season="season"
      @focus-character="handleInteriorFocusCharacter"
      @open-policy="openBehaviorPolicy"
      @open-child="(cid) => (activeChildId = cid)"
    />

    <IslandBehaviorPolicyModal
      v-model:open="showBehaviorPolicyModal"
      :initial-character-id="policyInitialCharacterId"
    />

    <IslandChildModal
      :child-id="activeChildId"
      @close="activeChildId = null"
    />
  </div>
</template>
