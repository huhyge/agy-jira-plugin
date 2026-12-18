import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { z } from 'zod/v4';

interface JiraUser {
  accountId: string;
  displayName: string;
  email?: string;
}

interface JiraIssueSummary {
  id: string;
  key: string;
  url: string;
  title: string;
  issueType?: { name: string; subtask: boolean } | null;
  status?: { name: string; categoryKey: string } | null;
  priority?: { name: string } | null;
  assignee?: JiraUser | null;
  reporter?: JiraUser | null;
  parent?: { key: string; title: string } | null;
  sprint?: string | null;
  storyPoints?: number | null;
  subtaskCount?: number;
  attachmentCount?: number;
  commentCount?: number;
  updatedAt?: string | null;
}

interface JiraChecklistItem {
  text: string;
  state: string;
  statusName: string;
  done: boolean;
}

interface JiraAttachment {
  id: string;
  filename: string;
  size: number;
  mimeType: string;
  author: string;
  created: string;
  url: string;
}

interface JiraIssueDetail extends JiraIssueSummary {
  description?: string;
  labels?: string[];
  components?: string[];
  checklist?: { progress: string; doneCount: number; totalCount: number; items: JiraChecklistItem[] } | null;
  customFields?: Array<{ id: string; name: string; value: string }>;
  subtasks?: Array<{ key: string; title: string; status: string; statusCategory: string; issueType: string; assignee?: JiraUser | null }>;
  issueLinks?: Array<{ relation: string; key: string; title: string; status: string }>;
  attachments?: JiraAttachment[];
  comments?: Array<{ id: string; body: string; createdAt: string; author?: JiraUser | null }>;
}

interface WorkspaceLink {
  id: string;
  issueKey: string;
  workspacePath: string;
  branch?: string;
  note?: string;
}

interface SprintInfo {
  id: number;
  name: string;
  state: string;
  boardName: string;
}

interface PublicSite {
  id: string;
  name: string;
  siteUrl: string;
  authType: 'basic' | 'pat';
  username: string;
  viewer?: JiraUser | null;
}

interface AttachmentCacheEntry {
  loading?: boolean;
  error?: string;
  contentType?: string;
  base64?: string;
  text?: string | null;
}

interface AgyProject {
  id: string;
  name: string;
  folders: string[];
}

interface AgyModel {
  id: string;
  label: string;
  recommended?: boolean;
}

interface ProjectLinkRecord {
  issueKey: string;
  projectId: string;
  projectName: string;
  folders?: string[];
}

interface LinkedConversation {
  id: string;
  title: string;
  projectId: string;
  projectName?: string;
  runState: string;
  pinned?: boolean;
  updateTime: string;
}

interface LocateModalState {
  issueKey: string;
  issueTitle: string;
  conversations: LinkedConversation[];
  locatingId: string | null;
}

interface LaunchModalState {
  issueKey: string;
  issueTitle: string;
  projectId: string;
  model: string;
  title: string;
  preset: 'implement' | 'review' | 'blank';
  prompt: string;
  autoCommentSql: boolean;
  saveAssociation: boolean;
  submitting: boolean;
}

interface AppState {
  connected: boolean;
  needsAuth: boolean;
  defaultSiteUrl: string;
  view: 'issues' | 'sprints' | 'links' | 'settings' | 'create';
  layout: 'split' | 'cards' | 'kanban';
  drawerOpen: boolean;
  viewer?: JiraUser | null;
  publicConfig: { activeSiteId: string | null; activeSite: PublicSite | null; sites: PublicSite[] };
  workspaceLinks: WorkspaceLink[];
  projectLinks: Record<string, ProjectLinkRecord>;
  preferences: { lastModel?: string; lastProjectId?: string; autoCommentSql?: boolean };
  agyOptions: { projects: AgyProject[]; models: AgyModel[]; currentProjectId?: string };
  issueConversations: LinkedConversation[];
  conversationsByIssue: Record<string, LinkedConversation[]>;
  locateModal: LocateModalState | null;
  locatedConversation: LinkedConversation | null;
  launchModal: LaunchModalState | null;
  issues: JiraIssueSummary[];
  total?: number;
  sprints: SprintInfo[];
  selectedIssue: JiraIssueDetail | null;
  transitions: Array<{ id: string; name: string; toStatus: string }>;
  activeFilter: string;
  activeJql: string;
  searchText: string;
  projectFilter: string;
  sprintFilter: string;
  statusFilter: string;
  personFilter: string;
  personRole: 'assignee' | 'reporter' | 'any';
  mobileDetailOpen: boolean;
  loading: boolean;
  detailLoading: boolean;
  draggingKey: string | null;
  banner: { kind: 'info' | 'ok' | 'err'; text: string } | null;
  pluginVersion: string;
  updateInfo: {
    ok?: boolean;
    repoSlug?: string;
    currentVersion?: string;
    latestVersion?: string;
    tagName?: string;
    hasUpdate?: boolean;
    downloadUrl?: string;
    releaseUrl?: string;
    releaseNotes?: string;
    isGitRepo?: boolean;
    checkedAt?: number;
    error?: string;
  } | null;
  updateDismissed: boolean;
  checkingUpdate: boolean;
  applyingUpdate: boolean;
  updateAppliedVersion: string;
  attachmentCache: Record<string, AttachmentCacheEntry>;
  previewModal: { filename: string; url: string } | null;
  authForm: {
    siteUrl: string;
    authType: 'basic' | 'pat';
    username: string;
    secret: string;
    name: string;
  };
}

const app = new App({ name: 'Jira Workbench', version: '1.1.0' }, {});

const state: AppState = {
  connected: false,
  needsAuth: true,
  defaultSiteUrl: '',
  view: 'issues',
  layout: 'cards',
  drawerOpen: false,
  viewer: null,
  publicConfig: { activeSiteId: null, activeSite: null, sites: [] },
  workspaceLinks: [],
  projectLinks: {},
  preferences: {},
  agyOptions: { projects: [], models: [], currentProjectId: '' },
  issueConversations: [],
  conversationsByIssue: {},
  locateModal: null,
  locatedConversation: null,
  launchModal: null,
  issues: [],
  total: 0,
  sprints: [],
  selectedIssue: null,
  transitions: [],
  activeFilter: 'involved',
  activeJql: '',
  searchText: '',
  projectFilter: '',
  sprintFilter: '',
  statusFilter: '',
  personFilter: '',
  personRole: 'assignee',
  mobileDetailOpen: false,
  loading: true,
  detailLoading: false,
  draggingKey: null,
  banner: null,
  pluginVersion: '1.1.0',
  updateInfo: null,
  updateDismissed: false,
  checkingUpdate: false,
  applyingUpdate: false,
  updateAppliedVersion: '',
  attachmentCache: {},
  previewModal: null,
  authForm: {
    siteUrl: '',
    authType: 'basic',
    username: '',
    secret: '',
    name: '',
  },
};

const codeBlockStore: string[] = [];
let lastSyncAt = 0;

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function statusPillClass(categoryKey?: string): string {
  if (categoryKey === 'done') return 'done';
  if (categoryKey === 'indeterminate') return 'indeterminate';
  return 'new';
}

function splitModulePrefix(title: string): { mod: string; text: string } {
  const m = String(title || '').match(/^\s*[【\[]([^】\]]{1,12})[】\]]\s*(.+)$/);
  if (!m) return { mod: '', text: title || '' };
  return { mod: m[1].trim(), text: m[2].trim() };
}

const AVATAR_COLORS = ['#0052cc', '#00875a', '#6554c0', '#ff8b00', '#00a3bf', '#de350b'];

function renderAvatar(user?: JiraUser | null): string {
  const name = user?.displayName || user?.accountId || '';
  if (!name) return `<span class="avatar" style="background:var(--fg-3);">?</span>`;
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const color = AVATAR_COLORS[hash % AVATAR_COLORS.length];
  const initial = name.slice(0, 1).toUpperCase();
  return `<span class="avatar" style="background:${color};" title="${esc(name)}">${esc(initial)}</span>`;
}

function isImageFilename(name: string): boolean {
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name);
}

function isTextFilename(name: string): boolean {
  return /\.(md|txt|sql|json|xml|yml|yaml|html|csv|log)$/i.test(name);
}

function registerCodeBlock(code: string, lang = 'text'): string {
  const idx = codeBlockStore.length;
  codeBlockStore.push(code);
  return `
    <div class="code-wrap">
      <div class="code-head">
        <span>${esc(lang.toUpperCase())}</span>
        <button type="button" class="btn xs" data-copy-code="${idx}">复制</button>
      </div>
      <pre class="code-pre">${esc(code)}</pre>
    </div>
  `;
}

/**
 * Render Jira Wiki markup (code blocks, SQL blocks, attachments, inline images, links, inline code) safely.
 */
function renderJiraText(rawText: string, attachments: JiraAttachment[] = []): string {
  const text = String(rawText || '').trim();
  if (!text) return '';

  const attMap = new Map<string, JiraAttachment>();
  for (const att of attachments) {
    if (att.filename) attMap.set(att.filename, att);
  }

  const tokens: Array<{ type: 'block'; html: string } | { type: 'text'; value: string }> = [];
  const blockRegex = /\{code(?::([a-zA-Z0-9_-]+))?\}([\s\S]*?)\{code\}|(^|\n)sql:\s*\n([\s\S]+?)(?=\n\n|$)/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    if (match[2] !== undefined) {
      tokens.push({ type: 'block', html: registerCodeBlock(match[2].replace(/^\r?\n|\r?\n$/g, ''), match[1] || 'code') });
    } else if (match[4] !== undefined) {
      tokens.push({ type: 'block', html: registerCodeBlock(match[4].trim(), 'sql') });
    }
    lastIdx = blockRegex.lastIndex;
  }
  if (lastIdx < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIdx) });
  }

  const renderInlineSegment = (segment: string): string => {
    const escaped = esc(segment);
    // Replace inline code {{...}}, attachments [^...], images !...!, and links [label|url] or [url]
    return escaped
      .replace(/\{\{([^}]+)\}\}/g, (_m, inner) => `<code class="inline-code">${inner}</code>`)
      .replace(/\[([^\]]+)\]/g, (_m, inner) => {
        if (inner.startsWith('^')) {
          const fname = inner.slice(1).trim();
          const att = attMap.get(fname);
          if (att) {
            return `<button type="button" class="pill" style="cursor:pointer;border:1px solid var(--bd-2);" data-preview-att="${esc(att.url)}" data-att-name="${esc(att.filename)}">📎 ${esc(fname)}</button>`;
          }
          return `<span class="pill">📎 ${esc(fname)}</span>`;
        }
        const parts = inner.split('|');
        const label = parts.length > 1 ? parts[0] : parts[0];
        const href = parts.length > 1 ? parts[1] : parts[0];
        if (/^https?:\/\//i.test(href)) {
          return `<button type="button" class="link-btn" data-open-url="${href}">${label}</button>`;
        }
        return `[${inner}]`;
      })
      .replace(/!([^!\s]+\.(?:png|jpe?g|gif|webp))(?:\|[^!]*)?!/gi, (_m, fname) => {
        const att = attMap.get(fname);
        if (!att) {
          return `<span class="pill">🖼 ${fname}</span>`;
        }
        const cached = state.attachmentCache[att.url];
        if (cached?.base64 && cached.contentType) {
          const src = `data:${cached.contentType};base64,${cached.base64}`;
          return `<div class="inline-img-box"><img src="${src}" alt="${esc(fname)}" data-preview-att="${esc(att.url)}" data-att-name="${esc(fname)}" /><span style="font-size:11px;color:var(--fg-3);">${esc(fname)}</span></div>`;
        }
        if (cached?.loading) {
          return `<span class="pill">🖼 加载中 ${esc(fname)}...</span>`;
        }
        if (cached?.error) {
          return `<button type="button" class="pill warn" data-load-att="${esc(att.url)}">🖼 ${esc(fname)} (点击重试)</button>`;
        }
        return `<button type="button" class="pill" style="cursor:pointer;border:1px solid var(--bd-2);" data-load-att="${esc(att.url)}">🖼 预览图片 ${esc(fname)}</button>`;
      });
  };

  const parts = tokens.map((tok) => {
    if (tok.type === 'block') return tok.html;
    const trimmed = tok.value.replace(/^\r?\n+|\r?\n+$/g, '');
    if (!trimmed) return '';
    return `<div class="wiki-p">${renderInlineSegment(trimmed)}</div>`;
  });

  return `<div class="wiki-body">${parts.join('')}</div>`;
}

async function loadAttachment(url: string, openModalName?: string) {
  if (!url) return;
  const existing = state.attachmentCache[url];
  if (existing && (existing.base64 || existing.text)) {
    if (openModalName) {
      state.previewModal = { filename: openModalName, url };
      render();
    }
    return;
  }
  state.attachmentCache[url] = { loading: true };
  if (openModalName) state.previewModal = { filename: openModalName, url };
  render();
  try {
    const res = await callTool('jira_app_get_attachment_preview', { url });
    const sc: any = res.structuredContent || {};
    state.attachmentCache[url] = {
      loading: false,
      contentType: sc.contentType,
      base64: sc.base64,
      text: sc.text,
    };
  } catch (err: any) {
    state.attachmentCache[url] = {
      loading: false,
      error: err?.message || String(err),
    };
  }
  render();
}

function preloadInlineImages(issue: JiraIssueDetail | null) {
  if (!issue || !issue.attachments?.length) return;
  const combined = `${issue.description || ''}\n${(issue.comments || []).map((c) => c.body || '').join('\n')}`;
  for (const att of issue.attachments) {
    if (isImageFilename(att.filename) && combined.includes(`!${att.filename}`)) {
      if (!state.attachmentCache[att.url]) {
        loadAttachment(att.url);
      }
    }
  }
}

