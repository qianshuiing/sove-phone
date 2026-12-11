import type {
  AiSummarySettings,
  ChatApiProfile,
  ShopMenuItem,
  StudyLanguage,
  StudyWordDeck,
  StudyWordEntry,
  StudyWordLevel,
  VoiceApiSettings,
} from '../types/models';
import { synthesizeSpeechViaApi } from './mediaApiEngine';
import { requestToolboxSdkAiAsk } from './toolboxEngine';

export const STUDY_LEVEL_LABELS: Record<StudyWordLevel, string> = {
  1: 'Lv.1 基础入门',
  2: 'Lv.2 日常常用',
  3: 'Lv.3 核心进阶',
  4: 'Lv.4 高阶精选',
};

export const BUILTIN_STUDY_DECKS: StudyWordDeck[] = [
  {
    id: 'deck_ja_gojuon',
    name: '五十音图假名认读',
    language: 'ja',
    level: 1,
    category: 'builtin',
    description: '46 清音平假名 · 片假名与罗马音配对认读',
    createdAt: 1,
  },
  {
    id: 'deck_ja_daily',
    name: '日语日常常用词 (N5-N4)',
    language: 'ja',
    level: 2,
    category: 'builtin',
    description: '高实用度日常问候、生活、情绪与动作词汇',
    createdAt: 2,
  },
  {
    id: 'deck_ja_n3',
    name: '日语核心进阶 (N3+)',
    language: 'ja',
    level: 3,
    category: 'builtin',
    description: '书面与进阶口语常用词汇，适合店铺高单价菜单',
    createdAt: 3,
  },
  {
    id: 'deck_en_daily',
    name: '英语基础日常高频词',
    language: 'en',
    level: 1,
    category: 'builtin',
    description: '生活常用基础高频词，零压力上手开店与消消乐',
    createdAt: 4,
  },
  {
    id: 'deck_en_cet',
    name: '英语四六级核心词汇',
    language: 'en',
    level: 3,
    category: 'builtin',
    description: '四六级与高阶阅读高频词，搭配进阶菜单收益翻倍',
    createdAt: 5,
  },
];

const GOJUON_ROWS: Array<[string, string, string]> = [
  ['あ', 'ア', 'a'], ['い', 'イ', 'i'], ['う', 'ウ', 'u'], ['え', 'エ', 'e'], ['お', 'オ', 'o'],
  ['か', 'カ', 'ka'], ['き', 'キ', 'ki'], ['く', 'ク', 'ku'], ['け', 'ケ', 'ke'], ['こ', 'コ', 'ko'],
  ['さ', 'サ', 'sa'], ['し', 'シ', 'shi'], ['す', 'ス', 'su'], ['せ', 'セ', 'se'], ['そ', 'ソ', 'so'],
  ['た', 'タ', 'ta'], ['ち', 'チ', 'chi'], ['つ', 'ツ', 'tsu'], ['て', 'テ', 'te'], ['と', 'ト', 'to'],
  ['な', 'ナ', 'na'], ['に', 'ニ', 'ni'], ['ぬ', 'ヌ', 'nu'], ['ね', 'ネ', 'ne'], ['の', 'ノ', 'no'],
  ['は', 'ハ', 'ha'], ['ひ', 'ヒ', 'hi'], ['ふ', 'フ', 'fu'], ['へ', 'ヘ', 'he'], ['ほ', 'ホ', 'ho'],
  ['ま', 'マ', 'ma'], ['み', 'ミ', 'mi'], ['む', 'ム', 'mu'], ['め', 'メ', 'me'], ['も', 'モ', 'mo'],
  ['や', 'ヤ', 'ya'], ['ゆ', 'ユ', 'yu'], ['よ', 'ヨ', 'yo'],
  ['ら', 'ラ', 'ra'], ['り', 'リ', 'ri'], ['る', 'ル', 'ru'], ['れ', 'レ', 're'], ['ろ', 'ロ', 'ro'],
  ['わ', 'ワ', 'wa'], ['を', 'ヲ', 'wo'], ['ん', 'ン', 'n'],
];

