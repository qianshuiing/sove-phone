import type {
  AiSummarySettings,
  CharacterProfile,
  ChatApiProfile,
  ThemePaletteTokens,
  TimeSettings,
  ToolboxApp,
  ToolboxIconKey,
} from '../types/models';
import { executeUnifiedChatRequest } from './apiTransportEngine';
import { stripReasoningBlocks } from './sillyTavernEngine';
import { formatFullDateTime, getEffectiveNow } from './timeEngine';

export interface ToolboxSandboxContextSnapshot {
  characters: Array<{ id: string; name: string; relation: string }>;
  effectiveTimeLabel: string;
  timeMode: 'real' | 'virtual';
}

export const TOOLBOX_ICON_KEYS: ToolboxIconKey[] = [
  'wrench',
  'timer',
  'sparkles',
  'dice',
  'notepad',
  'calculator',
  'compass',
  'calendar',
  'heart',
  'music',
];

export const TOOLBOX_PROMPT_SUGGESTIONS: Array<{
  label: string;
  iconName: ToolboxIconKey;
  prompt: string;
}> = [
  {
    label: '饮水打卡记录',
    iconName: 'heart',
    prompt:
      '做一个简洁好用的每日饮水打卡工具：可设置目标杯数（默认8杯），点一下加一杯并显示进度条与今日记录历史，支持重置并自动保存数据。',
  },
  {
    label: '极简记账本',
    iconName: 'calculator',
    prompt:
      '做一个手机端极简日常记账小工具：可快速输入金额、备注、选择支出或收入分类，自动统计今日/本月结余，支持删除单条记录并本地持久化。',
  },
  {
    label: '角色每日运势签',
    iconName: 'sparkles',
    prompt:
      '做一个结合小手机角色的每日运势求签工具：列出当前通讯录角色供选择（默认自己），点击抽签后调用 MiniPhoneSDK.ai.ask 生成今日幸运词、宜忌和角色风格短评，并保存今日结果。',
  },
  {
    label: '纪念日倒计时',
    iconName: 'calendar',
    prompt:
      '做一个纪念日与日程倒数工具：支持添加多个重要日期（正数已过去天数或倒数剩余天数），自动按最近排序并永久保存在本地存储中。',
  },
];

export const BUILTIN_MUSIC_PLAYER_TOOL_ID = 'tool_builtin_music_player';

export const BUILTIN_MUSIC_PLAYER_TEMPLATE: Omit<
  ToolboxApp,
  'id' | 'createdAt' | 'updatedAt'
> = {
  name: '音乐播放器',
  description: '导入本地音频或直链歌单，切去聊天/剧情/小岛时可后台继续播放',
  iconName: 'music',
  accentColor: '#5F778D',
  prompt: '默认内置音乐播放器：支持本地音频离线导入、直链添加、歌单循环/随机播放与后台悬浮球控制。',
  isBuiltin: true,
  nativeRunner: 'music_player',
  html: '',
};

export function createDefaultMusicPlayerTool(): ToolboxApp {
  const now = Date.now();
  return {
    ...BUILTIN_MUSIC_PLAYER_TEMPLATE,
    id: BUILTIN_MUSIC_PLAYER_TOOL_ID,
    createdAt: now,
    updatedAt: now,
  };
}

export const BUILTIN_TOOLBOX_TEMPLATES: Array<
  Omit<ToolboxApp, 'id' | 'createdAt' | 'updatedAt'>
