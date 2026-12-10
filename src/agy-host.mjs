import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

function postJson(address, rpcPath, csrfToken, bodyObj = {}, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const [host, portStr] = String(address || '').split(':');
    const port = Number(portStr);
    if (!host || !port) {
      reject(new Error(`无效的 AGY 服务地址: ${address}`));
      return;
    }
    const payload = JSON.stringify(bodyObj);
    const req = http.request(
      {
        hostname: host,
        port,
        path: rpcPath,
        method: 'POST',
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': csrfToken,
          'x-codeium-csrf-token': csrfToken,
          'Content-Length': Buffer.byteLength(payload, 'utf8'),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = text ? JSON.parse(text) : {};
          } catch {
            json = null;
          }
          if ((res.statusCode || 0) < 200 || (res.statusCode || 0) >= 300) {
            reject(new Error(json?.message || `AGY RPC HTTP ${res.statusCode}: ${text.slice(0, 200)}`));
            return;
          }
          resolve(json || {});
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('AGY 本地服务请求超时')));
    req.on('error', (err) => reject(err));
    req.write(payload);
    req.end();
  });
}

function isPidAlive(pid) {
  if (!pid || !Number.isFinite(Number(pid))) {
    return false;
  }
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch {
    return false;
  }
}

function getAntigravityConfigDir() {
  return path.join(os.homedir(), '.gemini', 'config');
}

function getAntigravityDaemonDir() {
  if (process.env.ANTIGRAVITY_APP_DATA_DIR) {
    return path.join(process.env.ANTIGRAVITY_APP_DATA_DIR, 'daemon');
  }
  return path.join(os.homedir(), '.gemini', 'antigravity', 'daemon');
}

/**
 * Resolve live AGY LanguageServer address & CSRF token from env or running daemon hub files.
 */
