import type {
  CharacterBehaviorOverride,
  IslandBehaviorActionItem,
  IslandBehaviorPolicy,
  IslandBehaviorTier,
} from '../types/models';

export const DEFAULT_BEHAVIOR_PRESET_ACTIONS: ReadonlyArray<IslandBehaviorActionItem> = [
  {
    id: 'act_preset_walk_hand',
    label: '牵手并肩散步',
    note: '日常陪伴：在小岛小径或海边并肩慢走，保持温和自然的肢体靠近。',
    tier: 'daily',
    enabled: true,
    kaomoji: '(｡･ω･｡)',
    isPreset: true,
  },
  {
    id: 'act_preset_fix_hair',
    label: '整理衣领与碎发',
    note: '细心照料：顺手帮对方拂去肩头落叶，或整理被海风吹乱的碎发。',
    tier: 'daily',
    enabled: true,
    kaomoji: '(✿◠‿◠)',
    isPreset: true,
  },
  {
    id: 'act_preset_lean_shoulder',
    label: '依偎靠肩小憩',
    note: '柔和依赖：坐在长椅、客厅沙发或露台藤椅上自然靠肩休息。',
    tier: 'daily',
    enabled: true,
    kaomoji: '(˘ω˘)',
    isPreset: true,
  },
  {
    id: 'act_preset_goodnight_pat',
    label: '轻拍安抚互道晚安',
    note: '睡前关怀：夜深或休息时轻拍后背、叮嘱盖好被子并互道晚安。',
    tier: 'daily',
    enabled: true,
    kaomoji: '(´▽｀*)',
    isPreset: true,
  },
  {
    id: 'act_preset_cheek_kiss',
    label: '额头与脸颊轻吻',
    note: '恋爱亲昵：在氛围柔和时轻吻额头或脸颊，表达明确的好感与宠溺。',
    tier: 'romance',
    enabled: false,
    kaomoji: '(♡˙︶˙♡)',
    isPreset: true,
  },
  {
    id: 'act_preset_tight_hug',
    label: '十指紧扣贴近相拥',
    note: '恋人拥抱：长时间贴近怀抱并轻抚后背，诉说思念、依赖与偏爱。',
    tier: 'romance',
    enabled: false,
    kaomoji: '(*≧ω≦)',
    isPreset: true,
  },
  {
    id: 'act_preset_whisper_love',
    label: '耳畔低语撒娇情话',
    note: '暧昧撩拨：靠在耳边压低声音说专属情话、轻咬耳垂或温柔撒娇。',
    tier: 'romance',
    enabled: false,
    kaomoji: '(*/ω＼*)',
    isPreset: true,
  },
  {
    id: 'act_preset_bath_care',
    label: '共浴护理与吹发涂抹',
    note: '居家亲密：在别墅洗浴房或主卧一起泡澡、裹浴巾吹发及贴身护理。',
    tier: 'romance',
    enabled: false,
    kaomoji: '(´,,•ω•,,)',
    isPreset: true,
  },
  {
    id: 'act_preset_deep_kiss',
    label: '热烈深吻与贴合拥吻',
    note: '20+ 成人亲密：在双方自愿氛围下进行深情热吻、喘息与近距离贴合。',
    tier: 'nsfw',
    enabled: false,
    kaomoji: '(*/▽＼*)',
    isPreset: true,
  },
  {
    id: 'act_preset_bedroom_intimate',
    label: '私密卧房亲密缠绵',
    note: '20+ 成人互动：在主卧/次卧等私密空间展开成年人恋爱向的亲密欢好互动。',
    tier: 'nsfw',
    enabled: false,
    kaomoji: '(⁄ ⁄•⁄ω⁄•⁄ ⁄)',
    isPreset: true,
  },
  {
    id: 'act_preset_caress_tease',
    label: '贴身爱抚与感官挑逗',
    note: '20+ 成人情调：包含敏感部位轻抚、解衣拥吻及细腻的成年向感官回应。',
    tier: 'nsfw',
    enabled: false,
    kaomoji: '(*/ω＼*)',
    isPreset: true,
  },
  {
    id: 'act_preset_roleplay_dress',
    label: '情调换装与私密约会',
    note: '20+ 成人情趣：在私密室内搭配睡衣/情调装扮调情并引导后续亲密发展。',
    tier: 'nsfw',
    enabled: false,
    kaomoji: '(♡´艸`)',
    isPreset: true,
  },
];

export function cloneDefaultPresetActions(): IslandBehaviorActionItem[] {
  return DEFAULT_BEHAVIOR_PRESET_ACTIONS.map((item) => ({ ...item }));
}

export function createDefaultGlobalBehaviorPolicy(): IslandBehaviorPolicy {
  return {
    adultConfirmed20Plus: false,
    allowRomance: false,
    allowNsfw: false,
    strictWhitelist: true,
    actions: cloneDefaultPresetActions(),
    updatedAt: Date.now(),
  };
}

