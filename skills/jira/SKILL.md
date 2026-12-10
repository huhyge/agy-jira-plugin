---
name: jira
description: >-
  Interact with intranet Jira Server/Data Center through the Jira plugin MCP server and UI workbench: browse sprints and issues, inspect full custom fields/comments/attachments/subtasks, transition workflow statuses, bind local workspaces, and cross-check release SQL requirements.
---

# Jira Plugin Skill

Use the `jira` MCP server tools (namespaced `jira_jira` or exposed directly as `jira_*` tools) whenever the user asks to view, search, triage, comment on, transition, create, or analyze Jira issues, or open the Jira UI panel.

## First-Time Connection & Auth

1. Call `jira_connection_status` first to check whether a Jira site is configured and authenticated.
2. If not connected (`connected: false`), call `jira_open_panel` with `view: "settings"` so the user can enter their Jira URL (e.g. `https://jira.example.com`) and sign in with either **Username + Password** or a **Personal Access Token (PAT)** directly inside the isolated MCP App UI.
3. Never ask the user to paste passwords or PATs into chat, and never write credentials into workspace repositories.

## Common Workflows

### 1. Open Interactive Workbench UI
- Call `jira_open_panel` (supports `view`, `filter`, `project`, `searchText`, `jql`, `issueKey`).
- Users can also open the **Jira** panel directly from the side-pane `+` menu (`aux_pane`) or the left sidebar (`global`).

### 2. Triage User-Related Issues (Including Subtask -> Parent Stories)
- Call `jira_list_issues` with `filter: "involved"` to retrieve issues where the user is assignee, reporter, or watcher.
- If a returned item is a subtask (has `parent.key`), also inspect its parent story via `jira_get_issue` because descriptions, SQL notes, or QA comments often live on the parent story.
- Use `jira_list_issues` with `filter: "sprint"` or `jira_list_sprints` to inspect active sprint boards (`openSprints()`).

### 3. Auto-Comment Implementation Release SQL (No Repo-Wide SQL Scan)
When working on a Jira task with release SQL backfill requested (e.g. launched from Jira with auto SQL comment enabled):
1. Do **not** scan unrelated historical `.sql` files in the repository unless the user explicitly asks for a release-wide audit.
2. Track only DDL/DML statements produced or required by **the current implementation** (new tables, altered columns/indexes, new dictionary/init rows).
3. After implementation and verification complete:
   - Call `jira_get_comments` on the target issue key first to check for duplicate SQL comments.
   - If executable SQL was produced, post it via `jira_add_comment` using Jira Wiki syntax (`*【发版执行 SQL】*` + scope + summary + `{code:sql}...{code}`). Never include DB credentials.
   - If no SQL was produced, do not post an empty comment to Jira; note `"本次未产生发版 SQL"` in the final reply.

### 4. Status Transitions & Comments
- Before transitioning an issue, call `jira_list_transitions` (or pass `targetStatusName` to `jira_transition_issue` which resolves the exact transition ID).
- Use `jira_add_comment` to post branch names, verification notes, or release SQL scripts.

### 5. Locate Existing Agent Conversations for an Issue
- Call `jira_locate_conversations` with `issueKey` when the user wants to find or jump back to previous Agent conversations created for a Jira task; preserve the `[title](conversation://<id>)` Markdown links in your reply so the user can click directly to open that conversation window.

## Terminal Fallback CLI
When running shell automation outside MCP tool calls, `node bin/jira-cli.mjs <status|issue <KEY>|search <JQL>|comment <KEY> <TEXT>|sprints>` inside the plugin directory reuses the same encrypted `${PLUGIN_DATA}` credentials.
