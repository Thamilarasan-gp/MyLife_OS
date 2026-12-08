# My Life OS — Architecture Decision Records (ADRs)

This document records the core architectural decisions for **MyLife_OS**, updated for the **Zero-Cost-First** strategy using **MongoDB Atlas M0 + Mongoose**, **local Redis via Docker**, **local filesystem storage during development**, **Gemini API free tier**, and **React Native + Expo (`expo-dev-client`)**.

---

## ADR-001: Modular Monolith (Fastify + TypeScript) Over Microservices
- **Context:** My Life OS spans 11 functional domains (Ops, Relationships, Career, Health, Finance, Growth, AI, Approvals, Auth, Settings, Notifications) under a zero-cost-first infrastructure budget.
- **Decision:** Build the backend as a **Modular Monolith** inside `apps/api/src/modules/*` with separate runtime entrypoints for HTTP API and BullMQ Workers, sharing one MongoDB Atlas database and `packages/shared`.
- **Consequences:** Zero inter-service network hops, atomic multi-document MongoDB sessions when needed, and zero microservice hosting cost.

---

## ADR-002: `expo-dev-client` From Phase 0 Over Expo Go
- **Context:** `react-native-mmkv`, `Health Connect`, `HealthKit`, `Biometrics`, and Skia/Reanimated native features are incompatible with Expo Go.
- **Decision:** Standardize on **Expo Development Builds (`expo-dev-client`)** from Phase 0, targeting **Android first** (local unlimited free builds via `npx expo run:android` or EAS free-tier quota) while keeping iOS configuration valid from day one.
- **Zero-Cost Limitation Note:** Local Android APK development and testing cost **\$0**. Physical-device iOS TestFlight/App Store distribution and production APNs/HealthKit require an **Apple Developer Account (\$99/year)** — never auto-enabled without user approval.

---

## ADR-003: 5-Tab Bottom Bar + Hub Over 7-Tab Navigation
- **Context:** Mapping 7 functional modules directly to bottom tabs exceeds iOS HIG limits (max 5 tabs) and crowds mobile screens.
- **Decision:** Use a **5-Tab Shell** (`Home`, `Planner`, `AI`, `Finance`, `Hub`) where `Hub` provides 1-tap access + live status counters for **Relationships**, **Career**, **Health**, **Personal Growth**, and **Settings**, paired with `@gorhom/bottom-sheet` modals and segmented planner controls.
- **Consequences:** Preserves all 102 screens (`S001`–`S102`) across all 11 modules cleanly.

---

## ADR-004: 15-Minute Timezone Dispatcher, Safe BullMQ Job IDs, MongoDB Uniqueness & Outbox Push Delivery
- **Context:** Per-user repeatable BullMQ crons fail at scale; BullMQ forbids colons (`:`) in custom `jobId` values; and DB record uniqueness (`DailyBriefing`) prevents duplicate *records*, not necessarily duplicate *push deliveries* across mid-flight crashes.
- **Decision:**
  1. Run a single BullMQ repeatable dispatcher every **15 minutes** (backed by local Docker `redis:7-alpine` in dev) querying `UserPreferences` (`nextMorningBriefAt <= now()`) with a minimal projection (`{ userId: 1, ianaTimezone: 1 }`).
  2. Format custom BullMQ job IDs strictly with **underscores or hyphens** (`briefing_${type}_${userId}_${localDate}`, `push_${outboxId}`), never colons.
  3. Enforce **MongoDB unique indexes** (`DailyBriefing`: `{ userId: 1, localDate: 1, type: 1 }`, `DomainEventLog` / `NotificationOutbox` / `NotificationLog`: partial unique index on `{ userId: 1, dedupeKey: 1 }`) catching duplicate-key error `11000`.
  4. Use a **Transactional Outbox (`NotificationOutbox`)** written inside the same **MongoDB multi-document ACID session (`session.withTransaction`)** as the briefing/alert; the push worker executes an atomic single-document `findOneAndUpdate` (`deliveryStatus: { $in: ['PENDING', 'FAILED_RETRYABLE'] } -> 'SENDING'`) before calling Expo Push, then marks `SENT` with `expoTicketId`.
- **Zero-Cost Limitation Note:** Local Docker Redis + BullMQ runs at **\$0**. In production, serverless free-tier Redis (e.g., Upstash free daily command cap) is **incompatible with continuous BullMQ polling**; production requires either a self-hosted Always-Free VM Redis instance or migrating scheduled ticks to low-frequency cron triggers.

---

