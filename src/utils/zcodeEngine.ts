import type {
  AiSummarySettings,
  ChatApiProfile,
  ZCodeAgentMode,
  ZCodeFile,
  ZCodeMessage,
  ZCodeProject,
  ZCodeToolTrace,
} from '../types/models';
import type { TokenUsageCallback } from './chatPromptEngine';
import {
  extractModelReplyText,
  extractTokenUsage,
  normalizeChatCompletionsUrl,
  stripReasoningBlocks,
} from './sillyTavernEngine';

export interface ZCodeSlashCommandDef {
  command: string;
  usage: string;
  description: string;
}

export const ZCODE_SLASH_COMMANDS: ZCodeSlashCommandDef[] = [
  { command: '/goal', usage: '/goal <目标内容>', description: '设定或更新当前工作区任务目标' },
  { command: '/plan', usage: '/plan [任务描述]', description: '切换到计划模式并拆解执行步骤' },
  { command: '/build', usage: '/build [修改需求]', description: '切换到实现模式直接生成或修改文件' },
  { command: '/preview', usage: '/preview', description: '检查入口文件并生成可交互预览页' },
  { command: '/compact', usage: '/compact', description: '压缩当前长对话历史为结构化上下文摘要' },
];

export type ParsedZCodeSlash =
  | { kind: 'goal'; objective: string }
  | { kind: 'empty_goal' }
  | { kind: 'compact' }
  | { kind: 'plan'; prompt: string }
  | { kind: 'build'; prompt: string }
  | { kind: 'preview' };

export function parseZCodeSlashCommand(raw: string): ParsedZCodeSlash | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return null;
  const match = trimmed.match(/^\/([^\s]+)(?:\s+([\s\S]*))?$/);
  if (!match) return null;
  const cmd = match[1].toLowerCase();
  const args = (match[2] ?? '').trim();

  if (cmd === 'goal' || cmd === 'target') {
    return args ? { kind: 'goal', objective: args } : { kind: 'empty_goal' };
  }
  if (cmd === 'compact' || cmd === 'compress') {
    return { kind: 'compact' };
  }
  if (cmd === 'plan') {
    return { kind: 'plan', prompt: args };
  }
  if (cmd === 'build') {
    return { kind: 'build', prompt: args };
  }
  if (cmd === 'preview') {
    return { kind: 'preview' };
  }
  return null;
}

export interface ZCodeWorkflowTemplate {
  id: string;
  name: string;
  skillKey: string;
  summary: string;
  recommendedMode: ZCodeAgentMode;
  promptTemplate: string;
}

export const ZCODE_BUILTIN_WORKFLOWS: ZCodeWorkflowTemplate[] = [
  {
    id: 'wf_design_proto',
    name: '网页设计与交互原型',
    skillKey: 'design',
    summary: '根据需求设计手机端高可读界面并输出可运行 HTML/CSS/JS',
    recommendedMode: 'build',
    promptTemplate:
      '请使用 design 技能为当前工作区打造一个手机端可交互页面，确保色彩克制、按钮触控区大于 44px，并将代码写入 index.html、style.css 和 app.js。',
  },
  {
    id: 'wf_brainstorm_plan',
    name: '需求拆解与实施计划',
    skillKey: 'brainstorming',
    summary: '先理清需求边界、文件结构与交互流程，再分步落实',
    recommendedMode: 'plan',
    promptTemplate:
      '请先进入计划模式，分析当前工作区已有文件，列出清晰的模块拆分、数据流与修改步骤清单，暂不直接重写全部文件。',
  },
  {
    id: 'wf_code_review',
    name: '代码审查与结构优化',
    skillKey: 'code-review',
    summary: '检查当前工作区代码缺陷、边界空值、可访问性与布局溢出',
    recommendedMode: 'build',
    promptTemplate:
      '请审查当前工作区的所有代码文件，指出潜在 bug、移动端溢出或未绑定事件的问题，并直接输出修复后的文件。',
  },
  {
    id: 'wf_doodle_polish',
    name: '素淡涂鸦质感升级',
    skillKey: 'frontend-polish',
    summary: '为当前页面统一纸面米白底色、藏青墨线描边与高亮排版',
    recommendedMode: 'build',
    promptTemplate:
      '请在不改变核心功能的前提下，将当前工作区界面的样式优化为素淡涂鸦纸面风格（纸白背景、细腻墨线边框、清晰等宽数字排版）。',
  },
];

