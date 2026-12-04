# BaytMiftah Security Audit

Date: 2026-08-27
Scope: Repository-only review of the React/Vite client, Supabase migrations and Edge Functions, payment/bank-feed/AI services, storage, mobile/desktop targets, CI, and tests.

## Status update (2026-12-03)

This update reconciles repository evidence checked on 2026-12-03; it does not certify production deployment. The original findings below are retained as historical audit context where relevant.

Verified in the current worktree:

- The MTN MoMo webhook finding is marked remediated in the original audit, but its deployed configuration still needs independent verification.
- `_shared/rate-limit.ts` rejects requests with 503 when the rate-limit RPC fails.
- `property-media` is made private and its public-read policy is restricted to publicly listed property media by existing migrations.
- `organization-assets` is restricted to JPEG, PNG, and WebP by existing migrations; logo and support-file uploads now use client-side MIME, extension, size, and signature checks.
- Refund execution has a database claim lock. Organization-member property refunds now require a short-lived, resource/action-bound AAL2 step-up session in both the workspace flow and the Edge Function.
- Local Git refs contain `.env.example` but no tracked `.env` or `secrets/` paths. This does not establish that credentials are unexposed in other clones, remote refs, CI logs, or deployment systems.

Still open or externally unverifiable:

- No production migration or Edge Function deployment was performed during this review. The local migration directory has duplicate version prefixes and needs reconciliation before a safe `db push`.
- Credential rotation, deployed RLS/bucket/function state, live cross-tenant tests, provider contracts, backup restore/RPO/RTO, release signing, monitoring, legal approval, and independent penetration testing require external access or operational evidence.
- Charge-success reconciliation still performs multiple database and storage side effects outside one database transaction. Idempotency and refund locking exist, but partial-failure recovery and concurrent charge reconciliation need further database-level proof.
- Prompt-injection regression coverage and provider retention/processing terms remain unverified.

## Executive Summary

BaytMiftah has a substantial security foundation, but it is not yet production-security complete. The repository verifies several important controls, including publishable-key-only client configuration, protected Edge Function service-role usage, PayAngels signature and provider-status verification, immutable wallet ledger triggers, private sensitive buckets, Electron sandboxing, and baseline CI.

The historical audit identified one **CRITICAL** issue and several **HIGH** issues. The critical MoMo webhook issue is marked remediated below. Remaining launch blockers and evidence gaps are summarized in the dated status update; this document does not certify production deployment. Credential values are not reproduced here.

## 1. Current Architecture

- React 19 + TypeScript + Vite client.
- React Router route trees for Consumer, Business Platform, and compatibility admin routes.
- Supabase Postgres, Row Level Security, Storage, and Edge Functions.
- Shared service layer in `src/lib` and server-side integration boundaries in `supabase/functions`.
- Capacitor Android/iOS mobile wrappers and Electron desktop wrapper.
- Two mobile products: Consumer Mobile and Business Mobile. Admin access is role-protected inside the shared products.
- AI assistant/orchestration with server-side Edge Function boundaries.

## 2. Authentication Model

Verified:

- Supabase Auth is the identity provider.
- Client authentication uses the publishable/anonymous key in `src/lib/supabase.ts`.
- Protected routes require an authenticated user.
- Platform admin routes check `is_platform_admin` or `adminService.isPlatformAdmin`.
- Workspace routes can require verified email.
- MFA assurance is checked for platform-admin and workspace-sensitive flows.
- Session tracking and idle timeout code exist.

Not fully verified:

- Complete new-device detection and user-visible alerting.
- Reauthentication on every sensitive account and financial change.
- End-to-end revocation evidence across all devices.

## 3. Authorization Model

Verified:

- Frontend route gates exist, but they are not considered a security boundary.
- Supabase RLS policies and server-side Edge Function auth checks exist in many areas.
- Platform admin authorization is distinct from ordinary organization membership in the main admin guard.

Risks:

- Several policies and functions use membership checks without role/permission checks.
- Authorization is not uniformly centralized across every service and resource.
- A customer organization admin must remain distinct from a BaytMiftah platform admin; this requires continued database-level testing.

