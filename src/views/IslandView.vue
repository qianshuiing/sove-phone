<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Cloud,
  CloudRain,
  Moon,
  Move,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next';
import { buildHouseExteriorScene, type HouseExteriorHandle } from '../utils/houseExteriorBuilder';
import {
  computeAtmosphereSnapshot,
  createAtmosphereSnapshot,
  DynamicSkyController,
  getDefaultSeasonFromDate,
  getDefaultTimeOfDayFromDate,
  getPhaseFromProgress,
  getTimeProgressForPhase,
  type IslandSeason,
  type IslandTimeOfDay,
  type IslandWeather,
} from '../utils/islandAtmosphere';
import {
  createCharacterInteractionRequest,
  createInitialIslandCharacterState,
  createMoveToInteriorRoomState,
  createNextAutonomousIslandState,
  getCharacterLocationLabel,
  pickPointInZone,
} from '../utils/islandCharacters';
import { useAppStore } from '../composables/useAppStore';
import type {
  CharacterProfile,
  IslandCharacterState,
  IslandChildProfile,
  IslandInteractionRequest,
  IslandInteriorRoomId,
  IslandReturnNote,
} from '../types/models';
import { buildIslandReturnNotes, getChildStageLabel, pickChildAutonomousActivity } from '../utils/islandFamilyEngine';
import HouseInterior2DView from '../components/HouseInterior2DView.vue';
import Town2DView from '../components/Town2DView.vue';
import IslandGuestModals from '../components/IslandGuestModals.vue';
import IslandBehaviorPolicyModal from '../components/IslandBehaviorPolicyModal.vue';
import IslandInteractionRequestModal from '../components/IslandInteractionRequestModal.vue';
import IslandMuseumModal from '../components/IslandMuseumModal.vue';
import IslandChildModal from '../components/IslandChildModal.vue';

const store = useAppStore();

const viewMode = ref<'exterior' | 'interior' | 'town'>('exterior');
const requestedInteriorRoomId = ref<IslandInteriorRoomId>('living');
const showBoatMenu = ref(false);
const showEnvPanel = ref(false);
const showGuestManager = ref(false);
const showBehaviorPolicyModal = ref(false);
const showMuseumModal = ref(false);
const policyInitialCharacterId = ref<string | null>(null);
const activeGuestCardId = ref<string | null>(null);
const activeChildId = ref<string | null>(null);
const activeInteractionRequest = ref<IslandInteractionRequest | null>(null);
const returnNotes = ref<IslandReturnNote[]>([]);
const showReturnReport = ref(false);
const avatarErrorMap = ref<Record<string, boolean>>({});
const userAvatarError = ref(false);
const canvasMountRef = ref<HTMLDivElement | null>(null);
const webglUnavailable = ref(false);

const season = ref<IslandSeason>(getDefaultSeasonFromDate());
const timeOfDay = ref<IslandTimeOfDay>(getDefaultTimeOfDayFromDate());
const weather = ref<IslandWeather>('clear');
const autoTimeFlow = ref(false);
const isPanMode = ref(false);
const isTopDown = ref(false);

interface ScreenMarkerItem {
  character: CharacterProfile;
  state: IslandCharacterState;
  screenX: number;
  screenY: number;
  visible: boolean;
}

interface UserScreenMarkerItem {
  screenX: number;
  screenY: number;
  visible: boolean;
  statusText: string;
}

const guestCharacters = computed<CharacterProfile[]>(() =>
  store.characters.value
    .filter((c) => store.islandGuestIds.value.includes(c.id))
    .slice(0, 3)
);

const requestCharacter = computed<CharacterProfile | null>(() => {
  if (!activeInteractionRequest.value) return null;
  return (
    store.characters.value.find(
      (c) => c.id === activeInteractionRequest.value?.characterId
    ) ?? null
  );
});

const userDisplayName = computed(
  () => store.globalMask.value?.name?.trim() || '我'
);

const userDisplayAvatar = computed(
  () => store.globalMask.value?.avatar || ''
);

interface ChildScreenMarkerItem {
  child: IslandChildProfile;
  screenX: number;
  screenY: number;
  visible: boolean;
}

interface MuseumTagMarker {
  screenX: number;
  screenY: number;
  visible: boolean;
}

const screenMarkers = ref<ScreenMarkerItem[]>([]);
const childScreenMarkers = ref<ChildScreenMarkerItem[]>([]);
const museumTagMarker = ref<MuseumTagMarker | null>(null);
const userScreenMarker = ref<UserScreenMarkerItem | null>(null);
const liveCharPosMap = new Map<string, { x: number; y: number; z: number; nextIdleMoveAt: number }>();
const charActionDwellMsMap = new Map<string, number>();
const childActionTimingMap = new Map<string, { lastAt: number; dwellMs: number }>();
const liveUserPos = {
  x: store.islandUserState.value.x,
  y: 0.05,
  z: store.islandUserState.value.z,
};
let lastInteractionRequestAt = Date.now() - 8 * 60_000;

function pickActionDwellMs(): number {
  return (12 + Math.random() * 6) * 60_000;
}

function getCharActionDwellMs(charId: string): number {
  let ms = charActionDwellMsMap.get(charId);
  if (!ms) {
    ms = pickActionDwellMs();
    charActionDwellMsMap.set(charId, ms);
  }
  return ms;
}

const SEASON_OPTIONS: ReadonlyArray<{ id: IslandSeason; label: string }> = [
  { id: 'spring', label: '春' },
  { id: 'summer', label: '夏' },
  { id: 'autumn', label: '秋' },
  { id: 'winter', label: '冬' },
];

const TIME_OPTIONS: ReadonlyArray<{ id: IslandTimeOfDay; label: string }> = [
  { id: 'dawn', label: '清晨' },
  { id: 'day', label: '白天' },
  { id: 'dusk', label: '黄昏' },
  { id: 'night', label: '夜晚' },
];

const WEATHER_OPTIONS: ReadonlyArray<{ id: IslandWeather; label: string }> = [
  { id: 'clear', label: '晴朗' },
  { id: 'cloudy', label: '多云' },
  { id: 'rain', label: '下雨' },
  { id: 'snow', label: '下雪' },
];

const seasonLabel = computed(
  () => SEASON_OPTIONS.find((s) => s.id === season.value)?.label ?? '春'
);
const timeLabel = computed(
  () => TIME_OPTIONS.find((t) => t.id === timeOfDay.value)?.label ?? '白天'
);
const weatherLabel = computed(
  () => WEATHER_OPTIONS.find((w) => w.id === weather.value)?.label ?? '晴朗'
);

