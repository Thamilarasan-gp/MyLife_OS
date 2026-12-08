# My Life OS — Security & Privacy Requirements Checklist

Every requirement below is **mandatory** and maps directly to the **Zero-Cost-First** architecture (**MongoDB Atlas M0 + Mongoose**, **local Docker Redis**, **local FS storage**, **Gemini API free tier**).

---

## 1. Authentication, Session & OTP Security
- [ ] **Password Hashing:** Argon2id (or bcrypt cost $\ge$ 12) for email/password accounts; never log or return `passwordHash`.
- [ ] **Short-Lived Access JWT + Rotating Refresh Tokens:**
  - Access JWT TTL = **15 minutes**.
  - Refresh Token TTL = **30 days**, stored as **SHA-256 hash** in `RefreshToken` with `familyId` and TTL index.
  - Refresh endpoint rotates token atomically inside a Mongoose session/update; **reuse of a previously rotated token immediately revokes the entire `familyId`**.
- [ ] **Mobile Token Storage:** Store Access & Refresh tokens exclusively in `expo-secure-store` (Keychain/Keystore), never in `AsyncStorage` or unencrypted MMKV.
- [ ] **OTP Hardening:** Generate cryptographically random 6-digit codes, store HMAC-SHA256 hash (`OtpVerification`), enforce **10-minute expiry** (with TTL index) and **max 5 verification attempts**.
- [ ] **Google Sign-In:** Use Authorization Code + **PKCE** on mobile; exchange code on Fastify backend; strictly verify `id_token` `iss`, `aud`, `exp`, and `email_verified`.

## 2. Multi-Tenant Isolation & API Authorization (MongoDB + Mongoose)
- [ ] **Mandatory `userId` + Mongoose Tenant Isolation Plugin:** Every tenant collection carries `userId: ObjectId (required)`. Global Mongoose query/hook plugin **throws/fails closed** if `userId` is omitted from any query or update.
- [ ] **Explicit Parent-Ownership Verification:** Because MongoDB lacks foreign keys, every child write (`InteractionLog`, `Commitment`, `CareerEmail`, `InterviewEvent`, `GoalMilestone`, `HabitLog`, `LearningSession`, `AiMessage`, `DocumentExpiry`) **must** verify `await ParentModel.exists({ _id: parentId, userId }).session(session)` before inserting or updating.
- [ ] **Atlas M0 Scoped DB User:** Connect API/workers using a scoped Atlas SCRAM user (`readWrite` on `mylife_os` only, TLS + IP allowlist).
- [ ] **Zero IDOR Policy (Full CRUD):** Automated integration tests verify cross-tenant **Create (parent reference spoofing), Read, Update, and Delete** fail closed (`403`/`404`) across all 11 modules.
- [ ] **Rate Limiting:** Redis-backed `@fastify/rate-limit` on `/auth/*`, `/otp/*`, `/ai/*`, `/export`, `/account`.
- [ ] **Strict Input Validation:** All incoming params, queries, and bodies validated via `packages/shared` Zod schemas; reject unknown fields and enforce `sanitizeFilter` / no raw `$where` or unvalidated MongoDB operator injection (`$gt`, `$ne`, `$regex` from user JSON).

## 3. OAuth Token Encryption (`DIRECT_AES_GCM` Zero-Cost Default vs. `ENVELOPE_KMS`)
- [ ] **Zero-Cost Default (`DIRECT_AES_GCM`):**
  - Encrypt `ConnectedAccount` tokens using **Direct AES-256-GCM** (explicitly documented as direct encryption, **not** envelope encryption) with server key `KEK_KEY_V1`, unique **96-bit CSPRNG IV**, **128-bit authentication tag**, and `kekKeyVersion = "v1"`.
  - Keep `encryptedDek` field ready in `ConnectedAccount` for future zero-schema-change upgrade if paid KMS (`ENVELOPE_KMS`) is explicitly approved.