## ADR-005: Typed Domain Event Dispatcher, Gemini Free-Tier Quota Guard & Prompt-Injection Defense
- **Context:** AI and automation power My Life OS, while Gemini API free tier imposes strict RPM/RPD/TPM limits and untrusted Gmail payloads create prompt-injection risk. **Delimiters alone are NOT a security boundary.**
- **Decision:**
  1. **Zero-Cost AI Tier & Quota Handling:** Default to **Gemini API free tier** (`AI_PROVIDER=gemini`, backend-only API key). Track RPM/daily token budgets in Redis/memory; on `429 RESOURCE_EXHAUSTED`, quota exhaustion, or provider outage, **never retry infinitely** — trip a circuit breaker and serve **deterministic template briefings** + clear `"AI temporarily at free-tier quota"` UI states. Never auto-upgrade to paid billing.
  2. **Gemini Free-Tier Privacy Guardrail:** Because Gemini free-tier terms may allow Google product-improvement review unlike paid enterprise zero-retention tiers, enforce **strict PII redaction** (strip phone numbers, account numbers, raw credentials) and keep `aiAllowFinance`/`aiAllowHealth` **opt-in (`false` by default)**.
  3. **Prompt-Injection Defense:** Two-stage Gmail filter $\rightarrow$ untrusted framing (`<untrusted_email_data>`) + **strict Gemini JSON Schema + Zod validation**, restricted exclusively to **allowlisted `PendingApproval.actionType` enums**, with `userId` bound deterministically on the backend and sensitive actions routed to `PendingApproval` (`S031`).

---

## ADR-006: Multi-Tenant Isolation in MongoDB + Mongoose (Replacing PostgreSQL RLS & Composite FKs)
- **Context:** Moving from PostgreSQL to MongoDB Atlas M0 removes native Row-Level Security (`FORCE ROW LEVEL SECURITY`), separate DB roles, and composite foreign-key constraints.
- **Decision:**
  1. **Mandatory `userId` Field:** Every tenant-scoped Mongoose schema stores `userId: { type: ObjectId, ref: 'User', required: true, index: true }`.
  2. **Mongoose Tenant Isolation Plugin & Repository Guard:** Enforce a global Mongoose query/hook plugin + `TenantContext` repository wrapper that **requires `userId`** on every `find`, `findOne`, `updateOne`, `updateMany`, `deleteOne`, `countDocuments`, and `aggregate` pipeline — failing closed (throwing an error) if `userId` is omitted.
  3. **Explicit Parent-Ownership Verification:** Because MongoDB lacks foreign keys, every child write (`InteractionLog`, `Commitment`, `CareerEmail`, `InterviewEvent`, `GoalMilestone`, `HabitLog`, `LearningSession`, `AiMessage`, `DocumentExpiry`) **must** verify `await ParentModel.exists({ _id: parentId, userId }).session(session)` before inserting/updating.
  4. **Atlas M0 Least-Privilege DB User:** Connect API/workers using a scoped Atlas SCRAM user (`readWrite` on `mylife_os` only, TLS enforced, IP allowlisted) — never an organization/cluster admin key.

---

## ADR-007: OAuth Token Encryption (`DIRECT_AES_GCM` Default at Zero Cost vs. `ENVELOPE_KMS`)
- **Context:** Cloud KMS (AWS KMS / GCP KMS) incurs monthly key + API request fees, conflicting with a zero-cost-first baseline, whereas plaintext OAuth tokens are unacceptable.
- **Decision:**
  1. **Zero-Cost Default (`DIRECT_AES_GCM`):** Encrypt OAuth tokens using **Direct AES-256-GCM** (explicitly documented as direct encryption, *not* envelope encryption) with a 32-byte server secret `KEK_KEY_V1`, unique **96-bit CSPRNG IV**, **128-bit auth tag**, and `kekKeyVersion: "v1"`.
  2. **Optional KMS Upgrade Path (`ENVELOPE_KMS`):** Keep `encryptedDek` and `encryptionMode` fields in `ConnectedAccount` so if the user later approves Cloud KMS (paid), per-record 256-bit DEKs can be wrapped by KMS KEKs without schema changes.
  3. **Separate Rotation Procedures:**
     - `DIRECT_AES_GCM`: Dual-read `v1`/`v2`, batch decrypt `v1`, generate **fresh 96-bit CSPRNG IV**, re-encrypt under `v2`, retire `v1`.
     - `ENVELOPE_KMS` (if adopted later): `KMS.ReEncrypt(encryptedDek, v2)` without exposing plaintext DEKs/tokens.

---

## ADR-008: Financial Precision (`BigInt` / BSON `Int64` Minor Units + Decimal-String APIs)
- **Context:** JavaScript `number` / IEEE-754 floats lose precision in monetary arithmetic.
- **Decision:**
  1. Store all monetary amounts in MongoDB as **BSON `Int64` / Mongoose `BigInt`** minor units (`amountMinor`) + ISO-4217 `currency`, validated by Mongoose min/regex validators (`amountMinor > 0` on `Transaction`, `currency` matching `^[A-Z]{3}$`).
  2. Serialize monetary values in `/api/v1` JSON DTOs as **decimal strings** (`"amountDecimal": "1250.50"`, `"amountMinor": "125050"`, `"currency": "INR"`).
  3. Perform all mobile & shared arithmetic in `packages/shared` using **`BigInt` integer math + ISO-4217 minor-unit map** (`INR: 2`, `USD: 2`, `JPY: 0`, `KWD: 3`) — **prohibiting floating-point arithmetic**.

