import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  createAgyConversation,
  getAgyLaunchOptions,
  listAllJiraConversationsGrouped,
  listAgyProjects,
  listIssueConversations,
  pinAndInspectConversation,
} from './agy-host.mjs';
import { JiraClient } from './jira-client.mjs';
import { PluginStore, resolveDataDir } from './store.mjs';
import { PluginUpdater } from './updater.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const APP_URI = 'ui://jira/app.html';
const DEFAULT_SITE_URL = '';

const dataDir = resolveDataDir();
const store = new PluginStore(dataDir);
const updater = new PluginUpdater({ pluginRoot: PLUGIN_ROOT, dataDir, defaultRepo: 'huhyge/agy-jira-plugin' });
const clientCache = new Map();

function getClientForActiveSite() {
  const active = store.getActiveSiteWithSecret();
  if (!active) {
    return null;
  }
  const cacheKey = `${active.id}:${active.updatedAt || ''}:${active.authType}`;
  if (!clientCache.has(cacheKey)) {
    clientCache.set(cacheKey, new JiraClient(active));
  }
  return clientCache.get(cacheKey);
}

function requireClient() {
  const client = getClientForActiveSite();
  if (!client) {
    throw new Error('尚未配置 Jira 连接，请先打开 Jira 插件面板完成账号密码或个人访问令牌 (PAT) 登录。');
  }
  return client;
}

