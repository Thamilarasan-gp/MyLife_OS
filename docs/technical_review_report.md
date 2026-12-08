# My Life OS â€” Complete Technical, Product, Security & Architecture Review

**Reviewed Plan:** `implementation_plan.md` (v1 draft — superseded by [implementation_plan_v2.md](./implementation_plan_v2.md))  
**Visual Reference:** Blueprint `v2.4 Production Spec` (11 Functional Modules, iOS 17 Design System)  
**Reviewers:** Senior Software Architect â€¢ Product Manager â€¢ Security Engineer â€¢ Principal React Native Developer  
**Verdict:** **B. APPROVED WITH CHANGES** â€” Strong core stack and product vision, but **8 CRITICAL** and **16 HIGH** findings must be corrected in the plan before Phase 0 scaffolding begins.

---

## Executive Summary & Verdict

The core stack (**React Native + Expo**, **Expo Router**, **Fastify + TypeScript**, **PostgreSQL + Prisma**, **Redis + BullMQ**) is well-matched for a solo/small-team production build without premature microservices overhead. However, the initial plan has **critical gaps** in:
1. **BullMQ timezone scheduling** (per-user cron jobs do not scale and risk duplicate briefings).
2. **Security & privacy fundamentals** (missing token encryption at rest, refresh-token rotation/revocation, PII minimization before LLM calls, prompt-injection defense on untrusted Gmail input, and missing `PendingApproval` workflow UI).
3. **Database modeling** (missing UTC vs. `localDate` separation, idempotency keys, soft-delete vs. hard-purge separation, `AuditLog`, `UserDevice`, `RefreshToken`, `Loan`/`Debt`, `DailyBriefing`, and `AiMessage` tables).
4. **React Native / Expo feasibility** (using `react-native-mmkv` breaks Expo Go; 7 bottom tabs violates mobile navigation ergonomics; onboarding Phase 0 references Phase 3/4 integrations).

---

## 1. Architecture Review

### Technology Compatibility Assessment
The stack works cohesively around **TypeScript end-to-end**, allowing `packages/shared` (Zod schemas, DTOs, enum types) to validate both mobile forms and Fastify endpoints.

### Findings

| Severity | Finding & Reasoning | Required Fix |
| :--- | :--- | :--- |
| **CRITICAL** | **Unsustainable BullMQ Per-User Cron Design:** Scheduling individual repeatable cron jobs per user/timezone in Redis explodes memory/key management and causes missed or double runs across DST/timezone changes. | Replace per-user crons with a **15-minute global dispatcher job** querying `UserPreferences` where `nextMorningBriefAt <= now()` (indexed), enqueueing an idempotent job keyed by `briefing:{userId}:{type}:{localDate}`. |
| **CRITICAL** | **No Object Storage Layer:** Blueprint Section 02 (`Profile Photo`), Section 09 (`Document Expiry` â€” licence/passport scans), and Section 10 (`Voice Assistant` audio) require binary storage, which is absent from the stack. | Add **S3-compatible object storage** (Cloudflare R2 or AWS S3) accessed via short-lived **presigned upload/download URLs** from Fastify. Never store blobs in PostgreSQL. |
| **HIGH** | **Expo Go vs. Native Modules (`MMKV`, `Health Connect`, `Skia`) Trap:** `react-native-mmkv` uses Nitro/JSI and **crashes in Expo Go**. `Health Connect` and `HealthKit` also require native binaries. | Decide cleanly upfront: use **Expo Development Builds (`expo-dev-client` + EAS)** from Phase 0, OR abstract local storage behind an adapter using `expo-secure-store` + `AsyncStorage` until Phase 4. *(Recommended: `expo-dev-client` from Phase 0 for Android/iOS, keeping Fast Refresh).* |
| **HIGH** | **Gmail Real-Time Sync & Google Verification Risk:** Gmail `users.watch` requires Google Cloud Pub/Sub setup, and production `gmail.readonly` is a **Google Restricted Scope** requiring formal security verification (CASA) before public release. | Implement **incremental `history.list` sync** storing `lastHistoryId` on `ConnectedAccount` (works in dev/test mode with up to 100 test users immediately) + optional Pub/Sub webhook handler, with exponential backoff on 429/403 quotas. |
| **HIGH** | **Missing Push Token & Multi-Device Lifecycle:** `expo-notifications` tokens rotate and expire across devices; single-string storage breaks multi-device notifications. | Add `UserDevice` table (`expoPushToken`, `platform`, `timezone`, `lastActiveAt`, `revokedAt`) and an asynchronous receipt-checker worker to deactivate `DeviceNotRegistered` tokens. |
| **MEDIUM** | **Offline Mutation Duplication Risk:** TanStack Query offline persistence without request idempotency can create duplicate expenses, habit logs, or interactions when reconnecting. | Require a client-generated UUID `idempotencyKey` header/field on all create mutations (`POST /transactions`, `/habits/log`, `/interactions`). |

