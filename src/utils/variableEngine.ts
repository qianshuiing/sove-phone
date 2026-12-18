import type {
  CharacterVariableDefinition,
  CharacterVariableType,
  CharacterVariableValue,
  VariableChangeRecord,
} from '../types/models';
import { parseStatusBarFromText, type ParsedStatusBar } from './mufyStatusEngine';

export interface VariablePresetDefinition {
  id: string;
  name: string;
  summary: string;
  variables: Omit<CharacterVariableDefinition, 'id'>[];
}

export const VARIABLE_PRESETS: VariablePresetDefinition[] = [
  {
    id: 'mufy_standard',
    name: 'Mufy 状态栏',
    summary: '好感度 · 信任度 · 心情 · 地点 · 衣着，锁死顶部状态栏不漂移',
    variables: [
      {
        key: 'affection',
        label: '好感度',
        type: 'number',
        defaultValue: 30,
        min: 0,
        max: 100,
        maxStep: 5,
        unit: '%',
        locked: false,
        showInStatusBar: true,
        ruleHint: '日常互动每次变化 ±1~3，重大告白或背叛最多 ±5',
        order: 0,
      },
      {
        key: 'trust',
        label: '信任度',
        type: 'number',
        defaultValue: 40,
        min: 0,
        max: 100,
        maxStep: 6,
        unit: '%',
        locked: false,
        showInStatusBar: false,
        ruleHint: '随坦诚沟通或隐瞒欺骗逐步变化',
        order: 1,
      },
      {
        key: 'mood',
        label: '当前心情',
        type: 'string',
        defaultValue: '平静',
        locked: false,
        showInStatusBar: true,
        ruleHint: '用2~6个字概括角色此刻真实情绪',
        order: 2,
      },
      {
        key: 'location',
        label: '当前地点',
        type: 'string',
        defaultValue: '客厅',
        locked: false,
        showInStatusBar: true,
        ruleHint: '角色明确移动位置时才更新',
        order: 3,
      },
      {
        key: 'outfit',
        label: '当前衣着',
        type: 'string',
        defaultValue: '日常常服',
        locked: false,
        showInStatusBar: true,
        ruleHint: '未换装时保持不变',
        order: 4,
      },
    ],
  },
  {
    id: 'romance_slowburn',
    name: '恋爱慢热',
    summary: '好感度 · 戒备心 · 关系阶段 · 心动次数，防止一回合秒满好感',
    variables: [
      {
        key: 'affection',
        label: '好感度',
        type: 'number',
        defaultValue: 20,
        min: 0,
        max: 100,
        maxStep: 4,
        unit: '%',
        locked: false,
        showInStatusBar: true,
        ruleHint: '慢热推进，单回合严格不超过 ±4',
        order: 0,
      },
      {
        key: 'guard',
        label: '戒备心',
        type: 'number',
        defaultValue: 65,
        min: 0,
        max: 100,
        maxStep: 8,
        unit: '%',
        locked: false,
        showInStatusBar: true,
        ruleHint: '安全感上升时下降，被试探或冒犯时回升',
        order: 1,
      },
      {
        key: 'stage',
        label: '关系阶段',
        type: 'string',
        defaultValue: '试探拉扯',
        locked: false,
        showInStatusBar: true,
        ruleHint: '例如：陌生疏离 / 试探拉扯 / 暧昧升温 / 确认心意',
        order: 2,
      },
      {
        key: 'heartbeat_count',
        label: '心动次数',
        type: 'number',
        defaultValue: 0,
        min: 0,
        max: 999,
        maxStep: 1,
        unit: '次',
        locked: false,
        showInStatusBar: false,
        ruleHint: '出现明显心动瞬间时 +1',
        order: 3,
      },
    ],
  },
  {
    id: 'rpg_adventure',
    name: 'RPG 数值',
    summary: 'HP · MP · 金币 · 体力 · 警戒度，战斗与交易数值守恒',
    variables: [
      {
        key: 'hp',
        label: '生命值 HP',
        type: 'number',
        defaultValue: 100,
        min: 0,
        max: 100,
        maxStep: 30,
        locked: false,
        showInStatusBar: true,
        ruleHint: '受伤扣除、治疗恢复，禁止无理由直接回满',
        order: 0,
      },
      {
        key: 'mp',
        label: '魔力值 MP',
        type: 'number',
        defaultValue: 60,
        min: 0,
        max: 100,
        maxStep: 25,
        locked: false,
        showInStatusBar: true,
        ruleHint: '施法或使用技能按消耗扣除',
        order: 1,
      },
      {
        key: 'gold',
        label: '金币',
        type: 'number',
        defaultValue: 150,
        min: 0,
        max: 999999,
        maxStep: 500,
        unit: 'G',
        locked: false,
        showInStatusBar: true,
        ruleHint: '严格按消费或报酬加减',
        order: 2,
      },
      {
        key: 'stamina',
        label: '体力',
        type: 'number',
        defaultValue: 80,
        min: 0,
        max: 100,
        maxStep: 20,
        locked: false,
        showInStatusBar: false,
        order: 3,
      },
      {
        key: 'alert',
        label: '警戒度',
        type: 'number',
        defaultValue: 10,
        min: 0,
        max: 100,
        maxStep: 15,
        unit: '%',
        locked: false,
        showInStatusBar: false,
        order: 4,
      },
    ],
  },
  {
    id: 'horror_sanity',
    name: '怪谈悬疑',
    summary: '理智 SAN · 污染度 · 线索数 · 安全区状态，悬疑推演严谨不乱跳',
    variables: [
      {
        key: 'san',
        label: '理智值 SAN',
        type: 'number',
        defaultValue: 85,
        min: 0,
        max: 100,
        maxStep: 12,
        locked: false,
        showInStatusBar: true,
        ruleHint: '目睹异常或触发规则忌讳时下降',
        order: 0,
      },
      {
        key: 'corruption',
        label: '污染度',
        type: 'number',
        defaultValue: 5,
        min: 0,
        max: 100,
        maxStep: 10,
        unit: '%',
        locked: false,
        showInStatusBar: true,
        ruleHint: '接近源头或违反守则时升高',
        order: 1,
      },
      {
        key: 'clues',
        label: '关键线索',
        type: 'number',
        defaultValue: 0,
        min: 0,
        max: 99,
        maxStep: 2,
        unit: '条',
        locked: false,
        showInStatusBar: true,
        ruleHint: '发现实证线索时累加，不可凭空减少',
        order: 2,
      },
      {
        key: 'safe_zone',
        label: '身处安全区',
        type: 'boolean',
        defaultValue: true,
        locked: false,
        showInStatusBar: true,
        ruleHint: '进入危险域置为 false，回到安全屋置为 true',
        order: 3,
      },
    ],
  },
];

