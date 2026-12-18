import JSZip from 'jszip';
import type {
  CardAsset,
  CharacterBook,
  CharacterBookEntry,
  CharacterCard,
  CharacterProfile,
  CharacterVariableDefinition,
  SimulatorWorldData,
  StRegexScript,
  WorldBook,
  WorldBookEntry,
  WorldBookSelectiveLogic,
} from '../types/models';
import { normalizeVariableDefinitions } from './variableEngine';
import { createId } from '../composables/useAppStore';

export function createDefaultCharacterCard(
  spec: 'chara_card_v2' | 'chara_card_v3' = 'chara_card_v3'
): CharacterCard {
  return {
    spec,
    spec_version: spec === 'chara_card_v3' ? '3.0' : '2.0',
    data: {
      name: '',
      description: '',
      personality: '',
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
  };
}

function selectiveLogicToStNumber(logic?: WorldBookSelectiveLogic): number {
  if (logic === 'not_all') return 1;
  if (logic === 'not_any') return 2;
  if (logic === 'and_all') return 3;
  return 0;
}

function stSelectiveLogicFromRaw(raw: unknown): WorldBookSelectiveLogic {
  if (raw === 1 || raw === 'not_all') return 'not_all';
  if (raw === 2 || raw === 'not_any') return 'not_any';
  if (raw === 3 || raw === 'and_all') return 'and_all';
  return 'and_any';
}

function stRoleToWorldBookRole(raw: unknown): 'system' | 'user' | 'assistant' {
  if (raw === 1 || raw === 'user') return 'user';
  if (raw === 2 || raw === 'assistant') return 'assistant';
  return 'system';
}

function worldBookRoleToStNumber(role?: 'system' | 'user' | 'assistant'): number {
  if (role === 'user') return 1;
  if (role === 'assistant') return 2;
  return 0;
}

function worldBookEntryToCardEntry(entry: WorldBookEntry, index: number): CharacterBookEntry {
  return {
    id: index + 1,
    name: entry.title || `条目 ${index + 1}`,
    comment: entry.title || '',
    keys: [...entry.keys],
    secondary_keys: [...entry.secondaryKeys],
    selective: entry.triggerMode === 'selective',
    constant: entry.triggerMode === 'constant',
    enabled: entry.enabled,
    insertion_order: entry.order,
    case_sensitive: entry.caseSensitive,
    position: entry.position === 'after_char' ? 'after_char' : 'before_char',
    content: entry.content,
    extensions: {
      position_mode: entry.position,
      position: entry.position === 'at_depth' ? 4 : entry.position === 'after_char' ? 1 : 0,
      depth: entry.depth,
      role: worldBookRoleToStNumber(entry.role),
      selectiveLogic: selectiveLogicToStNumber(entry.selectiveLogic),
      match_whole_words: Boolean(entry.matchWholeWords),
      use_regex: Boolean(entry.useRegex),
    },
  };
}

function cardEntryToWorldBookEntry(entry: CharacterBookEntry, index: number): WorldBookEntry {
  const ext = (entry.extensions ?? {}) as Record<string, unknown>;
  const extPos = ext.position_mode;
  const rawPos = ext.position ?? entry.position;
  const position =
    extPos === 'at_depth' || rawPos === 4 || rawPos === 'at_depth'
      ? 'at_depth'
      : rawPos === 1 || rawPos === 'after_char'
        ? 'after_char'
        : 'before_char';

  return {
    id: createId('entry'),
    title: entry.name || entry.comment || `条目 ${index + 1}`,
    keys: Array.isArray(entry.keys) ? entry.keys.map(String) : [],
    secondaryKeys: Array.isArray(entry.secondary_keys)
      ? entry.secondary_keys.map(String)
      : [],
    triggerMode: entry.constant ? 'constant' : 'selective',
    position,
    depth: typeof ext.depth === 'number' ? ext.depth : 4,
    order: typeof entry.insertion_order === 'number' ? entry.insertion_order : 100,
    enabled: entry.enabled !== false,
    content: entry.content || '',
    role: stRoleToWorldBookRole(ext.role),
    selectiveLogic: stSelectiveLogicFromRaw(ext.selectiveLogic),
    caseSensitive: Boolean(entry.case_sensitive ?? ext.case_sensitive),
    matchWholeWords: Boolean(ext.match_whole_words),
    useRegex: Boolean(ext.use_regex),
  };
}

export function buildCharacterBookFromWorldBooks(books: WorldBook[]): CharacterBook | undefined {
  if (books.length === 0) return undefined;
  const entries: CharacterBookEntry[] = [];
  let scanDepth: number | undefined;
  let tokenBudget: number | undefined;
  let recursiveScanning = false;

  books.forEach((book) => {
    if (typeof book.scanDepth === 'number') {
      scanDepth = Math.max(scanDepth ?? 0, book.scanDepth);
    }
    if (typeof book.tokenBudget === 'number') {
      tokenBudget = Math.max(tokenBudget ?? 0, book.tokenBudget);
    }
    if (book.recursiveScanning) {
      recursiveScanning = true;
    }
    book.entries.forEach((entry) => {
      entries.push(worldBookEntryToCardEntry(entry, entries.length));
    });
  });

  return {
    name: books.map((b) => b.name).filter(Boolean).join(' / '),
    description: books.map((b) => b.description).filter(Boolean).join('\n'),
    ...(scanDepth !== undefined ? { scan_depth: scanDepth } : {}),
    ...(tokenBudget !== undefined ? { token_budget: tokenBudget } : {}),
    ...(recursiveScanning ? { recursive_scanning: true } : {}),
    extensions: {},
    entries,
  };
}

export function toCharacterCard(
  profile: CharacterProfile,
  linkedBooks: WorldBook[]
): CharacterCard {
  const baseCard = profile.card ?? createDefaultCharacterCard('chara_card_v3');
  const spec = baseCard.spec === 'chara_card_v2' ? 'chara_card_v2' : 'chara_card_v3';
  const characterBook =
    buildCharacterBookFromWorldBooks(linkedBooks) ?? baseCard.data.character_book;

  const descriptionParts = [
    profile.persona.trim(),
    profile.appearance.trim() ? `外貌：${profile.appearance.trim()}` : '',
    profile.background.trim() ? `经历：${profile.background.trim()}` : '',
  ].filter(Boolean);

  const resolvedDescription =
    baseCard.data.description.trim() || descriptionParts.join('\n\n');

  const data: CharacterCard['data'] = {
    name: profile.name || baseCard.data.name,
    description: resolvedDescription,
    personality: profile.personality || baseCard.data.personality,
    scenario: baseCard.data.scenario || '',
    first_mes: baseCard.data.first_mes || '',
    mes_example: baseCard.data.mes_example || '',
    creator_notes: baseCard.data.creator_notes || '',
    system_prompt: baseCard.data.system_prompt || '',
    post_history_instructions: baseCard.data.post_history_instructions || '',
    alternate_greetings: Array.isArray(baseCard.data.alternate_greetings)
      ? [...baseCard.data.alternate_greetings]
      : [],
    ...(characterBook ? { character_book: characterBook } : {}),
    tags: Array.isArray(baseCard.data.tags) ? [...baseCard.data.tags] : [],
    creator: baseCard.data.creator || '',
    character_version: baseCard.data.character_version || '1.0',
    extensions: {
      ...(baseCard.data.extensions ?? {}),
      ...(Array.isArray(profile.variables) && profile.variables.length > 0
        ? { mufy_variables: profile.variables }
        : {}),
      mini_phone_profile: {
        age: profile.age,
        gender: profile.gender,
        appearance: profile.appearance,
        relationToUser: profile.relationToUser,
        persona: profile.persona,
        background: profile.background,
        ...(Array.isArray(profile.variables) && profile.variables.length > 0
          ? { variables: profile.variables }
          : {}),
      },
    },
  };

  if (spec === 'chara_card_v3') {
    if (baseCard.data.nickname !== undefined) data.nickname = baseCard.data.nickname;
    if (baseCard.data.assets !== undefined) data.assets = baseCard.data.assets;
    if (baseCard.data.group_greetings !== undefined) {
      data.group_greetings = baseCard.data.group_greetings;
    }
    if (baseCard.data.creator_notes_multilingual !== undefined) {
      data.creator_notes_multilingual = baseCard.data.creator_notes_multilingual;
    }
  }

  return {
    spec,
    spec_version: spec === 'chara_card_v3' ? baseCard.spec_version || '3.0' : '2.0',
    data,
  };
}

export function fromCharacterCard(raw: unknown): {
  profile: CharacterProfile;
  importedBook?: WorldBook;
} {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, any>;
  const isV2OrV3 =
    (obj.spec === 'chara_card_v2' || obj.spec === 'chara_card_v3') &&
    typeof obj.data === 'object' &&
    obj.data !== null;

  const spec: 'chara_card_v2' | 'chara_card_v3' =
    obj.spec === 'chara_card_v2' ? 'chara_card_v2' : 'chara_card_v3';

  const rawData = (isV2OrV3 ? obj.data : obj) as Record<string, any>;
  const ext = (typeof rawData.extensions === 'object' && rawData.extensions !== null
    ? rawData.extensions
    : {}) as Record<string, any>;
  const miniMeta = (typeof ext.mini_phone_profile === 'object' && ext.mini_phone_profile !== null
    ? ext.mini_phone_profile
    : {}) as Record<string, any>;

  const assets = Array.isArray(rawData.assets) ? rawData.assets : [];
  const iconAsset = assets.find((a: any) => a?.type === 'icon' && typeof a?.data === 'string');
  const avatarUrl =
    typeof iconAsset?.data === 'string'
      ? iconAsset.data
      : typeof rawData.avatar === 'string'
        ? rawData.avatar
        : '';

  const card: CharacterCard = {
    spec,
    spec_version:
      typeof obj.spec_version === 'string'
        ? obj.spec_version
        : spec === 'chara_card_v3'
          ? '3.0'
          : '2.0',
    data: {
      name: String(rawData.name ?? ''),
      description: String(rawData.description ?? ''),
      personality: String(rawData.personality ?? ''),
      scenario: String(rawData.scenario ?? ''),
      first_mes: String(rawData.first_mes ?? ''),
      mes_example: String(rawData.mes_example ?? ''),
      creator_notes: String(rawData.creator_notes ?? ''),
      system_prompt: String(rawData.system_prompt ?? ''),
      post_history_instructions: String(rawData.post_history_instructions ?? ''),
      alternate_greetings: Array.isArray(rawData.alternate_greetings)
        ? rawData.alternate_greetings.map(String)
        : [],
      character_book: rawData.character_book,
      tags: Array.isArray(rawData.tags) ? rawData.tags.map(String) : [],
      creator: String(rawData.creator ?? ''),
      character_version: String(rawData.character_version ?? '1.0'),
      extensions: ext,
      nickname: typeof rawData.nickname === 'string' ? rawData.nickname : '',
      assets,
      group_greetings: Array.isArray(rawData.group_greetings) ? rawData.group_greetings : [],
      creator_notes_multilingual:
        typeof rawData.creator_notes_multilingual === 'object' &&
        rawData.creator_notes_multilingual !== null
          ? rawData.creator_notes_multilingual
          : {},
    },
  };

  let importedBook: WorldBook | undefined;
  if (
    rawData.character_book &&
    Array.isArray(rawData.character_book.entries) &&
    rawData.character_book.entries.length > 0
  ) {
    importedBook = {
      id: createId('wb'),
      name:
        String(rawData.character_book.name || '').trim() ||
        `${card.data.name || '导入角色'}的世界书`,
      description: String(rawData.character_book.description ?? ''),
      isGlobal: false,
      tags: [],
      scanDepth:
        typeof rawData.character_book.scan_depth === 'number'
          ? rawData.character_book.scan_depth
          : undefined,
      tokenBudget:
        typeof rawData.character_book.token_budget === 'number'
          ? rawData.character_book.token_budget
          : undefined,
      recursiveScanning: Boolean(rawData.character_book.recursive_scanning),
      entries: rawData.character_book.entries.map(cardEntryToWorldBookEntry),
      updatedAt: Date.now(),
    };
  }

  const rawVars = ext.mufy_variables ?? miniMeta.variables;
  const importedVariables: CharacterVariableDefinition[] = normalizeVariableDefinitions(rawVars);

  const profile: CharacterProfile = {
    id: createId('char'),
    avatar: avatarUrl,
    avatarSource: avatarUrl.startsWith('data:') || avatarUrl.startsWith('embedded://') ? 'local' : 'url',
    name: card.data.name || '未命名角色',
    age: String(miniMeta.age ?? ''),
    gender: String(miniMeta.gender ?? ''),
    appearance: String(miniMeta.appearance ?? ''),
    relationToUser: String(miniMeta.relationToUser ?? ''),
    personality: card.data.personality,
    persona: String(miniMeta.persona ?? card.data.description ?? ''),
    background: String(miniMeta.background ?? ''),
    worldBookIds: importedBook ? [importedBook.id] : [],
    variables: importedVariables,
    card,
    updatedAt: Date.now(),
  };

  return { profile, importedBook };
}

export function parseTextToCharacterProfile(
  rawText: string,
  fallbackName: string
): { profile: CharacterProfile; importedBook?: WorldBook } {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return fromCharacterCard(parsed);
    } catch {
      // Fallback to plain-text parsing
    }
  }

  const lines = rawText.split(/\r?\n/);
  const fieldMap: Record<string, string> = {};
  const unmatchedLines: string[] = [];

  const fieldMatchers: Array<[string, RegExp]> = [
    ['name', /^(?:姓名|名字|角色名|name)\s*[：:]\s*(.+)$/i],
    ['nickname', /^(?:昵称|nickname)\s*[：:]\s*(.+)$/i],
    ['age', /^(?:年龄|age)\s*[：:]\s*(.+)$/i],
    ['gender', /^(?:性别|gender)\s*[：:]\s*(.+)$/i],
    ['appearance', /^(?:外貌|外貌描写|appearance)\s*[：:]\s*(.+)$/i],
    ['relationToUser', /^(?:与user关系|关系|relation)\s*[：:]\s*(.+)$/i],
    ['personality', /^(?:性格|personality)\s*[：:]\s*(.+)$/i],
    ['persona', /^(?:角色个人设定|个人设定|设定|描述|description|persona)\s*[：:]\s*(.+)$/i],
    ['background', /^(?:经历|背景|background)\s*[：:]\s*(.+)$/i],
    ['scenario', /^(?:场景|情境|scenario)\s*[：:]\s*(.+)$/i],
    ['first_mes', /^(?:开场白|首条消息|first_mes)\s*[：:]\s*(.+)$/i],
    ['tags', /^(?:标签|tags)\s*[：:]\s*(.+)$/i],
  ];

  let currentField: string | null = null;

  for (const line of lines) {
    const cleanLine = line.trim();
    if (!cleanLine) {
      if (currentField && fieldMap[currentField]) {
        fieldMap[currentField] += '\n';
      }
      continue;
    }

    let matched = false;
    for (const [key, regex] of fieldMatchers) {
      const match = cleanLine.match(regex);
      if (match) {
        currentField = key;
        fieldMap[key] = match[1].trim();
        matched = true;
        break;
      }
    }

    if (!matched) {
      if (currentField) {
        fieldMap[currentField] = fieldMap[currentField]
          ? `${fieldMap[currentField]}\n${cleanLine}`
          : cleanLine;
      } else {
        unmatchedLines.push(cleanLine);
      }
    }
  }

  const name = fieldMap.name || fallbackName || '未命名角色';
  const persona = fieldMap.persona || unmatchedLines.join('\n');
  const tags = fieldMap.tags
    ? fieldMap.tags
        .split(/[,，、/]/)
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const card = createDefaultCharacterCard('chara_card_v3');
  card.data.name = name;
  card.data.nickname = fieldMap.nickname || '';
  card.data.personality = fieldMap.personality || '';
  card.data.description = persona;
  card.data.scenario = fieldMap.scenario || '';
  card.data.first_mes = fieldMap.first_mes || '';
  card.data.tags = tags;

  const profile: CharacterProfile = {
    id: createId('char'),
    avatar: '',
    avatarSource: 'local',
    name,
    age: fieldMap.age || '',
    gender: fieldMap.gender || '',
    appearance: fieldMap.appearance || '',
    relationToUser: fieldMap.relationToUser || '',
    personality: fieldMap.personality || '',
    persona,
    background: fieldMap.background || '',
    worldBookIds: [],
    card,
    updatedAt: Date.now(),
  };

  return { profile };
}