---

## 2. Product & Feature Review (11 Modules / 102 Blueprint Screens)

### Workflow & Connectivity Audit
The cross-module value proposition (*Email $\rightarrow$ Career $\rightarrow$ Calendar $\rightarrow$ Reminder*; *Contact Cadence $\rightarrow$ Nudge $\rightarrow$ Log*) is strong, but several **navigation, completeness, and duplication** issues exist:

| Severity | Finding & Reasoning | Required Fix |
| :--- | :--- | :--- |
| **CRITICAL** | **Missing "Pending Approvals / AI Action Queue" Screen:** The product rule explicitly forbids automatic execution of sensitive actions without user approval, yet no dedicated UI exists to review, edit, approve, or reject queued AI actions (calendar adds, detected expenses, message drafts). | Add a **Pending Approvals Inbox** screen (accessible from Dashboard banner, Notification Center, and AI Hub) with 1-tap `Approve`, `Edit & Approve`, or `Reject`. |
| **HIGH** | **7 Bottom Tabs Breaks Mobile Ergonomics:** Initial plan mapped `index`, `relationships`, `career`, `health`, `finance`, `growth`, `ops` directly under `app/(tabs)/`. Seven tabs clip on phones and violate iOS HIG (max 5). | Use a **5-Tab Shell**: `Home` (Dashboard) â€¢ `Planner` (Daily Ops & Calendar) â€¢ `AI` (Center floating/accent tab for Assistant & Approvals) â€¢ `Finance` â€¢ `Hub` (1-tap grid + pinned shortcuts to **Relationships**, **Career**, **Health**, **Growth**). |
| **HIGH** | **Missing Essential App Store & Lifecycle Screens:** Blueprint (`94` drawn frames vs. `102` spec) omits several production-mandatory screens: (1) Post-onboarding **Routine & Target Editor**, (2) **Connected Accounts & Integration Health** (token expiry/re-auth), (3) **Account Deletion Confirmation** (Apple/Google store requirement), (4) **Biometric Lock / Privacy Shield**, (5) **Manual Health Entry** (for users without a smartwatch/BP cuff sync). | Add these 5 screens explicitly into Sections 06 & 11 routes (bringing realized interactive views + sheets to full parity with the 102-screen scope). |
| **MEDIUM** | **Fragmented Reminder Concepts Across 4 Modules:** Reminders appear in Section 03 (`Important Reminders`), Section 04 (`Follow-up Scheduler`), Section 05 (`Assessment Deadline Tracker`), and Section 09 (`Reminders Management`). | Back all time-sensitive items with a **Unified Feed Query** (`Today/Upcoming` aggregator across Tasks, Commitments, Deadlines, Renewals, Expiries) while keeping creation/editing inside each module. |
| **MEDIUM** | **102 Full-Screen Pushes vs. Native Bottom Sheets:** Treating `Add Contact`, `Add Transaction`, `Task Creation`, and `AI Quick Actions` as full page pushes slows down daily logging. | Implement creation/quick-action screens as **modal bottom sheets** (`@gorhom/bottom-sheet`) and consolidate `Calendar Month / Week / Timeline` via a **segmented control** on the Planner screen. |
| **LOW** | **Section 10 vs. Section 11 Labeling Overlap:** Blueprint groups AI Assistant/Voice/Automation inside Section 11's row. | Split cleanly in code into `features/ai` (Section 10: Chat, Voice, Briefing Config, Recommendations, Rules) and `features/settings` (Section 11: Privacy, Export, Billing, Support, About). |

