import type {
  AiSummarySettings,
  CharacterProfile,
  ChatApiProfile,
  IslandBehaviorActionItem,
  IslandBehaviorPolicy,
  IslandBehaviorTier,
  IslandCharacterState,
  IslandChildProfile,
  IslandFaceToFaceTurn,
  IslandInteractionRequest,
  IslandInteriorRoomId,
  IslandPairFamilyState,
  IslandZoneId,
  UserMask,
} from '../types/models';
import {
  buildBehaviorPolicyPromptSection,
  getPermittedWhitelistActions,
} from './behaviorWhitelist';
import type { IslandSeason, IslandTimeOfDay, IslandWeather } from './islandAtmosphere';
import { buildFamilyPromptSection } from './islandFamilyEngine';
import { extractModelReplyText, normalizeChatCompletionsUrl, stripReasoningBlocks } from './sillyTavernEngine';

export interface IslandZoneDef {
  id: IslandZoneId;
  label: string;
  centerX: number;
  centerZ: number;
  radius: number;
  activities: Array<{ text: string; kaomoji: string }>;
}

export interface IslandInteriorRoomDef {
  id: IslandInteriorRoomId;
  label: string;
  mapX: number;
  mapZ: number;
  defaultPanX: number;
  defaultY: number;
  activities: Array<{ text: string; kaomoji: string }>;
}

export const ISLAND_ZONES: IslandZoneDef[] = [
  {
    id: 'farm',
    label: '农田菜地',
    centerX: 72.0,
    centerZ: -22.0,
    radius: 6.5,
    activities: [
      { text: '正在种田ing~', kaomoji: '(ง •̀_•́)ง' },
      { text: '给菜地浇水松土中', kaomoji: '(๑•̀ㅂ•́)و✧' },
      { text: '蹲在田埂边数新芽', kaomoji: '(｡･ω･｡)' },
      { text: '照料农作物晒太阳', kaomoji: '(´▽｀)' },
    ],
  },
  {
    id: 'orchard',
    label: '阳光果园',
    centerX: 70.0,
    centerZ: -5.5,
    radius: 5.5,
    activities: [
      { text: '在果园摘果子呢~', kaomoji: '(*^▽^*)' },
      { text: '闻着果香慢慢溜达', kaomoji: '(´▽｀*)' },
      { text: '坐在果园长椅小憩', kaomoji: '(￣▽￣)~*' },
    ],
  },
  {
    id: 'villa',
    label: '别墅前院',
    centerX: -1.0,
    centerZ: 8.6,
    radius: 5.0,
    activities: [
      { text: '在别墅前院散步放空', kaomoji: '(￣▽￣)"' },
      { text: '沿着小岛小径独自散步中~', kaomoji: '(｡･ω･｡)' },
      { text: '靠在露台边吹风发呆', kaomoji: '(˘ω˘)' },
      { text: '打理门前的小花草', kaomoji: '(✿◠‿◠)' },
    ],
  },
  {
    id: 'harbor',
    label: '海港码头',
    centerX: 6.5,
    centerZ: 38.5,
    radius: 4.5,
    activities: [
      { text: '坐在码头看海吹风中~', kaomoji: '(～￣▽￣)～' },
      { text: '在栈桥边散步看港口快艇', kaomoji: '(ﾟ▽ﾟ*)' },
      { text: '听着海鸥声数浪花', kaomoji: '(｡•ㅅ•｡)' },
    ],
  },
  {
    id: 'lakeside',
    label: '林间湖畔',
    centerX: -21.5,
    centerZ: -28.0,
    radius: 4.5,
    activities: [
      { text: '在湖边散步看水面波纹', kaomoji: '(｡･ω･｡)' },
      { text: '沿着林间小湖慢走', kaomoji: '(´∀｀*)' },
      { text: '捡了颗好看的小石子', kaomoji: '(・∀・)' },
    ],
  },
  {
    id: 'ginkgo',
    label: '银杏树林',
    centerX: 24.0,
    centerZ: -38.5,
    radius: 4.5,
    activities: [
      { text: '在银杏树下纳凉休息', kaomoji: '(￣▽￣)~*' },
      { text: '抬头数树叶看光影', kaomoji: '(☆▽☆)' },
      { text: '靠着大树闭目养神', kaomoji: '(˘ω˘)zzZ' },
    ],
  },
];