export async function extractTextFromDocx(buffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('无效的 DOCX 文件：未找到文档内容');
  }
  const xmlText = await docFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const paragraphs = Array.from(xmlDoc.getElementsByTagName('w:p'));

  const lines = paragraphs.map((p) => {
    const texts = Array.from(p.getElementsByTagName('w:t'));
    return texts.map((t) => t.textContent ?? '').join('');
  });

  return lines.join('\n').trim();
}

function decodeBase64Utf8(base64Str: string): string {
  let clean = base64Str.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = clean.length % 4;
  if (pad > 0) {
    clean += '='.repeat(4 - pad);
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('读取图片文件失败'));
    reader.readAsDataURL(file);
  });
}

async function inflateZlibBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持 PNG 压缩块解压（DecompressionStream）');
  }

  const runStream = async (format: 'deflate' | 'deflate-raw'): Promise<Uint8Array> => {
    const stream = new DecompressionStream(format);
    const writer = stream.writable.getWriter();
    const slice = new Uint8Array(compressed.byteLength);
    slice.set(compressed);
    await writer.write(slice);
    await writer.close();
    const out = await new Response(stream.readable).arrayBuffer();
    return new Uint8Array(out);
  };

  try {
    return await runStream('deflate');
  } catch {
    return await runStream('deflate-raw');
  }
}

