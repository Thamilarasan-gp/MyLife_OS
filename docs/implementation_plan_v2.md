# My Life OS â€” Implementation Plan v2.0

> **Project:** MY LIFE OS â€” *Your Life. One System.*  
> **Status:** Revised Specification (incorporating all CRITICAL, HIGH, MEDIUM, and LOW findings from [technical_review_report.md](./technical_review_report.md))  
> **Companion Documents:**  
> - [architecture_decisions.md](./architecture_decisions.md) â€” Architectural Decision Records (ADRs)  
> - [database_design.md](./database_design.md) â€” Complete PostgreSQL / Prisma Schema & Indexing  
> - [development_roadmap.md](./development_roadmap.md) â€” Six-Phase Roadmap & Testing Gates  
> - [security_checklist.md](./security_checklist.md) â€” Security, OAuth, AI Privacy & Compliance Checklist  

---

## 1. System Architecture & Technology Stack

My Life OS uses a **TypeScript Modular Monolith** backend paired with a **React Native (Expo) + `expo-dev-client`** mobile application in a **pnpm** workspace.

```text
+-------------------------------------------------------------------+
|               Mobile Client (React Native + Expo)                 |
|  Expo Router (5-Tab + Hub) | NativeWind | Reanimated | FlashList  |
|  TanStack Query (Persisted) | Zustand | SecureStore + MMKV        |
|  expo-local-authentication | expo-notifications | Health Connect  |
+---------------------------------+---------------------------------+
                                  | HTTPS / REST (/api/v1) + JWT
                                  | Presigned URLs (Direct Upload)
                                  v
+-------------------------------------------------------------------+
|          Backend API (Node.js + Fastify + TypeScript)             |
|  Modular Monolith: auth | ops | relationships | career | health   |
|                    finance | growth | ai | approvals | settings   |
|  Global Middleware: Auth + UserScope + RateLimit + Pino + Zod     |
+--------+------------------------+------------------------+--------+
         |                        |                        |
         v                        v                        v
+-----------------+    +--------------------+    +------------------+
| PostgreSQL 16   |    | Redis + BullMQ     |    | Object Storage   |
| Prisma ORM      |    | 15-min Timezone    |    | Cloudflare R2 /  |
| Multi-tenant    |    | Dispatcher, Event  |    | AWS S3           |
| userId isolation|    | Workers, Retries   |    | (Photos/Docs/    |
| localDate/Audit |    | & Cooldowns        |    |  Voice/Exports)  |
+-----------------+    +---------+----------+    +------------------+
                                 |
         +-----------------------+-----------------------+
         v                       v                       v
+-----------------+    +--------------------+    +------------------+
| Google OAuth    |    | AI Provider        |    | Push Delivery    |
| Gmail API       |    | Gemini / OpenAI    |    | Expo Push ->     |
| Calendar API    |    | (PII-Redacted,     |    | FCM (Android) &  |
| (DEK/KEK Vault  |    |  JSON Structured   |    | APNs (iOS)       |
|  for OAuth)     |    |  Outputs)          |    |                  |
+-----------------+    +--------------------+    +------------------+
```

### Final Technology Stack
| Layer | Selection | Purpose & Review Alignment |
| :--- | :--- | :--- |
| **Workspace** | `pnpm` workspaces + `tsconfig.base.json` | Strict dependency graph, fast installs, shared code |
| **Mobile Core** | React Native + Expo SDK (TypeScript) + `expo-dev-client` | Supports native Health Connect, HealthKit, MMKV, Skia/Reanimated from Day 1 |
| **Navigation** | Expo Router (typed file routes) | 5-tab shell + Hub + deep-linking from actionable push notifications |
| **UI & Charts** | NativeWind + Reanimated + `@gorhom/bottom-sheet` + `@shopify/flash-list` + `react-native-svg` / `victory-native` | iOS 17-inspired cards, rings, waveforms, heatmaps, donut charts; WCAG AA contrast tokens |
| **Mobile State** | TanStack Query v5 (persisted) + Zustand + `expo-secure-store` + `react-native-mmkv` | Encrypted token storage, offline query cache, idempotent mutation queue |
| **Backend API** | Node.js 22 LTS + Fastify + TypeScript + `fastify-type-provider-zod` | Modular monolith with Pino redaction & typed Zod OpenAPI contracts |
| **Database** | PostgreSQL 16 + Prisma ORM | Composite FK + RLS `userId` isolation, `localDate`, `BigInt` minor currency units |
| **Jobs & Events** | Redis 7 + BullMQ | 15-min timezone dispatcher (underscore/hyphen `jobId`s), Domain Event Engine, DB dedupe |
| **Object Storage** | Cloudflare R2 (or AWS S3) | Server-generated keys, size/MIME/magic-byte validation, malware scan, presigned URLs |
| **AI Engine** | Google Gemini API (or OpenAI) via Backend AI Proxy | Strict JSON Schema + Zod validation, allowlisted actions, PII redaction, `PendingApproval` gate |
| **Observability** | Pino (structured JSON logs) + Sentry (Mobile & API) + `/health/live` & `/health/ready` | End-to-end `requestId` tracing without PII leakage |

