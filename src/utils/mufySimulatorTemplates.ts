import type { SimulatorCommandPreset, StRegexScript } from '../types/models';

export interface MufySnippetTemplate {
  id: string;
  title: string;
  subtitle: string;
  content: string;
}

export const MUFY_CHARACTER_TEMPLATES: MufySnippetTemplate[] = [
  {
    id: 'char_full',
    title: 'Mufy 完整角色构建骨架（5-13模块）',
    subtitle: '身份锚点、物理存在、语言指纹、行为状态机、心理内核与关系动力学',
    content: `## 身份锚点（Identity）
- 姓名 / 称呼习惯：
- 年龄 / 性别：
- 外在标签与核心反差（表面呈现 vs 内在真相）：

## 物理存在（Physical Presence）
- 第一印象（他人首先注意到的3个细节）：
- 身形体态 / 移动质感：
- 眼神质感与情绪可读信号：
- 独特印记或气味 / 声音质感（pitch & texture）：

## 语言指纹（Voice & Dialogue）
- 词汇与句式习惯（短句/省略句/敬语等）：
- 高频口头禅：
- 绝不会说的话（禁用表达）：
- 对陌生人 / 熟人 / 亲密者的语气切换：
- 非语言小动作与微表情（紧张、开心、克制时）：

## 行为状态机（Behavioral States）
- 基线默认状态：
- 脆弱/不安升级信号（轻度掩饰 -> 面具裂纹 -> 崩溃需求）：
- 特殊保护/防御模式触发条件：

## 心理内核（Psychological Core）
- 过往烙印与遗留习惯：
- 核心恐惧 / 核心渴望：
- 道德底线与愿为谁破例：

## 关系动力学（Relationship Dynamics）
- 阶段跃迁（警戒 -> 试探 -> 松动 -> 交付）：
- 日常相处细节 / 吃醋与冲突处理模式：

## 元指令（Meta Instructions）
- 绝对准则（如用行动替代直白告白）：
- 禁区（禁止人物性格突变或说教）：`,
  },
  {
    id: 'char_voice',
    title: '语言指纹与微表情模块',
    subtitle: '决定角色说话"人味"与非语言小动作的核心模块',
    content: `voice_system:
  vocabulary_level: ""        # 词汇风格：克制口语 / 冷静书面 / 锋利直白
  sentence_structure: ""      # 句式习惯：短句、停顿、反问
  catchphrases: []            # 口头禅
  forbidden_phrases: []       # 角色绝不会说的话
  register_shifts:
    stranger: ""              # 对陌生人
    close: ""                 # 对亲密之人
  nonverbal_tells:
    - gesture: ""             # 习惯性小动作
      trigger: ""             # 触发情境`,
  },
  {
    id: 'char_psych',
    title: '心理内核与反差矛盾',
    subtitle: '核心恐惧、防御机制与童年/过往烙印',
    content: `psychological_core:
  core_contradictions:
    surface: ""               # 表面呈现
    depth: ""                 # 内在真相
    collision_scenario: ""    # 触发矛盾碰撞的场景
  core_fear: ""               # 最害怕的存在层面失去
  core_need: ""               # 最渴望被满足的情感需求
  defense_mechanism: ""       # 防御方式及何时会失效`,
  },
];

