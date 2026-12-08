---
name: commit-workflow
description: >-
  Use this skill when the user invokes /commit, /commit-workflow, or asks to review diffs, run
  checks, stage relevant files, and create a Conventional Commit in MyLife_OS.
---

# Commit Workflow (`/commit`)

Validates changes, runs applicable checks, prevents committing secrets or unrelated edits, and creates a focused Conventional Commit.

## Prerequisites & Safety Rules
- Follow `.agent/rules/git-workflow.md`.
- Never commit directly on `main` unless explicitly instructed by the user for a specific approved reason; if currently on `main`, stop and invoke `branch-workflow` first.
- Never claim tests, lint, or type checks passed unless you ran them after your final edit and observed all reported checks succeed.

## Procedure

1. **Inspect the complete Git diff**
   ```powershell
   git status --short --branch
   git diff
   git diff --cached
   ```

2. **Check for unrelated or sensitive files**
   Verify that neither staged nor modified files include:
   - Secrets or credentials (`.env`, `.env.*` except `.env.example`, `*.pem`, `*.key`, OAuth JSONs, API keys).
   - Generated build artifacts (`node_modules/`, `.expo/`, `dist/`, `android/`, `ios/` build outputs).
   - Unrelated user edits from outside the current task.

3. **Run relevant tests, lint, and type checks**
   Run checks matching the touched areas (after confirming scripts exist in `package.json`):
   - `packages/shared`: typecheck, unit tests (Zod schemas, money precision).
   - `apps/api`: typecheck, lint, Mongoose schema/index checks, unit/integration/security tests.
   - `apps/mobile`: typecheck, lint, unit/UI tests.
   - Docs-only changes: link/consistency validation.

4. **Fix failures caused by the current task**
   - Resolve any test, lint, or type errors introduced by the current task, then re-run the failing checks until they pass cleanly.

5. **Stage only relevant files**
   Stage explicit file paths belonging to this task (never blindly run `git add -A` when unrelated changes are present):
   ```powershell
   git add <file-1> <file-2> ...
   git diff --cached --stat
   ```

6. **Create a Conventional Commit message**
   Use standard Conventional Commits (`feat`, `fix`, `chore`, `refactor`, `docs`, `test`) with optional module scope:
   ```powershell
   git commit -m "<type>(<scope>): <concise imperative summary>"
   ```
   Examples:
   - `feat(auth): implement rotating refresh token family and otp hardening`
   - `fix(finance): serialize transaction amounts as decimal strings`
   - `docs(git): add repository git workflow rules and skills`

7. **Report commit hash and files included**
   ```powershell
   git rev-parse --short HEAD
   git show --stat --oneline -1
   ```
   Report the commit hash, commit message, exact list of files committed, and exact scope/results of checks executed.
