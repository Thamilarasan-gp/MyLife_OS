# My Life OS — Implementation Plan v2.0 (Zero-Cost-First Baseline)

> **Project:** MY LIFE OS — *Your Life. One System.*  
> **Status:** Revised Zero-Cost-First Specification (MongoDB Atlas M0 + Mongoose, Local Docker Redis, Cloudinary Free Plan + Local FS Dev Storage, Gemini API Free Tier)  
> **Companion Documents:**  
> - [architecture_decisions.md](./architecture_decisions.md) — Architectural Decision Records (ADRs 001–010)  
> - [database_design.md](./database_design.md) — Complete MongoDB Atlas M0 / Mongoose Schema & Indexing  
> - [development_roadmap.md](./development_roadmap.md) — Six-Phase Roadmap & Testing Gates  
> - [security_checklist.md](./security_checklist.md) — Security, OAuth, AI Privacy & Purge Checklist  

---

## 1. System Architecture & Technology Stack

My Life OS uses a **TypeScript Modular Monolith** backend paired with a **React Native (Expo) + `expo-dev-client`** mobile application in a **pnpm** workspace under a **Zero-Cost-First** strategy.

```text
+-------------------------------------------------------------------+
|               Mobile Client (React Native + Expo)                 |
|  Expo Router (5-Tab + Hub) | NativeWind | Reanimated | FlashList  |
|  TanStack Query (Persisted) | Zustand | Expo SecureStore + MMKV   |
|  expo-local-authentication | expo-notifications | Health Connect  |
+---------------------------------+---------------------------------+
                                  | HTTPS / REST (/api/v1) + JWT
                                  | Signed Upload/Download URLs
                                  v
+-------------------------------------------------------------------+
|          Backend API (Node.js + Fastify + TypeScript)             |
|  Modular Monolith: auth | ops | relationships | career | health   |
|                    finance | growth | ai | approvals | settings   |
|  Global Middleware: Auth + TenantScope + RateLimit + Pino + Zod   |
+--------+------------------------+------------------------+--------+
         |                        |                        |
         v                        v                        v
+-----------------+    +--------------------+    +------------------+
| MongoDB Atlas   |    | Redis (Docker) +   |    | Media Storage    |
| M0 Free Tier    |    | BullMQ             |    | Cloudinary Free  |
| Mongoose 8+     |    | 15-min Timezone    |    | Plan / Local FS  |
| Tenant Plugin   |    | Dispatcher, Event  |    | (Photos/Videos/  |
| BSON Int64/TTL  |    | Workers & Retries  |    |  PDFs/Exports)   |
+-----------------+    +---------+----------+    +------------------+
                                 |
         +-----------------------+-----------------------+
         v                       v                       v
+-----------------+    +--------------------+    +------------------+
| Google OAuth    |    | Gemini API         |    | Push Delivery    |
| Gmail API       |    | (Free Tier First,  |    | Expo Push ->     |
| Calendar API    |    |  Quota Guard,      |    | FCM (Android) &  |
| (DIRECT_AES_GCM |    |  PII-Redacted,     |    | APNs (iOS)       |
|  Token Vault)   |    |  JSON Structured)  |    |                  |
+-----------------+    +--------------------+    +------------------+
```

### Final Technology Stack (Zero-Cost-First)
| Layer | Selection | Purpose & Cost/Review Alignment |
| :--- | :--- | :--- |
| **Workspace & SCM** | `pnpm` workspaces + `tsconfig.base.json` + **GitHub Free** | Strict dependency graph, free repo & CI hosting |
| **Mobile Core** | React Native + Expo SDK (TypeScript) + `expo-dev-client` | Android-first local dev builds (\$0); iOS-compatible config from Day 1 |
| **Navigation** | Expo Router (typed file routes) | 5-tab shell + Hub + deep-linking from actionable push notifications |
| **UI & Charts** | NativeWind + Reanimated + `@gorhom/bottom-sheet` + `@shopify/flash-list` + `react-native-svg` / `victory-native` | iOS 17-inspired cards, rings, waveforms, heatmaps, donut charts; WCAG AA contrast tokens |
| **Mobile State** | TanStack Query v5 (persisted) + Zustand + `expo-secure-store` + `react-native-mmkv` | Encrypted token storage, offline query cache, idempotent mutation queue |
| **Backend API** | Node.js 22 LTS + Fastify + TypeScript + `fastify-type-provider-zod` | Modular monolith with Pino redaction & typed Zod OpenAPI contracts |
| **Database** | **MongoDB Atlas M0 (Free Tier, 512 MB) + Mongoose 8+** | Tenant-plugin isolation, parent-ownership checks, `localDate`, `BigInt` (`Int64`), TTL indexes |
| **Jobs & Events** | **Local Redis via Docker (`redis:7-alpine`) + BullMQ** | 15-min timezone dispatcher (underscore/hyphen `jobId`s), Domain Event Engine, outbox push |
| **Media Storage** | **Cloudinary Free Plan (25 credits/mo) + `LOCAL_FS` Dev** behind `StorageProvider` | Backend-signed uploads (`mylife_os/users/{userId}/...`), authenticated/private delivery, usage monitor, zero secrets in Expo |
| **AI Engine** | **Google Gemini API (Free Tier)** via Backend AI Proxy | RPM/RPD quota guard, circuit breaker + deterministic fallback, PII redaction, `PendingApproval` gate |
| **Observability** | Pino (structured JSON logs) + optional Sentry free tier + `/health/live` & `/health/ready` | End-to-end `requestId` tracing without PII leakage |