function applyPayload(sc: any) {
  if (!sc || typeof sc !== 'object') return;
  if (typeof sc.connected === 'boolean') state.connected = sc.connected;
  if (typeof sc.needsAuth === 'boolean') state.needsAuth = sc.needsAuth;
  if (sc.pluginVersion) state.pluginVersion = String(sc.pluginVersion);
  if (sc.updateInfo && typeof sc.updateInfo === 'object') state.updateInfo = sc.updateInfo;
  if (sc.defaultSiteUrl) state.defaultSiteUrl = sc.defaultSiteUrl;
  if (sc.viewer !== undefined) state.viewer = sc.viewer;
  if (sc.layout && ['split', 'cards', 'kanban'].includes(sc.layout)) {
    state.layout = sc.layout;
  }
  if (sc.publicConfig) {
    state.publicConfig = sc.publicConfig;
    if (sc.publicConfig.activeSite) {
      state.authForm.siteUrl = sc.publicConfig.activeSite.siteUrl || state.defaultSiteUrl;
      state.authForm.authType = sc.publicConfig.activeSite.authType || 'basic';
      state.authForm.username = sc.publicConfig.activeSite.username || '';
      state.authForm.name = sc.publicConfig.activeSite.name || '';
    }
  }
  if (Array.isArray(sc.workspaceLinks)) state.workspaceLinks = sc.workspaceLinks;
  if (sc.projectLinks && typeof sc.projectLinks === 'object') state.projectLinks = sc.projectLinks;
  if (sc.preferences && typeof sc.preferences === 'object') state.preferences = sc.preferences;
  if (sc.agyOptions && typeof sc.agyOptions === 'object') state.agyOptions = sc.agyOptions;
  if (Array.isArray(sc.issueConversations)) state.issueConversations = sc.issueConversations;
  if (sc.conversationsByIssue && typeof sc.conversationsByIssue === 'object') {
    state.conversationsByIssue = sc.conversationsByIssue;
  }
  if (sc.conversationsByIssuePatch && typeof sc.conversationsByIssuePatch === 'object') {
    state.conversationsByIssue = { ...state.conversationsByIssue, ...sc.conversationsByIssuePatch };
  }
  if (Array.isArray(sc.issues)) {
    state.issues = sc.issues;
    lastSyncAt = Date.now();
  }
  if (typeof sc.total === 'number') state.total = sc.total;
  if (Array.isArray(sc.sprints)) state.sprints = sc.sprints;
  if (sc.selectedIssue !== undefined) {
    state.selectedIssue = sc.selectedIssue;
    preloadInlineImages(sc.selectedIssue);
  }
  if (Array.isArray(sc.transitions)) state.transitions = sc.transitions;
  if (sc.activeFilter) state.activeFilter = sc.activeFilter;
  if (sc.activeJql !== undefined) state.activeJql = sc.activeJql;
  if (sc.view && ['issues', 'sprints', 'links', 'settings', 'create'].includes(sc.view)) {
    state.view = sc.view;
  } else if (!state.connected && state.needsAuth) {
    state.view = 'settings';
  }
  if (sc.error) {
    state.banner = { kind: 'err', text: String(sc.error) };
  }
}

async function callTool(name: string, args: Record<string, unknown> = {}) {
  const res = await app.callServerTool({ name, arguments: args });
  if (res.isError) {
    const msg = (res.content?.[0] as any)?.text || '操作失败';
    throw new Error(msg);
  }
  return res;
}

function setBanner(kind: 'info' | 'ok' | 'err', text: string, keepLocated = false) {
  if (!keepLocated) state.locatedConversation = null;
  state.banner = { kind, text };
  render();
}

let updateCheckStarted = false;
async function checkPluginUpdate(force = false) {
  if (!force && updateCheckStarted) return;
  updateCheckStarted = true;
  if (force) {
    state.checkingUpdate = true;
    render();
  }
  try {
    const res = await callTool('jira_app_check_update', { force });
    const sc: any = res.structuredContent || {};
    if (sc.updateInfo) {
      state.updateInfo = sc.updateInfo;
      if (force) {
        if (sc.updateInfo.hasUpdate) {
          state.updateDismissed = false;
          setBanner('info', `发现新版本 v${sc.updateInfo.latestVersion}（当前 v${state.pluginVersion}）`);
        } else if (sc.updateInfo.ok === false) {
          setBanner('err', `检查更新失败: ${sc.updateInfo.error || '网络异常'}`);
        } else {
          setBanner('ok', `当前已是最新版本 v${state.pluginVersion}`);
        }
      }
    }
  } catch (err: any) {
    if (force) setBanner('err', err?.message || String(err));
  } finally {
    state.checkingUpdate = false;
    render();
  }
}

async function applyPluginUpdate() {
  if (!state.updateInfo?.downloadUrl || state.applyingUpdate) return;
  state.applyingUpdate = true;
  render();
  try {
    const res = await callTool('jira_app_apply_update', {
      downloadUrl: state.updateInfo.downloadUrl,
    });
    const sc: any = res.structuredContent || {};
    state.updateAppliedVersion = String(sc.updatedVersion || state.updateInfo.latestVersion || '');
    if (sc.updateInfo) state.updateInfo = sc.updateInfo;
    setBanner('ok', `已更新至 v${state.updateAppliedVersion}，请在 Antigravity 设置 -> MCP Servers 中刷新 jira 服务或重启应用生效`);
  } catch (err: any) {
    setBanner('err', err?.message || String(err));
  } finally {
    state.applyingUpdate = false;
    render();
  }
}

function renderUpdateBanner(): string {
  if (state.updateAppliedVersion) {
    return `
      <div class="banner ok" style="justify-content:space-between;">
        <span style="min-width:0;flex:1;">✅ 插件已更新至 <strong>v${esc(state.updateAppliedVersion)}</strong>，请在 Antigravity 的 <strong>MCP Servers</strong> 刷新 <code>jira</code> 服务或重启应用生效。</span>
        <button type="button" class="btn sm" id="btn-dismiss-update">关闭</button>
      </div>
    `;
  }
  const u = state.updateInfo;
  if (!u?.hasUpdate || state.updateDismissed) return '';
  return `
    <div class="banner info" style="justify-content:space-between;">
      <span style="min-width:0;flex:1;">
        🆕 发现新版本 <strong>v${esc(u.latestVersion)}</strong>（当前 v${esc(u.currentVersion || state.pluginVersion)}）
        ${u.isGitRepo ? ' · 当前为 Git 源码挂载，请在仓库目录执行 <code>git pull && npm run build</code>' : ''}
      </span>
      <div class="row" style="flex-shrink:0;">
        ${!u.isGitRepo && u.downloadUrl ? `<button type="button" class="btn sm primary" id="btn-apply-update" ${state.applyingUpdate ? 'disabled' : ''}>${state.applyingUpdate ? '更新中...' : '立即更新'}</button>` : ''}
        ${u.releaseUrl ? `<button type="button" class="btn sm" id="btn-open-release" data-release-url="${esc(u.releaseUrl)}">查看更新</button>` : ''}
        <button type="button" class="btn sm" id="btn-dismiss-update">稍后</button>
      </div>
    </div>
  `;
}

function getIssueConversations(issueKey: string): LinkedConversation[] {
  const key = issueKey.toUpperCase();
  if (state.selectedIssue?.key === key && state.issueConversations.length > 0) {
    return state.issueConversations;
  }
  return state.conversationsByIssue[key] || [];
}

async function locateConversation(issueKey: string, conv: LinkedConversation) {
  const key = issueKey.toUpperCase();
  if (state.locateModal) {
    state.locateModal.locatingId = conv.id;
    render();
  }
  try {
    const res = await callTool('jira_app_locate_conversation', {
      conversationId: conv.id,
      issueKey: key,
    });
    const sc: any = res.structuredContent || {};
    applyPayload(sc);
    const located: LinkedConversation = sc.conversation || conv;
    state.locateModal = null;
    state.locatedConversation = located;
    try {
      await navigator.clipboard.writeText(`conversation://${located.id}`);
    } catch {
      // clipboard permission may be unavailable in some frames
    }
    const projText = located.projectName || '全局会话';
    setBanner(
      'ok',
      `📌 已将「${located.title}」置顶到左侧【${projText}】顶部，请直接在左侧项目列表第一条点开（已复制 conversation://${located.id}）`,
      true
    );
  } catch (err: any) {
    if (state.locateModal) state.locateModal.locatingId = null;
    setBanner('err', `定位会话失败: ${err?.message || String(err)}`);
  }
}

async function sendConversationJumpPill(conv: LinkedConversation) {
  try {
    await app.sendMessage({
      role: 'user',
      content: [
        {
          type: 'text',
          text: `请直接输出这个历史会话的可点击跳转链接（不要执行其他工具）：[${conv.title}](conversation://${conv.id})`,
        },
      ],
    });
    state.locateModal = null;
    setBanner('ok', `已请求当前对话生成「${conv.title}」直达胶囊`);
  } catch (err: any) {
    setBanner('err', err?.message || String(err));
  }
}

async function openSmartAgentAction(issueKey: string) {
  const key = issueKey.toUpperCase();
  let convs = getIssueConversations(key);
  try {
    const res = await callTool('jira_app_list_issue_conversations', { issueKey: key });
    const sc: any = res.structuredContent || {};
    applyPayload(sc);
    if (Array.isArray(sc.issueConversations)) {
      convs = sc.issueConversations;
    }
  } catch {
    // fallback to cached conversations
  }

  if (convs.length === 0) {
    await openLaunchDialog(key);
    return;
  }
  if (convs.length === 1) {
    await locateConversation(key, convs[0]);
    return;
  }
  const summaryItem = state.issues.find((i) => i.key === key);
  const title =
    (state.selectedIssue?.key === key ? state.selectedIssue.title : summaryItem?.title) || key;
  state.locateModal = {
    issueKey: key,
    issueTitle: title,
    conversations: convs,
    locatingId: null,
  };
  render();
}

async function copyText(text: string, hint = '已复制到剪贴板') {
  try {
    await navigator.clipboard.writeText(text);
    setBanner('ok', hint);
  } catch {
    setBanner('info', `请手动复制: ${text.slice(0, 80)}`);
  }
}

function getFilteredIssues(): JiraIssueSummary[] {
  const myAccount = state.viewer?.accountId || '';
  return state.issues.filter((item) => {
    if (state.statusFilter && (item.status?.name || '') !== state.statusFilter) {
      return false;
    }
    if (state.personFilter) {
      const target = state.personFilter === '__ME__' ? myAccount : state.personFilter;
      const assId = item.assignee?.accountId || '';
      const repId = item.reporter?.accountId || '';
      if (state.personFilter === '__UNASSIGNED__') {
        if (assId) return false;
      } else if (state.personRole === 'reporter') {
        if (repId !== target) return false;
      } else if (state.personRole === 'any') {
        if (assId !== target && repId !== target) return false;
      } else {
        if (assId !== target) return false;
      }
    }
    return true;
  });
}

function getFacetCounts() {
  const statusMap = new Map<string, number>();
  const personMap = new Map<string, { accountId: string; displayName: string; count: number }>();
  let unassignedCount = 0;

  for (const item of state.issues) {
    const st = item.status?.name || '未知';
    statusMap.set(st, (statusMap.get(st) || 0) + 1);

    const addUser = (u?: JiraUser | null) => {
      if (!u?.accountId) return;
      const cur = personMap.get(u.accountId);
      if (cur) {
        cur.count += 1;
      } else {
        personMap.set(u.accountId, {
          accountId: u.accountId,
          displayName: u.displayName || u.accountId,
          count: 1,
        });
      }
    };

    if (state.personRole === 'reporter') {
      addUser(item.reporter);
    } else if (state.personRole === 'any') {
      addUser(item.assignee);
      if (item.reporter?.accountId && item.reporter.accountId !== item.assignee?.accountId) {
        addUser(item.reporter);
      }
    } else {
      if (!item.assignee?.accountId) unassignedCount += 1;
      else addUser(item.assignee);
    }
  }

  const preferredOrder = ['待办', 'To Do', '处理中', 'In Progress', '测试中', 'In Review', '验收中', '完成', 'Done'];
  const statuses = Array.from(statusMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => {
      const ia = preferredOrder.indexOf(a.name);
      const ib = preferredOrder.indexOf(b.name);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return b.count - a.count;
    });

  const people = Array.from(personMap.values()).sort((a, b) => b.count - a.count);
  return { statuses, people, unassignedCount };
}

function getToolbarSprints(): { active: SprintInfo[]; future: SprintInfo[] } {
  const byId = new Map<string, SprintInfo>();
  const issueSprintIds = new Set<string>();

  for (const it of state.issues) {
    const sp = (it as any).sprintInfo;
    if (sp?.id) {
      const sid = String(sp.id);
      issueSprintIds.add(sid);
      if (!byId.has(sid)) {
        byId.set(sid, {
          id: Number(sp.id),
          name: sp.name || `Sprint ${sid}`,
          state: sp.state || 'active',
          boardId: Number(sp.rapidViewId || 0),
          boardName: '',
        });
      }
    }
  }
  for (const sp of state.sprints || []) {
    const sid = String(sp.id);
    if (!byId.has(sid)) {
      byId.set(sid, sp);
    }
  }

  const sortFn = (a: SprintInfo, b: SprintInfo) => {
    const aHit = issueSprintIds.has(String(a.id)) ? 1 : 0;
    const bHit = issueSprintIds.has(String(b.id)) ? 1 : 0;
    if (aHit !== bHit) return bHit - aHit;
    return Number(b.id) - Number(a.id);
  };

  const all = Array.from(byId.values());
  const active = all.filter((s) => s.state === 'active').sort(sortFn);
  const future = all.filter((s) => s.state !== 'active').sort(sortFn);
  return { active, future };
}

async function refreshList(customJql?: string, silent = false, alsoRefreshSprints = false) {
  if (!silent) {
    state.loading = true;
    state.banner = null;
    render();
  }
  try {
    const sprintPromise = alsoRefreshSprints
      ? callTool('jira_list_sprints', { projectKey: state.projectFilter || undefined }).catch(() => null)
      : Promise.resolve(null);

    if (customJql) {
      const [res, spRes] = await Promise.all([
        callTool('jira_search_jql', { jql: customJql, limit: 100 }),
        sprintPromise,
      ]);
      const sc: any = res.structuredContent || {};
      applyPayload(sc);
      if (Array.isArray((spRes?.structuredContent as any)?.sprints)) {
        state.sprints = (spRes!.structuredContent as any).sprints;
      }
      state.issues = sc.issues || [];
      state.total = sc.total ?? state.issues.length;
      state.activeJql = sc.jql || customJql;
    } else {
      const [res, spRes] = await Promise.all([
        callTool('jira_list_issues', {
          filter: state.activeFilter,
          project: state.projectFilter || undefined,
          sprintId: state.sprintFilter || undefined,
          searchText: state.searchText || undefined,
          limit: 100,
        }),
        sprintPromise,
      ]);
      const sc: any = res.structuredContent || {};
      applyPayload(sc);
      if (Array.isArray((spRes?.structuredContent as any)?.sprints)) {
        state.sprints = (spRes!.structuredContent as any).sprints;
      }
      state.issues = sc.issues || [];
      state.total = sc.total ?? state.issues.length;
      state.activeJql = sc.jql || '';
    }
    lastSyncAt = Date.now();
    const visible = getFilteredIssues();
    const shouldRefreshDetail =
      Boolean(state.selectedIssue) &&
      (state.layout === 'split' || state.drawerOpen);
    if (shouldRefreshDetail && state.selectedIssue) {
      await selectIssue(state.selectedIssue.key, false);
    } else if (state.layout === 'split' && visible.length > 0 && !state.selectedIssue) {
      await selectIssue(visible[0].key, false);
    }
  } catch (err: any) {
    if (!silent) setBanner('err', err?.message || String(err));
  } finally {
    if (!silent) state.loading = false;
    render();
  }
}