export const ISLAND_INTERIOR_ROOMS: IslandInteriorRoomDef[] = [
  {
    id: 'living',
    label: '客厅',
    mapX: -0.2,
    mapZ: 0.9,
    defaultPanX: 0.46,
    defaultY: 0.64,
    activities: [
      { text: '窝在客厅沙发上看电视中~', kaomoji: '(˘ω˘)' },
      { text: '抱着抱枕在客厅看节目发呆', kaomoji: '(～￣▽￣)～' },
      { text: '挑了本客厅杂志慢慢翻看', kaomoji: '(｡･ω･｡)' },
    ],
  },
  {
    id: 'dining',
    label: '餐厅',
    mapX: 5.4,
    mapZ: 1.9,
    defaultPanX: 0.54,
    defaultY: 0.64,
    activities: [
      { text: '在餐桌旁慢悠悠喝热茶', kaomoji: '(´▽｀*)' },
      { text: '整理餐厅花瓶里的新鲜花枝', kaomoji: '(✿◠‿◠)' },
      { text: '趴在餐桌上想今天吃什么好', kaomoji: '(๑•̀ㅂ•́)و✧' },
    ],
  },
  {
    id: 'kitchen',
    label: '厨房',
    mapX: 5.4,
    mapZ: -2.2,
    defaultPanX: 0.42,
    defaultY: 0.65,
    activities: [
      { text: '正在厨房认真烹饪料理ing~', kaomoji: '(*^▽^*)' },
      { text: '哼着小曲在厨房洗水果切点心', kaomoji: '(ﾉ>ω<)ﾉ' },
      { text: '在厨房岛台煮香香的热饮~', kaomoji: '(・∀・)' },
    ],
  },
  {
    id: 'master',
    label: '主卧',
    mapX: -5.45,
    mapZ: 1.25,
    defaultPanX: 0.5,
    defaultY: 0.63,
    activities: [
      { text: '靠在主卧床头抱枕上小憩', kaomoji: '(˘ω˘)zzZ' },
      { text: '在主卧窗边听风晒暖阳', kaomoji: '(´▽｀)' },
      { text: '顺手把松软的被子铺得整整齐齐', kaomoji: '(｡･ω･｡)' },
    ],
  },
  {
    id: 'study',
    label: '书房',
    mapX: 1.65,
    mapZ: -2.55,
    defaultPanX: 0.5,
    defaultY: 0.64,
    activities: [
      { text: '在书房安静看书做笔记ing~', kaomoji: '(ง •̀_•́)ง' },
      { text: '坐在书桌前随手写写画画', kaomoji: '(๑•̀ㅂ•́)و✧' },
      { text: '对着书架挑了本有趣的故事', kaomoji: '(☆▽☆)' },
    ],
  },
  {
    id: 'guest',
    label: '次卧',
    mapX: -1.6,
    mapZ: -2.55,
    defaultPanX: 0.52,
    defaultY: 0.64,
    activities: [
      { text: '坐在次卧窗边看北面花园', kaomoji: '(｡･ω･｡)' },
      { text: '在次卧软床上滚来滚去偷懒', kaomoji: '(～￣▽￣)～' },
      { text: '整理客房书桌上的小摆件', kaomoji: '(✿◠‿◠)' },
    ],
  },
  {
    id: 'bath',
    label: '洗浴房',
    mapX: -5.45,
    mapZ: -2.05,
    defaultPanX: 0.5,
    defaultY: 0.64,
    activities: [
      { text: '对着镜子照照整理头发~', kaomoji: '(・∀・)' },
      { text: '挑了款好闻的香薰摆在台盆边', kaomoji: '(´∀｀*)' },
      { text: '听着高窗外树声洗手擦脸', kaomoji: '(￣▽￣)~*' },
    ],
  },
  {
    id: 'terrace',
    label: '露台小院',
    mapX: -3.6,
    mapZ: 4.15,
    defaultPanX: 0.48,
    defaultY: 0.66,
    activities: [
      { text: '在露台小院吹风远眺海景~', kaomoji: '(～￣▽￣)～' },
      { text: '蹲在花池边照料露台绿植', kaomoji: '(✿◠‿◠)' },
      { text: '靠在露台藤椅上喝茶听风', kaomoji: '(´▽｀*)' },
    ],
  },
];

