# My Life OS â€” Six-Phase Development Roadmap & Testing Gates

This roadmap ensures we never build 102 half-finished screens at once, guarantees zero dead UI in onboarding, and enforces strict test gates before advancing phases.

---

## MVP Boundary Definition
- **MVP Scope = Phases 0 + 1 + 2 (Core Connected Daily OS):**
  Delivers Auth, Onboarding, Home Dashboard, Daily Ops (Planner/Tasks/Renewals/Expiries), Relationship Manager (Cadences/Logs/Commitments), Finance Manager (Expenses/Budgets/Savings/Loans), Personal Growth (Goals/Habits/Streaks), 7 AM/10 PM BullMQ Briefings, and Pending Approvals Inbox.
- **Post-MVP Expansion = Phases 3 + 4 + 5:**
  Gmail & Calendar OAuth + AI Career Classification (Phase 3), Android Health Connect / Apple HealthKit (Phase 4), Conversational AI Chat, Voice Assistant, Custom Automation Rules & Store Release (Phase 5).

---

## Phase 0 â€” Foundation, Auth, Core Onboarding & Design System
**Blueprint Coverage:** Section 01 (`S001`â€“`S009`), Section 02 Core (`S010`â€“`S014`, `S018`â€“`S021`), Shell (`S093` Hub, `S097` Lock placeholder).  
*(Note: `S015` Gmail, `S016` Calendar, `S017` Health Device in Onboarding display clean "Available after Phase 3/4 â€” Configure later in Settings" progressive states until enabledâ€”no broken buttons.)*

### Deliverables
1. `pnpm` monorepo (`apps/mobile` with `expo-dev-client`, `apps/api` Fastify + Prisma + Pino, `packages/shared` Zod schemas + WCAG AA theme tokens).
2. `docker-compose.yml` (PostgreSQL 16, Redis 7, MinIO S3-compatible local storage).
3. Full Prisma schema migration (`database_design.md`) via `mylife_migrator`, provisioning `mylife_app` (`NOBYPASSRLS` + `FORCE ROW LEVEL SECURITY`) & `mylife_dispatcher` (`v_schedule_due_users` read-only view), monetary `CHECK` constraints, partial unique indexes, + seed script.
4. Auth endpoints & flows: Sign Up, Log In, Google PKCE Sign-In (`openid email profile`), Forgot Password, OTP Verification (HMAC-hashed, max 5 attempts), 15-min Access JWT + 30-day rotating `RefreshToken`.
5. R2/S3 private object storage service (`StoredObject` server-generated keys, upload size bounds, magic-byte MIME validation, and ClamAV/AV malware scan gate) for `S011` Profile Photo.
6. Mobile Design System (`Card`, `ProgressRing`, `ScreenState` loading/empty/error wrappers, `@gorhom/bottom-sheet`, 5-Tab Navigation Shell).

### Mandatory Testing Gates (Phase 0 Exit)
- **Unit:** Zod validation schemas, JWT/refresh-token rotation & reuse-detection tests, OTP rate-limit/attempt tests.
- **API Integration & Object Storage:** Auth lifecycle (`signup -> verify-otp -> login -> refresh -> revoke`), `/health/ready` Postgres/Redis check, **R2/S3 server-key generation, magic-byte MIME rejection, size-cap enforcement, and download blocked unless `scanStatus === 'CLEAN'`**, and verification that `mylife_app` fails closed on RLS tables when `app.current_user_id` is unset.
- **Mobile:** Expo Dev Client boots cleanly on Android/iOS; Auth & Onboarding flow persists `UserPreferences` & `ianaTimezone`.

---

## Phase 1 â€” Core Daily Loop: Dashboard, Daily Ops, Relationships & Briefing Engine
**Blueprint Coverage:** Section 03 (`S022`â€“`S031`), Section 04 (`S032`â€“`S039`), Section 09 (`S078`â€“`S087`), `S094` Routine Editor.  
**Depends On:** Phase 0.