export async function resolveAgyConnection() {
  const candidates = [];
  if (process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN) {
    candidates.push({
      address: process.env.ANTIGRAVITY_LS_ADDRESS,
      csrfToken: process.env.ANTIGRAVITY_CSRF_TOKEN,
    });
  }

  const daemonDir = getAntigravityDaemonDir();
  if (fs.existsSync(daemonDir)) {
    const files = fs
      .readdirSync(daemonDir)
      .filter((f) => /^hub_\d+\.json$/.test(f))
      .map((f) => {
        const full = path.join(daemonDir, f);
        return { full, mtime: fs.statSync(full).mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);

    for (const item of files) {
      try {
        const hub = JSON.parse(fs.readFileSync(item.full, 'utf8'));
        if (hub?.httpPort && hub?.csrfToken && isPidAlive(hub.pid)) {
          candidates.push({
            address: `127.0.0.1:${hub.httpPort}`,
            csrfToken: hub.csrfToken,
          });
        }
      } catch {
        // ignore malformed hub file
      }
    }
  }

  for (const cand of candidates) {
    try {
      const userStatus = await postJson(
        cand.address,
        '/exa.language_server_pb.LanguageServerService/GetUserStatus',
        cand.csrfToken,
        {}
      );
      return { ...cand, userStatus };
    } catch {
      // try next candidate
    }
  }

  throw new Error('未能连接到运行中的 Antigravity 本地服务，请确认 AGY 正在运行。');
}

function decodeFileUri(uri) {
  if (!uri || typeof uri !== 'string') return '';
  try {
    if (uri.startsWith('file:///')) {
      const decoded = decodeURIComponent(uri.slice('file:///'.length));
      return decoded.replace(/^\/+/, '');
    }
    return decodeURIComponent(uri);
  } catch {
    return uri;
  }
}

/**
 * Load user-configured AGY projects from ~/.gemini/config/projects/*.json.
 */
export function listAgyProjects() {
  const projectsDir = path.join(getAntigravityConfigDir(), 'projects');
  const projects = [];
  if (fs.existsSync(projectsDir)) {
    for (const file of fs.readdirSync(projectsDir)) {
      if (!file.endsWith('.json')) continue;
      try {
        const data = JSON.parse(fs.readFileSync(path.join(projectsDir, file), 'utf8'));
        if (!data?.id || data.sidecar) continue; // skip internal sidecar pseudo-projects
        const resources = Array.isArray(data.projectResources?.resources) ? data.projectResources.resources : [];
        const folders = resources
          .map((r) => decodeFileUri(r?.gitFolder?.folderUri || r?.folder?.folderUri || ''))
          .filter(Boolean);
        projects.push({
          id: data.id,
          name: data.name || data.id,
          folders,
        });
      } catch {
        // ignore invalid project json
      }
    }
  }
  projects.sort((a, b) => {
    if (a.id === 'default-cli-project') return 1;
    if (b.id === 'default-cli-project') return -1;
    return (b.folders.length - a.folders.length) || a.name.localeCompare(b.name, 'zh-CN');
  });
  return projects;
}

/**
 * List available AGY models and projects for the Launch Agent dialog.
 */
export async function getAgyLaunchOptions() {
  const conn = await resolveAgyConnection();
  const configs = conn.userStatus?.userStatus?.cascadeModelConfigData?.clientModelConfigs || [];
  const models = configs
    .filter((m) => !m.disabled && m.modelOrAlias)
    .map((m) => ({
      id: m.modelOrAlias.model || m.modelOrAlias.alias || '',
      label: m.label || m.modelOrAlias.model || '',
      recommended: Boolean(m.isRecommended),
    }))
    .filter((m) => m.id);

  // Also include standard tier aliases as fallback if clientModelConfigs is empty
  if (models.length === 0) {
    models.push(
      { id: 'pro', label: 'Pro (默认高能力模型)', recommended: true },
      { id: 'flash', label: 'Flash (快速模型)', recommended: false },
      { id: 'flash_lite', label: 'Flash Lite (轻量模型)', recommended: false }
    );
  }

  return {
    projects: listAgyProjects(),
    models,
    currentProjectId: process.env.ANTIGRAVITY_PROJECT_ID || '',
  };
}

/**
 * Create a new AGY conversation with optional projectId, model, title, tags, and prompt.
 */
export async function createAgyConversation({ projectId = '', model = '', title = '', tags = [], prompt = '' }) {
  const conn = await resolveAgyConnection();
  const body = {};
  if (projectId && projectId !== 'outside-of-project') {
    body.projectId = projectId;
  }
  if (model) {
    body.model = model;
  }
  if (title) {
    body.title = title;
  }
  if (Array.isArray(tags) && tags.length > 0) {
    body.tags = tags;
  }
  if (prompt && String(prompt).trim()) {
    body.prompt = [{ text: String(prompt) }];
  }
  const res = await postJson(
    conn.address,
    '/product.v1.ConversationService/CreateConversation',
    conn.csrfToken,
    body,
    15000
  );
  return res.conversation || res;
}

function mapConversationSummary(c, projectMap, fallbackTitle = '') {
  const projectId = c?.metadata?.projectId || '';
  const projectName =
    !projectId || projectId === 'outside-of-project'
      ? '全局会话（未关联项目）'
      : projectMap.get(projectId) || projectId;
  return {
    id: c.id,
    title: c.annotations?.title || c.state?.summary || fallbackTitle || c.id,
    projectId,
    projectName,
    runState: c.state?.runState || '',
    pinned: Boolean(c.annotations?.pinned),
    archived: Boolean(c.annotations?.archived),
    updateTime: c.state?.updateTime || c.metadata?.createTime || '',
  };
}

function extractIssueKeysFromConversation(c) {
  const keys = new Set();
  const rawTags = [
    ...(Array.isArray(c?.metadata?.tags) ? c.metadata.tags : []),
    ...(Array.isArray(c?.annotations?.tags) ? c.annotations.tags : []),
  ];
  for (const t of rawTags) {
    const s = String(t || '').trim().toUpperCase();
    if (/^[A-Z][A-Z0-9]+-\d+$/.test(s)) {
      keys.add(s);
    }
  }
  const titleText = `${c?.annotations?.title || ''} ${c?.state?.summary || ''}`;
  const matches = titleText.match(/\b[A-Z][A-Z0-9]+-\d+\b/gi) || [];
  for (const m of matches) {
    keys.add(m.toUpperCase());
  }
  return Array.from(keys);
}

/**
 * List AGY conversations tagged with a given Jira issue key.
 */
export async function listIssueConversations(issueKey) {
  const key = String(issueKey || '').trim().toUpperCase();
  if (!key) return [];
  try {
    const conn = await resolveAgyConnection();
    const projectMap = new Map(listAgyProjects().map((p) => [p.id, p.name]));
    const res = await postJson(
      conn.address,
      '/product.v1.ConversationService/ListConversations',
      conn.csrfToken,
      { pageSize: 30, tags: ['jira', key], includeArchived: false },
      8000
    );
    const list = Array.isArray(res.conversations) ? res.conversations : [];
    return list.map((c) => mapConversationSummary(c, projectMap, key));
  } catch {
    return [];
  }
}

/**
 * Fetch all Jira-tagged AGY conversations grouped by issueKey for fast list/card indicators.
 */
export async function listAllJiraConversationsGrouped() {
  try {
    const conn = await resolveAgyConnection();
    const projectMap = new Map(listAgyProjects().map((p) => [p.id, p.name]));
    const grouped = {};
    let pageToken = '';
    for (let page = 0; page < 2; page += 1) {
      const body = { pageSize: 100, tags: ['jira'], includeArchived: false };
      if (pageToken) body.pageToken = pageToken;
      const res = await postJson(
        conn.address,
        '/product.v1.ConversationService/ListConversations',
        conn.csrfToken,
        body,
        8000
      );
      const list = Array.isArray(res.conversations) ? res.conversations : [];
      for (const c of list) {
        const keys = extractIssueKeysFromConversation(c);
        const summary = mapConversationSummary(c, projectMap, keys[0] || '');
        for (const k of keys) {
          if (!grouped[k]) grouped[k] = [];
          if (!grouped[k].some((x) => x.id === summary.id)) {
            grouped[k].push(summary);
          }
        }
      }
      pageToken = res.nextPageToken || '';
      if (!pageToken || list.length === 0) break;
    }
    return grouped;
  } catch {
    return {};
  }
}

/**
 * Pin (and unarchive if needed) a conversation so it floats to the top of its project list in AGY sidebar.
 */
export async function pinAndInspectConversation(conversationId) {
  const cid = String(conversationId || '').trim();
  if (!cid) {
    throw new Error('conversationId 不能为空');
  }
  const conn = await resolveAgyConnection();
  const projectMap = new Map(listAgyProjects().map((p) => [p.id, p.name]));
  const getRes = await postJson(
    conn.address,
    '/product.v1.ConversationService/GetConversation',
    conn.csrfToken,
    { conversationId: cid },
    8000
  );
  const existing = getRes.conversation || getRes;
  const annotations = { pinned: true };
  if (existing?.annotations?.archived) {
    annotations.archived = false;
  }
  const updRes = await postJson(
    conn.address,
    '/product.v1.ConversationService/UpdateConversation',
    conn.csrfToken,
    { conversationId: cid, annotations },
    8000
  );
  const updated = updRes.conversation || updRes;
  return mapConversationSummary(updated, projectMap);
}