export function createPresetVariables(presetId: string): CharacterVariableDefinition[] {
  const preset = VARIABLE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return [];
  const seed = Date.now().toString(36);
  return preset.variables.map((item, idx) => ({
    ...item,
    id: `var_${presetId}_${seed}_${idx}`,
    order: idx,
  }));
}

export function normalizeVariableKey(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\w\u4e00-\u9fa5-]/g, '');
  return cleaned || 'var_item';
}

export function clampNumber(value: number, min?: number, max?: number): number {
  let next = value;
  if (typeof min === 'number' && Number.isFinite(min)) {
    next = Math.max(min, next);
  }
  if (typeof max === 'number' && Number.isFinite(max)) {
    next = Math.min(max, next);
  }
  return Math.round(next * 1000) / 1000;
}

export function parseLooseNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'boolean') {
    return raw ? 1 : 0;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    // Handle "45/100" -> 45, "45%" -> 45, "+5" -> 5
    const slash = trimmed.match(/^([+-]?\d+(?:\.\d+)?)\s*\//);
    if (slash) {
      const n = Number(slash[1]);
      return Number.isFinite(n) ? n : null;
    }
    const numMatch = trimmed.match(/[+-]?\d+(?:\.\d+)?/);
    if (numMatch) {
      const n = Number(numMatch[0]);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

export function parseLooseBoolean(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw === 'string') {
    const v = raw.trim().toLowerCase();
    if (['true', '1', 'yes', 'on', '是', '真', '开启', '安全'].includes(v)) return true;
    if (['false', '0', 'no', 'off', '否', '假', '关闭', '危险'].includes(v)) return false;
  }
  return null;
}

export function coerceVariableValue(
  type: CharacterVariableType,
  raw: unknown,
  fallback: CharacterVariableValue,
  min?: number,
  max?: number
): CharacterVariableValue {
  if (type === 'number') {
    const num = parseLooseNumber(raw);
    if (num !== null) return clampNumber(num, min, max);
    const fbNum = parseLooseNumber(fallback) ?? 0;
    return clampNumber(fbNum, min, max);
  }
  if (type === 'boolean') {
    const boolVal = parseLooseBoolean(raw);
    if (boolVal !== null) return boolVal;
    return typeof fallback === 'boolean' ? fallback : false;
  }
  if (raw === undefined || raw === null) {
    return String(fallback ?? '');
  }
  return String(raw).trim();
}

export function normalizeVariableDefinitions(raw: unknown): CharacterVariableDefinition[] {
  if (!Array.isArray(raw)) return [];
  const seenKeys = new Set<string>();
  const out: CharacterVariableDefinition[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const baseKey = normalizeVariableKey(String(obj.key ?? obj.name ?? obj.label ?? `var_${idx + 1}`));
    let uniqueKey = baseKey;
    let suffix = 2;
    while (seenKeys.has(uniqueKey.toLowerCase())) {
      uniqueKey = `${baseKey}_${suffix}`;
      suffix += 1;
    }
    seenKeys.add(uniqueKey.toLowerCase());

    const rawType = String(obj.type ?? 'number');
    const type: CharacterVariableType =
      rawType === 'string' || rawType === 'boolean' ? rawType : 'number';
    const min =
      typeof obj.min === 'number' && Number.isFinite(obj.min)
        ? obj.min
        : undefined;
    const max =
      typeof obj.max === 'number' && Number.isFinite(obj.max)
        ? obj.max
        : undefined;
    const maxStep =
      typeof obj.maxStep === 'number' && Number.isFinite(obj.maxStep) && obj.maxStep > 0
        ? obj.maxStep
        : undefined;
    const defaultValue = coerceVariableValue(
      type,
      obj.defaultValue,
      type === 'number' ? 0 : type === 'boolean' ? false : '',
      min,
      max
    );

    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `var_${idx}_${uniqueKey}`,
      key: uniqueKey,
      label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : uniqueKey,
      type,
      defaultValue,
      min,
      max,
      maxStep,
      unit: typeof obj.unit === 'string' ? obj.unit.trim() : '',
      locked: Boolean(obj.locked),
      showInStatusBar: obj.showInStatusBar !== false,
      ruleHint: typeof obj.ruleHint === 'string' ? obj.ruleHint.trim() : '',
      order: typeof obj.order === 'number' && Number.isFinite(obj.order) ? obj.order : idx,
    });
  });

  return out.sort((a, b) => a.order - b.order);
}