export const ISLAND_QUICK_GIFTS: Array<{ id: string; label: string; kaomoji: string }> = [
  { id: 'flower', label: '新鲜花束', kaomoji: '(*≧ω≦)' },
  { id: 'tea', label: '热茶与点心', kaomoji: '(ﾉ>ω<)ﾉ' },
  { id: 'seeds', label: '小农具礼盒', kaomoji: '(๑˃̵ᴗ˂̵)و' },
  { id: 'shell', label: '海边贝壳挂饰', kaomoji: '(♡˙︶˙♡)' },
];

export function getIslandZoneMeta(zoneId: IslandZoneId): IslandZoneDef {
  return ISLAND_ZONES.find((z) => z.id === zoneId) ?? ISLAND_ZONES[2];
}

export function getIslandInteriorRoomMeta(roomId?: IslandInteriorRoomId): IslandInteriorRoomDef {
  return ISLAND_INTERIOR_ROOMS.find((r) => r.id === roomId) ?? ISLAND_INTERIOR_ROOMS[0];
}

export function getCharacterLocationLabel(state: IslandCharacterState): string {
  if (state.locationArea === 'interior') {
    return `别墅·${getIslandInteriorRoomMeta(state.interiorRoomId).label}`;
  }
  return getIslandZoneMeta(state.zoneId).label;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickWhitelistAction(
  behaviorPolicy?: IslandBehaviorPolicy,
  locationPrefix?: string
): { text: string; kaomoji: string } | null {
  if (!behaviorPolicy) return null;
  // When character is roaming solo, keep autonomous overhead tags grounded in solo/daily life;
  // unlocked romance/nsfw interactions are initiated via interactive popup requests to User.
  const permittedDaily = getPermittedWhitelistActions(behaviorPolicy).filter(
    (a) => a.tier === 'daily'
  );
  if (permittedDaily.length === 0) return null;
  if (Math.random() > 0.3) return null;

  const picked = pickRandom(permittedDaily);
  const text = locationPrefix ? `在${locationPrefix}：${picked.label}` : picked.label;
  return {
    text,
    kaomoji: picked.kaomoji || '(｡･ω･｡)',
  };
}

export function pickActivityForZone(
  zoneId: IslandZoneId,
  weather: IslandWeather,
  timeOfDay: IslandTimeOfDay,
  season: IslandSeason,
  behaviorPolicy?: IslandBehaviorPolicy
): { text: string; kaomoji: string } {
  const zone = getIslandZoneMeta(zoneId);
  const whitelistPick = pickWhitelistAction(behaviorPolicy, zone.label);
  if (whitelistPick) return whitelistPick;

  if (weather === 'rain' && Math.random() < 0.55) {
    return pickRandom([
      { text: '雨天在屋檐下躲雨听雨', kaomoji: '(・_・;)' },
      { text: '撑着伞在岛上听雨声', kaomoji: '(｡•́︿•̀｡)' },
      { text: '看雨水打湿小花草中', kaomoji: '(ﾟOﾟ)' },
    ]);
  }
  if (weather === 'snow' && Math.random() < 0.55) {
    return pickRandom([
      { text: '伸手接雪花玩耍ing~', kaomoji: '(*^▽^*)' },
      { text: '裹紧衣服踩雪地看风景', kaomoji: '(´,,•ω•,,)' },
    ]);
  }
  if (timeOfDay === 'night' && Math.random() < 0.5) {
    return pickRandom([
      { text: '吹着海岛夜风赏星星~', kaomoji: '(☆▽☆)' },
      { text: '伴着微光在小岛夜游', kaomoji: '(˘ω˘)' },
    ]);
  }
  if (season === 'autumn' && zoneId === 'ginkgo' && Math.random() < 0.6) {
    return { text: '在落满金叶的银杏下发呆', kaomoji: '(´∀｀*)' };
  }
  return pickRandom(zone.activities);
}

export function pickActivityForInteriorRoom(
  roomId: IslandInteriorRoomId,
  weather: IslandWeather,
  timeOfDay: IslandTimeOfDay,
  behaviorPolicy?: IslandBehaviorPolicy
): { text: string; kaomoji: string } {
  const room = getIslandInteriorRoomMeta(roomId);
  const whitelistPick = pickWhitelistAction(behaviorPolicy, room.label);
  if (whitelistPick) return whitelistPick;

  if (weather === 'rain' && Math.random() < 0.35) {
    return pickRandom([
      { text: '隔着别墅玻璃窗听外面下雨声', kaomoji: '(˘ω˘)' },
      { text: '窝在暖暖的屋里躲雨惬意极了', kaomoji: '(´▽｀*)' },
    ]);
  }
  if (timeOfDay === 'night' && (roomId === 'master' || roomId === 'guest') && Math.random() < 0.55) {
    return { text: '开着暖黄夜灯准备窝进被窝~', kaomoji: '(˘ω˘)zzZ' };
  }
  return pickRandom(room.activities);
}

export function pickPointInZone(
  zoneId: IslandZoneId,
  groundHeightAt?: (x: number, z: number) => { y: number; walkable: boolean }
): { x: number; z: number } {
  const zone = getIslandZoneMeta(zoneId);
  for (let i = 0; i < 16; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * zone.radius;
    const x = zone.centerX + Math.cos(angle) * dist;
    const z = zone.centerZ + Math.sin(angle) * dist;
    if (!groundHeightAt || groundHeightAt(x, z).walkable) {
      return { x, z };
    }
  }
  return { x: zone.centerX, z: zone.centerZ };
}

function pickInteriorPanPosition(roomId: IslandInteriorRoomId): { panX: number; y: number } {
  const room = getIslandInteriorRoomMeta(roomId);
  const jitter = (Math.random() - 0.5) * 0.36;
  const panX = Math.max(0.18, Math.min(0.82, room.defaultPanX + jitter));
  const y = Math.max(0.56, Math.min(0.72, room.defaultY + (Math.random() - 0.5) * 0.06));
  return { panX: Number(panX.toFixed(3)), y: Number(y.toFixed(3)) };
}

export function createInitialIslandCharacterState(
  characterId: string,
  slotIndex: number,
  weather: IslandWeather,
  timeOfDay: IslandTimeOfDay,
  season: IslandSeason,
  groundHeightAt?: (x: number, z: number) => { y: number; walkable: boolean },
  behaviorPolicy?: IslandBehaviorPolicy
): IslandCharacterState {
  const defaultZones: IslandZoneId[] = ['farm', 'villa', 'harbor', 'orchard', 'lakeside', 'ginkgo'];
  const zoneId = defaultZones[slotIndex % defaultZones.length];
  const pos = pickPointInZone(zoneId, groundHeightAt);
  const target = pickPointInZone(zoneId, groundHeightAt);
  const act = pickActivityForZone(zoneId, weather, timeOfDay, season, behaviorPolicy);
  return {
    characterId,
    locationArea: 'exterior',
    zoneId,
    interiorRoomId: 'living',
    interiorPanX: 0.48,
    interiorY: 0.64,
    x: pos.x,
    z: pos.z,
    targetX: target.x,
    targetZ: target.z,
    statusText: act.text,
    kaomoji: act.kaomoji,
    updatedAt: Date.now(),
  };
}

export function createMoveToZoneState(
  prev: IslandCharacterState,
  zoneId: IslandZoneId,
  weather: IslandWeather,
  timeOfDay: IslandTimeOfDay,
  season: IslandSeason,
  groundHeightAt?: (x: number, z: number) => { y: number; walkable: boolean },
  behaviorPolicy?: IslandBehaviorPolicy
): IslandCharacterState {
  const pt = pickPointInZone(zoneId, groundHeightAt);
  const act = pickActivityForZone(zoneId, weather, timeOfDay, season, behaviorPolicy);
  return {
    ...prev,
    locationArea: 'exterior',
    zoneId,
    x: pt.x,
    z: pt.z,
    targetX: pt.x,
    targetZ: pt.z,
    statusText: act.text,
    kaomoji: act.kaomoji,
    giftMoodUntil: undefined,
    updatedAt: Date.now(),
  };
}

export function createMoveToInteriorRoomState(
  prev: IslandCharacterState,
  roomId: IslandInteriorRoomId,
  weather: IslandWeather,
  timeOfDay: IslandTimeOfDay,
  behaviorPolicy?: IslandBehaviorPolicy
): IslandCharacterState {
  const pos = pickInteriorPanPosition(roomId);
  const act = pickActivityForInteriorRoom(roomId, weather, timeOfDay, behaviorPolicy);
  return {
    ...prev,
    locationArea: 'interior',
    zoneId: 'villa',
    interiorRoomId: roomId,
    interiorPanX: pos.panX,
    interiorY: pos.y,
    statusText: act.text,
    kaomoji: act.kaomoji,
    giftMoodUntil: undefined,
    updatedAt: Date.now(),
  };
}

export function createGiftReactionIslandState(
  prev: IslandCharacterState,
  userName: string,
  giftName: string,
  kaomoji?: string
): IslandCharacterState {
  const cleanUser = userName.trim() || 'user';
  const cleanGift = giftName.trim() || '礼物';
  const chosenKaomoji =
    kaomoji ||
    pickRandom(['(*≧ω≦)', '(ﾉ>ω<)ﾉ', '(๑˃̵ᴗ˂̵)و', '(♡˙︶˙♡)']);
  return {
    ...prev,
    statusText: `收到${cleanUser}的${cleanGift}心情愉悦`,
    kaomoji: chosenKaomoji,
    lastGiftName: cleanGift,
    giftMoodUntil: Date.now() + 90_000,
    updatedAt: Date.now(),
  };
}

export function createNextAutonomousIslandState(
  prev: IslandCharacterState,
  weather: IslandWeather,
  timeOfDay: IslandTimeOfDay,
  season: IslandSeason,
  groundHeightAt?: (x: number, z: number) => { y: number; walkable: boolean },
  behaviorPolicy?: IslandBehaviorPolicy
): IslandCharacterState {
  const currentlyInterior = prev.locationArea === 'interior';
  const roll = Math.random();

  if (roll < 0.35) {
    const nextRoomId =
      currentlyInterior && Math.random() < 0.55 && prev.interiorRoomId
        ? prev.interiorRoomId
        : pickRandom(ISLAND_INTERIOR_ROOMS).id;
    const pos = pickInteriorPanPosition(nextRoomId);
    const act = pickActivityForInteriorRoom(nextRoomId, weather, timeOfDay, behaviorPolicy);
    return {
      ...prev,
      locationArea: 'interior',
      zoneId: 'villa',
      interiorRoomId: nextRoomId,
      interiorPanX: pos.panX,
      interiorY: pos.y,
      statusText: act.text,
      kaomoji: act.kaomoji,
      giftMoodUntil: undefined,
      updatedAt: Date.now(),
    };
  }

  const shouldSwitchZone = currentlyInterior || Math.random() < 0.45;
  const zoneId = shouldSwitchZone ? pickRandom(ISLAND_ZONES).id : prev.zoneId;
  const target = pickPointInZone(zoneId, groundHeightAt);
  const act = pickActivityForZone(zoneId, weather, timeOfDay, season, behaviorPolicy);
  return {
    ...prev,
    locationArea: 'exterior',
    zoneId,
    x: currentlyInterior ? target.x : prev.x,
    z: currentlyInterior ? target.z : prev.z,
    targetX: target.x,
    targetZ: target.z,
    statusText: act.text,
    kaomoji: act.kaomoji,
    giftMoodUntil: undefined,
    updatedAt: Date.now(),
  };
}

export async function generateIslandStatusWithAi(params: {
  character: CharacterProfile;
  state: IslandCharacterState;
  season: IslandSeason;
  timeOfDay: IslandTimeOfDay;
  weather: IslandWeather;
  userName: string;
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
  behaviorPolicy?: IslandBehaviorPolicy;
}): Promise<{ ok: true; statusText: string; kaomoji: string } | { ok: false }> {
  const rawUrl = (params.profile ? params.profile.apiUrl : params.settings.apiUrl).trim();
  const apiUrl = normalizeChatCompletionsUrl(rawUrl);
  const apiKey = (params.profile ? params.profile.apiKey : params.settings.apiKey).trim();
  const model = (params.profile ? params.profile.model : params.settings.model).trim();

  if (!apiUrl || !apiKey || !model) {
    return { ok: false };
  }

  const locationLabel = getCharacterLocationLabel(params.state);
  const policyBlock = params.behaviorPolicy
    ? buildBehaviorPolicyPromptSection(
        params.behaviorPolicy,
        params.character.name,
        params.userName
      )
    : '';
  const prompt = [
    `你是「${params.character.name}」，性格：${params.character.personality || '温柔自然'}。`,
    `现在你在主人的海岛「${locationLabel}」自由活动（季节：${params.season}，时段：${params.timeOfDay}，天气：${params.weather}）。`,
    params.state.lastGiftName ? `刚才收到了${params.userName}送的「${params.state.lastGiftName}」。` : '',
    policyBlock,
    `请用极短的第三人称/可爱悬浮标签形式输出一句当前动作或心情（6到18个字，严格遵守上述行为权限与白名单约束，例如“正在种田ing~”或符合白名单的互动），再附带1个应景的颜文字（不要emoji），严格用 JSON 格式返回：{"status":"...","kaomoji":"..."}。`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.85,
        max_tokens: 140,
      }),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as unknown;
    const raw = stripReasoningBlocks(extractModelReplyText(data)).trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { ok: false };
    const parsed = JSON.parse(jsonMatch[0]) as { status?: string; kaomoji?: string };
    const statusText = (parsed.status || '').trim();
    const kaomoji = (parsed.kaomoji || '').trim();
    if (!statusText) return { ok: false };
    return {
      ok: true,
      statusText: statusText.slice(0, 24),
      kaomoji: kaomoji || '(｡･ω･｡)',
    };
  } catch {
    return { ok: false };
  }
}

