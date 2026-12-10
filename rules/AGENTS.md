# Jira Plugin Rules

- Use the `jira` plugin's MCP tools (`jira_connection_status`, `jira_list_issues`, `jira_search_jql`, `jira_get_issue`, `jira_add_comment`, `jira_transition_issue`, `jira_open_panel`, etc.) for Jira Server/Data Center operations when enabled.
- Never ask users to paste Jira passwords or Personal Access Tokens (PATs) in chat; direct them to enter credentials inside the `jira_open_panel` settings UI (`visibility: ["app"]`).
- Never write Jira passwords, PATs, or session cookies into any project repository file.
- When implementing a Jira requirement with release SQL backfill enabled (for example, launched from the Jira panel), do NOT scan unrelated historical SQL files in the repository; once implementation and verification complete, collect only the executable DDL/DML produced by your own changes, check existing comments with `jira_get_comments` to avoid duplicates, and post the SQL to the issue via `jira_add_comment` in `{code:sql}...{code}` format (if no SQL was produced, skip adding an empty comment and state that clearly in your final response).