export function resolveVariableValues(
  defs: CharacterVariableDefinition[],
  storedValues?: Record<string, CharacterVariableValue> | null
): Record<string, CharacterVariableValue> {
  const result: Record<string, CharacterVariableValue> = {};
  for (const def of defs) {
    const raw = storedValues && def.key in storedValues ? storedValues[def.key] : def.defaultValue;
    result[def.key] = coerceVariableValue(def.type, raw, def.defaultValue, def.min, def.max);
  }
  return result;
}

export function formatVarValue(
  def: Pick<CharacterVariableDefinition, 'type' | 'unit'>,
  val: CharacterVariableValue | undefined
): string {
  if (val === undefined || val === null) return '';
  if (def.type === 'boolean') {
    return val ? '是' : '否';
  }
  if (def.type === 'number') {
    const unit = def.unit ? def.unit : '';
    return `${val}${unit}`;
  }
  return String(val);
}

export function buildVariablePromptSection(
  defs: CharacterVariableDefinition[],
  values: Record<string, CharacterVariableValue>
): string {
  if (!defs || defs.length === 0) return '';
  const resolved = resolveVariableValues(defs, values);
  const lines: string[] = [
    '【权威实时变量状态与防跑偏约束（必须严格遵守）】',
    '以下为系统实时维护的角色真实状态数值，禁止与下文最新剧情事实相冲突或擅自重置：',
  ];

  for (const def of defs) {
    const cur = resolved[def.key];
    const parts: string[] = [];
    if (def.type === 'number') {
      if (typeof def.min === 'number' || typeof def.max === 'number') {
        parts.push(`范围 ${def.min ?? '-∞'}~${def.max ?? '+∞'}`);
      }
      if (typeof def.maxStep === 'number' && def.maxStep > 0) {
        parts.push(`单轮最大变化 ±${def.maxStep}`);
      }
    } else if (def.type === 'boolean') {
      parts.push('布尔 true/false');
    }
    if (def.locked) {
      parts.push('已锁定·严禁修改');
    }
    if (def.ruleHint) {
      parts.push(`规则：${def.ruleHint}`);
    }
    const meta = parts.length > 0 ? `（${parts.join('；')}）` : '';
    lines.push(`- ${def.key} [${def.label}] = ${JSON.stringify(cur)}${def.unit ? ` ${def.unit}` : ''} ${meta}`.trim());
  }

  lines.push(
    '',
    '【变量更新输出协议】',
    '请在每次回复的最末尾（若同时输出 <StatusBar>，请放在 </StatusBar> 之后，切勿包裹在反引号代码块中），附带一个 <VarUpdate> JSON 对象，仅填写本轮剧情真实发生变化的字段（数字可写相对增减如 "+3"、"-2" 或明确目标数值；无变化则可省略或输出 <VarUpdate>{}</VarUpdate>）：',
    '<VarUpdate>{"affection": "+2", "mood": "柔和微甜"}</VarUpdate>',
    '如果输出 <StatusBar>，其中涉及上述变量的数值与状态必须与更新后的权威值完全一致。'
  );

  return lines.join('\n');
}