---

## 2. Monorepo Folder Structure

```text
c:\MyLife_OS\
├── apps/
│   ├── mobile/
│   │   ├── app/                              # Thin Expo Router route wrappers ONLY
│   │   │   ├── _layout.tsx                   # Root providers, auth/biometric gate, notification listener
│   │   │   ├── (auth)/                       # Section 01 routes (welcome, login, signup, otp, forgot)
│   │   │   ├── (onboarding)/                 # Section 02 multi-step wizard
│   │   │   ├── (tabs)/                       # 5-Tab Bottom Bar Shell
│   │   │   │   ├── _layout.tsx               # Tab bar: Home | Planner | AI | Finance | Hub
│   │   │   │   ├── index.tsx                 # S022 Home Dashboard
│   │   │   │   ├── planner.tsx               # S078-S087 Planner (Day/Week/Month/Timeline/Tasks)
│   │   │   │   ├── ai.tsx                    # S088-S092 AI Assistant & Smart Automation Hub
│   │   │   │   ├── finance.tsx               # S060 Financial Overview
│   │   │   │   └── hub.tsx                   # S093 Module Hub (Relationships, Career, Health, Growth, Settings)
│   │   │   ├── relationships/                # Section 04 stack routes
│   │   │   ├── career/                       # Section 05 stack routes
│   │   │   ├── health/                       # Section 06 stack routes
│   │   │   ├── finance/                      # Section 07 sub-routes (budgets, goals, investments, loans, reports)
│   │   │   ├── growth/                       # Section 08 stack routes
│   │   │   ├── ops/                          # Section 09 sub-routes (reminders, recurring, docs, subscriptions)
│   │   │   ├── approvals/                    # S031 Pending Approvals Inbox
│   │   │   ├── notifications.tsx             # S029 Notification Center
│   │   │   ├── search.tsx                    # S030 Global Search
│   │   │   └── settings/                     # Section 11 routes (profile, connections, privacy, export, delete)
│   │   └── src/
│   │       ├── design-system/                # Tokens (WCAG AA), Card, Ring, Charts, ScreenState, BottomSheet
│   │       ├── features/                     # Feature-sliced UI, hooks, view-models for each of 11 modules
│   │       ├── services/                     # apiClient (auto-refresh + idempotency), auth, notifications, health, storage
│   │       └── stores/                       # Zustand UI/session/privacy-lock stores
│   └── api/
│       └── src/
│           ├── app.ts                        # Fastify bootstrap, plugins, global error handler, Pino redaction
│           ├── config/                       # Zod-validated env config
│           ├── core/                         # Auth guards, AES-256-GCM vault, Mongoose tenant plugin, StorageProvider, Gemini proxy
│           ├── models/                       # Mongoose schemas, indexes, validators, TENANT_MODELS registry
│           ├── events/                       # Typed DomainEventDispatcher, cooldowns, RuleEvaluator
│           ├── modules/                      # auth, onboarding, dashboard, relationships, career, health, finance, growth, ops, ai, approvals, settings
│           └── workers/                      # BullMQ dispatcher, briefing, gmail-sync, health-trends, expiry, push-receipts, retention
├── packages/
│   └── shared/
│       └── src/
│           ├── schemas/                      # Zod request/response schemas shared by Mobile & API
│           ├── types/                        # Domain events, enums, DTOs
│           └── theme/                        # Semantic color tokens & WCAG AA text pairs
├── storage/                                  # Local dev file storage (gitignored, outside public web root)
├── docker-compose.yml                        # Local Redis 7 (+ optional local MongoDB replica set)
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── package.json
```

---

## 3. Navigation Architecture & Complete 102-Screen Inventory

To avoid the 7-tab overcrowding defect while preserving **100% of the 11 modules and 102 screens**, the app uses:
- **5 Primary Bottom Tabs:**
  1. **Home** (`/(tabs)/index`) — Daily pulse, briefing card, pending approvals banner, unified today list, quick metrics.
  2. **Planner** (`/(tabs)/planner`) — Daily Operations, Month/Week/Timeline calendar, Tasks, Reminders, Document Expiry, Subscriptions.
  3. **AI** (`/(tabs)/ai`) — Highlighted center action tab for AI Chat, Voice Assistant, Pending Approvals, Recommendations, and Smart Rules.
  4. **Finance** (`/(tabs)/finance`) — Financial Overview, Income/Expenses, Budgets, Savings, Investments, Loans, Analytics.
  5. **Hub** (`/(tabs)/hub`) — Fast visual launcher + live summary badges for **Relationships**, **Career**, **Health**, **Personal Growth**, and **Settings**.