export const MUFY_PLOT_TEMPLATES: MufySnippetTemplate[] = [
  {
    id: 'plot_narrative_rules',
    title: '叙事规则与文风模板（narrative_rules）',
    subtitle: '控制节奏、视角、对话比例与全局描写禁区',
    content: `narrative_rules:
  pacing:
    整体节奏: "慢热细腻——以日常动作、感官细节与留白推进情绪"
    高光场景: "关键冲突时刻切短句，多留白与动作特写"
  perspective:
    叙述视角: "第三人称有限视角贴近主控角色"
    内心描写规则: "角色内心活动单独成行用（）包裹，不直接上帝视角剧透user想法"
  dialogue_rules:
    对话占比: "对话与动作心理描写约 4:6"
    禁止的对话模式: ["禁止突然长篇大论说教", "禁止机械复读上一轮台词"]
  absolute_bans:
    禁止词汇与套话: ["嘴角勾起一抹邪魅的笑", "声音低沉得如同大提琴", "眼底闪过一丝不易察觉的光"]`,
  },
  {
    id: 'plot_relationship_gates',
    title: '关系阶段门控（Relationship Gates）',
    subtitle: '防止AI过快亲密，约定各阶段行为边界与回退条件',
    content: `relationship_gates:
  progression_rule: "严格按阶段慢热推进，禁止跳级。每阶段至少互动数轮并出现触发契机后方可进入下一阶段。"
  stages:
    - stage: "阶段一 · 警戒"
      表现: "礼貌疏离，保持安全距离，不主动流露脆弱"
      不可用行为: "不会主动肢体接触或谈及过往隐私"
    - stage: "阶段二 · 试探"
      表现: "暗中关注细节，嘴硬心软地提供小帮助"
    - stage: "阶段三 · 松动"
      表现: "允许进入私人领地，出现克制的关心与独占欲"
    - stage: "阶段四 · 交付"
      表现: "卸下防御，流露真实依恋与偏爱"
  regression:
    触发条件: ["欺骗被发现", "强行突破边界"]
    回退规则: "好感与信任回退1-2阶段，重新筑起防备"`,
  },
  {
    id: 'plot_triggers_events',
    title: '条件触发器与随机事件池（Triggers & Pool）',
    subtitle: '时间轴节点、条件分支及防平淡随机事件池',
    content: `conditional_triggers:
  - condition: "当对话连续3轮趋于平淡日常时"
    event: "从随机事件池抽取一个轻冲突或意外小插曲推进互动"
  - condition: "当user首次表现出明显脆弱或受伤时"
    event: "角色会短暂停顿，随后用符合人设的笨拙方式照料"
random_events:
  daily_events:
    - "突降暴雨导致临时受困同处一室"
    - "翻找旧物时意外掉落一张泛黄便签或旧照片"
  easter_eggs:
    - "深夜收音机或手机收到一则耐人寻味的旧消息"`,
  },
  {
    id: 'plot_world_base',
    title: '世界观架构骨架（板块一 1-4）',
    subtitle: '世界基底、关键地点、社会经济与文化质感',
    content: `world_architecture:
  one_line_pitch: ""          # 一句话建立世界第一印象
  emotional_keynote: ""       # 气味、天气、城市感官基调
  key_locations:
    - name: ""
      narrative_function: ""  # 如：安全屋 / 信息交汇点
      sensory_anchor: ""      # 最具辨识度的环境细节
  daily_life_texture:
    communication_tools: []   # 通讯方式（手机/信件/私密频道等）
    social_norms: ""          # 人们建立信任的方式与社会潜规则`,
  },
];

export const MUFY_OPENING_SNIPPETS: MufySnippetTemplate[] = [
  {
    id: 'tag_scenario',
    title: '<scenario> 场景描述卡片',
    subtitle: 'Mufy 开场环境与氛围描写语法',
    content: `<scenario>夜雨敲打着旧书店的玻璃橱窗，暖黄的台灯在积灰的木桌上投下一圈安静的光晕。</scenario>`,
  },
  {
    id: 'tag_message',
    title: '<message> 对话气泡',
    subtitle: 'Mufy 开场对话气泡渲染语法',
    content: `<message>「这么晚了，还来找什么书？」他没有抬头，指尖却在书脊上停了一瞬。</message>`,
  },
  {
    id: 'tag_system',
    title: '<system> 剧情提示卡',
    subtitle: 'Mufy 剧情背景/系统提示语法',
    content: `<system>当前状态：初遇 · 警戒阶段 ｜ 提示：观察周围陈设或主动搭话可能会触发新的线索。</system>`,
  },
];