> = [
  BUILTIN_MUSIC_PLAYER_TEMPLATE,
  {
    name: '番茄专注钟',
    description: '25/15/5 分钟专注与休息切换，自动统计完成次数',
    iconName: 'timer',
    accentColor: '#5F778D',
    prompt: '内置离线番茄钟模板：支持切换专注/短休/长休时长，开始暂停重置，并累计完成番茄数。',
    isBuiltin: true,
    html: `<style>
  .wrap { max-width: 360px; margin: 0 auto; padding: 18px 14px 28px; display: flex; flex-direction: column; gap: 16px; }
  .modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; background: var(--mp-surface-muted); padding: 4px; border-radius: 14px; }
  .mode-btn { border: 0; background: transparent; color: var(--mp-ink-muted); font-size: 12px; font-weight: 600; padding: 9px 6px; border-radius: 10px; cursor: pointer; }
  .mode-btn.active { background: var(--mp-bg); color: var(--mp-ink); box-shadow: 0 2px 6px rgba(0,0,0,0.06); }
  .clock-card { background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 24px; padding: 28px 16px; text-align: center; }
  .time { font-size: 52px; font-weight: 700; letter-spacing: 0.02em; font-variant-numeric: tabular-nums; color: var(--mp-ink); line-height: 1.1; }
  .status { margin-top: 8px; font-size: 12px; color: var(--mp-ink-muted); }
  .bar-bg { margin-top: 16px; height: 6px; border-radius: 999px; background: var(--mp-surface-muted); overflow: hidden; }
  .bar-fill { height: 100%; width: 0%; background: var(--mp-accent); transition: width 0.3s ease; }
  .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .btn { min-height: 46px; border-radius: 14px; font-size: 14px; font-weight: 600; cursor: pointer; border: 1px solid var(--mp-border); background: var(--mp-surface); color: var(--mp-ink); }
  .btn.primary { background: var(--mp-accent); color: var(--mp-on-accent); border-color: var(--mp-accent); }
  .stats { background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 16px; padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: var(--mp-ink-muted); }
  .stats strong { color: var(--mp-ink); font-size: 15px; font-variant-numeric: tabular-nums; }
</style>
<div class="wrap">
  <div class="modes">
    <button class="mode-btn active" data-min="25">专注 25m</button>
    <button class="mode-btn" data-min="5">短休 5m</button>
    <button class="mode-btn" data-min="15">长休 15m</button>
  </div>
  <div class="clock-card">
    <div id="timeDisplay" class="time">25:00</div>
    <div id="statusText" class="status">点击下方开始专注</div>
    <div class="bar-bg"><div id="progressBar" class="bar-fill"></div></div>
  </div>
  <div class="actions">
    <button id="toggleBtn" class="btn primary">开始</button>
    <button id="resetBtn" class="btn">重置</button>
  </div>
  <div class="stats">
    <span>累计完成番茄</span>
    <strong id="countVal">0 个</strong>
  </div>
</div>
<script>
  (function () {
    const sdk = window.MiniPhoneSDK;
    let totalSec = 25 * 60;
    let leftSec = totalSec;
    let timer = null;
    let count = Number(sdk.storage.get('done_count', '0')) || 0;

    const timeEl = document.getElementById('timeDisplay');
    const statusEl = document.getElementById('statusText');
    const barEl = document.getElementById('progressBar');
    const toggleBtn = document.getElementById('toggleBtn');
    const resetBtn = document.getElementById('resetBtn');
    const countEl = document.getElementById('countVal');

    function render() {
      const m = String(Math.floor(leftSec / 60)).padStart(2, '0');
      const s = String(leftSec % 60).padStart(2, '0');
      timeEl.textContent = m + ':' + s;
      const pct = totalSec > 0 ? ((totalSec - leftSec) / totalSec) * 100 : 0;
      barEl.style.width = pct.toFixed(1) + '%';
      countEl.textContent = count + ' 个';
      toggleBtn.textContent = timer ? '暂停' : '开始';
    }

    function stopTimer() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      render();
    }

    toggleBtn.addEventListener('click', function () {
      if (timer) {
        stopTimer();
        statusEl.textContent = '已暂停';
        return;
      }
      statusEl.textContent = '保持专注中...';
      timer = setInterval(function () {
        if (leftSec > 0) {
          leftSec -= 1;
          render();
        } else {
          stopTimer();
          count += 1;
          sdk.storage.set('done_count', String(count));
          statusEl.textContent = '本轮计时完成';
          sdk.toast('完成一轮计时');
        }
      }, 1000);
      render();
    });

    resetBtn.addEventListener('click', function () {
      stopTimer();
      leftSec = totalSec;
      statusEl.textContent = '点击下方开始专注';
      render();
    });

    document.querySelectorAll('.mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.mode-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        stopTimer();
        totalSec = Number(btn.getAttribute('data-min')) * 60;
        leftSec = totalSec;
        statusEl.textContent = '已切换至 ' + btn.textContent;
        render();
      });
    });

    render();
  })();
</script>`,
  },
  {
    name: '决策抽签器',
    description: '自定义选项随机抽取，解决选择困难（自动保存选项）',
    iconName: 'dice',
    accentColor: '#7B6D8D',
    prompt: '内置决策抽签器模板：支持自定义候选列表、滚动抽取动画，并持久保存常用选项。',
    isBuiltin: true,
    html: `<style>
  .wrap { max-width: 360px; margin: 0 auto; padding: 16px 14px 28px; display: flex; flex-direction: column; gap: 14px; }
  .result-box { background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 22px; padding: 24px 16px; text-align: center; }
  .hint { font-size: 11px; color: var(--mp-ink-muted); }
  .picked { margin-top: 8px; font-size: 24px; font-weight: 700; color: var(--mp-accent-deep); min-height: 34px; }
  .draw-btn { margin-top: 14px; width: 100%; min-height: 46px; border: 0; border-radius: 14px; background: var(--mp-accent); color: var(--mp-on-accent); font-size: 14px; font-weight: 600; cursor: pointer; }
  .add-row { display: flex; gap: 8px; }
  .input { flex: 1; min-width: 0; min-height: 42px; border-radius: 12px; border: 1px solid var(--mp-border); background: var(--mp-surface); color: var(--mp-ink); padding: 0 12px; font-size: 13px; }
  .add-btn { min-height: 42px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--mp-border); background: var(--mp-tint); color: var(--mp-accent-deep); font-size: 13px; font-weight: 600; cursor: pointer; }
  .list { display: flex; flex-direction: column; gap: 6px; }
  .item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 14px; font-size: 13px; color: var(--mp-ink); }
  .del { border: 0; background: transparent; color: var(--mp-ink-muted); font-size: 12px; cursor: pointer; padding: 4px 8px; }
</style>
<div class="wrap">
  <div class="result-box">
    <div class="hint">随机抽选结果</div>
    <div id="pickedText" class="picked">等待抽取</div>
    <button id="drawBtn" class="draw-btn">帮我选一个</button>
  </div>
  <form id="addForm" class="add-row">
    <input id="newOption" class="input" placeholder="输入新选项，例如：吃火锅" />
    <button type="submit" class="add-btn">添加</button>
  </form>
  <div id="listBox" class="list"></div>
</div>
<script>
  (function () {
    const sdk = window.MiniPhoneSDK;
    const defaultList = ['喝一杯热拿铁', '散步二十分钟', '整理桌面', '看一集动画', '写一页日记'];
    let options = [];
    try {
      const saved = sdk.storage.get('options_json', '');
      options = saved ? JSON.parse(saved) : defaultList;
    } catch (e) {
      options = defaultList;
    }
    if (!Array.isArray(options) || options.length === 0) options = defaultList;

    const listBox = document.getElementById('listBox');
    const pickedEl = document.getElementById('pickedText');
    const drawBtn = document.getElementById('drawBtn');
    const newInput = document.getElementById('newOption');
    let rolling = false;

    function persist() {
      sdk.storage.set('options_json', JSON.stringify(options));
    }

    function render() {
      listBox.innerHTML = '';
      options.forEach(function (opt, idx) {
        const row = document.createElement('div');
        row.className = 'item';
        const label = document.createElement('span');
        label.textContent = opt;
        const del = document.createElement('button');
        del.className = 'del';
        del.textContent = '移除';
        del.type = 'button';
        del.addEventListener('click', function () {
          options.splice(idx, 1);
          persist();
          render();
        });
        row.appendChild(label);
        row.appendChild(del);
        listBox.appendChild(row);
      });
    }

    document.getElementById('addForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const val = newInput.value.trim();
      if (!val) return;
      options.unshift(val);
      newInput.value = '';
      persist();
      render();
    });

    drawBtn.addEventListener('click', function () {
      if (rolling) return;
      if (options.length === 0) {
        sdk.toast('请先至少添加一个选项');
        return;
      }
      rolling = true;
      let step = 0;
      const timer = setInterval(function () {
        pickedEl.textContent = options[Math.floor(Math.random() * options.length)];
        step += 1;
        if (step >= 12) {
          clearInterval(timer);
          const finalIdx = Math.floor(Math.random() * options.length);
          pickedEl.textContent = options[finalIdx];
          rolling = false;
        }
      }, 65);
    });

    render();
  })();
</script>`,
  },
  {
    name: '随手待办便签',
    description: '轻量清单与即时便签，勾选状态永久保存在当前工具',
    iconName: 'notepad',
    accentColor: '#5B7C6F',
    prompt: '内置随手待办便签模板：支持新增、勾选完成与清理已完成项，数据独立保存在本地。',
    isBuiltin: true,
    html: `<style>
  .wrap { max-width: 360px; margin: 0 auto; padding: 16px 14px 28px; display: flex; flex-direction: column; gap: 12px; }
  .head { display: flex; justify-content: space-between; align-items: baseline; }
  .summary { font-size: 12px; color: var(--mp-ink-muted); font-variant-numeric: tabular-nums; }
  .clear-btn { border: 0; background: transparent; color: var(--mp-accent-deep); font-size: 12px; font-weight: 600; cursor: pointer; }
  .form { display: flex; gap: 8px; }
  .input { flex: 1; min-width: 0; min-height: 44px; border-radius: 14px; border: 1px solid var(--mp-border); background: var(--mp-surface); color: var(--mp-ink); padding: 0 12px; font-size: 13px; }
  .btn { min-height: 44px; padding: 0 16px; border: 0; border-radius: 14px; background: var(--mp-accent); color: var(--mp-on-accent); font-size: 13px; font-weight: 600; cursor: pointer; }
  .items { display: flex; flex-direction: column; gap: 8px; }
  .row { display: flex; align-items: center; gap: 10px; padding: 12px; background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 16px; cursor: pointer; }
  .box { width: 18px; height: 18px; border-radius: 6px; border: 1.5px solid var(--mp-accent); flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 11px; color: var(--mp-on-accent); }
  .row.done .box { background: var(--mp-accent); }
  .txt { flex: 1; font-size: 13px; color: var(--mp-ink); word-break: break-word; }
  .row.done .txt { text-decoration: line-through; color: var(--mp-ink-muted); }
  .empty { text-align: center; padding: 36px 16px; font-size: 12px; color: var(--mp-ink-muted); border: 1px dashed var(--mp-border); border-radius: 18px; }
</style>
<div class="wrap">
  <div class="head">
    <span id="summaryText" class="summary">0 / 0 已完成</span>
    <button id="clearDoneBtn" type="button" class="clear-btn">清除已完成</button>
  </div>
  <form id="todoForm" class="form">
    <input id="todoInput" class="input" placeholder="记下一件待办或灵感..." />
    <button type="submit" class="btn">记下</button>
  </form>
  <div id="itemsList" class="items"></div>
</div>
<script>
  (function () {
    const sdk = window.MiniPhoneSDK;
    let todos = [];
    try {
      const raw = sdk.storage.get('todos_json', '');
      todos = raw ? JSON.parse(raw) : [];
    } catch (e) {
      todos = [];
    }
    if (!Array.isArray(todos)) todos = [];

    const listEl = document.getElementById('itemsList');
    const summaryEl = document.getElementById('summaryText');
    const inputEl = document.getElementById('todoInput');

    function save() {
      sdk.storage.set('todos_json', JSON.stringify(todos));
    }

    function render() {
      const doneCount = todos.filter(function (t) { return t.done; }).length;
      summaryEl.textContent = doneCount + ' / ' + todos.length + ' 已完成';
      listEl.innerHTML = '';
      if (todos.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = '暂无便签，写下一条开始吧';
        listEl.appendChild(empty);
        return;
      }
      todos.forEach(function (item, idx) {
        const row = document.createElement('div');
        row.className = 'row' + (item.done ? ' done' : '');
        const box = document.createElement('div');
        box.className = 'box';
        box.textContent = item.done ? '✓' : '';
        const txt = document.createElement('div');
        txt.className = 'txt';
        txt.textContent = item.text;
        row.appendChild(box);
        row.appendChild(txt);
        row.addEventListener('click', function () {
          todos[idx].done = !todos[idx].done;
          save();
          render();
        });
        listEl.appendChild(row);
      });
    }

    document.getElementById('todoForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const val = inputEl.value.trim();
      if (!val) return;
      todos.unshift({ text: val, done: false });
      inputEl.value = '';
      save();
      render();
    });

    document.getElementById('clearDoneBtn').addEventListener('click', function () {
      todos = todos.filter(function (t) { return !t.done; });
      save();
      render();
    });

    render();
  })();
</script>`,
  },
  {
    name: 'AI 灵感问答卡',
    description: '调用已配对话 API + 通讯录上下文，示范 SDK 桥接能力',
    iconName: 'sparkles',
    accentColor: '#6E859B',
    prompt: '内置 AI 灵感问答示范工具：可选择一位通讯录角色或通用视角，调用 MiniPhoneSDK.ai.ask 即时生成回答。',
    isBuiltin: true,
    html: `<style>
  .wrap { max-width: 360px; margin: 0 auto; padding: 16px 14px 28px; display: flex; flex-direction: column; gap: 12px; }
  .card { background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 20px; padding: 14px; }
  .label { display: block; font-size: 11px; font-weight: 600; color: var(--mp-accent-deep); margin-bottom: 6px; }
  .select, .textarea { width: 100%; border-radius: 12px; border: 1px solid var(--mp-border); background: var(--mp-bg); color: var(--mp-ink); padding: 10px 12px; font-size: 13px; font-family: inherit; }
  .btn { width: 100%; min-height: 44px; border: 0; border-radius: 14px; background: var(--mp-accent); color: var(--mp-on-accent); font-size: 13px; font-weight: 600; cursor: pointer; }
  .btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .answer { white-space: pre-wrap; line-height: 1.65; font-size: 13px; color: var(--mp-ink); min-height: 60px; }
  .meta { font-size: 11px; color: var(--mp-ink-muted); }
</style>
<div class="wrap">
  <div class="meta" id="clockLabel"></div>
  <div class="card">
    <label class="label">视角 / 参考角色</label>
    <select id="charSelect" class="select"></select>
    <label class="label" style="margin-top: 12px;">想问点什么或生成什么</label>
    <textarea id="questionInput" rows="3" class="textarea" placeholder="例如：给我今天的三条行动小建议"></textarea>
    <button id="askBtn" class="btn" style="margin-top: 12px;">请 AI 回答</button>
  </div>
  <div class="card">
    <div class="label">生成结果</div>
    <div id="answerBox" class="answer">等待输入问题（需先在「设置」配置好聊天 API）</div>
  </div>
</div>
<script>
  (function () {
    const sdk = window.MiniPhoneSDK;
    const chars = sdk.context.getCharacters();
    const selectEl = document.getElementById('charSelect');
    const qEl = document.getElementById('questionInput');
    const askBtn = document.getElementById('askBtn');
    const ansEl = document.getElementById('answerBox');
    document.getElementById('clockLabel').textContent = '当前手机时间：' + sdk.context.getEffectiveTime();

    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = '通用贴心助手视角';
    selectEl.appendChild(defaultOpt);
    chars.forEach(function (c) {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = c.name + (c.relation ? ' · ' + c.relation : '');
      selectEl.appendChild(opt);
    });

    const lastAns = sdk.storage.get('last_answer', '');
    if (lastAns) ansEl.textContent = lastAns;

    askBtn.addEventListener('click', async function () {
      const q = qEl.value.trim();
      if (!q) {
        sdk.toast('请先输入问题');
        return;
      }
      askBtn.disabled = true;
      askBtn.textContent = '正在请求...';
      ansEl.textContent = '思考中...';
      try {
        const who = selectEl.value;
        const sys = who
          ? '请你以「' + who + '」的口吻简洁、真诚地回应用户，控制在一两百字内。'
          : '你是手机里的实用小助手，回答清晰简洁。';
        const reply = await sdk.ai.ask(q, sys);
        ansEl.textContent = reply;
        sdk.storage.set('last_answer', reply);
      } catch (err) {
        ansEl.textContent = '请求失败：' + (err && err.message ? err.message : String(err));
      } finally {
        askBtn.disabled = false;
        askBtn.textContent = '请 AI 回答';
      }
    });
  })();
</script>`,
  },
];

function escapeJsonForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildToolboxSandboxContextSnapshot(params: {
  characters: CharacterProfile[];
  timeSettings: TimeSettings;
}): ToolboxSandboxContextSnapshot {
  const now = getEffectiveNow(params.timeSettings);
  return {
    characters: params.characters.slice(0, 40).map((c) => ({
      id: c.id,
      name: c.name,
      relation: c.relationToUser || '',
    })),
    effectiveTimeLabel: formatFullDateTime(now),
    timeMode: params.timeSettings.mode,
  };
}

export function buildToolboxSandboxHtml(params: {
  tool: ToolboxApp;
  palette: ThemePaletteTokens;
  initialStorage: Record<string, string>;
  contextSnapshot: ToolboxSandboxContextSnapshot;
  sessionToken: string;
}): string {
  const { tool, palette, initialStorage, contextSnapshot, sessionToken } = params;
  const rawHtml = (tool.html || '').trim();
  const isFullDoc = /<!doctype/i.test(rawHtml) || /<html[\s>]/i.test(rawHtml);

  const themeCssVars = `
  :root {
    --mp-bg: ${palette.bg};
    --mp-surface: ${palette.surface};
    --mp-surface-soft: ${palette.surfaceSoft};
    --mp-surface-muted: ${palette.surfaceMuted};
    --mp-tint: ${palette.tint};
    --mp-border: ${palette.border};
    --mp-accent: ${palette.accent};
    --mp-accent-deep: ${palette.accentDeep};
    --mp-ink: ${palette.ink};
    --mp-ink-muted: ${palette.inkMuted};
    --mp-on-accent: ${palette.onAccent};
  }
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    min-height: 100%;
    background: var(--mp-bg);
    color: var(--mp-ink);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  `;

  const sdkBootstrapScript = `
<script>
(function () {
  var SESSION = ${escapeJsonForInlineScript(sessionToken)};
  var STORE = ${escapeJsonForInlineScript(initialStorage)};
  var THEME = ${escapeJsonForInlineScript(palette)};
  var CTX = ${escapeJsonForInlineScript(contextSnapshot)};
  var pendingAi = {};
  var reqSeq = 0;

  window.addEventListener('message', function (ev) {
    var msg = ev && ev.data;
    if (!msg || msg.__mpBridge !== true || msg.sessionToken !== SESSION) return;
    if (msg.type === 'ai:result') {
      var cb = pendingAi[msg.requestId];
      if (!cb) return;
      delete pendingAi[msg.requestId];
      if (msg.ok) cb.resolve(msg.text || '');
      else cb.reject(new Error(msg.error || 'AI 调用失败'));
    }
  });

  function post(type, payload) {
    try {
      window.parent.postMessage(
        Object.assign({ __mpBridge: true, sessionToken: SESSION, type: type }, payload || {}),
        '*'
      );
    } catch (e) {}
  }

  var sdk = {
    theme: THEME,
    storage: {
      get: function (key, fallback) {
        var k = String(key);
        return Object.prototype.hasOwnProperty.call(STORE, k) ? STORE[k] : (fallback !== undefined ? fallback : null);
      },
      set: function (key, value) {
        var k = String(key);
        var v = value === undefined || value === null ? '' : String(value);
        STORE[k] = v;
        post('storage:set', { key: k, value: v });
      },
      remove: function (key) {
        var k = String(key);
        delete STORE[k];
        post('storage:remove', { key: k });
      },
      getAll: function () {
        return Object.assign({}, STORE);
      }
    },
    ai: {
      ask: function (prompt, systemPrompt) {
        return new Promise(function (resolve, reject) {
          var id = 'req_' + (++reqSeq) + '_' + Date.now();
          pendingAi[id] = { resolve: resolve, reject: reject };
          post('ai:ask', {
            requestId: id,
            prompt: String(prompt || ''),
            systemPrompt: systemPrompt ? String(systemPrompt) : ''
          });
        });
      }
    },
    context: {
      getCharacters: function () {
        return CTX.characters.slice();
      },
      getEffectiveTime: function () {
        return CTX.effectiveTimeLabel;
      },
      getTimeMode: function () {
        return CTX.timeMode;
      }
    },
    toast: function (message) {
      post('toast', { message: String(message || '') });
    }
  };

  window.MiniPhoneSDK = sdk;
  window.PhoneSDK = sdk;
})();
</script>`;

  if (isFullDoc) {
    const headInjection = `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" /><style>${themeCssVars}</style>${sdkBootstrapScript}`;
    if (/<head[^>]*>/i.test(rawHtml)) {
      return rawHtml.replace(/<head[^>]*>/i, (m) => `${m}\n${headInjection}\n`);
    }
    if (/<body[^>]*>/i.test(rawHtml)) {
      return rawHtml.replace(/<body[^>]*>/i, (m) => `<head>${headInjection}</head>\n${m}`);
    }
    return `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" />${headInjection}</head><body>${rawHtml}</body></html>`;
  }

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <style>${themeCssVars}</style>
  ${sdkBootstrapScript}
</head>
<body>
${rawHtml}
</body>
</html>`;
}

export async function requestToolboxSdkAiAsk(params: {
  prompt: string;
  systemPrompt?: string;
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
}): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const rawUrl = (params.profile ? params.profile.apiUrl : params.settings.apiUrl).trim();
  const apiKey = (params.profile ? params.profile.apiKey : params.settings.apiKey).trim();
  const model = (params.profile ? params.profile.model : params.settings.model).trim();

  if (!rawUrl || !apiKey || !model) {
    return {
      ok: false,
      error: '请先在桌面「设置 → 聊天 API」中配置接口地址、Key 与模型',
    };
  }

  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (params.systemPrompt?.trim()) {
    messages.push({ role: 'system', content: params.systemPrompt.trim() });
  }
  messages.push({ role: 'user', content: params.prompt.trim() });

  const res = await executeUnifiedChatRequest({
    rawUrl,
    apiKey,
    model,
    protocol: params.profile?.protocol ?? params.settings.protocol ?? 'auto',
    proxyMode: params.profile?.useProxy ?? params.settings.useProxy ?? 'auto',
    useStream: params.profile?.useStream ?? true,
    autoCompatRetry: params.profile?.autoCompatRetry ?? true,
    messages,
    temperature: params.profile?.temperature ?? 0.75,
    maxTokens: Math.min(2048, params.profile?.maxTokens ?? 1024),
  });

  if (!res.ok) return { ok: false, error: res.error };
  const cleaned = stripReasoningBlocks(res.text).trim();
  if (!cleaned) return { ok: false, error: '模型返回为空' };
  return { ok: true, text: cleaned };
}

function parseGeneratedAppPayload(
  rawText: string,
  fallbackName: string,
  fallbackIcon: ToolboxIconKey
): {
  name: string;
  description: string;
  iconName: ToolboxIconKey;
  html: string;
} | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // 1. Try JSON object (with or without ```json fence)
  const jsonFenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateJson = jsonFenceMatch ? jsonFenceMatch[1].trim() : trimmed;
  if (candidateJson.startsWith('{')) {
    try {
      const parsed = JSON.parse(candidateJson) as Partial<{
        name: string;
        description: string;
        iconName: ToolboxIconKey;
        html: string;
      }>;
      if (typeof parsed.html === 'string' && parsed.html.trim().length > 20) {
        const icon = TOOLBOX_ICON_KEYS.includes(parsed.iconName as ToolboxIconKey)
          ? (parsed.iconName as ToolboxIconKey)
          : fallbackIcon;
        return {
          name: (parsed.name || fallbackName).trim().slice(0, 24) || '我的小工具',
          description: (parsed.description || 'AI 即时生成的定制微应用').trim().slice(0, 80),
          iconName: icon,
          html: parsed.html.trim(),
        };
      }
    } catch {
      // Fall through to HTML fence extraction
    }
  }

  // 2. Try fenced ```html ... ``` block
  const htmlFenceMatch = trimmed.match(/```html\s*([\s\S]*?)```/i);
  if (htmlFenceMatch && htmlFenceMatch[1].trim().length > 20) {
    return {
      name: fallbackName || '我的小工具',
      description: 'AI 即时生成的定制微应用',
      iconName: fallbackIcon,
      html: htmlFenceMatch[1].trim(),
    };
  }

  // 3. Fallback if model returned raw HTML directly
  if (/<(?:div|style|script|main|section|html)[\s>]/i.test(trimmed)) {
    return {
      name: fallbackName || '我的小工具',
      description: 'AI 即时生成的定制微应用',
      iconName: fallbackIcon,
      html: trimmed,
    };
  }

  return null;
}

