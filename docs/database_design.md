# My Life OS â€” Complete Database Design (PostgreSQL 16 + Prisma)

This design resolves every database, isolation, encryption, object-storage, financial-precision, and purge-retention requirement across [technical_review_report.md](./technical_review_report.md) and the final architecture & security corrections.

---

## 1. Cross-Cutting Database Standards

1. **Universal `userId` + Composite Foreign-Key Isolation:**
   - Every domain and child table includes `userId UUID NOT NULL` with `ON DELETE CASCADE` to `User(id)`.
   - All parent tables declare `@@unique([id, userId])`.
   - All child tables declare **composite foreign keys** `(parentId, userId) REFERENCES Parent(id, userId)` (PostgreSQL `MATCH SIMPLE` skips nullable FKs when `NULL` and strictly enforces tenant ownership whenever `NOT NULL`). This makes cross-user parent-child linking **impossible at the database engine level**.
2. **PostgreSQL Row-Level Security (RLS), Roles & Worker Isolation:**
   - Separate database roles: `mylife_migrator` (table owner, used **only** for CI/CD migrations), **`mylife_app`** (non-superuser, non-owner, `NOBYPASSRLS`, CRUD privileges only), and **`mylife_dispatcher`** (read-only on a restricted scheduling projection `v_schedule_due_users` exposing only `userId`, `ianaTimezone`, and `next*At` timestamps â€” zero PII/finance/health access).
   - Enable `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` **and** `ALTER TABLE ... FORCE ROW LEVEL SECURITY` on every tenant-scoped table.
   - API routes and per-user BullMQ workers connect as `mylife_app` and wrap every tenant operation in `prisma.$transaction`, executing `SELECT set_config('app.current_user_id', $1, true)` (`is_local = true` scopes strictly to the active transaction, safe under PgBouncer transaction pooling).
3. **UTC Timestamps vs. `localDate` Accuracy:**
   - System timestamps (`createdAt`, `updatedAt`, `occurredAt`, `expiresAt`) are stored in **UTC (`TIMESTAMPTZ`)**.
   - Daily aggregates & streaks (`HealthMetricDaily`, `HabitLog`, `DailyBriefing`, `LearningSession`, `Transaction`) store an explicit `localDate` (`@db.Date`, e.g., `2026-12-08`) computed using `User.ianaTimezone`.
4. **Transactional Outbox, Briefing Uniqueness & Idempotent Push Delivery:**
   - `DailyBriefing` enforces `@@unique([userId, localDate, type])` (`INSERT ... ON CONFLICT DO NOTHING`), preventing duplicate *briefing records*.
   - Because record uniqueness alone does not prevent duplicate *push deliveries* across mid-flight crashes/retries, briefing/alert creation atomically writes a **`NotificationOutbox`** row inside the **same database transaction**. Push workers transition `PENDING -> SENDING -> SENT` via an atomic conditional update (`WHERE id = $1 AND deliveryStatus IN ('PENDING', 'FAILED_RETRYABLE')`) before calling Expo Push.
5. **Financial Precision & Database `CHECK` Constraints:**
   - All monetary values are stored as **`BigInt` minor units** + ISO-4217 `currency` (`CHECK (currency ~ '^[A-Z]{3}$')`).
   - Database `CHECK` constraints enforce: `Transaction.amount_minor > 0` (sign determined by `type`), `BudgetCategory.limit_minor >= 0`, `alert_threshold_pct BETWEEN 1 AND 100`, `SavingsGoal.target_minor > 0`, `SavingsGoal.current_minor >= 0`, `InvestmentHolding.invested_minor >= 0`, `current_value_minor >= 0`, `LoanAccount.principal_minor > 0`, `remaining_minor >= 0`, `due_day_of_month BETWEEN 1 AND 31`, `interest_rate_bps BETWEEN 0 AND 100000`, `SubscriptionItem.amount_minor >= 0`.
   - API DTOs serialize monetary amounts as **decimal strings** (`"amountDecimal": "1250.50"`, `"amountMinor": "125050"`) â€” never floating-point JSON numbers.