export function stripVarUpdateBlocks(text: string): string {
  if (!text) return '';
  let cleaned = text.replace(
    /```[a-zA-Z0-9_-]*\s*<VarUpdate\b[^>]*>[\s\S]*?<\/VarUpdate>\s*```/gi,
    ''
  );
  cleaned = cleaned.replace(/<VarUpdate\b[^>]*>[\s\S]*?<\/VarUpdate>/gi, '');
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

export interface ParsedVariableOperation {
  key: string;
  mode: 'set' | 'delta';
  rawValue: CharacterVariableValue;
  deltaNumber?: number;
  source: 'varupdate' | 'statusbar' | 'manual';
}

function findMatchingDef(
  defs: CharacterVariableDefinition[],
  rawKey: string
): CharacterVariableDefinition | undefined {
  const k = rawKey.trim().toLowerCase();
  if (!k) return undefined;
  // 1. Exact key match
  const exact = defs.find((d) => d.key.toLowerCase() === k);
  if (exact) return exact;
  // 2. Label match
  const byLabel = defs.find((d) => d.label.trim().toLowerCase() === k);
  if (byLabel) return byLabel;
  // 3. Semantic aliases
  if (k === 'affection' || k === 'favor' || k.includes('好感')) {
    return defs.find((d) => d.key.toLowerCase() === 'affection' || d.label.includes('好感'));
  }
  if (k === 'mood' || k === 'emotion' || k.includes('心情') || k.includes('情绪')) {
    return defs.find((d) => d.key.toLowerCase() === 'mood' || d.label.includes('心情') || d.label.includes('情绪'));
  }
  if (k === 'location' || k === 'place' || k.includes('地点') || k.includes('位置')) {
    return defs.find((d) => d.key.toLowerCase() === 'location' || d.label.includes('地点') || d.label.includes('位置'));
  }
  if (k === 'outfit' || k === 'clothes' || k.includes('衣着') || k.includes('穿搭') || k.includes('服装')) {
    return defs.find((d) => d.key.toLowerCase() === 'outfit' || d.label.includes('衣着') || d.label.includes('服装'));
  }
  return undefined;
}

function parseJsonObjectLenient(inner: string): Record<string, unknown> | null {
  const trimmed = inner.trim();
  if (!trimmed) return null;
  const braceMatch = trimmed.match(/\{[\s\S]*\}/);
  const candidate = (braceMatch ? braceMatch[0] : trimmed)
    .replace(/,\s*([}\]])/g, '$1')
    .trim();
  if (!candidate.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to KV line parser
  }
  return null;
}

