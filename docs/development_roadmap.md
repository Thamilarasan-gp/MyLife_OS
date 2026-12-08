# My Life OS — Six-Phase Development Roadmap & Testing Gates

This roadmap ensures we never build 102 half-finished screens at once, guarantees zero dead UI in onboarding, enforces strict test gates before advancing phases, and follows the **Zero-Cost-First** strategy (**MongoDB Atlas M0 + Mongoose**, **local Docker Redis**, **local FS storage**, **Gemini free tier**).

---

## MVP Boundary Definition
- **MVP Scope = Phases 0 + 1 + 2 (Core Connected Daily OS):**
  Delivers Auth, Onboarding, Home Dashboard, Daily Ops (Planner/Tasks/Renewals/Expiries), Relationship Manager (Cadences/Logs/Commitments), Finance Manager (Expenses/Budgets/Savings/Loans), Personal Growth (Goals/Habits/Streaks), 7 AM/10 PM BullMQ Briefings, and Pending Approvals Inbox.
- **Post-MVP Expansion = Phases 3 + 4 + 5:**
  Gmail & Calendar OAuth + AI Career Classification (Phase 3), Android Health Connect / Apple HealthKit (Phase 4), Conversational AI Chat, Voice Assistant, Custom Automation Rules & Store Release (Phase 5).

---

## Phase 0 — Foundation, Auth, Core Onboarding & Design System
**Blueprint Coverage:** Section 01 (`S001`–`S009`), Section 02 Core (`S010`–`S014`, `S018`–`S021`), Shell (`S093` Hub, `S097` Lock placeholder).  
*(Note: `S015` Gmail, `S016` Calendar, `S017` Health Device in Onboarding display clean "Available after Phase 3/4 — Configure later in Settings" progressive states until enabled—no broken buttons.)*

### Deliverables
1. `pnpm` monorepo (`apps/mobile` with `expo-dev-client` Android-first + iOS config, `apps/api` Fastify + Mongoose + Pino, `packages/shared` Zod schemas + WCAG AA theme tokens).
2. Local `docker-compose.yml` for **Redis 7** (plus MongoDB Atlas M0 free-tier connection or optional local MongoDB replica set).
3. Mongoose schemas (`database_design.md`), tenant-isolation plugin, parent-ownership verification helpers, `TENANT_MODELS` purge registry, validators, partial unique indexes, TTL indexes, + seed script.
4. Auth endpoints & flows: Sign Up, Log In, Google PKCE Sign-In (`openid email profile`), Forgot Password, OTP Verification (HMAC-hashed, max 5 attempts), 15-min Access JWT + 30-day rotating `RefreshToken`.
5. `StorageProvider` abstraction (`LOCAL_FS` \$0 offline dev + **Cloudinary Free Plan** adapter for signed uploads/transformations/raw files): server-generated `publicId`s (`mylife_os/users/{userId}/...`), upload size bounds, format/MIME validation, `authenticated`/`private` delivery URLs, and 25-credit usage monitoring without exposing `CLOUDINARY_API_SECRET` to Expo.
6. Mobile Design System (`Card`, `ProgressRing`, `ScreenState` loading/empty/error wrappers, `@gorhom/bottom-sheet`, 5-Tab Navigation Shell).

### Mandatory Testing Gates (Phase 0 Exit)
- **Unit:** Zod validation schemas, JWT/refresh-token rotation & reuse-detection tests, OTP rate-limit/attempt tests, Mongoose tenant plugin negative test (rejects any query missing `userId`).
- **API Integration & Media Storage:** Auth lifecycle (`signup -> verify-otp -> login -> refresh -> revoke`), `/health/ready` MongoDB + Redis ping check, **`StorageProvider` server-key generation, signed upload parameter generation (no secret leak), format/MIME & size-cap enforcement, authenticated/private download gating (`scanStatus === 'CLEAN'`), and Cloudinary 25-credit warning threshold test**.
- **Mobile:** Expo Dev Client compiles cleanly on Android (and iOS config valid); Auth & Onboarding flow persists `UserPreferences` & `ianaTimezone`.