export async function extractCharaJsonFromPngAsync(buffer: ArrayBuffer): Promise<unknown> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || !sig.every((b, idx) => bytes[idx] === b)) {
    throw new Error('无效的 PNG 文件格式');
  }

  let offset = 8;
  let ccv3Payload: string | null = null;
  let charaPayload: string | null = null;

  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd > bytes.length) break;

    const chunkBytes = bytes.slice(dataStart, dataEnd);

    if (type === 'tEXt') {
      const nullIdx = chunkBytes.indexOf(0);
      if (nullIdx > 0) {
        const keyword = new TextDecoder('latin1').decode(chunkBytes.slice(0, nullIdx)).trim().toLowerCase();
        const textValue = new TextDecoder('latin1').decode(chunkBytes.slice(nullIdx + 1));
        if (keyword === 'ccv3') ccv3Payload = textValue;
        else if (keyword === 'chara') charaPayload = textValue;
      }
    } else if (type === 'zTXt') {
      const nullIdx = chunkBytes.indexOf(0);
      if (nullIdx > 0 && nullIdx + 2 <= chunkBytes.length) {
        const keyword = new TextDecoder('latin1').decode(chunkBytes.slice(0, nullIdx)).trim().toLowerCase();
        const compressionMethod = chunkBytes[nullIdx + 1];
        if (compressionMethod === 0 && (keyword === 'ccv3' || keyword === 'chara')) {
          const inflated = await inflateZlibBytes(chunkBytes.slice(nullIdx + 2));
          const textValue = new TextDecoder('utf-8').decode(inflated);
          if (keyword === 'ccv3') ccv3Payload = textValue;
          else charaPayload = textValue;
        }
      }
    } else if (type === 'iTXt') {
      const nullIdx = chunkBytes.indexOf(0);
      if (nullIdx > 0 && nullIdx + 3 <= chunkBytes.length) {
        const keyword = new TextDecoder('latin1').decode(chunkBytes.slice(0, nullIdx)).trim().toLowerCase();
        const compressionFlag = chunkBytes[nullIdx + 1];
        // Skip languageTag\0 and translatedKeyword\0
        const langEnd = chunkBytes.indexOf(0, nullIdx + 3);
        const transEnd = langEnd >= 0 ? chunkBytes.indexOf(0, langEnd + 1) : -1;
        if (transEnd >= 0 && (keyword === 'ccv3' || keyword === 'chara')) {
          const textBytes = chunkBytes.slice(transEnd + 1);
          const finalBytes = compressionFlag === 1 ? await inflateZlibBytes(textBytes) : textBytes;
          const textValue = new TextDecoder('utf-8').decode(finalBytes);
          if (keyword === 'ccv3') ccv3Payload = textValue;
          else charaPayload = textValue;
        }
      }
    }

    if (type === 'IEND') break;
    offset = dataEnd + 4;
  }

  const targetPayload = (ccv3Payload ?? charaPayload)?.trim();
  if (!targetPayload) {
    throw new Error('该 PNG 图片中未包含 SillyTavern 角色卡元数据（chara / ccv3）');
  }

  // Some exporters store raw JSON in iTXt while others store UTF-8 base64
  if (targetPayload.startsWith('{')) {
    return JSON.parse(targetPayload);
  }
  const jsonText = decodeBase64Utf8(targetPayload);
  return JSON.parse(jsonText);
}

export function extractCharaJsonFromPng(buffer: ArrayBuffer): unknown {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || !sig.every((b, idx) => bytes[idx] === b)) {
    throw new Error('无效的 PNG 文件格式');
  }

  let offset = 8;
  let ccv3Payload: string | null = null;
  let charaPayload: string | null = null;

  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd > bytes.length) break;

    if (type === 'tEXt') {
      const chunkBytes = bytes.slice(dataStart, dataEnd);
      const nullIdx = chunkBytes.indexOf(0);
      if (nullIdx > 0) {
        const keyword = new TextDecoder('latin1').decode(chunkBytes.slice(0, nullIdx)).trim().toLowerCase();
        const textValue = new TextDecoder('latin1').decode(chunkBytes.slice(nullIdx + 1));
        if (keyword === 'ccv3') ccv3Payload = textValue;
        else if (keyword === 'chara') charaPayload = textValue;
      }
    }

    if (type === 'IEND') break;
    offset = dataEnd + 4;
  }

  const targetPayload = (ccv3Payload ?? charaPayload)?.trim();
  if (!targetPayload) {
    throw new Error('该 PNG 图片中未包含 SillyTavern 角色卡元数据（chara / ccv3）');
  }

  if (targetPayload.startsWith('{')) {
    return JSON.parse(targetPayload);
  }
  const jsonText = decodeBase64Utf8(targetPayload);
  return JSON.parse(jsonText);
}

function guessMimeFromExt(ext: string): string {
  const clean = ext.toLowerCase().replace(/^\./, '');
  if (clean === 'jpg' || clean === 'jpeg') return 'image/jpeg';
  if (clean === 'webp') return 'image/webp';
  if (clean === 'gif') return 'image/gif';
  if (clean === 'svg') return 'image/svg+xml';
  if (clean === 'mp3') return 'audio/mpeg';
  if (clean === 'wav') return 'audio/wav';
  return 'image/png';
}

async function importCharxBundle(
  buffer: ArrayBuffer
): Promise<{ profile: CharacterProfile; importedBook?: WorldBook }> {
  const zip = await JSZip.loadAsync(buffer);
  const cardFile = zip.file('card.json') ?? zip.file(/\/?card\.json$/i)[0];
  if (!cardFile) {
    throw new Error('无效的 CHARX 文件：未找到 card.json');
  }

  const cardText = await cardFile.async('string');
  const rawCard = JSON.parse(cardText) as Record<string, any>;
  const res = fromCharacterCard(rawCard);

  // Resolve embedded:// asset URIs inside V3 card assets
  const cardAssets: CardAsset[] = res.profile.card.data.assets ?? [];
  for (const asset of cardAssets) {
    const uri = (asset.uri || asset.data || '').trim();
    if (uri.startsWith('embedded://')) {
      const zipPath = uri.slice('embedded://'.length).replace(/^\/+/, '');
      const zipEntry = zip.file(zipPath) ?? zip.file(`assets/${zipPath}`);
      if (zipEntry) {
        const b64 = await zipEntry.async('base64');
        const ext = asset.ext || zipPath.split('.').pop() || 'png';
        const dataUrl = `data:${guessMimeFromExt(ext)};base64,${b64}`;
        asset.data = dataUrl;
        if (asset.type === 'icon' && (!res.profile.avatar || res.profile.avatar.startsWith('embedded://'))) {
          res.profile.avatar = dataUrl;
          res.profile.avatarSource = 'local';
        }
      }
    }
  }

  // Fallback icon scan if assets didn't provide an inline icon
  if (!res.profile.avatar || res.profile.avatar.startsWith('embedded://')) {
    const iconCandidate = zip.file(/assets\/icon\/.*\.(png|jpe?g|webp|gif)$/i)[0] ??
      zip.file(/icon\.(png|jpe?g|webp|gif)$/i)[0];
    if (iconCandidate) {
      const b64 = await iconCandidate.async('base64');
      const ext = iconCandidate.name.split('.').pop() || 'png';
      res.profile.avatar = `data:${guessMimeFromExt(ext)};base64,${b64}`;
      res.profile.avatarSource = 'local';
    }
  }

  return res;
}