- **Contextual Modals & Bottom Sheets (`@gorhom/bottom-sheet`):** High-frequency input flows (`Add Contact`, `Task Creation`, `Add Transaction`, `Manual Health Log`, `AI Quick Actions`, `Interview Invitation`) open as fluid bottom sheets from any relevant screen.

### Complete 102-Screen Master Registry (Every Screen Mapped)

#### Section 01 — App Initialization (9 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S001` | Splash Screen | Native Splash + `app/_layout.tsx` | Branded launch screen while restoring encrypted session tokens from `expo-secure-store`. |
| `S002` | App Initialization Loading | `app/_layout.tsx` gate | Hydrates user profile, timezone, biometric lock check, and query cache. |
| `S003` | Welcome & Value Prop | `/(auth)/welcome` | Introduces "Your Life. One System." value proposition. |
| `S004` | Core Benefits | `/(auth)/welcome` (carousel) | Interactive slides showing Relationship, Career, Health, Finance, Growth & Automation loop. |
| `S005` | Sign Up | `/(auth)/sign-up` | Email + password + name registration with Zod validation & password strength rules. |
| `S006` | Log In | `/(auth)/sign-in` | Email/password sign-in; triggers refresh-token session creation. |
| `S007` | Google Sign-In | `/(auth)/sign-in` (PKCE OAuth) | Identity-only Google OAuth (`openid email profile`) via PKCE; server verifies `id_token`. |
| `S008` | Forgot Password | `/(auth)/forgot-password` | Requests password-reset OTP email with Redis rate-limiting. |
| `S009` | OTP Verification | `/(auth)/verify-otp` | 6-digit verification (account verify / password reset / step-up auth), max 5 attempts. |

#### Section 02 — Onboarding (12 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S010` | Personal Info Setup | `/(onboarding)/profile` | Full name, preferred currency (e.g., INR/USD), and auto-detected IANA timezone. |
| `S011` | Profile Photo | `/(onboarding)/photo` | Pick/crop avatar and upload via `StorageProvider` (`LOCAL_FS` in dev) signed upload URL. |
| `S012` | Daily Routine Setup | `/(onboarding)/routine` | Sets wake time, work hours, sleep target (default 7h), and morning/night briefing times. |
| `S013` | Life Priorities Selector | `/(onboarding)/priorities` | Ranks focus areas (Family, Career, Health, Finance, Learning) to personalize Dashboard cards. |
| `S014` | Interests & Goals | `/(onboarding)/goals` | Seeds initial daily/weekly growth targets (DSA, AI, English) & savings target. |
| `S015` | Connect Gmail | `/(onboarding)/gmail` | **Progressive:** Explains `gmail.readonly` scope; active in Phase 3+, "Set up later" in Phase 0–2. |
| `S016` | Google Calendar Sync | `/(onboarding)/calendar` | **Progressive:** Connects `calendar.events` scope (Phase 3+) or skips cleanly. |
| `S017` | Health Device Sync | `/(onboarding)/health` | **Progressive:** Requests Health Connect / HealthKit read permissions (Phase 4+) or manual mode. |
| `S018` | Notification Permissions | `/(onboarding)/notifications` | Requests OS push permission & registers `UserDevice` push token. |
| `S019` | Privacy & Permissions | `/(onboarding)/privacy` | Per-module AI consent toggles (`Finance`, `Health`, `Email`) + explicit human-approval pledge. |
| `S020` | AI Assistant Setup | `/(onboarding)/ai-setup` | Configures briefing tone (concise/coaching) and daily alert cap. |
| `S021` | Onboarding Complete | `/(onboarding)/complete` | Confirms setup, saves `onboardingCompletedAt`, triggers initial welcome briefing. |

#### Section 03 — Main Dashboard (10 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S022` | Home Dashboard | `/(tabs)/index` | Live cards for Today's Brief, Pending Approvals banner, Tasks, Relationships due, Finance & Health pulse. |
| `S023` | AI Daily Briefing | `/briefing/[id]` | Full 7 AM Morning / 10 PM Night summary with 1-tap actions across tasks, career, health & contacts (plus fallback indicator if AI quota reached). |
| `S024` | Today's Tasks | `/ops/today` | Unified view of today's tasks, scheduled events, and habit check-ins. |
| `S025` | Upcoming Events | `/ops/upcoming` | Chronological feed of upcoming meetings, interviews, birthdays, and renewals. |
| `S026` | Important Reminders | `/ops/reminders-feed` | Unified high-priority reminders aggregated from all modules (calls, bills, deadlines, docs). |
| `S027` | Daily Progress | `/progress` | Animated progress ring breaking down completed tasks, habits, and relationship check-ins. |
| `S028` | AI Assistant Quick Actions | Global Bottom Sheet | Fast launcher ("Log expense", "Add task", "Mark Amma called", "Ask AI"). |
| `S029` | Notification Center | `/notifications` | History of delivered alerts, deep links, read/unread state, and snooze controls. |
| `S030` | Global Search | `/search` | Debounced cross-module search across contacts, tasks, applications, emails, transactions, and docs. |
| `S031` | **Pending Approvals Inbox** | `/approvals` | Review, edit, approve, or reject AI-proposed actions (calendar adds, detected expenses, message drafts). |