### Deliverables
1. **Daily Operations (`S078`â€“`S087`):** Segmented Day/Week/Month/Timeline Planner, Tasks & Recurring RRULEs, Unified Reminders feed, Document Expiry (with R2/S3 scan upload), Subscription Tracker.
2. **Relationship Manager (`S032`â€“`S039`):** Contact tiers & cadences (Appa/Amma/Sister/Mentor), 1-tap Interaction Log, Birthday reminders, Follow-up Commitments (*"Call friend next Sunday"*).
3. **Life Intelligence Engine Core:**
   - 15-minute global BullMQ timezone dispatcher (`mylife_dispatcher` role) + per-user workers (`mylife_app` RLS-scoped).
   - `MORNING` (7 AM) & `NIGHT` (10 PM) briefing generator (LLM synthesis + deterministic template fallback) saved in `DailyBriefing` + atomic `NotificationOutbox` push delivery (`PENDING -> SENDING -> SENT`).
   - `13:00` Relationship overdue checker & daily Expiry/Subscription scanner.
   - **Pending Approvals Inbox (`S031`):** Approve/Reject/Edit UI + `AuditLog` entries.
4. **Main Dashboard (`S022`â€“`S030`):** Live Today cards, Daily Progress Ring, Notification Center, Global Search, AI Quick Actions sheet.
5. **Offline Sync:** Persisted TanStack Query cache + UUID `idempotencyKey` replay for offline task toggles & contact logs.