const statusIcon = computed(() => {
  if (weather.value === 'rain') return CloudRain;
  if (weather.value === 'snow') return Snowflake;
  if (weather.value === 'cloudy') return Cloud;
  if (timeOfDay.value === 'dawn') return Sunrise;
  if (timeOfDay.value === 'dusk') return Sunset;
  if (timeOfDay.value === 'night') return Moon;
  return Sun;
});

function selectTimeOfDay(id: IslandTimeOfDay) {
  autoTimeFlow.value = false;
  timeOfDay.value = id;
}

let cleanupScene: (() => void) | null = null;
let triggerExteriorResize: (() => void) | null = null;
let resumeExteriorLoop: (() => void) | null = null;
let setTopDownView: ((enable: boolean) => void) | null = null;
let stepCameraZoom: ((factor: number) => void) | null = null;
let syncPointerMode: (() => void) | null = null;
let focusCameraOnPoint: ((x: number, z: number) => void) | null = null;
let sampleGroundHeight: ((x: number, z: number) => { y: number; walkable: boolean }) | null = null;
let roamTimerId: number | null = null;

function ensureGuestStates() {
  guestCharacters.value.forEach((char, idx) => {
    let st = store.islandCharacterStates.value[char.id];
    if (!st) {
      st = createInitialIslandCharacterState(
        char.id,
        idx,
        weather.value,
        timeOfDay.value,
        season.value,
        sampleGroundHeight ?? undefined,
        store.resolveEffectiveBehaviorPolicy(char.id)
      );
      store.setIslandCharacterState(char.id, st);
    }
    if (!liveCharPosMap.has(char.id)) {
      const ground = sampleGroundHeight?.(st.x, st.z);
      liveCharPosMap.set(char.id, {
        x: st.x,
        y: ground ? ground.y : 0.05,
        z: st.z,
        nextIdleMoveAt: Date.now() + 35_000 + idx * 12_000,
      });
    }
  });
  for (const key of Array.from(liveCharPosMap.keys())) {
    if (!guestCharacters.value.some((c) => c.id === key)) {
      liveCharPosMap.delete(key);
      charActionDwellMsMap.delete(key);
    }
  }
}

watch(
  guestCharacters,
  () => {
    ensureGuestStates();
  },
  { immediate: true }
);

function openBehaviorPolicy(characterId?: string) {
  policyInitialCharacterId.value = characterId ?? null;
  showBehaviorPolicyModal.value = true;
}

function handleFocusCharacter(charId: string) {
  const st = store.islandCharacterStates.value[charId];
  if (st?.locationArea === 'interior') {
    requestedInteriorRoomId.value = st.interiorRoomId ?? 'living';
    viewMode.value = 'interior';
    return;
  }
  const live = liveCharPosMap.get(charId);
  const tx = live?.x ?? st?.x ?? 0;
  const tz = live?.z ?? st?.z ?? 0;
  viewMode.value = 'exterior';
  window.requestAnimationFrame(() => {
    focusCameraOnPoint?.(tx, tz);
  });
}

async function handleFocusExteriorFromInterior(charId: string) {
  viewMode.value = 'exterior';
  await nextTick();
  window.requestAnimationFrame(() => {
    handleFocusCharacter(charId);
  });
}

function togglePanMode() {
  isPanMode.value = !isPanMode.value;
  syncPointerMode?.();
}

function toggleTopDownView() {
  const next = !isTopDown.value;
  isTopDown.value = next;
  if (next) {
    isPanMode.value = true;
  } else {
    isPanMode.value = false;
  }
  syncPointerMode?.();
  setTopDownView?.(next);
}

