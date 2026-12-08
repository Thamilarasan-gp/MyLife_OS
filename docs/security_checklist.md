# My Life OS â€” Security & Privacy Requirements Checklist

Every requirement below is **mandatory** and maps directly to [technical_review_report.md](./technical_review_report.md) and the final security & architecture corrections.

---

## 1. Authentication, Session & OTP Security
- [ ] **Password Hashing:** Argon2id (or bcrypt cost $\ge$ 12) for email/password accounts; never log or return `passwordHash`.
- [ ] **Short-Lived Access JWT + Rotating Refresh Tokens:**
  - Access JWT TTL = **15 minutes**.
  - Refresh Token TTL = **30 days**, stored as **SHA-256 hash** in `RefreshToken` with `familyId`.
  - Refresh endpoint rotates token atomically; **reuse of a previously rotated token immediately revokes the entire `familyId`**.
- [ ] **Mobile Token Storage:** Store Access & Refresh tokens exclusively in `expo-secure-store` (Keychain/Keystore), never in `AsyncStorage` or unencrypted MMKV.
- [ ] **OTP Hardening:** Generate cryptographically random 6-digit codes, store HMAC-SHA256 hash (`OtpVerification`), enforce **10-minute expiry** and **max 5 verification attempts**.
- [ ] **Google Sign-In:** Use Authorization Code + **PKCE** on mobile; exchange code on Fastify backend; strictly verify `id_token` `iss`, `aud`, `exp`, and `email_verified`.

## 2. Multi-Tenant Isolation & API Authorization
- [ ] **Universal `userId` + Composite Foreign-Key Constraints:** Every domain/child table carries `userId`; parent tables declare `@@unique([id, userId])` and child tables declare **composite FKs `(parentId, userId)`** preventing cross-tenant reference spoofing at the database engine level.
- [ ] **PostgreSQL Row-Level Security (RLS) & Role Separation:**
  - Migrate schema via `mylife_migrator` only; run API and per-user workers as non-owner, `NOBYPASSRLS` role **`mylife_app`** with `FORCE ROW LEVEL SECURITY` enabled on all tenant tables.
  - Scope tenant context strictly per transaction via `SELECT set_config('app.current_user_id', userId, true)` (`is_local = true`, safe under PgBouncer pooling).
  - Run the global 15-min scheduler via restricted read-only **`mylife_dispatcher`** role on `v_schedule_due_users` (zero PII/finance/health access).
- [ ] **Zero IDOR Policy (Full CRUD):** Automated integration tests verify cross-tenant **Create (FK spoofing), Read, Update, and Delete** fail closed (`403`/`404`/DB constraint) across all 11 modules.
- [ ] **Rate Limiting:** Redis-backed `@fastify/rate-limit` on `/auth/*`, `/otp/*`, `/ai/*`, `/export`, `/account`.
- [ ] **Strict Input Validation:** All incoming params, queries, and bodies validated via `packages/shared` Zod schemas; reject unknown fields.

## 3. OAuth Token Encryption (Envelope vs. Direct AES-256-GCM)
- [ ] **Target Envelope Encryption Architecture (`ENVELOPE_KMS`):**
  - Generate a fresh 256-bit **DEK** via CSPRNG per `ConnectedAccount` record.
  - Encrypt OAuth tokens using **AES-256-GCM** with the DEK, a unique **96-bit CSPRNG IV**, and a **128-bit authentication tag**.
  - Protect/wrap the DEK with a Cloud KMS **KEK** (AWS KMS / GCP KMS / Vault), storing `encryptedDek`, `kekKeyVersion`, `iv`, `authTag`, and ciphertext in `ConnectedAccount`.
- [ ] **Explicit Direct AES-256-GCM MVP Option (`DIRECT_AES_GCM`):**
  - If Phase 3 launches before Cloud KMS is provisioned, encrypt tokens with **Direct AES-256-GCM** (explicitly flagged as `encryptionMode = DIRECT_AES_GCM`, **not** envelope encryption) using a versioned server key (`kekKeyVersion = "v1"`), unique 96-bit IV, and 128-bit auth tag, keeping `encryptedDek` column ready for zero-downtime KMS migration.
- [ ] **Separate Key-Rotation Procedures & Recovery:**
  - **`DIRECT_AES_GCM` Rotation:** Provision `KEK_KEY_V2` alongside `KEK_KEY_V1` (read both, write `v2`); batch worker decrypts `v1` rows, generates **fresh 96-bit CSPRNG IVs**, re-encrypts under `KEK_KEY_V2`, updates `kekKeyVersion = 'v2'`, verifies zero `v1` rows remain, and retires `v1`.
  - **`ENVELOPE_KMS` Rotation:** Activate KMS KEK `v2`; batch worker calls `KMS.ReEncrypt(encryptedDek, v2)` (never exposing plaintext DEKs or tokens to app memory), updates `encryptedDek` + `kekKeyVersion = 'v2'`, verifies zero `v1` rows remain, and schedules `v1` retirement.
  - **Recovery:** Key loss fails closed (never plaintext fallback); recovery uses dual-custody KMS backup or user OAuth re-consent.
- [ ] **Least-Privilege Incremental Scopes & Revocation:** Login uses `openid email profile`; Gmail uses `gmail.readonly`; Calendar uses `calendar.events`. Disconnecting in `S095` revokes the token at Google AND deletes stored ciphertexts.
- [ ] **Google CASA Awareness:** Enforce test-user caps (<100) until Google Restricted Scope verification is completed for public launch.