const JA_DAILY_ROWS: Array<[string, string, string, string, string, StudyWordLevel]> = [
  ['おはよう', 'ohayou', '早上好', 'おはようございます。', '早上好。', 1],
  ['ありがとう', 'arigatou', '谢谢', '手伝ってくれてありがとう。', '谢谢你帮我。', 1],
  ['すみません', 'sumimasen', '不好意思 / 请问', 'すみません、駅はどこですか。', '请问车站在哪里？', 1],
  ['約束', 'やくそく (yakusoku)', '约定', '明日の約束を忘れないでね。', '别忘了明天的约定哦。', 1],
  ['時間', 'じかん (jikan)', '时间', '今日はあまり時間がありません。', '今天不太有时间。', 1],
  ['気持ち', 'きもち (kimochi)', '心情 / 感受', '今の気持ちを教えて。', '告诉我你现在的心情。', 1],
  ['友達', 'ともだち (tomodachi)', '朋友', '週末に友達と映画を見ます。', '周末和朋友去看电影。', 1],
  ['天気', 'てんき (tenki)', '天气', '今日はとてもいい天気ですね。', '今天天气真好啊。', 1],
  ['写真', 'しゃしん (shashin)', '照片', 'ここで一緒に写真を撮りましょう。', '我们在这里一起拍张照吧。', 1],
  ['音楽', 'おんがく (ongaku)', '音乐', '夜に静かな音楽を聴きます。', '晚上听安静的音乐。', 1],
  ['勉強', 'べんきょう (benkyou)', '学习', '毎日少しずつ日本語を勉強する。', '每天学一点点日语。', 1],
  ['大丈夫', 'だいじょうぶ (daijoubu)', '没关系 / 不要紧', 'ゆっくりで大丈夫ですよ。', '慢一点也没关系哦。', 1],
  ['準備', 'じゅんび (junbi)', '准备', 'お出かけの準備ができました。', '出门的准备做好了。', 2],
  ['季節', 'きせつ (kisetsu)', '季节', '春は一番好きな季節です。', '春天是我最喜欢的季节。', 2],
  ['安心', 'あんしん (anshin)', '安心 / 放心', 'その言葉を聞いて安心しました。', '听到这句话我就放心了。', 2],
  ['応援', 'おうえん (ouen)', '加油 / 应援', 'いつでもあなたを応援しています。', '我随时都在为你加油。', 2],
  ['丁寧', 'ていねい (teinei)', '礼貌 / 仔细', 'とても丁寧に教えてくれた。', '非常耐心地教了我。', 2],
  ['大切', 'たいせつ (taisetsu)', '重要 / 珍惜', '毎日の積み重ねが大切です。', '每天的积累很重要。', 2],
  ['経験', 'けいけん (keiken)', '经验', 'いい経験になりました。', '这是一次很好的经验。', 2],
  ['秘密', 'ひみつ (himitsu)', '秘密', 'これは二人だけの秘密だよ。', '这是只属于我们两个人的秘密哦。', 2],
  ['笑顔', 'えがお (egao)', '笑容', 'あなたの笑顔を見ると元気が出る。', '看到你的笑容就会充满干劲。', 2],
  ['努力', 'どりょく (doryoku)', '努力', 'これまでの努力が実を結んだ。', '至今为止的努力结出了果实。', 2],
  ['記憶', 'きおく (kioku)', '记忆', '楽しい記憶はずっと残ります。', '快乐的记忆会一直留存。', 2],
  ['夢中', 'むちゅう (muchuu)', '沉迷 / 专心致志', 'ゲームに夢中になってしまった。', '玩游戏玩得太投入了。', 2],
];