---

## 3. Database Review (PostgreSQL + Prisma)

| Severity | Finding & Reasoning | Required Fix |
| :--- | :--- | :--- |
| **CRITICAL** | **No Defense-in-Depth Multi-User Isolation:** Child tables without direct `userId` (or endpoints querying by `id` alone) risk IDOR vulnerabilities across users. | Enforce `userId` column on **every** domain table (including `InteractionLog`, `HabitLog`, `BudgetCategory`), enforce `where: { id, userId }` in a centralized repository/Prisma extension, and add compound unique constraints `(id, userId)`. |
| **CRITICAL** | **UTC vs. Local Date Corruption:** Daily habits, health summaries, and morning briefings break near midnight if stored only as UTC `timestamp`. | Add `ianaTimezone` on `User` and store an explicit `localDate` (`@db.Date`, e.g., `2026-12-08`) on `HealthMetricDaily`, `HabitLog`, `DailyBriefing`, and `LearningSession`. |
| **CRITICAL** | **Missing Core Auth, AI, Briefing, & Debt Tables:** Initial schema omitted `RefreshToken`, `OtpVerification`, `UserDevice`, `DailyBriefing`, `AiConversation`, `AiMessage`, `AuditLog`, `LoanAccount`, `InvestmentHolding`, and `GoalMilestone`. | Add all 10 tables in `schema.prisma` before Phase 0 migration. |
| **HIGH** | **Soft-Delete vs. Hard-Delete (GDPR/App Store) Ambiguity:** Financial/task records need soft-delete (`deletedAt`) for undo & sync tombstones, whereas `Delete Account` must permanently purge PII. | Add `deletedAt DateTime?` to user-editable domain entities; implement a dedicated `AccountPurgeService` transaction + S3 cleanup job for hard account deletion. |
| **HIGH** | **Missing Idempotency & Performance Indexes:** High-frequency queries (`Dashboard`, `Budget totals`, `1 PM Relationship check`) will table-scan without targeted composite indexes. | Add `idempotencyKey` unique constraints (`(userId, idempotencyKey)`) and composite indexes: `(userId, deletedAt, dueAt)`, `(userId, nextContactAt)`, `(userId, type, occurredAt DESC)`, `(userId, gmailMessageId)`. |
| **MEDIUM** | **Unbounded Table Growth (Retention Missing):** `NotificationLog`, `AiMessage`, `AuditLog`, and `OtpVerification` grow indefinitely. | Add scheduled BullMQ retention cleanup: `OtpVerification` (>24h), `NotificationLog` (>90d), expired `PendingApproval` (>30d), and configurable `AiMessage` retention. |

---

## 4. AI & Automation Review (Life Intelligence Engine)