6. **Nullable Idempotency & Deduplication Keys:**
   - Offline-capable create entities (`Transaction`, `HabitLog`, `InteractionLog`, `Task`) and `NotificationOutbox` / `NotificationLog` use **partial unique indexes** (`CREATE UNIQUE INDEX ... ON table(user_id, key) WHERE key IS NOT NULL`) paired with `CHECK (key IS NULL OR length(trim(key)) > 0)` and Zod UUID validation, preventing empty-string collisions while permitting arbitrary `NULL` rows.
7. **Soft Delete vs. Resumable Hard Purge:**
   - User-editable domain entities carry `deletedAt DateTime?` for undo & offline sync tombstones.
   - `AccountPurgeJob` and `PurgeRecoveryOutbox` have **no foreign key to `User(id)`** (`ON DELETE CASCADE` would destroy recovery state when `User` is deleted). They survive `User` deletion independently so OAuth revocation and R2/S3 `users/{userId}/*` purge retries remain fully resumable until `VERIFIED_COMPLETE`.

---

## 2. Entity-Relationship Overview

```mermaid
erDiagram
    User ||--|| UserPreferences : has
    User ||--o{ RefreshToken : owns
    User ||--o{ UserDevice : registers
    User ||--o{ ConnectedAccount : connects
    User ||--o{ StoredObject : owns
    User ||--o{ Contact : manages
    Contact ||--o{ InteractionLog : "composite (contactId, userId)"
    Contact ||--o{ Commitment : "composite (contactId, userId)"
    User ||--o{ JobApplication : tracks
    JobApplication ||--o{ CareerEmail : "composite (applicationId, userId)"
    JobApplication ||--o{ InterviewEvent : "composite (applicationId, userId)"
    User ||--o{ HealthMetricDaily : records
    User ||--o{ WorkoutSession : logs
    User ||--o{ Transaction : records
    User ||--o{ BudgetCategory : sets
    User ||--o{ SavingsGoal : saves
    User ||--o{ InvestmentHolding : holds
    User ||--o{ LoanAccount : owes
    User ||--o{ Goal : defines
    Goal ||--o{ GoalMilestone : "composite (goalId, userId)"
    Goal ||--o{ HabitLog : "composite (goalId, userId)"
    Goal ||--o{ LearningSession : "composite (goalId, userId)"
    User ||--o{ Task : plans
    User ||--o{ CalendarEvent : syncs
    User ||--o{ DocumentExpiry : tracks
    User ||--o{ SubscriptionItem : monitors
    User ||--o{ DailyBriefing : receives
    DailyBriefing ||--o| NotificationOutbox : "enqueues atomically"
    User ||--o{ AiConversation : chats
    AiConversation ||--o{ AiMessage : "composite (conversationId, userId)"
    User ||--o{ AutomationRule : configures
    User ||--o{ PendingApproval : reviews
    User ||--o{ AuditLog : audits
    AccountPurgeJob ||--o{ PurgeRecoveryOutbox : "independent (no FK to User)"
    AccountPurgeJob ||--o| ComplianceAuditEvent : emits
```

---

## 3. Complete Entity & Field Specification