---

## 2. Monorepo Folder Structure

```text
c:\MyLife_OS\
â”œâ”€â”€ apps/
â”‚   â”œâ”€â”€ mobile/
â”‚   â”‚   â”œâ”€â”€ app/                              # Thin Expo Router route wrappers ONLY
â”‚   â”‚   â”‚   â”œâ”€â”€ _layout.tsx                   # Root providers, auth/biometric gate, notification listener
â”‚   â”‚   â”‚   â”œâ”€â”€ (auth)/                       # Section 01 routes (welcome, login, signup, otp, forgot)
â”‚   â”‚   â”‚   â”œâ”€â”€ (onboarding)/                 # Section 02 multi-step wizard
â”‚   â”‚   â”‚   â”œâ”€â”€ (tabs)/                       # 5-Tab Bottom Bar Shell
â”‚   â”‚   â”‚   â”‚   â”œâ”€â”€ _layout.tsx               # Tab bar: Home | Planner | AI | Finance | Hub
â”‚   â”‚   â”‚   â”‚   â”œâ”€â”€ index.tsx                 # S022 Home Dashboard
â”‚   â”‚   â”‚   â”‚   â”œâ”€â”€ planner.tsx               # S078-S087 Planner (Day/Week/Month/Timeline/Tasks)
â”‚   â”‚   â”‚   â”‚   â”œâ”€â”€ ai.tsx                    # S088-S092 AI Assistant & Smart Automation Hub
â”‚   â”‚   â”‚   â”‚   â”œâ”€â”€ finance.tsx               # S060 Financial Overview
â”‚   â”‚   â”‚   â”‚   â””â”€â”€ hub.tsx                   # S093 Module Hub (Relationships, Career, Health, Growth, Settings)
â”‚   â”‚   â”‚   â”œâ”€â”€ relationships/                # Section 04 stack routes
â”‚   â”‚   â”‚   â”œâ”€â”€ career/                       # Section 05 stack routes
â”‚   â”‚   â”‚   â”œâ”€â”€ health/                       # Section 06 stack routes
â”‚   â”‚   â”‚   â”œâ”€â”€ finance/                      # Section 07 sub-routes (budgets, goals, investments, loans, reports)
â”‚   â”‚   â”‚   â”œâ”€â”€ growth/                       # Section 08 stack routes
â”‚   â”‚   â”‚   â”œâ”€â”€ ops/                          # Section 09 sub-routes (reminders, recurring, docs, subscriptions)
â”‚   â”‚   â”‚   â”œâ”€â”€ approvals/                    # S031 Pending Approvals Inbox
â”‚   â”‚   â”‚   â”œâ”€â”€ notifications.tsx             # S029 Notification Center
â”‚   â”‚   â”‚   â”œâ”€â”€ search.tsx                    # S030 Global Search
â”‚   â”‚   â”‚   â””â”€â”€ settings/                     # Section 11 routes (profile, connections, privacy, export, delete)
â”‚   â”‚   â””â”€â”€ src/
â”‚   â”‚       â”œâ”€â”€ design-system/                # Tokens (WCAG AA), Card, Ring, Charts, ScreenState, BottomSheet
â”‚   â”‚       â”œâ”€â”€ features/                     # Feature-sliced UI, hooks, view-models for each of 11 modules
â”‚   â”‚       â”œâ”€â”€ services/                     # apiClient (auto-refresh + idempotency), auth, notifications, health, storage
â”‚   â”‚       â””â”€â”€ stores/                       # Zustand UI/session/privacy-lock stores
â”‚   â””â”€â”€ api/
â”‚       â”œâ”€â”€ prisma/                           # schema.prisma, migrations, seed.ts
â”‚       â””â”€â”€ src/
â”‚           â”œâ”€â”€ app.ts                        # Fastify bootstrap, plugins, global error handler, Pino redaction
â”‚           â”œâ”€â”€ config/                       # Zod-validated env config
â”‚           â”œâ”€â”€ core/                         # Auth guards, AES-256-GCM vault, Prisma user-scope helper, R2 client, AI proxy
â”‚           â”œâ”€â”€ events/                       # Typed DomainEventDispatcher, cooldowns, RuleEvaluator
â”‚           â”œâ”€â”€ modules/                      # auth, onboarding, dashboard, relationships, career, health, finance, growth, ops, ai, approvals, settings
â”‚           â””â”€â”€ workers/                      # BullMQ dispatcher, briefing, gmail-sync, health-trends, expiry, push-receipts, retention
â”œâ”€â”€ packages/
â”‚   â””â”€â”€ shared/
â”‚       â””â”€â”€ src/
â”‚           â”œâ”€â”€ schemas/                      # Zod request/response schemas shared by Mobile & API
â”‚           â”œâ”€â”€ types/                        # Domain events, enums, DTOs
â”‚           â””â”€â”€ theme/                        # Semantic color tokens & WCAG AA text pairs
â”œâ”€â”€ docker-compose.yml                        # Local PostgreSQL 16 + Redis 7 + MinIO (S3-compatible dev storage)
â”œâ”€â”€ pnpm-workspace.yaml
â”œâ”€â”€ tsconfig.base.json
â””â”€â”€ package.json
```