export async function generateToolboxAppWithAi(params: {
  mode: 'create' | 'refine';
  userPrompt: string;
  desiredName?: string;
  desiredIcon?: ToolboxIconKey;
  currentHtml?: string;
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
}): Promise<
  | {
      ok: true;
      name: string;
      description: string;
      iconName: ToolboxIconKey;
      html: string;
    }
  | { ok: false; error: string }
> {
  const rawUrl = (params.profile ? params.profile.apiUrl : params.settings.apiUrl).trim();
  const apiKey = (params.profile ? params.profile.apiKey : params.settings.apiKey).trim();
  const model = (params.profile ? params.profile.model : params.settings.model).trim();

  if (!rawUrl || !apiKey || !model) {
    return {
      ok: false,
      error: '请先在桌面「设置 → 聊天 API」中配置接口地址、Key 与模型名称',
    };
  }

  const systemPrompt = `你是“AI 手机工具箱”的微应用工坊工程师。你需要根据用户需求，输出一个可直接运行在手机端（宽度约 360px）的单文件 HTML 微应用片段（包含 <style>、HTML 结构与 <script>）。

核心规范（必须严格遵守）：
1. **零外部依赖**：禁止引入任何外部 CDN JS/CSS（如 Tailwind CDN、jQuery、React CDN），全部使用原生 HTML + CSS + Vanilla JS。
2. **主题自适应**：优先使用内置 CSS 变量配色：--mp-bg、--mp-surface、--mp-surface-muted、--mp-tint、--mp-border、--mp-accent、--mp-accent-deep、--mp-ink、--mp-ink-muted、--mp-on-accent。
3. **手机端触控**：主容器 max-width: 360px; margin: 0 auto; padding: 14px; 按钮最小高度 42px~44px，字号清晰，数字使用 font-variant-numeric: tabular-nums。
4. **小手机桥接 SDK（window.MiniPhoneSDK，已预注入）**：
   - MiniPhoneSDK.storage.get(key, fallback) -> string
   - MiniPhoneSDK.storage.set(key, value) -> void（请用它持久化所有用户数据，不要依赖 window.localStorage）
   - MiniPhoneSDK.ai.ask(prompt, systemPrompt?) -> Promise<string>（当应用需要 AI 分析/文案/占卜时调用）
   - MiniPhoneSDK.context.getCharacters() -> Array<{id, name, relation}>
   - MiniPhoneSDK.context.getEffectiveTime() -> string
   - MiniPhoneSDK.toast(msg) -> void
5. **输出格式**：请严格只返回一个合法 JSON 对象（不要有多余说明），字段如下：
{
  "name": "简短应用名（2~8字）",
  "description": "一句话说明功能（25字内）",
  "iconName": "wrench|timer|sparkles|dice|notepad|calculator|compass|calendar|heart|music 选一",
  "html": "<style>...</style><div>...</div><script>...</script>"
}`;

  const userContent =
    params.mode === 'refine' && params.currentHtml?.trim()
      ? `请基于现有微应用源码，按用户的最新要求修改并完善：\n\n【修改要求】\n${params.userPrompt.trim()}\n\n【当前 HTML 源码】\n${params.currentHtml.trim()}`
      : `请生成一个手机端微应用：\n名称偏好：${params.desiredName?.trim() || '由你起一个贴切短名'}\n需求描述：${params.userPrompt.trim()}`;

  const res = await executeUnifiedChatRequest({
    rawUrl,
    apiKey,
    model,
    protocol: params.profile?.protocol ?? params.settings.protocol ?? 'auto',
    proxyMode: params.profile?.useProxy ?? params.settings.useProxy ?? 'auto',
    useStream: params.profile?.useStream ?? true,
    autoCompatRetry: params.profile?.autoCompatRetry ?? true,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    temperature: 0.45,
    maxTokens: Math.max(2400, params.profile?.maxTokens ?? 3200),
  });

  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  const text = stripReasoningBlocks(res.text).trim();
  const parsed = parseGeneratedAppPayload(
    text,
    params.desiredName?.trim() || params.userPrompt.trim().slice(0, 10) || '定制工具',
    params.desiredIcon ?? 'wrench'
  );

  if (!parsed) {
    return { ok: false, error: '未能解析出有效微应用代码，请重试或换更具体的描述' };
  }

  return { ok: true, ...parsed };
}

