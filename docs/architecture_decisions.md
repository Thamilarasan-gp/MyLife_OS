# My Life OS â€” Architecture Decision Records (ADRs)

This document records the core architectural decisions resolving all review findings and final security/architecture corrections across [implementation_plan_v2.md](./implementation_plan_v2.md).

---

## ADR-001: Modular Monolith (Fastify + TypeScript) Over Microservices
- **Context:** My Life OS spans 11 functional domains (Ops, Relationships, Career, Health, Finance, Growth, AI, Approvals, Auth, Settings, Notifications).
- **Decision:** Build the backend as a **Modular Monolith** inside `apps/api/src/modules/*` with separate runtime entrypoints for HTTP API and BullMQ Workers, sharing one PostgreSQL database and `packages/shared`.
- **Alternatives Rejected:** Separate microservices per life domain (introduces distributed transactions and unnecessary DevOps complexity).
- **Consequences:** Strong module boundaries, atomic cross-module DB transactions, and clean worker scaling.

---

## ADR-002: `expo-dev-client` From Phase 0 Over Expo Go
- **Context:** `react-native-mmkv`, `Health Connect`, `HealthKit`, `Biometrics`, and Skia/Reanimated native features are incompatible with Expo Go.
- **Decision:** Standardize on **Expo Development Builds (`expo-dev-client` + EAS Build)** starting in Phase 0.
- **Consequences:** Single native dev build per native dependency change; JS/TS iteration stays fast via Metro Fast Refresh.

---

## ADR-003: 5-Tab Bottom Bar + Hub Over 7-Tab Navigation
- **Context:** Mapping 7 functional modules directly to bottom tabs violates mobile ergonomics and iOS HIG (max 5 tabs).
- **Decision:** Use a **5-Tab Shell** (`Home`, `Planner`, `AI`, `Finance`, `Hub`) where `Hub` provides 1-tap access + live status counters for **Relationships**, **Career**, **Health**, **Personal Growth**, and **Settings**, paired with `@gorhom/bottom-sheet` modals and segmented planner controls.
- **Consequences:** Preserves all 102 screens (`S001`â€“`S102`) across all 11 modules cleanly.

---

## ADR-004: 15-Minute Timezone Dispatcher, Safe BullMQ Job IDs, DB Uniqueness & Outbox Push Delivery
- **Context:** Per-user repeatable BullMQ crons fail at scale. Furthermore, BullMQ forbids colons (`:`) in custom `jobId` values, and database record uniqueness (`DailyBriefing`) prevents duplicate *briefing records*â€”not necessarily duplicate *push deliveries* if a worker crashes mid-flight between Expo Push and DB completion.
- **Decision:**
  1. Run a single BullMQ repeatable dispatcher every **15 minutes** querying `v_schedule_due_users` (`nextMorningBriefAt <= now()`).
  2. Format custom BullMQ job IDs strictly with **underscores or hyphens** (`briefing_${type}_${userId}_${localDate}`, `push_${outboxId}`), never colons.
  3. Enforce **database-level uniqueness** (`DailyBriefing @@unique([userId, localDate, type])`, partial unique indexes `WHERE dedupeKey IS NOT NULL` on `NotificationOutbox`/`NotificationLog`, and `DomainEventLog @@unique([userId, dedupeKey])`) via atomic `INSERT ... ON CONFLICT DO NOTHING`.
  4. Use a **Transactional Outbox (`NotificationOutbox`)** written atomically inside the same DB transaction as the briefing/alert; the push worker executes an atomic state claim (`UPDATE ... SET deliveryStatus = 'SENDING', attemptCount = attemptCount + 1, lockedAt = now() WHERE id = $1 AND deliveryStatus IN ('PENDING', 'FAILED_RETRYABLE')`) before calling Expo Push, then marks `SENT` with `expoTicketId` (or reconciles stale `SENDING` locks > 5m via Expo receipt check).
- **Consequences:** Constant Redis scheduler overhead (`O(1)`), valid BullMQ keys, no duplicate DB records, and idempotent outbox-backed push dispatch across crashes and retries.

---