export function normalizeBehaviorPolicy(
  raw?: Partial<IslandBehaviorPolicy> | null
): IslandBehaviorPolicy {
  const adultConfirmed20Plus = Boolean(raw?.adultConfirmed20Plus);
  const allowRomance = adultConfirmed20Plus ? Boolean(raw?.allowRomance) : false;
  const allowNsfw = adultConfirmed20Plus ? Boolean(raw?.allowNsfw) : false;
  const strictWhitelist =
    typeof raw?.strictWhitelist === 'boolean' ? raw.strictWhitelist : true;

  const actionsRaw = Array.isArray(raw?.actions)
    ? (raw.actions as Array<Partial<IslandBehaviorActionItem> | null | undefined>)
    : null;
  const actions: IslandBehaviorActionItem[] = actionsRaw
    ? actionsRaw
        .filter((item): item is Partial<IslandBehaviorActionItem> => Boolean(item && item.label))
        .map((item, idx) => {
          const tier: IslandBehaviorTier =
            item.tier === 'nsfw'
              ? 'nsfw'
              : item.tier === 'romance'
              ? 'romance'
              : 'daily';
          return {
            id: typeof item.id === 'string' && item.id ? item.id : `act_${Date.now()}_${idx}`,
            label: String(item.label).trim().slice(0, 32),
            note: String(item.note ?? '').trim().slice(0, 140),
            tier,
            enabled: Boolean(item.enabled),
            kaomoji: typeof item.kaomoji === 'string' ? item.kaomoji.trim().slice(0, 20) : '',
            isPreset: Boolean(item.isPreset),
          };
        })
    : cloneDefaultPresetActions();

  return {
    adultConfirmed20Plus,
    allowRomance,
    allowNsfw,
    strictWhitelist,
    actions,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function normalizeCharacterBehaviorOverride(
  raw?: Partial<CharacterBehaviorOverride> | null
): CharacterBehaviorOverride {
  const base = normalizeBehaviorPolicy(raw);
  return {
    ...base,
    useGlobalDefault:
      typeof raw?.useGlobalDefault === 'boolean' ? raw.useGlobalDefault : true,
  };
}

export function isTierPermittedByPolicy(
  tier: IslandBehaviorTier,
  policy: IslandBehaviorPolicy
): boolean {
  if (tier === 'daily') return true;
  if (!policy.adultConfirmed20Plus) return false;
  if (tier === 'romance') return policy.allowRomance;
  return policy.allowNsfw;
}

export function isActionPermittedByPolicy(
  action: IslandBehaviorActionItem,
  policy: IslandBehaviorPolicy
): boolean {
  return action.enabled && isTierPermittedByPolicy(action.tier, policy);
}

export function getPermittedWhitelistActions(
  policy: IslandBehaviorPolicy
): IslandBehaviorActionItem[] {
  return policy.actions.filter((item) => isActionPermittedByPolicy(item, policy));
}

export function formatBehaviorTierLabel(tier: IslandBehaviorTier): string {
  if (tier === 'nsfw') return 'NSFW 私密';
  if (tier === 'romance') return '恋爱亲昵';
  return '日常互动';
}

export function buildBehaviorPolicyPromptSection(
  policy: IslandBehaviorPolicy,
  charName: string,
  userName: string
): string {
  const permitted = getPermittedWhitelistActions(policy);
  const blocked = policy.actions.filter(
    (a) => !isActionPermittedByPolicy(a, policy)
  );

  const lines: string[] = [
    `【20+ 恋爱模拟器 · 角色行为权限与动作白名单约束（必须严格遵守）】`,
    `- 适用对象：「${charName}」与「${userName}」在岛屿自由活动、线上聊天 APP 与线下剧情模式中的全部自主行为与描写尺度。`,
  ];

  if (!policy.adultConfirmed20Plus) {
    lines.push(
      `- 权限状态：当前「20+ 成年向及亲密权限」未开启（全年龄日常向）。严禁输出任何恋爱亲昵逾矩、露骨性描写、NSFW 或成人私密互动内容。`
    );
  } else {
    const allowedTiers = [
      '日常互动',
      policy.allowRomance ? '恋爱亲昵互动' : '',
      policy.allowNsfw ? '20+ 成人向 NSFW 私密互动（双方自愿前提下允许深入亲密描写）' : '',
    ]
      .filter(Boolean)
      .join('、');
    lines.push(`- 已解锁权限层级：${allowedTiers}。`);
    if (!policy.allowRomance) {
      lines.push(`- 限制说明：「恋爱亲昵互动」权限当前关闭，请保持克制友好的日常互动边界。`);
    }
    if (!policy.allowNsfw) {
      lines.push(`- 限制说明：「NSFW 成人私密互动」权限当前关闭，严禁露骨性描写与越界成人内容。`);
    }
  }

  if (permitted.length > 0) {
    lines.push(`- 允许执行/触发的动作白名单与说明：`);
    for (const act of permitted.slice(0, 18)) {
      lines.push(
        `  · [${formatBehaviorTierLabel(act.tier)}] ${act.label}${act.note ? `（说明：${act.note}）` : ''}`
      );
    }
  } else {
    lines.push(`- 当前白名单中暂无可触发的专属动作，请仅进行普通礼貌的日常谈话与基础生活起居。`);
  }

  if (policy.strictWhitelist) {
    lines.push(
      `- 严格白名单模式（已开启）：自主发起亲密或特殊互动时，只允许从上方已开启白名单动作与权限层级中选择，不得擅自做出未在白名单中授权的越界行为。`
    );
    if (blocked.length > 0) {
      lines.push(
        `- 禁止擅自触发的未授权动作：${blocked
          .slice(0, 12)
          .map((b) => b.label)
          .join('、')}。`
      );
    }
  }

  return lines.join('\n');
}