export interface ZCodeProjectTemplate {
  id: string;
  name: string;
  description: string;
  goal: string;
  files: Omit<ZCodeFile, 'updatedAt'>[];
}

export const ZCODE_PROJECT_TEMPLATES: ZCodeProjectTemplate[] = [
  {
    id: 'tpl_doodle_pad',
    name: '涂鸦清单实验页',
    description: '包含 index.html / style.css / app.js 的标准前端三件套',
    goal: '维护一个轻量可交互的纸面清单应用',
    files: [
      {
        path: 'index.html',
        language: 'html',
        content: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>纸面灵感便签</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="sheet">
    <header class="sheet-head">
      <div>
        <p class="kicker">工作吧</p>
        <h1>纸面灵感清单</h1>
      </div>
      <span id="countLabel" class="count">0 项</span>
    </header>
    <form id="todoForm" class="entry-form">
      <input id="todoInput" type="text" placeholder="写下一条待办或代码想法..." autocomplete="off" />
      <button type="submit">记下</button>
    </form>
    <ul id="todoList" class="todo-list"></ul>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
      },
      {
        path: 'style.css',
        language: 'css',
        content: `* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 18px 14px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: #f9f7f2;
  color: #1f2a44;
}
.sheet {
  max-width: 420px;
  margin: 0 auto;
  background: #fcfbf8;
  border: 1.5px solid rgba(31, 42, 68, 0.22);
  border-radius: 18px;
  padding: 18px 16px;
}
.sheet-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  border-bottom: 1px dashed rgba(31, 42, 68, 0.18);
  padding-bottom: 12px;
  margin-bottom: 14px;
}
.kicker { margin: 0 0 4px; font-size: 11px; color: #5f82aa; font-weight: 600; }
h1 { margin: 0; font-size: 20px; }
.count { font-size: 13px; color: #647687; font-variant-numeric: tabular-nums; }
.entry-form { display: flex; gap: 8px; margin-bottom: 14px; }
.entry-form input {
  flex: 1;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid rgba(31, 42, 68, 0.22);
  background: #f9f7f2;
  color: #1f2a44;
  font-size: 14px;
}
.entry-form button {
  min-height: 44px;
  padding: 0 16px;
  border-radius: 12px;
  border: 1px solid #1f2a44;
  background: #1f2a44;
  color: #fcfbf8;
  font-weight: 600;
  cursor: pointer;
}
.todo-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
.todo-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid rgba(31, 42, 68, 0.14);
  background: #f5f2ea;
}
.todo-item.done span { text-decoration: line-through; opacity: 0.55; }
.todo-item button {
  border: 0;
  background: transparent;
  color: #be6247;
  font-size: 12px;
  cursor: pointer;
  padding: 6px;
}`,
      },
      {
        path: 'app.js',
        language: 'javascript',
        content: `const items = [
  { text: '用 /plan 拆解下个页面改版方案', done: false },
  { text: '在「预览」标签查看实时界面效果', done: true },
];
const form = document.getElementById('todoForm');
const input = document.getElementById('todoInput');
const list = document.getElementById('todoList');
const countLabel = document.getElementById('countLabel');

function render() {
  list.innerHTML = '';
  items.forEach((item, idx) => {
    const li = document.createElement('li');
    li.className = 'todo-item' + (item.done ? ' done' : '');
    const span = document.createElement('span');
    span.textContent = item.text;
    span.style.flex = '1';
    span.style.cursor = 'pointer';
    span.onclick = () => { items[idx].done = !items[idx].done; render(); };
    const del = document.createElement('button');
    del.textContent = '删除';
    del.onclick = () => { items.splice(idx, 1); render(); };
    li.append(span, del);
    list.appendChild(li);
  });
  const left = items.filter((x) => !x.done).length;
  countLabel.textContent = left + ' / ' + items.length + ' 项';
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = input.value.trim();
  if (!val) return;
  items.unshift({ text: val, done: false });
  input.value = '';
  render();
});
render();`,
      },
    ],
  },
  {
    id: 'tpl_blank',
    name: '空白代码工作区',
    description: '只含 README.md，适合从零搭建或代码规划',
    goal: '自由探索与构建新任务',
    files: [
      {
        path: 'README.md',
        language: 'markdown',
        content: `# 新建工作吧项目

你可以在「对话」标签向 AI 派活，例如：
- 做一个可调节专注时长的极简番茄钟页面
- 用 /plan 规划一个移动端 Markdown 笔记结构
- 用 @README.md 引用文件并补充方案`,
      },
    ],
  },
];