## ADR-005: Typed Domain Event Dispatcher & Multi-Layer Prompt-Injection Defense
- **Context:** AI and automation are the heart of My Life OS, but untrusted external Gmail payloads and LLM hallucination/injection pose severe security risks. **Prompt delimiters (`<untrusted_email_data>`) alone are NOT a security boundary.**
- **Decision:**
  1. **Two-Stage Email Pipeline:** Deterministic keyword/domain pre-filter followed by LLM extraction wrapped in untrusted-data framing.
  2. **Strict Schema & Allowlist:** Enforce strict JSON Schema structured outputs + server-side **Zod validation** (bounded strings, strict category enums, valid ISO dates).
  3. **Allowlisted Actions Only:** LLM output can only emit allowlisted `PendingApproval.actionType` enums â€” never arbitrary DB queries, URLs, or tool calls.
  4. **Deterministic Authorization & Human Gate:** Backend authorization derives `userId` strictly from verified session/job context (never LLM output), and sensitive/external actions **always** route through `PendingApproval` (`S031`) with `dedupeKey` and `cooldownHours`.
- **Consequences:** Untrusted email instructions cannot hijack backend execution or bypass user consent.

---

## ADR-006: Composite Foreign-Key Isolation, Database Roles & PostgreSQL RLS
- **Context:** Storing `userId` on child tables alone does not prevent cross-user FK references, and PostgreSQL table owners/`SUPERUSER` roles bypass RLS unless explicitly separated and forced.
- **Decision:**
  1. Add `@@unique([id, userId])` on all parent tables and **composite foreign keys** `(parentId, userId)` on all child tables (leveraging PostgreSQL `MATCH SIMPLE` for optional FKs).
  2. Separate DB roles: `mylife_migrator` (table owner for CI/CD migrations only), **`mylife_app`** (non-superuser, non-owner, `NOBYPASSRLS` used by API and per-user workers), and **`mylife_dispatcher`** (read-only on restricted view `v_schedule_due_users` with zero PII/finance/health access).
  3. Enable `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY` on all tenant-scoped tables. API handlers and per-user workers wrap DB access in `prisma.$transaction` executing `SELECT set_config('app.current_user_id', $1, true)` (`is_local = true` keeps tenant context strictly transaction-scoped under PgBouncer pooling).
- **Consequences:** Cross-tenant reads, writes, pooled-connection context leaks, and parent-child reference spoofing are blocked at both application and PostgreSQL engine layers.

---

## ADR-007: OAuth Token Encryption (Envelope Encryption Spec vs. Direct AES-256-GCM MVP)
- **Context:** Simply saying "AES-256-GCM envelope encryption with a single env key" conflates direct symmetric encryption with true envelope encryption.
- **Decision:**
  1. **Target Envelope Encryption Architecture:** Generate a fresh 256-bit **DEK** per `ConnectedAccount` record via CSPRNG; encrypt tokens using **AES-256-GCM** with a unique **96-bit CSPRNG IV** and **128-bit authentication tag**; wrap the DEK using a **KEK** managed by Cloud KMS (AWS KMS / GCP KMS / Vault) storing `encryptedDek`, `kekKeyVersion`, `iv`, `authTag`, and `ciphertext`.
  2. **Explicit Phase 3 MVP Option:** If Phase 3 launches before Cloud KMS is provisioned, it uses **Direct AES-256-GCM encryption** (explicitly documented and flagged as `encryptionMode = DIRECT_AES_GCM`, *not* envelope encryption) using a versioned server KEK/key (`kekKeyVersion = "v1"`), unique 96-bit IV, and 128-bit auth tag, with the schema already carrying `encryptedDek` so upgrading to KMS Envelope Encryption requires zero schema changes.
  3. **Separate Key-Rotation & Recovery Procedures:**
     - **`DIRECT_AES_GCM` Rotation:** Provision `KEK_KEY_V2` alongside `KEK_KEY_V1` (API reads `v1`/`v2`, writes `v2`); run a batch migration worker that decrypts `v1` rows, generates a **fresh 96-bit CSPRNG IV**, re-encrypts with `KEK_KEY_V2`, atomically updates ciphertext/IV/tag/`kekKeyVersion = 'v2'`, verifies zero `v1` rows remain, and retires `KEK_KEY_V1`.
     - **`ENVELOPE_KMS` Rotation:** Activate KMS KEK `v2` while keeping `v1` decrypt permission; run a batch re-wrap worker calling `KMS.ReEncrypt(encryptedDek, targetKeyId: v2)` (never exposing plaintext DEKs or tokens to app memory during KEK rotation, leaving token ciphertexts/IVs untouched unless rotating compromised DEKs), update `encryptedDek` + `kekKeyVersion = 'v2'`, verify zero `v1` rows remain, and schedule `v1` retirement.
     - **Recovery:** Loss of KMS/master key fails closed (never plaintext fallback); recovery relies on dual-custody KMS backup or user OAuth re-consent.
