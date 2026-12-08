---
trigger: always_on
description: Mandatory repository-level Git workflow, safety, and MyLife_OS architecture protection rules.
---

# MyLife_OS — Mandatory Git & Engineering Workflow Rules

**Repository:** `https://github.com/Thamilarasan-gp/MyLife_OS`

These rules apply whenever creating branches, editing files, running checks, committing, opening pull requests, or reviewing features in `MyLife_OS`.

---

## 1. Non-Negotiable Git Safety Rules
1. **Never work directly on `main`:** All implementation, fixes, refactors, tests, and documentation updates must happen on a dedicated task branch created from the latest `main`.
2. **Never discard uncommitted user changes:** Always inspect `git status` and `git branch --show-current` first. Preserve unrelated uncommitted changes; if they could conflict with switching branches or task edits, stop and ask the user before proceeding.
3. **Sync `main` before branching:** Fetch `origin` (`git fetch origin --prune`), switch to `main`, and fast-forward pull (`git pull --ff-only origin main`) before creating any new branch.
4. **Meaningful branch names only:** Use one of:
   - `feature/<issue>-<description>`
   - `fix/<issue>-<description>`
   - `chore/<issue>-<description>`
   - `refactor/<issue>-<description>`
   - `docs/<issue>-<description>`
   - `test/<issue>-<description>`
   - **Never invent issue numbers.** If no issue/ticket ID exists, ask the user or use a non-numeric slug like `no-issue` (never fabricate `#123`).
5. **No destructive or force commands:** Never run `git push --force`, `git push -f`, `git reset --hard`, `git clean -fd`, or `git checkout --` without explicit user approval.
6. **Protect secrets and artifacts:** Never stage or commit `.env*` files, API keys, OAuth secrets, private keys (`*.pem`, `*.key`), credentials, `node_modules/`, `.expo/`, `dist/`, or native build artifacts.
7. **Focused commits & explicit PR merge approval:** Keep commits cohesive and meaningful. Never merge a pull request without explicit user approval.
8. **Honest verification reporting:** Never claim tests, lint, or type checks passed unless they were actually executed after your final edit and succeeded.

---

## 2. Feature-Level Development Discipline
- **One task = one focused branch.** Do not combine unrelated features on the same branch.
- **Multiple meaningful commits are allowed**, but do not create artificial commits just to inflate commit count.
- **Every feature requires acceptance criteria and verification** matching the current phase's testing gates in [development_roadmap.md](../../docs/development_roadmap.md).
- **Update documentation** in `docs/` whenever implementation changes architecture, database schema, security controls, or behavior.

---

## 3. MyLife_OS Architectural & Product Guardrails
All changes must conform to the approved baseline documents:
- [implementation_plan_v2.md](../../docs/implementation_plan_v2.md) — 11 modules, 102-screen inventory (`S001`–`S102`), 5-tab + Hub navigation (`Home | Planner | AI | Finance | Hub`), API/offline conventions.
- [architecture_decisions.md](../../docs/architecture_decisions.md) — ADRs 001–010 (Zero-Cost-First, `expo-dev-client`, Fastify modular monolith, `NotificationOutbox`, Gemini quota guard, MongoDB tenant-plugin isolation, `DIRECT_AES_GCM`, `BigInt` minor-unit money + decimal-string serialization, `StorageProvider` (`LOCAL_FS` + Cloudinary Free Plan), zero-cascade `AccountPurgeJob`).
- [database_design.md](../../docs/database_design.md) — MongoDB Atlas M0 + Mongoose 8+, tenant-plugin + parent-ownership checks, `localDate`, `Int64` minor-unit validators, partial unique & TTL indexes, state transitions.
- [security_checklist.md](../../docs/security_checklist.md) — Auth/JWT/OTP, IDOR prevention, prompt-injection defense, `PendingApproval` gate, PII redaction.
- [development_roadmap.md](../../docs/development_roadmap.md) — Six-phase sequence and mandatory phase exit gates.

**Do not modify approved architecture, database isolation, security rules, 11 modules, 102-screen scope, or 5-tab navigation without identifying the exact impact and obtaining explicit user approval first.**

---

## 4. Workflow Skills Reference
- Branch creation (`/branch-workflow`, trigger: `/branch`): `.agent/skills/branch-workflow/SKILL.md`
- Committing changes (`/commit-workflow`, trigger: `/commit`): `.agent/skills/commit-workflow/SKILL.md`
- Pull requests (`/pull-request-workflow`, trigger: `/pr`): `.agent/skills/pull-request-workflow/SKILL.md`
- Feature readiness (`/feature-completion`, trigger: `/feature-completion`): `.agent/skills/feature-completion/SKILL.md`
