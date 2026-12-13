---
name: review-and-commit
description: Final checks before a commit: lint, typecheck, tests, diff review and a conventional commit message. Use when a task is done.
---
# Review and commit
1. `git status` and `git diff`: only intended files, no `.env`, no stray logs or debug code.
2. Run lint, typecheck and tests for affected packages (`pnpm --filter <pkg> lint test`, then `pnpm build` if contracts or db changed).
3. Check CLAUDE.md rules: dependency direction, no new dependency without approval, contracts before clients, migrations untouched.
4. For risky changes (queue, auth, migrations) run the `reviewer` subagent.
5. Propose a conventional commit message (`feat(api): ...`, `fix(queue): ...`) with a 1-2 line body. Commit only when the owner says so. Never push.