export function inferLanguageFromPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.py')) return 'python';
  return 'text';
}

export function createZCodeProjectFromTemplate(
  templateId: string,
  customName?: string
): ZCodeProject {
  const tpl =
    ZCODE_PROJECT_TEMPLATES.find((t) => t.id === templateId) ?? ZCODE_PROJECT_TEMPLATES[0];
  const now = Date.now();
  return {
    id: `zc_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: customName?.trim() || tpl.name,
    goal: tpl.goal,
    agentMode: 'build',
    files: tpl.files.map((f) => ({
      ...f,
      updatedAt: now,
    })),
    messages: [],
    queue: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function extractMentionedFiles(text: string, files: ZCodeFile[]): ZCodeFile[] {
  const matched: ZCodeFile[] = [];
  const seen = new Set<string>();
  const matches = text.matchAll(/@([^\s@，。,；;]+)/g);
  for (const m of matches) {
    const token = m[1].trim();
    const found = files.find(
      (f) => f.path === token || f.path.toLowerCase() === token.toLowerCase()
    );
    if (found && !seen.has(found.path)) {
      seen.add(found.path);
      matched.push(found);
    }
  }
  return matched;
}

export interface WorkspaceStorageItem {
  path: string;
  bytes: number;
  ratio: number;
  language: string;
}

export function computeWorkspaceStorageStats(files: ZCodeFile[]): {
  totalBytes: number;
  items: WorkspaceStorageItem[];
} {
  const encoder = new TextEncoder();
  const raw = files.map((f) => ({
    path: f.path,
    bytes: encoder.encode(f.content).length,
    language: f.language,
  }));
  const totalBytes = raw.reduce((sum, r) => sum + r.bytes, 0);
  const items = raw
    .sort((a, b) => b.bytes - a.bytes)
    .map((r) => ({
      ...r,
      ratio: totalBytes > 0 ? Math.round((r.bytes / totalBytes) * 100) : 0,
    }));
  return { totalBytes, items };
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeHtmlBasic(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function compileZCodePreviewHtml(project: ZCodeProject): {
  html: string;
  hasHtmlEntry: boolean;
  entryFileName: string;
} {
  const htmlFile =
    project.files.find((f) => f.path.toLowerCase() === 'index.html') ??
    project.files.find((f) => f.path.toLowerCase().endsWith('.html'));

  if (!htmlFile) {
    const fileCards = project.files
      .map(
        (f) => `<div style="padding:12px;border:1px solid rgba(31,42,68,0.16);border-radius:12px;background:#fcfbf8;margin-bottom:10px;">
          <div style="font-weight:600;font-size:13px;margin-bottom:6px;color:#1f2a44;">${escapeHtmlBasic(f.path)}</div>
          <pre style="margin:0;white-space:pre-wrap;word-break:break-word;font-size:12px;color:#4a5a6a;">${escapeHtmlBasic(f.content.slice(0, 600))}</pre>
        </div>`
      )
      .join('');

    return {
      hasHtmlEntry: false,
      entryFileName: '无 HTML 入口',
      html: `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:18px;font-family:-apple-system,sans-serif;background:#f9f7f2;color:#1f2a44;">
  <h2 style="margin:0 0 6px;font-size:16px;">${escapeHtmlBasic(project.name)}</h2>
  <p style="margin:0 0 14px;font-size:12px;color:#647687;">当前工作区暂无 .html 入口文件，以下为工作区文件摘要。可发送 /preview 或让 AI 生成 index.html。</p>
  ${fileCards}
</body>
</html>`,
    };
  }

  let doc = htmlFile.content;
  const cssFiles = project.files.filter((f) => f.path.toLowerCase().endsWith('.css'));
  const jsFiles = project.files.filter(
    (f) => f.path.toLowerCase().endsWith('.js') || f.path.toLowerCase().endsWith('.mjs')
  );

  for (const css of cssFiles) {
    const escPath = css.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    doc = doc.replace(
      new RegExp(`<link[^>]*href=["'](?:\\./)?${escPath}["'][^>]*>`, 'gi'),
      ''
    );
  }
  for (const js of jsFiles) {
    const escPath = js.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    doc = doc.replace(
      new RegExp(`<script[^>]*src=["'](?:\\./)?${escPath}["'][^>]*>\\s*</script>`, 'gi'),
      ''
    );
  }

  const combinedCss = cssFiles.map((f) => `/* ${f.path} */\n${f.content}`).join('\n\n');
  const combinedJs = jsFiles
    .map((f) => `/* ${f.path} */\n${f.content}`)
    .join('\n\n');

  const styleTag = combinedCss ? `<style>\n${combinedCss}\n</style>` : '';
  const scriptTag = combinedJs
    ? `<script>\ntry {\n${combinedJs}\n} catch (err) { console.error(err); }\n</script>`
    : '';

  if (/<\/head>/i.test(doc)) {
    doc = doc.replace(/<\/head>/i, `${styleTag}\n</head>`);
  } else {
    doc = `${styleTag}\n${doc}`;
  }

  if (/<\/body>/i.test(doc)) {
    doc = doc.replace(/<\/body>/i, `${scriptTag}\n</body>`);
  } else {
    doc = `${doc}\n${scriptTag}`;
  }

  return {
    hasHtmlEntry: true,
    entryFileName: htmlFile.path,
    html: doc,
  };
}