---

## 3. Navigation Architecture & Complete 102-Screen Inventory

To avoid the 7-tab overcrowding defect identified in the review while preserving **100% of the 11 modules and 102 screens**, the app uses:
- **5 Primary Bottom Tabs:**
  1. **Home** (`/(tabs)/index`) â€” Daily pulse, briefing card, pending approvals banner, unified today list, quick metrics.
  2. **Planner** (`/(tabs)/planner`) â€” Daily Operations, Month/Week/Timeline calendar, Tasks, Reminders, Document Expiry, Subscriptions.
  3. **AI** (`/(tabs)/ai`) â€” Highlighted center action tab for AI Chat, Voice Assistant, Pending Approvals, Recommendations, and Smart Rules.
  4. **Finance** (`/(tabs)/finance`) â€” Financial Overview, Income/Expenses, Budgets, Savings, Investments, Loans, Analytics.
  5. **Hub** (`/(tabs)/hub`) â€” Fast visual launcher + live summary badges for **Relationships**, **Career**, **Health**, **Personal Growth**, and **Settings**.
- **Contextual Modals & Bottom Sheets (`@gorhom/bottom-sheet`):** High-frequency input flows (`Add Contact`, `Task Creation`, `Add Transaction`, `Manual Health Log`, `AI Quick Actions`, `Interview Invitation`) open as fluid bottom sheets from any relevant screen.

### Complete 102-Screen Master Registry (Every Screen Mapped)

