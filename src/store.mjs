import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const IS_WINDOWS = process.platform === 'win32';

/**
 * Resolve persistent plugin data directory from CLI args or environment defaults.
 */
export function resolveDataDir(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--data-dir=')) {
      const value = arg.slice('--data-dir='.length).trim();
      if (value && !value.includes('${PLUGIN_DATA}')) {
        return path.resolve(value);
      }
    } else if (arg === '--data-dir' && argv[i + 1]) {
      const value = argv[i + 1].trim();
      if (value && !value.includes('${PLUGIN_DATA}')) {
        return path.resolve(value);
      }
    }
  }
  return path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'jira');
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) {
      return fallback;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) {
      return fallback;
    }
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

/**
 * Protect sensitive strings with Windows DPAPI (CurrentUser) so secrets are not stored in plaintext.
 * Passes plaintext via stdin to avoid exposing secrets in process command-line arguments.
 */
function protectSecret(plainText) {
  if (!plainText) {
    return '';
  }
  if (!IS_WINDOWS) {
    return `plain:${Buffer.from(plainText, 'utf8').toString('base64')}`;
  }
  const b64Input = Buffer.from(plainText, 'utf8').toString('base64');
  const script = [
    'Add-Type -AssemblyName System.Security',
    '$in = [Console]::In.ReadToEnd().Trim()',
    '$bytes = [Convert]::FromBase64String($in)',
    '$enc = [System.Security.Cryptography.ProtectedData]::Protect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Out.Write([Convert]::ToBase64String($enc))',
  ].join('; ');
  const out = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { input: b64Input, encoding: 'utf8', windowsHide: true, timeout: 10000 }
  );
  return `dpapi:${out.trim()}`;
}

function unprotectSecret(encoded) {
  if (!encoded) {
    return '';
  }
  if (encoded.startsWith('plain:')) {
    return Buffer.from(encoded.slice('plain:'.length), 'base64').toString('utf8');
  }
  if (!encoded.startsWith('dpapi:')) {
    return encoded;
  }
  if (!IS_WINDOWS) {
    throw new Error('Cannot decrypt Windows DPAPI secret on non-Windows host');
  }
  const cipherB64 = encoded.slice('dpapi:'.length);
  const script = [
    'Add-Type -AssemblyName System.Security',
    '$in = [Console]::In.ReadToEnd().Trim()',
    '$bytes = [Convert]::FromBase64String($in)',
    '$dec = [System.Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Out.Write([Convert]::ToBase64String($dec))',
  ].join('; ');
  const out = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { input: cipherB64, encoding: 'utf8', windowsHide: true, timeout: 10000 }
  );
  return Buffer.from(out.trim(), 'base64').toString('utf8');
}