### A. Identity, Auth, Devices, Object Storage & Purge
| Table | Key Columns & Types | Constraints, Composite FKs & Indexes |
| :--- | :--- | :--- |
| **`User`** | `id (UUID PK)`, `email (unique)`, `passwordHash?`, `fullName`, `avatarObjectId? (UUID)`, `ianaTimezone (default "UTC")`, `currency (default "INR")`, `emailVerifiedAt?`, `onboardingCompletedAt?`, `biometricLockEnabled (bool)`, `hideBalances (bool)`, `deletionRequestedAt?`, `createdAt`, `updatedAt` | `@@index([email])`; FK `(avatarObjectId, id) -> StoredObject(id, userId)` |
| **`UserPreferences`** | `id`, `userId (unique FK)`, `wakeTimeLocal ("07:00")`, `sleepTimeLocal ("23:00")`, `morningBriefTimeLocal ("07:00")`, `nightReviewTimeLocal ("22:00")`, `nextMorningBriefAt (TIMESTAMPTZ)`, `nextNightReviewAt (TIMESTAMPTZ)`, `nextRelationshipCheckAt (TIMESTAMPTZ)`, `sleepTargetMinutes (default 420)`, `stepsTarget (default 8000)`, `monthlySavingsTargetMinor (BigInt)`, `prioritiesJson`, `aiTone`, `aiAllowFinance (bool default false)`, `aiAllowHealth (bool default false)`, `aiAllowEmail (bool default true)`, `quietHoursStart?`, `quietHoursEnd?` | `@@index([nextMorningBriefAt])`, `@@index([nextNightReviewAt])`, `@@index([nextRelationshipCheckAt])` |
| **`RefreshToken`** | `id`, `userId (FK)`, `familyId (UUID)`, `tokenHash (unique)`, `deviceName`, `expiresAt`, `revokedAt?`, `replacedById?`, `createdAt` | `@@index([userId, revokedAt])`, `@@index([familyId])` |
| **`OtpVerification`** | `id`, `userId? (FK)`, `email`, `purpose (VERIFY_EMAIL \| RESET_PASSWORD \| STEP_UP_DELETE \| STEP_UP_EXPORT)`, `codeHash`, `attempts (default 0)`, `maxAttempts (default 5)`, `expiresAt`, `consumedAt?`, `createdAt` | `@@index([email, purpose, expiresAt])` |
| **`UserDevice`** | `id`, `userId (FK)`, `expoPushToken`, `platform (IOS \| ANDROID)`, `appVersion`, `ianaTimezone`, `isActive (bool)`, `lastSeenAt`, `createdAt` | `@@unique([userId, expoPushToken])`, `@@index([userId, isActive])` |
| **`ConnectedAccount`** | `id`, `userId (FK)`, `provider (GMAIL \| GOOGLE_CALENDAR \| HEALTH_CONNECT \| APPLE_HEALTHKIT)`, `externalAccountEmail?`, `scopes (String[])`, `encryptionMode (DIRECT_AES_GCM \| ENVELOPE_KMS)`, `kekKeyVersion (String, e.g. "v1")`, `encryptedDek? (Bytes/Base64)`, `encryptedAccessToken?`, `accessTokenIv?`, `accessTokenAuthTag?`, `encryptedRefreshToken?`, `refreshTokenIv?`, `refreshTokenAuthTag?`, `tokenExpiresAt?`, `lastHistoryId?`, `lastSyncedAt?`, `syncStatus (ACTIVE \| EXPIRED \| REVOKED \| ERROR)`, `lastError?`, `createdAt`, `updatedAt` | `@@unique([userId, provider])` |
| **`StoredObject`** | `id (UUID PK)`, `userId (FK)`, `bucket`, `objectKey (unique, server-generated "users/{userId}/{cat}/{uuid}.{ext}")`, `category (AVATAR \| DOCUMENT_SCAN \| VOICE_CLIP \| DATA_EXPORT)`, `declaredMimeType`, `verifiedMimeType?`, `sizeBytes (BigInt)`, `sha256?`, `scanStatus (PENDING_UPLOAD \| SCANNING \| CLEAN \| INFECTED \| FAILED)`, `scannedAt?`, `deletedAt?`, `createdAt`, `updatedAt` | `@@unique([id, userId])`, `@@index([userId, category, scanStatus])` |
| **`AccountPurgeJob`** | `id (UUID PK)`, `targetUserId (UUID unique â€” NO FK to User)`, `userStoragePrefix (String, "users/{userId}/")`, `status (INITIATED \| SESSIONS_REVOKED \| OAUTH_REVOKED \| DB_PURGED \| STORAGE_PURGED \| VERIFIED_COMPLETE \| FAILED)`, `oauthRevokeDone (bool)`, `dbPurgeDone (bool)`, `storagePurgeDone (bool)`, `storageObjectsDeleted (Int default 0)`, `attemptCount (Int default 0)`, `lastError?`, `initiatedAt`, `completedAt?` | **No FK to `User`** so job survives `User` deletion; `@@index([status, initiatedAt])` |
| **`PurgeRecoveryOutbox`** | `id (UUID PK)`, `purgeJobId (FK -> AccountPurgeJob)`, `stepType (REVOKE_OAUTH \| DELETE_STORAGE_PREFIX)`, `encryptedRevokePayload?`, `storagePrefix?`, `status (PENDING \| DONE \| FAILED)`, `attemptCount (default 0)`, `lastError?`, `updatedAt` | **No FK to `User`**; cleared immediately once `stepType` finishes; `@@index([purgeJobId, status])` |
| **`ComplianceAuditEvent`** | `id (UUID PK)`, `subjectHash (HMAC-SHA256 of userId)`, `eventType (ACCOUNT_PURGE_COMPLETED \| DATA_EXPORT_COMPLETED \| ABUSE_TERMINATION)`, `purgeReceiptId (UUID)`, `occurredAt` | `@@index([subjectHash, occurredAt])` â€” **Zero PII** (no email, name, IP, or payload) |

