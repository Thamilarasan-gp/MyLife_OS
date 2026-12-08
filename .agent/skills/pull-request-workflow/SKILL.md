---
name: pull-request-workflow
description: >-
  Use this skill when the user invokes /pr, /pull-request-workflow, or asks to push a task branch
  and open a pull request targeting main in MyLife_OS without auto-merging.
---

# Pull Request Workflow (`/pr`)

Pushes a completed task branch and creates a well-documented Pull Request targeting `main` while enforcing explicit human approval before any merge.

## Prerequisites & Safety Rules
- Follow `.agent/rules/git-workflow.md`.
- **Never** push directly to `main`.
- **Never** run `git push --force` or `git push -f` without explicit user approval.
- **Never** merge the pull request automatically (`gh pr merge` is forbidden without explicit user approval).
- Target repository: `https://github.com/Thamilarasan-gp/MyLife_OS`.

## Procedure

1. **Confirm the feature is complete**
   - Verify all acceptance criteria for the task are met (invoke `feature-completion` first if readiness has not yet been reviewed).

2. **Verify tests and working tree**
   ```powershell
   git status --short --branch
   git branch --show-current
   ```
   - Ensure the working tree has no unintended uncommitted changes and all relevant tests/lint/type checks passed after the final commit.

3. **Push the current task branch**
   ```powershell
   git push -u origin (git branch --show-current)
   ```

4. **Create a PR targeting `main`**
   - If `gh` CLI is installed and authenticated (`gh auth status`), create the PR targeting `main`:
     ```powershell
     gh pr create --base main --title "<type>(<scope>): <concise summary>" --body "<structured body>"
     ```
   - If `gh` is unavailable or unauthenticated, report the branch push result, provide the GitHub compare URL (`https://github.com/Thamilarasan-gp/MyLife_OS/compare/main...<branch>?expand=1`), and output the ready-to-paste PR description.

5. **PR Body Checklist (All Sections Required)**
   - **Summary:** What problem this solves and which MyLife_OS module(s)/screen IDs (`S001`–`S102`) are covered.
   - **Implementation Details:** Key API, DB/Prisma, worker, or mobile UI changes and alignment with ADRs.
   - **Verification & Tests Run:** Exact commands executed and observed outcomes (unit, IDOR/RLS integration, worker, E2E).
   - **Screenshots / Visual Evidence:** Before/after screenshots or screen recordings for mobile UI work.
   - **Known Limitations / Residual Risks:** Any deferred edge cases, feature flags, or follow-up items.

6. **Stop and wait for explicit approval**
   - Report the PR URL (or compare link) and clearly state that the PR is open and **awaiting explicit user approval before merging**.