export interface ParsedWorkspacePatch {
  displayText: string;
  reasoningSummary: string;
  writes: Array<{ path: string; content: string }>;
  deletes: string[];
}

export function extractReasoningText(raw: string): string {
  const matches = [...raw.matchAll(/<(?:think|thinking|thought)>([\s\S]*?)<\/(?:think|thinking|thought)>/gi)];
  return matches.map((m) => m[1].trim()).filter(Boolean).join('\n\n');
}

export function parseAgentWorkspaceReply(rawText: string): ParsedWorkspacePatch {
  const reasoningSummary = extractReasoningText(rawText);
  let cleaned = stripReasoningBlocks(rawText).trim();

  const writes: Array<{ path: string; content: string }> = [];
  const deletes: string[] = [];

  const fileTagRegex = /<zcode_file\s+path=["']([^"']+)["']\s*>([\s\S]*?)<\/zcode_file>/gi;
  cleaned = cleaned.replace(fileTagRegex, (_full, rawPath: string, body: string) => {
    const path = rawPath.trim().replace(/^\/+/, '');
    if (path) {
      writes.push({ path, content: body.replace(/^\n+|\n+$/g, '') });
    }
    return '';
  });

  const deleteTagRegex = /<zcode_delete\s+path=["']([^"']+)["']\s*\/?>/gi;
  cleaned = cleaned.replace(deleteTagRegex, (_full, rawPath: string) => {
    const path = rawPath.trim().replace(/^\/+/, '');
    if (path) deletes.push(path);
    return '';
  });

  if (writes.length === 0) {
    const fencedRegex = /```([a-zA-Z0-9_-]*)(?:[ \t]+path=([^\s`]+))?\n([\s\S]*?)```/g;
    let match: RegExpExecArray | null;
    while ((match = fencedRegex.exec(cleaned)) !== null) {
      const lang = (match[1] || '').toLowerCase();
      let path = (match[2] || '').trim();
      let body = match[3] || '';
      if (!path) {
        const firstLineMatch = body.match(/^(?:\/\/|#|<!--)\s*file:\s*([^\s>]+)(?:\s*-->)?\s*\n/i);
        if (firstLineMatch) {
          path = firstLineMatch[1].trim();
          body = body.slice(firstLineMatch[0].length);
        } else if (lang === 'html') {
          path = 'index.html';
        } else if (lang === 'css') {
          path = 'style.css';
        } else if (lang === 'js' || lang === 'javascript') {
          path = 'app.js';
        }
      }
      if (path) {
        writes.push({ path: path.replace(/^\/+/, ''), content: body.replace(/\n+$/, '') });
      }
    }
  }

  const displayText =
    cleaned.replace(/\n{3,}/g, '\n\n').trim() ||
    (writes.length > 0 ? `已更新 ${writes.map((w) => w.path).join('、')}。` : rawText.trim());

  return {
    displayText,
    reasoningSummary,
    writes,
    deletes,
  };
}

export async function runZCodeAgentTurn(params: {
  project: ZCodeProject;
  userPrompt: string;
  mentionedFiles: ZCodeFile[];
  settings: AiSummarySettings;
  profile?: ChatApiProfile | null;
  onTokenUsage?: TokenUsageCallback;
}): Promise<
  | {
      ok: true;
      message: ZCodeMessage;
      updatedFiles: ZCodeFile[];
    }
  | { ok: false; error: string }
> {
  const { project, userPrompt, mentionedFiles, settings, profile, onTokenUsage } = params;

  const rawUrl = (profile ? profile.apiUrl : settings.apiUrl).trim();
  const apiUrl = normalizeChatCompletionsUrl(rawUrl);
  const apiKey = (profile ? profile.apiKey : settings.apiKey).trim();
  const model = (profile ? profile.model : settings.model).trim();

  if (!apiUrl || !apiKey || !model) {
    return {
      ok: false,
      error: '请先在桌面「设置 → 聊天 API」中配置接口地址、Key 与模型名称后再向工作吧派活',
    };
  }

  const fileManifest = project.files
    .map((f) => `- ${f.path} (${f.language}, ${f.content.split('\n').length} 行)`)
    .join('\n');

  const contextFiles: ZCodeFile[] = [];
  const addedPaths = new Set<string>();
  for (const mf of mentionedFiles) {
    contextFiles.push(mf);
    addedPaths.add(mf.path);
  }
  for (const pf of project.files) {
    if (!addedPaths.has(pf.path) && pf.content.length <= 4500 && contextFiles.length < 4) {
      contextFiles.push(pf);
      addedPaths.add(pf.path);
    }
  }

  const filesPayloadText = contextFiles
    .map((f) => `### ${f.path}\n\`\`\`${f.language}\n${f.content}\n\`\`\``)
    .join('\n\n');

  const modeInstruction =
    project.agentMode === 'plan'
      ? `当前处于【计划模式 (Plan Mode)】：请先深度梳理实现思路、风险点与逐步修改计划（分条清晰说明），除非用户明确要求立即写文件，否则不要修改代码文件。`
      : `当前处于【执行构建模式 (Build Mode)】：如需新增或修改工作区文件，请务必使用 <zcode_file path="文件名">完整文件内容</zcode_file> 标签输出；如需删除文件请使用 <zcode_delete path="文件名" />。在标签外用简洁中文说明你做了什么改动。`;

  const systemPrompt = [
    `你是运行在手机桌面端工作台里的「工作吧」AI 编程与任务智能体。`,
    `当前项目名称：${project.name}`,
    project.goal ? `当前任务目标：${project.goal}` : '',
    modeInstruction,
    `当前工作区文件清单：\n${fileManifest || '（暂无文件）'}`,
    filesPayloadText ? `参考文件内容：\n${filesPayloadText}` : '',
    `注意：手机屏幕宽度较窄（约 375-400px），编写任何网页或小工具界面时请确保移动端单列适配、触控按钮不小于 44px、不依赖外部 CDN 脚本。`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const recentHistory = project.messages.slice(-14).map((m) => ({
    role: (m.role === 'system' ? 'user' : m.role) as 'user' | 'assistant',
    content: m.content,
  }));

  const payloadMessages = [
    { role: 'system' as const, content: systemPrompt },
    ...recentHistory,
    { role: 'user' as const, content: userPrompt },
  ];

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: payloadMessages,
        temperature: project.agentMode === 'plan' ? 0.5 : 0.4,
        max_tokens: Math.max(profile?.maxTokens ?? 2048, 2048),
      }),
    });

    if (!response.ok) {
      return { ok: false, error: `工作吧请求失败 (${response.status})` };
    }

    const data = (await response.json()) as unknown;
    const rawReply = extractModelReplyText(data).trim();
    if (!rawReply) {
      return { ok: false, error: '模型返回为空，请重试' };
    }

    const usage = extractTokenUsage(data, payloadMessages, rawReply);
    onTokenUsage?.({
      characterId: project.id,
      characterName: `工作吧 · ${project.name}`,
      mode: 'chat',
      model,
      ...usage,
    });

    const parsed = parseAgentWorkspaceReply(rawReply);
    const now = Date.now();
    const traces: ZCodeToolTrace[] = [];

    for (const mf of mentionedFiles) {
      traces.push({
        id: `tr_r_${now}_${Math.random().toString(36).slice(2, 6)}`,
        action: 'read',
        target: mf.path,
        summary: `读取 @${mf.path} 作为上下文`,
        status: 'done',
      });
    }

    if (project.agentMode === 'plan') {
      traces.push({
        id: `tr_p_${now}_${Math.random().toString(36).slice(2, 6)}`,
        action: 'plan',
        target: project.name,
        summary: '完成方案规划拆解',
        status: 'done',
      });
    }

    let nextFiles = [...project.files];
    for (const w of parsed.writes) {
      const idx = nextFiles.findIndex((f) => f.path === w.path);
      const updatedFile: ZCodeFile = {
        path: w.path,
        content: w.content,
        language: inferLanguageFromPath(w.path),
        updatedAt: now,
      };
      if (idx >= 0) {
        nextFiles[idx] = updatedFile;
      } else {
        nextFiles.push(updatedFile);
      }
      traces.push({
        id: `tr_w_${now}_${Math.random().toString(36).slice(2, 6)}`,
        action: 'write',
        target: w.path,
        summary: `写入 ${w.path} (${w.content.split('\n').length} 行)`,
        status: 'done',
      });
    }

    for (const delPath of parsed.deletes) {
      if (nextFiles.some((f) => f.path === delPath)) {
        nextFiles = nextFiles.filter((f) => f.path !== delPath);
        traces.push({
          id: `tr_d_${now}_${Math.random().toString(36).slice(2, 6)}`,
          action: 'delete',
          target: delPath,
          summary: `删除 ${delPath}`,
          status: 'done',
        });
      }
    }

    if (parsed.writes.some((w) => w.path.endsWith('.html') || w.path.endsWith('.css') || w.path.endsWith('.js'))) {
      traces.push({
        id: `tr_pv_${now}_${Math.random().toString(36).slice(2, 6)}`,
        action: 'preview',
        target: '实时预览页',
        summary: '已更新预览包，可切至「预览」查看',
        status: 'done',
      });
    }

    const assistantMsg: ZCodeMessage = {
      id: `zcm_${now}_${Math.random().toString(36).slice(2, 7)}`,
      role: 'assistant',
      content: parsed.displayText,
      reasoningSummary: parsed.reasoningSummary || undefined,
      toolTraces: traces.length > 0 ? traces : undefined,
      modeUsed: project.agentMode,
      createdAt: now,
    };

    return {
      ok: true,
      message: assistantMsg,
      updatedFiles: nextFiles,
    };
  } catch {
    return {
      ok: false,
      error: '网络请求失败，请检查聊天 API 地址与网络设置',
    };
  }
}

