import http from 'node:http';
import https from 'node:https';

const NOISY_CUSTOM_FIELD_NAMES = new Set([
  '开发',
  'development',
  '等级',
  'rank',
  'smart checklist',
  'checklists',
  'smart checklist progress',
  'milestone (wbsgantt)',
  'units (wbsgantt)',
  'manually scheduled (wbsgantt)',
]);

/**
 * Parse Jira Software greenhopper Sprint string representation into structured fields.
 */
function parseSprintValue(raw) {
  if (!raw) {
    return null;
  }
  const items = Array.isArray(raw) ? raw : [raw];
  const parsed = items
    .map((entry) => {
      if (typeof entry === 'object' && entry !== null) {
        return {
          id: entry.id ?? null,
          name: entry.name || '',
          state: entry.state || '',
          rapidViewId: entry.originBoardId ?? entry.rapidViewId ?? null,
        };
      }
      const text = String(entry);
      const nameMatch = text.match(/name=([^,\]]+)/);
      const stateMatch = text.match(/state=([^,\]]+)/);
      const boardMatch = text.match(/rapidViewId=([^,\]]+)/);
      const idMatch = text.match(/id=([^,\]]+)/);
      return {
        id: idMatch ? idMatch[1] : null,
        name: nameMatch ? nameMatch[1] : text,
        state: stateMatch ? stateMatch[1] : '',
        rapidViewId: boardMatch ? boardMatch[1] : null,
      };
    })
    .filter((s) => s.name);
  if (parsed.length === 0) {
    return null;
  }
  const active = parsed.find((s) => s.state === 'ACTIVE');
  return active || parsed[parsed.length - 1];
}

/**
 * Parse Smart Checklist raw string or Checklists markdown into structured items.
 */
function parseSmartChecklist(smartRaw, markdownRaw, progressRaw) {
  const items = [];
  if (typeof smartRaw === 'string' && smartRaw.includes('_items=[')) {
    const itemRegex = /Item\([^)]*?value=([^,]+),\s*rank=\d+,\s*status=Status\([^)]*?statusState=([A-Z_]+),\s*name=([^,]+)/g;
    let m;
    while ((m = itemRegex.exec(smartRaw)) !== null) {
      items.push({
        text: m[1].trim(),
        state: m[2].trim(),
        statusName: m[3].trim(),
        done: m[2].trim() === 'CHECKED' || m[2].trim() === 'DONE',
      });
    }
  }
  if (items.length === 0 && typeof markdownRaw === 'string' && markdownRaw.trim()) {
    for (const line of markdownRaw.split(/\r?\n/)) {
      const clean = line.trim();
      if (!clean) continue;
      const checkedMatch = clean.match(/^-\s*\[([xX ])\]\s*(.+)$/);
      if (checkedMatch) {
        const done = checkedMatch[1].toLowerCase() === 'x';
        items.push({
          text: checkedMatch[2].trim(),
          state: done ? 'CHECKED' : 'UNCHECKED',
          statusName: done ? 'DONE' : 'TO DO',
          done,
        });
      } else if (clean.startsWith('- ')) {
        items.push({
          text: clean.slice(2).trim(),
          state: 'UNCHECKED',
          statusName: 'TO DO',
          done: false,
        });
      }
    }
  }
  if (items.length === 0) {
    return null;
  }
  const doneCount = items.filter((i) => i.done).length;
  return {
    progress: typeof progressRaw === 'string' && progressRaw.trim() ? progressRaw.trim() : `${doneCount}/${items.length}`,
    doneCount,
    totalCount: items.length,
    items,
  };
}

function summarizeUser(user) {
  if (!user) {
    return null;
  }
  return {
    accountId: user.name || user.key || user.accountId || '',
    displayName: user.displayName || user.name || '',
    email: user.emailAddress || '',
    avatarUrl: user.avatarUrls?.['24x24'] || user.avatarUrls?.['48x48'] || '',
  };
}