#### Section 04 — Relationship Manager (8 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S032` | Relationship Dashboard | `/relationships/index` | Overdue check-ins, today's call nudges, upcoming birthdays, and streak stats. |
| `S033` | Contacts List | `/relationships/contacts` | Searchable `FlashList` grouped by tier (Family, Close Friends, Mentors, Colleagues). |
| `S034` | Contact Profile | `/relationships/[id]` | Cadence status badge, last contacted date, notes, 1-tap Call/WhatsApp deep link & "Log Contact". |
| `S035` | Interaction History | `/relationships/[id]/history` | Chronological log of calls, messages, and in-person meets with mood/notes. |
| `S036` | Birthday Reminders | `/relationships/birthdays` | Upcoming birthdays/anniversaries with gift/message draft reminders (approval-gated). |
| `S037` | Follow-up Scheduler | `/relationships/follow-ups` | Calendar view of explicit commitments (*"Call friend next Sunday"*) and follow-up nudges. |
| `S038` | Key Relationships | `/relationships/cadences` | Configure cadence rules (e.g., Appa daily, Amma daily, Sister every 2 days, Mentor monthly). |
| `S039` | Add Contact | Bottom Sheet `/relationships/new` | Create/edit contact, optional device contact import, relationship tier, and cadence interval. |

#### Section 05 — Career & Email Intelligence (10 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S040` | Career Dashboard | `/career/index` | Active applications count, upcoming interviews, urgent assessment deadlines, recent AI detections. |
| `S041` | Email Intelligence | `/career/emails` | Filtered Gmail career feed showing AI summary, confidence badge, and linked application. |
| `S042` | Email Classification | `/career/emails/[id]` | Inspect classified category (Interview, Assessment, HR, Offer, Rejection), extracted deadline, or reclassify. |
| `S043` | Interview Invitation | Modal Sheet `/career/interview/[id]` | Highlighted invitation card with 1-tap "Approve: Add to Calendar + Create 24h Reminder". |
| `S044` | Job Tracker Kanban | `/career/tracker` | Stage columns (`Applied` $\rightarrow$ `Assessment` $\rightarrow$ `Interview` $\rightarrow$ `Offer` $\rightarrow$ `Closed`) with stage updates. |
| `S045` | Status Timeline | `/career/applications/[id]` | Full timeline of emails, interviews, notes, and status transitions for one company/role. |
| `S046` | Assessment Deadline Tracker | `/career/assessments` | Countdown list of coding tests/assessments with escalation reminders (48h, 24h, 6h). |
| `S047` | Interview Prep | `/career/prep/[id]` | AI-generated role-specific checklist, study links into Personal Growth, and personal prep notes. |
| `S048` | Follow-up Suggestions | `/career/follow-ups` | Identifies stale applications (>7–14 days silent) and drafts polite follow-up emails (user sends manually/via approval). |
| `S049` | Career Progress Analytics | `/career/analytics` | Funnel conversion rates, weekly application velocity, and response rate metrics. |

#### Section 06 — Health Manager (10 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S050` | Health Overview | `/health/index` | Snapshot cards for Sleep, Heart Rate, Steps, Weight, Latest BP, and 7-day insight banner. |
| `S051` | Sleep Tracking | `/health/sleep` | Bar chart comparing daily sleep duration vs. user target + 7-day rolling deficit alert. |
| `S052` | Heart Rate Monitor | `/health/heart-rate` | Resting/active HR trends and waveform visualization from wearable sync. |
| `S053` | Daily Steps & Activity | `/health/steps` | Circular step ring gauge, active minutes, calories, and daily goal progress. |
| `S054` | Weight Tracker | `/health/weight` | Line chart of weight trend over 30/90 days + BMI/goal delta. |
| `S055` | Workout History | `/health/workouts` | Logged workouts (running, gym, cycling) with duration and intensity. |
| `S056` | Health Trends | `/health/trends` | Cross-metric correlations (e.g., sleep vs. steps, BP trend history) & AI wellness nudges. |
| `S057` | Device Integration | `/health/devices` | Android Health Connect / Apple HealthKit permission status, last sync timestamp, manual resync. |
| `S058` | Health Goals & Progress | `/health/goals` | Customize daily step target, sleep hours target, target weight, and workout frequency. |
| `S059` | **Manual Health Entry** | Bottom Sheet `/health/log` | Manual entry fallback for Blood Pressure (systolic/diastolic), Weight, Sleep, and Workouts. |