function zoomCamera(factor: number) {
  stepCameraZoom?.(factor);
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function handleAcceptInteractionRequest(req: IslandInteractionRequest) {
  const cur = store.islandCharacterStates.value[req.characterId];
  if (!cur) {
    activeInteractionRequest.value = null;
    return;
  }

  const interactionText = `与${userDisplayName.value}：${req.actionLabel}`;
  const now = Date.now();

  if (req.locationArea === 'interior') {
    const roomId: IslandInteriorRoomId = req.interiorRoomId ?? cur.interiorRoomId ?? 'living';
    const moved =
      cur.locationArea === 'interior' && cur.interiorRoomId === roomId
        ? { ...cur }
        : createMoveToInteriorRoomState(
            cur,
            roomId,
            weather.value,
            timeOfDay.value,
            store.resolveEffectiveBehaviorPolicy(req.characterId)
          );
    store.setIslandCharacterState(req.characterId, {
      ...moved,
      statusText: interactionText,
      kaomoji: req.kaomoji,
      giftMoodUntil: now + 75_000,
      updatedAt: now,
    });
    store.setIslandUserState({
      locationArea: 'interior',
      zoneId: 'villa',
      interiorRoomId: roomId,
      statusText: `与${req.characterName}：${req.actionLabel}`,
    });
    requestedInteriorRoomId.value = roomId;
    viewMode.value = 'interior';
  } else {
    const live = liveCharPosMap.get(req.characterId);
    const charX = live?.x ?? cur.x;
    const charZ = live?.z ?? cur.z;
    const rawUserX = charX + 1.8;
    const rawUserZ = charZ + 1.4;
    const g = sampleGroundHeight?.(rawUserX, rawUserZ);
    const userX = g && g.walkable ? rawUserX : charX;
    const userZ = g && g.walkable ? rawUserZ : charZ;

    store.setIslandCharacterState(req.characterId, {
      ...cur,
      locationArea: 'exterior',
      statusText: interactionText,
      kaomoji: req.kaomoji,
      giftMoodUntil: now + 75_000,
      updatedAt: now,
    });
    store.setIslandUserState({
      locationArea: 'exterior',
      zoneId: cur.zoneId,
      targetX: userX,
      targetZ: userZ,
      statusText: `与${req.characterName}：${req.actionLabel}`,
    });
    viewMode.value = 'exterior';
    window.requestAnimationFrame(() => {
      focusCameraOnPoint?.(charX, charZ);
    });
  }

  store.recordIslandEventToMemoryAndChat({
    characterId: req.characterId,
    eventType: 'interaction',
    locationLabel: req.locationLabel,
    statusText: req.actionLabel,
    kaomoji: req.kaomoji,
    userName: userDisplayName.value,
    syncToChat: true,
    immediate: true,
  });

  activeInteractionRequest.value = null;
  lastInteractionRequestAt = now;
}

function handleDeclineInteractionRequest(req: IslandInteractionRequest) {
  const cur = store.islandCharacterStates.value[req.characterId];
  if (cur) {
    const next = createNextAutonomousIslandState(
      cur,
      weather.value,
      timeOfDay.value,
      season.value,
      sampleGroundHeight ?? undefined,
      store.resolveEffectiveBehaviorPolicy(req.characterId)
    );
    store.setIslandCharacterState(req.characterId, next);
  }
  activeInteractionRequest.value = null;
  lastInteractionRequestAt = Date.now();
}

function focusUserMarker() {
  const u = store.islandUserState.value;
  if (u.locationArea === 'interior') {
    requestedInteriorRoomId.value = u.interiorRoomId;
    viewMode.value = 'interior';
    return;
  }
  focusCameraOnPoint?.(liveUserPos.x, liveUserPos.z);
}

watch(viewMode, (mode, prevMode) => {
  if (mode === 'interior') {
    store.setIslandUserState({
      locationArea: 'interior',
      zoneId: 'villa',
      interiorRoomId: requestedInteriorRoomId.value,
      statusText: '在别墅室内活动',
    });
  } else if (mode === 'exterior') {
    if (prevMode === 'interior') {
      store.setIslandUserState({
        locationArea: 'exterior',
        zoneId: 'villa',
        x: -1.4,
        z: 9.8,
        targetX: -1.4,
        targetZ: 9.8,
        statusText: '在岛上散步中',
      });
      liveUserPos.x = -1.4;
      liveUserPos.z = 9.8;
    }
    window.requestAnimationFrame(() => {
      triggerExteriorResize?.();
      resumeExteriorLoop?.();
    });
  }
});

onMounted(() => {
  const container = canvasMountRef.value;
  if (!container) return;

  const isSoftwareGl = detectSoftwareGl();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    webglUnavailable.value = true;
    return;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.cursor = 'pointer';

  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.backgroundBlurriness = 0.04;
  scene.fog = new THREE.Fog(0xd4dce0, 285, 610);

  const skyController = new DynamicSkyController(renderer);

  const initialWidth = Math.max(container.clientWidth, 1);
  const initialHeight = Math.max(container.clientHeight, 1);
  const initialAspect = initialWidth / initialHeight;

  const fov = 44;
  const camera = new THREE.PerspectiveCamera(fov, initialAspect, 0.35, 780);

  const halfTanV = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
  const halfTanH = halfTanV * Math.max(initialAspect, 0.42);
  const fitDistance = Math.min(Math.max(155.0, 108.0 / halfTanH), 275.0);
  const viewDir = new THREE.Vector3(0.16, 0.58, 0.80).normalize();
  const focusTarget = new THREE.Vector3(-8.0, 1.5, -2.0);
  camera.position.copy(focusTarget).addScaledVector(viewDir, fitDistance);

  renderer.setSize(initialWidth, initialHeight, false);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(focusTarget);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enableRotate = true;
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.screenSpacePanning = false;
  controls.panSpeed = 1.25;
  controls.zoomSpeed = 1.15;
  controls.keyPanSpeed = 20;
  controls.minDistance = 3.0;
  controls.maxDistance = 380;
  controls.minPolarAngle = 0.015;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.listenToKeyEvents(window);
  controls.update();

  const applyPointerMode = () => {
    if (isPanMode.value) {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      controls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    } else {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    }
  };
  applyPointerMode();
  syncPointerMode = applyPointerMode;

  const _camOffset = new THREE.Vector3();
  const _spherical = new THREE.Spherical();
  const _clampDelta = new THREE.Vector3();

  const cameraTransition: {
    active: boolean;
    targetPolar: number;
    targetDistance: number | null;
  } = {
    active: false,
    targetPolar: 0.94,
    targetDistance: null,
  };
  let zoomTargetDist: number | null = null;

  const handleControlsStart = () => {
    cameraTransition.active = false;
    zoomTargetDist = null;
  };
  controls.addEventListener('start', handleControlsStart);

  setTopDownView = (enable: boolean) => {
    zoomTargetDist = null;
    cameraTransition.active = true;
    cameraTransition.targetPolar = enable ? 0.025 : 0.94;
    if (enable) {
      const curDist = camera.position.distanceTo(controls.target);
      cameraTransition.targetDistance = THREE.MathUtils.clamp(curDist, 55, 290);
    } else {
      cameraTransition.targetDistance = null;
    }
  };

  stepCameraZoom = (factor: number) => {
    const baseDist = zoomTargetDist ?? camera.position.distanceTo(controls.target);
    zoomTargetDist = THREE.MathUtils.clamp(baseDist * factor, controls.minDistance, controls.maxDistance);
  };

  const houseExterior: HouseExteriorHandle = buildHouseExteriorScene(renderer, isSoftwareGl);
  scene.add(houseExterior.rootGroup);
  sampleGroundHeight = houseExterior.groundHeightAt;
  ensureGuestStates();

  focusCameraOnPoint = (x: number, z: number) => {
    cameraTransition.active = false;
    zoomTargetDist = null;
    const g = houseExterior.groundHeightAt(x, z);
    const nextTarget = new THREE.Vector3(x, Math.max(0.5, g.y + 0.8), z);
    const offset = camera.position.clone().sub(controls.target);
    const dist = THREE.MathUtils.clamp(offset.length(), 18, 48);
    if (offset.lengthSq() > 1e-4) {
      offset.normalize().multiplyScalar(dist);
    } else {
      offset.set(12, 16, 22);
    }
    controls.target.copy(nextTarget);
    camera.position.copy(nextTarget).add(offset);
    controls.update();
  };

  roamTimerId = window.setInterval(() => {
    if (disposed) return;
    const now = Date.now();
    for (const char of guestCharacters.value) {
      const cur = store.islandCharacterStates.value[char.id];
      if (!cur) continue;
      if (cur.giftMoodUntil && now < cur.giftMoodUntil) continue;
      const dwellMs = getCharActionDwellMs(char.id);
      if (now - cur.updatedAt >= dwellMs) {
        charActionDwellMsMap.set(char.id, pickActionDwellMs());
        const next = createNextAutonomousIslandState(
          cur,
          weather.value,
          timeOfDay.value,
          season.value,
          houseExterior.groundHeightAt,
          store.resolveEffectiveBehaviorPolicy(char.id)
        );
        store.setIslandCharacterState(char.id, next);
        store.recordIslandEventToMemoryAndChat({
          characterId: char.id,
          eventType: 'activity',
          locationLabel: getCharacterLocationLabel(next),
          statusText: next.statusText,
          kaomoji: next.kaomoji,
          userName: userDisplayName.value,
          immediate: false,
        });
      }
    }

    const canPopupRequest =
      guestCharacters.value.length > 0 &&
      !activeInteractionRequest.value &&
      !showBehaviorPolicyModal.value &&
      !showGuestManager.value &&
      !activeGuestCardId.value &&
      !showBoatMenu.value &&
      !showEnvPanel.value &&
      now - lastInteractionRequestAt >= 12 * 60_000;

    if (canPopupRequest && Math.random() < 0.16) {
      const candidates = guestCharacters.value.filter((c) => {
        const st = store.islandCharacterStates.value[c.id];
        return st && (!st.giftMoodUntil || now >= st.giftMoodUntil);
      });
      if (candidates.length > 0) {
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        const st = store.islandCharacterStates.value[picked.id];
        if (st) {
          const req = createCharacterInteractionRequest({
            character: picked,
            state: st,
            behaviorPolicy: store.resolveEffectiveBehaviorPolicy(picked.id),
            userName: userDisplayName.value,
          });
          if (req) {
            activeInteractionRequest.value = req;
            lastInteractionRequestAt = now;
          }
        }
      }
    }

    // Periodically sync time-based pregnancy/child progress & unhurried child autonomous status
    store.syncFamilyProgressByPhoneTime();
    for (const kid of store.islandChildren.value) {
      let timing = childActionTimingMap.get(kid.id);
      if (!timing) {
        timing = {
          lastAt: now - Math.floor(Math.random() * 6 * 60_000),
          dwellMs: pickActionDwellMs(),
        };
        childActionTimingMap.set(kid.id, timing);
      }
      if (now - timing.lastAt >= timing.dwellMs) {
        timing.lastAt = now;
        timing.dwellMs = pickActionDwellMs();
        const act = pickChildAutonomousActivity(kid);
        store.updateChildProfile(kid.id, {
          statusText: act.text,
          kaomoji: act.kaomoji,
        });
      }
    }
  }, 10_000);

  // Sync phone-time family progress on island entry & display departure return report
  store.syncFamilyProgressByPhoneTime();
  const absenceMs = store.consumeIslandAbsenceDuration();
  if (guestCharacters.value.length > 0 && absenceMs > 30_000) {
    const builtNotes = buildIslandReturnNotes({
      guestCharacters: guestCharacters.value,
      statesByChar: store.islandCharacterStates.value,
      familyByChar: store.islandFamilyByChar.value,
      children: store.islandChildren.value,
      userName: userDisplayName.value,
    });
    if (builtNotes.length > 0) {
      returnNotes.value = builtNotes;
      showReturnReport.value = true;
    }
  }

  const atmo = createAtmosphereSnapshot();
  let currentTimeProgress = getTimeProgressForPhase(timeOfDay.value);
  computeAtmosphereSnapshot(atmo, currentTimeProgress, season.value, weather.value);
  skyController.update(atmo, scene, true);
  renderer.toneMappingExposure = atmo.exposure;
  houseExterior.updateEnvironment(atmo, 0, 0);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let frameId = 0;
  let timerId = 0;
  let disposed = false;
  let contextLost = false;
  let loopScheduled = false;
  let elapsedTime = 0;
  const clock = new THREE.Clock();

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      timerId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      timerId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        timerId = window.setTimeout(cb, 80);
      }
    };
    timerId = window.setTimeout(poll, 5);
  }

  function scheduleNextTick() {
    if (disposed || contextLost || viewMode.value !== 'exterior' || loopScheduled) return;
    loopScheduled = true;
    frameId = window.requestAnimationFrame(tick);
  }

  function tick() {
    loopScheduled = false;
    if (disposed || contextLost || viewMode.value !== 'exterior') return;

    const dt = Math.min(clock.getDelta(), 0.05);
    elapsedTime += dt;

    if (autoTimeFlow.value) {
      currentTimeProgress = (currentTimeProgress + dt * 0.018) % 1;
      const derivedPhase = getPhaseFromProgress(currentTimeProgress);
      if (derivedPhase !== timeOfDay.value) {
        timeOfDay.value = derivedPhase;
      }
    } else {
      const targetProgress = getTimeProgressForPhase(timeOfDay.value);
      let delta = targetProgress - currentTimeProgress;
      if (delta > 0.5) delta -= 1;
      if (delta < -0.5) delta += 1;
      if (Math.abs(delta) > 0.001) {
        currentTimeProgress = (currentTimeProgress + delta * Math.min(1, dt * 3.2) + 1) % 1;
      } else {
        currentTimeProgress = targetProgress;
      }
    }

    computeAtmosphereSnapshot(atmo, currentTimeProgress, season.value, weather.value);
    renderer.toneMappingExposure = atmo.exposure;
    skyController.update(atmo, scene);
    houseExterior.updateEnvironment(atmo, elapsedTime, dt);

    if (cameraTransition.active) {
      _camOffset.copy(camera.position).sub(controls.target);
      _spherical.setFromVector3(_camOffset);
      _spherical.phi = THREE.MathUtils.damp(_spherical.phi, cameraTransition.targetPolar, 6.5, dt);
      if (cameraTransition.targetDistance !== null) {
        _spherical.radius = THREE.MathUtils.damp(
          _spherical.radius,
          cameraTransition.targetDistance,
          6.0,
          dt
        );
      }
      _camOffset.setFromSpherical(_spherical);
      camera.position.copy(controls.target).add(_camOffset);

      const phiSettled = Math.abs(_spherical.phi - cameraTransition.targetPolar) < 0.01;
      const distSettled =
        cameraTransition.targetDistance === null ||
        Math.abs(_spherical.radius - cameraTransition.targetDistance) < 0.3;
      if (phiSettled && distSettled) {
        cameraTransition.active = false;
      }
    }

    if (zoomTargetDist !== null) {
      _camOffset.copy(camera.position).sub(controls.target);
      const curDist = _camOffset.length();
      const nextDist = THREE.MathUtils.damp(curDist, zoomTargetDist, 8.0, dt);
      if (curDist > 1e-4) {
        _camOffset.multiplyScalar(nextDist / curDist);
        camera.position.copy(controls.target).add(_camOffset);
      }
      if (Math.abs(nextDist - zoomTargetDist) < 0.25) {
        zoomTargetDist = null;
      }
    }

    controls.update();

    const clampedX = THREE.MathUtils.clamp(controls.target.x, -135, 120);
    const clampedY = THREE.MathUtils.clamp(controls.target.y, -1.0, 16.0);
    const clampedZ = THREE.MathUtils.clamp(controls.target.z, -95, 85);
    _clampDelta.set(
      clampedX - controls.target.x,
      clampedY - controls.target.y,
      clampedZ - controls.target.z
    );
    if (_clampDelta.lengthSq() > 1e-8) {
      controls.target.add(_clampDelta);
      camera.position.add(_clampDelta);
    }

    if (!cameraTransition.active) {
      const overheadNow = controls.getPolarAngle() < 0.22;
      if (overheadNow !== isTopDown.value) {
        isTopDown.value = overheadNow;
      }
    }

    const _projVec = new THREE.Vector3();
    const viewW = renderer.domElement.clientWidth || 1;
    const viewH = renderer.domElement.clientHeight || 1;
    const nextMarkers: ScreenMarkerItem[] = [];
    const nowMs = Date.now();

    for (const char of guestCharacters.value) {
      const st = store.islandCharacterStates.value[char.id];
      if (!st || st.locationArea === 'interior') continue;
      let live = liveCharPosMap.get(char.id);
      if (!live) {
        const g = houseExterior.groundHeightAt(st.x, st.z);
        live = { x: st.x, y: g.y, z: st.z, nextIdleMoveAt: nowMs + 35_000 + Math.random() * 25_000 };
        liveCharPosMap.set(char.id, live);
      } else if (Math.hypot(st.x - live.x, st.z - live.z) > 12) {
        const g = houseExterior.groundHeightAt(st.x, st.z);
        live.x = st.x;
        live.z = st.z;
        live.y = g.y;
      }

      const dx = st.targetX - live.x;
      const dz = st.targetZ - live.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15) {
        const step = Math.min(dist, dt * 0.52);
        const nx = live.x + (dx / dist) * step;
        const nz = live.z + (dz / dist) * step;
        const g = houseExterior.groundHeightAt(nx, nz);
        if (g.walkable) {
          live.x = nx;
          live.z = nz;
          live.y = g.y;
        }
      } else if (nowMs >= live.nextIdleMoveAt) {
        live.nextIdleMoveAt = nowMs + 45_000 + Math.random() * 55_000;
        const pt = pickPointInZone(st.zoneId, houseExterior.groundHeightAt);
        store.setIslandCharacterState(char.id, {
          ...st,
          x: live.x,
          z: live.z,
          targetX: pt.x,
          targetZ: pt.z,
        });
      }

      _projVec.set(live.x, live.y + 1.55, live.z).project(camera);
      const visible =
        _projVec.z >= -1 &&
        _projVec.z <= 1 &&
        _projVec.x >= -1.15 &&
        _projVec.x <= 1.15 &&
        _projVec.y >= -1.15 &&
        _projVec.y <= 1.15;
      const sx = Math.round(((_projVec.x * 0.5 + 0.5) * viewW) * 10) / 10;
      const sy = Math.round(((-_projVec.y * 0.5 + 0.5) * viewH) * 10) / 10;

      nextMarkers.push({
        character: char,
        state: st,
        screenX: sx,
        screenY: sy,
        visible,
      });
    }
    screenMarkers.value = nextMarkers;

    // Project User circular avatar marker on 3D island exterior (only when global mask is enabled)
    const userSt = store.islandUserState.value;
    if (userSt.locationArea === 'exterior' && store.globalMask.value) {
      if (Math.hypot(userSt.targetX - liveUserPos.x, userSt.targetZ - liveUserPos.z) > 0.12) {
        const udx = userSt.targetX - liveUserPos.x;
        const udz = userSt.targetZ - liveUserPos.z;
        const uDist = Math.hypot(udx, udz);
        const step = Math.min(uDist, dt * 3.4);
        const nx = liveUserPos.x + (udx / uDist) * step;
        const nz = liveUserPos.z + (udz / uDist) * step;
        const ug = houseExterior.groundHeightAt(nx, nz);
        if (ug.walkable) {
          liveUserPos.x = nx;
          liveUserPos.z = nz;
          liveUserPos.y = ug.y;
        } else {
          const curUg = houseExterior.groundHeightAt(liveUserPos.x, liveUserPos.z);
          liveUserPos.y = curUg.y;
        }
      } else {
        const curUg = houseExterior.groundHeightAt(liveUserPos.x, liveUserPos.z);
        liveUserPos.y = curUg.y;
      }

      _projVec.set(liveUserPos.x, liveUserPos.y + 1.55, liveUserPos.z).project(camera);
      const uVisible =
        _projVec.z >= -1 &&
        _projVec.z <= 1 &&
        _projVec.x >= -1.15 &&
        _projVec.x <= 1.15 &&
        _projVec.y >= -1.15 &&
        _projVec.y <= 1.15;
      userScreenMarker.value = {
        screenX: Math.round(((_projVec.x * 0.5 + 0.5) * viewW) * 10) / 10,
        screenY: Math.round(((-_projVec.y * 0.5 + 0.5) * viewH) * 10) / 10,
        visible: uVisible,
        statusText: userSt.statusText || '在岛上散步中',
      };
    } else {
      userScreenMarker.value = null;
    }

    // Project exterior mini circular avatars for Island Children
    const nextChildMarkers: ChildScreenMarkerItem[] = [];
    for (const kid of store.islandChildren.value) {
      if (kid.locationArea !== 'exterior') continue;
      const kg = houseExterior.groundHeightAt(kid.x, kid.z);
      _projVec.set(kid.x, kg.y + 1.18, kid.z).project(camera);
      const cVisible =
        _projVec.z >= -1 &&
        _projVec.z <= 1 &&
        _projVec.x >= -1.15 &&
        _projVec.x <= 1.15 &&
        _projVec.y >= -1.15 &&
        _projVec.y <= 1.15;
      nextChildMarkers.push({
        child: kid,
        screenX: Math.round(((_projVec.x * 0.5 + 0.5) * viewW) * 10) / 10,
        screenY: Math.round(((-_projVec.y * 0.5 + 0.5) * viewH) * 10) / 10,
        visible: cVisible,
      });
    }
    childScreenMarkers.value = nextChildMarkers;

    // Project landmark label directly above the 3D Private Museum pavilion
    _projVec.set(20.5, 5.1, 12.5).project(camera);
    const mVisible =
      _projVec.z >= -1 &&
      _projVec.z <= 1 &&
      _projVec.x >= -1.1 &&
      _projVec.x <= 1.1 &&
      _projVec.y >= -1.1 &&
      _projVec.y <= 1.1;
    museumTagMarker.value = mVisible
      ? {
          screenX: Math.round(((_projVec.x * 0.5 + 0.5) * viewW) * 10) / 10,
          screenY: Math.round(((-_projVec.y * 0.5 + 0.5) * viewH) * 10) / 10,
          visible: true,
        }
      : null;

    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(scheduleNextTick);
    } else {
      scheduleNextTick();
    }
  }

  resumeExteriorLoop = () => {
    clock.getDelta();
    scheduleNextTick();
  };

  // Click-to-enter raycasting (distinguishes clean tap/click from orbit drag)
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let downX = 0;
  let downY = 0;

  const handlePointerDown = (e: PointerEvent) => {
    downX = e.clientX;
    downY = e.clientY;
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (viewMode.value !== 'exterior' || showBoatMenu.value || showEnvPanel.value) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const boatHits = raycaster.intersectObjects(houseExterior.boatHitTargets, true);
    if (boatHits.length > 0) {
      showBoatMenu.value = true;
      return;
    }
    const museumHits = raycaster.intersectObjects(houseExterior.museumHitTargets, true);
    if (museumHits.length > 0) {
      showMuseumModal.value = true;
      return;
    }
    const houseHits = raycaster.intersectObjects(houseExterior.houseHitTargets, true);
    if (houseHits.length > 0) {
      viewMode.value = 'interior';
      return;
    }
    const groundHits = raycaster.intersectObjects(houseExterior.groundHitTargets, true);
    if (groundHits.length > 0) {
      const pt = groundHits[0].point;
      const g = houseExterior.groundHeightAt(pt.x, pt.z);
      if (g.walkable) {
        store.setIslandUserState({
          locationArea: 'exterior',
          targetX: pt.x,
          targetZ: pt.z,
          statusText: '在岛上散步中',
        });
      }
    }
  };

  renderer.domElement.addEventListener('pointerdown', handlePointerDown);
  renderer.domElement.addEventListener('pointerup', handlePointerUp);

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };
  const handleContextRestored = () => {
    contextLost = false;
    clock.getDelta();
    scheduleNextTick();
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  const applyResize = () => {
    if (!container) return;
    const width = Math.max(Math.round(container.clientWidth), 1);
    const height = Math.max(Math.round(container.clientHeight), 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };
  triggerExteriorResize = applyResize;

  const resizeObserver = new ResizeObserver(() => {
    applyResize();
  });
  resizeObserver.observe(container);

  scheduleNextTick();

  cleanupScene = () => {
    disposed = true;
    triggerExteriorResize = null;
    resumeExteriorLoop = null;
    setTopDownView = null;
    stepCameraZoom = null;
    syncPointerMode = null;
    focusCameraOnPoint = null;
    sampleGroundHeight = null;
    if (roamTimerId !== null) {
      window.clearInterval(roamTimerId);
      roamTimerId = null;
    }
    window.cancelAnimationFrame(frameId);
    window.clearTimeout(timerId);
    resizeObserver.disconnect();
    renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
    renderer.domElement.removeEventListener('pointerup', handlePointerUp);
    controls.removeEventListener('start', handleControlsStart);
    controls.stopListenToKeyEvents();
    controls.dispose();
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
    houseExterior.dispose();
    skyController.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };
});