async function selectIssue(issueKey: string, openDrawer = true) {
  if (!issueKey) return;
  state.detailLoading = true;
  if (openDrawer) {
    state.mobileDetailOpen = true;
    if (state.layout !== 'split') state.drawerOpen = true;
  }
  render();
  try {
    const [res, convRes] = await Promise.all([
      callTool('jira_get_issue', { issueKey }),
      callTool('jira_app_list_issue_conversations', { issueKey }).catch(() => null),
    ]);
    const sc: any = res.structuredContent || {};
    state.selectedIssue = sc.issue || null;
    state.transitions = sc.transitions || [];
    state.issueConversations = (convRes?.structuredContent as any)?.issueConversations || [];
    preloadInlineImages(state.selectedIssue);
  } catch (err: any) {
    setBanner('err', err?.message || String(err));
  } finally {
    state.detailLoading = false;
    render();
  }
}

function pickDefaultProjectId(issueKey: string, title: string): string {
  const bound = state.projectLinks[issueKey]?.projectId;
  if (bound) return bound;
  const projects = state.agyOptions.projects || [];
  const modMatch = String(title || '').match(/^\s*[【\[]([^】\]]{1,12})[】\]]/);
  if (modMatch) {
    const tag = modMatch[1].trim().toLowerCase();
    const byTag = projects.find((p) => p.name.toLowerCase().includes(tag));
    if (byTag) return byTag.id;
  }
  const keyPrefix = String(issueKey || '').split('-')[0].trim().toLowerCase();
  if (keyPrefix) {
    const byPrefix = projects.find(
      (p) =>
        p.name.toLowerCase().includes(keyPrefix) ||
        (p.folders || []).some((f) => f.toLowerCase().includes(keyPrefix))
    );
    if (byPrefix) return byPrefix.id;
  }
  return state.agyOptions.currentProjectId || state.preferences.lastProjectId || projects[0]?.id || 'outside-of-project';
}

function pickDefaultModelId(): string {
  const models = state.agyOptions.models || [];
  if (state.preferences.lastModel && models.some((m) => m.id === state.preferences.lastModel)) {
    return state.preferences.lastModel;
  }
  const rec = models.find((m) => m.recommended);
  return rec?.id || models[0]?.id || 'pro';
}

const AUTO_SQL_MARKER = '【发版 SQL 自动回填要求（重要）】';

function buildAutoSqlCommentInstruction(issueKey: string): string {
  const key = issueKey.toUpperCase();
  return [
    AUTO_SQL_MARKER,
    '1. 不要主动扫描或读取仓库中无关的历史 SQL 文件。',
    '2. 仅汇总你在「本次需求实现过程」中亲自新增、修改或明确依赖的发版执行 SQL（例如：新建表、增删改字段/索引、配置或字典初始化 DML 等）。',
    '3. 当需求代码修改与验证完成、准备结束本次对话前：',
    `   - 若本次实现产生了需要发版执行的 SQL：请先调用 jira_get_comments 检查 ${key} 现有评论避免重复，再调用 jira_add_comment 将完整可执行的发版 SQL 自动写入 ${key} 的评论区，建议格式：`,
    '     *【发版执行 SQL】*',
    '     * 适用范围：<目标库/模块（按本次实际改动填写）>',
    '     * 变更说明：<一句话说明建表/加字段/初始化用途>',
    '     {code:sql}',
    '     -- 本次实现产生且需发版执行的 SQL（建议幂等）',
    '     {code}',
    '   - 若本次实现未产生任何需要发版执行的 SQL（仅业务代码/页面逻辑调整）：不要向 Jira 评论区追加无意义的空 SQL 评论，仅在最终回复中明确说明“本次未产生发版 SQL”。',
  ].join('\n');
}

function applyAutoSqlToPrompt(prompt: string, issueKey: string, enabled: boolean): string {
  const cleaned = String(prompt || '')
    .replace(new RegExp(`\\n*${AUTO_SQL_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*$`), '')
    .trimEnd();
  if (!enabled || !cleaned.trim()) {
    return cleaned;
  }
  return `${cleaned}\n\n${buildAutoSqlCommentInstruction(issueKey)}`;
}

function buildLaunchPrompt(
  preset: LaunchModalState['preset'],
  issue: JiraIssueDetail | JiraIssueSummary,
  autoCommentSql = true
): string {
  const detailText = 'description' in issue
    ? buildIssueContextMarkdown(issue as JiraIssueDetail)
    : `Jira 单据 [${issue.key}] ${issue.title}\n链接: ${issue.url}\n状态: ${issue.status?.name || '-'} | 经办人: ${issue.assignee?.displayName || '未分配'}`;
  if (preset === 'blank') {
    return '';
  }
  let base = '';
  if (preset === 'review') {
    base = [
      `请定位并审查 Jira 需求 ${issue.key} 涉及的调用链路、表字段、影响范围与现存改动（仅只读分析，**不要修改、构建或编译项目代码**）：`,
      '1. **分支与工作区预检**：先检查关联仓库当前分支是否落后于远端分支（如 `origin/dev`），并列出工作区现有的未提交改动提醒隔离。',
      '2. **链路、表结构与真实数据核查**：按完整调用链定位前后端（含是否存在 Web + PDA 双端调用）与 SQL，若已配置 `db-query` 插件则只读核查测试/线上库对应表结构及边界数据真实量级。',
      '3. **边界分歧前置拍板**：若存在异常兜底策略（报错阻断 vs 弹窗 vs 默认/随机）、建表增量流水 vs 唯一键幂等覆盖、权限码或外部契约等不确定项，请单独列出「开发前待确认项」供拍板后再编码。',
      '',
      detailText,
    ].join('\n');
  } else {
    base = [
      `请基于关联项目代码处理 Jira 需求 ${issue.key}：`,
      '1. **前置分支检查与链路定位**：动手前先检查当前 Git 分支是否落后于远端分支（若落后较多先提醒合并/同步，切勿误动工作区无关的本地调试文件），并定位完整调用链路与影响范围（注意核查是否同时涉及 Web 与 PDA 双端接口）。',
      '2. **代码实现与精准轻量验证**：**不要执行全量重型构建或打包命令**（如全仓 `mvn compile/package`、`npm run build`）；但若新增或修改了 `*.sqler.xml` / MyBatis Mapper SQL，**必须通过 `db-query` 插件（`db_query` / `db_explain`）在对应 `test` 库代入真实参数试跑校验语法与列引用**，杜绝运行期 SQL 语法错；复杂多分支逻辑可按需编写纯内存单测验证。',
      '3. **自动附带测试环境可测数据**：代码修改完成后，自动通过 `db-query` 在对应 `test` 库查询 **2~3 组覆盖核心场景的现成可测单号 / 唯一码 / 请求用例（如 cURL）** 随最终回复一并给出（若 `test` 库无现成数据，仅给出造数方案供确认，未经明确指令不直接写库）。',
      '',
      detailText,
    ].join('\n');
  }
  return applyAutoSqlToPrompt(base, issue.key, autoCommentSql);
}

async function openLaunchDialog(issueKey: string) {
  const key = issueKey.toUpperCase();
  const summaryItem = state.issues.find((i) => i.key === key);
  let detail: JiraIssueDetail | JiraIssueSummary | null =
    state.selectedIssue?.key === key ? state.selectedIssue : summaryItem || null;

  // Refresh AGY models/projects and full issue details so prompt has complete context
  const [optRes, issueRes] = await Promise.all([
    callTool('jira_app_get_agy_options', { issueKey: key }).catch(() => null),
    state.selectedIssue?.key === key
      ? Promise.resolve(null)
      : callTool('jira_get_issue', { issueKey: key }).catch(() => null),
  ]);
  if (optRes?.structuredContent) applyPayload(optRes.structuredContent);
  if ((issueRes?.structuredContent as any)?.issue) {
    detail = (issueRes!.structuredContent as any).issue;
  }
  if (!detail) {
    setBanner('err', `未能获取单据 ${key} 信息`);
    return;
  }

  const preset: LaunchModalState['preset'] = 'implement';
  const autoCommentSql = state.preferences.autoCommentSql !== false;
  state.launchModal = {
    issueKey: key,
    issueTitle: detail.title,
    projectId: pickDefaultProjectId(key, detail.title),
    model: pickDefaultModelId(),
    title: `[${key}] ${detail.title}`,
    preset,
    prompt: buildLaunchPrompt(preset, detail, autoCommentSql),
    autoCommentSql,
    saveAssociation: true,
    submitting: false,
  };
  render();
}