#### Section 07 — Finance Manager (10 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S060` | Financial Overview | `/(tabs)/finance` | Net cashflow, monthly income vs. expense, savings goal progress bar, optional biometric/privacy blur. |
| `S061` | Income Tracker | `/finance/income` | Salary, freelance, and bonus entries with monthly totals. |
| `S062` | Expense Tracker | `/finance/expenses` | `FlashList` of expenses filterable by category, date, and search. |
| `S063` | Add Transaction | Bottom Sheet `/finance/add` | Fast entry for Income/Expense/Investment/Saving with minor-unit `BigInt` precision & idempotency. |
| `S064` | Monthly Budget Planner | `/finance/budgets` | Per-category monthly limits (Food, Travel, Personal, etc.) with amber/red threshold bars. |
| `S065` | Savings Goals | `/finance/savings` | Dedicated goals (e.g., Emergency Fund: ₹7,500 / ₹10,000) with circular progress rings. |
| `S066` | Investment Portfolio | `/finance/investments` | Track mutual funds, SIPs, stocks, and FDs with growth area chart. |
| `S067` | Financial Reports & Analytics | `/finance/reports` | Month-over-month net savings, burn rate, and cashflow trends. |
| `S068` | Monthly Spending Breakdown | `/finance/breakdown` | Interactive donut chart showing percentage share per spending category. |
| `S069` | **Loans & Debt Tracker** | `/finance/loans` | Track active loans, EMI due dates, principal remaining, and payoff progress. |

#### Section 08 — Personal Growth (8 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S070` | Personal Goals Dashboard | `/growth/index` | Daily, weekly, and monthly targets (e.g., 1h DSA, 30m AI, 20m English, weekly project). |
| `S071` | Learning Roadmap | `/growth/roadmap` | Structured milestones (`GoalMilestone`) per skill track with completion percentages. |
| `S072` | Daily Habit Tracker | `/growth/habits` | GitHub-style calendar heatmap + 1-tap daily check-in (`localDate`-accurate). |
| `S073` | Habit Streaks | `/growth/streaks` | Current & longest streak leaderboards and grace-day rules. |
| `S074` | Skill Development | `/growth/skills` | Hours logged per skill domain + monthly new-skill tracker. |
| `S075` | Study Planner | `/growth/study-planner` | Schedule focused study blocks (integrated with Daily Ops calendar & health energy insights). |
| `S076` | Weekly Productivity Report | `/growth/weekly-report` | Weekly bar chart comparing planned vs. completed learning hours and streak consistency. |
| `S077` | Growth Analytics | `/growth/analytics` | Long-term consistency score and milestone velocity. |

#### Section 09 — Daily Operations (10 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S078` | Daily Planner | `/(tabs)/planner` | Primary Operations hub with segmented switch between Day, Week, Month, and Task views. |
| `S079` | Calendar Month View | `/(tabs)/planner` (segment) | Monthly grid merging Google Calendar events, tasks, birthdays, and renewals. |
| `S080` | Calendar Week View | `/(tabs)/planner` (segment) | 7-day strip with hourly load density and free-slot visibility. |
| `S081` | Task Management | `/ops/tasks` | Filterable task lists (Today, Overdue, Priority, Completed) with swipe-to-complete. |
| `S082` | Task Creation | Bottom Sheet `/ops/tasks/new` | Create task with due date/time, priority, module link, and optional recurrence rule. |
| `S083` | Reminders Management | `/ops/reminders` | Manage standalone and system-generated reminders, snooze presets, and quiet hours. |
| `S084` | Recurring Tasks | `/ops/recurring` | Manage RRULE-based habits/chores/bills (weekly, monthly, custom intervals). |
| `S085` | Document Expiry | `/ops/documents` | Track driving licence, passport, insurance expiry dates + upload validated scan (`StorageProvider`). |
| `S086` | Subscription Tracker | `/ops/subscriptions` | Track Netflix/cloud/gym renewals, monthly/annual cost, and 3-day pre-renewal alerts. |
| `S087` | Daily Schedule Timeline | `/(tabs)/planner` (segment) | Hour-by-hour vertical timeline combining meetings, study blocks, and tasks. |

