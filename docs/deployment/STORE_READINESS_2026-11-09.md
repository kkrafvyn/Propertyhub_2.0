# Store readiness — November 9, 2026

Release status: **not ready for submission**. This is a point-in-time check of this local checkout and read-only App Store Connect API results, not a certification of production services.

## Repository and local update

- Actual application repository: `Propertyhub_2.0` inside the outer workspace.
- `git fetch origin` and `git pull --ff-only origin main` completed. Already current at `73259bbb967bbecb0ff34f81d9ef00d4748c8802`; no incoming commits.
- Preserved 83 previously modified tracked files and existing untracked work. Local changes include native icons, store media, Electron code, iOS configuration and review scripts.
- Rebuilt `dist/` successfully from the current working tree. Its release manifest records the commit and `dirty: true`. This web build does not update native packages or store submissions.
- Recent committed changes include removal of fictional explorer inventory, safer listing details, print HTML hardening, and marketing/SEO updates. Store builds need their own provenance checks before claiming these changes are included.

## Apple submission records, checked live

- Workspace iOS 1.0: `PREPARE_FOR_SUBMISSION`; **no build selected**; eight iPhone screenshots.
- Workspace macOS 1.0: `REJECTED`; selected build **102**, processed `VALID`; four screenshots.
- Consumer iOS 1.0: `REJECTED`; selected build **2**, processed `VALID`; four iPhone and four iPad screenshots.
- Consumer macOS 1.0: `PREPARE_FOR_SUBMISSION`; **no build selected**; four screenshots.

Workspace has newer valid iOS uploads: 104 (November 6), 112 (November 5), 2 (November 3), 111 (November 2), and 1 (November 1). The queried recent uploads also include macOS build 103 (October 25). Consumer's only returned build is iOS build 2 (October 27). A valid uploaded binary is not an approved release. Do not pick a build merely by upload date: Workspace build 104 was uploaded after build 112. Match platform, source revision, signing and tested behavior first.

The saved Consumer review-response draft identifies Apple's Guideline 2.1 information request. It still calls for a physical-device recording covering launch, registration/login, main flows and account deletion; verification of consumer self-service account deletion and applicable reporting/blocking; verified external-service details; and a complete reply to Apple's questions. Existing short videos are supporting material only. Current source searches found admin account deletion, but did not establish a consumer self-service flow. The API check did not retrieve the current rejection messages, so the saved draft must be reconciled with Resolution Center before replying.

Review documentation also needs reconciliation: `APP_REVIEW_DEMO.md` recommends publishing fictional public listings, while the latest commit removes fictional explorer inventory. Do not run review provisioning scripts without resolving that inconsistency.

## Local validation

- Production web build: **passed**.
- TypeScript typecheck: **passed**. `git diff --check` also passed.
- Unit tests: **failed** — 195 files passed, two failed; 763 tests passed, two failed, one skipped.
  - Lease schedule test expects PayAngels, but `paymentRail` returns `GHS`.
  - Admin marketing draft/preview/publish test cannot find the expected hero heading.
  - Test output also contains requests to `test.supabase.co` and a cross-origin webhook error; these are test output, not evidence of production outages.
- Dependency audit: **zero high/critical vulnerabilities**, seven moderate findings. This does not substitute for SAST, secret scanning or the full security gate.
- Production readiness gate: **failed**, score 75 against target 90, with ten blocking warnings. Local configuration/evidence is missing for PayAngel credentials, verified API contract, payout endpoint, live certification and client enablement; Resend; incident alerts; offsite backups; in-house AI KYC; and legal launch sign-off. Missing local configuration does not establish that deployed secrets are absent. Verify deployment state and evidence rather than setting certification flags to bypass the gate.
- Standard Apple asset validator could not run because `ffprobe` is absent from PATH. Alternate checks using Sharp and the bundled FFmpeg verified both upload folders: opaque 1024×1024 icons, six 1290×2796 JPEG screenshots each, and H.264 886×1920 previews at 30 fps. Consumer preview is 30 seconds (~6.9 MB), Workspace 27.57 seconds (~10 MB). Content accuracy and physical-device evidence remain separate checks.
- Xcode 26.3 is installed at `/Applications/Xcode_26.3.app`, but the default developer path points to CommandLineTools. Native builds should explicitly set `DEVELOPER_DIR=/Applications/Xcode_26.3.app/Contents/Developer`. Apple currently requires Xcode 26+ and iOS/iPadOS 26+ SDK for these uploads: https://developer.apple.com/news/upcoming-requirements/?id=04282026a
- Android configuration targets API 36. Signed AABs, native runtime compatibility, current Play tracks, Data safety, content rating and listing completion were not verified. Current target-level policy: https://support.google.com/googleplay/android-developer/answer/11926878?hl=en
- GitHub CLI is installed but unauthenticated. Current Actions results and repository secret presence could not be checked with it.

## Work required before pushing a store release

1. Resolve the two failing tests and complete required security scans, CI and native-device checks.
2. Reconcile local release changes with Git and verify the production integration/legal evidence.
3. Read both current rejection messages, complete the requested evidence, and verify account deletion and applicable abuse controls in the actual submitted build.
4. Build signed packages from an identified revision using versions/build numbers above the existing platform values. Defaults are unsafe to reuse: local iOS projects still contain build numbers 1/2; Android defaults to versionCode 1; Mac packaging defaults to build 1.
5. Upload or select the verified builds, finish privacy/listing/reviewer details, then submit through the relevant store. The documented Apple workflow covers Workspace; verify the separate Consumer release path.

No store submission, reviewer message, production configuration change, or Git push was performed during this check.