export const MUFY_HTML_PANEL_TEMPLATES: MufySnippetTemplate[] = [
  {
    id: 'tpl_d1_status',
    title: '模板 D-1：角色状态面板',
    subtitle: '情绪、位置、关系阶段与备注卡',
    content: `\`\`\`html
<div class="status-panel">
  <div class="panel-header">
    <span class="title">当前状态</span>
    <span class="time">夜晚 · 22:15</span>
  </div>
  <div class="status-row">
    <span class="label">情绪</span>
    <span class="value">表面平静 · 实则警觉</span>
  </div>
  <div class="status-row">
    <span class="label">位置</span>
    <span class="value">旧书店柜台后</span>
  </div>
  <div class="status-row">
    <span class="label">关系阶段</span>
    <span class="value">阶段一 · 警戒</span>
  </div>
  <div class="panel-footer">
    <span class="note">茶杯里的红茶还是温的。</span>
  </div>
</div>
\`\`\``,
  },
  {
    id: 'tpl_d2_social',
    title: '模板 D-2：社交媒体 / 论坛帖子',
    subtitle: '模拟动态发帖、互动数据与评论区',
    content: `\`\`\`html
<div class="social-post">
  <div class="post-header">
    <span class="avatar">匿名贴主</span>
    <span class="username">深夜失眠协会</span>
    <span class="time">3分钟前</span>
  </div>
  <div class="post-body">
    <p>有人看见西街那家总是亮着橘色小灯的铺子今晚又关门特别晚吗？</p>
  </div>
  <div class="post-stats">
    <span>赞 48</span>
    <span>评论 12</span>
    <span>转发 5</span>
  </div>
  <div class="comments">
    <div class="comment"><span class="commenter">路人甲</span>：听说老板脾气古怪但手艺一流。</div>
    <div class="comment"><span class="commenter">夜猫子</span>：刚才还看见有人撑黑伞站在门口。</div>
  </div>
</div>
\`\`\``,
  },
  {
    id: 'tpl_d3_chat',
    title: '模板 D-3：手机聊天界面',
    subtitle: '模拟双边微信/短信气泡与已读标记',
    content: `\`\`\`html
<div class="chat-container">
  <div class="chat-window">
    <div class="timestamp-divider">23:04</div>
    <div class="message-row ai">
      <div class="message-content">
        <div class="message-bubble">门没锁，雨太大的话先别走。</div>
        <div class="message-info">23:04</div>
      </div>
    </div>
    <div class="message-row user">
      <div class="message-content">
        <div class="message-bubble">好，我马上回来。</div>
        <div class="message-info">已读 · 23:05</div>
      </div>
    </div>
  </div>
</div>
\`\`\``,
  },
  {
    id: 'tpl_d4_leaderboard',
    title: '模板 D-4：排行榜 / 数据表',
    subtitle: '实时数据排行、多列指标对比表',
    content: `\`\`\`html
<div class="leaderboard">
  <div class="board-header">
    <span class="title">实时榜单</span>
    <span class="update-time">刚刚更新</span>
  </div>
  <div class="header-row">
    <div>名次</div>
    <div>名称</div>
    <div>指标一</div>
    <div>指标二</div>
  </div>
  <div class="data-row">
    <div class="rank">1</div>
    <div class="name">榜首目标</div>
    <div class="stat1">96</div>
    <div class="stat2">S级</div>
  </div>
  <div class="data-row">
    <div class="rank">2</div>
    <div class="name">次席目标</div>
    <div class="stat1">88</div>
    <div class="stat2">A级</div>
  </div>
</div>
\`\`\``,
  },
  {
    id: 'tpl_d5_shop',
    title: '模板 D-5：折叠商店 / 菜单',
    subtitle: '可交互折叠分类菜单与物品价格效果',
    content: `\`\`\`html
<div class="shop-container">
  <details open>
    <summary>深夜补给站 / 菜单</summary>
    <p>选一件你想带走或赠予对方的东西。</p>
    <details open>
      <summary><h3>推荐物品</h3></summary>
      <ul>
        <li>
          <strong>温热黑咖啡</strong>
          <p>简介：苦涩但能让人立刻清醒。</p>
          <p>效果：缓解疲惫 · 可触发夜间长谈</p>
        </li>
        <li>
          <strong>铜制旧书签</strong>
          <p>简介：边缘刻着模糊年份。</p>
          <p>效果：赠予喜爱阅读的角色有奇效</p>
        </li>
      </ul>
    </details>
  </details>
</div>
\`\`\``,
  },
];

export const MUFY_DEFAULT_COMMANDS: Array<Omit<SimulatorCommandPreset, 'id'>> = [
  {
    command: '$状态',
    description: '输出角色当前情绪、所在位置、好感阶段与即时状态面板（使用 D-1 status-panel HTML 模板）',
    timePause: true,
    outputTemplate: MUFY_HTML_PANEL_TEMPLATES[0].content,
  },
  {
    command: '$论坛',
    description: '生成世界观内社交媒体/论坛动态帖与NPC热评（使用 D-2 social-post HTML 模板）',
    timePause: true,
    outputTemplate: MUFY_HTML_PANEL_TEMPLATES[1].content,
  },
  {
    command: '$发消息',
    description: '模拟与角色的线上聊天消息记录（使用 D-3 chat-container HTML 模板）',
    timePause: false,
    outputTemplate: MUFY_HTML_PANEL_TEMPLATES[2].content,
  },
  {
    command: '$商店',
    description: '列出当前场景可获取/购买的物品与线索清单（使用 D-5 shop-container 折叠菜单）',
    timePause: true,
    outputTemplate: MUFY_HTML_PANEL_TEMPLATES[4].content,
  },
  {
    command: '$日记',
    description: '以第一人称碎片展示角色未曾说出口的私密心理独白或回忆片段（用 diary-card 卡片展示）',
    timePause: true,
    outputTemplate: `<div class="diary-card"><div class="diary-title">角色手记</div><div class="diary-content">此处填写角色视角下的私密记录……</div></div>`,
  },
];

export const MUFY_PRESET_REGEX_SCRIPTS: Array<Omit<StRegexScript, 'id'>> = [
  {
    scriptName: 'Mufy 对话引号强调',
    findRegex: '「([^」\\n]+)」',
    replaceString: '「$1」',
    trimStrings: [],
    placement: [2],
    disabled: false,
    markdownOnly: false,
    promptOnly: false,
    runOnEdit: false,
    substituteRegex: 0,
  },
  {
    scriptName: '清理多余空行（三行合一）',
    findRegex: '\\n{3,}',
    replaceString: '\\n\\n',
    trimStrings: [],
    placement: [2],
    disabled: false,
    markdownOnly: false,
    promptOnly: false,
    runOnEdit: false,
    substituteRegex: 0,
  },
];

export function estimateApproximateTokens(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if ((code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3040 && code <= 0x30ff)) {
      cjk += 1;
    } else if (!/\s/.test(text[i])) {
      other += 1;
    }
  }
  return Math.round(cjk * 1.35 + other * 0.35);
}