#### Section 10 — AI Personal Assistant & Automation Engine (6 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S088` | AI Assistant Chat | `/(tabs)/ai` | Context-aware conversational assistant across permitted modules; shows graceful fallback on Gemini free-tier quota limits; proposes actions via `PendingApproval`. |
| `S089` | Voice Assistant | `/ai/voice` | On-device speech dictation / short clip capture $\rightarrow$ execute query or stage approval action (\$0 first). |
| `S090` | AI Daily Briefing Config | `/ai/briefing-config` | Customize 7 AM / 10 PM delivery times, included modules, and summary depth. |
| `S091` | AI Recommendations | `/ai/recommendations` | Prioritized cross-module insights (sleep deficit, budget warning, stale contact, interview prep). |
| `S092` | Smart Automation Rules | `/ai/rules` | Enable/configure rules (e.g., *Email $\rightarrow$ Career + Calendar*, *Sleep <6h $\rightarrow$ Lighten Study*) with cooldown & approval toggle. |
| `S093` | **Module Hub / Life Switcher** | `/(tabs)/hub` | Central launcher grid with live status counters for Relationships, Career, Health, Growth, Approvals & Settings. |

#### Section 11 — User Account & Settings (9 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S094` | Account & Profile Settings | `/settings/index` | Edit profile, photo, routine hours, timezone, currency, and daily targets post-onboarding. |
| `S095` | Connected Accounts | `/settings/connections` | Manage Gmail, Calendar, Health Connect/HealthKit status, scopes, last sync, and 1-tap disconnect/revoke. |
| `S096` | Privacy & Security | `/settings/privacy` | Per-module AI consent switches, biometric lock toggle, "Hide Balances" toggle, and Audit Log viewer. |
| `S097` | **Biometric Lock Shield** | `/lock` (Overlay) | FaceID / TouchID / BiometricPrompt gate protecting app open or Finance/Health tabs. |
| `S098` | Data Export | `/settings/export` | Step-up authenticated async export of all user data as ZIP (JSON + CSV) via authorized `StorageProvider` download link. |
| `S099` | Subscription & Plans | `/settings/billing` | View free-tier usage quotas & plan status (zero paid billing auto-enabled). |
| `S100` | Help & Support | `/settings/support` | FAQ, diagnostics bundle (sanitized), and feedback submission. |
| `S101` | About My Life OS | `/settings/about` | App version, build number, privacy policy, terms, and open-source licenses. |
| `S102` | **Account Deletion** | `/settings/delete-account` | App Store/Play Store compliant hard-deletion flow with OTP step-up verification & multi-collection/storage purge. |

---

## 4. Life Intelligence Engine & Typed Domain Event Dispatcher

AI in My Life OS is **not** a standalone chatbot — it is an **event-driven orchestration pipeline** connecting all 6 life domains safely within free-tier quotas.

### Typed Domain Events (`packages/shared`)
- `email.candidate_received` / `email.classified`
- `career.deadline_approaching`
- `health.metrics_synced` / `health.sleep_deficit_detected`
- `finance.transaction_created` / `finance.budget_threshold_crossed`
- `relationship.cadence_overdue` / `relationship.commitment_due`
- `ops.document_expiring` / `ops.subscription_renewing`
- `growth.daily_goal_missed` / `growth.streak_at_risk`

### Execution Pipeline & Safeguards
1. **15-Minute Global Timezone Dispatcher & Safe Job IDs:** A single BullMQ repeatable job (on local Docker Redis in dev) runs every 15 minutes, queries `UserPreferences` with a minimal projection (`{ userId: 1, ianaTimezone: 1 }` where `nextMorningBriefAt <= now()`), and enqueues per-user jobs using **underscore/hyphen-separated job IDs** (`briefing_${type}_${userId}_${localDate}`, `push_${outboxId}` — never colons).
2. **Record Uniqueness + Transactional Outbox Push Delivery:**
   - BullMQ `jobId` prevents active queue duplicates, and MongoDB unique index (`DailyBriefing`: `{ userId: 1, localDate: 1, type: 1 }`) prevents duplicate *briefing records* across retries and Redis job removal.
   - Inside the **same MongoDB multi-document session (`session.withTransaction`)**, briefing/alert creation inserts a **`NotificationOutbox`** document (`deliveryStatus: 'PENDING'`, partial unique index on `dedupeKey`). The push worker claims deliveries atomically via `findOneAndUpdate` (`PENDING | FAILED_RETRYABLE -> SENDING`) before calling Expo Push, then records `SENT` + `expoTicketId`.
3. **2-Stage Career Email Pipeline & Multi-Layer Prompt-Injection Defense:**
   - *Stage 1 (Deterministic):* Filter new `history.list` messages by career keywords/domains before calling Gemini.
   - *Stage 2 (Defense-in-Depth):* Untrusted-data delimiters (`<untrusted_email_data>`) alone are **not** a security boundary. All Gemini calls enforce **strict JSON Schema structured outputs** + server-side **Zod validation** (bounded lengths, strict enums, date parsing), restrict outputs strictly to **allowlisted action types**, bind authorization (`userId`) deterministically on the backend (never from LLM output), and route sensitive/external actions through `PendingApproval`.