export function compactZCodeMessages(messages: ZCodeMessage[]): {
  compactedMessages: ZCodeMessage[];
  trace: ZCodeToolTrace;
} {
  if (messages.length <= 4) {
    return {
      compactedMessages: messages,
      trace: {
        id: `tr_cmp_${Date.now()}`,
        action: 'compact',
        target: '上下文对话',
        summary: '当前对话条数较少，无需大幅压缩',
        status: 'done',
      },
    };
  }

  const head = messages.slice(0, messages.length - 3);
  const tail = messages.slice(-3);
  const bulletSummary = head
    .filter((m) => m.role !== 'system')
    .map((m) => `- ${m.role === 'user' ? '指令' : '结果'}：${m.content.replace(/\s+/g, ' ').slice(0, 80)}`)
    .slice(-8)
    .join('\n');

  const now = Date.now();
  const compactMsg: ZCodeMessage = {
    id: `zcm_compact_${now}`,
    role: 'system',
    content: `【上下文压缩摘要（已合并前 ${head.length} 条记录）】\n${bulletSummary}`,
    toolTraces: [
      {
        id: `tr_cmp_${now}`,
        action: 'compact',
        target: `${head.length} 条历史`,
        summary: `已压缩 ${head.length} 条对话，保留最近 ${tail.length} 条`,
        status: 'done',
      },
    ],
    createdAt: now,
  };

  return {
    compactedMessages: [compactMsg, ...tail],
    trace: compactMsg.toolTraces![0],
  };
}