#### Section 01 â€” App Initialization (9 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S001` | Splash Screen | Native Splash + `app/_layout.tsx` | Branded launch screen while restoring encrypted session tokens. |
| `S002` | App Initialization Loading | `app/_layout.tsx` gate | Hydrates user profile, timezone, biometric lock check, and query cache. |
| `S003` | Welcome & Value Prop | `/(auth)/welcome` | Introduces "Your Life. One System." value proposition. |
| `S004` | Core Benefits | `/(auth)/welcome` (carousel) | Interactive slides showing Relationship, Career, Health, Finance, Growth & Automation loop. |
| `S005` | Sign Up | `/(auth)/sign-up` | Email + password + name registration with Zod validation & password strength rules. |
| `S006` | Log In | `/(auth)/sign-in` | Email/password sign-in; triggers refresh-token session creation. |
| `S007` | Google Sign-In | `/(auth)/sign-in` (PKCE OAuth) | Identity-only Google OAuth (`openid email profile`) via PKCE; server verifies `id_token`. |
| `S008` | Forgot Password | `/(auth)/forgot-password` | Requests password-reset OTP email with Redis rate-limiting. |
| `S009` | OTP Verification | `/(auth)/verify-otp` | 6-digit verification (account verify / password reset / step-up auth), max 5 attempts. |

#### Section 02 â€” Onboarding (12 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S010` | Personal Info Setup | `/(onboarding)/profile` | Full name, preferred currency (e.g., INR/USD), and auto-detected IANA timezone. |
| `S011` | Profile Photo | `/(onboarding)/photo` | Pick/crop avatar and upload directly to R2/S3 via presigned PUT URL. |
| `S012` | Daily Routine Setup | `/(onboarding)/routine` | Sets wake time, work hours, sleep target (default 7h), and morning/night briefing times. |
| `S013` | Life Priorities Selector | `/(onboarding)/priorities` | Ranks focus areas (Family, Career, Health, Finance, Learning) to personalize Dashboard cards. |
| `S014` | Interests & Goals | `/(onboarding)/goals` | Seeds initial daily/weekly growth targets (DSA, AI, English) & savings target. |
| `S015` | Connect Gmail | `/(onboarding)/gmail` | **Progressive:** Explains `gmail.readonly` scope; active in Phase 3+, "Set up later" in Phase 0â€“2. |
| `S016` | Google Calendar Sync | `/(onboarding)/calendar` | **Progressive:** Connects `calendar.events` scope (Phase 3+) or skips cleanly. |
| `S017` | Health Device Sync | `/(onboarding)/health` | **Progressive:** Requests Health Connect / HealthKit read permissions (Phase 4+) or manual mode. |
| `S018` | Notification Permissions | `/(onboarding)/notifications` | Requests OS push permission & registers `UserDevice` push token. |
| `S019` | Privacy & Permissions | `/(onboarding)/privacy` | Per-module AI consent toggles (`Finance`, `Health`, `Email`) + explicit human-approval pledge. |
| `S020` | AI Assistant Setup | `/(onboarding)/ai-setup` | Configures briefing tone (concise/coaching) and daily alert cap. |
| `S021` | Onboarding Complete | `/(onboarding)/complete` | Confirms setup, saves `onboardingCompletedAt`, triggers initial welcome briefing. |

#### Section 03 â€” Main Dashboard (10 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S022` | Home Dashboard | `/(tabs)/index` | Live cards for Today's Brief, Pending Approvals banner, Tasks, Relationships due, Finance & Health pulse. |
| `S023` | AI Daily Briefing | `/briefing/[id]` | Full 7 AM Morning / 10 PM Night summary with 1-tap actions across tasks, career, health & contacts. |
| `S024` | Today's Tasks | `/ops/today` | Unified view of today's tasks, scheduled events, and habit check-ins. |
| `S025` | Upcoming Events | `/ops/upcoming` | Chronological feed of upcoming meetings, interviews, birthdays, and renewals. |
| `S026` | Important Reminders | `/ops/reminders-feed` | Unified high-priority reminders aggregated from all modules (calls, bills, deadlines, docs). |
| `S027` | Daily Progress | `/progress` | Animated progress ring breaking down completed tasks, habits, and relationship check-ins. |
| `S028` | AI Assistant Quick Actions | Global Bottom Sheet | Fast launcher ("Log expense", "Add task", "Mark Amma called", "Ask AI"). |
| `S029` | Notification Center | `/notifications` | History of delivered alerts, deep links, read/unread state, and snooze controls. |
| `S030` | Global Search | `/search` | Debounced cross-module search across contacts, tasks, applications, emails, transactions, and docs. |
| `S031` | **Pending Approvals Inbox** | `/approvals` | **New (Critical):** Review, edit, approve, or reject AI-proposed actions (calendar adds, detected expenses, message drafts). |

