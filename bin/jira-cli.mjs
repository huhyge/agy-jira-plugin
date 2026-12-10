#!/usr/bin/env node
import { JiraClient } from '../src/jira-client.mjs';
import { PluginStore, resolveDataDir } from '../src/store.mjs';

function parseArgs(argv) {
  const args = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx >= 0) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      args.push(token);
    }
  }
  return { args, flags };
}

async function run() {
  const { args, flags } = parseArgs(process.argv.slice(2));
  const cmd = args[0] || 'status';
  const store = new PluginStore(resolveDataDir());

  if (cmd === 'status') {
    const pub = store.getPublicConfig();
    if (!pub.activeSite) {
      console.log(JSON.stringify({ connected: false, sites: [] }, null, 2));
      return;
    }
    const client = new JiraClient(store.getActiveSiteWithSecret());
    const viewer = await client.getMyself();
    console.log(JSON.stringify({ connected: true, siteUrl: pub.activeSite.siteUrl, viewer }, null, 2));
    return;
  }

  const active = store.getActiveSiteWithSecret();
  if (!active) {
    console.error('未配置 Jira 凭据，请在 Antigravity 的 Jira 面板中完成登录配置。');
    process.exit(1);
  }
  const client = new JiraClient(active);

  if (cmd === 'issue' && args[1]) {
    const data = await client.getIssue(args[1]);
    console.log(JSON.stringify(data, null, 2));
  } else if (cmd === 'search' && args[1]) {
    const data = await client.searchJql(args[1], { limit: Number(flags.limit || 50) });
    console.log(JSON.stringify(data, null, 2));
  } else if (cmd === 'comment' && args[1] && args[2]) {
    const data = await client.addComment(args[1], args[2]);
    console.log(JSON.stringify(data, null, 2));
  } else if (cmd === 'sprints') {
    const data = await client.listSprints({ projectKey: flags.project || '' });
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.log('Usage: node bin/jira-cli.mjs <status|issue <KEY>|search <JQL> [--limit 50]|comment <KEY> <TEXT>|sprints>');
  }
}

run().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
