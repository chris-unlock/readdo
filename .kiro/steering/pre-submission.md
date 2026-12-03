---
inclusion: manual
---

# Pre-submission check

Run as `/pre-submission`. Do every step and report pass or fail with short output excerpts. Fix nothing without asking the owner.

1. `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`. Report test counts. Note whether the local database tests ran or were skipped.
2. `git status` is clean and `main` matches `origin/main`. No secrets, `.env*` files, real reading data or real account details in the repo, fixtures or screenshots.
3. Every feature the README and `docs/submission/devpost-draft.md` claim maps to a completed task in `.kiro/specs/*/tasks.md` and works on www.readdo.app. List any claim that does not, and any "pending" block still present.
4. The "How Kiro was used" sections name only things backed by files in `.kiro/` or entries in `docs/plans/` and `WORKLOG.md`: specs, steering (with inclusion modes), hooks (trigger and purpose), the reviewer agent, MCP, sub-agent orchestration.
5. PRD §11 checklist: public repo, MIT `LICENSE` visible, `.kiro/` committed and not ignored, hosted app reachable signed out, judge access instructions, video under three minutes with no third-party music or marks, category Resurrection.
6. PRD §9 hosted walkthrough and spec 03 checks P1–P8: list the steps not yet confirmed by the owner on the hosted app.
7. Recheck the live rules at https://kiroween.devpost.com/rules and report any change from PRD §11.