export async function importCharacterFile(
  file: File
): Promise<{ profile: CharacterProfile; importedBook?: WorldBook }> {
  const lowerName = file.name.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '');

  if (lowerName.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    return fromCharacterCard(parsed);
  }

  if (lowerName.endsWith('.png')) {
    const buffer = await file.arrayBuffer();
    const parsed = await extractCharaJsonFromPngAsync(buffer);
    const res = fromCharacterCard(parsed);
    if (!res.profile.avatar || res.profile.avatar.startsWith('embedded://')) {
      const dataUrl = await readFileAsDataUrl(file);
      if (dataUrl) {
        res.profile.avatar = dataUrl;
        res.profile.avatarSource = 'local';
      }
    }
    return res;
  }

  if (lowerName.endsWith('.charx') || lowerName.endsWith('.zip')) {
    const buffer = await file.arrayBuffer();
    return importCharxBundle(buffer);
  }

  if (lowerName.endsWith('.txt')) {
    const text = await file.text();
    return parseTextToCharacterProfile(text, baseName);
  }

  if (lowerName.endsWith('.docx')) {
    const buffer = await file.arrayBuffer();
    const text = await extractTextFromDocx(buffer);
    return parseTextToCharacterProfile(text, baseName);
  }

  throw new Error('仅支持导入 .png、.charx、.json、.txt 或 .docx 格式的角色卡文件');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportCharacterCardJson(
  profile: CharacterProfile,
  linkedBooks: WorldBook[]
) {
  const card = toCharacterCard(profile, linkedBooks);
  const json = JSON.stringify(card, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const safeName = (profile.name || 'character').replace(/[\\/:*?"<>|]/g, '_');
  triggerDownload(blob, `${safeName}.${card.spec}.json`);
}

async function renderCharacterAvatarPng(profile: CharacterProfile): Promise<Uint8Array> {
  const width = 512;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法创建导出画布');
  }

  ctx.fillStyle = '#FBF8F2';
  ctx.fillRect(0, 0, width, height);

  if (profile.avatar) {
    try {
      const img = await loadImageElement(profile.avatar);
      const scale = Math.max(width / img.width, height / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
    } catch {
      ctx.fillStyle = '#E8EEF3';
      ctx.fillRect(24, 24, width - 48, height - 48);
      ctx.fillStyle = '#2F3A44';
      ctx.font = '600 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(profile.name || '角色卡', width / 2, height / 2, width - 80);
    }
  } else {
    ctx.fillStyle = '#E8EEF3';
    ctx.fillRect(24, 24, width - 48, height - 48);
    ctx.strokeStyle = '#C9D6E2';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, width - 48, height - 48);
    ctx.fillStyle = '#2F3A44';
    ctx.font = '600 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(profile.name || '未命名角色', width / 2, height / 2, width - 80);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('生成 PNG 图片失败'));
    }, 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function exportCharacterCardPng(
  profile: CharacterProfile,
  linkedBooks: WorldBook[]
): Promise<void> {
  const card = toCharacterCard(profile, linkedBooks);
  const jsonString = JSON.stringify(card);
  const basePngBytes = await renderCharacterAvatarPng(profile);
  const finalPngBytes = injectMetadataIntoPng(basePngBytes, jsonString);
  const blob = new Blob([finalPngBytes.buffer as ArrayBuffer], { type: 'image/png' });
  const safeName = (profile.name || 'character').replace(/[\\/:*?"<>|]/g, '_');
  triggerDownload(blob, `${safeName}.png`);
}

export function exportWorldBookJson(book: WorldBook): void {
  const entriesObj: Record<string, unknown> = {};
  book.entries.forEach((entry, idx) => {
    entriesObj[String(idx)] = {
      uid: idx,
      key: [...entry.keys],
      keysecondary: [...entry.secondaryKeys],
      comment: entry.title || `条目 ${idx + 1}`,
      content: entry.content,
      constant: entry.triggerMode === 'constant',
      selective: entry.triggerMode === 'selective',
      selectiveLogic: selectiveLogicToStNumber(entry.selectiveLogic),
      order: entry.order ?? 100,
      position: entry.position === 'at_depth' ? 4 : entry.position === 'after_char' ? 1 : 0,
      depth: entry.depth ?? 4,
      role: worldBookRoleToStNumber(entry.role),
      disable: !entry.enabled,
      caseSensitive: Boolean(entry.caseSensitive),
      matchWholeWords: Boolean(entry.matchWholeWords),
      use_regex: Boolean(entry.useRegex),
      extensions: {
        position_mode: entry.position,
        depth: entry.depth ?? 4,
        role: worldBookRoleToStNumber(entry.role),
        selectiveLogic: selectiveLogicToStNumber(entry.selectiveLogic),
        match_whole_words: Boolean(entry.matchWholeWords),
        use_regex: Boolean(entry.useRegex),
      },
    };
  });

  const payload = {
    name: book.name,
    description: book.description,
    isGlobal: book.isGlobal,
    tags: [...book.tags],
    ...(typeof book.scanDepth === 'number' ? { scan_depth: book.scanDepth } : {}),
    ...(typeof book.tokenBudget === 'number' ? { token_budget: book.tokenBudget } : {}),
    ...(book.recursiveScanning ? { recursive_scanning: true } : {}),
    entries: entriesObj,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const safeName = (book.name || 'worldbook').replace(/[\\/:*?"<>|]/g, '_');
  triggerDownload(blob, `${safeName}.worldbook.json`);
}

export function exportCharacterCardTxt(profile: CharacterProfile) {
  const lines = [
    `姓名：${profile.name}`,
    profile.card?.data?.nickname ? `昵称：${profile.card.data.nickname}` : '',
    profile.age ? `年龄：${profile.age}` : '',
    profile.gender ? `性别：${profile.gender}` : '',
    profile.relationToUser ? `与user关系：${profile.relationToUser}` : '',
    profile.appearance ? `外貌：${profile.appearance}` : '',
    profile.personality ? `性格：${profile.personality}` : '',
    profile.persona ? `角色个人设定：${profile.persona}` : '',
    profile.background ? `经历：${profile.background}` : '',
    profile.card?.data?.scenario ? `场景：${profile.card.data.scenario}` : '',
    profile.card?.data?.first_mes ? `开场白：${profile.card.data.first_mes}` : '',
    profile.card?.data?.tags?.length ? `标签：${profile.card.data.tags.join('、')}` : '',
  ].filter(Boolean);

  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const safeName = (profile.name || 'character').replace(/[\\/:*?"<>|]/g, '_');
  triggerDownload(blob, `${safeName}.txt`);
}

function normalizeSillyTavernWorldEntry(
  rawEntry: Record<string, unknown>,
  index: number
): WorldBookEntry {
  const ext = (rawEntry.extensions ?? {}) as Record<string, unknown>;
  const rawPos = rawEntry.position ?? ext.position;
  const extPos = ext.position_mode;

  let position: WorldBookEntry['position'] = 'before_char';
  if (extPos === 'at_depth' || rawPos === 4 || rawPos === 'at_depth') {
    position = 'at_depth';
  } else if (rawPos === 1 || rawPos === 'after_char') {
    position = 'after_char';
  }

  const rawKeys = Array.isArray(rawEntry.key)
    ? rawEntry.key
    : Array.isArray(rawEntry.keys)
      ? rawEntry.keys
      : [];
  const rawSecondary = Array.isArray(rawEntry.keysecondary)
    ? rawEntry.keysecondary
    : Array.isArray(rawEntry.secondary_keys)
      ? rawEntry.secondary_keys
      : [];

  const title = String(rawEntry.comment || rawEntry.name || rawEntry.title || `条目 ${index + 1}`);
  const depth =
    typeof rawEntry.depth === 'number'
      ? rawEntry.depth
      : typeof ext.depth === 'number'
        ? ext.depth
        : 4;
  const order =
    typeof rawEntry.order === 'number'
      ? rawEntry.order
      : typeof rawEntry.insertion_order === 'number'
        ? rawEntry.insertion_order
        : 100;

  const isDisabled = rawEntry.disable === true || rawEntry.enabled === false;

  return {
    id: createId('entry'),
    title,
    keys: rawKeys.map(String).filter(Boolean),
    secondaryKeys: rawSecondary.map(String).filter(Boolean),
    triggerMode: rawEntry.constant ? 'constant' : 'selective',
    position,
    depth,
    order,
    enabled: !isDisabled,
    content: String(rawEntry.content ?? ''),
    role: stRoleToWorldBookRole(rawEntry.role ?? ext.role),
    selectiveLogic: stSelectiveLogicFromRaw(rawEntry.selectiveLogic ?? ext.selectiveLogic),
    caseSensitive: Boolean(rawEntry.caseSensitive ?? rawEntry.case_sensitive ?? ext.case_sensitive),
    matchWholeWords: Boolean(rawEntry.matchWholeWords ?? rawEntry.match_whole_words ?? ext.match_whole_words),
    useRegex: Boolean(rawEntry.use_regex ?? rawEntry.useRegex ?? ext.use_regex),
  };
}

export function parseSillyTavernWorldBookJson(
  raw: unknown,
  fallbackName = '导入世界书'
): WorldBook {
  if (!raw || typeof raw !== 'object') {
    throw new Error('无效的酒馆世界书数据格式');
  }

  const root = raw as Record<string, unknown>;
  const dataObj = (root.data && typeof root.data === 'object' ? root.data : root) as Record<
    string,
    unknown
  >;

  // Case 1: Character card containing character_book
  const charBook = dataObj.character_book as Record<string, unknown> | undefined;
  if (charBook && typeof charBook === 'object' && charBook.entries) {
    const rawEntries = Array.isArray(charBook.entries)
      ? charBook.entries
      : Object.values(charBook.entries as Record<string, unknown>);
    return {
      id: createId('wb'),
      name: String(charBook.name || dataObj.name || fallbackName).trim() || fallbackName,
      description: String(charBook.description ?? ''),
      isGlobal: false,
      tags: Array.isArray(dataObj.tags) ? dataObj.tags.map(String).filter(Boolean) : [],
      scanDepth: typeof charBook.scan_depth === 'number' ? charBook.scan_depth : undefined,
      tokenBudget: typeof charBook.token_budget === 'number' ? charBook.token_budget : undefined,
      recursiveScanning: Boolean(charBook.recursive_scanning),
      entries: rawEntries
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => normalizeSillyTavernWorldEntry(item, idx)),
      updatedAt: Date.now(),
    };
  }

  // Case 2: Standalone SillyTavern World Info JSON ({ entries: { "0": {...} } } or { entries: [...] })
  const entriesSource = root.entries ?? (Array.isArray(raw) ? raw : null);
  if (entriesSource && typeof entriesSource === 'object') {
    const rawEntries = Array.isArray(entriesSource)
      ? entriesSource
      : Object.values(entriesSource as Record<string, unknown>);
    if (rawEntries.length > 0) {
      return {
        id: createId('wb'),
        name: String(root.name || fallbackName).trim() || fallbackName,
        description: String(root.description ?? ''),
        isGlobal: Boolean(root.isGlobal),
        tags: Array.isArray(root.tags) ? root.tags.map(String).filter(Boolean) : [],
        scanDepth: typeof root.scan_depth === 'number' ? root.scan_depth : undefined,
        tokenBudget: typeof root.token_budget === 'number' ? root.token_budget : undefined,
        recursiveScanning: Boolean(root.recursive_scanning),
        entries: rawEntries
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item, idx) => normalizeSillyTavernWorldEntry(item, idx)),
        updatedAt: Date.now(),
      };
    }
  }

  throw new Error('文件中未找到酒馆世界书条目（entries / character_book）');
}

async function readTextFileSmart(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    try {
      return new TextDecoder('gb18030').decode(buffer);
    } catch {
      return new TextDecoder('utf-8').decode(buffer);
    }
  }
}

function splitKeywordsList(raw: string): string[] {
  return raw
    .split(/[,，、;；|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseTextToWorldBook(
  rawText: string,
  fallbackName = '导入世界书'
): WorldBook {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    throw new Error('TXT 文件内容为空，无法导入世界书');
  }

  // If the .txt file actually contains SillyTavern JSON payload, parse it directly
  if (normalized.startsWith('{') || normalized.startsWith('[')) {
    try {
      const parsed = JSON.parse(normalized);
      return parseSillyTavernWorldBookJson(parsed, fallbackName);
    } catch {
      // Fall through to plain-text parsing if not valid World Info JSON
    }
  }

  let bookName = fallbackName.trim() || '导入世界书';
  let bookDescription = '';
  const bookTags: string[] = [];

  const lines = normalized.split('\n');
  let cursor = 0;

  // Extract optional top-level metadata lines before the first entry/divider
  while (cursor < Math.min(lines.length, 10)) {
    const line = lines[cursor].trim();
    if (!line) {
      cursor += 1;
      continue;
    }
    const nameMatch = line.match(/^(?:世界书名称|世界观名称|书名|Book\s*Name)\s*[:：]\s*(.+)$/i);
    if (nameMatch) {
      bookName = nameMatch[1].trim() || bookName;
      cursor += 1;
      continue;
    }
    const descMatch = line.match(/^(?:世界书简介|简介|说明|世界观简介|Description)\s*[:：]\s*(.+)$/i);
    if (descMatch) {
      bookDescription = descMatch[1].trim();
      cursor += 1;
      continue;
    }
    const tagMatch = line.match(/^(?:标签|分类标签|Tags)\s*[:：]\s*(.+)$/i);
    if (tagMatch) {
      for (const t of splitKeywordsList(tagMatch[1])) {
        if (!bookTags.includes(t)) bookTags.push(t);
      }
      cursor += 1;
      continue;
    }
    break;
  }

  interface RawSection {
    headingTitle: string;
    lines: string[];
    explicitStructured: boolean;
  }

  const sections: RawSection[] = [];
  let current: RawSection = { headingTitle: '', lines: [], explicitStructured: false };
  let sawDelimiter = false;

  const pushCurrentIfAny = () => {
    if (current.headingTitle || current.lines.some((l) => l.trim().length > 0)) {
      sections.push(current);
    }
  };

  for (let i = cursor; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    const prevBlank = i === cursor || lines[i - 1].trim() === '';

    // 1. Horizontal divider (--- / === / ***)
    if (/^(?:-{3,}|={3,}|\*{3,}|—{3,})\s*$/.test(trimmed)) {
      pushCurrentIfAny();
      current = { headingTitle: '', lines: [], explicitStructured: true };
      sawDelimiter = true;
      continue;
    }

    // 2. Markdown heading (# Title / ## Title / ### Title)
    const mdMatch = trimmed.match(/^#{1,4}\s+(.+?)\s*$/);
    if (mdMatch) {
      // If current only had an empty top-level H1 heading, treat it as bookName
      if (
        sections.length === 0 &&
        current.headingTitle &&
        current.lines.every((l) => !l.trim())
      ) {
        bookName = current.headingTitle;
      } else {
        pushCurrentIfAny();
      }
      current = {
        headingTitle: mdMatch[1].trim(),
        lines: [],
        explicitStructured: true,
      };
      sawDelimiter = true;
      continue;
    }

    // 3. Chinese bracket heading (【词条名】) or standalone [词条名]
    const cnBracketMatch = trimmed.match(/^【([^】\n]{1,40})】\s*(.*)$/);
    if (cnBracketMatch) {
      pushCurrentIfAny();
      current = {
        headingTitle: cnBracketMatch[1].trim(),
        lines: cnBracketMatch[2].trim() ? [cnBracketMatch[2].trim()] : [],
        explicitStructured: true,
      };
      sawDelimiter = true;
      continue;
    }

    const sqBracketMatch = prevBlank ? trimmed.match(/^\[([^\[\]\n]{1,40})\]\s*(.*)$/) : null;
    if (sqBracketMatch) {
      pushCurrentIfAny();
      current = {
        headingTitle: sqBracketMatch[1].trim(),
        lines: sqBracketMatch[2].trim() ? [sqBracketMatch[2].trim()] : [],
        explicitStructured: true,
      };
      sawDelimiter = true;
      continue;
    }

    // 4. Explicit entry marker line (条目名: xxx / 词条: xxx)
    const entryStartMatch = trimmed.match(
      /^(?:条目名?|词条名?|设定名|Entry|Title)\s*[:：]\s*(.+)$/i
    );
    if (entryStartMatch) {
      pushCurrentIfAny();
      current = {
        headingTitle: entryStartMatch[1].trim(),
        lines: [],
        explicitStructured: true,
      };
      sawDelimiter = true;
      continue;
    }

    current.lines.push(rawLine);
  }
  pushCurrentIfAny();

  const builtEntries: WorldBookEntry[] = [];

  for (let idx = 0; idx < sections.length; idx += 1) {
    const sec = sections[idx];
    let title = sec.headingTitle;
    const keys: string[] = [];
    const secondaryKeys: string[] = [];
    let triggerMode: WorldBookEntry['triggerMode'] | null = null;
    let position: WorldBookEntry['position'] = 'before_char';
    let order = 100 + idx;
    const bodyLines: string[] = [];
    let forceBodyMode = false;

    const cleanLines = [...sec.lines];
    while (cleanLines.length > 0 && !cleanLines[0].trim()) cleanLines.shift();
    while (cleanLines.length > 0 && !cleanLines[cleanLines.length - 1].trim()) cleanLines.pop();

    // If split by --- / === without a heading, check whether the first short line is the title
    if (!title && sec.explicitStructured && cleanLines.length > 1) {
      const firstTrimmed = cleanLines[0].trim();
      if (
        firstTrimmed.length <= 36 &&
        !/^(?:关键词|触发词|次要关键词|常驻|位置|权重|内容|正文|设定|Keys?|Keywords?)\s*[:：]/i.test(
          firstTrimmed
        ) &&
        !/[。！？.!?]$/.test(firstTrimmed)
      ) {
        title = firstTrimmed;
        cleanLines.shift();
      }
    }

    for (const line of cleanLines) {
      const trimmed = line.trim();
      if (!forceBodyMode) {
        const keyMatch = trimmed.match(/^(?:主?关键词|触发词|Keys?|Keywords?)\s*[:：]\s*(.*)$/i);
        if (keyMatch) {
          for (const k of splitKeywordsList(keyMatch[1])) {
            if (!keys.includes(k)) keys.push(k);
          }
          continue;
        }
        const secKeyMatch = trimmed.match(/^(?:次要关键词|过滤词|Secondary(?:\s*Keys?)?)\s*[:：]\s*(.*)$/i);
        if (secKeyMatch) {
          for (const k of splitKeywordsList(secKeyMatch[1])) {
            if (!secondaryKeys.includes(k)) secondaryKeys.push(k);
          }
          continue;
        }
        const constMatch = trimmed.match(/^(?:常驻|触发方式|Constant|Trigger)\s*[:：]\s*(.+)$/i);
        if (constMatch) {
          triggerMode = /是|true|1|常驻|always|constant/i.test(constMatch[1])
            ? 'constant'
            : 'selective';
          continue;
        }
        const posMatch = trimmed.match(/^(?:位置|插入位置|Position)\s*[:：]\s*(.+)$/i);
        if (posMatch) {
          const pv = posMatch[1];
          if (/角色后|after/i.test(pv)) position = 'after_char';
          else if (/深度|depth/i.test(pv)) position = 'at_depth';
          else position = 'before_char';
          continue;
        }
        const orderMatch = trimmed.match(/^(?:权重|排序|Order)\s*[:：]\s*(-?\d+)/i);
        if (orderMatch) {
          order = Number.parseInt(orderMatch[1], 10);
          continue;
        }
        const contentMatch = trimmed.match(/^(?:内容|正文|设定内容|设定|Content)\s*[:：]\s*(.*)$/i);
        if (contentMatch) {
          if (contentMatch[1].trim()) bodyLines.push(contentMatch[1].trim());
          forceBodyMode = true;
          continue;
        }
      }
      bodyLines.push(line);
    }

    const content = bodyLines.join('\n').trim();
    if (!content && keys.length === 0) continue;

    const finalTitle = title || keys[0] || (sections.length === 1 ? bookName : `条目 ${builtEntries.length + 1}`);
    const isSinglePlainBlock = !sawDelimiter && sections.length === 1 && keys.length === 0;
    const resolvedTriggerMode: WorldBookEntry['triggerMode'] =
      triggerMode ?? (isSinglePlainBlock ? 'constant' : 'selective');

    if (keys.length === 0 && resolvedTriggerMode === 'selective' && finalTitle.length <= 24) {
      keys.push(finalTitle);
    }

    builtEntries.push({
      id: createId('entry'),
      title: finalTitle,
      keys,
      secondaryKeys,
      triggerMode: resolvedTriggerMode,
      position,
      depth: 4,
      order,
      enabled: true,
      content: content || finalTitle,
      role: 'system',
      selectiveLogic: 'and_any',
      caseSensitive: false,
      matchWholeWords: false,
      useRegex: false,
    });
  }

  if (builtEntries.length === 0) {
    builtEntries.push({
      id: createId('entry'),
      title: bookName,
      keys: [bookName],
      secondaryKeys: [],
      triggerMode: 'constant',
      position: 'before_char',
      depth: 4,
      order: 100,
      enabled: true,
      content: normalized,
      role: 'system',
      selectiveLogic: 'and_any',
      caseSensitive: false,
      matchWholeWords: false,
      useRegex: false,
    });
  }

  return {
    id: createId('wb'),
    name: bookName,
    description: bookDescription,
    isGlobal: false,
    tags: bookTags,
    scanDepth: 8,
    tokenBudget: 0,
    recursiveScanning: false,
    entries: builtEntries,
    updatedAt: Date.now(),
  };
}

export async function importSillyTavernWorldBookFile(file: File): Promise<WorldBook> {
  const lowerName = file.name.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '') || '导入世界书';

  if (lowerName.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    return parseSillyTavernWorldBookJson(parsed, baseName);
  }

  if (lowerName.endsWith('.png')) {
    const buffer = await file.arrayBuffer();
    const parsed = await extractCharaJsonFromPngAsync(buffer);
    return parseSillyTavernWorldBookJson(parsed, baseName);
  }

  if (lowerName.endsWith('.txt')) {
    const text = await readTextFileSmart(file);
    return parseTextToWorldBook(text, baseName);
  }

  throw new Error('仅支持导入 .json、.txt 或包含角色卡元数据的 .png 世界书文件');
}

export interface SimulatorWorldExportSource {
  id: string;
  name: string;
  summary: string;
  authorNote?: string;
  defaultPlayerCognition?: string;
  ageRating?: 'all' | '18+';
  styleOutputNote?: string;
  cover: string;
  tags: string[];
  characters: Array<{ id: string; name: string; description: string }>;
  openingSetting: string;
  alternateGreetings?: string[];
  activeGreetingIndex?: number;
  statusBars: Array<{ id: string; label: string; value: string }>;
  commandPanels?: SimulatorWorldData['commandPanels'];
  inventoryItems?: SimulatorWorldData['inventoryItems'];
  systemInstruction: string;
  worldBook: WorldBook;
  extraWorldBookIds?: string[];
  regexScripts?: StRegexScript[];
  winLossRules: string;
  antiLeak?: boolean;
  displaySettings?: SimulatorWorldData['displaySettings'];
  sourceCard?: CharacterCard;
}

function normalizeImportedRegexScripts(rawList: unknown): StRegexScript[] {
  if (!Array.isArray(rawList)) return [];
  const list: StRegexScript[] = [];
  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    if (typeof obj.findRegex !== 'string' || !obj.findRegex) return;
    list.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id : createId(`sim_rx_${idx}`),
      scriptName: String(obj.scriptName || obj.name || `卡内正则 ${idx + 1}`),
      findRegex: obj.findRegex,
      replaceString: typeof obj.replaceString === 'string' ? obj.replaceString : '',
      trimStrings: Array.isArray(obj.trimStrings) ? obj.trimStrings.map(String) : [],
      placement: Array.isArray(obj.placement)
        ? obj.placement.map(Number).filter((n) => Number.isFinite(n))
        : [2],
      disabled: Boolean(obj.disabled),
      markdownOnly: Boolean(obj.markdownOnly),
      promptOnly: Boolean(obj.promptOnly),
      runOnEdit: Boolean(obj.runOnEdit),
      substituteRegex: typeof obj.substituteRegex === 'number' ? obj.substituteRegex : 0,
      minDepth: typeof obj.minDepth === 'number' ? obj.minDepth : null,
      maxDepth: typeof obj.maxDepth === 'number' ? obj.maxDepth : null,
    });
  });
  return list;
}

function summarizeCardDescription(text: string): string {
  const clean = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > 140 ? `${clean.slice(0, 140)}…` : clean;
}

export function rawCardToSimulatorWorld(
  raw: unknown,
  options?: { coverUrl?: string; fallbackName?: string }
): SimulatorWorldData {
  const now = Date.now();
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, any>;
  const isWrapped =
    (obj.spec === 'chara_card_v2' || obj.spec === 'chara_card_v3') &&
    typeof obj.data === 'object' &&
    obj.data !== null;
  const rawData = (isWrapped ? obj.data : obj) as Record<string, any>;
  const ext = (
    typeof rawData.extensions === 'object' && rawData.extensions !== null
      ? rawData.extensions
      : {}
  ) as Record<string, any>;

  const fallbackName = options?.fallbackName?.trim() || '未命名酒馆卡';

  // Build normalized CharacterCard snapshot (V1/V2/V3 compatible)
  const { profile, importedBook } = fromCharacterCard(raw);
  const cardData = profile.card.data;
  const resolvedCover =
    options?.coverUrl?.trim() ||
    (profile.avatar && !profile.avatar.startsWith('embedded://') ? profile.avatar : '');

  // Extract alternate_greetings (+ group_greetings fallback if empty)
  const rawAltGreetings: string[] = [];
  if (Array.isArray(rawData.alternate_greetings)) {
    for (const g of rawData.alternate_greetings) {
      const s = typeof g === 'string' ? g.trim() : '';
      if (s) rawAltGreetings.push(s);
    }
  }
  if (Array.isArray(rawData.group_greetings)) {
    for (const gg of rawData.group_greetings) {
      const s =
        typeof gg === 'string'
          ? gg.trim()
          : gg && typeof gg === 'object' && typeof gg.greeting === 'string'
            ? gg.greeting.trim()
            : '';
      if (s && !rawAltGreetings.includes(s)) rawAltGreetings.push(s);
    }
  }

  // Extract card-scoped regex scripts (extensions.regex_scripts)
  const regexScripts = normalizeImportedRegexScripts(ext.regex_scripts);

  // Case 1: Native Simulator World Card export (extensions.simulator_world)
  const simWorld = ext.simulator_world as Record<string, any> | undefined;
  if (simWorld && typeof simWorld === 'object') {
    const rawWb = simWorld.worldBook && typeof simWorld.worldBook === 'object' ? simWorld.worldBook : null;
    const restoredWb: WorldBook = rawWb
      ? {
          id: createId('sim_wb'),
          name: String(rawWb.name || simWorld.name || cardData.name || fallbackName),
          description: String(rawWb.description || ''),
          isGlobal: false,
          tags: Array.isArray(rawWb.tags) ? rawWb.tags.map(String) : [],
          entries: Array.isArray(rawWb.entries)
            ? rawWb.entries.map((entry: any, idx: number) => ({
                id: createId(`sim_wbe_${idx}`),
                title: String(entry.title || `条目 ${idx + 1}`),
                keys: Array.isArray(entry.keys) ? entry.keys.map(String) : [],
                secondaryKeys: Array.isArray(entry.secondaryKeys)
                  ? entry.secondaryKeys.map(String)
                  : [],
                triggerMode: entry.triggerMode === 'constant' ? 'constant' : 'selective',
                position:
                  entry.position === 'after_char' || entry.position === 'at_depth'
                    ? entry.position
                    : 'before_char',
                depth: typeof entry.depth === 'number' ? entry.depth : 4,
                order: typeof entry.order === 'number' ? entry.order : 100,
                enabled: entry.enabled !== false,
                content: String(entry.content || ''),
                role: entry.role,
                selectiveLogic: entry.selectiveLogic,
                caseSensitive: Boolean(entry.caseSensitive),
                matchWholeWords: Boolean(entry.matchWholeWords),
                useRegex: Boolean(entry.useRegex),
              }))
            : [],
          updatedAt: now,
        }
      : importedBook
        ? { ...importedBook, id: createId('sim_wb'), isGlobal: false }
        : {
            id: createId('sim_wb'),
            name: String(simWorld.name || cardData.name || fallbackName),
            description: '',
            isGlobal: false,
            tags: [],
            entries: [],
            updatedAt: now,
          };

    return {
      id: createId('world'),
      name: String(simWorld.name || cardData.name || fallbackName).trim() || fallbackName,
      summary: String(simWorld.summary || cardData.creator_notes || ''),
      authorNote: String(simWorld.authorNote ?? cardData.creator_notes ?? ''),
      defaultPlayerCognition: String(simWorld.defaultPlayerCognition ?? ''),
      ageRating: simWorld.ageRating === '18+' ? '18+' : 'all',
      styleOutputNote: String(simWorld.styleOutputNote ?? ''),
      cover: resolvedCover,
      tags: Array.isArray(simWorld.tags)
        ? simWorld.tags.map(String)
        : Array.isArray(cardData.tags)
          ? [...cardData.tags]
          : [],
      characters: Array.isArray(simWorld.characters)
        ? simWorld.characters.map((c: any, idx: number) => ({
            id: createId(`npc_${idx}`),
            name: String(c?.name || ''),
            description: String(c?.description || ''),
          }))
        : [],
      openingSetting: String(simWorld.openingSetting ?? cardData.first_mes ?? ''),
      alternateGreetings: Array.isArray(simWorld.alternateGreetings)
        ? simWorld.alternateGreetings.map(String).filter((g: string) => g.trim().length > 0)
        : rawAltGreetings,
      activeGreetingIndex: 0,
      statusBars: Array.isArray(simWorld.statusBars)
        ? simWorld.statusBars.map((s: any, idx: number) => ({
            id: createId(`stat_${idx}`),
            label: String(s?.label || ''),
            value: String(s?.value || ''),
          }))
        : [],
      commandPanels: Array.isArray(simWorld.commandPanels)
        ? simWorld.commandPanels.map((c: any, idx: number) => ({
            id: String(c?.id || createId(`cmd_${idx}`)),
            command: String(c?.command || ''),
            description: String(c?.description || ''),
            timePause: Boolean(c?.timePause),
            ...(typeof c?.outputTemplate === 'string' && c.outputTemplate
              ? { outputTemplate: c.outputTemplate }
              : {}),
          }))
        : [],
      inventoryItems: Array.isArray(simWorld.inventoryItems)
        ? simWorld.inventoryItems.map((item: any, idx: number) => ({
            id: String(item?.id || createId(`inv_${idx}`)),
            name: String(item?.name || ''),
            ...(typeof item?.category === 'string' && item.category
              ? { category: item.category }
              : {}),
            description: String(item?.description || ''),
            ...(typeof item?.unlockDescription === 'string' && item.unlockDescription
              ? { unlockDescription: item.unlockDescription }
              : {}),
            unlockType:
              item?.unlockType === 'hidden_round' ||
              item?.unlockType === 'hidden_condition' ||
              item?.unlockType === 'ai_trigger'
                ? item.unlockType
                : 'initial',
            ...(typeof item?.unlockRound === 'number' ? { unlockRound: item.unlockRound } : {}),
            ...(typeof item?.unlockCondition === 'string' && item.unlockCondition
              ? { unlockCondition: item.unlockCondition }
              : {}),
            consumable: Boolean(item?.consumable),
          }))
        : [],
      systemInstruction: String(simWorld.systemInstruction ?? cardData.system_prompt ?? ''),
      worldBook: restoredWb,
      extraWorldBookIds: Array.isArray(simWorld.extraWorldBookIds)
        ? simWorld.extraWorldBookIds.map(String).filter(Boolean)
        : [],
      regexScripts:
        regexScripts.length > 0
          ? regexScripts
          : normalizeImportedRegexScripts(simWorld.regexScripts),
      winLossRules: String(simWorld.winLossRules ?? cardData.scenario ?? ''),
      antiLeak: simWorld.antiLeak !== false,
      ...(simWorld.displaySettings && typeof simWorld.displaySettings === 'object'
        ? { displaySettings: simWorld.displaySettings }
        : {}),
      selectedApiId: '',
      selectedPresetId: '',
      selectedMaskId: '',
      sourceCard: profile.card,
    };
  }

  // Case 2: Standard SillyTavern V1 / V2 / V3 Character Card
  let parsedWorldBook: WorldBook | undefined = importedBook;
  if (!parsedWorldBook && rawData.character_book) {
    try {
      parsedWorldBook = parseSillyTavernWorldBookJson(
        raw,
        `${cardData.name || fallbackName}的世界书`
      );
    } catch {
      parsedWorldBook = undefined;
    }
  }

  const worldBook: WorldBook = parsedWorldBook
    ? {
        ...parsedWorldBook,
        id: createId('sim_wb'),
        isGlobal: false,
        updatedAt: now,
      }
    : {
        id: createId('sim_wb'),
        name: `${cardData.name || fallbackName}的世界书`,
        description: '',
        isGlobal: false,
        tags: [],
        entries: [],
        updatedAt: now,
      };

  const npcDescParts = [
    cardData.description.trim(),
    cardData.personality.trim() ? `【性格特征】\n${cardData.personality.trim()}` : '',
    cardData.mes_example.trim() ? `【对话示例】\n${cardData.mes_example.trim()}` : '',
  ].filter(Boolean);

  const characters =
    npcDescParts.length > 0 || cardData.name.trim()
      ? [
          {
            id: createId('npc'),
            name: cardData.name.trim() || fallbackName,
            description: npcDescParts.join('\n\n'),
          },
        ]
      : [];

  const depthPromptObj =
    ext.depth_prompt && typeof ext.depth_prompt === 'object' ? ext.depth_prompt : null;
  const depthPromptText =
    depthPromptObj && typeof depthPromptObj.prompt === 'string'
      ? depthPromptObj.prompt.trim()
      : '';

  const systemParts = [
    cardData.system_prompt.trim(),
    cardData.scenario.trim() ? `【场景设定】\n${cardData.scenario.trim()}` : '',
    cardData.post_history_instructions.trim()
      ? `【后置指令】\n${cardData.post_history_instructions.trim()}`
      : '',
    depthPromptText ? `【深度提示】\n${depthPromptText}` : '',
  ].filter(Boolean);

  const primaryOpening =
    cardData.first_mes.trim() ||
    (rawAltGreetings.length > 0 ? rawAltGreetings[0] : '') ||
    cardData.scenario.trim();

  const remainingAlternates =
    !cardData.first_mes.trim() && rawAltGreetings.length > 0
      ? rawAltGreetings.slice(1)
      : rawAltGreetings;

  const summary =
    cardData.creator_notes.trim() ||
    summarizeCardDescription(cardData.description) ||
    summarizeCardDescription(cardData.scenario);

  return {
    id: createId('world'),
    name: cardData.name.trim() || fallbackName,
    summary,
    authorNote: cardData.creator_notes.trim(),
    styleOutputNote: '',
    cover: resolvedCover,
    tags: [...(cardData.tags ?? [])].filter(Boolean),
    characters,
    openingSetting: primaryOpening,
    alternateGreetings: remainingAlternates,
    activeGreetingIndex: 0,
    statusBars: [],
    systemInstruction: systemParts.join('\n\n'),
    worldBook,
    extraWorldBookIds: [],
    regexScripts,
    winLossRules: '',
    antiLeak: true,
    selectedApiId: '',
    selectedPresetId: '',
    selectedMaskId: '',
    sourceCard: profile.card,
  };
}

export async function importSimulatorCardFile(file: File): Promise<SimulatorWorldData> {
  const lowerName = file.name.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '') || '导入世界';

  if (lowerName.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    return rawCardToSimulatorWorld(parsed, { fallbackName: baseName });
  }

  if (lowerName.endsWith('.png')) {
    const buffer = await file.arrayBuffer();
    const parsed = await extractCharaJsonFromPngAsync(buffer);
    const dataUrl = await readFileAsDataUrl(file);
    return rawCardToSimulatorWorld(parsed, {
      coverUrl: dataUrl,
      fallbackName: baseName,
    });
  }

  if (lowerName.endsWith('.charx') || lowerName.endsWith('.zip')) {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const cardFile = zip.file('card.json') ?? zip.file(/\/?card\.json$/i)[0];
    if (!cardFile) {
      throw new Error('无效的 CHARX 文件：未找到 card.json');
    }
    const cardText = await cardFile.async('string');
    const rawCard = JSON.parse(cardText) as Record<string, any>;
    const charxRes = await importCharxBundle(buffer);
    return rawCardToSimulatorWorld(rawCard, {
      coverUrl:
        charxRes.profile.avatar && !charxRes.profile.avatar.startsWith('embedded://')
          ? charxRes.profile.avatar
          : undefined,
      fallbackName: baseName,
    });
  }

  if (lowerName.endsWith('.txt')) {
    const text = await file.text();
    const { profile } = parseTextToCharacterProfile(text, baseName);
    return rawCardToSimulatorWorld(profile.card, { fallbackName: baseName });
  }

  if (lowerName.endsWith('.docx')) {
    const buffer = await file.arrayBuffer();
    const text = await extractTextFromDocx(buffer);
    const { profile } = parseTextToCharacterProfile(text, baseName);
    return rawCardToSimulatorWorld(profile.card, { fallbackName: baseName });
  }

  throw new Error('仅支持导入 .png、.json、.charx、.txt 或 .docx 文件');
}

export function buildSimulatorWorldCardPayload(world: SimulatorWorldExportSource): CharacterCard {
  const cleanWorldSettings = {
    id: world.id,
    name: world.name || '未命名世界',
    summary: world.summary || '',
    authorNote: world.authorNote || '',
    defaultPlayerCognition: world.defaultPlayerCognition || '',
    ageRating: world.ageRating === '18+' ? '18+' : 'all',
    styleOutputNote: world.styleOutputNote || '',
    tags: [...world.tags],
    characters: world.characters.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
    })),
    openingSetting: world.openingSetting || '',
    alternateGreetings: Array.isArray(world.alternateGreetings)
      ? [...world.alternateGreetings]
      : [],
    statusBars: world.statusBars.map((s) => ({
      id: s.id,
      label: s.label,
      value: s.value,
    })),
    commandPanels: Array.isArray(world.commandPanels)
      ? world.commandPanels.map((c) => ({ ...c }))
      : [],
    inventoryItems: Array.isArray(world.inventoryItems)
      ? world.inventoryItems.map((item) => ({ ...item }))
      : [],
    systemInstruction: world.systemInstruction || '',
    worldBook: {
      id: world.worldBook.id,
      name: world.worldBook.name,
      description: world.worldBook.description,
      isGlobal: false,
      tags: [...world.worldBook.tags],
      entries: world.worldBook.entries.map((entry) => ({
        ...entry,
        keys: [...entry.keys],
        secondaryKeys: [...entry.secondaryKeys],
      })),
      updatedAt: world.worldBook.updatedAt,
    },
    extraWorldBookIds: Array.isArray(world.extraWorldBookIds) ? [...world.extraWorldBookIds] : [],
    regexScripts: Array.isArray(world.regexScripts)
      ? world.regexScripts.map((r) => ({ ...r }))
      : [],
    winLossRules: world.winLossRules || '',
    antiLeak: world.antiLeak !== false,
    ...(world.displaySettings ? { displaySettings: { ...world.displaySettings } } : {}),
  };

  const characterBook =
    cleanWorldSettings.worldBook.entries.length > 0
      ? buildCharacterBookFromWorldBooks([cleanWorldSettings.worldBook])
      : undefined;

  const npcSummary = cleanWorldSettings.characters
    .filter((c) => c.name.trim() || c.description.trim())
    .map((c) => `${c.name || '未命名角色'}：${c.description}`)
    .join('\n');

  const card = createDefaultCharacterCard('chara_card_v3');
  card.data.name = cleanWorldSettings.name;
  card.data.description = cleanWorldSettings.summary;
  card.data.personality = npcSummary;
  card.data.scenario = cleanWorldSettings.winLossRules;
  card.data.first_mes = cleanWorldSettings.openingSetting;
  card.data.alternate_greetings = [...cleanWorldSettings.alternateGreetings];
  card.data.system_prompt = cleanWorldSettings.systemInstruction;
  card.data.tags = [...cleanWorldSettings.tags];
  if (characterBook) {
    card.data.character_book = characterBook;
  }
  card.data.extensions = {
    ...(world.sourceCard?.data?.extensions ?? {}),
    ...(cleanWorldSettings.regexScripts.length > 0
      ? { regex_scripts: cleanWorldSettings.regexScripts }
      : {}),
    simulator_world: cleanWorldSettings,
  };
  return card;
}