#### Section 04 â€” Relationship Manager (8 Screens)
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

#### Section 05 â€” Career & Email Intelligence (10 Screens)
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
| `S048` | Follow-up Suggestions | `/career/follow-ups` | Identifies stale applications (>7â€“14 days silent) and drafts polite follow-up emails (user sends manually/via approval). |
| `S049` | Career Progress Analytics | `/career/analytics` | Funnel conversion rates, weekly application velocity, and response rate metrics. |

#### Section 06 â€” Health Manager (10 Screens)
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
| `S059` | **Manual Health Entry** | Bottom Sheet `/health/log` | **New (Review Fix):** Manual entry fallback for Blood Pressure (systolic/diastolic), Weight, Sleep, and Workouts. |

#### Section 07 â€” Finance Manager (10 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S060` | Financial Overview | `/(tabs)/finance` | Net cashflow, monthly income vs. expense, savings goal progress bar, optional biometric/privacy blur. |
| `S061` | Income Tracker | `/finance/income` | Salary, freelance, and bonus entries with monthly totals. |
| `S062` | Expense Tracker | `/finance/expenses` | `FlashList` of expenses filterable by category, date, and search. |
| `S063` | Add Transaction | Bottom Sheet `/finance/add` | Fast entry for Income/Expense/Investment/Saving with integer minor-unit precision & idempotency. |
| `S064` | Monthly Budget Planner | `/finance/budgets` | Per-category monthly limits (Food, Travel, Personal, etc.) with amber/red threshold bars. |
| `S065` | Savings Goals | `/finance/savings` | Dedicated goals (e.g., Emergency Fund: â‚¹7,500 / â‚¹10,000) with circular progress rings. |
| `S066` | Investment Portfolio | `/finance/investments` | Track mutual funds, SIPs, stocks, and FDs with growth area chart. |
| `S067` | Financial Reports & Analytics | `/finance/reports` | Month-over-month net savings, burn rate, and cashflow trends. |
| `S068` | Monthly Spending Breakdown | `/finance/breakdown` | Interactive donut chart showing percentage share per spending category. |
| `S069` | **Loans & Debt Tracker** | `/finance/loans` | **New (Review Fix):** Track active loans, EMI due dates, principal remaining, and payoff progress. |

#### Section 08 â€” Personal Growth (8 Screens)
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

#### Section 09 â€” Daily Operations (10 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S078` | Daily Planner | `/(tabs)/planner` | Primary Operations hub with segmented switch between Day, Week, Month, and Task views. |
| `S079` | Calendar Month View | `/(tabs)/planner` (segment) | Monthly grid merging Google Calendar events, tasks, birthdays, and renewals. |
| `S080` | Calendar Week View | `/(tabs)/planner` (segment) | 7-day strip with hourly load density and free-slot visibility. |
| `S081` | Task Management | `/ops/tasks` | Filterable task lists (Today, Overdue, Priority, Completed) with swipe-to-complete. |
| `S082` | Task Creation | Bottom Sheet `/ops/tasks/new` | Create task with due date/time, priority, module link, and optional recurrence rule. |
| `S083` | Reminders Management | `/ops/reminders` | Manage standalone and system-generated reminders, snooze presets, and quiet hours. |
| `S084` | Recurring Tasks | `/ops/recurring` | Manage RRULE-based habits/chores/bills (weekly, monthly, custom intervals). |
| `S085` | Document Expiry | `/ops/documents` | Track driving licence, passport, insurance expiry dates + upload encrypted scan to R2/S3. |
| `S086` | Subscription Tracker | `/ops/subscriptions` | Track Netflix/cloud/gym renewals, monthly/annual cost, and 3-day pre-renewal alerts. |
| `S087` | Daily Schedule Timeline | `/(tabs)/planner` (segment) | Hour-by-hour vertical timeline combining meetings, study blocks, and tasks. |