function buildFilterJql({
  filter = 'involved',
  project = '',
  searchText = '',
  jql = '',
  status = '',
  assignee = '',
  personRole = 'assignee',
  sprintId = '',
}) {
  if (jql && String(jql).trim()) {
    return String(jql).trim();
  }
  const clauses = [];
  if (project && String(project).trim()) {
    clauses.push(`project = ${String(project).trim()}`);
  }
  const cleanSprintId = String(sprintId || '').trim();
  switch (filter) {
    case 'assigned':
      clauses.push('assignee = currentUser() AND statusCategory != Done');
      break;
    case 'reported':
      clauses.push('reporter = currentUser() AND statusCategory != Done');
      break;
    case 'watched':
      clauses.push('watcher = currentUser() AND statusCategory != Done');
      break;
    case 'sprint':
      clauses.push(cleanSprintId ? `sprint = ${cleanSprintId.replace(/[^0-9]/g, '') || cleanSprintId}` : 'sprint in openSprints()');
      break;
    case 'unresolved':
      clauses.push('statusCategory != Done');
      break;
    case 'done':
      clauses.push('(assignee = currentUser() OR reporter = currentUser()) AND statusCategory = Done');
      break;
    case 'involved':
    default:
      clauses.push('(assignee = currentUser() OR reporter = currentUser() OR watcher = currentUser()) AND statusCategory != Done');
      break;
  }
  if (cleanSprintId && filter !== 'sprint') {
    clauses.push(`sprint = ${cleanSprintId.replace(/[^0-9]/g, '') || cleanSprintId}`);
  }
  if (status && String(status).trim()) {
    const safeStatus = String(status).trim().replace(/"/g, '\\"');
    clauses.push(`status = "${safeStatus}"`);
  }
  if (assignee && String(assignee).trim()) {
    const who = String(assignee).trim();
    if (who === '__UNASSIGNED__') {
      clauses.push('assignee is EMPTY');
    } else if (who === '__ME__') {
      if (personRole === 'reporter') {
        clauses.push('reporter = currentUser()');
      } else if (personRole === 'any') {
        clauses.push('(assignee = currentUser() OR reporter = currentUser())');
      } else {
        clauses.push('assignee = currentUser()');
      }
    } else {
      const safeUser = who.replace(/"/g, '\\"');
      if (personRole === 'reporter') {
        clauses.push(`reporter = "${safeUser}"`);
      } else if (personRole === 'any') {
        clauses.push(`(assignee = "${safeUser}" OR reporter = "${safeUser}")`);
      } else {
        clauses.push(`assignee = "${safeUser}"`);
      }
    }
  }
  if (searchText && String(searchText).trim()) {
    const safe = String(searchText).trim().replace(/"/g, '\\"');
    clauses.push(`(summary ~ "${safe}" OR text ~ "${safe}")`);
  }
  return `${clauses.join(' AND ')} ORDER BY updated DESC`;
}

function okResult(text, structuredContent) {
  return {
    content: [{ type: 'text', text }],
    structuredContent,
  };
}

function errResult(error) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
    structuredContent: { ok: false, error: message },
  };
}

async function buildPanelState({ view = 'issues', filter = 'involved', project = '', searchText = '', jql = '', issueKey = '', limit = 100 } = {}) {
  const publicConfig = store.getPublicConfig();
  const workspaceLinks = store.listWorkspaceLinks();
  const projectLinks = store.listProjectLinks();
  const preferences = store.getPreferences();
  const agyOptions = await getAgyLaunchOptions().catch(() => ({
    projects: listAgyProjects(),
    models: [],
    currentProjectId: '',
  }));
  const client = getClientForActiveSite();

  if (!client) {
    return {
      ok: true,
      connected: false,
      needsAuth: true,
      defaultSiteUrl: DEFAULT_SITE_URL,
      pluginVersion: updater.getCurrentVersion(),
      updateInfo: updater.getCachedUpdateInfo(),
      view: 'settings',
      publicConfig,
      workspaceLinks,
      projectLinks,
      preferences,
      agyOptions,
      issues: [],
      sprints: [],
      selectedIssue: null,
      transitions: [],
      issueConversations: [],
      conversationsByIssue: {},
      activeFilter: filter,
      activeJql: '',
    };
  }

  try {
    const activeJql = buildFilterJql({ filter, project, searchText, jql });
    const [viewer, searchRes, sprints, conversationsByIssue] = await Promise.all([
      client.getMyself(),
      client.searchJql(activeJql, { limit }),
      client.listSprints({ projectKey: project || '' }).catch(() => []),
      listAllJiraConversationsGrouped().catch(() => ({})),
    ]);

    let selectedIssue = null;
    let transitions = [];
    let issueConversations = [];
    const targetKey = issueKey || (searchRes.issues[0]?.key || '');
    if (targetKey) {
      try {
        [selectedIssue, transitions, issueConversations] = await Promise.all([
          client.getIssue(targetKey),
          client.listTransitions(targetKey).catch(() => []),
          listIssueConversations(targetKey),
        ]);
      } catch {
        selectedIssue = null;
      }
    }

    return {
      ok: true,
      connected: true,
      needsAuth: false,
      defaultSiteUrl: DEFAULT_SITE_URL,
      pluginVersion: updater.getCurrentVersion(),
      updateInfo: updater.getCachedUpdateInfo(),
      view: view || 'issues',
      viewer,
      publicConfig,
      workspaceLinks,
      projectLinks,
      preferences,
      agyOptions,
      issues: searchRes.issues,
      total: searchRes.total,
      sprints,
      selectedIssue,
      transitions,
      issueConversations,
      conversationsByIssue,
      activeFilter: filter,
      activeJql,
    };
  } catch (err) {
    return {
      ok: false,
      connected: false,
      needsAuth: true,
      error: err instanceof Error ? err.message : String(err),
      defaultSiteUrl: DEFAULT_SITE_URL,
      pluginVersion: updater.getCurrentVersion(),
      updateInfo: updater.getCachedUpdateInfo(),
      view: 'settings',
      publicConfig,
      workspaceLinks,
      projectLinks,
      preferences,
      agyOptions,
      issues: [],
      sprints: [],
      selectedIssue: null,
      transitions: [],
      issueConversations: [],
      conversationsByIssue: {},
      activeFilter: filter,
      activeJql: '',
    };
  }
}

const server = new McpServer(
  { name: 'jira', version: updater.getCurrentVersion() },
  { capabilities: { tools: {}, resources: {} } }
);

// --- MCP App UI Resource ---
server.registerResource(
  'jira_app_ui',
  APP_URI,
  {
    title: 'Jira Workbench UI',
    description: 'Interactive Jira Server/Data Center workbench UI for Antigravity',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const htmlPath = process.env.JIRA_APP_HTML || path.join(PLUGIN_ROOT, 'dist', 'app.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
          _meta: {
            ui: {
              prefersBorder: false,
            },
          },
        },
      ],
    };
  }
);