- [ ] **Separate Key-Rotation Procedures & Recovery:**
  - **`DIRECT_AES_GCM` Rotation:** Provision `KEK_KEY_V2` alongside `KEK_KEY_V1` (read both, write `v2`); batch worker decrypts `v1` rows, generates **fresh 96-bit CSPRNG IVs**, re-encrypts under `KEK_KEY_V2`, updates `kekKeyVersion = 'v2'`, verifies zero `v1` rows remain, and retires `v1`.
  - **`ENVELOPE_KMS` Rotation (if enabled later):** Activate KMS KEK `v2`; batch worker calls `KMS.ReEncrypt(encryptedDek, v2)` without exposing plaintext DEKs or tokens to app memory, updates `encryptedDek` + `kekKeyVersion = 'v2'`.
  - **Recovery:** Key loss fails closed (never plaintext fallback); recovery uses secure offline key backup or user OAuth re-consent.
- [ ] **Least-Privilege Incremental Scopes & Revocation:** Login uses `openid email profile`; Gmail uses `gmail.readonly`; Calendar uses `calendar.events`. Disconnecting in `S095` revokes the token at Google AND deletes stored ciphertexts.
- [ ] **Google CASA Awareness:** Enforce Google OAuth Testing Mode caps (<100 test users at \$0) until paid Google Restricted Scope verification is explicitly approved.

## 4. AI Privacy, Gemini Free-Tier Risks, Prompt-Injection & Human-in-the-Loop
- [ ] **Multi-Layer Prompt-Injection Defense (Delimiters Alone Are Insufficient):**
  - Wrap untrusted Gmail content in `<untrusted_email_data>` delimiters **only as a weak signal**, never as a security boundary.
  - Enforce **strict Gemini JSON Schema structured outputs** + server-side **Zod validation** (bounded strings, strict category enums, ISO date regex).
  - Restrict outputs strictly to **allowlisted `PendingApproval.actionType` enums** — zero arbitrary tool calls, DB queries, or outbound URL fetches from LLM output.
  - Bind authorization (`userId`) deterministically from backend session/job context, never from LLM payload fields.
- [ ] **Human Approval Enforcement:** Sensitive or external write actions **must** create a `PendingApproval` document (`S031`) and wait for explicit user approval.
- [ ] **Gemini Free-Tier Privacy & Consent Controls:**
  - Enforce `UserPreferences.aiAllowFinance` (default `false`), `aiAllowHealth` (default `false`), and `aiAllowEmail` on the backend before assembling any LLM prompt.
  - Strip phone numbers, account numbers, and raw identifiers via backend **PII Redaction Proxy** (critical because Gemini API free tier does not provide the same contractual zero-data-retention guarantee as paid enterprise tiers; disclose clearly in `S019` & `S096`).
- [ ] **Quota Guard & Graceful Fallback:** Track RPM/RPD budgets in Redis; trip circuit breaker on `429` / quota exhaustion and fall back to deterministic template briefings without infinite retries or auto-enabling paid billing.

## 5. Media Storage (`StorageProvider`: Cloudinary Free + `LOCAL_FS`) & Financial Precision
- [ ] **Backend-Only Secrets & Server-Generated Keys:** `CLOUDINARY_API_SECRET` lives exclusively in Fastify backend env — **never** in Expo (`EXPO_PUBLIC_*`). Client never chooses upload folders or paths; server generates `users/${userId}/${category}/${uuid}.${ext}` (`LOCAL_FS`) or `mylife_os/users/${userId}/${category}/${uuid}` (`CLOUDINARY`). Reject path traversal (`..`).
- [ ] **Signed Uploads, Private/Authenticated Delivery & Metadata:**
  - Generate signed Cloudinary upload parameters (`timestamp`, `signature`, `public_id`, `type: 'authenticated' | 'private'`, `allowed_formats`) on the backend.
  - Store `cloudinaryPublicId`, `resourceType` (`image | video | raw`), `deliveryType`, `format`, `bytes`, and `version` in MongoDB `StoredObject`.
  - Enforce size caps (app caps + Cloudinary Free Plan caps: 10 MB image/raw, 100 MB video) and MIME/format allowlists (`image/jpeg`, `image/png`, `video/mp4`, `application/pdf`, `audio/m4a`).
  - Gate all download URLs on `StoredObject.userId === req.userId` AND `scanStatus === 'CLEAN'`, issuing short-lived (300s) signed URLs (`private_download_url` / signed `authenticated` URL, attachment disposition for PDFs — never public unsigned URLs for sensitive documents).
  - Monitor cached `cloudinary.api.usage()` in Redis to warn before reaching the **25-credit** Free Plan limit; **never** auto-upgrade billing.
  - Nightly BullMQ cleanup destroys orphaned `PENDING_UPLOAD` (>1h) and expired/soft-deleted Cloudinary assets via `uploader.destroy`. *(Note: Cloudinary AV/moderation add-ons are paid and not enabled at \$0).*