### B. Relationship Manager (Section 04)
| Table | Key Columns & Types | Constraints, Composite FKs & Indexes |
| :--- | :--- | :--- |
| **`Contact`** | `id`, `userId (FK)`, `fullName`, `relationshipType (PARENT \| SIBLING \| FRIEND \| MENTOR \| RELATIVE \| COLLEAGUE)`, `phone?`, `email?`, `birthdayMonth?`, `birthdayDay?`, `cadenceDays (Int)`, `lastContactedAt?`, `nextContactAt?`, `notes?`, `deletedAt?`, `createdAt`, `updatedAt` | `@@unique([id, userId])`, `@@index([userId, deletedAt, nextContactAt])`, `@@index([userId, birthdayMonth, birthdayDay])` |
| **`InteractionLog`** | `id`, `userId (FK)`, `contactId (UUID)`, `channel (CALL \| MESSAGE \| IN_PERSON \| VIDEO)`, `summary?`, `occurredAt`, `idempotencyKey?`, `createdAt` | **Composite FK:** `(contactId, userId) -> Contact(id, userId)`; `@@unique([userId, idempotencyKey])`, `@@index([userId, contactId, occurredAt(sort: Desc)])` |
| **`Commitment`** | `id`, `userId (FK)`, `contactId? (UUID)`, `title`, `dueAt`, `status (PENDING \| COMPLETED \| SNOOZED \| CANCELLED)`, `followUpCount (default 0)`, `lastRemindedAt?`, `deletedAt?`, `createdAt`, `updatedAt` | **Composite FK (nullable):** `(contactId, userId) -> Contact(id, userId)`; `@@index([userId, status, dueAt])` |