// --- Entrypoint UI Tool (aux_pane + global + inline) ---
server.registerTool(
  'jira_open_panel',
  {
    title: 'Jira Workbench',
    description: 'Open the interactive Jira Workbench UI (in side pane, global view, or inline) to browse issues, sprints, custom fields, comments, transition statuses, configure login, or bind workspaces.',
    inputSchema: {
      view: z.enum(['issues', 'sprints', 'links', 'settings']).optional().describe('Initial panel tab'),
      layout: z.enum(['split', 'cards', 'kanban']).optional().describe('Initial issues layout mode: split list, card grid, or kanban board'),
      filter: z.enum(['involved', 'assigned', 'reported', 'watched', 'sprint', 'unresolved', 'done']).optional().describe('Initial issue filter'),
      project: z.string().optional().describe('Optional Jira project key filter, e.g. PROJ'),
      searchText: z.string().optional().describe('Optional text filter keyword'),
      jql: z.string().optional().describe('Optional raw JQL query'),
      issueKey: z.string().optional().describe('Optional issue key to focus immediately, e.g. PROJ-123'),
      limit: z.number().int().min(1).max(100).optional().describe('Max issues to load'),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Jira' },
          { type: 'global', title: 'Jira' },
        ],
      },
    },
  },
  async (args = {}) => {
    const state = await buildPanelState(args || {});
    if (args?.layout) {
      state.layout = args.layout;
    }
    const summary = state.connected
      ? `Jira 已连接 (${state.viewer?.displayName || state.viewer?.accountId} @ ${state.publicConfig.activeSite?.siteUrl})，已加载 ${state.issues.length}/${state.total ?? state.issues.length} 条单据${state.selectedIssue ? `，当前聚焦 ${state.selectedIssue.key}` : ''}。`
      : `Jira 尚未连接或认证失效${state.error ? `（${state.error}）` : ''}，请在面板中配置站点与账号密码/PAT。`;
    return okResult(summary, state);
  }
);

