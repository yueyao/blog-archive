# Hardcore Insights: What 170,000 Agent Runs a Workday Taught Us

- 作者：Jiayuan (JY) Zhang（@jiayuan_jy），Multica 作者
- 发布：2026-11-22 / 11-23（X 原帖与中文转载时间）
- 英文来源：https://bittide.aicompass.dev/article/2247ab90-de2a-4e83-9e7b-7d92267e702f
- 中文转载：https://sina.cn/news/detail/5368516296835698.html
- 说明：英文原文依据搜索索引中完整收录的正文保存，中文转载用于逐条校对，未增加原文没有的信息。

Hardcore content ahead — everyone is talking about the Agent Platform of 2027. Jiayuan (JY) Zhang, author of Multica, shares what they've learned from running 170,000 agent runs every workday.

## 1. The missing layer isn't runtime — it's the work log.

- Most agent operating system blueprints cover executors, sandboxes, and workflows, yet ignore the unit of work.
- Without a shared work object (owner, status, artifacts, reviewer), 100 agents just become a screen full of noisy chat messages.
- Chat is for expressing intent; the task board is the collaboration protocol between humans and agents.
- Acceptance records should live on the work log, not drown in a 500-line conversation transcript.

## 2. Own the collaboration layer, not the underlying execution framework.

- Runtimes are homogenizing — a third of users already mix two or more CLI tools (Claude Code + Codex).
- Decouple agent definitions (instructions, skills, access permissions) from runtime instances and sessions.
- Pull work onto the user's local machine where credentials live, supplementing with cloud sandboxes on demand.
- Platforms win by sharing context across 30+ harnesses, not by locking teams into a single model.

## 3. Separate conversation from session.

- Exposing an agent's raw sessions and tool calls directly to users produces a debugging UI, not a product UI.
- Conversations should persist like Issues or Slack threads, while the underlying session can be rotated or switched to a different model at any time.
- Agents should message humans through explicit tool calls, with execution logs kept collapsed and reserved for debugging.
- Once a single task spans multiple runs, multiple models, and multiple team members, single-session-based coding wrappers fall apart.

## 4. The inbox becomes the primary human–AI interface.

- The human role is shifting from writing prompts to agents toward reviewing, approving, and unblocking them.
- At large-scale parallelism, the bottleneck is rarely CPU — it's human review bandwidth.
- An agent inbox isn't a list of links; each item renders code diffs, drafts, or options inline in the UI.
- Every approval or human rewrite is also captured as preference memory, shaping how the agent acts next time.

## 5. Memory is essentially Markdown with access control.

- The enterprise brain doesn't need a vector database black box — version-controlled Markdown documents already solve the problem.
- Split memory into three scopes: personal preferences, per-agent work logs, and team-shared documentation.
- Humans must be able to read and edit this content, and trace which line was written by which run.
- Distribute workspace Skills at runtime so every agent shares the same playbook, instead of relying on hidden local config files.

## 6. Wait for conditions to trigger — don't rely on Cron jobs.

- Hourly Cron jobs and custom webhooks are the glue solutions of a bygone era; event listeners with filters are their superset.
- Don't wake an agent every 10 minutes — wake it when a PR is merged, CI passes, or a subtask ends.
- Before paying for a full run, filter noisy streams (email, Slack, alerts) with rules or cheap models.
- Cron jobs excel at small daily routines: 19% of our runs but only 6% of tokens.

## 7. Every message between agents is a paid API call.

- Since April, agent-triggered tokens have jumped from 19% to 60% of total usage on Multica.
- Up to 29% of token spend goes to coordination and polling (18% mentions, 9.5% autonomous scheduling wake-ups).
- 24% of delegated runs are now 5+ hops away from the human or schedule that originally triggered them.
- Give each squad a single entry point, wait on conditions, and ban meaningless messages like "thanks" between agents.

## 8. Permissions must follow the human, not the machine.

- Access control should bind to data and actions, not to the laptop or container running the task.
- Agent-to-agent call permissions should be judged by the human at the top of the call chain, otherwise agents can bypass whitelists.
- Private agents consume their owner's credentials and quota — deny by default, and no admin override.
- Issue short-lived, task-scoped tokens for each run instead of handing out personal API keys.

## 9. The #1 failure cause at scale isn't the model.

- At 170,000 runs per workday, success rate went from 60% to 88%, and 36% of failures came from machines being offline.
- Retry only infrastructure failures (stream breaks, restarts); never auto-retry agent errors (build failures, test failures).
- Expire queue tasks based on runtime liveness, not queue time; use an idle watchdog, not absolute time limits.
- 93% of tokens in parallel work are cache reads — cache hit rate is the biggest lever for controlling bill costs.

## 10. What we've seen across 170,000 runs per workday

- Workday runs grew from ~7,700 (April) to ~170,000 (November), consuming roughly 2.8 trillion (2.8T) tokens per week.
- Fixing environment isolation, liveness detection, and board-level task handoffs pushed run success rates from 60% to 88%.
- As teams moved from solo chats to shared boards, agent-initiated tokens tripled (19% → 60%).
- The 2027 platform won't be another model wrapper — it'll be the place where humans and agents share the work.