| Severity | Finding & Reasoning | Required Fix |
| :--- | :--- | :--- |
| **CRITICAL** | **Prompt Injection via Untrusted Gmail Emails:** Feeding raw external emails directly into an LLM without isolation allows malicious senders to hijack classification or trigger rules. | Frame email text as strictly untrusted `<email_content>` data, enforce **JSON Schema structured outputs** with strict enum/confidence validation, and **never** let raw LLM output execute actions directlyâ€”route through deterministic rule validation + `PendingApproval`. |
| **CRITICAL** | **Missing Event Contract & Cooldown / Deduplication:** Without normalized domain events and cooldowns, repeated health syncs or email retries spam users with identical alerts. | Introduce a typed **Domain Event Dispatcher** (`email.classified`, `health.synced`, `transaction.created`, `commitment.overdue`) with `dedupeKey` + per-rule `cooldownHours` (e.g., max 1 sleep-deficit alert per 48h). |
| **HIGH** | **LLM Cost & Latency Control:** Running an LLM on every incoming email or every dashboard open is expensive and slow. | Add a **2-stage Career Email Pipeline**: Stage 1 deterministic keyword/domain filter (zero cost) $\rightarrow$ Stage 2 LLM structured extraction only for candidate career emails; persist `DailyBriefing` snapshots in PostgreSQL. |
| **HIGH** | **Cross-Module Intelligence Specification:** Initial plan listed isolated workers rather than cross-module synthesis. | Implement cross-module resolvers: (1) Interview email $\rightarrow$ Calendar conflict check + Study Prep task suggestion; (2) 7-day sleep < target $\rightarrow$ suggest rescheduling heavy evening study blocks; (3) Subscription renewal in 3d $\rightarrow$ cross-check monthly budget headroom. |
| **MEDIUM** | **LLM Timeout / Failure Resilience:** External AI API outages must not break the 7 AM Morning Briefing. | Configure BullMQ retries (`attempts: 3`, exponential backoff) + **deterministic template fallback** so the user still receives their 7 AM task/calendar/career summary if the LLM fails. |

---

## 5. Security & Privacy Review

| Severity | Finding & Reasoning | Required Fix |
| :--- | :--- | :--- |
| **CRITICAL** | **Plaintext OAuth Tokens & Secret Handling:** Storing Gmail/Calendar refresh tokens unencrypted exposes full inbox/calendar access on any DB leak. | Encrypt `accessToken` and `refreshToken` using **AES-256-GCM envelope encryption** (with key version prefix `v1:...` for rotation) stored in `ConnectedAccount`. |
| **CRITICAL** | **PII Leakage to Third-Party LLM Providers:** Sending raw financial transactions, medical BP/HR data, or full contact phone numbers/emails to external LLMs violates least-privilege privacy. | Build a **Privacy Redaction / Minimizer Layer** before every LLM call (strip phone numbers, account numbers, exact street addresses; send aggregated financial/health summaries), use paid zero-retention API tiers, and add **per-module AI consent toggles** (`aiAllowFinance`, `aiAllowHealth`, `aiAllowEmail`). |
| **CRITICAL** | **Missing JWT Refresh Rotation & Revocation:** Long-lived access tokens cannot be revoked on device loss or password reset. | Use **15-minute Access JWTs** + **30-day rotating opaque Refresh Tokens** (SHA-256 hashed in `RefreshToken` table, reuse-detection invalidating the token family). |
| **HIGH** | **Over-Privileged Google OAuth Scopes:** Requesting broad Gmail modify/send scopes risks data safety and Google rejection. | Request **minimum scopes**: `gmail.readonly` + `calendar.events` only when user connects each integration (incremental authorization, PKCE code flow, server-side token exchange). |
| **HIGH** | **Sensitive Finance/Health Screen Exposure:** Anyone picking up an unlocked phone can view salary, investments, loans, and BP records. | Implement optional **Biometric App Lock / Module Lock** (`expo-local-authentication`), "Hide Balances" toggle, and screenshot/app-switcher masking on sensitive screens. |
| **HIGH** | **Auth Brute-Force & Account Deletion Safety:** OTP verification and login endpoints are prime brute-force targets; account deletion needs step-up proof. | Enforce Redis-backed rate limits (`@fastify/rate-limit`), hash OTPs with HMAC-SHA256 (max 5 attempts, 10m expiry), and require **fresh OTP/re-auth** before `DELETE /api/v1/account` or `POST /api/v1/export`. |
| **MEDIUM** | **Audit Logging for AI & Sensitive Access:** Users need transparency into what the AI read or queued. | Log all OAuth connections, AI rule triggers, `PendingApproval` decisions, data exports, and deletions in an append-only `AuditLog`. |