4. **Human-in-the-Loop Gate (`PendingApproval`):**
   - Any external write or sensitive action (**creating Google Calendar events, logging inferred transactions, drafting/sending messages, auto-rescheduling tasks**) creates a `PendingApproval` document (`status = PENDING`, `expiresAt`) and surfaces in `S031 Pending Approvals Inbox` + push notification.
   - **Zero sensitive actions execute without explicit user tap (`Approve` / `Edit & Approve`).**
5. **Gemini Free-Tier Quota Handling & Graceful Degradation:**
   - Track RPM/RPD budgets in Redis before calling Gemini API free tier.
   - On `429 RESOURCE_EXHAUSTED`, quota exhaustion, or network timeout, trip a short-lived circuit breaker (no retry storm) and fall back immediately to a **deterministic template briefing** assembled from MongoDB counts + clear `"AI paused — free-tier quota reached"` UI state. Never auto-enable paid Gemini billing.

---

## 5. External Integrations & Permissions

| Integration | Scopes / Permissions | Sync Mechanism | Security, Cost & Store Notes |
| :--- | :--- | :--- | :--- |
| **Google Sign-In** | `openid`, `email`, `profile` | Mobile PKCE $\rightarrow$ Backend `id_token` verify | Identity only; \$0. Separate from Gmail/Calendar scopes. |
| **Gmail API** | `gmail.readonly` (minimum privilege) | Incremental `history.list` (`lastHistoryId`) + optional Pub/Sub | OAuth tokens protected via `DIRECT_AES_GCM` (`KEK_KEY_V1`, 96-bit IV, 128-bit auth tag) at \$0 (upgradeable to paid KMS `ENVELOPE_KMS` later). **Note:** Public release >100 users requires Google Restricted Scope CASA verification (paid). |
| **Google Calendar API** | `calendar.events` | Incremental sync + write **only** after `PendingApproval` | Requested incrementally when user enables Calendar sync; \$0. |
| **Android Health Connect** | Read: Sleep, Steps, HeartRate, Weight, Exercise, BloodPressure | On-foreground + periodic background sync via `react-native-health-connect` | Requires `expo-dev-client` + Play Store Health Connect declaration form (\$25 Play Console fee for store release; \$0 local APK). |
| **Apple HealthKit** | Read: SleepAnalysis, StepCount, HeartRate, BodyMass, Workouts, BloodPressure | Native HealthKit observer/query via `react-native-health` | Requires `expo-dev-client` + paid Apple Developer Account (\$99/yr) for physical iOS distribution. |
| **Expo Push (FCM/APNs)** | OS Notification Permission | `UserDevice` token registry + transactional `NotificationOutbox` (`PENDING -> SENDING -> SENT`) + receipt cleanup | Deep-links to `/approvals`, `/briefing/[id]`, `/career/emails/[id]`. |
| **Media Storage (`StorageProvider`)** | `LOCAL_FS` (dev) / **Cloudinary Free Plan** (`authenticated`/`private`) | Backend issues signed upload params (`mylife_os/users/{userId}/...`) & 300s signed download URLs; metadata in `StoredObject` | `CLOUDINARY_API_SECRET` strictly backend-only; enforces size/format limits & caches `api.usage()` to warn before 25 credits/mo cap. Never auto-upgrades billing. |

---

## 6. API Conventions, Error Handling, Logging & Offline Sync

### API Conventions (`/api/v1/...`)
- **Validation:** Every `params`, `query`, `body`, and `response` uses `packages/shared` Zod schemas via `fastify-type-provider-zod`.
- **Auth, Mongoose Tenant Plugin & Parent Verification:** Every protected route and per-user BullMQ worker runs inside an authenticated `TenantContext` (`userId` required). Mongoose pre-hooks reject any tenant query missing `userId`, and child writes explicitly verify parent ownership (`ParentModel.exists({ _id, userId })`). MongoDB Atlas M0 connects via a scoped SCRAM user (`readWrite` on `mylife_os` only).
- **Financial Serialization, Validators & State Guards:** Monetary values are stored as MongoDB BSON `Int64` (`Schema.Types.BigInt`) minor units (Mongoose validators on sign/bounds and `currency ~ /^[A-Z]{3}$/`) and serialized in JSON DTOs as **decimal strings** (`"amountDecimal": "1250.50"`, `"amountMinor": "125050"`, `"currency": "INR"`). Mobile & shared helpers use `BigInt` integer math + ISO-4217 minor-unit lookup (`INR: 2`, `USD: 2`, `JPY: 0`, `KWD: 3`) — **never floating-point arithmetic**. Stateful models enforce monotonic transitions via atomic `findOneAndUpdate`.
- **Idempotency:** All `POST` mutation endpoints that can be retried offline accept `Idempotency-Key: <uuid>` (enforced via MongoDB **partial unique indexes** `partialFilterExpression: { idempotencyKey: { $type: 'string' } }`).
- **Cursor Pagination:** List endpoints (`transactions`, `emails`, `notifications`, `auditLogs`) return `{ items, nextCursor }`.