const JA_N3_ROWS: Array<[string, string, string, string, string, StudyWordLevel]> = [
  ['雰囲気', 'ふんいき (funiki)', '氛围 / 气氛', 'この店は落ち着いた雰囲気だ。', '这家店的氛围很沉稳舒适。', 3],
  ['印象', 'いんしょう (inshou)', '印象', '初対面の印象がとても良かった。', '初次见面的印象非常好。', 3],
  ['偶然', 'ぐうぜん (guuzen)', '偶然', '駅で偶然昔の後輩に会った。', '在车站偶然遇到了以前的学弟。', 3],
  ['想像', 'そうぞう (souzou)', '想象', '想像以上に素敵な場所だった。', '比想象中还要棒的地方。', 3],
  ['感謝', 'かんしゃ (kansha)', '感谢', '心の底から感謝しています。', '打从心底感谢你。', 3],
  ['緊張', 'きんちょう (kinchou)', '紧张', '本番前は誰でも緊張するよ。', '正式上场前谁都会紧张的。', 3],
  ['成長', 'せいちょう (seichou)', '成长', '少しずつ成長していると感じる。', '能感受到自己在一点点成长。', 3],
  ['選択', 'せんたく (sentaku)', '选择', '後悔しない選択をしたい。', '想做出不后悔的选择。', 3],
  ['期待', 'きたい (kitai)', '期待', '次の展開に期待が高まる。', '对接下来的发展越来越期待。', 3],
  ['表現', 'ひょうげん (hyougen)', '表达 / 表现', '自分の気持ちを言葉で表現する。', '用语言表达自己的心情。', 3],
  ['習慣', 'しゅうかん (shuukan)', '习惯', '早起きの習慣が身についた。', '养成了早起的习惯。', 3],
  ['確認', 'かくにん (kakunin)', '确认', '出発前にもう一度確認しよう。', '出发前再确认一遍吧。', 3],
  ['憧れ', 'あこがれ (akogare)', '憧憬 / 向往', '海辺の暮らしに憧れている。', '憧憬海边的生活。', 4],
  ['余韻', 'よいん (yoin)', '余韵', '静かな余韻が心に残った。', '静谧的余韵留在了心底。', 4],
  ['達成感', 'たっせいかん (tasseikan)', '成就感', '目標をクリアして達成感がある。', '完成目标后很有成就感。', 4],
  ['好奇心', 'こうきしん (koukishin)', '好奇心', '好奇心を大切にしたい。', '想珍惜这份好奇心。', 4],
  ['信頼', 'しんらい (shinrai)', '信赖', '長年の付き合いで深い信頼がある。', '多年的相处建立了深厚的信赖。', 4],
  ['気配り', 'きくばり (kikubari)', '体贴 / 周到照顾', '彼女の細やかな気配りに助かった。', '多亏了她无微不至的关照。', 4],
];

const EN_DAILY_ROWS: Array<[string, string, string, string, string, StudyWordLevel]> = [
  ['morning', '/ˈmɔːrnɪŋ/', '早晨 / 上午', 'Good morning, ready for a new day?', '早安，准备好迎接新的一天了吗？', 1],
  ['gentle', '/ˈdʒentl/', '温柔的 / 温和的', 'She spoke in a gentle voice.', '她用温柔的声音说话。', 1],
  ['promise', '/ˈprɒmɪs/', '承诺 / 约定', 'Keep your promise to study today.', '遵守今天学习的约定吧。', 1],
  ['smile', '/smaɪl/', '微笑', 'A warm smile brightens the shop.', '温暖的微笑能照亮整家小店。', 1],
  ['memory', '/ˈmeməri/', '记忆 / 回忆', 'Good sleep helps your memory.', '好好睡觉有助于增强记忆力。', 1],
  ['cozy', '/ˈkəʊzi/', '温暖舒适的', 'The corner cafe feels warm and cozy.', '街角咖啡屋让人觉得暖融融的很惬意。', 1],
  ['weather', '/ˈweðər/', '天气', 'The weather is sunny and mild.', '今天天气晴朗又温和。', 1],
  ['listen', '/ˈlɪsn/', '倾听 / 听', 'Listen carefully to the pronunciation.', '仔细听一下单词的发音。', 1],
  ['habit', '/ˈhæbɪt/', '习惯', 'Small daily habits make big changes.', '每天的小习惯会带来大改变。', 1],
  ['corner', '/ˈkɔːrnər/', '角落 / 街角', 'Our stall opened on a quiet corner.', '我们的小摊开在安静的街角。', 1],
  ['journey', '/ˈdʒɜːrni/', '旅程', 'Learning a language is a fun journey.', '学外语是一段有趣的旅程。', 1],
  ['bright', '/braɪt/', '明亮的 / 聪明的', 'Lanterns glow bright at dusk.', '黄昏时分小灯笼亮起暖光。', 1],
  ['curious', '/ˈkjʊəriəs/', '好奇的', 'Stay curious about new words.', '对新单词保持好奇心吧。', 2],
  ['patient', '/ˈpeɪʃnt/', '耐心的', 'Be patient when reviewing mistakes.', '复习错题时要保持耐心。', 2],
  ['steady', '/ˈstedi/', '稳定的 / 扎实的', 'Slow and steady wins the race.', '稳扎稳打才能走到最后。', 2],
  ['relax', '/rɪˈlæks/', '放松', 'Take a short break and relax.', '稍微休息一下放松心情。', 2],
  ['comfort', '/ˈkʌmfərt/', '安慰 / 舒适', 'Warm food brings instant comfort.', '热乎乎的食物能瞬间治愈人心。', 2],
  ['whisper', '/ˈwɪspər/', '低语 / 悄悄话', 'The breeze carries a soft whisper.', '微风带来轻柔的细语。', 2],
  ['harvest', '/ˈhɑːrvɪst/', '收获', 'Every quiz adds to your harvest.', '每次答题都是积累收获。', 2],
  ['sparkle', '/ˈspɑːrkl/', '闪耀 / 闪烁', 'Stars sparkle above the workshop.', '星星在工坊上方闪烁。', 2],
  ['gather', '/ˈɡæðər/', '聚集 / 收集', 'Guests gather around the warm counter.', '客人们围聚在温暖的吧台旁。', 2],
  ['delight', '/dɪˈlaɪt/', '欣喜 / 快乐', 'The dessert brought pure delight.', '这道甜点带来了满满的喜悦。', 2],
  ['cherish', '/ˈtʃerɪʃ/', '珍惜', 'Cherish every quiet afternoon.', '珍惜每一个宁静的午后。', 2],
  ['sincere', '/sɪnˈsɪər/', '真诚的', 'Thank you for your sincere support.', '感谢你真诚的支持。', 2],
];

