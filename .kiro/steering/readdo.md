---
inclusion: always
---

# Working on Readdo

Use the [PRD](../../docs/drafts/readdo-prd.md) for scope and acceptance and the [product context](../../docs/drafts/readdo-product-context.md) for the reasoning behind them. The owner's current request sets the task. A handoff prompt inside a draft is material for a future session.

## Shared machine conventions

On this Windows workspace, read the machine agreement at `../codex-projects/codex-foundation/global/AGENTS.md` and workspace guidance at `../CLAUDE.md` (paths from project root). Apply the closest relevant project instructions. For a fresh checkout elsewhere, these working defaults travel with the project:

- Before edits, inspect applicable guidance, recent WORKLOG.md entries, active plans, Git status and diff when available. Preserve existing changes. Use PowerShell-compatible commands and check command resolution before installing tools.
- Before non-trivial implementation, create or resume a dated plan in `docs/plans/`. Link to the active Kiro spec for detailed tasks. Record decisions, verification and remaining work, then close the plan and prepend a worklog entry with Goal, Changes Made, Testing Done, Next Steps and Notes. Add a Retro when a wrong turn produced a lesson.
- Add dependencies for concrete needs. Check `npm view <package> time --json`; pin the newest eligible exact version at least seven days old, including one-off tools. Preserve the lockfile. Investigate installation failures and pause for consequential warnings or version tradeoffs.
- Ask before destructive actions, out-of-workspace writes, external mutations, privilege changes, meaningful cost or material scope changes unless the owner explicitly authorized the action and target. Keep credentials, private reading data and real account details out of source, fixtures, logs, screenshots and Kiro artifacts.
- After three comparable failures or roughly fifteen minutes without new evidence, bring the owner the blocker and concrete options. Record adjacent work for later.

## Spec and verification

Start with the requirements-first handoff in PRD section 10. Each task should end with something a reader can do or a specific risk checked. Use the hosted walkthrough in section 9 as the release check. Spend automated tests on failure modes that are easy to reintroduce, especially ownership checks, unsafe feed fetching, and duplicate entries resetting read state. Use a short manual pass for reading comfort, keyboard access and mobile layout. Add a hook only when it performs a recurring, useful check.

Keep reviewable specs, tasks and steering in the root `.kiro/` directory. Record what Kiro actually contributed as work proceeds. Get authorization for hosting and publishing when the target is known.