function escapePlaceholderText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CALCULATOR_PLACEHOLDER_HTML = `<style>
  .calc-wrap { max-width: 340px; margin: 0 auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
  .calc-screen { background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 20px; padding: 16px; text-align: right; }
  .calc-expr { min-height: 18px; font-size: 12px; color: var(--mp-ink-muted); font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .calc-val { margin-top: 6px; font-size: 32px; font-weight: 700; color: var(--mp-ink); font-variant-numeric: tabular-nums; word-break: break-all; }
  .calc-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .ckey { min-height: 50px; border-radius: 14px; border: 1px solid var(--mp-border); background: var(--mp-surface); color: var(--mp-ink); font-size: 16px; font-weight: 600; cursor: pointer; font-variant-numeric: tabular-nums; }
  .ckey:active { transform: scale(0.96); }
  .ckey.op { background: var(--mp-tint); color: var(--mp-accent-deep); }
  .ckey.eq { background: var(--mp-accent); color: var(--mp-on-accent); border-color: var(--mp-accent); }
  .ckey.zero { grid-column: span 2; }
  .hist { background: var(--mp-surface-soft); border: 1px solid var(--mp-border); border-radius: 14px; padding: 10px 12px; font-size: 11px; color: var(--mp-ink-muted); }
</style>
<div class="calc-wrap">
  <div class="calc-screen">
    <div id="calcExpr" class="calc-expr"></div>
    <div id="calcVal" class="calc-val">0</div>
  </div>
  <div class="calc-grid">
    <button type="button" class="ckey op" data-act="clear">C</button>
    <button type="button" class="ckey op" data-act="back">⌫</button>
    <button type="button" class="ckey op" data-val="%">%</button>
    <button type="button" class="ckey op" data-val="/">÷</button>
    <button type="button" class="ckey" data-val="7">7</button>
    <button type="button" class="ckey" data-val="8">8</button>
    <button type="button" class="ckey" data-val="9">9</button>
    <button type="button" class="ckey op" data-val="*">×</button>
    <button type="button" class="ckey" data-val="4">4</button>
    <button type="button" class="ckey" data-val="5">5</button>
    <button type="button" class="ckey" data-val="6">6</button>
    <button type="button" class="ckey op" data-val="-">−</button>
    <button type="button" class="ckey" data-val="1">1</button>
    <button type="button" class="ckey" data-val="2">2</button>
    <button type="button" class="ckey" data-val="3">3</button>
    <button type="button" class="ckey op" data-val="+">+</button>
    <button type="button" class="ckey zero" data-val="0">0</button>
    <button type="button" class="ckey" data-val=".">.</button>
    <button type="button" class="ckey eq" data-act="eval">=</button>
  </div>
  <div id="calcHist" class="hist">最近结果：暂无</div>
</div>
<script>
  (function () {
    var sdk = window.MiniPhoneSDK;
    var exprEl = document.getElementById('calcExpr');
    var valEl = document.getElementById('calcVal');
    var histEl = document.getElementById('calcHist');
    var expr = '';
    var lastRes = sdk.storage.get('last_calc', '');
    if (lastRes) histEl.textContent = '最近结果：' + lastRes;

    function safeEval(input) {
      var clean = input.replace(/[^0-9+\\-*/.%()]/g, '');
      if (!clean) return '0';
      try {
        var out = Function('"use strict"; return (' + clean + ')')();
        if (typeof out !== 'number' || !isFinite(out)) return '错误';
        return String(Math.round(out * 100000000) / 100000000);
      } catch (e) {
        return '错误';
      }
    }

    function render(valText) {
      exprEl.textContent = expr;
      valEl.textContent = valText !== undefined ? valText : (expr || '0');
    }

    document.querySelectorAll('.ckey').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-act');
        var val = btn.getAttribute('data-val');
        if (act === 'clear') {
          expr = '';
          render('0');
          return;
        }
        if (act === 'back') {
          expr = expr.slice(0, -1);
          render();
          return;
        }
        if (act === 'eval') {
          if (!expr) return;
          var res = safeEval(expr);
          histEl.textContent = '最近结果：' + expr + ' = ' + res;
          if (res !== '错误') {
            sdk.storage.set('last_calc', expr + ' = ' + res);
            expr = res;
          }
          render(res);
          return;
        }
        if (val) {
          expr += val;
          render();
        }
      });
    });
  })();
</script>`;

