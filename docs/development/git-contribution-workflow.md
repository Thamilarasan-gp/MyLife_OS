# MyLife_OS — Git Contribution & Agent Workflow Guide

**Repository:** `https://github.com/Thamilarasan-gp/MyLife_OS`  
**Target Baseline:** [implementation_plan_v2.md](../implementation_plan_v2.md) • [architecture_decisions.md](../architecture_decisions.md) • [database_design.md](../database_design.md) • [development_roadmap.md](../development_roadmap.md) • [security_checklist.md](../security_checklist.md)

---

## 1. Workflow Architecture in This Repository

```text
.agent/
├── rules/
│   └── git-workflow.md              # Always-on Git & MyLife_OS architecture guardrails
└── skills/
    ├── branch-workflow/SKILL.md     # Task branch creation from latest origin/main
    ├── commit-workflow/SKILL.md     # Diff audit, checks, Conventional Commit
    ├── pull-request-workflow/SKILL.md # Push branch & create PR targeting main (no auto-merge)
    └── feature-completion/SKILL.md  # Acceptance, security & test readiness review
```

---

## 2. Core Branching & Commit Rules

1. **Never work directly on `main`.** Every feature, bugfix, chore, refactor, doc update, or test suite gets its own branch created from updated `origin/main`.
2. **One task = one focused branch.** Multiple meaningful commits on a feature branch are encouraged; unrelated features must not share a branch, and artificial filler commits are prohibited.
3. **Branch naming convention:**
   - `feature/<issue>-<description>` (e.g., `feature/12-auth-refresh-rotation`)
   - `fix/<issue>-<description>` (e.g., `fix/45-decimal-string-serialization`)
   - `chore/<issue>-<description>`
   - `refactor/<issue>-<description>`
   - `docs/<issue>-<description>` (or `docs/no-issue-<description>` when no issue exists)
   - `test/<issue>-<description>`
   - **Never invent issue numbers.** Use an existing GitHub issue number or `no-issue` / omit numeric IDs.
4. **Conventional Commits:** `<type>(<scope>): <imperative summary>` (`feat`, `fix`, `chore`, `refactor`, `docs`, `test`).
5. **No secrets or artifacts:** Never commit `.env*`, keys, credentials, `node_modules/`, `.expo/`, `dist/`, or native build outputs.
6. **No destructive commands or auto-merge:** Never run `git push --force`, `git reset --hard`, `git clean -fd`, or merge a PR without explicit repository owner approval.

---

## 3. End-to-End Task Lifecycle

1. **Start Task (`/branch-workflow` or ask `/branch`):**
   Inspect `git status` & current branch $\rightarrow$ preserve uncommitted work $\rightarrow$ `git fetch origin --prune` $\rightarrow$ fast-forward `main` $\rightarrow$ create & switch to `<type>/<issue>-<description>` $\rightarrow$ report branch & commit SHA.
2. **Implement Within Guardrails:**
   Preserve the 11 modules, 102-screen vision (`S001`–`S102`), 5-tab + Hub navigation, `BigInt` + decimal-string money precision, MongoDB tenant-plugin + parent-ownership isolation, zero-cost-first rules, and `PendingApproval` safety gates. Update `docs/` if behavior or architecture changes.
3. **Commit (`/commit-workflow` or ask `/commit`):**
   Inspect `git diff` $\rightarrow$ check for secrets/unrelated files $\rightarrow$ run relevant tests, lint, & typecheck $\rightarrow$ fix failures $\rightarrow$ stage explicit files $\rightarrow$ commit with Conventional Commit message $\rightarrow$ report hash & files.
4. **Verify Readiness (`/feature-completion`):**
   Compare diff vs. requirements & roadmap phase gates $\rightarrow$ audit security, error handling, edge cases, & UI states $\rightarrow$ run verification suite $\rightarrow$ issue `READY FOR PR` or `NOT READY` verdict.
5. **Open Pull Request (`/pull-request-workflow` or ask `/pr`):**
   Confirm completion & clean tree $\rightarrow$ push branch (`-u origin <branch>`) $\rightarrow$ open PR targeting `main` with summary, implementation notes, test evidence, screenshots (if UI), & limitations $\rightarrow$ **wait for explicit approval before merging**.

---

## 4. Invoking Skills in Antigravity

- **Direct Slash Invocation:**
  - `/branch-workflow`
  - `/commit-workflow`
  - `/pull-request-workflow`
  - `/feature-completion`
- **Natural-Language / Alias Triggers:**
  Because each skill's YAML `description` includes `/branch`, `/commit`, `/pr`, and natural-language intent, asking *"run /branch"*, *"commit these changes"*, *"check feature completion"*, or *"open a PR"* activates the corresponding `SKILL.md` via Antigravity semantic discovery.
- **Format Limitations to Know:**
  1. Antigravity registers first-class `/<skill-name>` slash commands from the skill's `name` / directory name (`branch-workflow` $\rightarrow$ `/branch-workflow`, not `/branch`).
  2. Some Antigravity rule loaders prioritize `.agents/` or root `AGENTS.md` / `GEMINI.md` over `.agent/rules/` depending on client version, and rules share a 24 KB per-file / 20,000-token aggregate budget.
  3. Workspace customization discovery walks up to the repository root (containing `.git`), so ensure `git init` / cloning from `https://github.com/Thamilarasan-gp/MyLife_OS` is completed before running branch/commit/PR commands.