const EN_CET_ROWS: Array<[string, string, string, string, string, StudyWordLevel]> = [
  ['acquire', '/əˈkwaɪər/', '获得 / 习得', 'Children acquire vocabulary naturally.', '孩子会自然地习得词汇。', 3],
  ['fluent', '/ˈfluːənt/', '流利的', 'Practice daily to become fluent.', '每天练习就能说得越来越流利。', 3],
  ['persuade', '/pərˈsweɪd/', '说服 / 劝说', 'He tried to persuade his friend to join.', '他试着说服朋友一起加入。', 3],
  ['maintain', '/meɪnˈteɪn/', '维持 / 保养', 'Maintain a calm rhythm while answering.', '答题时保持冷静的节奏。', 3],
  ['obvious', '/ˈɒbviəs/', '明显的', 'The improvement in accuracy is obvious.', '正确率的提升非常明显。', 3],
  ['efficient', '/ɪˈfɪʃnt/', '高效的', 'Flashcards offer an efficient review method.', '词卡是一种高效的复习方式。', 3],
  ['hesitate', '/ˈhezɪteɪt/', '犹豫', 'Do not hesitate to click for a hint.', '遇到卡壳别犹豫，点一下提示吧。', 3],
  ['essential', '/ɪˈsenʃl/', '必不可少的 / 核心的', 'Core verbs are essential for speaking.', '核心动词对口语必不可少。', 3],
  ['grasp', '/ɡrɑːsp/', '掌握 / 抓住', 'Grasp the main idea before translating.', '翻译前先抓住主旨。', 3],
  ['adapt', '/əˈdæpt/', '适应 / 改编', 'Adapt quickly to new challenges.', '快速适应新的挑战。', 3],
  ['achieve', '/əˈtʃiːv/', '实现 / 达到', 'You can achieve your goal step by step.', '你可以一步步实现目标。', 3],
  ['observe', '/əbˈzɜːrv/', '观察 / 遵守', 'Observe how the word is used in context.', '观察这个词在例句里的用法。', 3],
  ['resilient', '/rɪˈzɪliənt/', '有韧性的 / 恢复力强的', 'Resilient learners bounce back from errors.', '有韧性的学习者不怕做错题。', 4],
  ['serendipity', '/ˌserənˈdɪpəti/', '意外的美好发现', 'Finding a favorite word feels like serendipity.', '偶然遇见喜欢的词就像一场小确幸。', 4],
  ['eloquent', '/ˈeləkwənt/', '雄辩的 / 富有表现力的', 'She gave an eloquent speech.', '她发表了一场富有感染力的演讲。', 4],
  ['nostalgia', '/nɒˈstældʒə/', '怀旧 / 眷恋', 'The old bakery evokes sweet nostalgia.', '老面包屋唤起了甜蜜的怀旧感。', 4],
  ['persevere', '/ˌpɜːrsɪˈvɪər/', '坚持不懈', 'Persevere through tough vocabulary sets.', '遇到难词组也要坚持下去。', 4],
  ['vivid', '/ˈvɪvɪd/', '生动的 / 鲜明的', 'Paint a vivid image to remember the word.', '在脑海里勾勒生动画面来记单词。', 4],
];

