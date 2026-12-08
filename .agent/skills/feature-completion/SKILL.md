---
name: feature-completion
description: >-
  Use this skill when the user invokes /feature-completion or asks to verify acceptance criteria,
  security, error handling, edge cases, UI states, and tests before opening a pull request in
  MyLife_OS.
---

# Feature Completion Review (`/feature-completion`)

Performs a structured readiness audit of the current task branch against MyLife_OS requirements, architecture, security, and phase testing gates before opening a PR.

## Prerequisites & Safety Rules
- Follow `.agent/rules/git-workflow.md`.
- Never claim checks passed or acceptance criteria are met without directly inspecting the code and running the verification commands.
- Do not modify approved architecture, database design, security controls, 11 modules, 102-screen vision, or 5-tab navigation silently; flag any drift explicitly.

## Procedure

1. **Compare implementation against feature requirements**
   - Inspect `git diff main...HEAD` (and current uncommitted changes) against the task's stated requirements and phase scope in [development_roadmap.md](../../../docs/development_roadmap.md).
   - Confirm docs in `docs/` were updated if behavior, schema, or architecture changed.

2. **Verify acceptance criteria & MyLife_OS alignment**
   - Confirm alignment with [implementation_plan_v2.md](../../../docs/implementation_plan_v2.md) and [architecture_decisions.md](../../../docs/architecture_decisions.md):
     - Correct module & screen IDs (`S001`–`S102`) and 5-tab + Hub navigation.
     - `BigInt` minor units + decimal-string serialization (zero JS floats for money).
     - `localDate` vs. UTC handling and offline `idempotencyKey` where applicable.

3. **Review security, error handling, edge cases, and UI states**
   - Cross-check [security_checklist.md](../../../docs/security_checklist.md) and [database_design.md](../../../docs/database_design.md):
     - Multi-tenant `userId` scoping via Mongoose tenant plugin, explicit parent-ownership verification, and Zero-Cost-First compliance.
     - No secrets/PII in logs, no unapproved sensitive writes (routed via `PendingApproval`), strict Zod validation, and safe error envelopes.
     - For mobile screens: verify Loading, Empty, Error, Offline states (`<ScreenState>`), safe areas, keyboard avoidance, and WCAG AA contrast.

4. **Run relevant tests**
   - Execute the relevant unit, integration/IDOR, worker, lint, typecheck, and/or mobile tests for the touched workspaces and record exact pass/fail output.

5. **Identify incomplete work**
   - List any missing edge cases, unimplemented screen states, skipped tests, or documentation updates still needed.

6. **Deliver PR readiness recommendation**
   - Conclude with a clear status:
     - **READY FOR PR** — All criteria, security checks, and tests verified; recommend invoking `/pull-request-workflow` (`/pr`).
     - **NOT READY — FIXES REQUIRED** — List exact blocking gaps before committing/opening a PR.