---

## ADR-009: Media Storage Abstraction (`LOCAL_FS` Dev + Cloudinary Free Plan)
- **Context:** Storing binary images, videos, voice clips, and PDFs inside MongoDB Atlas M0 would rapidly exhaust its 512 MB limit, while paid S3/R2 buckets or ClamAV daemons add cost or require a credit card on file. We need zero-cost image/video transformations, raw PDF/document storage, and strict private access control behind a swappable interface.
- **Decision:**
  1. Keep all media operations behind a unified **`StorageProvider` (`MediaStorageService`)** abstraction in `apps/api`:
     - **`LOCAL_FS` (Offline/Local Dev Default — \$0):** Stores uploads on local disk (`./storage/users/${userId}/${category}/${uuid}.${ext}` outside git root) via signed short-lived Fastify tokens with magic-byte MIME verification.
     - **`CLOUDINARY` (Cloudinary Free Plan — \$0):** Primary cloud media backend for images (with transformations), videos, and raw files (PDFs/documents/exports).
     - Swapping to another provider (`R2` / `S3`) later requires only a new adapter implementing `StorageProvider`.
  2. **Zero Secret Exposure & Server-Controlled Keys:** `CLOUDINARY_API_SECRET` lives strictly on the Fastify backend. Expo never receives master secrets or chooses upload paths; Fastify generates deterministic `publicId = mylife_os/users/${userId}/${category}/${uuid}`, `folder`, `timestamp`, `allowed_formats`, and signed upload parameters.
  3. **Private / Authenticated Delivery & Metadata:** Sensitive files (`DOCUMENT_SCAN`, `VOICE_CLIP`, `DATA_EXPORT`) and user media use Cloudinary `type: 'authenticated'` or `'private'` (never public unsigned URLs). MongoDB (`StoredObject`) tracks `cloudinaryPublicId`, `resourceType` (`image | video | raw`), `deliveryType`, `format`, `version`, `bytes`, and `scanStatus`. Presigned/signed short-lived download URLs (300s) are generated ONLY after verifying `StoredObject.userId === req.userId` and `scanStatus === 'CLEAN'`.
  4. **File Limits, Usage Monitoring & Orphan Cleanup:** Enforce app size caps + Cloudinary Free Plan limits (e.g., 10 MB image/raw, 100 MB video) and cache `cloudinary.api.usage()` in Redis (every 15–30 min, respecting Free Plan Admin API rate limits) to warn before hitting the **25-credit** monthly Free Plan cap — **never auto-upgrading billing**. Nightly BullMQ retention deletes orphaned `PENDING_UPLOAD` (>1h) and expired/soft-deleted Cloudinary assets via `uploader.destroy`.
  5. **Malware Scanning Tradeoff:** Cloudinary's AV/moderation add-ons are paid; under Zero-Cost-First, uploads rely on strict `allowed_formats`, size limits, private/authenticated signed URLs, and attachment disposition for raw PDFs (ClamAV remains optional locally).

---

## ADR-010: Resumable Account Purge in MongoDB (No Cascade) & Pseudonymized Compliance Audit
- **Context:** MongoDB has **no `ON DELETE CASCADE`**, so deleting a `User` document leaves orphaned child collections unless deleted explicitly, while `AccountPurgeJob` must survive `User` deletion to finish async OAuth/file cleanup.
- **Decision:**
  1. Maintain a **central Tenant Model Registry** (`TENANT_MODELS`) in `AccountPurgeService` (verified in CI against `mongoose.modelNames()` so no future model is ever missed).
  2. Execute deletion via `AccountPurgeJob` + `PurgeRecoveryOutbox` (independent collections with `targetUserId` and **no cascade from `User`**): revoke `RefreshToken`s + `UserDevice`s $\rightarrow$ revoke OAuth via `PurgeRecoveryOutbox` $\rightarrow$ `deleteMany({ userId })` across all `TENANT_MODELS` + delete `User` $\rightarrow$ delete `./storage/users/${userId}/` (`LOCAL_FS`) and/or `delete_resources_by_prefix("mylife_os/users/${userId}/")` across `image`, `video`, `raw` (`CLOUDINARY`) & verify 0 remaining assets $\rightarrow$ emit pseudonymized `ComplianceAuditEvent` (`HMAC-SHA256(AUDIT_SALT, userId)` `subjectHash`, zero PII).
  3. **Atlas M0 Backup Limitation:** Atlas M0 free tier does **not** include automated Cloud Backup/PITR snapshots; retention & recovery rely on user-initiated `S098 Data Export` and `TTL` indexes keeping total DB usage well below 512 MB.