#### Section 10 â€” AI Personal Assistant & Automation Engine (6 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S088` | AI Assistant Chat | `/(tabs)/ai` | Context-aware conversational assistant across permitted modules; proposes actions via `PendingApproval`. |
| `S089` | Voice Assistant | `/ai/voice` | Record voice command $\rightarrow$ upload/transcribe $\rightarrow$ execute query or stage approval action. |
| `S090` | AI Daily Briefing Config | `/ai/briefing-config` | Customize 7 AM / 10 PM delivery times, included modules, and summary depth. |
| `S091` | AI Recommendations | `/ai/recommendations` | Prioritized cross-module insights (sleep deficit, budget warning, stale contact, interview prep). |
| `S092` | Smart Automation Rules | `/ai/rules` | Enable/configure rules (e.g., *Email $\rightarrow$ Career + Calendar*, *Sleep <6h $\rightarrow$ Lighten Study*) with cooldown & approval toggle. |
| `S093` | **Module Hub / Life Switcher** | `/(tabs)/hub` | Central launcher grid with live status counters for Relationships, Career, Health, Growth, Approvals & Settings. |

#### Section 11 â€” User Account & Settings (9 Screens)
| ID | Screen Name | Route / Presentation | Purpose & Expected Functionality |
| :--- | :--- | :--- | :--- |
| `S094` | Account & Profile Settings | `/settings/index` | Edit profile, photo, routine hours, timezone, currency, and daily targets post-onboarding. |
| `S095` | Connected Accounts | `/settings/connections` | Manage Gmail, Calendar, Health Connect/HealthKit status, scopes, last sync, and 1-tap disconnect/revoke. |
| `S096` | Privacy & Security | `/settings/privacy` | Per-module AI consent switches, biometric lock toggle, "Hide Balances" toggle, and Audit Log viewer. |
| `S097` | **Biometric Lock Shield** | `/lock` (Overlay) | **New (Review Fix):** FaceID / TouchID / BiometricPrompt gate protecting app open or Finance/Health tabs. |
| `S098` | Data Export | `/settings/export` | Step-up authenticated async export of all user data as ZIP (JSON + CSV) via presigned R2/S3 link. |
| `S099` | Subscription & Plans | `/settings/billing` | View current plan tier, AI usage limits, and StoreKit/Play Billing upgrade management. |
| `S100` | Help & Support | `/settings/support` | FAQ, diagnostics bundle (sanitized), and feedback submission. |
| `S101` | About My Life OS | `/settings/about` | App version, build number, privacy policy, terms, and open-source licenses. |
| `S102` | **Account Deletion** | `/settings/delete-account` | **New (Review Fix):** App Store/Play Store compliant hard-deletion flow with OTP step-up verification & S3/DB purge. |

---

## 4. Life Intelligence Engine & Typed Domain Event Dispatcher

AI in My Life OS is **not** a standalone chatbot â€” it is an **event-driven orchestration pipeline** connecting all 6 life domains safely.

### Typed Domain Events (`packages/shared`)
Every module emits normalized events into the `DomainEvent` outbox/BullMQ dispatcher:
- `email.candidate_received` / `email.classified`
- `career.deadline_approaching`
- `health.metrics_synced` / `health.sleep_deficit_detected`
- `finance.transaction_created` / `finance.budget_threshold_crossed`
- `relationship.cadence_overdue` / `relationship.commitment_due`
- `ops.document_expiring` / `ops.subscription_renewing`
- `growth.daily_goal_missed` / `growth.streak_at_risk`

### Execution Pipeline & Safeguards
1. **15-Minute Global Timezone Dispatcher & Safe Job IDs:** A single BullMQ repeatable job (connecting via read-only `mylife_dispatcher` role on view `v_schedule_due_users` â€” zero PII access) runs every 15 minutes and enqueues per-user jobs using **underscore/hyphen-separated job IDs** (`briefing_${type}_${userId}_${localDate}`, `push_${outboxId}` â€” never colons).
2. **Record Uniqueness + Transactional Outbox Push Delivery:**
   - BullMQ `jobId` prevents active queue duplicates, and PostgreSQL uniqueness (`DailyBriefing @@unique([userId, localDate, type])` via `INSERT ... ON CONFLICT DO NOTHING`) prevents duplicate *briefing records* across retries and Redis job removal.
   - To prevent duplicate *push deliveries* across mid-flight worker crashes, briefing/alert creation atomically inserts a **`NotificationOutbox`** row (`deliveryStatus = PENDING`, partial unique index on `dedupeKey`) in the **same DB transaction**. The push-delivery worker claims the row via an atomic conditional update (`PENDING | FAILED_RETRYABLE -> SENDING`) before calling Expo Push, then records `SENT` + `expoTicketId` (reconciling stale `SENDING` locks >5m via Expo receipt checks).