- [ ] **Biometric Lock & Screen Masking:** Implement `expo-local-authentication` gate (`S097`) for app unlock or Finance/Health tabs, plus "Hide Balances" toggle and OS app-switcher blur.
- [ ] **Financial Precision, Validators & State Guards:** Store `Schema.Types.BigInt` (BSON `Int64`) minor units in MongoDB with Mongoose validators (`Transaction.amountMinor > 0n`, `limitMinor >= 0n`, `targetMinor > 0n`, `principalMinor > 0n`, `remainingMinor >= 0n`, `currency ~ /^[A-Z]{3}$/`); serialize JSON DTOs as **decimal strings** (`amountDecimal`, `amountMinor`); use `BigInt` integer math + ISO-4217 table (`INR: 2`, `USD: 2`, `JPY: 0`, `KWD: 3`) — **zero floating-point arithmetic**. Enforce partial unique indexes (`partialFilterExpression: { key: { $type: 'string' } }`) + monotonic status transitions via atomic `findOneAndUpdate`.

## 6. Worker Deduplication, Logging, Purge & Audit Reconciliation
- [ ] **Safe BullMQ Job IDs, MongoDB Uniqueness & Outbox Push Delivery:** Use hyphen/underscore-separated `jobId`s (`briefing_${type}_${userId}_${localDate}`, `push_${outboxId}`, never colons); enforce unique `{ userId, localDate, type }` on `DailyBriefing`; write `NotificationOutbox` atomically inside the same `session.withTransaction()` and claim via `PENDING | FAILED_RETRYABLE -> SENDING` before calling Expo Push.
- [ ] **Pino Log Redaction:** Redact `authorization`, `cookie`, `password`, `otp`, `accessToken`, `refreshToken`, `secret`, and raw financial/health payloads from API logs (30-day log TTL).
- [ ] **Step-Up Re-Authentication:** Require fresh OTP verification before triggering `S098 Data Export` or `S102 Delete Account`.
- [ ] **Idempotent, User-Deletion-Surviving Account Purge (`AccountPurgeJob` + `PurgeRecoveryOutbox`):**
  1. Ensure `AccountPurgeJob` and `PurgeRecoveryOutbox` have **no cascade from `User`** so purge state and storage/OAuth recovery handles survive `User` deletion.
  2. Immediately revoke all `RefreshToken`s and `UserDevice` push tokens (`SESSIONS_REVOKED`).
  3. Call external Google OAuth revocation endpoints using `PurgeRecoveryOutbox` with durable BullMQ retry (`OAUTH_REVOKED`, then clear encrypted revoke payload).
  4. Explicitly run `deleteMany({ userId })` across **every model in `TENANT_MODELS`** (verified against `mongoose.modelNames()` in CI) plus `User` and `AuditLog` (`DB_PURGED`).
  5. Delete all user assets under `users/${userId}/` (`LOCAL_FS`) and/or `mylife_os/users/${userId}/` across `image`, `video`, `raw` (`CLOUDINARY` `delete_resources_by_prefix`) via `StorageProvider` and verify 0 remaining assets (`STORAGE_PURGED -> VERIFIED_COMPLETE`).
  6. Emit a **pseudonymized** `ComplianceAuditEvent` (`HMAC-SHA256(AUDIT_SALT, userId)` `subjectHash` + `purgeReceiptId` + `occurredAt`, zero PII).
  7. Note Atlas M0 limitation: M0 free tier does not maintain automated Cloud Backup snapshots; users rely on `S098 Data Export`.
