---
name: branch-workflow
description: >-
  Use this skill when the user invokes /branch, /branch-workflow, or asks to start a new task,
  create a feature/fix/chore/refactor/docs/test branch, or isolate work safely from the latest main
  branch in MyLife_OS.
---

# Branch Workflow (`/branch`)

Safely creates a focused task branch from an up-to-date `main` branch without disturbing existing user changes.

## Prerequisites & Safety Rules
- Follow `.agent/rules/git-workflow.md`.
- Never create branches with invented issue numbers. If no issue ID was given by the user, ask or use `no-issue` (never fabricate a number).
- Never discard, reset, or overwrite uncommitted user changes.

## Procedure

1. **Inspect working tree and current branch**
   Run in `c:\MyLife_OS`:
   ```powershell
   git status --short --branch
   git branch --show-current
   ```
   *(If `.git` is not initialized yet, stop and inform the user before running any Git initialization or remote setup.)*

2. **Preserve existing user changes**
   - If `git status` shows uncommitted modifications or untracked files:
     - Determine whether switching to `main` or creating a branch could conflict with or touch those files.
     - Preserve all unrelated user changes. If there is any risk of conflict with switching branches, **stop and ask the user** before stashing or continuing.

3. **Fetch origin**
   ```powershell
   git fetch origin --prune
   ```

4. **Switch to `main` and fast-forward pull**
   ```powershell
   git switch main; if ($LASTEXITCODE -eq 0) { git pull --ff-only origin main }
   ```
   - If `git pull --ff-only` fails (diverged `main`), **stop and report** to the user rather than force-pulling or merging silently.

5. **Create a task-specific branch from updated `main`**
   Select the matching prefix:
   - `feature/<issue>-<description>`
   - `fix/<issue>-<description>`
   - `chore/<issue>-<description>`
   - `refactor/<issue>-<description>`
   - `docs/<issue>-<description>`
   - `test/<issue>-<description>`

6. **Switch to the new branch**
   ```powershell
   git switch -c <branch-name>
   ```

7. **Report branch name and starting commit**
   Verify and report:
   ```powershell
   git branch --show-current
   git rev-parse --short HEAD
   ```
   Confirm the exact branch name and starting commit SHA to the user.