## 4. Tenant Isolation Model

The data model uses organization relationships across properties, units, leases, payments, maintenance, documents, messages, bank feeds, and operations. RLS commonly resolves access through `organization_members`.

Not yet proven:

- A complete positive/negative cross-tenant test suite against a real Supabase database.
- Every indirect relationship is checked for the same organization before read/write.
- Reports, exports, search, AI, notifications, and Storage have complete cross-tenant regression proof.

## 5. Sensitive Data

- Identity and KYC documents and fields.
- Payment references, receipts, wallet and ledger records.
- Bank account and bank-feed connection metadata.
- Leases, contracts, signatures, tenant messages, maintenance evidence, and property documents.
- API/provider credentials and database connection credentials in deployment environments.
- AI prompts, document content, and operational history.

## 6. External Integrations

- PayAngels payment and refund flows.
- MTN MoMo collection/disbursement flows.
- Bank-feed provider boundaries.
- Resend, Twilio, and SasuSync messaging boundaries.
- Configurable LLM provider boundary.
- Supabase Auth, Postgres, Storage, and Edge Functions.

Verified: PayAngels webhook signature verification, provider re-verification, and webhook replay uniqueness are present.

## 7. Secrets

- Client code uses publishable Supabase credentials.
- Server-side provider credentials are read from Edge Function environment variables.
- `.gitignore` excludes local env, payment env, backups, and local Supabase files.
- A local `.env` file exists but is ignored by Git. Its values were not inspected or copied. Rotate credentials if their exposure status is uncertain, and verify remote refs, CI logs, and deployment history before treating them as safe.
- A local Git-history path check found only `.env.example` among `.env` and `secrets/` paths in the available refs; this is not a full remote or CI secret scan.
- Secret rotation procedures and CI secret scanning are not yet evidenced.

## 8. AI Permissions

Verified:

- AI calls are routed through Edge Functions and rate-limit helpers.
- The product describes controlled AI capabilities and permission boundaries.

Gaps:

- An organization-level AI allowlist, kill switch, and server-side authorization boundary exist, but resource-level authorization for every tool is not proven.
- Prompt-injection tests are not present.
- PII minimization, provider retention configuration, and AI action audit completeness are not proven.
- Arbitrary SQL must remain unavailable to AI; this requires regression tests across all AI paths.

## 9. Financial Operations

Verified:

- Wallet ledger uniqueness/idempotency indexes and immutability triggers exist.
- PayAngels success webhooks re-verify provider state.

Gaps:

- Refund execution has a persistent database lock and resource/action-bound AAL2 step-up for organization-member refunds. Step-up coverage for every bank-account change and bulk operation is not fully proven.
- Charge reconciliation side effects are not enclosed in one database transaction/locking boundary; concurrent processing and partial-failure recovery need evidence.
- MTN MoMo callback authenticity/provider re-verification is documented as remediated, but production configuration and deployment remain unverified.

## 10. Storage Security

Verified:

- KYC, maintenance media, and receipts use private buckets with scoped policies.
- Upload size/MIME validation exists in client/server helpers.

Risks:

- Existing migrations make `property-media` private and limit public reads to publicly listed media. Confirm these migrations and policies are deployed.
- Existing migrations exclude SVG from the public `organization-assets` bucket, and updated client upload paths check file signatures. Confirm the bucket configuration is deployed and review/remove any historical SVG objects.
- Server-side malware quarantine is not proven.

## 11. Existing Audit Mechanisms

- `audit_logs` and a `write_audit_log` RPC exist.
- Webhook replay events are recorded.
- Security/session tracking exists.

Risk:

- Existing security remediation revokes direct client execution of the free-form audit RPC and grants it only to `service_role`. Confirm this migration is deployed and that trusted audit writers are limited appropriately.

## 12. Findings

### CRITICAL

- **Unauthenticated MTN MoMo webhook (REMEDIATED 2026-08-27 / confirmed 2026-09-01).** `supabase/functions/momo-webhook/index.ts` now requires HMAC validation and provider re-query before mutating payment or contractor payout state. Treat remaining MoMo risk as configuration of production secrets, not missing code.

