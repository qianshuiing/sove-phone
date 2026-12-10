import type {
  CharacterProfile,
  IslandBehaviorPolicy,
  IslandCharacterState,
  IslandChildProfile,
  IslandChildStage,
  IslandConceptionMode,
  IslandPairFamilyState,
  IslandPregnancyStage,
  IslandReturnNote,
  UserMask,
} from '../types/models';
import { getCharacterLocationLabel } from './islandCharacters';

export function normalizeBinaryGender(raw?: string | null): 'male' | 'female' | 'unknown' {
  const val = (raw ?? '').trim().toLowerCase();
  if (!val) return 'unknown';
  if (
    val === '男' ||
    val === '男性' ||
    val === 'male' ||
    val === 'm' ||
    val === 'boy' ||
    val === 'man' ||
    val.includes('男')
  ) {
    if (val.includes('女')) return 'unknown';
    return 'male';
  }
  if (
    val === '女' ||
    val === '女性' ||
    val === 'female' ||
    val === 'f' ||
    val === 'girl' ||
    val === 'woman' ||
    val.includes('女')
  ) {
    return 'female';
  }
  return 'unknown';
}

export function detectBgOrAdoptionMode(
  character?: CharacterProfile | null,
  userMask?: UserMask | null
): {
  conceptionMode: IslandConceptionMode;
  pregnantParty: 'character' | 'user' | null;
} {
  const charGender = normalizeBinaryGender(character?.gender);
  const userGender = normalizeBinaryGender(userMask?.gender);

  if (charGender === 'female' && userGender === 'male') {
    return { conceptionMode: 'bg_pregnancy', pregnantParty: 'character' };
  }
  if (charGender === 'male' && userGender === 'female') {
    return { conceptionMode: 'bg_pregnancy', pregnantParty: 'user' };
  }
  return { conceptionMode: 'adoption', pregnantParty: null };
}

export function createDefaultPairFamilyState(
  characterId: string,
  character?: CharacterProfile | null,
  userMask?: UserMask | null
): IslandPairFamilyState {
  const detected = detectBgOrAdoptionMode(character, userMask);
  return {
    characterId,
    contraceptionStatus: 'contraception',
    conceptionMode: detected.conceptionMode,
    pregnantParty: detected.pregnantParty,
    stage: 'none',
    stageProgress: 0,
    checkupCount: 0,
    updatedAt: Date.now(),
  };
}

export function getContraceptionStatusLabel(state: IslandPairFamilyState): string {
  if (state.contraceptionStatus === 'contraception') {
    return '安全避孕模式';
  }
  if (state.contraceptionStatus === 'trying') {
    return state.conceptionMode === 'bg_pregnancy' ? '备孕中（BG 孕育）' : '收养意向开放中';
  }
  if (state.contraceptionStatus === 'pregnant') {
    return getPregnancyStageLabel(state.stage, 'bg_pregnancy');
  }
  return getPregnancyStageLabel(state.stage, 'adoption');
}

export function getPregnancyStageLabel(
  stage: IslandPregnancyStage,
  mode: IslandConceptionMode
): string {
  if (stage === 'none') return '未开始';
  if (mode === 'bg_pregnancy') {
    if (stage === 'prep') return '初期着床';
    if (stage === 'early') return '孕早期（1-3月）';
    if (stage === 'mid') return '孕中期（4-6月）';
    return '孕晚期（7-9月）';
  }
  if (stage === 'prep') return '收养申请立项';
  if (stage === 'early') return '资料与资质评估';
  if (stage === 'mid') return '家庭匹配核查';
  return '迎接宝宝接回家前夕';
}

export function getNextPregnancyStage(
  stage: IslandPregnancyStage
): IslandPregnancyStage | 'birth' {
  if (stage === 'none') return 'prep';
  if (stage === 'prep') return 'early';
  if (stage === 'early') return 'mid';
  if (stage === 'mid') return 'late';
  return 'birth';
}

export function getChildStageLabel(stage: IslandChildStage): string {
  if (stage === 'infant') return '婴儿期';
  if (stage === 'toddler') return '幼儿期';
  return '儿童期';
}

export function getNextChildStage(stage: IslandChildStage): IslandChildStage | null {
  if (stage === 'infant') return 'toddler';
  if (stage === 'toddler') return 'child';
  return null;
}

export function shouldConceiveFromIntimateAction(params: {
  policy: IslandBehaviorPolicy;
  familyState: IslandPairFamilyState;
  pairChildCount: number;
}): boolean {
  const { policy, familyState, pairChildCount } = params;
  if (!policy.adultConfirmed20Plus || !policy.allowNsfw) return false;
  if (familyState.contraceptionStatus !== 'trying') return false;
  if (pairChildCount >= 2) return false;
  return Math.random() < 0.35;
}