export function exportSimulatorWorldJson(world: SimulatorWorldExportSource) {
  const payload = buildSimulatorWorldCardPayload(world);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const safeName = (world.name || 'simulator_world').replace(/[\\/:*?"<>|]/g, '_');
  triggerDownload(blob, `${safeName}.json`);
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildPngTextChunk(keyword: string, textValue: string): Uint8Array {
  const typeBytes = new TextEncoder().encode('tEXt');
  const keyBytes = new TextEncoder().encode(keyword);
  const valBytes = new TextEncoder().encode(textValue);
  const dataLen = keyBytes.length + 1 + valBytes.length;

  const chunk = new Uint8Array(8 + dataLen + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, dataLen, false);
  chunk.set(typeBytes, 4);
  chunk.set(keyBytes, 8);
  chunk[8 + keyBytes.length] = 0;
  chunk.set(valBytes, 8 + keyBytes.length + 1);

  const crc = computeCrc32(chunk.subarray(4, 8 + dataLen));
  view.setUint32(8 + dataLen, crc, false);
  return chunk;
}

function injectMetadataIntoPng(pngBytes: Uint8Array, jsonString: string): Uint8Array {
  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (pngBytes.length < 8 || !sig.every((b, idx) => pngBytes[idx] === b)) {
    throw new Error('无效的 PNG 图像数据');
  }

  let offset = 8;
  let iendOffset = pngBytes.length;
  while (offset + 8 <= pngBytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      pngBytes[offset + 4],
      pngBytes[offset + 5],
      pngBytes[offset + 6],
      pngBytes[offset + 7]
    );
    if (type === 'IEND') {
      iendOffset = offset;
      break;
    }
    offset = offset + 8 + length + 4;
  }

  const base64Payload = encodeUtf8Base64(jsonString);
  const charaChunk = buildPngTextChunk('chara', base64Payload);
  const ccv3Chunk = buildPngTextChunk('ccv3', base64Payload);

  const result = new Uint8Array(pngBytes.length + charaChunk.length + ccv3Chunk.length);
  result.set(pngBytes.subarray(0, iendOffset), 0);
  result.set(charaChunk, iendOffset);
  result.set(ccv3Chunk, iendOffset + charaChunk.length);
  result.set(pngBytes.subarray(iendOffset), iendOffset + charaChunk.length + ccv3Chunk.length);
  return result;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('封面图加载失败'));
    img.src = src;
  });
}