---

## 6. Development Roadmap Review

### Phase Dependency & MVP Evaluation
- **Flaw in Original Phase 0:** Putting `Connect Gmail`, `Calendar Sync`, and `Health Sync` onboarding screens in Phase 0 creates dead UI until Phases 3 & 4.
- **Flaw in Testing:** No unit, API integration, or mobile E2E verification gates were defined per phase.
- **MVP Scope Adjustment:** A true **My Life OS MVP** must prove *connected daily intelligence*, not just static forms. That means MVP = **Auth + Core Onboarding + Home Dashboard + Daily Ops + Relationships + Quick Finance/Habit Check-in + Automated 7 AM/10 PM Briefings** (Phases 0â€“2 streamlined), while **Gmail AI (Phase 3)**, **Health Connect (Phase 4)**, and **Voice/Custom Rule Builder (Phase 5)** follow cleanly.

### Corrected 6-Phase Sequence
1. **Phase 0 â€” Foundation, Auth & Design System:** Monorepo (`pnpm` + `apps/mobile` with `expo-dev-client` + `apps/api` + `packages/shared`), Postgres + Redis Docker, complete Prisma schema v2, Auth (Email/OTP + Google Sign-In + Refresh rotation), Core Onboarding (Profile, Routine/Timezone, Priorities, Notifications, Privacy Consent), UI Kit + 5-Tab Navigation Shell.
   *Test Gate:* Auth/JWT/OTP integration tests, Zod schema unit tests, Expo navigation & token-refresh smoke test.
2. **Phase 1 â€” Core Daily OS (Dashboard, Daily Ops, Relationships & Briefing Engine):** Planner (Day/Week/Month segmented view), Tasks/Reminders/Recurring, Document Expiry & Subscription Tracker, Relationship Manager (Cadences, Interaction History, Commitments), BullMQ 15-min timezone dispatcher, 7 AM/10 PM Briefings (deterministic + AI synthesis), Pending Approvals Inbox.
   *Test Gate:* BullMQ idempotency & timezone-boundary tests, IDOR isolation tests across 2 test users, Maestro E2E for task + contact check-in.
3. **Phase 2 â€” Finance & Personal Growth:** Income/Expense/Investment/Loan tracking, Monthly Budgets, Savings Goals, Donut/Area charts, Habit Tracker heatmap, Streaks, Study Planner, Weekly Productivity & Financial Reports, Biometric lock for Finance.
   *Test Gate:* Precision decimal arithmetic tests (store currency in minor units/integer paise/cents or `Decimal(14,2)` â€” **never float!**), chart rendering tests.
4. **Phase 3 â€” Career & Email Intelligence (Gmail + Calendar):** Incremental OAuth consent in Onboarding/Settings, AES-256-GCM token vault, 2-stage Gmail Sync Worker + prompt-injection-safe LLM classifier, Job Kanban, Assessment Deadlines, Interview Prep, Calendar suggestion $\rightarrow$ `PendingApproval` $\rightarrow$ Google Calendar event creation.
   *Test Gate:* Mocked Gmail `history.list` + prompt-injection adversarial tests + approval-gate enforcement tests.
5. **Phase 4 â€” Health Manager (Health Connect & HealthKit):** Android Health Connect + iOS HealthKit sync service, manual entry fallback (BP/Weight/Workouts), Sleep/HR/Steps/Weight/BP visualizations, 7-day rolling health insight worker.
   *Test Gate:* Physical device test (Health Connect emulator/device), 7-day rolling-average calculation unit tests, permission-denied graceful fallback tests.