### HIGH (historical — remediated in `2026082701_security_remediation.sql`)

- KYC review fields are admin-controlled; submitters can insert/read own rows only.
- Bank-feed connections are restricted to finance-capable organization roles.
- Client `write_audit_log` grant was revoked; audit writes are trusted-path only.

Remaining HIGH-adjacent items:

- **Credential rotation and complete secret-history verification remain external tasks.** A local `.env` exists, is ignored, and was not inspected; available local Git refs showed no tracked `.env` or `secrets/` paths.
- **Step-up / break-glass** exists. Organization-member property refunds now require transaction/action-bound AAL2 step-up; coverage for every high-risk payout, bank-account change, bulk operation, and break-glass path still needs verification.

### MEDIUM

- **Rate limiting:** `_shared/rate-limit.ts` fails closed with 503 when the RPC errors; confirm production functions are deployed.
- **Property media:** migrations make the bucket private and scope public reads to publicly listed media; confirm deployed state.
- **Organization SVG:** migrations restrict public organization assets to JPEG/PNG/WebP; updated logo upload and support attachment clients validate file signatures. Confirm deployed bucket configuration and review historical objects.
- **Payment reconciliation has distributed side effects.** Replay protection exists, but concurrent processing and partial failures need transaction/locking evidence.
- **AI document/provider data handling.** PII redaction (`src/lib/pii-redaction.ts`) and an org-level tool allowlist/kill switch now exist; prompt-injection tests and provider retention contracts remain open.
- **Cross-tenant security tests skip without fixtures.** `tenant-isolation.test.ts` activates when `VITE_SUPABASE_TEST_*` secrets are configured; live RLS tests have not been run in this review.

### LOW

- **Release security evidence is incomplete.** Signing, release approval, certificate rotation, and mobile production logging controls are not evidenced in the repository.
- **Backup restore evidence is incomplete.** Scripts and guidance exist, but a successful isolated restore test and measured RPO/RTO are not present.

## 13. Recommended Remediation

1. Establish credential exposure status and rotate any credentials that may have been exposed; verify all remote Git refs and CI logs.
2. Verify MTN MoMo callback authentication and provider re-query behavior against the provider contract and deployed function.
3. Replace broad KYC self-management with insert/read-own plus server/admin-controlled review updates.
4. Restrict bank-feed connections and sync to explicit finance/owner/manager permissions.
5. Move audit insertion behind trusted server-side routines with constrained event types and append-only controls.
6. Make rate-limit failures closed for abuse-sensitive endpoints, with a deliberate availability exception only when documented.
7. Verify deployment of the existing SVG restrictions and property-media visibility policies; review historical public objects.
8. Add tenant-isolation, webhook forgery/replay, privilege-escalation, storage, AI, and payment security tests.
9. Establish and test backups, recovery, incident response, retention, CI secret/dependency scanning, and release controls.
10. Arrange independent penetration testing before enterprise rollout.
11. Reconcile duplicate migration versions, apply only pending migrations to the confirmed project, and verify remote migration history.

## 14. Verification Status

Verified in repository:

- TypeScript/unit-test/CI baseline exists.
- PayAngels webhook signature and provider-status verification.
- Wallet ledger idempotency and immutability controls.
- Private sensitive storage buckets.
- Client does not contain a Supabase service-role key.
- Electron context isolation, no Node integration, and sandboxing.

Not verified from repository alone:

- Production Supabase policy state after migration deployment.
- Credential rotation or secret history cleanliness.
- Real tenant-isolation behavior against deployed RLS.
- Provider-specific MTN MoMo callback authenticity contract.
- Successful backup restoration, RPO/RTO, monitoring coverage, penetration test results, and legal/counsel sign-off.

## 15. Severity Meaning

- **CRITICAL:** exploitable path to unauthorized financial, identity, privilege, or tenant compromise; block live launch.
- **HIGH:** serious authorization, integrity, or sensitive-data weakness requiring remediation before production.
- **MEDIUM:** meaningful defense-in-depth or operational risk requiring scheduled remediation and verification.
- **LOW:** limited impact or evidence/documentation gap that should be addressed for mature operations.