export const BUILTIN_STUDY_WORDS: StudyWordEntry[] = [
  ...GOJUON_ROWS.map(([hira, kata, romaji], idx) => ({
    id: `w_ja_gojuon_${idx}`,
    language: 'ja' as const,
    word: hira,
    reading: `片假名 ${kata} · ${romaji}`,
    meaning: `${kata} (${romaji})`,
    level: 1 as StudyWordLevel,
    deckId: 'deck_ja_gojuon',
  })),
  ...JA_DAILY_ROWS.map(([word, reading, meaning, example, exampleMeaning, level], idx) => ({
    id: `w_ja_daily_${idx}`,
    language: 'ja' as const,
    word,
    reading,
    meaning,
    example,
    exampleMeaning,
    level,
    deckId: 'deck_ja_daily',
  })),
  ...JA_N3_ROWS.map(([word, reading, meaning, example, exampleMeaning, level], idx) => ({
    id: `w_ja_n3_${idx}`,
    language: 'ja' as const,
    word,
    reading,
    meaning,
    example,
    exampleMeaning,
    level,
    deckId: 'deck_ja_n3',
  })),
  ...EN_DAILY_ROWS.map(([word, reading, meaning, example, exampleMeaning, level], idx) => ({
    id: `w_en_daily_${idx}`,
    language: 'en' as const,
    word,
    reading,
    meaning,
    example,
    exampleMeaning,
    level,
    deckId: 'deck_en_daily',
  })),
  ...EN_CET_ROWS.map(([word, reading, meaning, example, exampleMeaning, level], idx) => ({
    id: `w_en_cet_${idx}`,
    language: 'en' as const,
    word,
    reading,
    meaning,
    example,
    exampleMeaning,
    level,
    deckId: 'deck_en_cet',
  })),
];

export const SHOP_MENU_CATALOG: ShopMenuItem[] = [
  {
    id: 'menu_bun',
    name: '元气蒸笼小包',
    categoryLabel: '基础热食',
    minLevel: 1,
    basePrice: 12,
    unlockCost: 0,
    dishKind: 'bun',
  },
  {
    id: 'menu_latte',
    name: '云朵烤奶拿铁',
    categoryLabel: '基础饮品',
    minLevel: 1,
    basePrice: 15,
    unlockCost: 0,
    dishKind: 'latte',
  },
  {
    id: 'menu_cake',
    name: '草莓奶油千层',
    categoryLabel: '进阶甜点',
    minLevel: 2,
    basePrice: 24,
    unlockCost: 60,
    dishKind: 'cake',
  },
  {
    id: 'menu_ramen',
    name: '暖汤厚切拉面',
    categoryLabel: '进阶主食',
    minLevel: 2,
    basePrice: 28,
    unlockCost: 90,
    dishKind: 'ramen',
  },
  {
    id: 'menu_bento',
    name: '和风星光便当',
    categoryLabel: '核心招牌',
    minLevel: 3,
    basePrice: 40,
    unlockCost: 150,
    dishKind: 'bento',
  },
  {
    id: 'menu_parfait',
    name: '樱花蜜桃芭菲',
    categoryLabel: '核心甜品',
    minLevel: 3,
    basePrice: 44,
    unlockCost: 190,
    dishKind: 'parfait',
  },
  {
    id: 'menu_steak',
    name: '招牌炙烤厚排',
    categoryLabel: '高阶私房',
    minLevel: 4,
    basePrice: 62,
    unlockCost: 260,
    dishKind: 'steak',
  },
  {
    id: 'menu_tea',
    name: '四季果香双人茶',
    categoryLabel: '高阶茶歇',
    minLevel: 4,
    basePrice: 68,
    unlockCost: 300,
    dishKind: 'tea',
  },
];

export const SHOP_TIER_INFO: Record<
  1 | 2 | 3,
  { name: string; subtitle: string; upgradeCost: number; tipBonus: number }
> = {
  1: {
    name: 'Lv.1 奶油街角小摊',
    subtitle: '香气飘满巷口的温馨手推餐车',
    upgradeCost: 0,
    tipBonus: 0,
  },
  2: {
    name: 'Lv.2 原木暖灯小馆',
    subtitle: '温暖玻璃橱窗与舒心堂食座位',
    upgradeCost: 140,
    tipBonus: 6,
  },
  3: {
    name: 'Lv.3 繁华双层美食工坊',
    subtitle: '二楼露台灯串与百味甜咸招牌厨房',
    upgradeCost: 340,
    tipBonus: 15,
  },
};