### C. Career & Email Intelligence (Section 05)
| Table | Key Columns & Types | Constraints, Composite FKs & Indexes |
| :--- | :--- | :--- |
| **`JobApplication`** | `id`, `userId (FK)`, `companyName`, `roleTitle`, `stage (APPLIED \| ASSESSMENT \| INTERVIEW \| OFFER \| REJECTED \| WITHDRAWN)`, `appliedAt?`, `nextDeadlineAt?`, `sourceUrl?`, `notes?`, `lastEmailAt?`, `deletedAt?`, `createdAt`, `updatedAt` | `@@unique([id, userId])`, `@@index([userId, deletedAt, stage])`, `@@index([userId, nextDeadlineAt])` |
| **`CareerEmail`** | `id`, `userId (FK)`, `applicationId? (UUID)`, `gmailMessageId`, `gmailThreadId`, `subject`, `sender`, `snippet`, `category (INTERVIEW \| ASSESSMENT \| HR_UPDATE \| OFFER \| REJECTION \| OTHER)`, `confidenceScore (Float)`, `extractedCompany?`, `extractedDeadlineAt?`, `extractedInterviewAt?`, `receivedAt`, `isDismissed (bool default false)`, `createdAt` | **Composite FK (nullable):** `(applicationId, userId) -> JobApplication(id, userId)`; `@@unique([userId, gmailMessageId])`, `@@index([userId, receivedAt(sort: Desc)])`, `@@index([userId, category])` |
| **`InterviewEvent`** | `id`, `userId (FK)`, `applicationId (UUID)`, `title`, `startsAt`, `endsAt?`, `meetingUrl?`, `prepChecklistJson?`, `prepNotes?`, `googleCalendarEventId?`, `deletedAt?`, `createdAt`, `updatedAt` | **Composite FK:** `(applicationId, userId) -> JobApplication(id, userId)`; `@@index([userId, startsAt])` |

### D. Health Manager (Section 06)
| Table | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- |
| **`HealthMetricDaily`** | `id`, `userId (FK)`, `localDate (@db.Date)`, `steps (Int?)`, `activeMinutes (Int?)`, `sleepMinutes (Int?)`, `avgHeartRate (Int?)`, `restingHeartRate (Int?)`, `weightGrams (Int?)`, `bpSystolic (Int?)`, `bpDiastolic (Int?)`, `source (HEALTH_CONNECT \| APPLE_HEALTHKIT \| MANUAL)`, `syncedAt`, `createdAt`, `updatedAt` | `@@unique([userId, localDate])`, `@@index([userId, localDate(sort: Desc)])` |
| **`WorkoutSession`** | `id`, `userId (FK)`, `localDate (@db.Date)`, `activityType`, `durationMinutes`, `caloriesBurned?`, `avgHeartRate?`, `source (HEALTH_CONNECT \| APPLE_HEALTHKIT \| MANUAL)`, `externalId?`, `startedAt`, `createdAt` | `@@unique([userId, source, externalId])`, `@@index([userId, startedAt(sort: Desc)])` |

### E. Finance Manager (Section 07)
| Table | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- |
| **`Transaction`** | `id`, `userId (FK)`, `type (INCOME \| EXPENSE \| INVESTMENT \| SAVING)`, `category`, `amountMinor (BigInt)`, `currency (String)`, `note?`, `occurredAt`, `localDate (@db.Date)`, `source (MANUAL \| RECURRING \| AI_APPROVED)`, `idempotencyKey?`, `deletedAt?`, `createdAt`, `updatedAt` | `@@unique([userId, idempotencyKey])`, `@@index([userId, deletedAt, occurredAt(sort: Desc)])`, `@@index([userId, type, localDate])` |
| **`BudgetCategory`** | `id`, `userId (FK)`, `category`, `monthKey (String, e.g. "2026-12")`, `limitMinor (BigInt)`, `currency`, `alertThresholdPct (default 80)`, `createdAt`, `updatedAt` | `@@unique([userId, category, monthKey])` |
| **`SavingsGoal`** | `id`, `userId (FK)`, `title`, `targetMinor (BigInt)`, `currentMinor (BigInt)`, `currency`, `targetDate? (@db.Date)`, `deletedAt?`, `createdAt`, `updatedAt` | `@@index([userId, deletedAt])` |
| **`InvestmentHolding`** | `id`, `userId (FK)`, `name`, `assetType (MUTUAL_FUND \| STOCK \| FD \| CRYPTO \| OTHER)`, `investedMinor (BigInt)`, `currentValueMinor (BigInt)`, `currency`, `sipMonthlyMinor? (BigInt)`, `deletedAt?`, `createdAt`, `updatedAt` | `@@index([userId, deletedAt])` |
| **`LoanAccount`** | `id`, `userId (FK)`, `lenderName`, `loanType (EDUCATION \| PERSONAL \| HOME \| VEHICLE \| CREDIT_CARD)`, `principalMinor (BigInt)`, `remainingMinor (BigInt)`, `emiMinor? (BigInt)`, `dueDayOfMonth?`, `interestRateBps? (Int)`, `currency`, `deletedAt?`, `createdAt`, `updatedAt` | `@@index([userId, deletedAt])` |