function buildIssueContextMarkdown(issue: JiraIssueDetail): string {
  const links = state.workspaceLinks.filter((l) => l.issueKey === issue.key);
  const comments = (issue.comments || [])
    .slice(-5)
    .map((c) => `- [${c.author?.displayName || ''} @ ${fmtTime(c.createdAt)}]: ${c.body}`)
    .join('\n');
  const subtasks = (issue.subtasks || []).map((s) => `- ${s.key} [${s.status}] ${s.title}`).join('\n');
  return [
    `Jira 单据 [${issue.key}] ${issue.title}`,
    `链接: ${issue.url}`,
    `状态: ${issue.status?.name || '-'} | 类型: ${issue.issueType?.name || '-'} | 经办人: ${issue.assignee?.displayName || '未分配'} | 迭代: ${issue.sprint || '-'}`,
    issue.parent ? `父需求: [${issue.parent.key}] ${issue.parent.title}` : '',
    links.length ? `关联工作区:\n${links.map((l) => `- ${l.workspacePath}${l.branch ? ` (分支: ${l.branch})` : ''}`).join('\n')}` : '',
    `描述:\n${issue.description || '(空)'}`,
    subtasks ? `子任务:\n${subtasks}` : '',
    comments ? `最近评论:\n${comments}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function renderAuthView(): string {
  const sites = state.publicConfig.sites || [];
  return `
    <div class="scroll-page">
      <div class="form-card">
        <div class="row-between">
          <h3 style="margin:0;font-size:15px;">Jira Server / Data Center 连接设置</h3>
          ${state.connected ? `<span class="pill done">已连接</span>` : `<span class="pill warn">未连接</span>`}
        </div>
        <div style="font-size:12px;color:var(--fg-2);">
          凭据仅保存于本地插件安全存储（Windows 下使用 CurrentUser DPAPI 加密），不会暴露给模型上下文或写入项目仓库。
        </div>

        <div class="field">
          <label>Jira 站点地址</label>
          <input id="auth-url" class="input" type="url" placeholder="https://jira.example.com" value="${esc(state.authForm.siteUrl)}" />
        </div>

        <div class="field">
          <label>认证方式</label>
          <div class="row">
            <button type="button" class="chip ${state.authForm.authType === 'basic' ? 'active' : ''}" data-auth-mode="basic">账号密码 (Session / Basic)</button>
            <button type="button" class="chip ${state.authForm.authType === 'pat' ? 'active' : ''}" data-auth-mode="pat">个人访问令牌 (PAT)</button>
          </div>
        </div>

        ${state.authForm.authType === 'basic' ? `
          <div class="field">
            <label>用户名（Jira 登录账号）</label>
            <input id="auth-user" class="input" type="text" placeholder="例如 alice" value="${esc(state.authForm.username)}" />
          </div>
          <div class="field">
            <label>密码</label>
            <input id="auth-secret" class="input" type="password" placeholder="${state.publicConfig.activeSite ? '留空表示沿用已保存密码' : '输入 Jira 密码'}" value="${esc(state.authForm.secret)}" />
          </div>
        ` : `
          <div class="field">
            <label>个人访问令牌 (PAT)</label>
            <input id="auth-secret" class="input" type="password" placeholder="${state.publicConfig.activeSite ? '留空表示沿用已保存 Token' : '在 Jira 个人资料 -> 个人访问令牌中生成'}" value="${esc(state.authForm.secret)}" />
          </div>
        `}

        <div class="field">
          <label>站点别名（可选）</label>
          <input id="auth-name" class="input" type="text" placeholder="例如 公司内网 Jira" value="${esc(state.authForm.name)}" />
        </div>

        <div class="row" style="justify-content:flex-end;margin-top:4px;">
          <button type="button" class="btn" id="btn-test-conn">测试连接</button>
          <button type="button" class="btn primary" id="btn-save-conn">验证并保存</button>
        </div>

        ${sites.length ? `
          <div style="border-top:1px solid var(--bd-1);padding-top:10px;">
            <div class="section-title" style="margin-bottom:6px;">已保存站点</div>
            ${sites.map((s) => `
              <div class="subtask-row" style="cursor:default;">
                <div>
                  <strong>${esc(s.name)}</strong>
                  <div style="font-size:11.5px;color:var(--fg-2);">${esc(s.siteUrl)} · ${s.authType === 'pat' ? 'PAT' : `账号 ${esc(s.username)}`}</div>
                </div>
                <div class="row">
                  ${s.id === state.publicConfig.activeSiteId
                    ? `<span class="pill done">当前使用</span>`
                    : `<button type="button" class="btn sm" data-select-site="${esc(s.id)}">切换</button>`}
                  <button type="button" class="btn sm danger" data-remove-site="${esc(s.id)}">删除</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div style="border-top:1px solid var(--bd-1);padding-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="font-size:12px;color:var(--fg-2);">
            插件版本：<strong>v${esc(state.pluginVersion)}</strong>
            ${state.updateInfo?.hasUpdate ? ` · <span style="color:var(--accent);font-weight:600;">有新版本 v${esc(state.updateInfo.latestVersion)}</span>` : ''}
          </div>
          <div class="row">
            ${state.updateInfo?.hasUpdate && !state.updateInfo.isGitRepo && state.updateInfo.downloadUrl ? `<button type="button" class="btn sm primary" id="btn-settings-apply-update" ${state.applyingUpdate ? 'disabled' : ''}>${state.applyingUpdate ? '更新中...' : `更新到 v${esc(state.updateInfo.latestVersion)}`}</button>` : ''}
            <button type="button" class="btn sm" id="btn-check-update" ${state.checkingUpdate ? 'disabled' : ''}>${state.checkingUpdate ? '检查中...' : '检查更新'}</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderSprintsView(): string {
  if (!state.connected) return renderAuthView();
  return `
    <div class="scroll-page">
      <div style="max-width:780px;margin:0 auto;">
        <div class="row-between" style="margin-bottom:10px;">
          <h3 style="margin:0;font-size:14px;">活跃与规划中迭代 (${state.sprints.length})</h3>
          <button type="button" class="btn sm" id="btn-refresh-sprints">刷新</button>
        </div>
        ${state.sprints.length === 0 ? `<div class="empty">暂无可用敏捷迭代</div>` : state.sprints.map((sp) => `
          <div class="subtask-row" data-open-sprint="${sp.id}">
            <div>
              <strong>${esc(sp.name)}</strong>
              <div style="font-size:11.5px;color:var(--fg-2);">看板: ${esc(sp.boardName)} · ID: ${sp.id}</div>
            </div>
            <div class="row">
              <span class="pill ${sp.state === 'active' ? 'indeterminate' : 'new'}">${sp.state === 'active' ? '进行中' : esc(sp.state)}</span>
              <button type="button" class="btn sm primary">查看单据</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderLinksView(): string {
  const links = state.workspaceLinks || [];
  return `
    <div class="scroll-page">
      <div style="max-width:740px;margin:0 auto;">
        <h3 style="margin:0 0 8px 0;font-size:14px;">Jira 单据与本地工作区关联</h3>
        <div class="form-card" style="max-width:none;margin-bottom:12px;">
          <div class="row">
            <input id="link-key" class="input" style="width:120px;" placeholder="PROJ-123" value="${esc(state.selectedIssue?.key || '')}" />
            <input id="link-path" class="input grow" placeholder="本地项目目录或文件路径" />
            <input id="link-branch" class="input" style="width:150px;" placeholder="分支名(可选)" />
            <button type="button" class="btn primary" id="btn-add-link-global">绑定</button>
          </div>
        </div>
        ${links.length === 0 ? `<div class="empty">暂无关联记录。你可以在单据详情页或上方表单将单据绑定到本地项目目录/分支。</div>` : links.map((l) => `
          <div class="subtask-row" style="cursor:default;">
            <div>
              <button type="button" class="link-btn" data-jump-issue="${esc(l.issueKey)}"><strong>${esc(l.issueKey)}</strong></button>
              <span style="margin-left:8px;">${esc(l.workspacePath)}</span>
              ${l.branch ? `<span class="pill">${esc(l.branch)}</span>` : ''}
              ${l.note ? `<div style="font-size:11.5px;color:var(--fg-2);">${esc(l.note)}</div>` : ''}
            </div>
            <div class="row">
              <button type="button" class="btn sm" data-open-aux-path="${esc(l.workspacePath)}">打开视图</button>
              <button type="button" class="btn sm danger" data-unlink-id="${esc(l.id)}">解绑</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderCreateView(): string {
  if (!state.connected) return renderAuthView();
  return `
    <div class="scroll-page">
      <div class="form-card">
        <h3 style="margin:0;font-size:15px;">新建 Jira 单据</h3>
        <div class="row">
          <div class="field grow">
            <label>项目 Key</label>
            <input id="new-project" class="input" value="${esc(state.projectFilter || 'PROJ')}" placeholder="PROJ" />
          </div>
          <div class="field grow">
            <label>单据类型</label>
            <select id="new-type" class="input">
              <option value="故事">故事</option>
              <option value="任务">任务</option>
              <option value="故障">故障</option>
              <option value="子任务">子任务</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>标题 (Summary)</label>
          <input id="new-summary" class="input" placeholder="例如 订单导出接口支持分页参数..." />
        </div>
        <div class="row">
          <div class="field grow">
            <label>经办人账号（可选）</label>
            <input id="new-assignee" class="input" value="${esc(state.viewer?.accountId || '')}" placeholder="username" />
          </div>
          <div class="field grow">
            <label>父单号（子任务必填）</label>
            <input id="new-parent" class="input" placeholder="例如 PROJ-123" />
          </div>
        </div>
        <div class="field">
          <label>描述</label>
          <textarea id="new-desc" class="input" rows="5" placeholder="需求描述、验收标准或 SQL 说明..."></textarea>
        </div>
        <div class="row" style="justify-content:flex-end;">
          <button type="button" class="btn" id="btn-cancel-create">取消</button>
          <button type="button" class="btn primary" id="btn-submit-create">创建单据</button>
        </div>
      </div>
    </div>
  `;
}

function renderIssueDetail(caps: any, isDrawer = false): string {
  if (state.detailLoading) {
    return `<div class="empty">正在加载单据详情...</div>`;
  }
  const issue = state.selectedIssue;
  if (!issue) {
    return `<div class="empty">请从左侧或卡片面板选择一条 Jira 单据</div>`;
  }
  const links = state.workspaceLinks.filter((l) => l.issueKey === issue.key);
  const canMsg = Boolean(caps?.message);
  const canCtx = Boolean(caps?.updateModelContext);
  const { mod, text: cleanTitle } = splitModulePrefix(issue.title);
  const curIdx = state.issues.findIndex((i) => i.key === issue.key);

  return `
    <div class="detail-header">
      <div class="row-between">
        <div class="row">
          ${!isDrawer ? `<button type="button" class="btn sm mobile-back" id="btn-mobile-back">← 返回</button>` : ''}
          <button type="button" class="btn xs" data-copy-text="${esc(issue.key)}" title="点击复制单号">
            <span class="key-badge">${esc(issue.key)}</span>
          </button>
          <span class="pill ${statusPillClass(issue.status?.categoryKey)}">${esc(issue.status?.name || '-')}</span>
          ${issue.issueType?.name ? `<span class="pill">${esc(issue.issueType.name)}</span>` : ''}
          ${issue.storyPoints !== null && issue.storyPoints !== undefined ? `<span class="pill warn">${issue.storyPoints} SP</span>` : ''}
        </div>
        <div class="row">
          ${curIdx > 0 ? `<button type="button" class="btn xs ghost" data-select-issue="${esc(state.issues[curIdx - 1].key)}" title="上一条">↑</button>` : ''}
          ${curIdx >= 0 && curIdx < state.issues.length - 1 ? `<button type="button" class="btn xs ghost" data-select-issue="${esc(state.issues[curIdx + 1].key)}" title="下一条">↓</button>` : ''}
          ${issue.url ? `<button type="button" class="btn xs" id="btn-open-browser">浏览器打开</button>` : ''}
          ${isDrawer ? `<button type="button" class="btn xs" id="btn-close-drawer">✕ 关闭</button>` : ''}
        </div>
      </div>

      <div class="detail-title">
        ${mod ? `<span class="mod-tag" style="margin-right:6px;">${esc(mod)}</span>` : ''}${esc(cleanTitle)}
      </div>

      <div class="action-bar">
        ${(() => {
          const detailConvs = getIssueConversations(issue.key);
          if (detailConvs.length > 0) {
            return `
              <button type="button" class="btn sm locate" data-locate-agent="${esc(issue.key)}" title="该单据已有 ${detailConvs.length} 个 Agent 对话，点击定位">📍 定位对话 (${detailConvs.length})</button>
              <button type="button" class="btn sm primary" id="btn-open-launch">+ 新建对话</button>
            `;
          }
          return `<button type="button" class="btn sm primary" id="btn-open-launch">🚀 启动 Agent 对话</button>`;
        })()}
        ${state.transitions.length ? `
          <select id="sel-transition" class="input" style="max-width:155px;padding:3px 7px;">
            ${state.transitions.map((t) => `<option value="${esc(t.id)}">${esc(t.name)} → ${esc(t.toStatus)}</option>`).join('')}
          </select>
          <button type="button" class="btn sm" id="btn-do-transition">流转</button>
        ` : ''}
        ${canCtx ? `<button type="button" class="btn sm" id="btn-attach-ctx">挂载到当前对话</button>` : ''}
        ${canMsg ? `<button type="button" class="btn sm" id="btn-ask-sql">当前对话查SQL</button>` : ''}
      </div>
    </div>

    <div class="detail-body">
      <div class="detail-card">
        <div class="meta-grid">
          <div class="meta-item">
            <span class="meta-label">经办人</span>
            <span class="meta-val">
              ${renderAvatar(issue.assignee)}
              <span>${esc(issue.assignee?.displayName || '未分配')}</span>
              ${state.viewer && issue.assignee?.accountId !== state.viewer.accountId
                ? `<button type="button" class="link-btn" id="btn-assign-me" style="font-size:11.5px;">指派给我</button>`
                : ''}
            </span>
          </div>
          <div class="meta-item">
            <span class="meta-label">报告人</span>
            <span class="meta-val">${renderAvatar(issue.reporter)}<span>${esc(issue.reporter?.displayName || '-')}</span></span>
          </div>
          <div class="meta-item"><span class="meta-label">迭代</span><span class="meta-val">${esc(issue.sprint || '-')}</span></div>
          <div class="meta-item"><span class="meta-label">优先级</span><span class="meta-val">${esc(issue.priority?.name || '-')}</span></div>
          <div class="meta-item">
            <span class="meta-label">父需求</span>
            <span class="meta-val">
              ${issue.parent
                ? `<button type="button" class="link-btn" data-jump-issue="${esc(issue.parent.key)}">${esc(issue.parent.key)}</button> <span style="color:var(--fg-2);font-size:11.5px;">${esc(issue.parent.title)}</span>`
                : '-'}
            </span>
          </div>
          <div class="meta-item"><span class="meta-label">更新时间</span><span class="meta-val">${fmtTime(issue.updatedAt)}</span></div>
          ${(issue.customFields || []).slice(0, 6).map((f) => `
            <div class="meta-item">
              <span class="meta-label">${esc(f.name)}</span>
              <span class="meta-val">${esc(f.value)}</span>
            </div>
          `).join('')}
        </div>
        ${(issue.customFields || []).length > 6 ? `
          <details style="margin-top:8px;">
            <summary style="cursor:pointer;font-size:11.5px;color:var(--info-fg);">展开其余 ${issue.customFields!.length - 6} 个自定义字段</summary>
            <div class="meta-grid" style="margin-top:8px;">
              ${issue.customFields!.slice(6).map((f) => `
                <div class="meta-item">
                  <span class="meta-label">${esc(f.name)}</span>
                  <span class="meta-val">${esc(f.value)}</span>
                </div>
              `).join('')}
            </div>
          </details>
        ` : ''}
      </div>

      <div class="detail-card">
        <div class="section-head">
          <span class="section-title">需求描述</span>
          ${issue.description ? `<button type="button" class="btn xs ghost" data-copy-text="${esc(issue.description)}">复制描述</button>` : ''}
        </div>
        ${issue.description
          ? renderJiraText(issue.description, issue.attachments || [])
          : `<div style="color:var(--fg-3);font-size:12px;">（无描述）</div>`}
      </div>

      ${issue.checklist && issue.checklist.items.length ? `
        <div class="detail-card">
          <div class="section-head">
            <span class="section-title">检查清单 (${issue.checklist.progress})</span>
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.round((issue.checklist.doneCount / issue.checklist.totalCount) * 100)}%;"></div>
            </div>
          </div>
          ${issue.checklist.items.map((it) => `
            <div class="checklist-item">
              <span style="${it.done ? 'text-decoration:line-through;color:var(--fg-3);' : ''}">${it.done ? '☑' : '☐'} ${esc(it.text)}</span>
              <span class="pill ${it.done ? 'done' : 'new'}">${esc(it.statusName)}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${issue.subtasks && issue.subtasks.length ? `
        <div class="detail-card">
          <div class="section-head">
            <span class="section-title">子任务 (${issue.subtasks.length})</span>
          </div>
          ${issue.subtasks.map((st) => `
            <div class="subtask-row" data-jump-issue="${esc(st.key)}">
              <div class="row" style="gap:6px;min-width:0;">
                <span class="key-badge">${esc(st.key)}</span>
                <span style="overflow:hidden;text-overflow:ellipsis;">${esc(st.title)}</span>
              </div>
              <div class="row" style="flex-shrink:0;">
                ${st.assignee ? `<span style="font-size:11.5px;color:var(--fg-2);">${esc(st.assignee.displayName)}</span>` : ''}
                <span class="pill ${statusPillClass(st.statusCategory)}">${esc(st.status)}</span>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${issue.issueLinks && issue.issueLinks.length ? `
        <div class="detail-card">
          <div class="section-head"><span class="section-title">关联单据 (${issue.issueLinks.length})</span></div>
          ${issue.issueLinks.map((lk) => `
            <div class="subtask-row" data-jump-issue="${esc(lk.key)}">
              <span><span class="pill">${esc(lk.relation)}</span> <strong class="key-badge">${esc(lk.key)}</strong> ${esc(lk.title)}</span>
              <span class="pill">${esc(lk.status)}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${issue.attachments && issue.attachments.length ? `
        <div class="detail-card">
          <div class="section-head"><span class="section-title">附件 (${issue.attachments.length})</span></div>
          ${issue.attachments.map((att) => {
            const previewable = isImageFilename(att.filename) || isTextFilename(att.filename);
            return `
              <div class="subtask-row" style="cursor:default;">
                <div style="min-width:0;">
                  <div style="font-weight:500;overflow:hidden;text-overflow:ellipsis;">${isImageFilename(att.filename) ? '🖼' : '📄'} ${esc(att.filename)}</div>
                  <div style="font-size:11px;color:var(--fg-3);">${Math.max(1, Math.round((att.size || 0) / 1024))} KB · ${esc(att.author)} · ${fmtTime(att.created)}</div>
                </div>
                <div class="row" style="flex-shrink:0;">
                  ${previewable ? `<button type="button" class="btn xs primary" data-preview-att="${esc(att.url)}" data-att-name="${esc(att.filename)}">预览</button>` : ''}
                  <button type="button" class="btn xs" data-open-url="${esc(att.url)}">打开</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      <div class="detail-card">
        <div class="section-head">
          <span class="section-title">AGY 项目关联与 Agent 会话</span>
          ${state.projectLinks[issue.key] ? `<span class="pill done">📁 ${esc(state.projectLinks[issue.key].projectName)}</span>` : `<span class="pill">未关联项目</span>`}
        </div>
        <div class="row" style="margin-bottom:8px;">
          <select id="sel-issue-project" class="input grow">
            <option value="outside-of-project">不关联特定项目</option>
            ${(state.agyOptions.projects || []).map((p) => `
              <option value="${esc(p.id)}" ${state.projectLinks[issue.key]?.projectId === p.id ? 'selected' : ''}>
                ${esc(p.name)}${p.folders.length ? ` (${esc(p.folders.map((f) => f.split('/').pop()).join(', '))})` : ''}
              </option>
            `).join('')}
          </select>
          <button type="button" class="btn sm" id="btn-save-issue-project">保存项目关联</button>
        </div>
        ${(() => {
          const detailConvs = getIssueConversations(issue.key);
          return detailConvs.length ? `
          <div style="margin-top:6px;">
            <div style="font-size:11px;color:var(--fg-3);margin-bottom:4px;">已关联的 Agent 会话 (${detailConvs.length})</div>
            ${detailConvs.map((cv) => `
              <div class="subtask-row" style="cursor:default;">
                <div style="min-width:0;">
                  <div style="font-weight:500;overflow:hidden;text-overflow:ellipsis;">
                    ${cv.pinned ? '📌 ' : ''}${esc(cv.title)}
                  </div>
                  <div style="font-size:11px;color:var(--fg-3);">
                    ${cv.projectName ? `📁 ${esc(cv.projectName)} · ` : ''}ID: ${esc(cv.id)} · ${fmtTime(cv.updateTime)}
                  </div>
                </div>
                <div class="row" style="flex-shrink:0;">
                  <span class="pill ${cv.runState === 'RUN_STATE_RUNNING' ? 'indeterminate' : 'new'}">${cv.runState === 'RUN_STATE_RUNNING' ? '运行中' : '空闲'}</span>
                  <button type="button" class="btn xs locate" data-locate-conv="${esc(cv.id)}" data-locate-key="${esc(issue.key)}">📍 置顶定位</button>
                  ${canMsg ? `<button type="button" class="btn xs" data-send-pill-id="${esc(cv.id)}" data-send-pill-title="${esc(cv.title)}">💬 跳转胶囊</button>` : ''}
                  <button type="button" class="btn xs" data-copy-text="conversation://${esc(cv.id)}">复制链接</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div style="font-size:11.5px;color:var(--fg-3);">尚无关联的 Agent 会话，点击顶部「启动 Agent 对话」即可创建。</div>`;
        })()}
      </div>

      <div class="detail-card">
        <div class="section-head">
          <span class="section-title">本地工作区 / 分支关联 (${links.length})</span>
          <div class="row">
            ${Array.from(new Set((state.agyOptions.projects || []).flatMap((p) => p.folders || [])))
              .slice(0, 3)
              .map((folder) => {
                const label = folder.split('/').filter(Boolean).pop() || folder;
                return `<button type="button" class="btn xs ghost" data-fill-ws="${esc(folder)}">+ ${esc(label)}</button>`;
              })
              .join('')}
          </div>
        </div>
        ${links.map((l) => `
          <div class="subtask-row" style="cursor:default;">
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;">${esc(l.workspacePath)} ${l.branch ? `<span class="pill">${esc(l.branch)}</span>` : ''}</span>
            <div class="row" style="flex-shrink:0;">
              <button type="button" class="btn xs" data-open-aux-path="${esc(l.workspacePath)}">打开</button>
              <button type="button" class="btn xs danger" data-unlink-id="${esc(l.id)}">解绑</button>
            </div>
          </div>
        `).join('')}
        <div class="row" style="margin-top:6px;">
          <input id="detail-link-path" class="input grow" placeholder="本地项目目录或文件路径" />
          <input id="detail-link-branch" class="input" style="width:125px;" placeholder="分支(可选)" />
          <button type="button" class="btn sm" id="btn-detail-add-link">绑定</button>
        </div>
      </div>

      <div class="detail-card">
        <div class="section-head"><span class="section-title">评论 (${issue.comments?.length || 0})</span></div>
        ${(issue.comments || []).map((c) => `
          <div class="comment-item">
            <div class="comment-head">
              <div class="row" style="gap:6px;">
                ${renderAvatar(c.author)}
                <strong>${esc(c.author?.displayName || '未知')}</strong>
              </div>
              <div class="row" style="gap:6px;">
                <span>${fmtTime(c.createdAt)}</span>
                <button type="button" class="btn xs ghost" data-copy-text="${esc(c.body)}">复制</button>
              </div>
            </div>
            ${renderJiraText(c.body, issue.attachments || [])}
          </div>
        `).join('') || `<div style="color:var(--fg-3);font-size:12px;margin-bottom:6px;">暂无评论</div>`}
        <div class="row" style="align-items:flex-end;margin-top:6px;">
          <textarea id="comment-input" class="input grow" rows="2" placeholder="输入评论内容（Ctrl+Enter 发送，支持发版 SQL、分支说明）..."></textarea>
          <button type="button" class="btn primary sm" id="btn-send-comment">发送</button>
        </div>
      </div>
    </div>
  `;
}

function renderRichIssueCard(item: JiraIssueSummary, linkKeys: Set<string>, draggable = false): string {
  const { mod, text: cleanTitle } = splitModulePrefix(item.title);
  const catClass = `cat-${item.status?.categoryKey || 'new'}`;
  const isActive = state.selectedIssue?.key === item.key;
  const projLink = state.projectLinks[item.key];

  return `
    <div class="rich-card ${catClass} ${isActive ? 'active' : ''}"
         data-select-issue="${esc(item.key)}"
         ${draggable ? `draggable="true" data-drag-key="${esc(item.key)}"` : ''}>
      <div>
        <div class="card-top" style="margin-bottom:6px;">
          <div class="row" style="gap:4px;">
            <span class="key-badge">${esc(item.key)}</span>
            ${mod ? `<span class="mod-tag">${esc(mod)}</span>` : ''}
            ${item.issueType?.name ? `<span class="pill">${esc(item.issueType.name)}</span>` : ''}
          </div>
          <span class="pill ${statusPillClass(item.status?.categoryKey)}">${esc(item.status?.name || '-')}</span>
        </div>
        <div class="card-title" title="${esc(item.title)}">${esc(cleanTitle)}</div>
        ${item.parent ? `<div style="margin-top:5px;font-size:11px;color:var(--fg-3);">↑ ${esc(item.parent.key)} ${esc(item.parent.title).slice(0, 26)}</div>` : ''}
      </div>

      <div>
        <div class="row" style="justify-content:space-between;margin-top:4px;">
          <div class="row" style="gap:5px;">
            ${renderAvatar(item.assignee)}
            <span style="font-size:11.5px;color:var(--fg-2);">${esc(item.assignee?.displayName || '未分配')}</span>
          </div>
          <div class="stat-chips">
            ${projLink ? `<span class="pill done" title="已关联项目: ${esc(projLink.projectName)}">📁 ${esc(projLink.projectName)}</span>` : ''}
            ${item.storyPoints !== null && item.storyPoints !== undefined ? `<span class="pill warn">${item.storyPoints} SP</span>` : ''}
            ${linkKeys.has(item.key) ? `<span class="pill done">工作区</span>` : ''}
            ${item.subtaskCount ? `<span>🧩${item.subtaskCount}</span>` : ''}
            ${item.attachmentCount ? `<span>📎${item.attachmentCount}</span>` : ''}
            ${item.commentCount ? `<span>💬${item.commentCount}</span>` : ''}
          </div>
        </div>
        <div class="card-meta" style="margin-top:6px;padding-top:5px;border-top:1px dashed var(--bd-1);font-size:11px;color:var(--fg-3);">
          <span>${esc(item.sprint || '未排期')} · ${fmtTime(item.updatedAt)}</span>
          ${(() => {
            const convs = getIssueConversations(item.key);
            if (convs.length > 0) {
              return `<button type="button" class="btn xs locate" data-locate-agent="${esc(item.key)}" title="已有 ${convs.length} 个 Agent 对话，点击定位${convs.length > 1 ? '（可按标题选择）' : ''}">📍 定位对话${convs.length > 1 ? ` (${convs.length})` : ''}</button>`;
            }
            return `<button type="button" class="btn xs primary" data-open-launch="${esc(item.key)}" title="选择模型和项目并打开 Agent 对话">🚀 开对话</button>`;
          })()}
        </div>
      </div>
    </div>
  `;
}

function renderKanbanBoard(linkKeys: Set<string>, items: JiraIssueSummary[]): string {
  if (state.loading) return `<div class="scroll-page"><div class="empty">正在加载看板数据...</div></div>`;
  if (items.length === 0) return `<div class="scroll-page"><div class="empty">没有匹配的 Jira 单据</div></div>`;

  const preferredOrder = ['待办', 'To Do', '处理中', 'In Progress', '测试中', 'In Review', '验收中', '完成', 'Done'];
  const columnsMap = new Map<string, { name: string; categoryKey: string; items: JiraIssueSummary[] }>();

  for (const item of items) {
    const statusName = item.status?.name || '未知';
    if (!columnsMap.has(statusName)) {
      columnsMap.set(statusName, { name: statusName, categoryKey: item.status?.categoryKey || 'new', items: [] });
    }
    columnsMap.get(statusName)!.items.push(item);
  }
  if (columnsMap.size === 0) {
    for (const name of ['待办', '处理中', '完成']) {
      columnsMap.set(name, { name, categoryKey: name === '完成' ? 'done' : name === '待办' ? 'new' : 'indeterminate', items: [] });
    }
  }

  const catRank = (c?: string) => (c === 'new' ? 0 : c === 'indeterminate' ? 1 : c === 'done' ? 2 : 3);
  const cols = Array.from(columnsMap.values())
    .filter((c) => !state.statusFilter || c.name === state.statusFilter)
    .sort((a, b) => {
      const ia = preferredOrder.indexOf(a.name);
      const ib = preferredOrder.indexOf(b.name);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      const cr = catRank(a.categoryKey) - catRank(b.categoryKey);
      return cr !== 0 ? cr : b.items.length - a.items.length;
    });

  return `
    <div class="board-wrap">
      ${cols.map((col) => {
        const spSum = col.items.reduce((acc, it) => acc + (Number(it.storyPoints) || 0), 0);
        return `
          <div class="board-col" data-drop-status="${esc(col.name)}">
            <div class="board-col-head">
              <div class="row" style="gap:6px;">
                <span class="pill ${statusPillClass(col.categoryKey)}">${esc(col.name)}</span>
                <span style="color:var(--fg-2);font-size:11.5px;">${col.items.length}</span>
              </div>
              ${spSum > 0 ? `<span style="font-size:11px;color:var(--fg-3);">${spSum} SP</span>` : ''}
            </div>
            <div class="board-col-body">
              ${col.items.length === 0
                ? `<div style="padding:18px 8px;text-align:center;font-size:11.5px;color:var(--fg-3);">拖拽单据卡片到此列可流转状态</div>`
                : col.items.map((item) => renderRichIssueCard(item, linkKeys, true)).join('')}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderIssuesView(caps: any): string {
  if (!state.connected && state.needsAuth) {
    return renderAuthView();
  }
  const filters = [
    { id: 'involved', label: '与我相关' },
    { id: 'assigned', label: '指派给我' },
    { id: 'sprint', label: '当前迭代全部' },
    { id: 'reported', label: '我报告的' },
    { id: 'unresolved', label: '全部未解决' },
    { id: 'done', label: '已完成' },
  ];
  const linkKeys = new Set(state.workspaceLinks.map((l) => l.issueKey));
  const filteredIssues = getFilteredIssues();
  const { statuses, people, unassignedCount } = getFacetCounts();
  const { active: activeSprints, future: futureSprints } = getToolbarSprints();
  const hasSubFilters = Boolean(state.statusFilter || state.personFilter || state.searchText || state.projectFilter || state.sprintFilter);

  let bodyHtml = '';
  if (state.layout === 'cards') {
    bodyHtml = `
      <div class="scroll-page">
        ${state.loading
          ? `<div class="empty">正在加载 Jira 卡片...</div>`
          : filteredIssues.length === 0
            ? `<div class="empty">没有匹配的 Jira 单据（可尝试切换状态/人员筛选）</div>`
            : `<div class="cards-grid">${filteredIssues.map((it) => renderRichIssueCard(it, linkKeys, false)).join('')}</div>`}
      </div>
    `;
  } else if (state.layout === 'kanban') {
    bodyHtml = renderKanbanBoard(linkKeys, filteredIssues);
  } else {
    bodyHtml = `
      <div class="workspace ${state.mobileDetailOpen ? 'detail-open' : ''}">
        <div class="list-pane">
          ${state.loading
            ? `<div class="empty">正在加载 Jira 单据...</div>`
            : filteredIssues.length === 0
              ? `<div class="empty">没有匹配的 Jira 单据</div>`
              : filteredIssues.map((item) => {
                const { mod, text: cleanTitle } = splitModulePrefix(item.title);
                return `
                  <div class="issue-card cat-${esc(item.status?.categoryKey || 'new')} ${state.selectedIssue?.key === item.key ? 'active' : ''}" data-select-issue="${esc(item.key)}">
                    <div class="card-top">
                      <div class="row" style="gap:4px;">
                        <span class="key-badge">${esc(item.key)}</span>
                        ${mod ? `<span class="mod-tag">${esc(mod)}</span>` : ''}
                        ${linkKeys.has(item.key) ? `<span class="pill done">已绑</span>` : ''}
                      </div>
                      <span class="pill ${statusPillClass(item.status?.categoryKey)}">${esc(item.status?.name || '-')}</span>
                    </div>
                    <div class="card-title">${esc(cleanTitle)}</div>
                    <div class="card-meta">
                      <span>${esc(item.issueType?.name || '')} · ${esc(item.assignee?.displayName || '未分配')}${state.projectLinks[item.key] ? ` · 📁${esc(state.projectLinks[item.key].projectName)}` : ''}</span>
                      ${(() => {
                        const convs = getIssueConversations(item.key);
                        if (convs.length > 0) {
                          return `<button type="button" class="btn xs locate" data-locate-agent="${esc(item.key)}">📍 定位对话${convs.length > 1 ? ` (${convs.length})` : ''}</button>`;
                        }
                        return `<button type="button" class="btn xs" data-open-launch="${esc(item.key)}">🚀 开对话</button>`;
                      })()}
                    </div>
                  </div>
                `;
              }).join('')}
        </div>
        <div class="detail-pane">
          ${renderIssueDetail(caps, false)}
        </div>
      </div>
    `;
  }

  return `
    <div class="toolbar">
      <div class="row-between">
        <div class="row">
          ${filters.map((f) => `<button type="button" class="chip ${state.activeFilter === f.id ? 'active' : ''}" data-filter="${f.id}">${f.label}</button>`).join('')}
        </div>
        <div class="seg-group" title="切换面板模式">
          <button type="button" class="seg-btn ${state.layout === 'cards' ? 'active' : ''}" data-layout="cards">卡片</button>
          <button type="button" class="seg-btn ${state.layout === 'kanban' ? 'active' : ''}" data-layout="kanban">看板</button>
          <button type="button" class="seg-btn ${state.layout === 'split' ? 'active' : ''}" data-layout="split">分栏</button>
        </div>
      </div>
      <div class="row">
        <input id="inp-project" class="input" style="width:76px;" placeholder="项目 Key" value="${esc(state.projectFilter)}" />
        <select id="sel-filter-sprint" class="input" style="max-width:195px;" title="快速切换迭代（包含活跃与规划中迭代）">
          <option value="">全部迭代（按页签）</option>
          ${activeSprints.length ? `
            <optgroup label="活跃迭代 (${activeSprints.length})">
              ${activeSprints.map((sp) => `<option value="${esc(String(sp.id))}" ${state.sprintFilter === String(sp.id) ? 'selected' : ''}>🟢 ${esc(sp.name)}${sp.boardName ? ` · ${esc(sp.boardName)}` : ''}</option>`).join('')}
            </optgroup>
          ` : ''}
          ${futureSprints.length ? `
            <optgroup label="规划中迭代 (${futureSprints.length})">
              ${futureSprints.map((sp) => `<option value="${esc(String(sp.id))}" ${state.sprintFilter === String(sp.id) ? 'selected' : ''}>🕒 ${esc(sp.name)}${sp.boardName ? ` · ${esc(sp.boardName)}` : ''}</option>`).join('')}
            </optgroup>
          ` : ''}
        </select>
        <select id="sel-filter-status" class="input" style="max-width:140px;" title="按状态筛选">
          <option value="">全部状态 (${state.issues.length})</option>
          ${statuses.map((st) => `<option value="${esc(st.name)}" ${state.statusFilter === st.name ? 'selected' : ''}>${esc(st.name)} (${st.count})</option>`).join('')}
        </select>
        <div class="row" style="gap:3px;">
          <select id="sel-filter-role" class="input" style="width:92px;" title="人员匹配字段">
            <option value="assignee" ${state.personRole === 'assignee' ? 'selected' : ''}>经办人</option>
            <option value="any" ${state.personRole === 'any' ? 'selected' : ''}>经办/报告</option>
            <option value="reporter" ${state.personRole === 'reporter' ? 'selected' : ''}>报告人</option>
          </select>
          <select id="sel-filter-person" class="input" style="max-width:155px;" title="按人员筛选">
            <option value="">全部人员</option>
            ${state.viewer?.accountId ? `<option value="__ME__" ${state.personFilter === '__ME__' ? 'selected' : ''}>👤 我 (${esc(state.viewer.displayName || state.viewer.accountId)})</option>` : ''}
            ${state.personRole === 'assignee' && unassignedCount > 0 ? `<option value="__UNASSIGNED__" ${state.personFilter === '__UNASSIGNED__' ? 'selected' : ''}>未分配 (${unassignedCount})</option>` : ''}
            ${people.map((p) => `<option value="${esc(p.accountId)}" ${state.personFilter === p.accountId ? 'selected' : ''}>${esc(p.displayName)} (${p.count})</option>`).join('')}
          </select>
        </div>
        <input id="inp-search" class="input grow" placeholder="关键词筛选..." value="${esc(state.searchText)}" />
        <button type="button" class="btn primary sm" id="btn-search">查询</button>
        <button type="button" class="btn sm" id="btn-jql-toggle">JQL</button>
        <button type="button" class="btn sm" id="btn-refresh">刷新</button>
        ${hasSubFilters ? `<button type="button" class="btn sm ghost" id="btn-reset-filters">重置</button>` : ''}
        <span style="font-size:11.5px;color:var(--fg-3);margin-left:auto;">${filteredIssues.length}/${state.issues.length}${state.total && state.total > state.issues.length ? ` (共${state.total})` : ''}</span>
      </div>
      <div id="jql-bar" class="row" style="display:none;">
        <input id="inp-jql" class="input grow" placeholder="输入 JQL，例如 project = PROJ AND status != Done" value="${esc(state.activeJql)}" />
        <button type="button" class="btn sm primary" id="btn-run-jql">执行 JQL</button>
      </div>
    </div>

    ${bodyHtml}

    ${state.layout !== 'split' && state.drawerOpen ? `
      <div class="drawer-backdrop" id="drawer-backdrop">
        <div class="drawer-panel">
          ${renderIssueDetail(caps, true)}
        </div>
      </div>
    ` : ''}
  `;
}

function renderLocateModal(caps: any): string {
  const m = state.locateModal;
  if (!m) return '';
  const canMsg = Boolean(caps?.message);

  return `
    <div class="preview-modal" id="locate-modal">
      <div class="preview-box" style="width:min(560px, 95vw);">
        <div class="topbar">
          <div class="row">
            <strong>📍 选择历史 Agent 对话</strong>
            <span class="key-badge">${esc(m.issueKey)}</span>
            <span class="pill">${m.conversations.length} 个会话</span>
          </div>
          <button type="button" class="btn sm" id="btn-close-locate">关闭</button>
        </div>
        <div class="preview-content" style="display:flex;flex-direction:column;gap:8px;background:var(--bg-1);">
          <div style="font-size:12px;color:var(--fg-2);margin-bottom:2px;">
            ${esc(m.issueTitle)} · 点击任意对话标题将自动置顶到左侧对应 AGY 项目列表顶部${canMsg ? '，或生成聊天直达胶囊' : ''}
          </div>
          ${m.conversations.map((cv) => {
            const busy = m.locatingId === cv.id;
            return `
              <div class="conv-pick-row" data-pick-locate-conv="${esc(cv.id)}">
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:600;color:var(--fg-1);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    ${cv.pinned ? '📌 ' : ''}${esc(cv.title)}
                  </div>
                  <div class="row" style="gap:6px;margin-top:4px;font-size:11px;color:var(--fg-3);">
                    <span>📁 ${esc(cv.projectName || '全局会话')}</span>
                    <span class="pill ${cv.runState === 'RUN_STATE_RUNNING' ? 'indeterminate' : 'new'}">${cv.runState === 'RUN_STATE_RUNNING' ? '运行中' : '空闲'}</span>
                    <span>更新: ${fmtTime(cv.updateTime)}</span>
                  </div>
                </div>
                <div class="row" style="flex-shrink:0;">
                  ${canMsg ? `<button type="button" class="btn xs" data-send-pill-id="${esc(cv.id)}" data-send-pill-title="${esc(cv.title)}">💬 胶囊</button>` : ''}
                  <button type="button" class="btn sm locate" data-pick-locate-btn="${esc(cv.id)}" ${busy ? 'disabled' : ''}>
                    ${busy ? '定位中...' : '📍 置顶定位'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="topbar" style="justify-content:space-between;border-top:1px solid var(--bd-1);border-bottom:none;">
          <button type="button" class="btn sm primary" id="btn-locate-new">🚀 启动新的 Agent 对话</button>
          <button type="button" class="btn sm" id="btn-cancel-locate">关闭</button>
        </div>
      </div>
    </div>
  `;
}

function renderLaunchModal(): string {
  const m = state.launchModal;
  if (!m) return '';
  const projects = state.agyOptions.projects || [];
  const models = state.agyOptions.models || [];
  const selectedProject = projects.find((p) => p.id === m.projectId);
  const existingConvs = getIssueConversations(m.issueKey);

  return `
    <div class="preview-modal" id="launch-modal">
      <div class="preview-box" style="width:min(600px, 95vw);">
        <div class="topbar">
          <div class="row">
            <strong>🚀 启动 Agent 对话</strong>
            <span class="key-badge">${esc(m.issueKey)}</span>
          </div>
          <button type="button" class="btn sm" id="btn-close-launch">关闭</button>
        </div>
        <div class="preview-content" style="display:flex;flex-direction:column;gap:10px;background:var(--bg-1);">
          <div style="font-size:12.5px;font-weight:500;color:var(--fg-1);">${esc(m.issueTitle)}</div>
          ${existingConvs.length ? `
            <div class="row-between" style="background:var(--ok-bg);color:var(--ok-fg);padding:6px 10px;border-radius:6px;font-size:12px;">
              <span>当前单据已有 <strong>${existingConvs.length}</strong> 个历史 Agent 对话，无需重复开窗可直接定位</span>
              <button type="button" class="btn xs locate" id="btn-launch-to-locate">📍 定位历史对话</button>
            </div>
          ` : ''}

          <div class="row">
            <div class="field grow">
              <label>关联 AGY 项目</label>
              <select id="launch-project" class="input">
                <option value="outside-of-project" ${m.projectId === 'outside-of-project' ? 'selected' : ''}>不关联项目（全局会话）</option>
                ${projects.map((p) => `
                  <option value="${esc(p.id)}" ${m.projectId === p.id ? 'selected' : ''}>
                    ${esc(p.name)}
                  </option>
                `).join('')}
              </select>
            </div>
            <div class="field grow">
              <label>选择模型</label>
              <select id="launch-model" class="input">
                ${models.map((md) => `
                  <option value="${esc(md.id)}" ${m.model === md.id ? 'selected' : ''}>
                    ${esc(md.label)}${md.recommended ? ' ★' : ''}
                  </option>
                `).join('')}
              </select>
            </div>
          </div>

          ${selectedProject?.folders?.length ? `
            <div style="font-size:11.5px;color:var(--fg-2);background:var(--bg-2);padding:6px 9px;border-radius:6px;border:1px solid var(--bd-1);">
              包含目录：${selectedProject.folders.map((f) => `<code class="inline-code">${esc(f)}</code>`).join(' ')}
            </div>
          ` : ''}

          <div class="field">
            <label>对话标题</label>
            <input id="launch-title" class="input" value="${esc(m.title)}" />
          </div>

          <div class="field">
            <label>指令模板</label>
            <div class="row">
              <button type="button" class="chip ${m.preset === 'implement' ? 'active' : ''}" data-launch-preset="implement">全面分析并开发</button>
              <button type="button" class="chip ${m.preset === 'review' ? 'active' : ''}" data-launch-preset="review">定位代码与影响面</button>
              <button type="button" class="chip ${m.preset === 'blank' ? 'active' : ''}" data-launch-preset="blank">仅创建空白对话</button>
            </div>
          </div>

          <label class="row" style="font-size:12px;color:var(--fg-1);cursor:pointer;background:var(--bg-2);padding:7px 10px;border-radius:6px;border:1px solid var(--bd-1);">
            <input type="checkbox" id="launch-auto-sql" ${m.autoCommentSql ? 'checked' : ''} />
            <span><strong>需求完成后自动回填发版 SQL 到 Jira 评论区</strong>（仅汇总本次实现产生的 SQL，不读取仓库历史 SQL）</span>
          </label>

          <div class="field">
            <label>初始提示词（留空则仅创建并打开空闲对话）</label>
            <textarea id="launch-prompt" class="input" rows="8" placeholder="留空表示只建对话不自动发首条消息...">${esc(m.prompt)}</textarea>
          </div>

          <label class="row" style="font-size:12px;color:var(--fg-2);cursor:pointer;">
            <input type="checkbox" id="launch-save-assoc" ${m.saveAssociation ? 'checked' : ''} />
            <span>同时保存 ${esc(m.issueKey)} 与所选项目的关联关系</span>
          </label>
        </div>
        <div class="topbar" style="justify-content:flex-end;border-top:1px solid var(--bd-1);border-bottom:none;">
          <button type="button" class="btn" id="btn-cancel-launch">取消</button>
          <button type="button" class="btn primary" id="btn-confirm-launch" ${m.submitting ? 'disabled' : ''}>
            ${m.submitting ? '正在创建...' : '确认创建并启动'}
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderPreviewModal(): string {
  if (!state.previewModal) return '';
  const { filename, url } = state.previewModal;
  const cached = state.attachmentCache[url];
  let body = `<div class="empty">正在加载附件 ${esc(filename)}...</div>`;
  if (cached?.error) {
    body = `<div class="empty" style="color:var(--err-fg);">${esc(cached.error)}</div>`;
  } else if (cached?.base64 && cached.contentType && isImageFilename(filename)) {
    body = `<img src="data:${cached.contentType};base64,${cached.base64}" alt="${esc(filename)}" />`;
  } else if (cached?.text !== null && cached?.text !== undefined) {
    body = `<pre class="code-pre" style="white-space:pre-wrap;">${esc(cached.text)}</pre>`;
  } else if (cached && !cached.loading) {
    body = `<div class="empty">此格式暂不支持内联预览，请点击右上角在浏览器中打开。</div>`;
  }
  return `
    <div class="preview-modal" id="preview-modal">
      <div class="preview-box">
        <div class="topbar">
          <strong>${esc(filename)}</strong>
          <div class="row">
            <button type="button" class="btn sm" data-open-url="${esc(url)}">浏览器打开</button>
            <button type="button" class="btn sm primary" id="btn-close-preview">关闭</button>
          </div>
        </div>
        <div class="preview-content">${body}</div>
      </div>
    </div>
  `;
}

function render() {
  codeBlockStore.length = 0;
  const root = document.getElementById('root');
  if (!root) return;
  const caps = app.getHostCapabilities() || {};

  let mainContent = '';
  if (state.view === 'settings') mainContent = renderAuthView();
  else if (state.view === 'sprints') mainContent = renderSprintsView();
  else if (state.view === 'links') mainContent = renderLinksView();
  else if (state.view === 'create') mainContent = renderCreateView();
  else mainContent = renderIssuesView(caps);

  const connLabel = state.connected
    ? `${state.viewer?.displayName || state.viewer?.accountId || '已连接'}`
    : '未连接 · 点击配置';

  root.innerHTML = `
    <div class="shell">
      <div class="topbar">
        <div class="brand">
          <span class="brand-badge">J</span>
          <span>Jira Workbench</span>
          <button type="button" class="conn-pill ${state.connected ? 'ok' : 'err'}" id="btn-conn-pill">
            <span class="dot"></span>
            <span>${esc(connLabel)}</span>
          </button>
        </div>
        <div class="nav-tabs">
          <button type="button" class="tab-btn ${state.view === 'issues' ? 'active' : ''}" data-view="issues">需求面板</button>
          <button type="button" class="tab-btn ${state.view === 'sprints' ? 'active' : ''}" data-view="sprints">迭代</button>
          <button type="button" class="tab-btn ${state.view === 'links' ? 'active' : ''}" data-view="links">工作区绑定</button>
          <button type="button" class="tab-btn ${state.view === 'create' ? 'active' : ''}" data-view="create">+ 新建</button>
          <button type="button" class="tab-btn ${state.view === 'settings' ? 'active' : ''}" data-view="settings">连接设置</button>
        </div>
      </div>

      ${renderUpdateBanner()}
      ${state.banner ? `
        <div class="banner ${state.banner.kind}">
          <span style="min-width:0;flex:1;">${esc(state.banner.text)}</span>
          <div class="row" style="flex-shrink:0;">
            ${state.locatedConversation && caps?.message ? `<button type="button" class="btn sm primary" id="btn-banner-send-pill">💬 在当前对话生成直达胶囊</button>` : ''}
            <button type="button" class="btn sm" id="btn-close-banner">关闭</button>
          </div>
        </div>
      ` : ''}

      ${mainContent}
      ${renderLocateModal(caps)}
      ${renderLaunchModal()}
      ${renderPreviewModal()}
    </div>
  `;

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((el) => {
    el.addEventListener('click', () => {
      state.view = el.dataset.view as any;
      render();
    });
  });

  document.querySelectorAll<HTMLElement>('[data-layout]').forEach((el) => {
    el.addEventListener('click', () => {
      state.layout = el.dataset.layout as any;
      state.drawerOpen = false;
      render();
    });
  });

  document.getElementById('btn-conn-pill')?.addEventListener('click', () => {
    state.view = 'settings';
    render();
  });

  document.getElementById('btn-close-banner')?.addEventListener('click', () => {
    state.banner = null;
    state.locatedConversation = null;
    render();
  });

  document.getElementById('btn-dismiss-update')?.addEventListener('click', () => {
    state.updateDismissed = true;
    state.updateAppliedVersion = '';
    render();
  });
  document.getElementById('btn-apply-update')?.addEventListener('click', () => applyPluginUpdate());
  document.getElementById('btn-settings-apply-update')?.addEventListener('click', () => applyPluginUpdate());
  document.getElementById('btn-check-update')?.addEventListener('click', () => checkPluginUpdate(true));
  document.getElementById('btn-open-release')?.addEventListener('click', (e) => {
    const url = (e.currentTarget as HTMLElement).dataset.releaseUrl;
    if (url) app.openLink({ url }).catch(() => window.open(url, '_blank'));
  });

  document.getElementById('btn-banner-send-pill')?.addEventListener('click', () => {
    if (state.locatedConversation) {
      sendConversationJumpPill(state.locatedConversation);
    }
  });

  document.getElementById('btn-close-drawer')?.addEventListener('click', () => {
    state.drawerOpen = false;
    render();
  });
  document.getElementById('drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      state.drawerOpen = false;
      render();
    }
  });

  document.getElementById('btn-close-preview')?.addEventListener('click', () => {
    state.previewModal = null;
    render();
  });
  document.getElementById('preview-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      state.previewModal = null;
      render();
    }
  });

  document.querySelectorAll<HTMLElement>('[data-copy-code]').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = Number(el.dataset.copyCode);
      if (Number.isFinite(idx) && codeBlockStore[idx] !== undefined) {
        copyText(codeBlockStore[idx], '代码/SQL 已复制');
      }
    });
  });

  document.querySelectorAll<HTMLElement>('[data-copy-text]').forEach((el) => {
    el.addEventListener('click', () => {
      const text = el.dataset.copyText || '';
      if (text) copyText(text);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-load-att]').forEach((el) => {
    el.addEventListener('click', () => {
      const url = el.dataset.loadAtt;
      if (url) loadAttachment(url);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-preview-att]').forEach((el) => {
    el.addEventListener('click', () => {
      const url = el.dataset.previewAtt;
      const name = el.dataset.attName || '附件预览';
      if (url) loadAttachment(url, name);
    });
  });

  // Auth view events
  document.querySelectorAll<HTMLElement>('[data-auth-mode]').forEach((el) => {
    el.addEventListener('click', () => {
      syncAuthInputs();
      state.authForm.authType = el.dataset.authMode === 'pat' ? 'pat' : 'basic';
      state.authForm.secret = '';
      render();
    });
  });

  function syncAuthInputs() {
    const url = (document.getElementById('auth-url') as HTMLInputElement | null)?.value;
    const user = (document.getElementById('auth-user') as HTMLInputElement | null)?.value;
    const sec = (document.getElementById('auth-secret') as HTMLInputElement | null)?.value;
    const name = (document.getElementById('auth-name') as HTMLInputElement | null)?.value;
    if (url !== undefined) state.authForm.siteUrl = url.trim();
    if (user !== undefined) state.authForm.username = user.trim();
    if (sec !== undefined) state.authForm.secret = sec;
    if (name !== undefined) state.authForm.name = name.trim();
  }

  const resolveMatchingSiteId = () => {
    const clean = state.authForm.siteUrl.trim().replace(/\/+$/, '');
    return state.publicConfig.activeSite?.siteUrl === clean
      ? state.publicConfig.activeSite?.id
      : undefined;
  };

  document.getElementById('btn-test-conn')?.addEventListener('click', async () => {
    syncAuthInputs();
    const btn = document.getElementById('btn-test-conn') as HTMLButtonElement | null;
    if (btn) {
      btn.disabled = true;
      btn.textContent = '测试中...';
    }
    try {
      const res = await callTool('jira_app_test_connection', {
        id: resolveMatchingSiteId(),
        siteUrl: state.authForm.siteUrl,
        authType: state.authForm.authType,
        username: state.authForm.username,
        secret: state.authForm.secret,
      });
      setBanner('ok', (res.content?.[0] as any)?.text || '连接测试成功');
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '测试连接';
      }
    }
  });

  document.getElementById('btn-save-conn')?.addEventListener('click', async () => {
    syncAuthInputs();
    state.loading = true;
    render();
    try {
      const res = await callTool('jira_app_save_config', {
        id: resolveMatchingSiteId(),
        name: state.authForm.name || undefined,
        siteUrl: state.authForm.siteUrl,
        authType: state.authForm.authType,
        username: state.authForm.username,
        secret: state.authForm.secret,
      });
      state.authForm.secret = '';
      state.loading = false;
      applyPayload(res.structuredContent);
      state.view = 'issues';
      setBanner('ok', 'Jira 连接已保存并验证成功');
    } catch (err: any) {
      state.loading = false;
      setBanner('err', err?.message || String(err));
    }
  });

  document.querySelectorAll<HTMLElement>('[data-select-site]').forEach((el) => {
    el.addEventListener('click', async () => {
      try {
        const res = await callTool('jira_app_select_site', { siteId: el.dataset.selectSite! });
        applyPayload(res.structuredContent);
        render();
      } catch (err: any) {
        setBanner('err', err?.message || String(err));
      }
    });
  });

  document.querySelectorAll<HTMLElement>('[data-remove-site]').forEach((el) => {
    el.addEventListener('click', async () => {
      try {
        const res = await callTool('jira_app_remove_site', { siteId: el.dataset.removeSite! });
        applyPayload(res.structuredContent);
        render();
      } catch (err: any) {
        setBanner('err', err?.message || String(err));
      }
    });
  });

  // Issues list toolbar
  document.querySelectorAll<HTMLElement>('[data-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      const nextFilter = el.dataset.filter!;
      state.activeFilter = nextFilter;
      if (nextFilter === 'sprint') {
        state.sprintFilter = '';
      }
      state.searchText = (document.getElementById('inp-search') as HTMLInputElement | null)?.value.trim() || '';
      state.projectFilter = (document.getElementById('inp-project') as HTMLInputElement | null)?.value.trim() || '';
      refreshList();
    });
  });

  const triggerSearch = (alsoSprints = false) => {
    const prevProj = state.projectFilter;
    state.searchText = (document.getElementById('inp-search') as HTMLInputElement | null)?.value.trim() || '';
    state.projectFilter = (document.getElementById('inp-project') as HTMLInputElement | null)?.value.trim() || '';
    refreshList(undefined, false, alsoSprints || state.projectFilter !== prevProj);
  };
  document.getElementById('btn-search')?.addEventListener('click', () => triggerSearch(false));
  document.getElementById('btn-refresh')?.addEventListener('click', () => triggerSearch(true));
  document.getElementById('inp-search')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') triggerSearch(false);
  });

  document.getElementById('sel-filter-sprint')?.addEventListener('change', (e) => {
    state.sprintFilter = (e.target as HTMLSelectElement).value;
    if (state.sprintFilter) {
      state.activeFilter = 'sprint';
    }
    state.searchText = (document.getElementById('inp-search') as HTMLInputElement | null)?.value.trim() || '';
    state.projectFilter = (document.getElementById('inp-project') as HTMLInputElement | null)?.value.trim() || '';
    refreshList();
  });

  document.getElementById('sel-filter-status')?.addEventListener('change', (e) => {
    state.statusFilter = (e.target as HTMLSelectElement).value;
    render();
  });

  document.getElementById('sel-filter-role')?.addEventListener('change', (e) => {
    state.personRole = (e.target as HTMLSelectElement).value as AppState['personRole'];
    render();
  });

  document.getElementById('sel-filter-person')?.addEventListener('change', (e) => {
    state.personFilter = (e.target as HTMLSelectElement).value;
    render();
  });

  document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
    const needServerRefresh = Boolean(state.searchText || state.projectFilter || state.sprintFilter);
    state.statusFilter = '';
    state.personFilter = '';
    state.personRole = 'assignee';
    state.searchText = '';
    state.projectFilter = '';
    state.sprintFilter = '';
    if (needServerRefresh) {
      refreshList(undefined, false, true);
    } else {
      render();
    }
  });

  document.getElementById('btn-jql-toggle')?.addEventListener('click', () => {
    const bar = document.getElementById('jql-bar');
    if (bar) bar.style.display = bar.style.display === 'none' ? 'flex' : 'none';
  });
  document.getElementById('btn-run-jql')?.addEventListener('click', () => {
    const jql = (document.getElementById('inp-jql') as HTMLInputElement | null)?.value.trim();
    if (jql) refreshList(jql);
  });

  document.querySelectorAll<HTMLElement>('[data-select-issue]').forEach((el) => {
    el.addEventListener('click', () => selectIssue(el.dataset.selectIssue!, true));
  });

  // Kanban Drag & Drop
  document.querySelectorAll<HTMLElement>('[data-drag-key]').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      state.draggingKey = el.dataset.dragKey || null;
      el.classList.add('dragging');
      if (e.dataTransfer && state.draggingKey) {
        e.dataTransfer.setData('text/plain', state.draggingKey);
        e.dataTransfer.effectAllowed = 'move';
      }
    });
    el.addEventListener('dragend', () => {
      state.draggingKey = null;
      el.classList.remove('dragging');
      document.querySelectorAll('.board-col.drag-over').forEach((c) => c.classList.remove('drag-over'));
    });
  });

  document.querySelectorAll<HTMLElement>('[data-drop-status]').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', () => {
      col.classList.remove('drag-over');
    });
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const targetStatus = col.dataset.dropStatus || '';
      const issueKey = e.dataTransfer?.getData('text/plain') || state.draggingKey;
      state.draggingKey = null;
      if (!issueKey || !targetStatus) return;
      const current = state.issues.find((i) => i.key === issueKey);
      if (current?.status?.name === targetStatus) return;
      try {
        const res = await callTool('jira_transition_issue', {
          issueKey,
          targetStatusName: targetStatus,
        });
        const updated = (res.structuredContent as any)?.issue;
        const idx = state.issues.findIndex((i) => i.key === issueKey);
        if (idx >= 0 && updated) {
          state.issues[idx] = { ...state.issues[idx], status: updated.status, updatedAt: updated.updatedAt };
        }
        if (state.selectedIssue?.key === issueKey && updated) {
          state.selectedIssue = updated;
          state.transitions = (res.structuredContent as any)?.transitions || state.transitions;
        }
        setBanner('ok', `${issueKey} 已流转至 ${updated?.status?.name || targetStatus}`);
      } catch (err: any) {
        setBanner('err', `${issueKey} 无法直接流转至「${targetStatus}」：${err?.message || String(err)}`);
      }
    });
  });

  document.getElementById('btn-mobile-back')?.addEventListener('click', () => {
    state.mobileDetailOpen = false;
    render();
  });

  // Detail actions
  document.getElementById('btn-open-browser')?.addEventListener('click', async () => {
    if (state.selectedIssue?.url) {
      await app.openLink({ url: state.selectedIssue.url }).catch(() => {});
    }
  });

  document.querySelectorAll<HTMLElement>('[data-open-url]').forEach((el) => {
    el.addEventListener('click', async () => {
      const url = el.dataset.openUrl;
      if (url) await app.openLink({ url }).catch(() => {});
    });
  });

  document.getElementById('btn-do-transition')?.addEventListener('click', async () => {
    const sel = document.getElementById('sel-transition') as HTMLSelectElement | null;
    if (!state.selectedIssue || !sel?.value) return;
    try {
      const res = await callTool('jira_transition_issue', {
        issueKey: state.selectedIssue.key,
        transitionId: sel.value,
      });
      const sc: any = res.structuredContent || {};
      state.selectedIssue = sc.issue || state.selectedIssue;
      state.transitions = sc.transitions || state.transitions;
      const idx = state.issues.findIndex((i) => i.key === state.selectedIssue?.key);
      if (idx >= 0 && state.selectedIssue) {
        state.issues[idx] = { ...state.issues[idx], status: state.selectedIssue.status };
      }
      setBanner('ok', `已流转至 ${state.selectedIssue?.status?.name}`);
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });

  document.getElementById('btn-assign-me')?.addEventListener('click', async () => {
    if (!state.selectedIssue || !state.viewer?.accountId) return;
    try {
      const res = await callTool('jira_assign_issue', {
        issueKey: state.selectedIssue.key,
        username: state.viewer.accountId,
      });
      state.selectedIssue = (res.structuredContent as any)?.issue || state.selectedIssue;
      setBanner('ok', `已将 ${state.selectedIssue?.key} 指派给 ${state.viewer.displayName}`);
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });

  document.getElementById('btn-attach-ctx')?.addEventListener('click', async () => {
    if (!state.selectedIssue) return;
    try {
      const text = buildIssueContextMarkdown(state.selectedIssue);
      await app.updateModelContext({
        content: [
          {
            type: 'text',
            text,
            _meta: { 'com.google.antigravity/ui': { label: `Jira ${state.selectedIssue.key}` } },
          } as any,
        ],
      });
      setBanner('ok', `已将 ${state.selectedIssue.key} 挂载到下一次对话上下文`);
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });

  document.getElementById('btn-ask-sql')?.addEventListener('click', async () => {
    if (!state.selectedIssue) return;
    try {
      await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: `请结合以下 Jira 需求与本地项目代码/SQL 脚本，分析是否需要发版执行 SQL，以及具体改动点：\n\n${buildIssueContextMarkdown(state.selectedIssue)}`,
          },
        ],
      });
      setBanner('ok', `已发送 ${state.selectedIssue.key} 给当前对话`);
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });

  document.querySelectorAll<HTMLElement>('[data-open-launch]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = el.dataset.openLaunch;
      if (key) openLaunchDialog(key);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-locate-agent]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = el.dataset.locateAgent;
      if (key) openSmartAgentAction(key);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-locate-conv]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const cid = el.dataset.locateConv;
      const key = el.dataset.locateKey || state.selectedIssue?.key || '';
      if (!cid || !key) return;
      const cv = getIssueConversations(key).find((x) => x.id === cid);
      if (cv) locateConversation(key, cv);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-send-pill-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.dataset.sendPillId || '';
      const title = el.dataset.sendPillTitle || id;
      if (id) {
        sendConversationJumpPill({
          id,
          title,
          projectId: '',
          runState: '',
          updateTime: '',
        });
      }
    });
  });

  const closeLocateModal = () => {
    state.locateModal = null;
    render();
  };
  document.getElementById('btn-close-locate')?.addEventListener('click', closeLocateModal);
  document.getElementById('btn-cancel-locate')?.addEventListener('click', closeLocateModal);
  document.getElementById('locate-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeLocateModal();
  });
  document.getElementById('btn-locate-new')?.addEventListener('click', () => {
    const key = state.locateModal?.issueKey;
    state.locateModal = null;
    if (key) openLaunchDialog(key);
  });
  document.querySelectorAll<HTMLElement>('[data-pick-locate-conv]').forEach((el) => {
    el.addEventListener('click', () => {
      if (!state.locateModal || state.locateModal.locatingId) return;
      const cid = el.dataset.pickLocateConv;
      const cv = state.locateModal.conversations.find((c) => c.id === cid);
      if (cv) locateConversation(state.locateModal.issueKey, cv);
    });
  });

  document.getElementById('btn-launch-to-locate')?.addEventListener('click', () => {
    const key = state.launchModal?.issueKey;
    state.launchModal = null;
    if (key) openSmartAgentAction(key);
  });

  document.getElementById('btn-open-launch')?.addEventListener('click', () => {
    if (state.selectedIssue) openLaunchDialog(state.selectedIssue.key);
  });

  const closeLaunchModal = () => {
    state.launchModal = null;
    render();
  };
  document.getElementById('btn-close-launch')?.addEventListener('click', closeLaunchModal);
  document.getElementById('btn-cancel-launch')?.addEventListener('click', closeLaunchModal);
  document.getElementById('launch-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeLaunchModal();
  });

  function syncLaunchModalInputs() {
    if (!state.launchModal) return;
    const proj = (document.getElementById('launch-project') as HTMLSelectElement | null)?.value;
    const mod = (document.getElementById('launch-model') as HTMLSelectElement | null)?.value;
    const title = (document.getElementById('launch-title') as HTMLInputElement | null)?.value;
    const prompt = (document.getElementById('launch-prompt') as HTMLTextAreaElement | null)?.value;
    const autoSql = (document.getElementById('launch-auto-sql') as HTMLInputElement | null)?.checked;
    const save = (document.getElementById('launch-save-assoc') as HTMLInputElement | null)?.checked;
    if (proj !== undefined) state.launchModal.projectId = proj;
    if (mod !== undefined) state.launchModal.model = mod;
    if (title !== undefined) state.launchModal.title = title;
    if (prompt !== undefined) state.launchModal.prompt = prompt;
    if (autoSql !== undefined) state.launchModal.autoCommentSql = autoSql;
    if (save !== undefined) state.launchModal.saveAssociation = save;
  }

  document.getElementById('launch-project')?.addEventListener('change', () => {
    syncLaunchModalInputs();
    render();
  });

  document.getElementById('launch-auto-sql')?.addEventListener('change', () => {
    if (!state.launchModal) return;
    syncLaunchModalInputs();
    state.launchModal.prompt = applyAutoSqlToPrompt(
      state.launchModal.prompt,
      state.launchModal.issueKey,
      state.launchModal.autoCommentSql
    );
    render();
  });

  document.querySelectorAll<HTMLElement>('[data-launch-preset]').forEach((el) => {
    el.addEventListener('click', () => {
      if (!state.launchModal) return;
      syncLaunchModalInputs();
      const preset = el.dataset.launchPreset as LaunchModalState['preset'];
      state.launchModal.preset = preset;
      const issueObj =
        state.selectedIssue?.key === state.launchModal.issueKey
          ? state.selectedIssue
          : state.issues.find((i) => i.key === state.launchModal!.issueKey) || {
              id: '',
              key: state.launchModal.issueKey,
              url: '',
              title: state.launchModal.issueTitle,
            };
      state.launchModal.prompt = buildLaunchPrompt(preset, issueObj, state.launchModal.autoCommentSql);
      render();
    });
  });

  document.getElementById('btn-confirm-launch')?.addEventListener('click', async () => {
    if (!state.launchModal || state.launchModal.submitting) return;
    syncLaunchModalInputs();
    const m = state.launchModal;
    m.submitting = true;
    render();
    try {
      const res = await callTool('jira_app_launch_agent', {
        issueKey: m.issueKey,
        projectId: m.projectId,
        model: m.model,
        title: m.title,
        prompt: m.prompt,
        saveAssociation: m.saveAssociation,
        autoCommentSql: m.autoCommentSql,
      });
      const sc: any = res.structuredContent || {};
      applyPayload(sc);
      const projName = state.agyOptions.projects.find((p) => p.id === m.projectId)?.name || '全局会话';
      const modelName = state.agyOptions.models.find((md) => md.id === m.model)?.label || m.model;
      const cid = sc.conversation?.id || '';
      state.launchModal = null;
      setBanner('ok', `已启动 Agent 对话 [${m.issueKey}]（项目: ${projName} · 模型: ${modelName}${cid ? ` · ID: ${cid}` : ''}），可在左侧项目会话列表中查看`);
    } catch (err: any) {
      if (state.launchModal) state.launchModal.submitting = false;
      setBanner('err', err?.message || String(err));
    }
  });

  document.getElementById('btn-save-issue-project')?.addEventListener('click', async () => {
    if (!state.selectedIssue) return;
    const projectId = (document.getElementById('sel-issue-project') as HTMLSelectElement | null)?.value || '';
    try {
      const res = await callTool('jira_app_bind_project', {
        issueKey: state.selectedIssue.key,
        projectId,
      });
      applyPayload(res.structuredContent);
      const projName = state.agyOptions.projects.find((p) => p.id === projectId)?.name;
      setBanner('ok', projName ? `已将 ${state.selectedIssue.key} 关联到项目「${projName}」` : `已取消 ${state.selectedIssue.key} 的项目关联`);
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });

  const submitComment = async () => {
    if (!state.selectedIssue) return;
    const inp = document.getElementById('comment-input') as HTMLTextAreaElement | null;
    const body = inp?.value.trim();
    if (!body) return;
    try {
      await callTool('jira_add_comment', { issueKey: state.selectedIssue.key, body });
      await selectIssue(state.selectedIssue.key, false);
      setBanner('ok', '评论发送成功');
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  };
  document.getElementById('btn-send-comment')?.addEventListener('click', submitComment);
  document.getElementById('comment-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitComment();
    }
  });

  document.querySelectorAll<HTMLElement>('[data-jump-issue]').forEach((el) => {
    el.addEventListener('click', () => {
      state.view = 'issues';
      selectIssue(el.dataset.jumpIssue!, true);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-fill-ws]').forEach((el) => {
    el.addEventListener('click', () => {
      const inp = document.getElementById('detail-link-path') as HTMLInputElement | null;
      if (inp) {
        inp.value = el.dataset.fillWs || '';
        inp.focus();
      }
    });
  });

  // Workspace bindings
  document.getElementById('btn-detail-add-link')?.addEventListener('click', async () => {
    if (!state.selectedIssue) return;
    const wp = (document.getElementById('detail-link-path') as HTMLInputElement | null)?.value.trim();
    const br = (document.getElementById('detail-link-branch') as HTMLInputElement | null)?.value.trim();
    if (!wp) return;
    try {
      const res = await callTool('jira_workspace_links', {
        action: 'add',
        issueKey: state.selectedIssue.key,
        workspacePath: wp,
        branch: br,
      });
      state.workspaceLinks = (res.structuredContent as any)?.links || state.workspaceLinks;
      setBanner('ok', `已绑定 ${state.selectedIssue.key} ↔ ${wp}`);
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });

  document.getElementById('btn-add-link-global')?.addEventListener('click', async () => {
    const key = (document.getElementById('link-key') as HTMLInputElement | null)?.value.trim();
    const wp = (document.getElementById('link-path') as HTMLInputElement | null)?.value.trim();
    const br = (document.getElementById('link-branch') as HTMLInputElement | null)?.value.trim();
    if (!key || !wp) return;
    try {
      const res = await callTool('jira_workspace_links', {
        action: 'add',
        issueKey: key,
        workspacePath: wp,
        branch: br,
      });
      state.workspaceLinks = (res.structuredContent as any)?.links || state.workspaceLinks;
      setBanner('ok', `已绑定 ${key.toUpperCase()} ↔ ${wp}`);
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });

  document.querySelectorAll<HTMLElement>('[data-unlink-id]').forEach((el) => {
    el.addEventListener('click', async () => {
      try {
        const res = await callTool('jira_workspace_links', {
          action: 'remove',
          id: el.dataset.unlinkId,
        });
        state.workspaceLinks = (res.structuredContent as any)?.links || [];
        render();
      } catch (err: any) {
        setBanner('err', err?.message || String(err));
      }
    });
  });

  document.querySelectorAll<HTMLElement>('[data-open-aux-path]').forEach((el) => {
    el.addEventListener('click', async () => {
      const rawPath = (el.dataset.openAuxPath || '').replace(/\\/g, '/');
      if (!rawPath) return;
      const uri = rawPath.startsWith('file://')
        ? rawPath
        : `file:///${rawPath.replace(/^\/+/, '')}`;
      try {
        const result = await app.request(
          {
            method: 'com.google.antigravity/toggle-aux-pane',
            params: { tabType: 'fileView', uri },
          },
          z.object({ isError: z.boolean().optional() }).passthrough()
        );
        if (result?.isError) {
          setBanner('info', `当前视图无法打开文件面板（或路径不是有效文件 URI: ${uri}）`);
        }
      } catch {
        setBanner('info', `路径: ${rawPath}`);
      }
    });
  });

  // Sprints view
  document.getElementById('btn-refresh-sprints')?.addEventListener('click', async () => {
    try {
      const res = await callTool('jira_list_sprints', {});
      state.sprints = (res.structuredContent as any)?.sprints || [];
      render();
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });

  document.querySelectorAll<HTMLElement>('[data-open-sprint]').forEach((el) => {
    el.addEventListener('click', () => {
      const sprintId = el.dataset.openSprint || '';
      state.sprintFilter = sprintId;
      state.activeFilter = 'sprint';
      state.view = 'issues';
      refreshList();
    });
  });

  // Create issue view
  document.getElementById('btn-cancel-create')?.addEventListener('click', () => {
    state.view = 'issues';
    render();
  });

  document.getElementById('btn-submit-create')?.addEventListener('click', async () => {
    const projectKey = (document.getElementById('new-project') as HTMLInputElement | null)?.value.trim() || 'PROJ';
    const issueType = (document.getElementById('new-type') as HTMLSelectElement | null)?.value || '故事';
    const summary = (document.getElementById('new-summary') as HTMLInputElement | null)?.value.trim() || '';
    const assignee = (document.getElementById('new-assignee') as HTMLInputElement | null)?.value.trim() || '';
    const parentKey = (document.getElementById('new-parent') as HTMLInputElement | null)?.value.trim() || '';
    const description = (document.getElementById('new-desc') as HTMLTextAreaElement | null)?.value || '';
    if (!summary) {
      setBanner('err', '请输入单据标题');
      return;
    }
    try {
      const res = await callTool('jira_create_issue', {
        projectKey,
        issueType,
        summary,
        assignee,
        parentKey,
        description,
      });
      const created = (res.structuredContent as any)?.issue;
      state.view = 'issues';
      if (created) {
        state.selectedIssue = created;
        state.issues.unshift(created);
        state.drawerOpen = state.layout !== 'split';
      }
      setBanner('ok', `已创建 ${created?.key || ''}`);
    } catch (err: any) {
      setBanner('err', err?.message || String(err));
    }
  });
}

document.addEventListener('visibilitychange', () => {
  if (
    document.visibilityState === 'visible' &&
    state.connected &&
    state.view === 'issues' &&
    !state.loading &&
    Date.now() - lastSyncAt > 45000
  ) {
    refreshList(undefined, true);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.locateModal) {
      state.locateModal = null;
      render();
    } else if (state.launchModal) {
      state.launchModal = null;
      render();
    } else if (state.previewModal) {
      state.previewModal = null;
      render();
    } else if (state.drawerOpen) {
      state.drawerOpen = false;
      render();
    }
  }
});

// Register handlers BEFORE connecting so no notification is missed.
let gotInitialResult = false;

app.ontoolinput = () => {
  state.loading = true;
  render();
};

app.ontoolresult = (result) => {
  gotInitialResult = true;
  state.loading = false;
  applyPayload(result.structuredContent);
  render();
};

app.ontoolcancelled = () => {
  state.loading = false;
  setBanner('info', '操作已取消');
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init() {
  render();
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

  setTimeout(async () => {
    if (!gotInitialResult) {
      try {
        const res = await callTool('jira_app_bootstrap', {});
        applyPayload(res.structuredContent);
      } catch (err: any) {
        state.banner = { kind: 'err', text: err?.message || String(err) };
      } finally {
        state.loading = false;
        render();
      }
    }
    checkPluginUpdate(false);
  }, 300);
}

init().catch((err) => {
  state.loading = false;
  state.banner = { kind: 'err', text: `初始化失败: ${err?.message || String(err)}` };
  render();
});