function parseEntryToOperation(
  def: CharacterVariableDefinition,
  rawVal: unknown,
  source: 'varupdate' | 'statusbar'
): ParsedVariableOperation | null {
  if (rawVal === undefined || rawVal === null) return null;

  if (def.type === 'number') {
    if (typeof rawVal === 'string') {
      const trimmed = rawVal.trim();
      const deltaMatch = trimmed.match(/^([+-])\s*(\d+(?:\.\d+)?)\s*%?$/);
      if (deltaMatch) {
        const sign = deltaMatch[1] === '-' ? -1 : 1;
        const mag = Number(deltaMatch[2]);
        if (Number.isFinite(mag)) {
          return {
            key: def.key,
            mode: 'delta',
            rawValue: sign * mag,
            deltaNumber: sign * mag,
            source,
          };
        }
      }
    }
    const abs = parseLooseNumber(rawVal);
    if (abs === null) return null;
    return {
      key: def.key,
      mode: 'set',
      rawValue: abs,
      source,
    };
  }

  if (def.type === 'boolean') {
    const b = parseLooseBoolean(rawVal);
    if (b === null) return null;
    return {
      key: def.key,
      mode: 'set',
      rawValue: b,
      source,
    };
  }

  const str = String(rawVal).trim();
  if (!str) return null;
  return {
    key: def.key,
    mode: 'set',
    rawValue: str,
    source,
  };
}