export function generatePlaceholderToolboxApp(params: {
  description: string;
  desiredName?: string;
  desiredIcon?: ToolboxIconKey;
}): {
  name: string;
  description: string;
  iconName: ToolboxIconKey;
  html: string;
} {
  const rawDesc = params.description.trim() || '自定义实用小工具';
  const lower = rawDesc.toLowerCase();

  // 1. 计算器模块
  if (/(计算器|算术|算数|四则|加减乘除|calc)/.test(lower)) {
    return {
      name: params.desiredName?.trim() || '实用计算器',
      description: rawDesc.slice(0, 80),
      iconName: params.desiredIcon ?? 'calculator',
      html: CALCULATOR_PLACEHOLDER_HTML,
    };
  }

  // 2. 备忘录 / 记事 / 待办模块
  if (/(备忘|便签|记事|笔记|待办|清单|todo|note|memo)/.test(lower)) {
    const memoTpl = BUILTIN_TOOLBOX_TEMPLATES.find((t) => t.iconName === 'notepad');
    if (memoTpl) {
      return {
        name: params.desiredName?.trim() || '随手备忘录',
        description: rawDesc.slice(0, 80),
        iconName: params.desiredIcon ?? 'notepad',
        html: memoTpl.html,
      };
    }
  }

  // 3. 计时器 / 番茄钟模块
  if (/(计时|倒数|番茄|闹钟|timer|pomodoro)/.test(lower)) {
    const timerTpl = BUILTIN_TOOLBOX_TEMPLATES.find((t) => t.iconName === 'timer');
    if (timerTpl) {
      return {
        name: params.desiredName?.trim() || '专注计时器',
        description: rawDesc.slice(0, 80),
        iconName: params.desiredIcon ?? 'timer',
        html: timerTpl.html,
      };
    }
  }

  // 4. 抽签 / 随机选择模块
  if (/(抽签|随机|转盘|骰子|选择|dice|random)/.test(lower)) {
    const diceTpl = BUILTIN_TOOLBOX_TEMPLATES.find((t) => t.iconName === 'dice');
    if (diceTpl) {
      return {
        name: params.desiredName?.trim() || '决策抽签器',
        description: rawDesc.slice(0, 80),
        iconName: params.desiredIcon ?? 'dice',
        html: diceTpl.html,
      };
    }
  }

  // 5. 通用占位功能模块（保留用户需求说明 + 可交互本地记录与计数器）
  const safeTitle = escapePlaceholderText(
    params.desiredName?.trim() || rawDesc.slice(0, 12) || '定制占位工具'
  );
  const safeDesc = escapePlaceholderText(rawDesc);

  return {
    name: params.desiredName?.trim() || rawDesc.slice(0, 12) || '定制占位工具',
    description: rawDesc.slice(0, 80),
    iconName: params.desiredIcon ?? 'wrench',
    html: `<style>
  .ph-wrap { max-width: 360px; margin: 0 auto; padding: 16px 14px 28px; display: flex; flex-direction: column; gap: 12px; }
  .ph-card { background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 20px; padding: 14px; }
  .ph-title { font-size: 15px; font-weight: 700; color: var(--mp-ink); }
  .ph-desc { margin-top: 6px; font-size: 12px; line-height: 1.5; color: var(--mp-ink-muted); }
  .ph-counter { margin-top: 12px; display: flex; align-items: center; justify-content: space-between; padding-top: 12px; border-top: 1px solid var(--mp-border); }
  .ph-num { font-size: 22px; font-weight: 700; color: var(--mp-accent-deep); font-variant-numeric: tabular-nums; }
  .ph-btns { display: flex; gap: 6px; }
  .ph-btn { min-width: 40px; min-height: 36px; border-radius: 10px; border: 1px solid var(--mp-border); background: var(--mp-tint); color: var(--mp-accent-deep); font-size: 14px; font-weight: 600; cursor: pointer; }
  .ph-form { display: flex; gap: 8px; }
  .ph-input { flex: 1; min-width: 0; min-height: 42px; border-radius: 12px; border: 1px solid var(--mp-border); background: var(--mp-surface); color: var(--mp-ink); padding: 0 12px; font-size: 13px; }
  .ph-add { min-height: 42px; padding: 0 14px; border: 0; border-radius: 12px; background: var(--mp-accent); color: var(--mp-on-accent); font-size: 13px; font-weight: 600; cursor: pointer; }
  .ph-list { display: flex; flex-direction: column; gap: 6px; }
  .ph-item { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--mp-border); background: var(--mp-surface); font-size: 13px; }
  .ph-del { border: 0; background: transparent; color: var(--mp-ink-muted); font-size: 12px; cursor: pointer; }
</style>
<div class="ph-wrap">
  <div class="ph-card">
    <div class="ph-title">${safeTitle}</div>
    <div class="ph-desc">功能占位模块：${safeDesc}</div>
    <div class="ph-counter">
      <span style="font-size:12px;color:var(--mp-ink-muted);">快捷计数</span>
      <div class="ph-btns">
        <button id="decBtn" type="button" class="ph-btn">-</button>
        <span id="cntVal" class="ph-num" style="min-width:36px;text-align:center;">0</span>
        <button id="incBtn" type="button" class="ph-btn">+</button>
      </div>
    </div>
  </div>
  <form id="noteForm" class="ph-form">
    <input id="noteInput" class="ph-input" placeholder="记录一条数据或待办..." />
    <button type="submit" class="ph-add">添加</button>
  </form>
  <div id="noteList" class="ph-list"></div>
</div>
<script>
  (function () {
    var sdk = window.MiniPhoneSDK;
    var count = Number(sdk.storage.get('cnt', '0')) || 0;
    var items = [];
    try { items = JSON.parse(sdk.storage.get('items', '[]')); } catch (e) { items = []; }
    if (!Array.isArray(items)) items = [];

    var cntEl = document.getElementById('cntVal');
    var listEl = document.getElementById('noteList');
    var inputEl = document.getElementById('noteInput');

    function render() {
      cntEl.textContent = String(count);
      listEl.innerHTML = '';
      items.forEach(function (txt, i) {
        var row = document.createElement('div');
        row.className = 'ph-item';
        var span = document.createElement('span');
        span.textContent = txt;
        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'ph-del';
        del.textContent = '删除';
        del.addEventListener('click', function () {
          items.splice(i, 1);
          sdk.storage.set('items', JSON.stringify(items));
          render();
        });
        row.appendChild(span);
        row.appendChild(del);
        listEl.appendChild(row);
      });
    }

    document.getElementById('incBtn').addEventListener('click', function () {
      count += 1;
      sdk.storage.set('cnt', String(count));
      render();
    });
    document.getElementById('decBtn').addEventListener('click', function () {
      count = Math.max(0, count - 1);
      sdk.storage.set('cnt', String(count));
      render();
    });
    document.getElementById('noteForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = inputEl.value.trim();
      if (!v) return;
      items.unshift(v);
      inputEl.value = '';
      sdk.storage.set('items', JSON.stringify(items));
      render();
    });

    render();
  })();
</script>`,
  };
}