3. **2-Stage Career Email Pipeline & Multi-Layer Prompt-Injection Defense:**
   - *Stage 1 (Deterministic):* Filter new `history.list` messages by career keywords/domains before calling any LLM.
   - *Stage 2 (Defense-in-Depth):* Untrusted-data delimiters (`<untrusted_email_data>`) alone are **not** a security boundary. All LLM calls enforce **strict JSON Schema structured outputs** + server-side **Zod validation** (bounded lengths, strict enums, date parsing), restrict outputs strictly to **allowlisted action types**, bind authorization (`userId`) deterministically on the backend (never from LLM output), and route sensitive/external actions through `PendingApproval`.
4. **Human-in-the-Loop Gate (`PendingApproval`):**
   - Any external write or sensitive action (**creating Google Calendar events, logging inferred transactions, drafting/sending messages, auto-rescheduling tasks**) creates a `PendingApproval` row (`status = PENDING`, `expiresAt`) and surfaces in `S031 Pending Approvals Inbox` + push notification.
   - **Zero sensitive actions execute without explicit user tap (`Approve` / `Edit & Approve`).**
5. **Graceful Degradation:** If the AI provider times out or hits rate limits, BullMQ retries 3x with exponential backoff, then falls back to a **deterministic template briefing** assembled from PostgreSQL counts so the 7 AM briefing never fails silently.

---

## 5. External Integrations & Permissions

| Integration | Scopes / Permissions | Sync Mechanism | Security & Store Notes |
| :--- | :--- | :--- | :--- |
| **Google Sign-In** | `openid`, `email`, `profile` | Mobile PKCE $\rightarrow$ Backend `id_token` verify | Identity only; separate from Gmail/Calendar scopes. |
| **Gmail API** | `gmail.readonly` (minimum privilege) | Incremental `history.list` (`lastHistoryId`) + optional Pub/Sub | OAuth tokens protected via Envelope Encryption (DEK + KMS KEK, or explicitly flagged Direct AES-256-GCM MVP with key versioning). **Note:** Public release >100 users requires Google Restricted Scope CASA verification. |
| **Google Calendar API** | `calendar.events` | Incremental sync + write **only** after `PendingApproval` | Requested incrementally when user enables Calendar sync. |
| **Android Health Connect** | Read: Sleep, Steps, HeartRate, Weight, Exercise, BloodPressure | On-foreground + periodic background sync via `react-native-health-connect` | Requires `expo-dev-client` + Play Store Health Connect declaration form. |
| **Apple HealthKit** | Read: SleepAnalysis, StepCount, HeartRate, BodyMass, Workouts, BloodPressure | Native HealthKit observer/query via `react-native-health` | Requires `expo-dev-client` + iOS HealthKit entitlement & purpose strings. |
| **Expo Push (FCM/APNs)** | OS Notification Permission | `UserDevice` token registry + transactional `NotificationOutbox` (`PENDING -> SENDING -> SENT`) + receipt cleanup | Deep-links to `/approvals`, `/briefing/[id]`, `/career/emails/[id]`. |
| **Cloudflare R2 / AWS S3** | Private bucket (zero public ACL) | Server-generated keys (`users/{userId}/{cat}/{uuid}.{ext}`) in `StoredObject`; 5-min presigned PUT/GET URLs | Enforces upload-size caps, magic-byte MIME validation, and async malware scan (`scanStatus === 'CLEAN'` required before download URLs). |

---

## 6. API Conventions, Error Handling, Logging & Offline Sync