export function createCharacterInteractionRequest(params: {
  character: CharacterProfile;
  state: IslandCharacterState;
  behaviorPolicy: IslandBehaviorPolicy;
  userName: string;
}): IslandInteractionRequest | null {
  const { character, state, behaviorPolicy } = params;
  const cleanUser = params.userName.trim() || '你';
  const permitted = getPermittedWhitelistActions(behaviorPolicy);

  const nsfwActions = permitted.filter((a) => a.tier === 'nsfw');
  const romanceActions = permitted.filter((a) => a.tier === 'romance');
  const dailyActions = permitted.filter((a) => a.tier === 'daily');

  let chosenAction: IslandBehaviorActionItem | null = null;
  let tier: IslandBehaviorTier = 'daily';

  // Weight unlocked 20+ NSFW and Romance requests when enabled by the user
  const roll = Math.random();
  if (nsfwActions.length > 0 && roll < 0.45) {
    chosenAction = pickRandom(nsfwActions);
    tier = 'nsfw';
  } else if (romanceActions.length > 0 && roll < 0.78) {
    chosenAction = pickRandom(romanceActions);
    tier = 'romance';
  } else if (dailyActions.length > 0) {
    chosenAction = pickRandom(dailyActions);
    tier = 'daily';
  } else if (permitted.length > 0) {
    chosenAction = pickRandom(permitted);
    tier = chosenAction.tier;
  }

  if (!chosenAction && behaviorPolicy.strictWhitelist) {
    return null;
  }

  const locationLabel = getCharacterLocationLabel(state);
  const isInterior = state.locationArea === 'interior';

  if (chosenAction && tier === 'nsfw') {
    const targetArea: 'exterior' | 'interior' = isInterior ? 'interior' : 'interior';
    const targetRoom: IslandInteriorRoomId =
      state.interiorRoomId && (state.interiorRoomId === 'master' || state.interiorRoomId === 'bath' || state.interiorRoomId === 'guest')
        ? state.interiorRoomId
        : 'master';
    const targetLocationLabel = isInterior
      ? locationLabel
      : `别墅·${getIslandInteriorRoomMeta(targetRoom).label}`;
    return {
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      characterId: character.id,
      characterName: character.name,
      tier: 'nsfw',
      actionLabel: chosenAction.label,
      messageText: `${cleanUser}，我在「${targetLocationLabel}」等你……想和你一起进行「${chosenAction.label}」，现在过来陪我吗？`,
      kaomoji: chosenAction.kaomoji || '(⁄ ⁄•⁄ω⁄•⁄ ⁄)',
      locationArea: targetArea,
      zoneId: 'villa',
      interiorRoomId: targetRoom,
      locationLabel: targetLocationLabel,
      createdAt: Date.now(),
    };
  }

  if (chosenAction && tier === 'romance') {
    return {
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      characterId: character.id,
      characterName: character.name,
      tier: 'romance',
      actionLabel: chosenAction.label,
      messageText: `${cleanUser}，我在「${locationLabel}」这边心情刚好，想在小岛上约你一起「${chosenAction.label}」，要不要过来？`,
      kaomoji: chosenAction.kaomoji || '(♡˙︶˙♡)',
      locationArea: isInterior ? 'interior' : 'exterior',
      zoneId: state.zoneId,
      interiorRoomId: state.interiorRoomId,
      locationLabel,
      createdAt: Date.now(),
    };
  }

  const fallbackDailyInvites: Array<{
    actionLabel: string;
    messageText: string;
    kaomoji: string;
  }> = isInterior
    ? [
        {
          actionLabel: '一起看电视聊天',
          messageText: `${cleanUser}，我在「${locationLabel}」待着呢，要不要过来一起看电视、喝点热茶？`,
          kaomoji: '(｡･ω･｡)',
        },
        {
          actionLabel: '陪我一起烹饪点心',
          messageText: `${cleanUser}，我准备在「${locationLabel}」做点好吃的，过来陪我搭把手吧~`,
          kaomoji: '(*^▽^*)',
        },
      ]
    : [
        {
          actionLabel: '小岛散步约会',
          messageText: `${cleanUser}，我现在在「${locationLabel}」，风很舒服，要不要一起来小岛约会散步？`,
          kaomoji: '(✿◠‿◠)',
        },
        {
          actionLabel: '一起在岛上逛逛',
          messageText: `${cleanUser}，我刚在「${locationLabel}」停下来休息，要不要过来和我待一会儿？`,
          kaomoji: '(´▽｀*)',
        },
      ];

  const pickedInvite = chosenAction
    ? {
        actionLabel: chosenAction.label,
        messageText: `${cleanUser}，我在「${locationLabel}」，要不要过来和我一起「${chosenAction.label}」？`,
        kaomoji: chosenAction.kaomoji || '(｡･ω･｡)',
      }
    : pickRandom(fallbackDailyInvites);

  return {
    id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    characterId: character.id,
    characterName: character.name,
    tier: 'daily',
    actionLabel: pickedInvite.actionLabel,
    messageText: pickedInvite.messageText,
    kaomoji: pickedInvite.kaomoji,
    locationArea: isInterior ? 'interior' : 'exterior',
    zoneId: state.zoneId,
    interiorRoomId: state.interiorRoomId,
    locationLabel,
    createdAt: Date.now(),
  };
}