6. **Phase 5 â€” AI Assistant, Voice, Smart Automation Rules & Production Hardening:** Cross-module AI Chat (PII-minimized RAG/tool calls), Voice Assistant (speech-to-text + response), Smart Automation Rules configurator, Full JSON/CSV Data Export, Account Hard-Deletion flow, Sentry/Pino observability, EAS Production Store builds.
   *Test Gate:* Full security checklist audit, export/deletion verification, EAS release candidate regression suite.

---

## 7. Code Quality & Project Structure Review

| Severity | Finding & Reasoning | Required Fix |
| :--- | :--- | :--- |
| **HIGH** | **Unstructured Mobile `components/` Directory:** Mixing 102 screens of domain widgets into one `components/` folder causes circular imports and poor maintainability. | Adopt **feature-sliced folders**: `src/design-system/` (pure UI primitives), `src/features/<module>/` (screens, hooks, API queries), and keep `app/` strictly as thin Expo Router wrappers. |
| **HIGH** | **Missing Centralized Error, Logging & Env Validation:** Unhandled Prisma/Zod errors leak stack traces or fail silently. | Add Fastify global error handler (`{ error: { code, message, requestId } }`), Pino log redaction (`password`, `token`, `otp`, `authorization`), Zod startup env validation, and `/health/live` + `/health/ready`. |
| **MEDIUM** | **Financial Precision Bug Risk:** Plan did not specify numeric types for money. | Mandate integer minor units (`amountMinor Int` e.g., paise/cents) or Prisma `Decimal(14, 2)` + `currency String` across DB and `packages/shared` â€” **never JS floats** for storage. |
| **LOW** | **Package Manager & Monorepo Tooling Unspecified:** `npm/pnpm` left undecided. | Standardize on **pnpm workspaces** (fast, strict phantom-dependency prevention) with shared `tsconfig.base.json`, ESLint, Prettier, and Vitest/Jest. |

---

## 8. UI/UX Quality Review

| Severity | Finding & Reasoning | Required Fix |
| :--- | :--- | :--- |
| **HIGH** | **WCAG Contrast Issues in Blueprint Palette:** Bright Cyan and Amber text on white cards fails WCAG AA readability (4.5:1) when used for body/status labels. | Use **darker accessible text variants** (e.g., `#0369A1` Cyan-700, `#B45309` Amber-700, `#047857` Emerald-700) for labels while keeping vibrant palette hues for fills, progress rings, and icon backgrounds. |
| **HIGH** | **Missing Loading, Empty, Error & Offline States:** Blueprint frames show populated happy-path data only. | Define standardized `<ScreenState>` wrappers in `src/design-system/` for Skeleton loading, actionable Empty States (with 1-tap sample/CTA), Error retry banners, and Offline mode indicator. |
| **MEDIUM** | **List Performance at Scale:** Standard `ScrollView` or `FlatList` janks on long transaction, email, or contact histories. | Use `@shopify/flash-list` for Transactions, Emails, Contacts, and Notifications, and `react-native-reanimated` for 60fps progress rings and bottom sheets. |

---

## 9. Final Technical Assessment & Corrected Implementation Plan (v2.0)

### 1. Overall Architecture Assessment
Strong, pragmatic, production-capable architecture well-suited to an AI-powered personal OS without unnecessary enterprise complexity. Switching the mobile client to React Native (Expo) + TypeScript unlocks end-to-end type safety with Fastify and `packages/shared`.

### 2. Critical Issues That Must Be Fixed Before Implementation
1. Replace per-user BullMQ crons with a **15-minute timezone-aware dispatcher** + idempotency keys.
2. Add **AES-256-GCM envelope encryption** for all OAuth tokens (`ConnectedAccount`).
3. Add **Refresh Token rotation/revocation** (`RefreshToken`), `UserDevice`, `OtpVerification`, `AuditLog`.
4. Add **PII minimization + per-module AI toggles + prompt-injection framing** for LLM calls.
5. Add explicit **Pending Approvals Inbox** screen & backend table (`PendingApproval`) enforcing human-in-the-loop.
6. Fix PostgreSQL schema for **multi-user isolation (`userId` on every table)**, **`localDate` vs UTC**, **money precision**, and **soft-delete vs. hard-purge**.
7. Add **S3/R2 object storage** via presigned URLs for photos, document scans, and voice audio.
8. Resolve **Expo Go vs `expo-dev-client`** boundary upfront and switch from 7 tabs to a **5-Tab + Hub** navigation shell.