export function exportToolboxAppJson(tool: ToolboxApp): string {
  return JSON.stringify(
    {
      format: 'mini_phone_toolbox_app_v1',
      name: tool.name,
      description: tool.description,
      iconName: tool.iconName,
      accentColor: tool.accentColor || '',
      prompt: tool.prompt,
      nativeRunner: tool.nativeRunner,
      html: tool.html,
    },
    null,
    2
  );
}

export function parseToolboxAppImportJson(raw: string):
  | {
      ok: true;
      data: Omit<ToolboxApp, 'id' | 'createdAt' | 'updatedAt'>;
    }
  | { ok: false; error: string } {
  try {
    const obj = JSON.parse(raw) as Partial<{
      name: string;
      description: string;
      iconName: ToolboxIconKey;
      accentColor: string;
      prompt: string;
      nativeRunner: 'music_player';
      html: string;
    }>;
    const isNativeMusic = obj?.nativeRunner === 'music_player';
    if (
      !obj ||
      typeof obj !== 'object' ||
      (!isNativeMusic && (typeof obj.html !== 'string' || !obj.html.trim()))
    ) {
      return { ok: false, error: 'JSON 中缺少有效的 html 应用代码' };
    }
    const iconName = TOOLBOX_ICON_KEYS.includes(obj.iconName as ToolboxIconKey)
      ? (obj.iconName as ToolboxIconKey)
      : 'wrench';
    return {
      ok: true,
      data: {
        name: (obj.name || '导入小工具').trim().slice(0, 24),
        description: (obj.description || '从 JSON 导入的工具箱应用').trim().slice(0, 80),
        iconName,
        accentColor: typeof obj.accentColor === 'string' ? obj.accentColor : undefined,
        prompt: typeof obj.prompt === 'string' ? obj.prompt : '',
        nativeRunner: isNativeMusic ? 'music_player' : undefined,
        html: typeof obj.html === 'string' ? obj.html.trim() : '',
      },
    };
  } catch {
    return { ok: false, error: 'JSON 解析失败，请检查文件格式' };
  }
}