export async function generateFaceToFaceInteractionWithAi(params: {
  character: CharacterProfile;
  state: IslandCharacterState;
  userName: string;
  userMask?: UserMask | null;
  recentTurns: IslandFaceToFaceTurn[];
  action?: IslandBehaviorActionItem | null;
  freeText?: string;
  behaviorPolicy: IslandBehaviorPolicy;
  familyState?: IslandPairFamilyState | null;
  pairChildren?: IslandChildProfile[];
  memoryHints?: string[];
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
}): Promise<{
  replyText: string;
  statusText: string;
  kaomoji: string;
  distilledSummary: string;
  usedAi: boolean;
}> {
  const {
    character,
    state,
    userName,
    userMask,
    recentTurns,
    action,
    freeText,
    behaviorPolicy,
    familyState,
    pairChildren = [],
    memoryHints = [],
    settings,
    profile,
  } = params;

  const cleanUser = userName.trim() || '你';
  const locationLabel = getCharacterLocationLabel(state);
  const actionLabel = action?.label?.trim() || '';
  const cleanedFreeText = (freeText ?? '').trim();

  const userPromptLine = action
    ? cleanedFreeText
      ? `${cleanUser}选择了互动行动【${action.label}】（${action.note}），并对${character.name}说：「${cleanedFreeText}」`
      : `${cleanUser}在面对面靠近你，主动发起【${action.label}】（${action.note}）`
    : cleanedFreeText;

  const tier = action?.tier ?? 'daily';
  const fallbackKaomoji =
    action?.kaomoji ||
    (tier === 'nsfw' ? '(⁄ ⁄•⁄ω⁄•⁄ ⁄)' : tier === 'romance' ? '(♡˙︶˙♡)' : '(｡･ω･｡)');

  const fallbackReply = (() => {
    if (action && tier === 'nsfw') {
      return `${character.name}抬眼望向近在咫尺的${cleanUser}，呼吸微沉地轻声回应着「${action.label}」，在${locationLabel}只属于彼此的温度里缓缓靠拢过来。`;
    }
    if (action && tier === 'romance') {
      return `${character.name}听完唇角浮起温柔笑意，顺势配合你的「${action.label}」贴近些许：「在${locationLabel}和你这样待着，比什么都舒服。」`;
    }
    if (action) {
      return `${character.name}放下手边的事，在${locationLabel}笑着陪你一起进行「${action.label}」：「刚好你也来了，一起吧。」`;
    }
    return `${character.name}在${locationLabel}听见${cleanUser}的话后认真看了过来，轻轻点头：「嗯，我记在心上了。」`;
  })();

  const fallbackStatus = actionLabel
    ? `正与${cleanUser}${actionLabel}`
    : `正在${locationLabel}和${cleanUser}面对面交谈`;

  const fallbackSummary = actionLabel
    ? `${cleanUser}与${character.name}在「${locationLabel}」面对面进行了「${actionLabel}」${cleanedFreeText ? `（附言：${cleanedFreeText.slice(0, 32)}）` : ''}。`
    : `${cleanUser}与${character.name}在「${locationLabel}」面对面聊起：「${cleanedFreeText.slice(0, 40)}」。`;

  const activeBaseUrl = profile?.apiUrl || settings.apiUrl;
  const activeApiKey = profile?.apiKey || settings.apiKey;
  const activeModel = profile?.model || settings.model;

  if (!activeBaseUrl.trim() || !activeApiKey.trim() || !activeModel.trim()) {
    return {
      replyText: fallbackReply,
      statusText: fallbackStatus,
      kaomoji: fallbackKaomoji,
      distilledSummary: fallbackSummary,
      usedAi: false,
    };
  }

  const policySection = buildBehaviorPolicyPromptSection(behaviorPolicy, character.name, cleanUser);
  const familySection = buildFamilyPromptSection(familyState, pairChildren);
  const historyLines = recentTurns
    .slice(-8)
    .map((t) => `${t.sender === 'user' ? cleanUser : character.name}: ${t.text}`)
    .join('\n');

  const systemPrompt = [
    `你是「${character.name}」。`,
    character.persona ? `人物设定：${character.persona.slice(0, 500)}` : '',
    character.personality ? `性格特点：${character.personality.slice(0, 260)}` : '',
    userMask ? `${cleanUser}的资料：${userMask.gender || '未填'}，${userMask.personality || userMask.identity || ''}` : '',
    policySection,
    familySection,
    memoryHints.length > 0 ? `近期重要共同记忆：\n${memoryHints.slice(0, 4).join('\n')}` : '',
    `当前面对面所在位置：${locationLabel}（小岛当前动作状态：${state.statusText}）。`,
    `请站在「${character.name}」的立场自然回应这次面对面互动，输出严格 JSON：`,
    '{"reply":"角色对用户的面对面动作描写与台词（70-160字）","status":"角色此刻挂在头顶的短状态（不超过16字）","kaomoji":"1个应景颜文字","summary":"供写入记忆库的第三人称客观摘要（20-45字）"}',
    '不要输出 markdown 代码块，不要附加多余解释。',
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = [
    historyLines ? `刚才的面对面互动上下文：\n${historyLines}` : '',
    `本次触发：${userPromptLine}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const endpoint = normalizeChatCompletionsUrl(activeBaseUrl);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeApiKey.trim()}`,
      },
      body: JSON.stringify({
        model: activeModel.trim(),
        temperature: 0.85,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }

    const json = await resp.json();
    const rawText = stripReasoningBlocks(extractModelReplyText(json)).trim();
    const matched = rawText.match(/\{[\s\S]*\}/);
    if (!matched) {
      if (rawText) {
        return {
          replyText: rawText.slice(0, 260),
          statusText: fallbackStatus,
          kaomoji: fallbackKaomoji,
          distilledSummary: fallbackSummary,
          usedAi: true,
        };
      }
      throw new Error('empty reply');
    }

    const parsed = JSON.parse(matched[0]) as {
      reply?: string;
      status?: string;
      kaomoji?: string;
      summary?: string;
    };

    const replyText = parsed.reply?.trim() || fallbackReply;
    const statusText = parsed.status?.trim().slice(0, 20) || fallbackStatus;
    const kaomoji = parsed.kaomoji?.trim().slice(0, 16) || fallbackKaomoji;
    const distilledSummary = parsed.summary?.trim() || fallbackSummary;

    return {
      replyText,
      statusText,
      kaomoji,
      distilledSummary,
      usedAi: true,
    };
  } catch {
    return {
      replyText: fallbackReply,
      statusText: fallbackStatus,
      kaomoji: fallbackKaomoji,
      distilledSummary: fallbackSummary,
      usedAi: false,
    };
  }
}