---

## Phase 1 — Core Daily Loop: Dashboard, Daily Ops, Relationships & Briefing Engine
**Blueprint Coverage:** Section 03 (`S022`–`S031`), Section 04 (`S032`–`S039`), Section 09 (`S078`–`S087`), `S094` Routine Editor.  
**Depends On:** Phase 0.

### Deliverables
1. **Daily Operations (`S078`–`S087`):** Segmented Day/Week/Month/Timeline Planner, Tasks & Recurring RRULEs, Unified Reminders feed, Document Expiry (with validated `StorageProvider` scan upload), Subscription Tracker.
2. **Relationship Manager (`S032`–`S039`):** Contact tiers & cadences (Appa/Amma/Sister/Mentor), 1-tap Interaction Log, Birthday reminders, Follow-up Commitments (*"Call friend next Sunday"*).
3. **Life Intelligence Engine Core (Zero-Cost Gemini + Fallback):**
   - 15-minute global BullMQ timezone dispatcher (minimal scheduling projection, zero PII).
   - `MORNING` (7 AM) & `NIGHT` (10 PM) briefing generator (Gemini free-tier synthesis with quota guard + deterministic template fallback) saved in `DailyBriefing` + atomic `NotificationOutbox` push delivery inside a MongoDB `withTransaction` session.
   - `13:00` Relationship overdue checker & daily Expiry/Subscription scanner.
   - **Pending Approvals Inbox (`S031`):** Approve/Reject/Edit UI + `AuditLog` entries.
4. **Main Dashboard (`S022`–`S030`):** Live Today cards, Daily Progress Ring, Notification Center, Global Search, AI Quick Actions sheet.
5. **Offline Sync:** Persisted TanStack Query cache + UUID `idempotencyKey` replay for offline task toggles & contact logs.