export function parseVariableUpdatesFromReply(
  rawReply: string,
  defs: CharacterVariableDefinition[],
  allowStatusBarFallback = true
): ParsedVariableOperation[] {
  if (!rawReply || !defs || defs.length === 0) return [];
  const opsByKey = new Map<string, ParsedVariableOperation>();

  // 1. Parse all <VarUpdate>...</VarUpdate> blocks
  const blocks = Array.from(rawReply.matchAll(/<VarUpdate\b[^>]*>([\s\S]*?)<\/VarUpdate>/gi));
  for (const match of blocks) {
    const inner = (match[1] ?? '').trim();
    if (!inner) continue;

    const jsonObj = parseJsonObjectLenient(inner);
    if (jsonObj) {
      for (const [k, v] of Object.entries(jsonObj)) {
        const def = findMatchingDef(defs, k);
        if (!def) continue;
        const op = parseEntryToOperation(def, v, 'varupdate');
        if (op) opsByKey.set(def.key, op);
      }
      continue;
    }

    // Fallback: line-by-line key: value or key = value
    for (const rawLine of inner.split(/\r?\n/)) {
      const line = rawLine.trim().replace(/^[-*]\s*/, '');
      if (!line) continue;
      const kv = line.match(/^([a-zA-Z0-9_\u4e00-\u9fa5-]+)\s*[：:=]\s*(.+)$/);
      if (!kv) continue;
      const def = findMatchingDef(defs, kv[1]);
      if (!def) continue;
      const valClean = kv[2].trim().replace(/^["']|["']$/g, '').replace(/,$/, '');
      const op = parseEntryToOperation(def, valClean, 'varupdate');
      if (op) opsByKey.set(def.key, op);
    }
  }

  // 2. Fallback: extract matching fields from <StatusBar> if not already covered by <VarUpdate>
  if (allowStatusBarFallback) {
    const statusBar = parseStatusBarFromText(rawReply);
    if (statusBar) {
      const statusCandidates: Array<[string, unknown]> = [];
      if (typeof statusBar.affectionPercent === 'number') {
        statusCandidates.push(['affection', statusBar.affectionPercent]);
      }
      if (statusBar.mood) statusCandidates.push(['mood', statusBar.mood]);
      if (statusBar.location) statusCandidates.push(['location', statusBar.location]);
      if (statusBar.outfit) statusCandidates.push(['outfit', statusBar.outfit]);
      for (const field of statusBar.fields) {
        statusCandidates.push([field.label, field.value]);
      }

      for (const [rawKey, rawVal] of statusCandidates) {
        const def = findMatchingDef(defs, rawKey);
        if (!def || opsByKey.has(def.key)) continue;
        const op = parseEntryToOperation(def, rawVal, 'statusbar');
        if (op) opsByKey.set(def.key, op);
      }
    }
  }

  return Array.from(opsByKey.values());
}

export function applyParsedVariableUpdates(
  defs: CharacterVariableDefinition[],
  currentValues: Record<string, CharacterVariableValue>,
  operations: ParsedVariableOperation[]
): {
  nextValues: Record<string, CharacterVariableValue>;
  changes: VariableChangeRecord[];
} {
  const nextValues = resolveVariableValues(defs, currentValues);
  const changes: VariableChangeRecord[] = [];
  if (!operations || operations.length === 0) {
    return { nextValues, changes };
  }

  const defByKey = new Map(defs.map((d) => [d.key, d]));

  for (const op of operations) {
    const def = defByKey.get(op.key);
    if (!def) continue;
    const oldVal = nextValues[def.key];

    if (def.type === 'number') {
      const oldNum = typeof oldVal === 'number' ? oldVal : parseLooseNumber(oldVal) ?? 0;
      let targetNum =
        op.mode === 'delta'
          ? oldNum + (op.deltaNumber ?? 0)
          : parseLooseNumber(op.rawValue) ?? oldNum;

      if (def.locked) {
        if (Math.abs(targetNum - oldNum) > 1e-6) {
          changes.push({
            key: def.key,
            label: def.label,
            oldValue: oldNum,
            newValue: oldNum,
            delta: 0,
            blockedByLock: true,
            reason: '变量已锁定，已拦截 AI 改动',
          });
        }
        continue;
      }

      let clamped = false;
      const rawDelta = targetNum - oldNum;
      if (
        op.source !== 'manual' &&
        typeof def.maxStep === 'number' &&
        def.maxStep > 0 &&
        Math.abs(rawDelta) > def.maxStep
      ) {
        const cappedDelta = rawDelta > 0 ? def.maxStep : -def.maxStep;
        targetNum = oldNum + cappedDelta;
        clamped = true;
      }

      const boundedNum = clampNumber(targetNum, def.min, def.max);
      if (Math.abs(boundedNum - targetNum) > 1e-6) {
        clamped = true;
      }

      if (Math.abs(boundedNum - oldNum) > 1e-6) {
        nextValues[def.key] = boundedNum;
        changes.push({
          key: def.key,
          label: def.label,
          oldValue: oldNum,
          newValue: boundedNum,
          delta: Math.round((boundedNum - oldNum) * 1000) / 1000,
          clamped: clamped || undefined,
          reason: clamped ? '已按单轮上限/范围自动限幅' : undefined,
        });
      }
      continue;
    }

    if (def.type === 'boolean') {
      const nextBool = Boolean(op.rawValue);
      if (nextBool === Boolean(oldVal)) continue;
      if (def.locked) {
        changes.push({
          key: def.key,
          label: def.label,
          oldValue: Boolean(oldVal),
          newValue: Boolean(oldVal),
          blockedByLock: true,
          reason: '变量已锁定，已拦截 AI 改动',
        });
        continue;
      }
      nextValues[def.key] = nextBool;
      changes.push({
        key: def.key,
        label: def.label,
        oldValue: Boolean(oldVal),
        newValue: nextBool,
      });
      continue;
    }

    const nextStr = String(op.rawValue).trim();
    if (!nextStr || nextStr === String(oldVal ?? '')) continue;
    if (def.locked) {
      changes.push({
        key: def.key,
        label: def.label,
        oldValue: String(oldVal ?? ''),
        newValue: String(oldVal ?? ''),
        blockedByLock: true,
        reason: '变量已锁定，已拦截 AI 改动',
      });
      continue;
    }
    nextValues[def.key] = nextStr;
    changes.push({
      key: def.key,
      label: def.label,
      oldValue: String(oldVal ?? ''),
      newValue: nextStr,
    });
  }

  return { nextValues, changes };
}

export function reconcileStatusBarWithVariables(
  parsedStatusBar: ParsedStatusBar | null,
  defs: CharacterVariableDefinition[],
  values: Record<string, CharacterVariableValue>
): ParsedStatusBar | null {
  if (!defs || defs.length === 0) return parsedStatusBar;
  const visibleDefs = defs.filter((d) => d.showInStatusBar !== false);
  if (visibleDefs.length === 0 && !parsedStatusBar) return null;

  const resolved = resolveVariableValues(defs, values);
  const next: ParsedStatusBar = parsedStatusBar
    ? {
        ...parsedStatusBar,
        fields: [...parsedStatusBar.fields],
      }
    : {
        fields: [],
        rawBlock: '',
      };

  for (const def of visibleDefs) {
    const val = resolved[def.key];
    const k = def.key.toLowerCase();
    const label = def.label;
    const formatted = formatVarValue(def, val);

    if (k === 'affection' || label.includes('好感')) {
      if (typeof val === 'number') {
        next.affectionPercent = clampNumber(val, 0, 100);
        // Preserve descriptive note in affection if model wrote one, but enforce authoritative number
        const notePart = next.affection
          ?.replace(/^\s*\d+(?:\.\d+)?\s*%?(?:\s*\/\s*100)?\s*[·|｜,\s-]*/, '')
          .trim();
        next.affection = notePart ? `${next.affectionPercent}% · ${notePart}` : `${next.affectionPercent}%`;
      } else {
        next.affection = formatted;
      }
      continue;
    }
    if (k === 'mood' || label.includes('心情') || label.includes('情绪')) {
      next.mood = formatted;
      continue;
    }
    if (k === 'location' || label.includes('地点') || label.includes('位置')) {
      next.location = formatted;
      continue;
    }
    if (k === 'outfit' || label.includes('衣着') || label.includes('穿搭') || label.includes('服装')) {
      next.outfit = formatted;
      continue;
    }

    const existingIdx = next.fields.findIndex(
      (f) => f.label === def.label || f.label.toLowerCase() === k
    );
    if (existingIdx >= 0) {
      next.fields[existingIdx] = { label: def.label, value: formatted };
    } else {
      next.fields.push({ label: def.label, value: formatted });
    }
  }

  return next;
}