### F. Personal Growth (Section 08)
| Table | Key Columns & Types | Constraints, Composite FKs & Indexes |
| :--- | :--- | :--- |
| **`Goal`** | `id`, `userId (FK)`, `title`, `skillCategory (DSA \| AI \| ENGLISH \| PROJECT \| OTHER)`, `frequency (DAILY \| WEEKLY \| MONTHLY)`, `targetMinutes (Int)`, `currentStreak (Int default 0)`, `longestStreak (Int default 0)`, `isActive (bool default true)`, `deletedAt?`, `createdAt`, `updatedAt` | `@@unique([id, userId])`, `@@index([userId, deletedAt, isActive])` |
| **`GoalMilestone`** | `id`, `userId (FK)`, `goalId (UUID)`, `title`, `sortOrder`, `completedAt?`, `createdAt` | **Composite FK:** `(goalId, userId) -> Goal(id, userId)`; `@@index([userId, goalId, sortOrder])` |
| **`HabitLog`** | `id`, `userId (FK)`, `goalId (UUID)`, `localDate (@db.Date)`, `completedMinutes (Int)`, `completed (bool default true)`, `note?`, `idempotencyKey?`, `createdAt` | **Composite FK:** `(goalId, userId) -> Goal(id, userId)`; `@@unique([goalId, localDate])`, `@@unique([userId, idempotencyKey])`, `@@index([userId, localDate(sort: Desc)])` |
| **`LearningSession`** | `id`, `userId (FK)`, `goalId? (UUID)`, `title`, `scheduledStartAt`, `scheduledEndAt`, `localDate (@db.Date)`, `status (PLANNED \| COMPLETED \| SKIPPED)`, `createdAt`, `updatedAt` | **Composite FK (nullable):** `(goalId, userId) -> Goal(id, userId)`; `@@index([userId, localDate, status])` |

### G. Daily Operations (Section 09)
| Table | Key Columns & Types | Constraints, Composite FKs & Indexes |
| :--- | :--- | :--- |
| **`Task`** | `id`, `userId (FK)`, `title`, `description?`, `priority (LOW \| MEDIUM \| HIGH \| URGENT)`, `status (TODO \| IN_PROGRESS \| DONE)`, `dueAt?`, `completedAt?`, `rrule?`, `moduleRefType?`, `moduleRefId?`, `idempotencyKey?`, `deletedAt?`, `createdAt`, `updatedAt` | `@@unique([userId, idempotencyKey])`, `@@index([userId, deletedAt, status, dueAt])` |
| **`CalendarEvent`** | `id`, `userId (FK)`, `title`, `startsAt`, `endsAt`, `location?`, `source (INTERNAL \| GOOGLE_CALENDAR)`, `externalEventId?`, `moduleRefType?`, `moduleRefId?`, `deletedAt?`, `createdAt`, `updatedAt` | `@@unique([userId, source, externalEventId])`, `@@index([userId, deletedAt, startsAt])` |
| **`DocumentExpiry`** | `id`, `userId (FK)`, `title`, `documentType (DRIVING_LICENCE \| PASSPORT \| INSURANCE \| ID_CARD \| OTHER)`, `expiresOn (@db.Date)`, `scanObjectId? (UUID)`, `lastAlertStage?`, `deletedAt?`, `createdAt`, `updatedAt` | **Composite FK (nullable):** `(scanObjectId, userId) -> StoredObject(id, userId)`; `@@index([userId, deletedAt, expiresOn])` |
| **`SubscriptionItem`** | `id`, `userId (FK)`, `serviceName`, `amountMinor (BigInt)`, `currency`, `billingCycle (MONTHLY \| QUARTERLY \| YEARLY)`, `nextRenewalOn (@db.Date)`, `autoRenew (bool default true)`, `lastAlertOn? (@db.Date)`, `deletedAt?`, `createdAt`, `updatedAt` | `@@index([userId, deletedAt, nextRenewalOn])` |