### Mandatory Testing Gates (Phase 1 Exit)
- **Cross-Tenant Isolation & IDOR (Full CRUD + Parent Ownership):** Automated integration suite creating User A & User B and verifying User B cannot **Create (cross-user parent reference spoofing, e.g., `InteractionLog` or `Commitment` referencing User A's `contactId`), Read, Update, or Delete** any Task, Contact, Commitment, Document, StoredObject, Briefing, or Approval; verify Mongoose tenant plugin fails closed when `userId` is omitted.
- **Worker/Queue, Outbox, Quota & State Machines:** Timezone boundary tests (IST `23:30` vs UTC), BullMQ custom `jobId` format validation (no colons), duplicate-briefing resilience across retries/job removal (`{ userId, localDate, type }` unique index `11000`), **`NotificationOutbox` atomic `PENDING -> SENDING -> SENT` idempotency across simulated mid-flight crashes**, Gemini `429` quota circuit-breaker + template fallback test, nullable `idempotencyKey`/`dedupeKey` tests (`null`/`undefined` allowed vs `""` rejected), and invalid status-transition rejection tests.
- **Mobile E2E (Maestro):** Login $\rightarrow$ Create Task $\rightarrow$ Log Contact Interaction $\rightarrow$ Verify Dashboard progress ring updates.

---

## Phase 2 — Finance Manager & Personal Growth
**Blueprint Coverage:** Section 07 (`S060`–`S069`), Section 08 (`S070`–`S077`), `S097` Biometric Lock Shield.  
**Depends On:** Phase 1 (feeds Dashboard & Night Review).

### Deliverables
1. **Finance Manager (`S060`–`S069`):** Income/Expense/Investment/Saving transactions (MongoDB `Int64`/`BigInt` minor units + decimal-string DTOs), Monthly Budget Planner with 80%/100% alert thresholds, Savings Goals rings, Investment Portfolio view, Spending Breakdown donut chart, **Loans & Debt Tracker (`S069`)**.
2. **Personal Growth (`S070`–`S077`):** Daily/Weekly/Monthly Goals (DSA, AI, English, Projects), Learning Roadmap milestones, `localDate`-accurate Habit Heatmap & Streaks, Study Planner, Weekly Productivity Report.
3. **Privacy Controls:** Biometric Lock (`expo-local-authentication`) + "Hide Balances" mode + `20:30` Finance Summary & `18:00` Learning Nudge workers.

### Mandatory Testing Gates (Phase 2 Exit)
- **Unit & Precision:** `BigInt` minor-unit financial math tests, **decimal-string API serialization & multi-currency precision tests (`INR: 2`, `JPY: 0`, `KWD: 3`) with zero floating-point arithmetic**, Mongoose monetary validator rejection tests (`amountMinor <= 0`, `remainingMinor < 0`, invalid `currency`), streak calculation across midnight/timezone edges, budget alert threshold tests.
- **Integration & Isolation:** Offline duplicate-prevention test (`idempotencyKey` replay creates only 1 `Transaction` and 1 `HabitLog`) + cross-tenant CRUD & parent-ownership spoofing tests (`GoalMilestone`, `HabitLog`, `LearningSession`, `Transaction`, `LoanAccount`).
- **Accessibility/UI:** WCAG AA contrast verification on Finance/Growth charts and `<ScreenState>` empty/error states.

---

## Phase 3 — Career & Email Intelligence (Gmail + Google Calendar)
**Blueprint Coverage:** Section 05 (`S040`–`S049`), Onboarding `S015`–`S016` activation, `S095` Connected Accounts.  
**Depends On:** Phase 1 (Calendar, Tasks, `PendingApproval`, DomainEventDispatcher).

### Deliverables
1. **OAuth Vault & Sync (`S095`):** Incremental Google OAuth (`gmail.readonly`, `calendar.events`) encrypted at \$0 via **`DIRECT_AES_GCM`** (`KEK_KEY_V1`, 96-bit IV, 128-bit auth tag, upgradeable to paid KMS `ENVELOPE_KMS` later), health/revocation UI, and key rotation script.
2. **2-Stage Gmail Pipeline:** Incremental `history.list` worker + Stage 1 keyword/domain filter + Stage 2 untrusted-data framing + strict Gemini JSON Schema + Zod validation + allowlisted `PendingApproval.actionType` enums + 500-char snippet cap (preserving Atlas M0 512 MB limit).
3. **Career Module (`S040`–`S049`):** Email Intelligence feed, Interview Invitation modal, Job Tracker Kanban (`Applied` $\rightarrow$ `Offer`), Status Timeline, Assessment Deadline escalation alerts, Interview Prep, Follow-up suggestions, Career Analytics.
4. **Human-Approved Calendar Writes:** Detected interviews create `PendingApproval` items; tapping Approve writes the event to Google Calendar and schedules 24h-before + post-interview follow-up reminders.

### Mandatory Testing Gates (Phase 3 Exit)
- **Adversarial Prompt-Injection & Security:** Test suite feeding instruction overrides, JSON breakout payloads, unauthorized action requests, cross-user ID injection, and URL-exfiltration prompts into Gmail classification — verifying strict JSON Schema/Zod rejection, allowlisted actions only, and zero execution without `PendingApproval`.
- **Crypto & Rotation:** `DIRECT_AES_GCM` roundtrip, auth-tag tamper rejection, and `KEK_KEY_V1 -> KEK_KEY_V2` fresh-IV rotation tests (plus `ENVELOPE_KMS` interface tests if enabled).
- **Integration & Cross-Tenant:** Mocked Gmail `history.list` sync $\rightarrow$ `CareerEmail` $\rightarrow$ `JobApplication` upsert $\rightarrow$ `PendingApproval` $\rightarrow$ Calendar write only after approval + parent-ownership spoofing tests on `CareerEmail` & `InterviewEvent`.
- **Zero-Cost Limit Note:** Operate under Google OAuth Testing Mode (up to 100 test users at \$0); public release >100 users requires paid Google CASA verification.

---

## Phase 4 — Health Manager (Health Connect & Apple HealthKit)
**Blueprint Coverage:** Section 06 (`S050`–`S059`), Onboarding `S017` activation.  
**Depends On:** Phase 0 (`expo-dev-client`) & Phase 1 (Domain Events).

### Deliverables
1. **Native Health Bridges (`S057`):** Android Health Connect (`react-native-health-connect`) & iOS HealthKit (`react-native-health`) incremental readers for Sleep, Steps, Heart Rate, Weight, Workouts, Blood Pressure.
2. **Manual Health Fallback (`S059`):** Sheet to log BP (systolic/diastolic), Weight, Sleep, and Workouts without a wearable.
3. **Health Visualizations (`S050`–`S058`):** Sleep bar chart vs. target, HR waveform/trend, Step ring, Weight line chart, Health Goals.
4. **Cross-Module Health Worker:** 7-day rolling sleep/activity analysis triggering wellness insights and optional Growth study-load adjustments (via `PendingApproval`).

### Mandatory Testing Gates (Phase 4 Exit)
- **Device Verification:** Tested on real Android device / Health Connect Toolbox emulator (\$0). *(iOS physical-device HealthKit requires paid Apple Developer Account \$99/yr).*
- **Unit:** 7-day rolling sleep deficit calculation & cooldown deduplication (max 1 alert per 48h).
- **Resilience:** Graceful UX when user denies partial permissions (e.g., grants Steps, denies Heart Rate).

---

## Phase 5 — AI Assistant, Voice, Smart Automation Rules & Production Hardening
**Blueprint Coverage:** Section 10 (`S088`–`S092`), Section 11 (`S096`, `S098`–`S102`).  
**Depends On:** Phases 1–4 (all modules populated).

### Deliverables
1. **AI Assistant Chat (`S088`) & Voice Assistant (`S089`):** PII-minimized cross-module context queries gated by `aiAllowFinance`/`aiAllowHealth`/`aiAllowEmail`, Gemini free-tier quota guard + graceful fallback UI, on-device speech dictation (\$0), and action proposals routed through `PendingApproval`.
2. **Smart Automation Rules (`S092`) & Recommendations (`S091`):** User-configurable trigger/condition/cooldown rules across modules.
3. **Privacy, Data Export & Idempotent Account Purge (`S096`, `S098`, `S102`):** Step-up OTP verification for async ZIP/JSON/CSV data export (`StorageProvider` private/signed download with `scanStatus === 'CLEAN'`) and zero-cascade `AccountPurgeJob` + `PurgeRecoveryOutbox` workflow (session revocation, durable OAuth revocation, explicit `deleteMany` across every model in `TENANT_MODELS`, durable `LOCAL_FS` + Cloudinary `delete_resources_by_prefix` cleanup + orphaned `PENDING_UPLOAD` pruning, and pseudonymized `ComplianceAuditEvent`).
4. **Quota & Support (`S099`–`S101`):** Free-tier usage/quota visibility (`S099`), diagnostic bundle, About/legal pages.
5. **Production Hardening:** Pino log redaction, BullMQ dead-letter & M0 512 MB storage monitoring, local Android release APK build (`\$0`; Play Store `\$25` / App Store `\$99/yr` only upon explicit user approval).

### Mandatory Testing Gates (Phase 5 Exit)
- **Security & Purge Verification:** Execute full [security_checklist.md](./security_checklist.md); verify CI test that `TENANT_MODELS` matches 100% of `mongoose.modelNames()`; test `AccountPurgeJob` + `PurgeRecoveryOutbox` survival & idempotent resumption after `User` deletion (`DB_PURGED`) and simulated Cloudinary/OAuth failures, verifying 0 remaining user docs & 0 remaining assets, and zero PII in `ComplianceAuditEvent`.
- **AI Adversarial, Quota & Privacy:** Verify per-module AI consent flags block unauthorized Finance/Health/Email context assembly; test Gemini `429` quota fallback UX; test AI Chat prompt-injection & cross-tenant `AiMessage`/`PendingApproval` ownership checks.
- **Load & Resilience:** Benchmark 15-min dispatcher + TTL index pruning within Atlas M0 limits; verify zero duplicate push deliveries.
- **Release Regression:** Full Maestro E2E suite on Android `expo-dev-client` preview build across all 5 tabs and Hub modules.
