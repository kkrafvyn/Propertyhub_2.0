# App Review demo workspace

Run `node scripts/apple/provision-review-workspace.mjs` from the repository root to provision or restore the isolated review fixture using the configured Supabase project. The script never resets an existing password or changes unrelated organizations.

- Workspace: **BaytMiftah Review Demo** (`app-review-demo`).
- Reviewer login: `ws@baytmiftah.com`.
- Generated password and fixture identifiers: `secrets/app-review/workspace.json` (gitignored, mode 0600). Never commit or include that file in public assets.
- Reviewer role: agent, scoped to the review organization; no platform administration or finance/team privileges.
- Data: three fictional properties, three private draft listings with existing illustrative project photography, four imported sample leads, and three sample enquiry cases used by the main pipeline.
- All properties explicitly say they are fictional and unavailable for transactions. No payments, KYC approvals, or legal acceptances are fabricated.
- The script verifies sign-in, organization membership, and private draft status. Anonymous access to the sample listings was also checked during release preparation.

For App Review, use the saved credentials, then open the review workspace. Explore **Properties & Listings**, **CRM / Sales → Leads**, and the workspace overview. No payment is needed to inspect the samples. Privileged operational roles continue to require MFA.

The four 1280 × 800 JPEG screenshots under `marketing/apple/workspace/screenshots/` are direct captures of the app's desktop UI, rendered locally with the same desktop build configuration and live private review fixture. They contain no real customer data and were not composited or resized. They show the portfolio, pipeline, workstation overview, and sign-in screen. App Store Connect received them on October 25, 2026.

Mac build 103 includes deferred Supabase auth follow-up work, access to the protected account security screen for MFA completion, the approved logo, and a logo size that fits the desktop header. Uploading/processing a build does not submit it for review or publish the app.

## Consumer reviewer account

Run `node scripts/apple/provision-review-consumer.mjs` to create or verify the isolated consumer reviewer login. Credentials are stored only in `secrets/app-review/consumer.json` (gitignored, mode 0600). The account has no organization membership, payment methods, completed transactions, or private customer data. Sign-in was verified through both Supabase and the consumer UI. Ghana / Accra and the Resident onboarding choice were completed without accepting the policy update banner.

Run `node scripts/apple/provision-review-consumer.mjs` before a consumer iOS resubmission to verify the saved reviewer login. The script does not create, verify, or publish fictional marketplace inventory. Use real published listings for customer flows; isolate any illustrative sample data from the public catalog.

**Scope:** consumer on iPhone and iPad only. Leave the consumer macOS version unsubmitted.

**Screenshots:** use direct captures of the current native simulator app. Store preview videos are optional. Brag renders may be supporting marketing material, but they must accurately represent the app and must not be presented as physical-device evidence.

**App Review evidence:** Apple's live Consumer rejection (October 28, 2026) and Workspace macOS rejection (November 1, 2026) both request a recording captured on a physical device running the latest OS. It must start with launch, cover the normal flow, and include registration/login/account deletion, applicable UGC reporting/blocking, and paid features if offered. Simulator captures and screenshots do not fulfill that specific request.

Complete all six requested answers in both the Resolution Center reply and App Review Notes: purpose/audience, access instructions, active external services, regional behavior, and applicable rights/regulatory evidence in addition to the physical-device recording. Verify only claims actually demonstrated by the submitted build. Do not send the earlier draft as a completed response.

**Current tooling:** Xcode 26.3 is installed. Set `DEVELOPER_DIR=/Applications/Xcode_26.3.app/Contents/Developer` for local native builds. On November 9, Consumer iOS build 2 and Workspace macOS build 102 were still selected in rejected submissions; newer Workspace builds are uploaded but require provenance and testing before selection. See `STORE_READINESS_2026-11-09.md` for the release check.

## Logo restoration

At the owner's request, the app now uses the older centered dot-and-arc logo and original wordmark from before the uploaded-photo branding change. Native icons and the export generator have been restored to that mark. Existing uploaded builds and screenshots retain their previous artwork until replaced; no App Store update is implied by this source change.

The owner subsequently requested the arc shape from the supplied picture: the mark now uses a broad, tapered filled curve while retaining the older centered dot and wordmark. App, splash, web, and generated native icon sources use this arc.

### Consumer catalogue in a local demonstration build

Set `VITE_MOBILE_APP=consumer` and `VITE_CONSUMER_SAMPLE_CATALOG=true` for a local device build to show twelve fictional, read-only listings on the normal Consumer Home, Explore, and property detail screens. Rent, Buy, Lease, and Short Stay each have three examples. The normal search filtering, sorting, and pagination operate on these rows. Images are bundled illustrative marketing images; no sample listings are inserted into Supabase, and they are never saved to the live catalogue cache. The screens identify the local sample preview.

Leave `VITE_CONSUMER_SAMPLE_CATALOG` unset or false for store/distribution builds and live inventory. The flag only selects read data; it does not authenticate an account or demonstrate real registration, payments, messaging, verification, or account deletion. It is not evidence that those App Review requirements have passed.

Set `VITE_CONSUMER_DEMO_ENTRY=true` together with the local sample catalogue flag to launch a local Consumer recording build at sign-in with `demo@baytmiftah.com` filled in. Any password opens the isolated preview; ordinary accounts still authenticate. Leave both flags off for a normal release. The Consumer preview now includes the shared listing cards/filter panel, local saved homes/enquiries/comparison, map browsing, and sample More workflows for messages, viewings, leases, maintenance, documents, payments, verification, trips/reservations, offers, wallet/history, notifications, purchase planning, insurance/services enquiries, prepared assistant examples, and account controls. This feature coverage is not verification of the corresponding production services.