### API Conventions (`/api/v1/...`)
- **Validation:** Every `params`, `query`, `body`, and `response` uses `packages/shared` Zod schemas via `fastify-type-provider-zod`.
- **Auth, DB Roles & RLS Isolation:** Every protected route and per-user BullMQ worker connects as non-owner `mylife_app` (`NOBYPASSRLS`) and wraps operations in `prisma.$transaction` executing `SELECT set_config('app.current_user_id', userId, true)` (transaction-local, safe under connection pooling) against `FORCE ROW LEVEL SECURITY` tables and composite FKs (`(id, userId)`). Schema migrations run separately via `mylife_migrator`.
- **Financial Serialization, Constraints & State Guards:** Monetary values are stored as PostgreSQL `BigInt` minor units (`CHECK` constraints on sign/bounds and `currency ~ '^[A-Z]{3}$'`) and serialized in JSON DTOs as **decimal strings** (`"amountDecimal": "1250.50"`, `"amountMinor": "125050"`, `"currency": "INR"`). Mobile & shared helpers use `BigInt` integer math + ISO-4217 minor-unit lookup (`INR: 2`, `USD: 2`, `JPY: 0`, `KWD: 3`) â€” **never floating-point arithmetic**. Stateful models enforce monotonic transitions (`PendingApproval`, `Commitment`, `StoredObject`, `NotificationOutbox`, `AccountPurgeJob`).
- **Idempotency:** All `POST` mutation endpoints that can be retried offline accept `Idempotency-Key: <uuid>` (enforced via **partial unique indexes** `WHERE idempotencyKey IS NOT NULL` + non-empty `CHECK` constraints).
- **Cursor Pagination:** List endpoints (`transactions`, `emails`, `notifications`, `auditLogs`) return `{ items, nextCursor }`.

### Standard Error Envelope & Logging
```json
{
  "error": {
    "code": "VALIDATION_ERROR | UNAUTHORIZED | FORBIDDEN | NOT_FOUND | CONFLICT | RATE_LIMITED | INTERNAL_ERROR",
    "message": "Human-readable safe error message",
    "details": {},
    "requestId": "req_01J..."
  }
}
```
- **Logging:** Fastify **Pino** JSON logs with mandatory `redact` paths (`req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.otp`, `*.accessToken`, `*.refreshToken`, `*.amountMinor`).
- **Health Endpoints:** `GET /health/live` (process up) and `GET /health/ready` (verifies PostgreSQL `SELECT 1` + Redis `PING`).

### Offline Synchronization Strategy (Mobile)
1. **Read Persistence:** TanStack Query persisted to MMKV (`createSyncStoragePersister`) for instant cold-start rendering of Today's Dashboard, Contacts, and Tasks.
2. **Offline Mutations:** Selected high-frequency mutations (`Add Transaction`, `Toggle Task`, `Log Habit`, `Log Contact Interaction`) are queued offline by TanStack Query with pre-generated UUID `idempotencyKey` and replayed automatically on reconnect (`NetInfo`) without creating duplicates.
3. **UI Transparency:** `<OfflineBanner />` clearly informs the user when viewing cached data or queuing offline changes.

---

## 7. Production Readiness & Deployment Baseline

- **Containers & Env:** Multi-stage `Dockerfile` for API + Worker processes; Zod-validated startup environment (`DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `KEK_KEY_V1` / `KMS_KEY_ID`, `AUDIT_HMAC_SALT`, `R2_*`, `AI_API_KEY`, `SENTRY_DSN`).
- **Mobile Builds:** EAS Build profiles (`development` with `expo-dev-client`, `preview` internal APK/TestFlight, `production` store builds) + EAS Update for JS-only bugfixes.
- **Database Migrations & Purge Compliance:** `prisma migrate deploy` (using `mylife_migrator`) runs as a pre-deploy CI/CD release step with automated daily encrypted PostgreSQL backups (30-day TTL + `ComplianceAuditEvent.subjectHash` tombstone verification on DR restore) and independent zero-FK `AccountPurgeJob`/`PurgeRecoveryOutbox` verification (`ListObjectsV2` zero-key check on R2/S3).
- **Monitoring:** Sentry crash/error tracking (PII scrubbing enabled on both mobile and API, 30-day retention) + BullMQ dead-letter queue alerting + ClamAV/AV object scan worker monitoring.