// --- Standard Model + App Tools ---
server.registerTool(
  'jira_connection_status',
  {
    title: 'Jira Connection Status',
    description: 'Check active Jira site configuration, authentication status, current logged-in user, and saved workspace links (never exposes secrets).',
    inputSchema: {},
  },
  async () => {
    try {
      const publicConfig = store.getPublicConfig();
      const workspaceLinks = store.listWorkspaceLinks();
      const client = getClientForActiveSite();
      if (!client) {
        return okResult('未配置任何 Jira 站点连接，请打开 Jira 面板登录。', {
          connected: false,
          publicConfig,
          workspaceLinks,
        });
      }
      const viewer = await client.getMyself();
      return okResult(
        `已连接 Jira: ${publicConfig.activeSite?.siteUrl}，当前账号: ${viewer.displayName} (${viewer.accountId})`,
        { connected: true, viewer, publicConfig, workspaceLinks }
      );
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_list_issues',
  {
    title: 'List Jira Issues',
    description: 'List Jira issues by triage filter (involved, assigned, reported, watched, sprint, unresolved, done), optional project key, status, assignee/reporter, and keyword search.',
    inputSchema: {
      filter: z.enum(['involved', 'assigned', 'reported', 'watched', 'sprint', 'unresolved', 'done']).optional().default('involved'),
      project: z.string().optional().describe('Jira project key, e.g. PROJ'),
      sprintId: z.string().optional().describe('Optional numeric sprint ID (active or future sprint)'),
      status: z.string().optional().describe('Optional workflow status name, e.g. In Progress / 测试中'),
      assignee: z.string().optional().describe('Optional username, __ME__, or __UNASSIGNED__'),
      personRole: z.enum(['assignee', 'reporter', 'any']).optional().default('assignee'),
      searchText: z.string().optional().describe('Keyword to match in summary or text'),
      limit: z.number().int().min(1).max(100).optional().default(80),
    },
  },
  async (args) => {
    try {
      const client = requireClient();
      const jql = buildFilterJql(args || {});
      const [result, conversationsByIssue] = await Promise.all([
        client.searchJql(jql, { limit: args?.limit ?? 80 }),
        listAllJiraConversationsGrouped().catch(() => ({})),
      ]);
      const text = `JQL: ${jql}\n共匹配 ${result.total} 条，返回 ${result.issues.length} 条：\n` +
        result.issues.map((i) => `- [${i.key}] (${i.issueType?.name || ''}/${i.status?.name || ''}) ${i.title} | 经办: ${i.assignee?.displayName || '未分配'} | 迭代: ${i.sprint || '-'}`).join('\n');
      return okResult(text, { ok: true, jql, ...result, conversationsByIssue });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_search_jql',
  {
    title: 'Search Jira with JQL',
    description: 'Execute a custom JQL query against Jira Server/Data Center.',
    inputSchema: {
      jql: z.string().min(1).describe('JQL query string'),
      limit: z.number().int().min(1).max(100).optional().default(50),
      startAt: z.number().int().min(0).optional().default(0),
    },
  },
  async ({ jql, limit = 50, startAt = 0 }) => {
    try {
      const client = requireClient();
      const [result, conversationsByIssue] = await Promise.all([
        client.searchJql(jql, { limit, startAt }),
        listAllJiraConversationsGrouped().catch(() => ({})),
      ]);
      const text = `JQL: ${jql}\n共匹配 ${result.total} 条，返回 ${result.issues.length} 条：\n` +
        result.issues.map((i) => `- [${i.key}] (${i.status?.name || ''}) ${i.title} | 经办: ${i.assignee?.displayName || '未分配'}`).join('\n');
      return okResult(text, { ok: true, jql, ...result, conversationsByIssue });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_get_issue',
  {
    title: 'Get Jira Issue Details',
    description: 'Read full details of a Jira issue including description, all non-empty custom fields (with human-readable names), subtasks, parent, issue links, attachments, comments, and available transitions.',
    inputSchema: {
      issueKey: z.string().min(1).describe('Jira issue key, e.g. PROJ-123'),
    },
  },
  async ({ issueKey }) => {
    try {
      const client = requireClient();
      const [issue, transitions] = await Promise.all([
        client.getIssue(issueKey),
        client.listTransitions(issueKey).catch(() => []),
      ]);
      const links = store.listWorkspaceLinks(issue.key);
      const customText = issue.customFields.length
        ? issue.customFields.map((f) => `  - ${f.name}: ${f.value}`).join('\n')
        : '  (无)';
      const commentText = issue.comments.length
        ? issue.comments.map((c) => `  - [${c.author?.displayName || ''} @ ${c.createdAt}]: ${c.body}`).join('\n')
        : '  (无)';
      const checklistText = issue.checklist?.items?.length
        ? `\n检查清单(${issue.checklist.progress}):\n` +
          issue.checklist.items.map((it) => `  - [${it.done ? 'x' : ' '}] ${it.text} (${it.statusName})`).join('\n')
        : '';
      const text = [
        `[${issue.key}] ${issue.title}`,
        `类型: ${issue.issueType?.name || '-'} | 状态: ${issue.status?.name || '-'} | 经办人: ${issue.assignee?.displayName || '未分配'} | 报告人: ${issue.reporter?.displayName || '-'} | 迭代: ${issue.sprint || '-'}`,
        `链接: ${issue.url}`,
        `描述:\n${issue.description || '(空)'}`,
        `自定义字段:\n${customText}`,
        checklistText,
        `子任务(${issue.subtasks.length}): ${issue.subtasks.map((s) => `${s.key}[${s.status}]`).join(', ') || '无'}`,
        `附件(${issue.attachments.length}): ${issue.attachments.map((a) => a.filename).join(', ') || '无'}`,
        `评论(${issue.comments.length}):\n${commentText}`,
      ].filter(Boolean).join('\n');
      return okResult(text, { ok: true, issue, transitions, workspaceLinks: links });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_get_comments',
  {
    title: 'Get Jira Issue Comments',
    description: 'List all comments on a Jira issue.',
    inputSchema: {
      issueKey: z.string().min(1),
    },
  },
  async ({ issueKey }) => {
    try {
      const client = requireClient();
      const comments = await client.getComments(issueKey);
      const text = comments.length
        ? comments.map((c) => `- [${c.author?.displayName || ''} @ ${c.createdAt}]: ${c.body}`).join('\n')
        : `${issueKey} 暂无评论`;
      return okResult(text, { ok: true, issueKey: issueKey.toUpperCase(), comments });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_add_comment',
  {
    title: 'Add Jira Comment',
    description: 'Post a comment to a Jira issue.',
    inputSchema: {
      issueKey: z.string().min(1),
      body: z.string().min(1).describe('Comment body text'),
    },
  },
  async ({ issueKey, body }) => {
    try {
      const client = requireClient();
      const comment = await client.addComment(issueKey, body);
      return okResult(`已向 ${issueKey.toUpperCase()} 添加评论 (id=${comment.id})`, {
        ok: true,
        issueKey: issueKey.toUpperCase(),
        comment,
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_list_transitions',
  {
    title: 'List Jira Transitions',
    description: 'List available workflow status transitions for a Jira issue.',
    inputSchema: {
      issueKey: z.string().min(1),
    },
  },
  async ({ issueKey }) => {
    try {
      const client = requireClient();
      const transitions = await client.listTransitions(issueKey);
      const text = transitions.map((t) => `- ${t.id}: ${t.name} -> ${t.toStatus}`).join('\n') || '无可用流转';
      return okResult(text, { ok: true, issueKey: issueKey.toUpperCase(), transitions });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_transition_issue',
  {
    title: 'Transition Jira Issue Status',
    description: 'Transition a Jira issue to another workflow status by transitionId or targetStatusName, with an optional comment.',
    inputSchema: {
      issueKey: z.string().min(1),
      transitionId: z.string().optional(),
      targetStatusName: z.string().optional().describe('Target status or transition name, e.g. In Progress / Done / 测试中'),
      comment: z.string().optional(),
    },
  },
  async ({ issueKey, transitionId, targetStatusName, comment }) => {
    try {
      const client = requireClient();
      const issue = await client.transitionIssue(issueKey, { transitionId, targetStatusName, comment });
      const transitions = await client.listTransitions(issue.key).catch(() => []);
      return okResult(`已将 ${issue.key} 流转至状态：${issue.status?.name}`, {
        ok: true,
        issue,
        transitions,
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_search_users',
  {
    title: 'Search Jira Users',
    description: 'Search Jira users or assignable users for an issue/project.',
    inputSchema: {
      query: z.string().optional().default(''),
      issueKey: z.string().optional(),
      projectKey: z.string().optional(),
    },
  },
  async (args) => {
    try {
      const client = requireClient();
      const users = await client.searchUsers(args || {});
      const text = users.map((u) => `- ${u.displayName} (${u.accountId})`).join('\n') || '未找到匹配用户';
      return okResult(text, { ok: true, users });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_assign_issue',
  {
    title: 'Assign Jira Issue',
    description: 'Assign a Jira issue to a user by Jira username/accountId, or pass empty string to unassign.',
    inputSchema: {
      issueKey: z.string().min(1),
      username: z.string().optional().default(''),
    },
  },
  async ({ issueKey, username = '' }) => {
    try {
      const client = requireClient();
      const issue = await client.assignIssue(issueKey, username);
      return okResult(
        `已更新 ${issue.key} 经办人为：${issue.assignee?.displayName || '未分配'}`,
        { ok: true, issue }
      );
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_update_issue',
  {
    title: 'Update Jira Issue',
    description: 'Update summary, description, priority, or labels on a Jira issue.',
    inputSchema: {
      issueKey: z.string().min(1),
      summary: z.string().optional(),
      description: z.string().optional(),
      priority: z.string().optional(),
      labels: z.array(z.string()).optional(),
    },
  },
  async ({ issueKey, ...fields }) => {
    try {
      const client = requireClient();
      const issue = await client.updateIssue(issueKey, fields);
      return okResult(`已更新 ${issue.key}`, { ok: true, issue });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_list_projects',
  {
    title: 'List Jira Projects',
    description: 'List accessible Jira projects, and optionally issue types for a specific projectKey.',
    inputSchema: {
      projectKey: z.string().optional(),
    },
  },
  async ({ projectKey = '' } = {}) => {
    try {
      const client = requireClient();
      const projects = await client.listProjects();
      const issueTypes = projectKey ? await client.getProjectIssueTypes(projectKey) : [];
      const text = projects.map((p) => `- ${p.key}: ${p.name}`).join('\n');
      return okResult(text, { ok: true, projects, issueTypes });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_create_issue',
  {
    title: 'Create Jira Issue',
    description: 'Create a new Jira issue or subtask.',
    inputSchema: {
      projectKey: z.string().min(1),
      issueType: z.string().optional().default('故事'),
      summary: z.string().min(1),
      description: z.string().optional().default(''),
      assignee: z.string().optional().default(''),
      priority: z.string().optional().default(''),
      labels: z.array(z.string()).optional().default([]),
      parentKey: z.string().optional().default(''),
    },
  },
  async (args) => {
    try {
      const client = requireClient();
      const issue = await client.createIssue(args);
      return okResult(`已创建 Jira 单据 [${issue.key}] ${issue.title} (${issue.url})`, {
        ok: true,
        issue,
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_list_sprints',
  {
    title: 'List Jira Sprints',
    description: 'List active and future Jira sprints across boards.',
    inputSchema: {
      projectKey: z.string().optional().default(''),
      state: z.enum(['active', 'future', 'closed', 'active,future']).optional().default('active,future'),
    },
  },
  async (args) => {
    try {
      const client = requireClient();
      const sprints = await client.listSprints(args || {});
      const text = sprints.map((s) => `- [${s.state}] ${s.name} (id=${s.id}, board=${s.boardName})`).join('\n') || '未查询到迭代';
      return okResult(text, { ok: true, sprints });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_workspace_links',
  {
    title: 'Manage Jira Workspace Links',
    description: 'Bind or list local workspace folders/git branches associated with Jira issue keys.',
    inputSchema: {
      action: z.enum(['list', 'add', 'remove']).default('list'),
      issueKey: z.string().optional(),
      workspacePath: z.string().optional(),
      branch: z.string().optional(),
      note: z.string().optional(),
      id: z.string().optional(),
    },
  },
  async ({ action = 'list', issueKey, workspacePath, branch, note, id }) => {
    try {
      let links;
      if (action === 'add') {
        links = store.addWorkspaceLink({ issueKey, workspacePath, branch, note });
      } else if (action === 'remove') {
        links = store.removeWorkspaceLink({ id, issueKey, workspacePath });
      } else {
        links = store.listWorkspaceLinks(issueKey || null);
      }
      const text = links.length
        ? links.map((l) => `- [${l.issueKey}] ${l.workspacePath}${l.branch ? ` (${l.branch})` : ''}${l.note ? ` - ${l.note}` : ''}`).join('\n')
        : '暂无工作区关联记录';
      return okResult(text, { ok: true, links });
    } catch (err) {
      return errResult(err);
    }
  }
);

// --- App-Only Tools (never visible to model; keeps credentials strictly out of model context) ---
const APP_ONLY_META = { ui: { visibility: ['app'] } };

server.registerTool(
  'jira_app_bootstrap',
  {
    title: 'Bootstrap Jira UI',
    description: 'Load initial UI state for Jira Workbench.',
    inputSchema: {
      view: z.string().optional(),
      filter: z.string().optional(),
      project: z.string().optional(),
      searchText: z.string().optional(),
      jql: z.string().optional(),
      issueKey: z.string().optional(),
      limit: z.number().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args = {}) => {
    const state = await buildPanelState(args || {});
    return okResult('bootstrapped', state);
  }
);

function resolveProbeCredentials({ id, siteUrl, authType, username = '', secret = '' }) {
  const rawUrl = String(siteUrl || '').trim().replace(/\/+$/, '');
  if (!rawUrl) {
    throw new Error('请输入 Jira 站点地址');
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new Error('Jira 站点地址格式无效，请填写完整地址（如 http://host:port 或 https://jira.example.com）');
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('Jira 站点地址仅支持 http:// 或 https:// 协议');
  }
  const cleanUrl = rawUrl;
  const cleanUser = String(username || '').trim();
  let testSecret = String(secret || '');
  if (!testSecret) {
    const existing = store.getActiveSiteWithSecret();
    if (
      existing &&
      existing.authType === authType &&
      ((id && existing.id === id) || existing.siteUrl === cleanUrl)
    ) {
      testSecret = existing.secret;
    }
  }
  if (!testSecret) {
    throw new Error(authType === 'pat' ? '请输入个人访问令牌 (PAT)' : '请输入密码');
  }
  if (authType === 'basic' && !cleanUser) {
    throw new Error('账号密码登录模式下用户名不能为空');
  }
  return { cleanUrl, host: parsedUrl.host, cleanUser, testSecret };
}

server.registerTool(
  'jira_app_save_config',
  {
    title: 'Save Jira Connection Config',
    description: 'Verify and save Jira connection credentials encrypted at rest.',
    inputSchema: {
      id: z.string().optional(),
      name: z.string().optional(),
      siteUrl: z.string().min(1),
      authType: z.enum(['basic', 'pat']),
      username: z.string().optional().default(''),
      secret: z.string().optional().default(''),
    },
    _meta: APP_ONLY_META,
  },
  async ({ id, name, siteUrl, authType, username = '', secret = '' }) => {
    try {
      const { cleanUrl, host, cleanUser, testSecret } = resolveProbeCredentials({
        id,
        siteUrl,
        authType,
        username,
        secret,
      });
      const probe = new JiraClient({ siteUrl: cleanUrl, authType, username: cleanUser, secret: testSecret });
      const viewer = await probe.getMyself();
      const publicConfig = store.saveSite({
        id,
        name: name || `${viewer.displayName} @ ${host}`,
        siteUrl: cleanUrl,
        authType,
        username: cleanUser,
        secret: testSecret,
        viewer,
      });
      clientCache.clear();
      const nextState = await buildPanelState({ view: 'issues' });
      return okResult('连接验证成功并已安全保存', { ...nextState, publicConfig, testOk: true });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_test_connection',
  {
    title: 'Test Jira Connection',
    description: 'Probe Jira credentials without saving.',
    inputSchema: {
      id: z.string().optional(),
      siteUrl: z.string().min(1),
      authType: z.enum(['basic', 'pat']),
      username: z.string().optional().default(''),
      secret: z.string().optional().default(''),
    },
    _meta: APP_ONLY_META,
  },
  async ({ id, siteUrl, authType, username = '', secret = '' }) => {
    try {
      const { cleanUrl, cleanUser, testSecret } = resolveProbeCredentials({
        id,
        siteUrl,
        authType,
        username,
        secret,
      });
      const probe = new JiraClient({ siteUrl: cleanUrl, authType, username: cleanUser, secret: testSecret });
      const viewer = await probe.getMyself();
      return okResult(`测试成功: ${viewer.displayName} (${viewer.accountId})`, {
        ok: true,
        viewer,
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_select_site',
  {
    title: 'Select Jira Site',
    description: 'Switch active Jira site profile.',
    inputSchema: { siteId: z.string().min(1) },
    _meta: APP_ONLY_META,
  },
  async ({ siteId }) => {
    try {
      store.selectSite(siteId);
      clientCache.clear();
      const state = await buildPanelState({ view: 'issues' });
      return okResult('switched', state);
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_remove_site',
  {
    title: 'Remove Jira Site',
    description: 'Remove saved Jira site profile and credentials.',
    inputSchema: { siteId: z.string().optional() },
    _meta: APP_ONLY_META,
  },
  async ({ siteId }) => {
    try {
      store.removeSite(siteId);
      clientCache.clear();
      const state = await buildPanelState({ view: 'settings' });
      return okResult('removed', state);
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_get_attachment_preview',
  {
    title: 'Preview Jira Attachment',
    description: 'Fetch an image or text attachment from the active Jira Server for inline UI preview.',
    inputSchema: {
      url: z.string().min(1),
    },
    _meta: APP_ONLY_META,
  },
  async ({ url }) => {
    try {
      const client = requireClient();
      const att = await client.fetchAttachment(url);
      return okResult('loaded', { ok: true, ...att });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_get_agy_options',
  {
    title: 'Get AGY Projects and Models',
    description: 'List configured Antigravity projects, available models, saved preferences, and issue project links.',
    inputSchema: {
      issueKey: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ issueKey = '' } = {}) => {
    try {
      const agyOptions = await getAgyLaunchOptions();
      const projectLinks = store.listProjectLinks();
      const preferences = store.getPreferences();
      const issueConversations = issueKey ? await listIssueConversations(issueKey) : [];
      return okResult('loaded', {
        ok: true,
        agyOptions,
        projectLinks,
        preferences,
        issueConversations,
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_bind_project',
  {
    title: 'Bind Issue to AGY Project',
    description: 'Associate a Jira issue key with an Antigravity project.',
    inputSchema: {
      issueKey: z.string().min(1),
      projectId: z.string().optional().default(''),
    },
    _meta: APP_ONLY_META,
  },
  async ({ issueKey, projectId = '' }) => {
    try {
      const projects = listAgyProjects();
      const proj = projects.find((p) => p.id === projectId);
      const projectLinks = store.setProjectLink(issueKey, {
        projectId,
        projectName: proj?.name || projectId,
        folders: proj?.folders || [],
      });
      return okResult('updated', { ok: true, projectLinks });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_list_issue_conversations',
  {
    title: 'List Conversations Linked to Jira Issue',
    description: 'List Antigravity conversations tagged with a Jira issue key.',
    inputSchema: {
      issueKey: z.string().min(1),
    },
    _meta: APP_ONLY_META,
  },
  async ({ issueKey }) => {
    try {
      const upperKey = issueKey.trim().toUpperCase();
      const issueConversations = await listIssueConversations(upperKey);
      return okResult('loaded', {
        ok: true,
        issueConversations,
        conversationsByIssuePatch: { [upperKey]: issueConversations },
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_locate_conversations',
  {
    title: 'Locate Issue Agent Conversations',
    description: 'Find Antigravity conversations linked to a Jira issue and return clickable conversation:// links.',
    inputSchema: {
      issueKey: z.string().min(1).describe('Jira issue key, e.g. PROJ-123'),
    },
  },
  async ({ issueKey }) => {
    try {
      const upperKey = issueKey.trim().toUpperCase();
      const issueConversations = await listIssueConversations(upperKey);
      if (!issueConversations.length) {
        return okResult(`Jira 单据 ${upperKey} 暂无历史 Agent 对话。`, {
          ok: true,
          issueKey: upperKey,
          issueConversations: [],
        });
      }
      const lines = issueConversations.map((cv) => {
        const st = cv.runState === 'RUN_STATE_RUNNING' ? '运行中' : '空闲';
        const pinTag = cv.pinned ? '📌置顶 · ' : '';
        return `- [${cv.title}](conversation://${cv.id}) （${pinTag}${cv.projectName || '全局会话'} · ${st}）`;
      });
      return okResult(
        `单据 ${upperKey} 已关联 ${issueConversations.length} 个历史 Agent 对话（点击胶囊可直接打开对应窗口）：\n${lines.join('\n')}`,
        { ok: true, issueKey: upperKey, issueConversations }
      );
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_locate_conversation',
  {
    title: 'Pin and Locate Historical Conversation',
    description: 'Pin (and unarchive if needed) an existing Antigravity conversation so it appears at the top of its project list.',
    inputSchema: {
      conversationId: z.string().min(1),
      issueKey: z.string().optional().default(''),
    },
    _meta: APP_ONLY_META,
  },
  async ({ conversationId, issueKey = '' }) => {
    try {
      const conversation = await pinAndInspectConversation(conversationId);
      const upperKey = issueKey.trim().toUpperCase();
      const issueConversations = upperKey ? await listIssueConversations(upperKey) : [];
      return okResult(`已置顶定位会话 ${conversation.title}`, {
        ok: true,
        conversation,
        ...(upperKey
          ? {
              issueConversations,
              conversationsByIssuePatch: { [upperKey]: issueConversations },
            }
          : {}),
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_launch_agent',
  {
    title: 'Launch AGY Agent Conversation for Jira Issue',
    description: 'Create and start a new Antigravity conversation for a Jira issue with chosen project association and model.',
    inputSchema: {
      issueKey: z.string().min(1),
      projectId: z.string().optional().default(''),
      model: z.string().optional().default(''),
      title: z.string().optional().default(''),
      prompt: z.string().optional().default(''),
      saveAssociation: z.boolean().optional().default(true),
      autoCommentSql: z.boolean().optional().default(true),
    },
    _meta: APP_ONLY_META,
  },
  async ({ issueKey, projectId = '', model = '', title = '', prompt = '', saveAssociation = true, autoCommentSql = true }) => {
    try {
      const upperKey = issueKey.trim().toUpperCase();
      const projects = listAgyProjects();
      const proj = projects.find((p) => p.id === projectId);
      let projectLinks = store.listProjectLinks();

      if (saveAssociation && projectId) {
        projectLinks = store.setProjectLink(upperKey, {
          projectId,
          projectName: proj?.name || projectId,
          folders: proj?.folders || [],
        });
      }
      const preferences = store.savePreferences({
        lastModel: model || '',
        lastProjectId: projectId || '',
        autoCommentSql: Boolean(autoCommentSql),
      });

      const conversation = await createAgyConversation({
        projectId,
        model,
        title: title || `${upperKey}`,
        tags: ['jira', upperKey],
        prompt,
      });

      const issueConversations = await listIssueConversations(upperKey);
      return okResult(`已启动会话 ${conversation.id}`, {
        ok: true,
        conversation,
        projectLinks,
        preferences,
        issueConversations,
        conversationsByIssuePatch: { [upperKey]: issueConversations },
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_check_update',
  {
    title: 'Check Jira Plugin Updates',
    description: 'Check GitHub Releases for a newer version of agy-jira-plugin.',
    inputSchema: {
      force: z.boolean().optional().default(false),
    },
    _meta: APP_ONLY_META,
  },
  async ({ force = false } = {}) => {
    try {
      const updateInfo = await updater.checkForUpdate({ force: Boolean(force) });
      return okResult('checked', { ok: true, updateInfo });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'jira_app_apply_update',
  {
    title: 'Apply Jira Plugin Update',
    description: 'Download and extract the latest GitHub Release bundle into PLUGIN_ROOT.',
    inputSchema: {
      downloadUrl: z.string().optional().default(''),
    },
    _meta: APP_ONLY_META,
  },
  async ({ downloadUrl = '' } = {}) => {
    try {
      const res = await updater.applyUpdate({ downloadUrl });
      return okResult(`已更新至 v${res.updatedVersion}`, res);
    } catch (err) {
      return errResult(err);
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[jira-mcp] fatal error:', err);
  process.exit(1);
});