export class PluginStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.configPath = path.join(dataDir, 'config.json');
    this.linksPath = path.join(dataDir, 'workspace-links.json');
    this.projectLinksPath = path.join(dataDir, 'project-links.json');
    this.prefsPath = path.join(dataDir, 'preferences.json');
    this.secretCache = new Map();
    ensureDir(this.dataDir);
  }

  getPreferences() {
    return readJsonFile(this.prefsPath, { lastModel: '', lastProjectId: '', autoCommentSql: true });
  }

  savePreferences(patch = {}) {
    const cur = this.getPreferences();
    const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    writeJsonAtomic(this.prefsPath, next);
    return next;
  }

  listProjectLinks(issueKey = null) {
    const data = readJsonFile(this.projectLinksPath, { links: {} });
    const map = data?.links && typeof data.links === 'object' ? data.links : {};
    if (!issueKey) {
      return map;
    }
    const upper = String(issueKey).trim().toUpperCase();
    return map[upper] || null;
  }

  setProjectLink(issueKey, { projectId, projectName = '', folders = [] }) {
    const upper = String(issueKey || '').trim().toUpperCase();
    if (!upper) {
      throw new Error('issueKey 不能为空');
    }
    const data = readJsonFile(this.projectLinksPath, { links: {} });
    const map = data?.links && typeof data.links === 'object' ? data.links : {};
    if (!projectId || projectId === 'outside-of-project') {
      delete map[upper];
    } else {
      map[upper] = {
        issueKey: upper,
        projectId,
        projectName: projectName || projectId,
        folders: Array.isArray(folders) ? folders : [],
        updatedAt: new Date().toISOString(),
      };
    }
    writeJsonAtomic(this.projectLinksPath, { links: map });
    return map;
  }

  getRawConfig() {
    const cfg = readJsonFile(this.configPath, { activeSiteId: null, sites: [] });
    if (!Array.isArray(cfg.sites)) {
      cfg.sites = [];
    }
    return cfg;
  }

  getPublicConfig() {
    const cfg = this.getRawConfig();
    const sites = cfg.sites.map((site) => ({
      id: site.id,
      name: site.name || site.siteUrl,
      siteUrl: site.siteUrl,
      authType: site.authType,
      username: site.username || '',
      hasSecret: Boolean(site.encryptedSecret),
      viewer: site.viewer || null,
      updatedAt: site.updatedAt || null,
    }));
    const activeSite = sites.find((s) => s.id === cfg.activeSiteId) || sites[0] || null;
    return {
      activeSiteId: activeSite ? activeSite.id : null,
      activeSite,
      sites,
    };
  }

  getActiveSiteWithSecret() {
    const cfg = this.getRawConfig();
    const site = cfg.sites.find((s) => s.id === cfg.activeSiteId) || cfg.sites[0];
    if (!site) {
      return null;
    }
    let secret = this.secretCache.get(site.id);
    if (secret === undefined) {
      secret = unprotectSecret(site.encryptedSecret || '');
      this.secretCache.set(site.id, secret);
    }
    return {
      ...site,
      secret,
    };
  }

  saveSite({ id, name, siteUrl, authType, username, secret, viewer }) {
    const cfg = this.getRawConfig();
    const normalizedUrl = String(siteUrl || '').trim().replace(/\/+$/, '');
    const normalizedAuth = authType === 'pat' ? 'pat' : 'basic';
    const existingIndex = id
      ? cfg.sites.findIndex((s) => s.id === id)
      : cfg.sites.findIndex((s) => s.siteUrl === normalizedUrl);

    const existing = existingIndex >= 0 ? cfg.sites[existingIndex] : null;
    const siteId = existing ? existing.id : crypto.randomUUID();
    const nextSecretPlain = secret && String(secret).length > 0
      ? String(secret)
      : (existing ? this.secretCache.get(existing.id) ?? unprotectSecret(existing.encryptedSecret) : '');

    if (!nextSecretPlain) {
      throw new Error(normalizedAuth === 'pat' ? '个人访问令牌 (PAT) 不能为空' : '密码不能为空');
    }

    const encryptedSecret = secret && String(secret).length > 0
      ? protectSecret(nextSecretPlain)
      : existing.encryptedSecret;

    this.secretCache.set(siteId, nextSecretPlain);

    const entry = {
      id: siteId,
      name: String(name || viewer?.displayName || normalizedUrl).trim(),
      siteUrl: normalizedUrl,
      authType: normalizedAuth,
      username: normalizedAuth === 'basic'
        ? String(username || viewer?.name || existing?.username || '').trim()
        : String(viewer?.name || username || '').trim(),
      encryptedSecret,
      viewer: viewer || existing?.viewer || null,
      updatedAt: new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      cfg.sites[existingIndex] = entry;
    } else {
      cfg.sites.push(entry);
    }
    cfg.activeSiteId = siteId;
    writeJsonAtomic(this.configPath, cfg);
    return this.getPublicConfig();
  }

  selectSite(siteId) {
    const cfg = this.getRawConfig();
    const found = cfg.sites.find((s) => s.id === siteId);
    if (!found) {
      throw new Error(`未找到站点配置: ${siteId}`);
    }
    cfg.activeSiteId = siteId;
    writeJsonAtomic(this.configPath, cfg);
    return this.getPublicConfig();
  }

  removeSite(siteId) {
    const cfg = this.getRawConfig();
    const targetId = siteId || cfg.activeSiteId;
    cfg.sites = cfg.sites.filter((s) => s.id !== targetId);
    this.secretCache.delete(targetId);
    if (cfg.activeSiteId === targetId) {
      cfg.activeSiteId = cfg.sites[0] ? cfg.sites[0].id : null;
    }
    writeJsonAtomic(this.configPath, cfg);
    return this.getPublicConfig();
  }

  listWorkspaceLinks(issueKey = null) {
    const data = readJsonFile(this.linksPath, { links: [] });
    const links = Array.isArray(data.links) ? data.links : [];
    if (!issueKey) {
      return links;
    }
    const upper = String(issueKey).trim().toUpperCase();
    return links.filter((item) => item.issueKey === upper);
  }

  addWorkspaceLink({ issueKey, workspacePath, branch = '', note = '' }) {
    const upperKey = String(issueKey || '').trim().toUpperCase();
    const cleanPath = String(workspacePath || '').trim();
    if (!upperKey) {
      throw new Error('issueKey 不能为空');
    }
    if (!cleanPath) {
      throw new Error('workspacePath 不能为空');
    }
    const data = readJsonFile(this.linksPath, { links: [] });
    const links = Array.isArray(data.links) ? data.links : [];
    const normalizedPath = cleanPath.replace(/\\/g, '/');
    const idx = links.findIndex(
      (item) => item.issueKey === upperKey && item.workspacePath.toLowerCase() === normalizedPath.toLowerCase()
    );
    const record = {
      id: idx >= 0 ? links[idx].id : crypto.randomUUID(),
      issueKey: upperKey,
      workspacePath: normalizedPath,
      branch: String(branch || '').trim(),
      note: String(note || '').trim(),
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) {
      links[idx] = record;
    } else {
      links.unshift(record);
    }
    writeJsonAtomic(this.linksPath, { links });
    return links;
  }

  removeWorkspaceLink({ id, issueKey, workspacePath }) {
    const data = readJsonFile(this.linksPath, { links: [] });
    const links = Array.isArray(data.links) ? data.links : [];
    const upperKey = issueKey ? String(issueKey).trim().toUpperCase() : '';
    const normPath = workspacePath ? String(workspacePath).trim().replace(/\\/g, '/').toLowerCase() : '';
    const next = links.filter((item) => {
      if (id && item.id === id) {
        return false;
      }
      if (upperKey && normPath && item.issueKey === upperKey && item.workspacePath.toLowerCase() === normPath) {
        return false;
      }
      if (upperKey && !normPath && !id && item.issueKey === upperKey) {
        return false;
      }
      return true;
    });
    writeJsonAtomic(this.linksPath, { links: next });
    return next;
  }
}