function splitCsvRow(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export function parseWordImportText(params: {
  rawText: string;
  language: StudyLanguage;
  level: StudyWordLevel;
  deckId: string;
}): StudyWordEntry[] {
  const lines = params.rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const entries: StudyWordEntry[] = [];
  const headerWords = new Set(['word', '单词', '词语', '假名', '词汇', 'term']);

  lines.forEach((line, idx) => {
    let cols: string[] = [];
    if (line.includes('\t')) {
      cols = line.split('\t').map((c) => c.trim());
    } else if (line.includes('|')) {
      cols = line.split('|').map((c) => c.trim());
    } else if (line.includes(',')) {
      cols = splitCsvRow(line);
    } else if (line.includes('：')) {
      cols = line.split('：').map((c) => c.trim());
    } else if (line.includes(':')) {
      const splitAt = line.indexOf(':');
      cols = [line.slice(0, splitAt).trim(), line.slice(splitAt + 1).trim()];
    } else if (/\s+-\s+/.test(line)) {
      cols = line.split(/\s+-\s+/).map((c) => c.trim());
    }

    cols = cols.filter((c) => c.length > 0);
    if (cols.length < 2) return;
    if (idx === 0 && headerWords.has(cols[0].toLowerCase())) return;

    const word = cols[0];
    let reading: string | undefined;
    let meaning = '';
    let example: string | undefined;

    if (cols.length === 2) {
      meaning = cols[1];
    } else if (cols.length === 3) {
      reading = cols[1];
      meaning = cols[2];
    } else {
      reading = cols[1];
      meaning = cols[2];
      example = cols.slice(3).join(' ');
    }

    if (!word || !meaning) return;
    entries.push({
      id: `w_custom_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      language: params.language,
      word,
      reading: reading || undefined,
      meaning,
      example,
      level: params.level,
      deckId: params.deckId,
    });
  });

  return entries;
}

export async function generateStudyDeckWithAi(params: {
  topic: string;
  language: StudyLanguage;
  level: StudyWordLevel;
  count: number;
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
}): Promise<
  | { ok: true; deckName: string; words: Omit<StudyWordEntry, 'id' | 'deckId'>[] }
  | { ok: false; error: string }
> {
  const topic = params.topic.trim();
  if (!topic) {
    return { ok: false, error: '请先输入想生成的主题或场景（例如：餐厅点餐 / 机场出行）' };
  }

  const langName = params.language === 'ja' ? '日语' : '英语';
  const readingHint =
    params.language === 'ja'
      ? '平假名与罗马音（例如：カフェ (kafe)）'
      : '音标（例如：/ˈkɒfi/）';
  const levelHint = STUDY_LEVEL_LABELS[params.level];

  const prompt = [
    `请根据主题「${topic}」生成 ${params.count} 个实用的${langName}词汇（难度：${levelHint}）。`,
    `严格只返回纯 JSON 对象，不要附加 markdown 说明文字：`,
    `{`,
    `  "deckName": "简短词单名称",`,
    `  "words": [`,
    `    {`,
    `      "word": "${langName}单词",`,
    `      "reading": "${readingHint}",`,
    `      "meaning": "简洁准确的中文释义",`,
    `      "example": "一句自然好用的${langName}例句",`,
    `      "exampleMeaning": "例句中文翻译"`,
    `    }`,
    `  ]`,
    `}`,
  ].join('\n');

  const res = await requestToolboxSdkAiAsk({
    prompt,
    systemPrompt: `你是专业且精炼的外语词库出题助手，只输出标准 JSON。`,
    settings: params.settings,
    profile: params.profile,
  });

  if (!res.ok) return res;

  try {
    const fenceMatch = res.text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const jsonText = (fenceMatch ? fenceMatch[1] : res.text).trim();
    const parsed = JSON.parse(jsonText) as {
      deckName?: string;
      words?: Array<{
        word?: string;
        reading?: string;
        meaning?: string;
        example?: string;
        exampleMeaning?: string;
      }>;
    };

    const rawWords = Array.isArray(parsed.words) ? parsed.words : [];
    const cleanWords: Omit<StudyWordEntry, 'id' | 'deckId'>[] = rawWords
      .filter((w) => w && typeof w.word === 'string' && w.word.trim() && typeof w.meaning === 'string' && w.meaning.trim())
      .map((w) => ({
        language: params.language,
        word: w.word!.trim(),
        reading: typeof w.reading === 'string' && w.reading.trim() ? w.reading.trim() : undefined,
        meaning: w.meaning!.trim(),
        example: typeof w.example === 'string' && w.example.trim() ? w.example.trim() : undefined,
        exampleMeaning:
          typeof w.exampleMeaning === 'string' && w.exampleMeaning.trim()
            ? w.exampleMeaning.trim()
            : undefined,
        level: params.level,
      }));

    if (cleanWords.length === 0) {
      return { ok: false, error: '模型未能生成有效词条，请换个主题或重试' };
    }

    return {
      ok: true,
      deckName: (parsed.deckName || `${topic} · ${langName}`).trim().slice(0, 28),
      words: cleanWords,
    };
  } catch {
    return { ok: false, error: 'AI 返回的词单格式解析失败，请重试一次' };
  }
}

export async function askBaizeMemoryTip(params: {
  entry: StudyWordEntry;
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
}): Promise<{ ok: true; tipText: string } | { ok: false; error: string }> {
  const { entry } = params;
  const langName = entry.language === 'ja' ? '日语' : '英语';
  const prompt = [
    `单词/假名：${entry.word}`,
    entry.reading ? `读音参考：${entry.reading}` : '',
    `中文意思：${entry.meaning}`,
    `请用粉白小神兽学习精灵「白泽」的可爱温柔口吻，给出：`,
    `1. 一句特别好记的联想记忆法/谐音小技巧；`,
    `2. 一句简单自然的${langName}实用例句（附中文翻译）。`,
    `整体控制在 120 字以内，不要使用 Markdown 标题。`,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await requestToolboxSdkAiAsk({
    prompt,
    systemPrompt:
      '你是粉白配色、长着瑞兽小角与绒耳的可爱 Q 版学习精灵“白泽”，负责用轻快、温柔、好记的方式帮用户记单词，语气可爱自然但不啰嗦。',
    settings: params.settings,
    profile: params.profile,
  });

  if (!res.ok) return res;
  return { ok: true, tipText: res.text };
}

const ttsAudioCache = new Map<string, string>();
let activeTtsAudio: HTMLAudioElement | null = null;

export async function speakStudyWord(params: {
  text: string;
  language: StudyLanguage;
  preferVoiceApi?: boolean;
  voiceApiSettings?: VoiceApiSettings;
}): Promise<{ ok: boolean; notice?: string }> {
  const cleanText = params.text.trim();
  if (!cleanText) return { ok: false, notice: '没有可朗读的文本' };

  if (activeTtsAudio) {
    activeTtsAudio.pause();
    activeTtsAudio = null;
  }

  if (
    params.preferVoiceApi &&
    params.voiceApiSettings?.enabled &&
    params.voiceApiSettings.apiUrl.trim() &&
    params.voiceApiSettings.apiKey.trim()
  ) {
    const cacheKey = `${params.language}::${cleanText}`;
    let audioUrl = ttsAudioCache.get(cacheKey);
    if (!audioUrl) {
      const apiRes = await synthesizeSpeechViaApi(params.voiceApiSettings, cleanText);
      if (apiRes.ok) {
        audioUrl = apiRes.audioUrl;
        ttsAudioCache.set(cacheKey, audioUrl);
      }
    }
    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        activeTtsAudio = audio;
        await audio.play();
        return { ok: true };
      } catch {
        // Fall through to native Web Speech API
      }
    }
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { ok: false, notice: '当前浏览器不支持语音朗读功能' };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const targetLang = params.language === 'ja' ? 'ja-JP' : 'en-US';
    utterance.lang = targetLang;
    utterance.rate = params.language === 'ja' ? 0.92 : 0.96;

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = params.language === 'ja' ? 'ja' : 'en';
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.toLowerCase())) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    window.speechSynthesis.speak(utterance);
    if (voices.length > 0 && !matchedVoice && params.language === 'ja') {
      return { ok: true, notice: '已尝试系统朗读；若设备未装日语语音包可能无声' };
    }
    return { ok: true };
  } catch {
    return { ok: false, notice: '调用系统朗读失败，请检查设备语音设置' };
  }
}