### H. AI Engine, Briefings, Automation, Approvals & Audit (Sections 03, 10, 11)
| Table | Key Columns & Types | Constraints, Composite FKs & Indexes |
| :--- | :--- | :--- |
| **`DailyBriefing`** | `id`, `userId (FK)`, `localDate (@db.Date)`, `type (MORNING \| NIGHT)`, `summaryText`, `payloadJson`, `generationMode (LLM \| TEMPLATE_FALLBACK)`, `readAt?`, `createdAt` | `@@unique([userId, localDate, type])`, `@@index([userId, createdAt(sort: Desc)])` |
| **`AiConversation`** | `id`, `userId (FK)`, `title`, `createdAt`, `updatedAt` | `@@unique([id, userId])`, `@@index([userId, updatedAt(sort: Desc)])` |
| **`AiMessage`** | `id`, `userId (FK)`, `conversationId (UUID)`, `role (USER \| ASSISTANT \| SYSTEM)`, `content`, `audioObjectId? (UUID)`, `proposedApprovalId? (UUID)`, `createdAt` | **Composite FKs:** `(conversationId, userId) -> AiConversation(id, userId)`, nullable `(audioObjectId, userId) -> StoredObject(id, userId)`, nullable `(proposedApprovalId, userId) -> PendingApproval(id, userId)`; `@@index([userId, conversationId, createdAt])` |
| **`AutomationRule`** | `id`, `userId (FK)`, `name`, `triggerEventType`, `conditionJson`, `actionType`, `actionTemplateJson`, `requiresApproval (bool default true)`, `cooldownHours (Int default 24)`, `lastTriggeredAt?`, `isEnabled (bool default true)`, `createdAt`, `updatedAt` | `@@index([userId, triggerEventType, isEnabled])` |
| **`DomainEventLog`** | `id`, `userId (FK)`, `eventType`, `dedupeKey`, `payloadJson`, `processedAt?`, `createdAt` | `@@unique([userId, dedupeKey])`, `@@index([userId, createdAt(sort: Desc)])` |
| **`PendingApproval`** | `id`, `userId (FK)`, `sourceType (GMAIL_AI \| RULE_ENGINE \| AI_CHAT)`, `actionType (CREATE_CALENDAR_EVENT \| CREATE_TASK \| LOG_TRANSACTION \| DRAFT_MESSAGE \| RESCHEDULE_STUDY)`, `title`, `description`, `proposedPayloadJson`, `status (PENDING \| APPROVED \| REJECTED \| EXPIRED)`, `expiresAt`, `resolvedAt?`, `createdAt` | `@@unique([id, userId])`, `@@index([userId, status, createdAt(sort: Desc)])` |
| **`NotificationOutbox`** | `id (UUID PK)`, `userId (FK)`, `category`, `title`, `body`, `deepLink`, `dedupeKey?`, `deliveryStatus (PENDING \| SENDING \| SENT \| FAILED_RETRYABLE \| FAILED_PERMANENT)`, `attemptCount (Int default 0)`, `lockedAt?`, `expoTicketId?`, `lastError?`, `createdAt`, `sentAt?` | Partial unique index `(userId, dedupeKey) WHERE dedupeKey IS NOT NULL`; `@@index([deliveryStatus, lockedAt])` |
| **`NotificationLog`** | `id`, `userId (FK)`, `outboxId? (UUID)`, `category`, `title`, `body`, `deepLink`, `dedupeKey?`, `readAt?`, `sentAt`, `createdAt` | Partial unique index `(userId, dedupeKey) WHERE dedupeKey IS NOT NULL`; `@@index([userId, sentAt(sort: Desc)])` |
| **`AuditLog`** | `id`, `userId (FK)`, `actor (USER \| SYSTEM \| AI_ENGINE)`, `action`, `entityType`, `entityId?`, `metadataJson?`, `ipAddress?`, `createdAt` | `@@index([userId, createdAt(sort: Desc)])` â€” Purged on account deletion; purge receipt emitted to `ComplianceAuditEvent` |