async function renderSimulatorWorldCoverPng(world: SimulatorWorldExportSource): Promise<Uint8Array> {
  const width = 512;
  const height = 680;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法创建导出画布');
  }

  ctx.fillStyle = '#FBF8F2';
  ctx.fillRect(0, 0, width, height);

  if (world.cover) {
    try {
      const img = await loadImageElement(world.cover);
      const scale = Math.max(width / img.width, height / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (width - drawW) / 2;
      const dy = (height - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } catch {
      // Fallback to clean text card below
      ctx.fillStyle = '#E8EEF3';
      ctx.fillRect(24, 24, width - 48, height - 48);
    }
  } else {
    ctx.fillStyle = '#E8EEF3';
    ctx.fillRect(24, 24, width - 48, height - 48);
    ctx.strokeStyle = '#C9D6E2';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, width - 48, height - 48);

    ctx.fillStyle = '#2F3A44';
    ctx.font = '600 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(world.name || '未命名世界', width / 2, height / 2 - 12, width - 96);

    if (world.summary) {
      ctx.fillStyle = '#5F778D';
      ctx.font = '400 18px sans-serif';
      ctx.fillText(world.summary.slice(0, 26), width / 2, height / 2 + 32, width - 96);
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('生成 PNG 图片失败'));
    }, 'image/png');
  });
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

export async function exportSimulatorWorldPng(world: SimulatorWorldExportSource): Promise<void> {
  const payload = buildSimulatorWorldCardPayload(world);
  const jsonString = JSON.stringify(payload);
  const basePngBytes = await renderSimulatorWorldCoverPng(world);
  const finalPngBytes = injectMetadataIntoPng(basePngBytes, jsonString);
  const blob = new Blob([finalPngBytes.buffer as ArrayBuffer], { type: 'image/png' });
  const safeName = (world.name || 'simulator_world').replace(/[\\/:*?"<>|]/g, '_');
  triggerDownload(blob, `${safeName}.png`);
}