function formatCustomFieldValue(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return null;
    }
    const mapped = value
      .map((item) => formatCustomFieldValue(item))
      .filter((v) => v !== null && v !== '');
    return mapped.length > 0 ? mapped.join(', ') : null;
  }
  if (typeof value === 'object') {
    if (typeof value.value === 'string' || typeof value.value === 'number') {
      return String(value.value);
    }
    if (value.displayName) {
      return value.name ? `${value.displayName} (${value.name})` : value.displayName;
    }
    if (value.name) {
      return String(value.name);
    }
    if (value.key) {
      return String(value.key);
    }
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Normalize a Jira REST API v2 issue object into a consistent structure for both Agent and UI.
 */
export function normalizeIssue(raw, namesMap = {}, siteUrl = '', includeFullDetails = false) {
  const fields = raw?.fields || {};
  let sprintObj = null;
  let storyPoints = null;
  let smartRaw = null;
  let checklistsMd = null;
  let checklistProgress = null;
  const customFields = [];

  for (const [fieldKey, value] of Object.entries(fields)) {
    if (!fieldKey.startsWith('customfield_')) {
      continue;
    }
    const label = namesMap[fieldKey] || fieldKey;
    const lowerLabel = String(label).trim().toLowerCase();

    if (lowerLabel === 'sprint' || String(value).includes('greenhopper.service.sprint.Sprint')) {
      sprintObj = parseSprintValue(value) || sprintObj;
      continue;
    }
    if (lowerLabel === 'story points' || lowerLabel === 'story point' || lowerLabel === '故事点') {
      if (value !== null && value !== undefined && value !== '') {
        storyPoints = Number(value);
      }
      continue;
    }
    if (lowerLabel === 'smart checklist') {
      smartRaw = value;
      continue;
    }
    if (lowerLabel === 'checklists') {
      checklistsMd = value;
      continue;
    }
    if (lowerLabel === 'smart checklist progress') {
      checklistProgress = value;
      continue;
    }
    if (NOISY_CUSTOM_FIELD_NAMES.has(lowerLabel)) {
      continue;
    }
    if (includeFullDetails) {
      const formatted = formatCustomFieldValue(value);
      if (formatted !== null) {
        if (formatted.includes('com.atlassian.jira.plugin.devstatus')) {
          continue;
        }
        customFields.push({ id: fieldKey, name: label, value: formatted });
      }
    }
  }

  const base = {
    id: raw.id,
    key: raw.key,
    url: siteUrl ? `${siteUrl.replace(/\/+$/, '')}/browse/${raw.key}` : '',
    title: fields.summary || '',
    project: fields.project
      ? {
          id: fields.project.id,
          key: fields.project.key,
          name: fields.project.name,
        }
      : null,
    issueType: fields.issuetype
      ? {
          id: fields.issuetype.id,
          name: fields.issuetype.name,
          subtask: Boolean(fields.issuetype.subtask),
        }
      : null,
    status: fields.status
      ? {
          id: fields.status.id,
          name: fields.status.name,
          categoryKey: fields.status.statusCategory?.key || '',
          categoryName: fields.status.statusCategory?.name || '',
        }
      : null,
    resolution: fields.resolution ? fields.resolution.name : null,
    priority: fields.priority ? { id: fields.priority.id, name: fields.priority.name } : null,
    labels: Array.isArray(fields.labels) ? fields.labels : [],
    assignee: summarizeUser(fields.assignee),
    reporter: summarizeUser(fields.reporter),
    parent: fields.parent
      ? {
          key: fields.parent.key,
          title: fields.parent.fields?.summary || '',
          issueTypeName: fields.parent.fields?.issuetype?.name || '',
          statusName: fields.parent.fields?.status?.name || '',
        }
      : null,
    sprint: sprintObj ? sprintObj.name : null,
    sprintInfo: sprintObj,
    storyPoints,
    createdAt: fields.created || null,
    updatedAt: fields.updated || null,
    hasDescription: Boolean(fields.description && String(fields.description).trim()),
    subtaskCount: Array.isArray(fields.subtasks) ? fields.subtasks.length : 0,
    attachmentCount: Array.isArray(fields.attachment) ? fields.attachment.length : 0,
    commentCount: fields.comment?.total ?? (Array.isArray(fields.comment?.comments) ? fields.comment.comments.length : 0),
  };

  if (!includeFullDetails) {
    return base;
  }

  const checklist = parseSmartChecklist(smartRaw, checklistsMd, checklistProgress);

  return {
    ...base,
    description: fields.description || '',
    components: Array.isArray(fields.components) ? fields.components.map((c) => c.name) : [],
    fixVersions: Array.isArray(fields.fixVersions) ? fields.fixVersions.map((v) => v.name) : [],
    checklist,
    customFields,
    subtasks: Array.isArray(fields.subtasks)
      ? fields.subtasks.map((st) => ({
          key: st.key,
          title: st.fields?.summary || '',
          status: st.fields?.status?.name || '',
          statusCategory: st.fields?.status?.statusCategory?.key || '',
          issueType: st.fields?.issuetype?.name || '',
          assignee: summarizeUser(st.fields?.assignee),
          url: siteUrl ? `${siteUrl.replace(/\/+$/, '')}/browse/${st.key}` : '',
        }))
      : [],
    issueLinks: Array.isArray(fields.issuelinks)
      ? fields.issuelinks.map((link) => {
          const target = link.outwardIssue || link.inwardIssue;
          const relation = link.outwardIssue ? link.type?.outward : link.type?.inward;
          return {
            relation: relation || link.type?.name || '',
            key: target?.key || '',
            title: target?.fields?.summary || '',
            status: target?.fields?.status?.name || '',
          };
        })
      : [],
    attachments: Array.isArray(fields.attachment)
      ? fields.attachment.map((att) => ({
          id: att.id,
          filename: att.filename,
          size: att.size,
          mimeType: att.mimeType,
          created: att.created,
          author: att.author?.displayName || att.author?.name || '',
          url: att.content || '',
        }))
      : [],
    comments: Array.isArray(fields.comment?.comments)
      ? fields.comment.comments.map((c) => ({
          id: c.id,
          body: c.body || '',
          createdAt: c.created,
          updatedAt: c.updated,
          author: summarizeUser(c.author),
        }))
      : [],
  };
}

function sendHttpRequest(urlString, { method = 'GET', headers = {}, body = null, timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const targetUrl = new URL(urlString);
    const transport = targetUrl.protocol === 'https:' ? https : http;
    const req = transport.request(
      targetUrl,
      {
        method,
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            buffer,
            text: buffer.toString('utf8'),
          });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error(`请求 Jira 超时 (${timeoutMs}ms): ${targetUrl.pathname}`));
    });
    req.on('error', (err) => reject(err));
    if (body !== null && body !== undefined) {
      req.write(body);
    }
    req.end();
  });
}