onBeforeUnmount(() => {
  store.markIslandLeftNow();
  cleanupScene?.();
  cleanupScene = null;
});
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-theme-bg" aria-label="我的小岛">
    <div v-show="viewMode === 'exterior'" ref="canvasMountRef" class="h-full w-full" />

    <!-- Top-Left Compact Island Camera View Controls (Pan Left/Right, Top-Down, Zoom) -->
    <div
      v-if="viewMode === 'exterior' && !webglUnavailable"
      class="absolute left-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-white/65 bg-white/45 p-1 text-[11px] font-medium text-[#1D252D] shadow-[0_8px_22px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/50 backdrop-blur-md"
    >
      <button
        type="button"
        aria-label="切换拖拽平移"
        :class="[
          'flex h-7 items-center gap-1 rounded-lg px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]',
          isPanMode ? 'bg-white/75 text-[#8A561E] shadow-xs' : 'text-[#242E38] hover:bg-white/45',
        ]"
        @click="togglePanMode"
      >
        <Move class="h-3 w-3" />
        <span>移动</span>
      </button>
      <button
        type="button"
        aria-label="切换俯视图"
        :class="[
          'flex h-7 items-center rounded-lg px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]',
          isTopDown ? 'bg-white/75 text-[#8A561E] shadow-xs' : 'text-[#242E38] hover:bg-white/45',
        ]"
        @click="toggleTopDownView"
      >
        俯视
      </button>
      <button
        type="button"
        aria-label="缩小视角"
        class="flex h-7 w-7 items-center justify-center rounded-lg text-[#242E38] transition-colors hover:bg-white/45 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @click="zoomCamera(1.28)"
      >
        <ZoomOut class="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="放大视角"
        class="flex h-7 w-7 items-center justify-center rounded-lg text-[#242E38] transition-colors hover:bg-white/45 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
        @click="zoomCamera(0.76)"
      >
        <ZoomIn class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- Floating Circular Character Markers with Overhead Action / Mood + Kaomoji Bubbles -->
    <div
      v-if="viewMode === 'exterior' && !webglUnavailable"
      class="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      <template v-for="marker in screenMarkers" :key="marker.character.id">
        <button
          v-if="marker.visible"
          type="button"
          :aria-label="`${marker.character.name}：${marker.state.statusText}`"
          :style="{
            transform: `translate3d(${marker.screenX}px, ${marker.screenY}px, 0) translate(-50%, -100%)`,
          }"
          class="pointer-events-auto absolute left-0 top-0 flex flex-col items-center focus-visible:outline-none group"
          @click.stop="activeGuestCardId = marker.character.id"
        >
          <!-- Overhead Floating Action / Mood + Kaomoji Bubble -->
          <div
            class="mb-1.5 max-w-[196px] rounded-xl border border-[#CFC8B9] bg-[#FCFBF8]/95 px-2.5 py-1 text-[11px] font-medium text-[#2A2E33] shadow-[0_6px_16px_rgba(30,40,50,0.18)] backdrop-blur-xs transition-transform group-hover:scale-[1.03]"
          >
            <div class="truncate">
              {{ marker.state.statusText }}
              <span v-if="marker.state.kaomoji" class="ml-0.5 text-[#536D88]">{{ marker.state.kaomoji }}</span>
            </div>
          </div>

          <!-- Circular Cropped Character Avatar -->
          <div
            class="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-[#FCFBF8] bg-[#EAEFF4] text-sm font-bold text-[#4B6277] shadow-[0_6px_16px_rgba(30,40,50,0.28)] ring-1 ring-[#4B6277]/45 transition-transform group-active:scale-95"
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

          <!-- Compact Name Caption -->
          <span
            class="mt-0.5 max-w-[84px] truncate rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white whitespace-nowrap"
          >
            {{ marker.character.name }}
          </span>
        </button>
      </template>

      <!-- User's Own Floating Circular Avatar Marker on 3D Island (only when global mask is enabled) -->
      <button
        v-if="store.globalMask.value && userScreenMarker && userScreenMarker.visible"
        type="button"
        :aria-label="`${userDisplayName}：${userScreenMarker.statusText}`"
        :style="{
          transform: `translate3d(${userScreenMarker.screenX}px, ${userScreenMarker.screenY}px, 0) translate(-50%, -100%)`,
        }"
        class="pointer-events-auto absolute left-0 top-0 flex flex-col items-center focus-visible:outline-none group"
        @click.stop="focusUserMarker"
      >
        <div
          class="mb-1.5 max-w-[180px] rounded-xl border border-[#D6913B]/60 bg-[#2A2E33]/92 px-2.5 py-1 text-[11px] font-medium text-[#FFE5BA] shadow-[0_6px_16px_rgba(20,25,30,0.28)] backdrop-blur-xs transition-transform group-hover:scale-[1.03]"
        >
          <div class="truncate">{{ userScreenMarker.statusText }}</div>
        </div>

        <div
          class="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-[#FFE5BA] bg-[#3A4047] text-sm font-bold text-[#FFE5BA] shadow-[0_6px_16px_rgba(20,25,30,0.34)] ring-2 ring-[#D6913B]/75 transition-transform group-active:scale-95"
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
      </button>

      <!-- Mini Circular Avatar Markers for Children Outdoors on 3D Island -->
      <template v-for="cMarker in childScreenMarkers" :key="cMarker.child.id">
        <button
          v-if="cMarker.visible"
          type="button"
          :aria-label="`${cMarker.child.name}（${getChildStageLabel(cMarker.child.stage)}）：${cMarker.child.statusText}`"
          :style="{
            transform: `translate3d(${cMarker.screenX}px, ${cMarker.screenY}px, 0) translate(-50%, -100%)`,
          }"
          class="pointer-events-auto absolute left-0 top-0 flex flex-col items-center focus-visible:outline-none group"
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
            class="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#FDF0F3] shadow-md ring-1 ring-[#D99B9B]/70 transition-transform group-active:scale-95"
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
      </template>

      <!-- 3D Private Museum Landmark Sign -->
      <button
        v-if="museumTagMarker && museumTagMarker.visible"
        type="button"
        aria-label="点击参观私人博物馆"
        :style="{
          transform: `translate3d(${museumTagMarker.screenX}px, ${museumTagMarker.screenY}px, 0) translate(-50%, -100%)`,
        }"
        class="pointer-events-auto absolute left-0 top-0 rounded-xl border border-[#D8BE94] bg-[#2A2E33]/88 px-2.5 py-1 text-[11px] font-medium text-[#FFE5BA] shadow-lg transition hover:bg-[#2A2E33]"
        @click.stop="showMuseumModal = true"
      >
        私人博物馆 ({{ store.islandMuseumExhibits.value.length }})
      </button>
    </div>

    <!-- Top-Right Compact Island Environment Status Button -->
    <button
      v-if="viewMode === 'exterior' && !webglUnavailable"
      type="button"
      aria-label="小岛季节时间天气状态"
      class="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-2.5 py-1.5 text-[11px] font-medium text-[#1D252D] shadow-[0_8px_22px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/50 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
      @click="showEnvPanel = true"
    >
      <component :is="statusIcon" class="h-3.5 w-3.5 text-[#9A5E1A]" />
      <span>{{ seasonLabel }} · {{ timeLabel }} · {{ weatherLabel }}</span>
      <SlidersHorizontal class="ml-0.5 h-3 w-3 text-[#424E5B]" />
    </button>

    <!-- Top-Right Secondary Button: Island Characters (max 3) -->
    <button
      v-if="viewMode === 'exterior'"
      type="button"
      aria-label="管理小岛上的角色"
      class="absolute right-3 top-12 z-20 flex items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-2.5 py-1.5 text-[11px] font-medium text-[#1D252D] shadow-[0_8px_22px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/50 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
      @click="showGuestManager = true"
    >
      <Users class="h-3.5 w-3.5 text-[#9A5E1A]" />
      <span class="tabular-nums">在岛角色 {{ guestCharacters.length }}/3</span>
    </button>

    <!-- Top-Right Third Button: 20+ Behavior Permissions & Action Whitelist -->
    <button
      v-if="viewMode === 'exterior'"
      type="button"
      aria-label="行为权限与动作白名单"
      class="absolute right-3 top-[84px] z-20 flex items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-2.5 py-1.5 text-[11px] font-medium text-[#1D252D] shadow-[0_8px_22px_rgba(30,40,50,0.14)] ring-1 ring-inset ring-white/50 backdrop-blur-md transition-colors hover:bg-white/65 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
      @click="openBehaviorPolicy()"
    >
      <ShieldCheck class="h-3.5 w-3.5 text-[#9A5E1A]" />
      <span>行为权限</span>
    </button>

    <div
      v-if="viewMode === 'exterior' && webglUnavailable"
      class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#EAE6DE] px-6 text-center text-sm text-theme-ink-muted"
    >
      <p>当前环境暂不支持 3D 视图渲染</p>
      <div v-if="guestCharacters.length > 0" class="w-full max-w-[300px] space-y-2 text-left">
        <button
          v-for="char in guestCharacters"
          :key="char.id"
          type="button"
          class="flex w-full items-center gap-2.5 rounded-2xl border border-[#CFC8B9] bg-[#FCFBF8] p-2.5"
          @click="activeGuestCardId = char.id"
        >
          <div class="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#4B6277]/35 bg-[#EAEFF4] flex items-center justify-center text-xs font-bold text-[#4B6277]">
            <img
              v-if="char.avatar && !avatarErrorMap[char.id]"
              :src="char.avatar"
              :alt="char.name"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="avatarErrorMap[char.id] = true"
            />
            <span v-else>{{ char.name.slice(0, 1) || '?' }}</span>
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-semibold text-[#2A2E33]">{{ char.name }}</p>
            <p class="truncate text-[11px] text-[#5B564D]">
              {{ store.islandCharacterStates.value[char.id]?.statusText || '正在散步中' }}
              {{ store.islandCharacterStates.value[char.id]?.kaomoji || '' }}
            </p>
          </div>
        </button>
      </div>
    </div>

    <!-- Island State Modal (Seasons, Time of Day, Weather) -->
    <div
      v-if="viewMode === 'exterior' && showEnvPanel"
      class="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-4"
      @click.self="showEnvPanel = false"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="小岛状态设置"
        class="w-full max-w-[330px] overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#EAE6DC] p-4 shadow-2xl"
      >
        <div class="flex items-center justify-between">
          <div class="text-sm font-semibold text-[#2A2E33]">小岛状态</div>
          <button
            type="button"
            aria-label="关闭"
            class="flex h-7 w-7 items-center justify-center rounded-lg text-[#5B564D] transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
            @click="showEnvPanel = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="mt-3.5 space-y-3.5">
          <div>
            <div class="mb-1.5 text-xs font-medium text-[#5B564D]">季节</div>
            <div class="grid grid-cols-4 gap-1.5">
              <button
                v-for="opt in SEASON_OPTIONS"
                :key="opt.id"
                type="button"
                :class="[
                  'min-h-[36px] rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]',
                  season === opt.id
                    ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                    : 'border-[#CFC8B9] bg-[#F4F1EA] text-[#3B3832] hover:bg-white',
                ]"
                @click="season = opt.id"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div>
            <div class="mb-1.5 flex items-center justify-between">
              <span class="text-xs font-medium text-[#5B564D]">时间段</span>
              <button
                type="button"
                :class="[
                  'rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]',
                  autoTimeFlow
                    ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                    : 'border-[#CFC8B9] bg-[#F4F1EA] text-[#5B564D] hover:bg-white',
                ]"
                @click="autoTimeFlow = !autoTimeFlow"
              >
                随时间流转
              </button>
            </div>
            <div class="grid grid-cols-4 gap-1.5">
              <button
                v-for="opt in TIME_OPTIONS"
                :key="opt.id"
                type="button"
                :class="[
                  'min-h-[36px] rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]',
                  !autoTimeFlow && timeOfDay === opt.id
                    ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                    : autoTimeFlow && timeOfDay === opt.id
                    ? 'border-[#8C6D3F] bg-[#DED5C3] text-[#2A2E33]'
                    : 'border-[#CFC8B9] bg-[#F4F1EA] text-[#3B3832] hover:bg-white',
                ]"
                @click="selectTimeOfDay(opt.id)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div>
            <div class="mb-1.5 text-xs font-medium text-[#5B564D]">天气</div>
            <div class="grid grid-cols-4 gap-1.5">
              <button
                v-for="opt in WEATHER_OPTIONS"
                :key="opt.id"
                type="button"
                :class="[
                  'min-h-[36px] rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]',
                  weather === opt.id
                    ? 'border-[#2A2E33] bg-[#2A2E33] text-[#FFE5BA]'
                    : 'border-[#CFC8B9] bg-[#F4F1EA] text-[#3B3832] hover:bg-white',
                ]"
                @click="weather = opt.id"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Harbor Speedboat Option Popup -->
    <div
      v-if="viewMode === 'exterior' && showBoatMenu"
      class="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-4"
      @click.self="showBoatMenu = false"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="港口快艇"
        class="w-full max-w-[280px] overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#EAE6DC] p-4 shadow-2xl"
      >
        <div class="text-sm font-semibold text-[#2A2E33]">港口快艇</div>
        <div class="mt-3 flex flex-col gap-2">
          <button
            type="button"
            class="min-h-[42px] w-full rounded-xl bg-[#2A2E33] px-4 py-2 text-xs font-medium text-[#FFE5BA] transition-colors hover:bg-[#3A4047] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
            @click="
              showBoatMenu = false;
              viewMode = 'town';
            "
          >
            前往村子 / 镇上
          </button>
          <button
            type="button"
            class="min-h-[40px] w-full rounded-xl border border-[#CFC8B9] bg-[#F4F1EA] px-4 py-2 text-xs font-medium text-[#3B3832] transition-colors hover:bg-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
            @click="showBoatMenu = false"
          >
            留在岛上
          </button>
        </div>
      </div>
    </div>

    <IslandGuestModals
      v-if="viewMode === 'exterior'"
      v-model:show-manager="showGuestManager"
      v-model:active-character-id="activeGuestCardId"
      :weather="weather"
      :time-of-day="timeOfDay"
      :season="season"
      :ground-height-at="sampleGroundHeight ?? undefined"
      @ensure-guest-states="ensureGuestStates"
      @focus-character="handleFocusCharacter"
      @open-policy="openBehaviorPolicy"
      @open-child="(cid) => (activeChildId = cid)"
    />

    <IslandBehaviorPolicyModal
      v-model:open="showBehaviorPolicyModal"
      :initial-character-id="policyInitialCharacterId"
    />

    <IslandMuseumModal
      :open="showMuseumModal"
      :exhibits="store.islandMuseumExhibits.value"
      @close="showMuseumModal = false"
    />

    <IslandChildModal
      :child-id="activeChildId"
      @close="activeChildId = null"
    />

    <!-- Island Departure Note / Return Report Modal -->
    <div
      v-if="showReturnReport && returnNotes.length > 0 && viewMode === 'exterior'"
      class="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-4"
      @pointerdown.stop
      @click.self="showReturnReport = false"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="离岛留守小纸条与归来报告"
        class="flex max-h-[78%] w-full max-w-[344px] flex-col overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#EAE6DC] p-4 shadow-2xl"
      >
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold text-[#2A2E33]">欢迎回到小岛 · 留守小纸条</h3>
            <p class="mt-0.5 text-[11px] text-[#5B564D]">你不在的这段时间，大家留下的近况记录</p>
          </div>
          <button
            type="button"
            aria-label="关闭"
            class="flex h-8 w-8 items-center justify-center rounded-lg text-[#5B564D] hover:bg-black/5"
            @click="showReturnReport = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="mt-3 flex-1 space-y-2 overflow-y-auto pr-0.5">
          <div
            v-for="note in returnNotes"
            :key="note.characterId"
            class="rounded-xl border border-[#CFC8B9] bg-[#FCFBF8] p-2.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <div class="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#4B6277]/30 bg-[#EAEFF4] text-xs font-bold text-[#4B6277]">
                  <img
                    v-if="note.avatar"
                    :src="note.avatar"
                    :alt="note.characterName"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                  />
                  <span v-else>{{ note.characterName.slice(0, 1) }}</span>
                </div>
                <div class="min-w-0">
                  <p class="truncate text-xs font-semibold text-[#2A2E33]">{{ note.characterName }}</p>
                  <p class="truncate text-[10px] text-[#7A7469]">{{ note.locationLabel }}</p>
                </div>
              </div>
              <span
                v-if="note.tag"
                class="shrink-0 rounded-md bg-[#EAE6DC] px-1.5 py-0.5 text-[10px] font-medium text-[#5B564D]"
              >
                {{ note.tag }}
              </span>
            </div>
            <p class="mt-2 text-xs leading-relaxed text-[#2A2E33]">
              {{ note.noteText }}
              <span v-if="note.kaomoji" class="ml-1 text-[#536D88]">{{ note.kaomoji }}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          class="mt-3 min-h-[38px] w-full rounded-xl bg-[#2A2E33] text-xs font-medium text-[#FFE5BA]"
          @click="showReturnReport = false"
        >
          收下小纸条
        </button>
      </div>
    </div>

    <HouseInterior2DView
      v-if="viewMode === 'interior'"
      :initial-room-id="requestedInteriorRoomId"
      :weather="weather"
      :time-of-day="timeOfDay"
      :season="season"
      @exit="viewMode = 'exterior'"
      @focus-exterior="handleFocusExteriorFromInterior"
    />

    <Town2DView
      v-if="viewMode === 'town'"
      @exit="viewMode = 'exterior'"
    />

    <IslandInteractionRequestModal
      :request="activeInteractionRequest"
      :character="requestCharacter"
      @accept="handleAcceptInteractionRequest"
      @decline="handleDeclineInteractionRequest"
    />
  </div>
</template>