### Mandatory Testing Gates (Phase 1 Exit)
- **Cross-Tenant Isolation & IDOR (Full CRUD + RLS):** Automated integration suite creating User A & User B and verifying User B cannot **Create (cross-user composite FK spoofing, e.g., `InteractionLog` or `Commitment` referencing User A's `contactId`), Read, Update, or Delete** any Task, Contact, Commitment, Document, StoredObject, Briefing, or Approval; verify `mylife_app` RLS transaction scoping under pooled connections and `mylife_dispatcher` zero-PII isolation.
- **Worker/Queue, Outbox & State Machines:** Timezone boundary tests (IST `23:30` vs UTC), BullMQ custom `jobId` format validation (no colons), duplicate-briefing resilience across retries/job removal (`@@unique([userId, localDate, type])`), **`NotificationOutbox` atomic `PENDING -> SENDING -> SENT` idempotency across simulated mid-flight crashes**, nullable `idempotencyKey`/`dedupeKey` tests (`NULL` allowed vs `""` rejected), and invalid status-transition rejection tests (`PendingApproval`, `Commitment`, `StoredObject`).
- **Mobile E2E (Maestro):** Login $\rightarrow$ Create Task $\rightarrow$ Log Contact Interaction $\rightarrow$ Verify Dashboard progress ring updates.

---

## Phase 2 â€” Finance Manager & Personal Growth
**Blueprint Coverage:** Section 07 (`S060`â€“`S069`), Section 08 (`S070`â€“`S077`), `S097` Biometric Lock Shield.  
**Depends On:** Phase 1 (feeds Dashboard & Night Review).

### Deliverables
1. **Finance Manager (`S060`â€“`S069`):** Income/Expense/Investment/Saving transactions (`BigInt` minor units), Monthly Budget Planner with 80%/100% alert thresholds, Savings Goals rings, Investment Portfolio view, Spending Breakdown donut chart, **Loans & Debt Tracker (`S069`)**.
2. **Personal Growth (`S070`â€“`S077`):** Daily/Weekly/Monthly Goals (DSA, AI, English, Projects), Learning Roadmap milestones, `localDate`-accurate Habit Heatmap & Streaks, Study Planner, Weekly Productivity Report.
3. **Privacy Controls:** Biometric Lock (`expo-local-authentication`) + "Hide Balances" mode + `20:30` Finance Summary & `18:00` Learning Nudge workers.

### Mandatory Testing Gates (Phase 2 Exit)
- **Unit & Precision:** `BigInt` minor-unit financial math tests, **decimal-string API serialization & multi-currency precision tests (`INR: 2`, `JPY: 0`, `KWD: 3`) with zero floating-point arithmetic**, PostgreSQL monetary `CHECK` constraint rejection tests (`amount_minor <= 0`, `remaining_minor < 0`, invalid `currency`), streak calculation across midnight/timezone edges, budget alert threshold tests.
- **Integration & Isolation:** Offline duplicate-prevention test (`idempotencyKey` replay creates only 1 `Transaction` and 1 `HabitLog`) + cross-tenant CRUD & composite FK spoofing tests (`GoalMilestone`, `HabitLog`, `LearningSession`, `Transaction`, `LoanAccount`).
- **Accessibility/UI:** WCAG AA contrast verification on Finance/Growth charts and `<ScreenState>` empty/error states.

---

## Phase 3 â€” Career & Email Intelligence (Gmail + Google Calendar)
**Blueprint Coverage:** Section 05 (`S040`â€“`S049`), Onboarding `S015`â€“`S016` activation, `S095` Connected Accounts.  
**Depends On:** Phase 1 (Calendar, Tasks, `PendingApproval`, DomainEventDispatcher).

### Deliverables
1. **OAuth Vault & Sync (`S095`):** Incremental Google OAuth (`gmail.readonly`, `calendar.events`) with Envelope Encryption (`ENVELOPE_KMS`: per-record 256-bit DEK + KMS KEK) or explicitly flagged `DIRECT_AES_GCM` MVP (`kekKeyVersion = "v1"`, 96-bit IV, 128-bit auth tag), health/revocation UI, and key rotation support.
2. **2-Stage Gmail Pipeline:** Incremental `history.list` worker + Stage 1 keyword/domain filter + Stage 2 untrusted-data framing + strict JSON Schema + Zod validation + allowlisted `PendingApproval.actionType` enums.
3. **Career Module (`S040`â€“`S049`):** Email Intelligence feed, Interview Invitation modal, Job Tracker Kanban (`Applied` $\rightarrow$ `Offer`), Status Timeline, Assessment Deadline escalation alerts, Interview Prep (can suggest Study blocks into Growth), Follow-up suggestions, Career Analytics.
4. **Human-Approved Calendar Writes:** Detected interviews create `PendingApproval` items; tapping Approve writes the event to Google Calendar and schedules 24h-before + post-interview follow-up reminders.

### Mandatory Testing Gates (Phase 3 Exit)
- **Adversarial Prompt-Injection & Security:** Test suite feeding instruction overrides, JSON breakout payloads, unauthorized action requests, cross-user ID injection, and URL-exfiltration prompts into Gmail classification â€” verifying strict JSON Schema/Zod rejection, allowlisted actions only, and zero execution without `PendingApproval`.
- **Crypto & Rotation:** Separate rotation test suites for **`DIRECT_AES_GCM` (fresh 96-bit IV + `KEK_KEY_V1 -> KEK_KEY_V2` token re-encryption)** and **`ENVELOPE_KMS` (`KMS.ReEncrypt` DEK re-wrapping `v1 -> v2` without plaintext DEK exposure)**, plus auth-tag tamper rejection.
- **Integration & Cross-Tenant:** Mocked Gmail `history.list` sync $\rightarrow$ `CareerEmail` $\rightarrow$ `JobApplication` upsert $\rightarrow$ `PendingApproval` $\rightarrow$ Calendar write only after approval + composite FK spoofing tests on `CareerEmail` & `InterviewEvent`.
- **Note:** Prepare Google OAuth Consent Screen & CASA verification checklist if targeting >100 public users.

---

## Phase 4 â€” Health Manager (Health Connect & Apple HealthKit)
**Blueprint Coverage:** Section 06 (`S050`â€“`S059`), Onboarding `S017` activation.  
**Depends On:** Phase 0 (`expo-dev-client`) & Phase 1 (Domain Events).

### Deliverables
1. **Native Health Bridges (`S057`):** Android Health Connect (`react-native-health-connect`) & iOS HealthKit (`react-native-health`) incremental readers for Sleep, Steps, Heart Rate, Weight, Workouts, Blood Pressure.
2. **Manual Health Fallback (`S059`):** Sheet to log BP (systolic/diastolic), Weight, Sleep, and Workouts without a wearable.
3. **Health Visualizations (`S050`â€“`S058`):** Sleep bar chart vs. target, HR waveform/trend, Step ring, Weight line chart, Health Goals.
4. **Cross-Module Health Worker:** 7-day rolling sleep/activity analysis triggering wellness insights and optional Growth study-load adjustments (via `PendingApproval`).

### Mandatory Testing Gates (Phase 4 Exit)
- **Device Verification:** Tested on real Android device / Health Connect Toolbox emulator & iOS HealthKit simulator.
- **Unit:** 7-day rolling sleep deficit calculation & cooldown deduplication (max 1 alert per 48h).
- **Resilience:** Graceful UX when user denies partial permissions (e.g., grants Steps, denies Heart Rate).

---

## Phase 5 â€” AI Assistant, Voice, Smart Automation Rules & Production Hardening
**Blueprint Coverage:** Section 10 (`S088`â€“`S092`), Section 11 (`S096`, `S098`â€“`S102`).  
**Depends On:** Phases 1â€“4 (all modules populated).

### Deliverables
1. **AI Assistant Chat (`S088`) & Voice Assistant (`S089`):** PII-minimized cross-module context queries gated by `aiAllowFinance`/`aiAllowHealth`/`aiAllowEmail`, voice recording upload/transcription, and action proposals routed through `PendingApproval`.
2. **Smart Automation Rules (`S092`) & Recommendations (`S091`):** User-configurable trigger/condition/cooldown rules across modules.
3. **Privacy, Data Export & Idempotent Account Purge (`S096`, `S098`, `S102`):** Step-up OTP verification for async ZIP/JSON/CSV data export (presigned R2 link with `scanStatus === 'CLEAN'`) and zero-FK `AccountPurgeJob` + `PurgeRecoveryOutbox` workflow (session revocation, durable OAuth revocation, `User` hard purge leaving purge state intact, durable R2/S3 `users/{userId}/*` deletion + `ListObjectsV2` verification, and pseudonymized `ComplianceAuditEvent`).
4. **Billing & Support (`S099`â€“`S101`):** Plan/usage limits UI, diagnostic bundle, About/legal pages.
5. **Production Hardening:** Sentry PII scrubbing, BullMQ dead-letter monitoring, load test on 15-min dispatcher, EAS production Android (AAB) & iOS (IPA) store builds.

### Mandatory Testing Gates (Phase 5 Exit)
- **Security & Purge Verification:** Execute full [security_checklist.md](./security_checklist.md); test `AccountPurgeJob` + `PurgeRecoveryOutbox` survival & idempotent resumption after `User` row deletion (`DB_PURGED`) and simulated R2/OAuth failures, verify `ListObjectsV2` returns 0 remaining user keys, and verify `ComplianceAuditEvent` contains zero PII.
- **AI Adversarial & Privacy:** Verify per-module AI consent flags block unauthorized Finance/Health/Email context assembly and test AI Chat prompt-injection & cross-tenant `AiMessage`/`PendingApproval` composite FK constraints.
- **Load & Resilience:** Simulate 1,000+ users in 15-min dispatcher benchmark; verify zero duplicate push deliveries.
- **Release Regression:** Full Maestro E2E suite on EAS Preview build across all 5 tabs and Hub modules.
