# My Life OS — Complete Database Design (MongoDB Atlas M0 + Mongoose)

This design adapts all 11 MyLife_OS modules to **MongoDB Atlas M0 (Free Tier: 512 MB storage, 3-node Replica Set) + Mongoose 8+**, replacing PostgreSQL/Prisma while preserving strict multi-tenant isolation, ACID transactions where needed, financial precision, idempotency, and resumable account deletion.

---

## 1. Cross-Cutting MongoDB & Mongoose Standards

1. **Multi-Tenant Isolation Without Native RLS or Foreign Keys:**
   - Every tenant-scoped collection includes `userId: ObjectId (required, indexed)`.
   - A global **Mongoose Tenant Isolation Plugin** intercepts `find`, `findOne`, `findOneAndUpdate`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`, `countDocuments`, and `aggregate`, **throwing immediately** if `userId` is missing from the query/context (except explicitly allowlisted global collections: `User` auth lookup, `AccountPurgeJob`, `ComplianceAuditEvent`, and scheduler projection).
   - **Parent-Child Ownership Guard:** Because MongoDB does not enforce foreign keys, every child write (`InteractionLog`, `Commitment`, `CareerEmail`, `InterviewEvent`, `GoalMilestone`, `HabitLog`, `LearningSession`, `AiMessage`, `DocumentExpiry`) executes an explicit parent ownership check (`await ParentModel.exists({ _id: parentId, userId }).session(session)`) before insert/update.
   - **Atlas DB User:** Runtime API and workers connect with a scoped SCRAM user (`readWrite` on `mylife_os` only, TLS + IP allowlist).

2. **Multi-Document Transactions (Atlas M0 Replica Set):**
   - MongoDB Atlas M0 runs as a 3-node replica set, supporting multi-document ACID transactions (`mongoose.startSession()` + `session.withTransaction()`).
   - Use transactions strictly for short atomic operations (< 60s M0 limit):
     - Creating `DailyBriefing` + `NotificationOutbox` atomically.
     - Resolving `PendingApproval` + creating the target domain record (`CalendarEvent`, `Task`, `Transaction`, `LearningSession`).
     - Updating `SavingsGoal.currentMinor` alongside saving a `SAVING` `Transaction`.
   - *Local Dev Note:* If running MongoDB locally instead of Atlas M0, start it as a single-node replica set (`--replSet rs0`) or connect dev directly to a dedicated M0 dev cluster so transactions behave identically.

3. **UTC Timestamps vs. `localDate` Accuracy:**
   - System timestamps (`createdAt`, `updatedAt`, `occurredAt`, `expiresAt`) are stored as BSON `Date` (UTC).
   - Daily aggregates & streaks (`HealthMetricDaily`, `HabitLog`, `DailyBriefing`, `LearningSession`, `Transaction`) store an explicit `localDate: String` (`YYYY-MM-DD`, validated `/^\d{4}-\d{2}-\d{2}$/`) computed from `User.ianaTimezone`.

4. **Idempotency & Transactional Push Outbox:**
   - `DailyBriefing` enforces a unique compound index `{ userId: 1, localDate: 1, type: 1 }`; workers handle MongoDB duplicate key error `11000` cleanly.
   - Inside the same `withTransaction` session as briefing/alert creation, workers insert a **`NotificationOutbox`** document (`deliveryStatus: 'PENDING'`).
   - Push workers claim deliveries via atomic single-document `findOneAndUpdate`:
     `{ _id, deliveryStatus: { $in: ['PENDING', 'FAILED_RETRYABLE'] } } -> $set: { deliveryStatus: 'SENDING', lockedAt: now }, $inc: { attemptCount: 1 }`.
   - Nullable `idempotencyKey` and `dedupeKey` fields use **MongoDB Partial Unique Indexes**:
     `{ unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }` paired with Mongoose `minlength: 1` validation so `null`/`undefined` never collide and empty strings `""` are rejected.

5. **Financial Precision & Mongoose Validators:**
   - All monetary values use **`Schema.Types.BigInt`** (stored as BSON `Int64` / `Long` minor units, e.g., paise/cents) + ISO-4217 `currency` (`match: /^[A-Z]{3}$/`).
   - Mongoose schema validators enforce:
     - `Transaction.amountMinor > 0n` (sign determined by `type`)
     - `BudgetCategory.limitMinor >= 0n`, `alertThresholdPct` in `1..100`
     - `SavingsGoal.targetMinor > 0n`, `currentMinor >= 0n`
     - `InvestmentHolding.investedMinor >= 0n`, `currentValueMinor >= 0n`, `sipMonthlyMinor > 0n` (if present)
     - `LoanAccount.principalMinor > 0n`, `remainingMinor >= 0n`, `dueDayOfMonth` in `1..31`, `interestRateBps` in `0..100000`
     - `SubscriptionItem.amountMinor >= 0n`
   - API DTOs serialize monetary fields as **decimal strings** (`"amountDecimal": "1250.50"`, `"amountMinor": "125050"`) — never JS floats.

6. **Index Discipline & Atlas M0 512 MB Storage Budget:**
   - Keep `autoIndex: false` in production; run explicit `syncIndexes()` during release prep.
   - Use **MongoDB TTL indexes** (`expireAfterSeconds: 0`) on ephemeral/log collections (`OtpVerification`, `RefreshToken`, `NotificationOutbox`, `NotificationLog`, `DomainEventLog`) and store only short email snippets/metadata (never raw email bodies or binary blobs) to stay well within M0's **512 MB** limit.

7. **Soft Delete vs. Explicit Multi-Collection Hard Purge:**
   - User-editable domain models include `deletedAt: Date | null` for undo & offline sync tombstones.
   - Because MongoDB has **no `ON DELETE CASCADE`**, `AccountPurgeService` maintains a central **`TENANT_MODELS` registry** (verified by unit test against `mongoose.modelNames()` so newly added collections can never be forgotten) and deletes across every collection inside `AccountPurgeJob`.

---

## 2. Collection Relationships Overview

```mermaid
erDiagram
    User ||--|| UserPreferences : "1:1 userId"
    User ||--o{ RefreshToken : "userId"
    User ||--o{ UserDevice : "userId"
    User ||--o{ ConnectedAccount : "userId"
    User ||--o{ StoredObject : "userId"
    User ||--o{ Contact : "userId"
    Contact ||--o{ InteractionLog : "app-verified (contactId, userId)"
    Contact ||--o{ Commitment : "app-verified (contactId, userId)"
    User ||--o{ JobApplication : "userId"
    JobApplication ||--o{ CareerEmail : "app-verified (applicationId, userId)"
    JobApplication ||--o{ InterviewEvent : "app-verified (applicationId, userId)"
    User ||--o{ HealthMetricDaily : "userId"
    User ||--o{ WorkoutSession : "userId"
    User ||--o{ Transaction : "userId"
    User ||--o{ BudgetCategory : "userId"
    User ||--o{ SavingsGoal : "userId"
    User ||--o{ InvestmentHolding : "userId"
    User ||--o{ LoanAccount : "userId"
    User ||--o{ Goal : "userId"
    Goal ||--o{ GoalMilestone : "app-verified (goalId, userId)"
    Goal ||--o{ HabitLog : "app-verified (goalId, userId)"
    Goal ||--o{ LearningSession : "app-verified (goalId, userId)"
    User ||--o{ Task : "userId"
    User ||--o{ CalendarEvent : "userId"
    User ||--o{ DocumentExpiry : "userId"
    User ||--o{ SubscriptionItem : "userId"
    User ||--o{ DailyBriefing : "userId"
    DailyBriefing ||--o| NotificationOutbox : "tx atomic"
    User ||--o{ AiConversation : "userId"
    AiConversation ||--o{ AiMessage : "app-verified (conversationId, userId)"
    User ||--o{ AutomationRule : "userId"
    User ||--o{ PendingApproval : "userId"
    User ||--o{ AuditLog : "userId"
    AccountPurgeJob ||--o{ PurgeRecoveryOutbox : "independent targetUserId"
    AccountPurgeJob ||--o| ComplianceAuditEvent : "emits pseudonymized"
```

---

## 3. Complete Collection & Schema Specification

### A. Identity, Auth, Devices, File Storage & Purge
| Collection | Key Fields & Mongoose Types | Indexes & Constraints |
| :--- | :--- | :--- |
| **`User`** | `_id (ObjectId)`, `email (String, lowercase)`, `passwordHash?`, `fullName`, `avatarObjectId? (ObjectId)`, `ianaTimezone (default "UTC")`, `currency (default "INR")`, `emailVerifiedAt?`, `onboardingCompletedAt?`, `biometricLockEnabled (Boolean)`, `hideBalances (Boolean)`, `deletionRequestedAt?`, `createdAt`, `updatedAt` | Unique `{ email: 1 }` |
| **`UserPreferences`** | `userId (ObjectId, unique)`, `wakeTimeLocal`, `sleepTimeLocal`, `morningBriefTimeLocal`, `nightReviewTimeLocal`, `nextMorningBriefAt (Date)`, `nextNightReviewAt (Date)`, `nextRelationshipCheckAt (Date)`, `sleepTargetMinutes (420)`, `stepsTarget (8000)`, `monthlySavingsTargetMinor (BigInt, >= 0)`, `priorities ([String])`, `aiTone`, `aiAllowFinance (false)`, `aiAllowHealth (false)`, `aiAllowEmail (true)`, `quietHoursStart?`, `quietHoursEnd?` | Unique `{ userId: 1 }`; `{ nextMorningBriefAt: 1 }`, `{ nextNightReviewAt: 1 }`, `{ nextRelationshipCheckAt: 1 }` |
| **`RefreshToken`** | `userId (ObjectId)`, `familyId (String UUID)`, `tokenHash (String)`, `deviceName`, `expiresAt (Date)`, `revokedAt?`, `replacedById?`, `createdAt` | Unique `{ tokenHash: 1 }`; `{ userId: 1, revokedAt: 1 }`; `{ familyId: 1 }`; **TTL:** `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) |
| **`OtpVerification`** | `userId? (ObjectId)`, `email`, `purpose (VERIFY_EMAIL \| RESET_PASSWORD \| STEP_UP_DELETE \| STEP_UP_EXPORT)`, `codeHash`, `attempts (0)`, `maxAttempts (5)`, `expiresAt (Date)`, `consumedAt?`, `createdAt` | `{ email: 1, purpose: 1, expiresAt: 1 }`; **TTL:** `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) |
| **`UserDevice`** | `userId (ObjectId)`, `expoPushToken`, `platform (IOS \| ANDROID)`, `appVersion`, `ianaTimezone`, `isActive (Boolean)`, `lastSeenAt`, `createdAt` | Unique `{ userId: 1, expoPushToken: 1 }`; `{ userId: 1, isActive: 1 }` |
| **`ConnectedAccount`** | `userId (ObjectId)`, `provider (GMAIL \| GOOGLE_CALENDAR \| HEALTH_CONNECT \| APPLE_HEALTHKIT)`, `externalAccountEmail?`, `scopes ([String])`, `encryptionMode (DIRECT_AES_GCM \| ENVELOPE_KMS)`, `kekKeyVersion ("v1")`, `encryptedDek?`, `encryptedAccessToken?`, `accessTokenIv?`, `accessTokenAuthTag?`, `encryptedRefreshToken?`, `refreshTokenIv?`, `refreshTokenAuthTag?`, `tokenExpiresAt?`, `lastHistoryId?`, `lastSyncedAt?`, `syncStatus (ACTIVE \| EXPIRED \| REVOKED \| ERROR)`, `lastError?` | Unique `{ userId: 1, provider: 1 }` |
| **`StoredObject`** | `userId (ObjectId)`, `storageBackend (LOCAL_FS \| CLOUDINARY \| R2 \| S3)`, `objectKey (server-generated "users/{userId}/{cat}/{uuid}.{ext}" or "mylife_os/users/{userId}/{cat}/{uuid}")`, `cloudinaryPublicId?`, `cloudinaryAssetId?`, `resourceType (IMAGE \| VIDEO \| RAW)`, `deliveryType (AUTHENTICATED \| PRIVATE \| LOCAL)`, `format?`, `version? (Number)`, `category (AVATAR \| DOCUMENT_SCAN \| VIDEO_CLIP \| VOICE_CLIP \| DATA_EXPORT)`, `declaredMimeType`, `verifiedMimeType?`, `sizeBytes (BigInt >= 0)`, `sha256?`, `scanStatus (PENDING_UPLOAD \| SCANNING \| CLEAN \| INFECTED \| FAILED)`, `scannedAt?`, `deletedAt?` | Unique `{ objectKey: 1 }`; Partial unique `{ cloudinaryPublicId: 1 }` (`$type: 'string'`); `{ userId: 1, category: 1, scanStatus: 1 }` |
| **`AccountPurgeJob`** | `targetUserId (ObjectId, unique — NO ref cascade from User)`, `userStoragePrefix ("users/{userId}/" or "mylife_os/users/{userId}/")`, `status (INITIATED \| SESSIONS_REVOKED \| OAUTH_REVOKED \| DB_PURGED \| STORAGE_PURGED \| VERIFIED_COMPLETE \| FAILED)`, `oauthRevokeDone (Boolean)`, `dbPurgeDone (Boolean)`, `storagePurgeDone (Boolean)`, `storageObjectsDeleted (Number)`, `attemptCount (Number)`, `lastError?`, `initiatedAt`, `completedAt?` | Independent collection surviving `User` deletion; `{ status: 1, initiatedAt: 1 }` |
| **`PurgeRecoveryOutbox`** | `purgeJobId (ObjectId)`, `stepType (REVOKE_OAUTH \| DELETE_STORAGE_PREFIX)`, `encryptedRevokePayload?`, `storagePrefix?`, `status (PENDING \| DONE \| FAILED)`, `attemptCount (Number)`, `lastError?`, `updatedAt` | `{ purgeJobId: 1, status: 1 }` (cleared immediately upon completion) |
| **`ComplianceAuditEvent`** | `subjectHash (String — HMAC-SHA256 of userId)`, `eventType (ACCOUNT_PURGE_COMPLETED \| DATA_EXPORT_COMPLETED \| ABUSE_TERMINATION)`, `purgeReceiptId (String UUID)`, `occurredAt (Date)` | `{ subjectHash: 1, occurredAt: 1 }` — **Zero PII** |

### B. Relationship Manager (Section 04)
| Collection | Key Fields & Mongoose Types | Indexes & Constraints |
| :--- | :--- | :--- |
| **`Contact`** | `userId`, `fullName`, `relationshipType (PARENT \| SIBLING \| FRIEND \| MENTOR \| RELATIVE \| COLLEAGUE)`, `phone?`, `email?`, `birthdayMonth?`, `birthdayDay?`, `cadenceDays (Number >= 1)`, `lastContactedAt?`, `nextContactAt?`, `notes?`, `deletedAt?` | `{ userId: 1, deletedAt: 1, nextContactAt: 1 }`; `{ userId: 1, birthdayMonth: 1, birthdayDay: 1 }` |
| **`InteractionLog`** | `userId`, `contactId (app-verified)`, `channel (CALL \| MESSAGE \| IN_PERSON \| VIDEO)`, `summary?`, `occurredAt`, `idempotencyKey?` | Partial unique `{ userId: 1, idempotencyKey: 1 }` (`$type: 'string'`); `{ userId: 1, contactId: 1, occurredAt: -1 }` |
| **`Commitment`** | `userId`, `contactId? (app-verified if set)`, `title`, `dueAt`, `status (PENDING \| COMPLETED \| SNOOZED \| CANCELLED)`, `followUpCount (0)`, `lastRemindedAt?`, `deletedAt?` | `{ userId: 1, status: 1, dueAt: 1 }` |

### C. Career & Email Intelligence (Section 05)
| Collection | Key Fields & Mongoose Types | Indexes & Constraints |
| :--- | :--- | :--- |
| **`JobApplication`** | `userId`, `companyName`, `roleTitle`, `stage (APPLIED \| ASSESSMENT \| INTERVIEW \| OFFER \| REJECTED \| WITHDRAWN)`, `appliedAt?`, `nextDeadlineAt?`, `sourceUrl?`, `notes?`, `lastEmailAt?`, `deletedAt?` | `{ userId: 1, deletedAt: 1, stage: 1 }`; `{ userId: 1, nextDeadlineAt: 1 }` |
| **`CareerEmail`** | `userId`, `applicationId? (app-verified if set)`, `gmailMessageId`, `gmailThreadId`, `subject`, `sender`, `snippet (max 500 chars — no raw email body stored to preserve M0 storage & privacy)`, `category (INTERVIEW \| ASSESSMENT \| HR_UPDATE \| OFFER \| REJECTION \| OTHER)`, `confidenceScore`, `extractedCompany?`, `extractedDeadlineAt?`, `extractedInterviewAt?`, `receivedAt`, `isDismissed (false)` | Unique `{ userId: 1, gmailMessageId: 1 }`; `{ userId: 1, receivedAt: -1 }`; `{ userId: 1, category: 1 }` |
| **`InterviewEvent`** | `userId`, `applicationId (app-verified)`, `title`, `startsAt`, `endsAt?`, `meetingUrl?`, `prepChecklist ([{ label, done }])`, `prepNotes?`, `googleCalendarEventId?`, `deletedAt?` | `{ userId: 1, startsAt: 1 }` |

### D. Health Manager (Section 06)
| Collection | Key Fields & Mongoose Types | Indexes & Constraints |
| :--- | :--- | :--- |
| **`HealthMetricDaily`** | `userId`, `localDate (YYYY-MM-DD)`, `steps?`, `activeMinutes?`, `sleepMinutes?`, `avgHeartRate?`, `restingHeartRate?`, `weightGrams?`, `bpSystolic?`, `bpDiastolic?`, `source (HEALTH_CONNECT \| APPLE_HEALTHKIT \| MANUAL)`, `syncedAt` | Unique `{ userId: 1, localDate: 1 }`; `{ userId: 1, localDate: -1 }` |
| **`WorkoutSession`** | `userId`, `localDate (YYYY-MM-DD)`, `activityType`, `durationMinutes`, `caloriesBurned?`, `avgHeartRate?`, `source`, `externalId?`, `startedAt` | Partial unique `{ userId: 1, source: 1, externalId: 1 }` (`$type: 'string'`); `{ userId: 1, startedAt: -1 }` |

### E. Finance Manager (Section 07)
| Collection | Key Fields & Mongoose Types | Indexes & Constraints |
| :--- | :--- | :--- |
| **`Transaction`** | `userId`, `type (INCOME \| EXPENSE \| INVESTMENT \| SAVING)`, `category`, `amountMinor (BigInt > 0n)`, `currency (/^[A-Z]{3}$/)`, `note?`, `occurredAt`, `localDate (YYYY-MM-DD)`, `source (MANUAL \| RECURRING \| AI_APPROVED)`, `idempotencyKey?`, `deletedAt?` | Partial unique `{ userId: 1, idempotencyKey: 1 }` (`$type: 'string'`); `{ userId: 1, deletedAt: 1, occurredAt: -1 }`; `{ userId: 1, type: 1, localDate: 1 }` |
| **`BudgetCategory`** | `userId`, `category`, `monthKey ("YYYY-MM")`, `limitMinor (BigInt >= 0n)`, `currency`, `alertThresholdPct (1..100, default 80)` | Unique `{ userId: 1, category: 1, monthKey: 1 }` |
| **`SavingsGoal`** | `userId`, `title`, `targetMinor (BigInt > 0n)`, `currentMinor (BigInt >= 0n)`, `currency`, `targetDate?`, `deletedAt?` | `{ userId: 1, deletedAt: 1 }` |
| **`InvestmentHolding`** | `userId`, `name`, `assetType (MUTUAL_FUND \| STOCK \| FD \| CRYPTO \| OTHER)`, `investedMinor (BigInt >= 0n)`, `currentValueMinor (BigInt >= 0n)`, `currency`, `sipMonthlyMinor? (BigInt > 0n)`, `deletedAt?` | `{ userId: 1, deletedAt: 1 }` |
| **`LoanAccount`** | `userId`, `lenderName`, `loanType (EDUCATION \| PERSONAL \| HOME \| VEHICLE \| CREDIT_CARD)`, `principalMinor (BigInt > 0n)`, `remainingMinor (BigInt >= 0n)`, `emiMinor? (BigInt > 0n)`, `dueDayOfMonth? (1..31)`, `interestRateBps? (0..100000)`, `currency`, `deletedAt?` | `{ userId: 1, deletedAt: 1 }` |

### F. Personal Growth (Section 08)
| Collection | Key Fields & Mongoose Types | Indexes & Constraints |
| :--- | :--- | :--- |
| **`Goal`** | `userId`, `title`, `skillCategory (DSA \| AI \| ENGLISH \| PROJECT \| OTHER)`, `frequency (DAILY \| WEEKLY \| MONTHLY)`, `targetMinutes (> 0)`, `currentStreak (0)`, `longestStreak (0)`, `isActive (true)`, `deletedAt?` | `{ userId: 1, deletedAt: 1, isActive: 1 }` |
| **`GoalMilestone`** | `userId`, `goalId (app-verified)`, `title`, `sortOrder`, `completedAt?` | `{ userId: 1, goalId: 1, sortOrder: 1 }` |
| **`HabitLog`** | `userId`, `goalId (app-verified)`, `localDate (YYYY-MM-DD)`, `completedMinutes (>= 0)`, `completed (true)`, `note?`, `idempotencyKey?` | Unique `{ goalId: 1, localDate: 1 }`; Partial unique `{ userId: 1, idempotencyKey: 1 }` (`$type: 'string'`); `{ userId: 1, localDate: -1 }` |
| **`LearningSession`** | `userId`, `goalId? (app-verified if set)`, `title`, `scheduledStartAt`, `scheduledEndAt`, `localDate (YYYY-MM-DD)`, `status (PLANNED \| COMPLETED \| SKIPPED)` | `{ userId: 1, localDate: 1, status: 1 }` |

### G. Daily Operations (Section 09)
| Collection | Key Fields & Mongoose Types | Indexes & Constraints |
| :--- | :--- | :--- |
| **`Task`** | `userId`, `title`, `description?`, `priority (LOW \| MEDIUM \| HIGH \| URGENT)`, `status (TODO \| IN_PROGRESS \| DONE)`, `dueAt?`, `completedAt?`, `rrule?`, `moduleRefType?`, `moduleRefId?`, `idempotencyKey?`, `deletedAt?` | Partial unique `{ userId: 1, idempotencyKey: 1 }` (`$type: 'string'`); `{ userId: 1, deletedAt: 1, status: 1, dueAt: 1 }` |
| **`CalendarEvent`** | `userId`, `title`, `startsAt`, `endsAt`, `location?`, `source (INTERNAL \| GOOGLE_CALENDAR)`, `externalEventId?`, `moduleRefType?`, `moduleRefId?`, `deletedAt?` | Partial unique `{ userId: 1, source: 1, externalEventId: 1 }` (`$type: 'string'`); `{ userId: 1, deletedAt: 1, startsAt: 1 }` |
| **`DocumentExpiry`** | `userId`, `title`, `documentType (DRIVING_LICENCE \| PASSPORT \| INSURANCE \| ID_CARD \| OTHER)`, `expiresOn (YYYY-MM-DD)`, `scanObjectId? (app-verified StoredObject)`, `lastAlertStage?`, `deletedAt?` | `{ userId: 1, deletedAt: 1, expiresOn: 1 }` |
| **`SubscriptionItem`** | `userId`, `serviceName`, `amountMinor (BigInt >= 0n)`, `currency`, `billingCycle (MONTHLY \| QUARTERLY \| YEARLY)`, `nextRenewalOn (YYYY-MM-DD)`, `autoRenew (true)`, `lastAlertOn?`, `deletedAt?` | `{ userId: 1, deletedAt: 1, nextRenewalOn: 1 }` |

### H. AI Engine, Briefings, Automation, Approvals & Audit (Sections 03, 10, 11)
| Collection | Key Fields & Mongoose Types | Indexes & Constraints |
| :--- | :--- | :--- |
| **`DailyBriefing`** | `userId`, `localDate (YYYY-MM-DD)`, `type (MORNING \| NIGHT)`, `summaryText`, `payload (Mixed)`, `generationMode (LLM \| TEMPLATE_FALLBACK)`, `readAt?`, `createdAt` | Unique `{ userId: 1, localDate: 1, type: 1 }`; `{ userId: 1, createdAt: -1 }` |
| **`AiConversation`** | `userId`, `title`, `createdAt`, `updatedAt` | `{ userId: 1, updatedAt: -1 }` |
| **`AiMessage`** | `userId`, `conversationId (app-verified)`, `role (USER \| ASSISTANT \| SYSTEM)`, `content`, `audioObjectId? (app-verified)`, `proposedApprovalId? (app-verified)`, `expiresAt? (optional TTL)`, `createdAt` | `{ userId: 1, conversationId: 1, createdAt: 1 }` |
| **`AutomationRule`** | `userId`, `name`, `triggerEventType`, `condition (Mixed)`, `actionType`, `actionTemplate (Mixed)`, `requiresApproval (true)`, `cooldownHours (24)`, `lastTriggeredAt?`, `isEnabled (true)` | `{ userId: 1, triggerEventType: 1, isEnabled: 1 }` |
| **`DomainEventLog`** | `userId`, `eventType`, `dedupeKey`, `payload (Mixed)`, `processedAt?`, `expiresAt (90d TTL)` | Unique `{ userId: 1, dedupeKey: 1 }`; **TTL:** `{ expiresAt: 1 }` |
| **`PendingApproval`** | `userId`, `sourceType (GMAIL_AI \| RULE_ENGINE \| AI_CHAT)`, `actionType (CREATE_CALENDAR_EVENT \| CREATE_TASK \| LOG_TRANSACTION \| DRAFT_MESSAGE \| RESCHEDULE_STUDY)`, `title`, `description`, `proposedPayload (Mixed)`, `status (PENDING \| APPROVED \| REJECTED \| EXPIRED)`, `expiresAt`, `resolvedAt?` | `{ userId: 1, status: 1, createdAt: -1 }` |
| **`NotificationOutbox`** | `userId`, `category`, `title`, `body`, `deepLink`, `dedupeKey?`, `deliveryStatus (PENDING \| SENDING \| SENT \| FAILED_RETRYABLE \| FAILED_PERMANENT)`, `attemptCount (0)`, `lockedAt?`, `expoTicketId?`, `lastError?`, `expiresAt (30d TTL after SENT/FAILED_PERMANENT)`, `sentAt?` | Partial unique `{ userId: 1, dedupeKey: 1 }` (`$type: 'string'`); `{ deliveryStatus: 1, lockedAt: 1 }`; **TTL:** `{ expiresAt: 1 }` |
| **`NotificationLog`** | `userId`, `outboxId?`, `category`, `title`, `body`, `deepLink`, `dedupeKey?`, `readAt?`, `sentAt`, `expiresAt (90d TTL)` | Partial unique `{ userId: 1, dedupeKey: 1 }` (`$type: 'string'`); `{ userId: 1, sentAt: -1 }`; **TTL:** `{ expiresAt: 1 }` |
| **`AuditLog`** | `userId`, `actor (USER \| SYSTEM \| AI_ENGINE)`, `action`, `entityType`, `entityId?`, `metadata?`, `ipAddress?`, `createdAt` | `{ userId: 1, createdAt: -1 }` — Deleted via `AccountPurgeService`; receipt emitted to `ComplianceAuditEvent` |

---

## 4. Enforced State-Machine Transitions & M0 Retention Rules

### Atomic State Transitions (Backend `findOneAndUpdate` Guards)
- **`PendingApproval.status`:** `PENDING -> APPROVED | REJECTED | EXPIRED` (terminal states immutable).
- **`Commitment.status`:** `PENDING -> SNOOZED | COMPLETED | CANCELLED`; `SNOOZED -> PENDING | COMPLETED | CANCELLED`.
- **`Task.status`:** `TODO <-> IN_PROGRESS -> DONE`; `DONE -> TODO` (blocked if `deletedAt != null`).
- **`StoredObject.scanStatus`:** `PENDING_UPLOAD -> SCANNING -> CLEAN | INFECTED | FAILED` (`INFECTED` terminal).
- **`NotificationOutbox.deliveryStatus`:** `PENDING -> SENDING -> SENT | FAILED_RETRYABLE | FAILED_PERMANENT`; `FAILED_RETRYABLE -> SENDING`.
- **`AccountPurgeJob.status`:** `INITIATED -> SESSIONS_REVOKED -> OAUTH_REVOKED -> DB_PURGED -> STORAGE_PURGED -> VERIFIED_COMPLETE`.

### Retention & Atlas M0 Budget Protection
- **Native MongoDB TTL Indexes (`expireAfterSeconds: 0`):** Auto-prune expired `OtpVerification`, `RefreshToken`, `NotificationOutbox` (30d), `NotificationLog` (90d), and `DomainEventLog` (90d) without consuming manual worker cycles.
- **Orphaned Media & Account Purge (`AccountPurgeJob`):** Nightly BullMQ retention destroys orphaned `PENDING_UPLOAD` (>1h) and expired/soft-deleted `StoredObject`s (`uploader.destroy` on Cloudinary or `fs.rm` on `LOCAL_FS`). Account purge explicitly runs `deleteMany({ userId })` across every model in `TENANT_MODELS` (including `User` and `AuditLog`), clears `LOCAL_FS` (`users/{userId}/`) and/or Cloudinary prefix (`mylife_os/users/{userId}/` across `image`, `video`, `raw`), verifies 0 remaining assets & 0 remaining docs, and records only `ComplianceAuditEvent` (`subjectHash`).
- **Backups Limitation:** MongoDB Atlas M0 does **not** provide automated Cloud Backup / PITR; users rely on `S098 Data Export` for personal backups.