## 4. AI Privacy, Prompt-Injection Defense & Human-in-the-Loop
- [ ] **Multi-Layer Prompt-Injection Defense (Delimiters Alone Are Insufficient):**
  - Wrap untrusted Gmail content in `<untrusted_email_data>` delimiters **only as a weak signal**, never as a security boundary.
  - Enforce **strict JSON Schema structured outputs** + server-side **Zod validation** (bounded strings, strict category enums, ISO date regex).
  - Restrict outputs strictly to **allowlisted `PendingApproval.actionType` enums** â€” zero arbitrary tool calls, SQL, or outbound URL fetches from LLM output.
  - Bind authorization (`userId`) deterministically from backend session/job context, never from LLM payload fields.
- [ ] **Human Approval Enforcement:** Sensitive or external write actions **must** create a `PendingApproval` record (`S031`) and wait for explicit user approval.
- [ ] **Per-Module AI Consent Toggles & PII Redaction:** Enforce `aiAllowFinance`, `aiAllowHealth`, and `aiAllowEmail` before assembling prompts; strip phone numbers, account numbers, and raw identifiers via backend PII redaction proxy; configure zero-retention non-training AI API tier.

## 5. Private Object Storage & Financial Precision
- [ ] **Private Bucket & Server-Generated Keys:** R2/S3 bucket has zero public access. Client never supplies object keys; backend generates `users/${userId}/${category}/${uuid}.${ext}` tracked in `StoredObject`.
- [ ] **Upload Bounds, Content Validation & Malware Scanning:**
  - Enforce max upload `Content-Length` and MIME allowlist (`image/jpeg`, `image/png`, `application/pdf`, `audio/m4a`).
  - Upload verification worker validates **magic bytes** (`verifiedMimeType`), computes `sha256`, and runs **ClamAV / AV malware scan** (`scanStatus: PENDING_UPLOAD -> SCANNING -> CLEAN | INFECTED`).
  - Delete `INFECTED` objects immediately; **never issue presigned GET download URLs unless `StoredObject.userId === req.userId` AND `scanStatus === 'CLEAN'`**.
- [ ] **Biometric Lock & Screen Masking:** Implement `expo-local-authentication` gate (`S097`) for app unlock or Finance/Health tabs, plus "Hide Balances" toggle and OS app-switcher blur.
- [ ] **Financial Precision, DB Constraints & State Guards:** Store `BigInt` minor units in PostgreSQL with `CHECK` constraints (`Transaction.amount_minor > 0`, `limit_minor >= 0`, `target_minor > 0`, `principal_minor > 0`, `remaining_minor >= 0`, `currency ~ '^[A-Z]{3}$'`); serialize JSON DTOs as **decimal strings** (`amountDecimal`, `amountMinor`); use `BigInt` integer math + ISO-4217 table (`INR: 2`, `USD: 2`, `JPY: 0`, `KWD: 3`) â€” **zero floating-point arithmetic**. Enforce partial unique indexes (`WHERE key IS NOT NULL`) + monotonic status transitions via atomic `UPDATE ... WHERE status IN (...)`.

## 6. Worker Deduplication, Logging, Purge & Audit Reconciliation
- [ ] **Safe BullMQ Job IDs, DB Uniqueness & Outbox Push Delivery:** Use hyphen/underscore-separated `jobId`s (`briefing_${type}_${userId}_${localDate}`, `push_${outboxId}`, never colons); enforce PostgreSQL `DailyBriefing @@unique([userId, localDate, type])` (`INSERT ... ON CONFLICT DO NOTHING`) to prevent duplicate *records*; write `NotificationOutbox` atomically inside the same DB transaction and claim deliveries via `PENDING | FAILED_RETRYABLE -> SENDING` before calling Expo Push to prevent duplicate *push dispatches* across crashes/retries.
- [ ] **Pino Log Redaction:** Redact `authorization`, `cookie`, `password`, `otp`, `accessToken`, `refreshToken`, `secret`, and raw financial/health payloads from API logs and Sentry breadcrumbs (30-day log/Sentry TTL).
- [ ] **Step-Up Re-Authentication:** Require fresh OTP verification before triggering `S098 Data Export` or `S102 Delete Account`.
- [ ] **Idempotent, User-Deletion-Surviving Account Purge (`AccountPurgeJob` + `PurgeRecoveryOutbox`):**
  1. Ensure `AccountPurgeJob` and `PurgeRecoveryOutbox` have **NO foreign key to `User(id)`** so purge state and storage/OAuth recovery handles survive `User` deletion.
  2. Immediately revoke all `RefreshToken`s and `UserDevice` push tokens (`SESSIONS_REVOKED`).
  3. Call external Google OAuth revocation endpoints using `PurgeRecoveryOutbox` with durable BullMQ retry on transient failures (`OAUTH_REVOKED`, then clear encrypted revoke payload).
  4. Hard-delete `User`, domain tables, and user-facing `AuditLog` in a DB transaction (`DB_PURGED`) â€” `AccountPurgeJob` survives intact.
  5. Run durable BullMQ `storage-purge` job deleting all `users/${userId}/*` keys in R2/S3 with retries and `ListObjectsV2` zero-key verification (`STORAGE_PURGED -> VERIFIED_COMPLETE`).
  6. Emit a **pseudonymized** `ComplianceAuditEvent` (`HMAC-SHA256(AUDIT_SALT, userId)` `subjectHash` + `purgeReceiptId` + `occurredAt`, zero PII) to preserve deletion/legal evidence without retaining personal data.
  7. Document 30-day PostgreSQL backup snapshot aging + `subjectHash` tombstone check on disaster-recovery restores.