- **Consequences:** Accurate cryptographic design with clear key management, rotation, and recovery semantics.

---

## ADR-008: Financial Precision, DB Check Constraints & State Guards
- **Context:** JavaScript `number` / IEEE-754 floats lose precision in monetary arithmetic, `BigInt` cannot be serialized directly as JSON numbers, and unchecked numeric/nullable-key/status fields risk negative balances, empty-string collisions, or invalid state flips.
- **Decision:**
  1. Store all monetary amounts in PostgreSQL as **`BigInt` minor units** (`amountMinor`) + ISO-4217 `currency`, protected by DB `CHECK` constraints (`Transaction.amount_minor > 0`, `limit_minor >= 0`, `target_minor > 0`, `principal_minor > 0`, `remaining_minor >= 0`, `currency ~ '^[A-Z]{3}$'`).
  2. Serialize monetary values in `/api/v1` JSON DTOs as **decimal strings** (`"amountDecimal": "1250.50"`, `"amountMinor": "125050"`, `"currency": "INR"`).
  3. Perform all mobile & shared arithmetic in `packages/shared` using **`BigInt` integer math + currency minor-unit precision table** (`INR: 2`, `USD: 2`, `JPY: 0`, `KWD: 3`) â€” **prohibiting floating-point arithmetic**.
  4. Protect nullable dedupe/idempotency keys with PostgreSQL **partial unique indexes** (`WHERE key IS NOT NULL`) + non-empty `CHECK` constraints, and enforce monotonic status transitions via atomic `UPDATE ... WHERE status IN (...)`.
- **Consequences:** Zero rounding errors, zero empty-key collisions, and strict financial/workflow invariants.

---

## ADR-009: Private Object Storage (Server Keys, Content Validation & Malware Scanning)
- **Context:** Presigned upload URLs without server-side key control, size limits, MIME checks, and malware scanning expose the platform to stored XSS, quota abuse, and malicious file delivery.
- **Decision:**
  1. Generate all object keys server-side (`users/${userId}/${category}/${uuid}.${ext}`) tracked in `StoredObject`.
  2. Enforce max upload size and MIME allowlist (`image/jpeg`, `image/png`, `application/pdf`, `audio/m4a`) on presigned upload creation.
  3. Run an async **Upload Verification & Malware Scan Worker** on object upload: verify file **magic bytes** (`verifiedMimeType`), compute `sha256`, and run **ClamAV / cloud AV scan** (`scanStatus: PENDING_UPLOAD -> SCANNING -> CLEAN | INFECTED`).
  4. Authorize every presigned GET URL against `StoredObject.userId === req.userId` AND `scanStatus === 'CLEAN'`. Delete `INFECTED` objects immediately.
- **Consequences:** Prevents spoofed file uploads, cross-user file access, and malware distribution.

---

## ADR-010: Resumable Account Purge (Zero-FK Survival) & Pseudonymized Audit Reconciliation
- **Context:** Hard-deleting a `User` row with `ON DELETE CASCADE` would destroy any child purge-tracking records before async OAuth revocation or R2/S3 object cleanup completes. Simultaneously, retaining `AuditLog` with PII conflicts with complete data erasure.
- **Decision:**
  1. Execute account deletion via `AccountPurgeJob` and `PurgeRecoveryOutbox`, which store `targetUserId UUID` and `userStoragePrefix` with **NO foreign key to `User(id)`** so they survive `User` deletion and remain fully resumable across crashes/retries (`INITIATED -> SESSIONS_REVOKED -> OAUTH_REVOKED -> DB_PURGED -> STORAGE_PURGED -> VERIFIED_COMPLETE`).
  2. Persist encrypted transient OAuth revocation handles in `PurgeRecoveryOutbox` (purged immediately upon `OAUTH_REVOKED`), hard-delete `User` + cascade domain/audit tables (`DB_PURGED`), and run durable BullMQ `storage-purge` with retries + `ListObjectsV2` zero-key verification (`0` keys remaining under `users/${userId}/`).
  3. Write only a **pseudonymized** `ComplianceAuditEvent` containing `HMAC-SHA256(AUDIT_SALT, userId)` (`subjectHash`), `purgeReceiptId`, and `occurredAt` â€” zero PII.
  4. Document backup aging (30-day snapshot TTL + tombstone check on restore) and log/Sentry PII scrubbing + 30-day log TTL.
- **Consequences:** Crash-resumable, verifiable personal-data erasure reconciled cleanly with compliance evidence.
