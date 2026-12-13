# Working with Claude Code (token-efficient)

## Which model for which job
I read "Forward" as Fable 5.2. Switch inside Claude Code with `/model`. Prices differ by plan, so check your plan page; the order below is by capability and cost.

| Model | Use it for | Examples in this repo |
|---|---|---|
| **Haiku 5.5** | mechanical, well-specified work; read-only search | renames, formatting, README and comment edits, boilerplate DTOs, commit messages, "find where X is used" via a subagent |
| **Sonnet 5.5** (default) | most day-to-day building when the design is already decided | new endpoint from a clear spec, a Next.js screen from the wireframe, Drizzle schema edits, tests, small refactors, normal bug fixes |
| **Opus 5.5** | design and hard reasoning, then hand off | planning a feature across api, worker and web; the Redis Lua join; SSE fan-out; auth and OTP security review; the migration plan; a bug Sonnet failed twice |
| **Fable 5.2** | the rare hardest tasks | whole-system design review before launch, a deep multi-file bug (Redis and Postgres disagree under load), a large risky refactor plan |

Rules of thumb:
1. Start on Sonnet. Move up after two failed attempts or when a mistake would be costly (money, security, data loss, concurrency).
2. Plan on a bigger model, implement on a smaller one: ask Opus for a written plan (plan mode), save it, switch to Sonnet to execute step by step. Claude Code also has a hybrid alias for this (look for "opusplan" in `/model`).
3. Drop to Haiku for anything you could describe in one sentence with no judgment needed.
4. Do not leave Fable or Opus on while doing routine edits. Switch back after the hard step.
5. Subagents set `model:` in their frontmatter (the reviewer uses Sonnet; use Haiku for search-only agents).

## Keep context lean
- One task per session. `/clear` between tasks; `/compact` when a long task drifts. `/context` shows what fills the window.
- Name files and skills in the prompt: "use skill add-api-endpoint, create GET /events/:code, see packages/contracts/src/events.ts".
- Do not paste whole files or logs; give the error line and the path.
- Keep CLAUDE.md files short. Add a rule only when Claude gets something wrong twice; move long procedures into skills (they load only when used).
- Add MCP servers only when needed; each adds tool definitions to every session.
- Small commits. Review each diff yourself, then commit.

- The UI reference HTML is large. Tell Claude the screen name and let it grep; never ask it to "read the UI file".

## Prompt patterns
- Plan: "Plan (do not code) how to add X. List files, risks, and a test list. Wait for my approval."
- Build: "Implement step 1 of the plan. Failing test first. Stop after step 1."
- Fix: "Test Y fails with <error>. Find the cause, explain it in 2 lines, then fix with the smallest diff."
- Review: "Run the reviewer subagent on my current diff."

## Where files go
`CLAUDE.md` (root and per folder) = rules, loaded when relevant. `.claude/skills/<name>/SKILL.md` = repeatable procedures. `.claude/agents/*.md` = subagents. `.claude/settings.json` = permissions, shared. Put personal overrides in `.claude/settings.local.json` and add it to `.gitignore`.
