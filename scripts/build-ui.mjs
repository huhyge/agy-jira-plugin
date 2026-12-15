import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function build() {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'app.ts')],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    minify: true,
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  });

  const bundledJs = result.outputFiles[0].text;
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Jira Workbench</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg-1: var(--color-background-primary, #ffffff);
      --bg-2: var(--color-background-secondary, #f5f7fa);
      --bg-3: var(--color-background-tertiary, #ebeff5);
      --fg-1: var(--color-text-primary, #172b4d);
      --fg-2: var(--color-text-secondary, #5e6c84);
      --fg-3: var(--color-text-tertiary, #7a869a);
      --bd-1: var(--color-border-primary, #dfe1e6);
      --bd-2: var(--color-border-secondary, #c1c7d0);
      --info-bg: var(--color-background-info, #deebff);
      --info-fg: var(--color-text-info, #0052cc);
      --ok-bg: var(--color-background-success, #e3fcef);
      --ok-fg: var(--color-text-success, #006644);
      --warn-bg: var(--color-background-warning, #fffae6);
      --warn-fg: var(--color-text-warning, #974f0c);
      --err-bg: var(--color-background-danger, #ffebe6);
      --err-fg: var(--color-text-danger, #bf2600);
      --accent: #0052cc;
      --accent-hover: #0747a6;
      --radius: 9px;
      --shadow-sm: 0 1px 2px rgba(9, 30, 66, 0.06);
      --shadow-md: 0 6px 20px rgba(9, 30, 66, 0.14);
      --font: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif);
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    [data-theme="dark"] {
      --bg-1: var(--color-background-primary, #161a1d);
      --bg-2: var(--color-background-secondary, #1d2125);
      --bg-3: var(--color-background-tertiary, #282e33);
      --fg-1: var(--color-text-primary, #dee4ea);
      --fg-2: var(--color-text-secondary, #9fadbc);
      --fg-3: var(--color-text-tertiary, #738496);
      --bd-1: var(--color-border-primary, #2c333a);
      --bd-2: var(--color-border-secondary, #38414a);
      --info-bg: var(--color-background-info, #1c2b41);
      --info-fg: var(--color-text-info, #579dff);
      --ok-bg: var(--color-background-success, #163329);
      --ok-fg: var(--color-text-success, #4bce97);
      --warn-bg: var(--color-background-warning, #332e1b);
      --warn-fg: var(--color-text-warning, #f5cd47);
      --err-bg: var(--color-background-danger, #3a201d);
      --err-fg: var(--color-text-danger, #f87168);
      --accent: #579dff;
      --accent-hover: #85b8ff;
      --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.25);
      --shadow-md: 0 10px 28px rgba(0, 0, 0, 0.45);
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg-1);
      color: var(--fg-1);
      font-family: var(--font);
      font-size: 13px;
      line-height: 1.48;
      height: 100%;
    }
    button, input, select, textarea {
      font-family: inherit;
      font-size: 12.5px;
      color: var(--fg-1);
    }
    .shell {
      display: flex;
      flex-direction: column;
      height: 100vh;
      min-height: 460px;
      overflow: hidden;
      position: relative;
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      background: var(--bg-2);
      border-bottom: 1px solid var(--bd-1);
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
      font-size: 14px;
    }
    .brand-badge {
      width: 22px;
      height: 22px;
      border-radius: 5px;
      background: var(--accent);
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 12px;
    }
    .nav-tabs {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .tab-btn {
      border: 1px solid transparent;
      background: transparent;
      color: var(--fg-2);
      padding: 4px 10px;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 500;
    }
    .tab-btn:hover { background: var(--bg-3); color: var(--fg-1); }
    .tab-btn.active {
      background: var(--info-bg);
      color: var(--info-fg);
    }
    .conn-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 11.5px;
      cursor: pointer;
      border: 1px solid var(--bd-1);
      background: var(--bg-1);
      color: var(--fg-2);
    }
    .conn-pill.ok { background: var(--ok-bg); color: var(--ok-fg); border-color: transparent; }
    .conn-pill.err { background: var(--err-bg); color: var(--err-fg); border-color: transparent; }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
    .toolbar {
      display: flex;
      flex-direction: column;
      gap: 7px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--bd-1);
      background: var(--bg-1);
      flex-shrink: 0;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .row-between {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .seg-group {
      display: inline-flex;
      background: var(--bg-2);
      border: 1px solid var(--bd-1);
      border-radius: 7px;
      padding: 2px;
      gap: 2px;
    }
    .seg-btn {
      border: none;
      background: transparent;
      color: var(--fg-2);
      padding: 3px 9px;
      border-radius: 5px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 500;
    }
    .seg-btn:hover { color: var(--fg-1); }
    .seg-btn.active {
      background: var(--bg-1);
      color: var(--info-fg);
      box-shadow: var(--shadow-sm);
    }
    .chip {
      border: 1px solid var(--bd-1);
      background: var(--bg-2);
      color: var(--fg-2);
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
      font-size: 12px;
    }
    .chip:hover { border-color: var(--bd-2); color: var(--fg-1); }
    .chip.active {
      background: var(--info-bg);
      color: var(--info-fg);
      border-color: var(--info-fg);
      font-weight: 500;
    }
    .input {
      background: var(--bg-1);
      border: 1px solid var(--bd-2);
      border-radius: 6px;
      padding: 5px 9px;
      outline: none;
      min-width: 0;
    }
    .input:focus { border-color: var(--accent); }
    .grow { flex: 1 1 160px; }
    .btn {
      border: 1px solid var(--bd-2);
      background: var(--bg-2);
      color: var(--fg-1);
      border-radius: 6px;
      padding: 5px 10px;
      cursor: pointer;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
    .btn:hover:not(:disabled) { background: var(--bg-3); }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn.primary {
      background: var(--accent);
      color: #fff;
      border-color: var(--accent);
    }
    .btn.primary:hover:not(:disabled) { background: var(--accent-hover); }
    .btn.danger {
      background: var(--err-bg);
      color: var(--err-fg);
      border-color: transparent;
    }
    .btn.locate {
      background: var(--ok-bg);
      color: var(--ok-fg);
      border-color: color-mix(in srgb, var(--ok-fg) 35%, transparent);
    }
    .btn.locate:hover:not(:disabled) {
      filter: brightness(0.96);
    }
    .conv-pick-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      background: var(--bg-2);
      border: 1px solid var(--bd-1);
      border-radius: 8px;
      cursor: pointer;
      transition: border-color .14s ease, background .14s ease;
    }
    .conv-pick-row:hover {
      border-color: var(--accent);
      background: var(--bg-3);
    }
    .btn.ghost {
      background: transparent;
      border-color: transparent;
      color: var(--fg-2);
    }
    .btn.ghost:hover:not(:disabled) { background: var(--bg-3); color: var(--fg-1); }
    .btn.sm { padding: 3px 8px; font-size: 11.5px; }
    .btn.xs { padding: 2px 6px; font-size: 11px; }
    .banner {
      padding: 7px 12px;
      font-size: 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-shrink: 0;
    }
    .banner.info { background: var(--info-bg); color: var(--info-fg); }
    .banner.ok { background: var(--ok-bg); color: var(--ok-fg); }
    .banner.err { background: var(--err-bg); color: var(--err-fg); }

    /* Split layout */
    .workspace {
      flex: 1 1 auto;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(270px, 37%) 1fr;
      overflow: hidden;
    }
    @media (max-width: 740px) {
      .workspace { grid-template-columns: 1fr; }
      .workspace.detail-open .list-pane { display: none; }
      .workspace:not(.detail-open) .detail-pane { display: none; }
      .mobile-back { display: inline-flex !important; }
    }
    .mobile-back { display: none; }
    .list-pane {
      border-right: 1px solid var(--bd-1);
      overflow-y: auto;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: var(--bg-2);
    }
    .detail-pane {
      overflow-y: auto;
      padding: 0;
      background: var(--bg-1);
    }
    .scroll-page {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding: 12px 14px;
      background: var(--bg-2);
    }

    /* Card Grid Mode */
    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
      gap: 10px;
      align-items: stretch;
    }
    .rich-card {
      background: var(--bg-1);
      border: 1px solid var(--bd-1);
      border-left: 3px solid var(--accent);
      border-radius: var(--radius);
      padding: 10px 12px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 8px;
      box-shadow: var(--shadow-sm);
      transition: transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
    }
    .rich-card:hover {
      border-color: var(--accent);
      box-shadow: var(--shadow-md);
      transform: translateY(-1px);
    }
    .rich-card.active {
      border-color: var(--accent);
      box-shadow: 0 0 0 1px var(--accent), var(--shadow-sm);
    }
    .rich-card.cat-done { border-left-color: var(--ok-fg); }
    .rich-card.cat-new { border-left-color: var(--fg-3); }
    .rich-card.cat-indeterminate { border-left-color: var(--accent); }
    .rich-card.dragging { opacity: 0.45; }

    /* Kanban Board Mode */
    .board-wrap {
      flex: 1 1 auto;
      min-height: 0;
      overflow-x: auto;
      overflow-y: hidden;
      padding: 10px 12px;
      background: var(--bg-2);
      display: flex;
      gap: 10px;
      align-items: stretch;
    }
    .board-col {
      flex: 0 0 282px;
      max-width: 310px;
      display: flex;
      flex-direction: column;
      background: var(--bg-3);
      border: 1px solid var(--bd-1);
      border-radius: var(--radius);
      min-height: 0;
      transition: border-color 0.15s, background 0.15s;
    }
    .board-col.drag-over {
      border-color: var(--accent);
      background: var(--info-bg);
    }
    .board-col-head {
      padding: 8px 10px;
      border-bottom: 1px solid var(--bd-1);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-weight: 600;
      font-size: 12.5px;
      flex-shrink: 0;
    }
    .board-col-body {
      flex: 1 1 auto;
      overflow-y: auto;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    /* Slide-over Drawer for Cards & Kanban */
    .drawer-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(9, 30, 66, 0.35);
      z-index: 40;
      display: flex;
      justify-content: flex-end;
    }
    .drawer-panel {
      width: min(680px, 94vw);
      height: 100%;
      background: var(--bg-1);
      border-left: 1px solid var(--bd-1);
      box-shadow: var(--shadow-md);
      overflow-y: auto;
      display: flex;
      flex-direction: column;
    }

    /* List Item & Shared Card Elements */
    .issue-card {
      background: var(--bg-1);
      border: 1px solid var(--bd-1);
      border-left: 3px solid var(--accent);
      border-radius: var(--radius);
      padding: 8px 10px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 5px;
      transition: border-color 0.12s;
    }
    .issue-card.cat-done { border-left-color: var(--ok-fg); }
    .issue-card.cat-new { border-left-color: var(--fg-3); }
    .issue-card:hover { border-color: var(--bd-2); }
    .issue-card.active {
      border-color: var(--accent);
      box-shadow: 0 0 0 1px var(--accent);
    }
    .card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .key-badge {
      font-weight: 700;
      font-size: 12px;
      color: var(--info-fg);
      font-family: var(--mono);
    }
    .mod-tag {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      background: var(--bg-3);
      color: var(--fg-1);
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 500;
      background: var(--bg-3);
      color: var(--fg-2);
      white-space: nowrap;
    }
    .pill.done { background: var(--ok-bg); color: var(--ok-fg); }
    .pill.indeterminate { background: var(--info-bg); color: var(--info-fg); }
    .pill.new { background: var(--bg-3); color: var(--fg-2); }
    .pill.warn { background: var(--warn-bg); color: var(--warn-fg); }
    .pill.err { background: var(--err-bg); color: var(--err-fg); }
    .card-title {
      font-weight: 500;
      color: var(--fg-1);
      word-break: break-word;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .card-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 11.5px;
      color: var(--fg-2);
      flex-wrap: wrap;
    }
    .avatar {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10.5px;
      font-weight: 700;
      color: #fff;
      background: var(--accent);
      flex-shrink: 0;
    }
    .stat-chips {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: var(--fg-3);
    }

    /* Redesigned Issue Detail */
    .detail-header {
      position: sticky;
      top: 0;
      z-index: 5;
      background: var(--bg-1);
      border-bottom: 1px solid var(--bd-1);
      padding: 12px 16px 10px 16px;
    }
    .detail-body {
      padding: 12px 16px 20px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .detail-title {
      margin: 6px 0 8px 0;
      font-size: 15.5px;
      font-weight: 600;
      line-height: 1.4;
      color: var(--fg-1);
    }
    .action-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .detail-card {
      background: var(--bg-2);
      border: 1px solid var(--bd-1);
      border-radius: var(--radius);
      padding: 10px 12px;
    }
    .section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }
    .section-title {
      font-size: 12px;
      font-weight: 600;
      color: var(--fg-2);
      letter-spacing: 0.02em;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 9px 12px;
    }
    .meta-item { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .meta-label { font-size: 11px; color: var(--fg-3); }
    .meta-val { font-size: 12.5px; color: var(--fg-1); word-break: break-word; display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
    .progress-track {
      height: 6px;
      background: var(--bg-3);
      border-radius: 999px;
      overflow: hidden;
      flex: 1 1 80px;
      max-width: 160px;
    }
    .progress-fill {
      height: 100%;
      background: var(--ok-fg);
      border-radius: 999px;
    }
    .checklist-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 0;
      border-bottom: 1px dashed var(--bd-1);
      font-size: 12.5px;
    }
    .checklist-item:last-child { border-bottom: none; }
    .wiki-body {
      font-size: 12.5px;
      line-height: 1.55;
      color: var(--fg-1);
      word-break: break-word;
    }
    .wiki-p { margin: 0 0 6px 0; white-space: pre-wrap; }
    .wiki-p:last-child { margin-bottom: 0; }
    .code-wrap {
      background: var(--bg-1);
      border: 1px solid var(--bd-1);
      border-radius: 6px;
      margin: 6px 0;
      overflow: hidden;
    }
    .code-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 8px;
      background: var(--bg-3);
      font-size: 11px;
      color: var(--fg-2);
    }
    .code-pre {
      margin: 0;
      padding: 8px 10px;
      font-family: var(--mono);
      font-size: 12px;
      overflow-x: auto;
      white-space: pre;
    }
    .inline-code {
      font-family: var(--mono);
      font-size: 11.5px;
      background: var(--bg-3);
      padding: 1px 5px;
      border-radius: 4px;
    }
    .inline-img-box {
      margin: 6px 0;
      border: 1px solid var(--bd-1);
      border-radius: 6px;
      padding: 6px;
      background: var(--bg-1);
      display: inline-flex;
      flex-direction: column;
      gap: 4px;
      max-width: 100%;
    }
    .inline-img-box img {
      max-width: 100%;
      max-height: 260px;
      border-radius: 4px;
      object-fit: contain;
      cursor: zoom-in;
    }
    .comment-item {
      background: var(--bg-1);
      border: 1px solid var(--bd-1);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 8px;
    }
    .comment-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      color: var(--fg-2);
      margin-bottom: 5px;
    }
    .form-card {
      max-width: 560px;
      margin: 0 auto;
      background: var(--bg-1);
      border: 1px solid var(--bd-1);
      border-radius: var(--radius);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .field { display: flex; flex-direction: column; gap: 4px; }
    .field label { font-size: 12px; font-weight: 500; color: var(--fg-2); }
    .subtask-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 9px;
      border: 1px solid var(--bd-1);
      border-radius: 7px;
      margin-bottom: 5px;
      cursor: pointer;
      background: var(--bg-1);
    }
    .subtask-row:hover { border-color: var(--accent); }
    .empty {
      padding: 32px 16px;
      text-align: center;
      color: var(--fg-2);
    }
    .link-btn {
      background: none;
      border: none;
      padding: 0;
      color: var(--info-fg);
      cursor: pointer;
      text-decoration: underline;
      font-size: inherit;
    }
    .preview-modal {
      position: fixed;
      inset: 0;
      background: rgba(9, 30, 66, 0.55);
      z-index: 60;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .preview-box {
      width: min(860px, 95vw);
      max-height: 90vh;
      background: var(--bg-1);
      border: 1px solid var(--bd-1);
      border-radius: var(--radius);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: var(--shadow-md);
    }
    .preview-content {
      flex: 1 1 auto;
      overflow: auto;
      padding: 12px;
      background: var(--bg-2);
    }
    .preview-content img {
      max-width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
    }
  </style>
</head>
<body>
  <div id="root"></div>
  <script>${bundledJs}</script>
</body>
</html>`;

  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'dist', 'app.html'), html, 'utf8');
  console.log(`Built dist/app.html (${Buffer.byteLength(html, 'utf8')} bytes)`);

  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'server.mjs')],
    bundle: true,
    outfile: path.join(ROOT, 'dist', 'server.mjs'),
    format: 'esm',
    platform: 'node',
    target: ['node18'],
    minify: true,
    banner: {
      js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
    },
  });
  const srvSize = fs.statSync(path.join(ROOT, 'dist', 'server.mjs')).size;
  console.log(`Built dist/server.mjs (${srvSize} bytes)`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