/**
 * Jira Server / Data Center REST client supporting both PAT (Bearer) and Username+Password (Session Cookie / Basic Auth).
 */
export class JiraClient {
  constructor({ siteUrl, authType = 'basic', username = '', secret = '' }) {
    this.siteUrl = String(siteUrl || '').trim().replace(/\/+$/, '');
    this.authType = authType === 'pat' ? 'pat' : 'basic';
    this.username = String(username || '').trim();
    this.secret = String(secret || '');
    this.sessionCookie = null;
    this.fieldNamesCache = null;
  }

  async loginSession() {
    if (this.authType !== 'basic') {
      return false;
    }
    const res = await sendHttpRequest(`${this.siteUrl}/rest/auth/1/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        username: this.username,
        password: this.secret,
      }),
    });
    if (res.status >= 200 && res.status < 300) {
      const setCookies = res.headers['set-cookie'];
      if (Array.isArray(setCookies) && setCookies.length > 0) {
        this.sessionCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
        return true;
      }
    }
    const loginReason = String(
      res.headers['x-seraph-loginreason'] || res.headers['x-authentication-denied-reason'] || ''
    ).toUpperCase();
    if (loginReason.includes('AUTHENTICATION_DENIED') || loginReason.includes('CAPTCHA')) {
      throw new Error('Jira 账号密码登录触发了验证码校验（CAPTCHA），请先在浏览器登录一次 Jira 解锁，或改用个人访问令牌 (PAT)');
    }
    return false;
  }

  buildAuthHeaders(forceBasic = false) {
    if (this.authType === 'pat') {
      return { Authorization: `Bearer ${this.secret}` };
    }
    if (!forceBasic && this.sessionCookie) {
      return { Cookie: this.sessionCookie };
    }
    const token = Buffer.from(`${this.username}:${this.secret}`, 'utf8').toString('base64');
    return { Authorization: `Basic ${token}` };
  }

  async requestRaw(urlString, { method = 'GET', headers = {}, body = null } = {}) {
    if (this.authType === 'basic' && !this.sessionCookie) {
      try {
        await this.loginSession();
      } catch (err) {
        if (err instanceof Error && err.message.includes('CAPTCHA')) {
          throw err;
        }
        // Fallback to Basic Auth header if session endpoint fails
      }
    }
    let res = await sendHttpRequest(urlString, {
      method,
      headers: { ...headers, ...this.buildAuthHeaders(false) },
      body,
    });
    if (res.status === 401 && this.authType === 'basic') {
      this.sessionCookie = null;
      const loggedIn = await this.loginSession();
      res = await sendHttpRequest(urlString, {
        method,
        headers: { ...headers, ...this.buildAuthHeaders(!loggedIn) },
        body,
      });
    }
    return res;
  }

  async request(apiPath, { method = 'GET', query = null, body = null } = {}) {
    if (!this.siteUrl) {
      throw new Error('未配置 Jira 站点地址');
    }
    const url = new URL(`${this.siteUrl}${apiPath.startsWith('/') ? '' : '/'}${apiPath}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== '') {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const payload = body !== null && body !== undefined ? JSON.stringify(body) : null;
    const baseHeaders = {
      Accept: 'application/json',
      'X-Atlassian-Token': 'no-check',
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    };

    const res = await this.requestRaw(url.toString(), { method, headers: baseHeaders, body: payload });

    let json = null;
    if (res.text) {
      try {
        json = JSON.parse(res.text);
      } catch {
        json = null;
      }
    }

    if (res.status < 200 || res.status >= 300) {
      const loginReason = String(
        res.headers?.['x-seraph-loginreason'] || res.headers?.['x-authentication-denied-reason'] || ''
      ).toUpperCase();
      if (loginReason.includes('AUTHENTICATION_DENIED') || loginReason.includes('CAPTCHA')) {
        throw new Error('Jira 登录触发了验证码校验（CAPTCHA），请先在浏览器登录一次 Jira 解锁，或改用个人访问令牌 (PAT)');
      }
      const errMsgs = [];
      if (json?.errorMessages?.length) {
        errMsgs.push(...json.errorMessages);
      }
      if (json?.errors && typeof json.errors === 'object') {
        for (const [k, v] of Object.entries(json.errors)) {
          errMsgs.push(`${k}: ${v}`);
        }
      }
      if (errMsgs.length === 0 && res.text) {
        const plain = res.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        errMsgs.push(plain.slice(0, 260));
      }
      const detail = errMsgs.join('; ') || `HTTP ${res.status}`;
      if (res.status === 401) {
        throw new Error(`Jira 认证失败 (401): 请检查账号密码或个人访问令牌 (PAT)。详情: ${detail}`);
      }
      if (res.status === 403) {
        throw new Error(`Jira 权限不足或被拦截 (403): ${detail}`);
      }
      throw new Error(`Jira 请求失败 (${res.status}): ${detail}`);
    }

    return json;
  }

  async fetchAttachment(attachmentUrl, maxBytes = 1536 * 1024) {
    const siteOrigin = new URL(this.siteUrl).origin;
    const target = new URL(attachmentUrl, this.siteUrl);
    if (target.origin !== siteOrigin) {
      throw new Error('禁止读取非当前 Jira 站点的附件地址');
    }
    const res = await this.requestRaw(target.toString(), { method: 'GET' });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`拉取附件失败 (HTTP ${res.status})`);
    }
    if (res.buffer.length > maxBytes) {
      throw new Error(`附件体积过大 (${Math.round(res.buffer.length / 1024)} KB)，超过预览上限`);
    }
    const contentType = String(res.headers['content-type'] || 'application/octet-stream').split(';')[0].trim();
    return {
      contentType,
      size: res.buffer.length,
      base64: res.buffer.toString('base64'),
      text: contentType.startsWith('text/') || contentType.includes('json') || contentType.includes('markdown')
        ? res.buffer.toString('utf8')
        : null,
    };
  }

  async getFieldNamesMap() {
    if (this.fieldNamesCache) {
      return this.fieldNamesCache;
    }
    const fields = await this.request('/rest/api/2/field');
    const map = {};
    if (Array.isArray(fields)) {
      for (const f of fields) {
        if (f?.id && f?.name) {
          map[f.id] = f.name;
        }
      }
    }
    this.fieldNamesCache = map;
    return map;
  }

  async getMyself() {
    const me = await this.request('/rest/api/2/myself');
    return summarizeUser(me);
  }

  async searchJql(jql, { limit = 50, startAt = 0, fields = null } = {}) {
    const namesMap = await this.getFieldNamesMap().catch(() => ({}));
    const defaultFields = [
      'summary',
      'status',
      'issuetype',
      'priority',
      'assignee',
      'reporter',
      'project',
      'labels',
      'parent',
      'subtasks',
      'attachment',
      'resolution',
      'created',
      'updated',
      'comment',
      'description',
    ];
    for (const [id, name] of Object.entries(namesMap)) {
      const lower = name.trim().toLowerCase();
      if (lower === 'sprint' || lower === 'story points' || lower === 'story point' || lower === '故事点') {
        defaultFields.push(id);
      }
    }

    const res = await this.request('/rest/api/2/search', {
      method: 'POST',
      body: {
        jql,
        startAt,
        maxResults: Math.min(Math.max(Number(limit) || 50, 1), 100),
        fields: fields || defaultFields,
      },
    });
    const issues = Array.isArray(res?.issues)
      ? res.issues.map((raw) => normalizeIssue(raw, namesMap, this.siteUrl, false))
      : [];
    return {
      total: res?.total ?? issues.length,
      startAt: res?.startAt ?? startAt,
      maxResults: res?.maxResults ?? limit,
      issues,
    };
  }

  async getIssue(issueKey) {
    const key = String(issueKey || '').trim().toUpperCase();
    if (!key) {
      throw new Error('issueKey 不能为空');
    }
    const raw = await this.request(`/rest/api/2/issue/${encodeURIComponent(key)}`, {
      query: { expand: 'names' },
    });
    const namesMap = raw?.names || (await this.getFieldNamesMap().catch(() => ({})));
    return normalizeIssue(raw, namesMap, this.siteUrl, true);
  }

  async getComments(issueKey) {
    const key = String(issueKey || '').trim().toUpperCase();
    const res = await this.request(`/rest/api/2/issue/${encodeURIComponent(key)}/comment`);
    return Array.isArray(res?.comments)
      ? res.comments.map((c) => ({
          id: c.id,
          body: c.body || '',
          createdAt: c.created,
          updatedAt: c.updated,
          author: summarizeUser(c.author),
        }))
      : [];
  }

  async addComment(issueKey, body) {
    const key = String(issueKey || '').trim().toUpperCase();
    if (!body || !String(body).trim()) {
      throw new Error('评论内容不能为空');
    }
    const res = await this.request(`/rest/api/2/issue/${encodeURIComponent(key)}/comment`, {
      method: 'POST',
      body: { body: String(body) },
    });
    return {
      id: res.id,
      body: res.body || '',
      createdAt: res.created,
      author: summarizeUser(res.author),
    };
  }

  async listTransitions(issueKey) {
    const key = String(issueKey || '').trim().toUpperCase();
    const res = await this.request(`/rest/api/2/issue/${encodeURIComponent(key)}/transitions`);
    return Array.isArray(res?.transitions)
      ? res.transitions.map((t) => ({
          id: t.id,
          name: t.name,
          toStatus: t.to?.name || t.name,
          toCategory: t.to?.statusCategory?.key || '',
        }))
      : [];
  }

  async transitionIssue(issueKey, { transitionId, targetStatusName, comment }) {
    const key = String(issueKey || '').trim().toUpperCase();
    let resolvedId = transitionId ? String(transitionId).trim() : '';
    const available = await this.listTransitions(key);
    if (!resolvedId && targetStatusName) {
      const target = String(targetStatusName).trim().toLowerCase();
      const match = available.find(
        (t) => t.name.toLowerCase() === target || t.toStatus.toLowerCase() === target
      );
      if (!match) {
        const names = available.map((t) => `${t.name} (-> ${t.toStatus})`).join(', ');
        throw new Error(`未找到目标状态 "${targetStatusName}"，当前可用流转: ${names}`);
      }
      resolvedId = match.id;
    }
    if (!resolvedId) {
      throw new Error('必须提供 transitionId 或 targetStatusName');
    }
    const body = { transition: { id: resolvedId } };
    if (comment && String(comment).trim()) {
      body.update = {
        comment: [{ add: { body: String(comment).trim() } }],
      };
    }
    await this.request(`/rest/api/2/issue/${encodeURIComponent(key)}/transitions`, {
      method: 'POST',
      body,
    });
    return this.getIssue(key);
  }

  async searchUsers({ query = '', issueKey = '', projectKey = '' }) {
    if (issueKey || projectKey) {
      const users = await this.request('/rest/api/2/user/assignable/search', {
        query: {
          issueKey: issueKey || undefined,
          project: projectKey || undefined,
          username: query || undefined,
          maxResults: 25,
        },
      });
      return Array.isArray(users) ? users.map(summarizeUser) : [];
    }
    const users = await this.request('/rest/api/2/user/search', {
      query: { username: query || '.', maxResults: 25 },
    });
    return Array.isArray(users) ? users.map(summarizeUser) : [];
  }

  async assignIssue(issueKey, username) {
    const key = String(issueKey || '').trim().toUpperCase();
    await this.request(`/rest/api/2/issue/${encodeURIComponent(key)}/assignee`, {
      method: 'PUT',
      body: { name: username ? String(username).trim() : null },
    });
    return this.getIssue(key);
  }

  async updateIssue(issueKey, { summary, description, priority, labels }) {
    const key = String(issueKey || '').trim().toUpperCase();
    const fields = {};
    if (summary !== undefined) {
      fields.summary = summary;
    }
    if (description !== undefined) {
      fields.description = description;
    }
    if (priority !== undefined) {
      fields.priority = typeof priority === 'string' ? { name: priority } : priority;
    }
    if (labels !== undefined) {
      fields.labels = labels;
    }
    if (Object.keys(fields).length === 0) {
      throw new Error('未提供要更新的字段');
    }
    await this.request(`/rest/api/2/issue/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: { fields },
    });
    return this.getIssue(key);
  }

  async listProjects() {
    const projects = await this.request('/rest/api/2/project');
    return Array.isArray(projects)
      ? projects.map((p) => ({ id: p.id, key: p.key, name: p.name }))
      : [];
  }

  async getProjectIssueTypes(projectKey) {
    const meta = await this.request('/rest/api/2/issue/createmeta', {
      query: { projectKeys: projectKey },
    });
    const proj = meta?.projects?.[0];
    if (!proj) {
      return [];
    }
    return (proj.issuetypes || []).map((t) => ({
      id: t.id,
      name: t.name,
      subtask: Boolean(t.subtask),
    }));
  }

  async createIssue({ projectKey, issueType, summary, description = '', assignee = '', priority = '', labels = [], parentKey = '' }) {
    const fields = {
      project: { key: String(projectKey).trim().toUpperCase() },
      issuetype: { name: String(issueType || '故事').trim() },
      summary: String(summary).trim(),
    };
    if (description) {
      fields.description = String(description);
    }
    if (assignee) {
      fields.assignee = { name: String(assignee).trim() };
    }
    if (priority) {
      fields.priority = { name: String(priority).trim() };
    }
    if (Array.isArray(labels) && labels.length > 0) {
      fields.labels = labels;
    }
    if (parentKey) {
      fields.parent = { key: String(parentKey).trim().toUpperCase() };
    }
    const created = await this.request('/rest/api/2/issue', {
      method: 'POST',
      body: { fields },
    });
    return this.getIssue(created.key);
  }

  async listSprints({ projectKey = '', state = 'active,future' } = {}) {
    const boardsRes = await this.request('/rest/agile/1.0/board', {
      query: {
        type: 'scrum',
        projectKeyOrId: projectKey || undefined,
        maxResults: 50,
      },
    });
    const boards = Array.isArray(boardsRes?.values) ? boardsRes.values : [];
    const byId = new Map();
    const batchSize = 8;

    for (let i = 0; i < boards.length; i += batchSize) {
      const batch = boards.slice(i, i + batchSize);
      const settled = await Promise.all(
        batch.map(async (board) => {
          try {
            const spRes = await this.request(`/rest/agile/1.0/board/${board.id}/sprint`, {
              query: { state, maxResults: 30 },
            });
            return { board, values: Array.isArray(spRes?.values) ? spRes.values : [] };
          } catch {
            return { board, values: [] };
          }
        })
      );
      for (const { board, values } of settled) {
        for (const sp of values) {
          if (!sp?.id || byId.has(sp.id)) continue;
          byId.set(sp.id, {
            id: sp.id,
            name: sp.name,
            state: sp.state,
            boardId: board.id,
            boardName: board.name,
            startDate: sp.startDate || null,
            endDate: sp.endDate || null,
          });
        }
      }
    }

    const rankState = (s) => (s === 'active' ? 0 : s === 'future' ? 1 : 2);
    return Array.from(byId.values()).sort((a, b) => {
      const sr = rankState(a.state) - rankState(b.state);
      if (sr !== 0) return sr;
      return Number(b.id) - Number(a.id);
    });
  }
}