### 3. Final Recommended Technology Stack
- **Monorepo:** `pnpm` workspaces (`apps/mobile`, `apps/api`, `packages/shared`)
- **Mobile:** React Native + Expo SDK (TypeScript) + `expo-dev-client`, **Expo Router**, **NativeWind**, **Reanimated**, **FlashList**, **@gorhom/bottom-sheet**, **Victory Native / react-native-svg**, **TanStack Query** (persisted) + **Zustand**, **expo-secure-store** + **MMKV**, **expo-local-authentication**, **expo-notifications**
- **Backend:** **Node.js + TypeScript**, **Fastify** (with Pino logger, `@fastify/rate-limit`, Zod type provider), **PostgreSQL + Prisma**, **Redis + BullMQ**
- **Storage & Infra:** Docker Compose (local Postgres + Redis), **Cloudflare R2 / AWS S3** (presigned URLs), **Sentry**
- **AI & Integrations:** **Google Gemini API** (or OpenAI) with strict JSON structured outputs; **Gmail API** (`gmail.readonly`, incremental `historyId`); **Google Calendar API**; **Android Health Connect** & **Apple HealthKit**

### 4. Estimated Complexity & Major Risks
- **Overall Complexity:** **High** (11 distinct domains + 4 native/OAuth integrations + proactive AI engine).
- **Top 3 Risks:**
  1. **Google Restricted Scope Verification (CASA)** for `gmail.readonly` when moving beyond 100 test users to public Play/App Store release.
  2. **Scope Creep Across 102 Screens** leading to half-finished modules if phases aren't strictly gated.
  3. **Notification Fatigue** if briefings, cadences, health alerts, and deadlines aren't consolidated and cooldown-throttled.

### 5. Final Implementation Readiness Assessment
- **Readiness:** **Ready for Phase 0 ONLY after adopting Corrected Plan v2.0 below.**

---

## Corrected Implementation Plan (v2.0 Delta Summary)

1. **Navigation:** 5 bottom tabs (`Home`, `Planner`, `AI`, `Finance`, `Hub`) + unified modal/sheet system covering all 102 blueprint views cleanly without tab crowding.
2. **Database:** Add `UserDevice`, `RefreshToken`, `OtpVerification`, `DailyBriefing`, `AiConversation`, `AiMessage`, `AuditLog`, `LoanAccount`, `InvestmentHolding`, `GoalMilestone`, `PendingApproval`; add `userId`, `localDate`, `deletedAt`, `idempotencyKey`, and integer minor units for finance.
3. **Security Layer:** 15m JWT + rotating hashed refresh tokens, AES-256-GCM token vault, PII redaction proxy before LLM, biometric lock for Finance/Health, step-up auth for Data Export & Account Purge.
4. **Automation Engine:** 15-min timezone dispatcher $\rightarrow$ typed Domain Events $\rightarrow$ cooldown-guarded Rules $\rightarrow$ `PendingApproval` gate $\rightarrow$ Expo Push with deep links.
5. **Phased Delivery:** Progressive integration activation (Onboarding only enables Gmail/Health steps when Phases 3 & 4 land, zero dead UI) with explicit unit, integration, and E2E test gates per phase.

---

### Awaiting Your Approval
Reply **"Approved â€” proceed with Phase 0"** (and confirm your preferred **AI provider: Gemini or OpenAI**, and **primary test device: Android or iOS**) when you are ready for me to start scaffolding `c:\MyLife_OS`.