### I. Enforced State-Machine Transitions (Backend + Atomic DB Guards)
All stateful entities enforce monotonic/allowlisted transitions via `UPDATE ... WHERE id = $id AND user_id = $userId AND status IN (...)`:
- **`PendingApproval.status`:** `PENDING -> APPROVED | REJECTED | EXPIRED` (terminal states immutable).
- **`Commitment.status`:** `PENDING -> SNOOZED | COMPLETED | CANCELLED`; `SNOOZED -> PENDING | COMPLETED | CANCELLED`.
- **`Task.status`:** `TODO <-> IN_PROGRESS -> DONE`; `DONE -> TODO` (blocked if `deletedAt IS NOT NULL`).
- **`StoredObject.scanStatus`:** `PENDING_UPLOAD -> SCANNING -> CLEAN | INFECTED | FAILED` (`INFECTED` is terminal; never transitions to `CLEAN`).
- **`NotificationOutbox.deliveryStatus`:** `PENDING -> SENDING -> SENT | FAILED_RETRYABLE | FAILED_PERMANENT`; `FAILED_RETRYABLE -> SENDING` (stale `SENDING` locks > 5m recoverable via ticket check).
- **`AccountPurgeJob.status`:** `INITIATED -> SESSIONS_REVOKED -> OAUTH_REVOKED -> DB_PURGED -> STORAGE_PURGED -> VERIFIED_COMPLETE` (`FAILED` retries from last incomplete boolean checkpoint).

---

## 4. Retention, Backups & Account Purge Reconciliation

| Entity / Artifact | Retention & Purge Rule | Mechanism |
| :--- | :--- | :--- |
| `OtpVerification` | Purge 24 hours after `expiresAt` | Nightly BullMQ retention worker |
| `RefreshToken` | Purge 30 days after `revokedAt` or `expiresAt` | Nightly BullMQ retention worker |
| `NotificationOutbox` (SENT/FAILED_PERMANENT) | Retain 30 days, then prune | Nightly BullMQ retention worker |
| `NotificationLog` & `DomainEventLog` | Retain 90 days | Nightly BullMQ retention worker |
| `PendingApproval` (EXPIRED/REJECTED) | Retain 30 days, then prune | Nightly BullMQ retention worker |
| Soft-deleted items (`deletedAt != null`) | 30-day undo window, then permanently purged | Nightly BullMQ retention worker |
| `StoredObject` (`PENDING_UPLOAD` > 1h or `INFECTED`) | Delete orphaned/infected objects immediately | Upload-verification + retention workers |
| **Account Deletion (`AccountPurgeJob` + `PurgeRecoveryOutbox`)** | **Idempotent multi-step purge (no FK to `User` so state survives `User` delete):** (1) Revoke `RefreshToken` + `UserDevice`, (2) Revoke Google OAuth tokens via `PurgeRecoveryOutbox` (durable retry if Google 5xx, cleared on completion), (3) Hard-delete `User` & cascade tables including `AuditLog` (`AccountPurgeJob` remains intact), (4) Durable BullMQ R2/S3 `users/{userId}/*` deletion + `ListObjectsV2` zero-key verification, (5) Write pseudonymized `ComplianceAuditEvent` (`subjectHash`) | Step-up OTP verified `AccountPurgeService` |
| **Backups, Logs & Sentry** | PostgreSQL PITR/snapshots age out over 30-day backup window (checked against `ComplianceAuditEvent.subjectHash` tombstone list on any disaster recovery restore); Pino logs & Sentry scrub PII at ingestion and expire on 30-day TTL | Infrastructure retention + restore runbook |