export function getDefaultChildAvatar(
  stage: IslandChildStage,
  gender: IslandChildProfile['gender']
): string {
  const bg =
    gender === '女宝宝' ? '#fde2e8' : gender === '男宝宝' ? '#dfeeff' : '#efe6fb';
  const cheek = gender === '女宝宝' ? '#f6a5b8' : gender === '男宝宝' ? '#95bef5' : '#f4b3c8';
  const hair = stage === 'infant' ? '#6c5348' : stage === 'toddler' ? '#4a3730' : '#352724';
  const outfit =
    gender === '女宝宝' ? '#f39ab3' : gender === '男宝宝' ? '#79a9eb' : '#9c8ce3';
  const hairTop =
    stage === 'infant'
      ? `<path d="M40 34 C44 24,56 24,58 32 C54 30,48 31,40 34 Z" fill="${hair}"/>`
      : stage === 'toddler'
        ? `<path d="M26 44 C26 24,74 24,74 44 C66 36,34 36,26 44 Z" fill="${hair}"/>`
        : `<path d="M24 46 C23 20,77 20,76 46 C70 35,30 35,24 46 Z" fill="${hair}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" rx="50" fill="${bg}"/>
    <path d="M24 96 C26 74,74 74,76 96 Z" fill="${outfit}"/>
    <circle cx="50" cy="49" r="24" fill="#ffe7d8"/>
    ${hairTop}
    <circle cx="41" cy="50" r="2.7" fill="#2c2426"/>
    <circle cx="59" cy="50" r="2.7" fill="#2c2426"/>
    <circle cx="35" cy="56" r="4" fill="${cheek}" opacity="0.55"/>
    <circle cx="65" cy="56" r="4" fill="${cheek}" opacity="0.55"/>
    <path d="M45 58 Q50 63 55 58" fill="none" stroke="#9e5e57" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function buildChildPortraitPrompt(
  child: IslandChildProfile,
  parentChar?: CharacterProfile | null,
  userMask?: UserMask | null
): string {
  const stageDesc =
    child.stage === 'infant'
      ? 'cute chubby baby portrait, soft swaddle, gentle smile'
      : child.stage === 'toddler'
        ? 'adorable 3-year-old toddler portrait, playful cozy outfit'
        : 'cheerful 7-year-old child portrait, warm sunlit everyday clothes';
  const genderDesc =
    child.gender === '男宝宝' ? 'baby boy' : child.gender === '女宝宝' ? 'baby girl' : 'cute child';
  const charAppearance = parentChar?.appearance?.trim()
    ? `Parent A visual traits: ${parentChar.appearance.slice(0, 120)}.`
    : `Parent A name: ${parentChar?.name || child.parentCharacterName}.`;
  const userAppearance = userMask?.appearance?.trim()
    ? `Parent B visual traits: ${userMask.appearance.slice(0, 120)}.`
    : '';
  return [
    'Warm pastel anime storybook portrait, soft sunlight, clean bust-up headshot centered in frame, high quality digital illustration.',
    `${genderDesc}, ${stageDesc}.`,
    charAppearance,
    userAppearance,
    'No text, no watermark, gentle island vacation atmosphere.',
  ]
    .filter(Boolean)
    .join(' ');
}

export function pickChildAutonomousActivity(child: IslandChildProfile): {
  text: string;
  kaomoji: string;
} {
  const poolByStage: Record<IslandChildStage, Array<{ text: string; kaomoji: string }>> = {
    infant: [
      { text: '吐着小泡泡打瞌睡', kaomoji: '(˘ω˘)zzZ' },
      { text: '抓着小摇铃咯咯笑', kaomoji: '(｡･ω･｡)' },
      { text: '正睁大眼睛到处看', kaomoji: '(・o・)' },
      { text: '抱着软绵绵的小枕头', kaomoji: '(*^ω^*)' },
    ],
    toddler: [
      { text: '摇摇晃晃学走路中', kaomoji: '(ง •̀_•́)ง' },
      { text: '捧着绘本看小插画', kaomoji: '(｡･ω･｡)' },
      { text: '蹲在地上堆小积木', kaomoji: '(๑•̀ㅂ•́)و✧' },
      { text: '追着院子里的小蝴蝶', kaomoji: '(*^▽^*)' },
    ],
    child: [
      { text: '拿着彩色蜡笔画小岛', kaomoji: '(✿◠‿◠)' },
      { text: '在阳台边吹海风数帆船', kaomoji: '(´▽｀*)' },
      { text: '练习认字还记下新词', kaomoji: '(๑•̀ㅂ•́)و✧' },
      { text: '帮大人一起折小毛巾', kaomoji: '(｡•ㅅ•｡)' },
    ],
  };
  const list = poolByStage[child.stage] ?? poolByStage.infant;
  return list[Math.floor(Math.random() * list.length)] ?? { text: '乖乖待在房间里', kaomoji: '(｡･ω･｡)' };
}

export function getChildCareReaction(
  child: IslandChildProfile,
  careType: 'feed' | 'soothe' | 'play' | 'talk',
  customNote?: string
): {
  statusText: string;
  kaomoji: string;
  progressGain: number;
  replyText: string;
} {
  if (careType === 'feed') {
    const line =
      child.stage === 'infant'
        ? `${child.name}乖乖喝完温奶，满足地打了个小小奶嗝~`
        : `${child.name}吃掉了香甜的小点心，嘴角还沾着一点碎屑。`;
    return {
      statusText: '刚吃完好吃的，满足打盹中',
      kaomoji: '(*^▽^*)',
      progressGain: 16,
      replyText: line,
    };
  }
  if (careType === 'soothe') {
    return {
      statusText: '被温柔哄好啦，心情暖呼呼',
      kaomoji: '(˘ω˘)',
      progressGain: 15,
      replyText:
        child.stage === 'infant'
          ? `轻拍背背以后，${child.name}攥着你的指尖安心闭上了眼睛。`
          : `${child.name}往你怀里蹭了蹭，乖乖靠着休息了一会儿。`,
    };
  }
  if (careType === 'play') {
    return {
      statusText: '玩得超级开心！精力满满',
      kaomoji: 'ヽ(✿ﾟ▽ﾟ)ノ',
      progressGain: 18,
      replyText:
        child.stage === 'child'
          ? `${child.name}拉着你一起搭好了高高的积木城堡，眼睛亮晶晶地求表扬！`
          : `${child.name}被逗得咯咯直笑，小手一直在空中挥来挥去。`,
    };
  }
  const spoken = customNote?.trim();
  const replyText =
    child.stage === 'infant'
      ? `${child.name}听到你对TA说的话，咿咿呀呀地抬起头冲你露出甜甜的笑。`
      : child.stage === 'toddler'
        ? `${child.name}认真点点头，奶声奶气地重复着你的话尾${spoken ? `：「${spoken.slice(0, 12)}……」` : '。'}`
        : `${child.name}听完立刻仰起脸回应你：「嗯！我记住啦，下次我们一起做这件事！」`;
  return {
    statusText: '认真听你说话后很开心',
    kaomoji: '(♡˙︶˙♡)',
    progressGain: 14,
    replyText,
  };
}

export function buildPregnancyReaction(
  familyState: IslandPairFamilyState,
  character: CharacterProfile,
  userName: string
): {
  reactionText: string;
  kaomoji: string;
} {
  const cleanUser = userName.trim() || '你';
  if (familyState.conceptionMode === 'adoption') {
    if (familyState.stage === 'prep' || familyState.stage === 'early') {
      return {
        reactionText: `${character.name}正仔细整理和${cleanUser}一起提交的收养申请表，嘴角忍不住扬起来`,
        kaomoji: '(✿◠‿◠)',
      };
    }
    if (familyState.stage === 'mid') {
      return {
        reactionText: `${character.name}已经开始挑婴儿床和小毯子，幻想家里多一个新成员的样子`,
        kaomoji: '(♡˙︶˙♡)',
      };
    }
    return {
      reactionText: `${character.name}拉着${cleanUser}把儿童房再检查了一遍，就等着接小家伙回小岛了`,
      kaomoji: '(*^▽^*)',
    };
  }

  const partyIsChar = familyState.pregnantParty === 'character';
  if (familyState.stage === 'prep' || familyState.stage === 'early') {
    return partyIsChar
      ? {
          reactionText: `清晨有点轻微孕吐和犯困，偏偏突然很想吃一口酸甜的果子 (${cleanUser}快拿来)`,
          kaomoji: '(｡•́︿•̀｡)',
        }
      : {
          reactionText: `早起就煮好温热安神的清茶，轻声叮嘱${cleanUser}今天要多休息、少吹凉风`,
          kaomoji: '(´▽｀*)',
        };
  }
  if (familyState.stage === 'mid') {
    return partyIsChar
      ? {
          reactionText: `刚刚好像感受到轻轻的一下胎动！忍不住拉起${cleanUser}的手覆在肚子上`,
          kaomoji: '(♡˙︶˙♡)',
        }
      : {
          reactionText: `蹲在${cleanUser}身边听着胎心笑出声，又开始记产检日子和爱吃的点心`,
          kaomoji: '(*^▽^*)',
        };
  }
  return partyIsChar
    ? {
        reactionText: `待产包已经和${cleanUser}一起收拾妥当，摸着越来越明显的肚子满心期待见面`,
        kaomoji: '(✿◠‿◠)',
      }
    : {
        reactionText: `把待产包和产检报告核对了好几遍，寸步不离地守着${cleanUser}`,
        kaomoji: '(ง •̀_•́)ง',
      };
}

export function buildIslandReturnNotes(params: {
  guestCharacters: CharacterProfile[];
  statesByChar: Record<string, IslandCharacterState>;
  familyByChar: Record<string, IslandPairFamilyState>;
  children: IslandChildProfile[];
  userName: string;
}): IslandReturnNote[] {
  const { guestCharacters, statesByChar, familyByChar, children, userName } = params;
  const notes: IslandReturnNote[] = [];
  const cleanUser = userName.trim() || '你';

  for (const char of guestCharacters) {
    const state = statesByChar[char.id];
    const family = familyByChar[char.id];
    const charKids = children.filter((c) => c.parentCharacterId === char.id);
    const locationLabel = state ? getCharacterLocationLabel(state) : '小岛上';

    if (family && (family.contraceptionStatus === 'pregnant' || family.contraceptionStatus === 'adopting')) {
      const reaction = buildPregnancyReaction(family, char, cleanUser);
      notes.push({
        characterId: char.id,
        characterName: char.name,
        avatar: char.avatar,
        locationLabel,
        noteText: `${reaction.reactionText}。`,
        kaomoji: reaction.kaomoji,
        tag:
          family.conceptionMode === 'bg_pregnancy'
            ? getPregnancyStageLabel(family.stage, 'bg_pregnancy')
            : getPregnancyStageLabel(family.stage, 'adoption'),
      });
      continue;
    }

    if (charKids.length > 0) {
      const kidNames = charKids.map((k) => k.name).join('和');
      const leadKid = charKids[0];
      notes.push({
        characterId: char.id,
        characterName: char.name,
        avatar: char.avatar,
        locationLabel,
        noteText: `你离开的时候，我正陪着${kidNames}待在一起，TA刚刚还在「${leadKid.statusText}」，一直念着等你回岛呢。`,
        kaomoji: leadKid.kaomoji || '(✿◠‿◠)',
        tag: `育儿日常 · ${charKids.length} 个宝宝`,
      });
      continue;
    }

    notes.push({
      characterId: char.id,
      characterName: char.name,
      avatar: char.avatar,
      locationLabel,
      noteText: state
        ? `你不在小岛上的这段时间，我在「${locationLabel}」${state.statusText}，吹着海风等你回来。`
        : `今天也在小岛上等你回来一起逛逛。`,
      kaomoji: state?.kaomoji || '(｡･ω･｡)',
      tag: '留守纸条',
    });
  }

  return notes;
}

export function buildFamilyPromptSection(
  familyState: IslandPairFamilyState | null | undefined,
  pairChildren: IslandChildProfile[]
): string {
  const lines: string[] = [];
  if (familyState) {
    if (familyState.contraceptionStatus === 'contraception') {
      lines.push('【婚育与避孕状态】当前处于「安全避孕模式」，双方暂无备孕或生育计划。');
    } else if (familyState.contraceptionStatus === 'trying') {
      lines.push(
        familyState.conceptionMode === 'bg_pregnancy'
          ? '【婚育与备孕状态】双方已手动开启「备孕模式（BG 生理孕育）」，彼此默契期待新生命到来。'
          : '【婚育与备孕状态】双方已开启「收养意向」，正在温柔筹备迎接新成员。'
      );
    } else if (familyState.contraceptionStatus === 'pregnant') {
      const carrier = familyState.pregnantParty === 'user' ? '{{user}}' : '{{char}}';
      lines.push(
        `【当前孕期状态】${carrier}正处于「${getPregnancyStageLabel(
          familyState.stage,
          'bg_pregnancy'
        )}」（已完成产检 ${familyState.checkupCount} 次，当前进度 ${Math.round(
          familyState.stageProgress
        )}%）。请在互动和描写中自然照应孕期体征、情绪反应与贴心照料。`
      );
    } else if (familyState.contraceptionStatus === 'adopting') {
      lines.push(
        `【当前收养进展】双方正处于「${getPregnancyStageLabel(
          familyState.stage,
          'adoption'
        )}」（筹备互动 ${familyState.checkupCount} 次，当前进度 ${Math.round(
          familyState.stageProgress
        )}%）。`
      );
    }
  }

  if (pairChildren.length > 0) {
    const descList = pairChildren.map(
      (c) =>
        `${c.name}（${c.gender}，${getChildStageLabel(c.stage)}，当前状态：${c.statusText}）`
    );
    lines.push(`【共同养育的子女（${pairChildren.length}/2）】${descList.join('；')}。`);
  }

  return lines.join('\n');
}