### Standard Error Envelope & Logging
```json
{
  "error": {
    "code": "VALIDATION_ERROR | UNAUTHORIZED | FORBIDDEN | NOT_FOUND | CONFLICT | RATE_LIMITED | AI_QUOTA_EXCEEDED | INTERNAL_ERROR",
    "message": "Human-readable safe error message",
    "details": {},
    "requestId": "req_01J..."
  }
}
```
- **Logging:** Fastify **Pino** JSON logs with mandatory `redact` paths (`req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.otp`, `*.accessToken`, `*.refreshToken`, `*.amountMinor`).
- **Health Endpoints:** `GET /health/live` (process up) and `GET /health/ready` (verifies MongoDB `db.admin().ping()` + Redis `PING`).

### Offline Synchronization Strategy (Mobile)
1. **Read Persistence:** TanStack Query persisted to MMKV (`createSyncStoragePersister`) for instant cold-start rendering of Today's Dashboard, Contacts, and Tasks.
2. **Offline Mutations:** Selected high-frequency mutations (`Add Transaction`, `Toggle Task`, `Log Habit`, `Log Contact Interaction`) are queued offline by TanStack Query with pre-generated UUID `idempotencyKey` and replayed automatically on reconnect (`NetInfo`) without creating duplicates.
3. **UI Transparency:** `<OfflineBanner />` clearly informs the user when viewing cached data or queuing offline changes.

---

## 7. Zero-Cost-First Boundaries, Limitations & Future Cost Map

| Component | Free-Tier / Local Setup (\$0) | Hard Limitations & When Paid Costs Apply |
| :--- | :--- | :--- |
| **Database (`MongoDB Atlas M0`)** | 512 MB storage, 3-node Replica Set (ACID tx supported), 500 max connections | **No automated Cloud Backup/PITR**; 512 MB cap (mitigated by TTL indexes & no raw email bodies/blobs). Paid M10+ starts ~\$57/mo if exceeded. |
| **AI (`Gemini API Free Tier`)** | \$0 via Google AI Studio free tier | Strict RPM/RPD caps (handled via Redis quota tracker + deterministic fallback). **Free-tier terms may allow Google data review** — keep `aiAllowFinance`/`aiAllowHealth` opt-in & redact PII; paid tier needed for zero-retention SLA. |
| **Redis & BullMQ** | **\$0 locally via Docker** (`redis:7-alpine`) | Free serverless Redis tiers (e.g., Upstash) limit daily commands and **are incompatible with standard BullMQ idle polling** in production. Always-on 24/7 production worker requires an Always-Free VM or low-cost VPS (~+\$5–7/mo). |
| **Media Storage (`Cloudinary Free` + `LOCAL_FS`)** | **\$0** local disk (`./storage`) + **Cloudinary Free Plan** (25 credits/mo: 1 GB storage, 1 GB bandwidth, or 1,000 transforms/credit; 10 MB image/raw, 100 MB video) | **Admin API rate-limited (~500/hr)** — cache usage check in Redis and warn/throttle before hitting 25 credits/mo. Cloudinary AV/moderation add-ons are paid (not enabled). Paid Cloudinary Plus starts ~\$89+/mo if exceeded. |
| **Mobile Builds & Distribution** | **\$0** local Android builds (`npx expo run:android`), GitHub Free, EAS free quota | **Google Play Store:** \$25 one-time fee. **Apple Developer (iOS TestFlight / App Store / physical HealthKit / APNs):** **\$99/year** (cannot be \$0). |
| **Gmail Public Verification** | **\$0** in Google OAuth Testing Mode (up to 100 test users) | Public release >100 users with `gmail.readonly` requires **Google CASA security assessment** (typically **\$500–\$4,500+/year**). |

---

## 8. Production Readiness Baseline (Zero-Cost Conscious)

- **Containers & Env:** Multi-stage `Dockerfile` for API + Worker processes; Zod-validated startup environment (`MONGODB_URI`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `OTP_HMAC_SECRET`, `KEK_KEY_V1`, `AUDIT_HMAC_SALT`, `STORAGE_BACKEND=local|cloudinary`, `LOCAL_STORAGE_DIR`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `AI_API_KEY`, `SENTRY_DSN`). Never auto-enable billing or paid services.
- **Mobile Builds:** Local `expo-dev-client` builds (`npx expo run:android` at \$0) + optional EAS Build free tier (`development`, `preview`, `production` profiles).
- **Index Sync & Purge Compliance:** Explicit `syncIndexes()` release script for MongoDB + CI test verifying `TENANT_MODELS` covers all `mongoose.modelNames()` + `AccountPurgeJob`/`PurgeRecoveryOutbox` verification.
- **Monitoring:** Pino structured logs + optional free-tier Sentry (PII scrubbing enabled) + BullMQ dead-letter & Gemini quota monitoring.
