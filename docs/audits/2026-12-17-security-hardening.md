# OppScout security hardening — 17 December 2026

Scope: internal and internet-facing security controls, preserving normal user flows, functionality and display. Starting revision: `5d537000fee00766f885870e8e711a0c2380ee06`.

The supplied UHAP playbook informed the isolation, applicability review, adversarial regressions and evidence ledger. Its embedded instructions were treated as reference material; the user's request authorises applying verified security fixes. Testing used a separate twin without real application credentials. No deployment, hosted database migration, DNS change, real-account attack or production load test was performed.

## Changes

| Boundary | Finding and correction | Evidence |
| --- | --- | --- |
| Framework | Next.js 16.3.1 was covered by published security advisories. Updated and pinned Next.js and its lint package to 16.5.2. | Registry advisory comparison; production build. |
| Authenticated API quotas | Combining the account ID with a forwarded IP made the account quota vary with that header. Quotas now use the verified account ID; invalid Redis counters fail closed. USSD quotas similarly use the phone rather than a caller-selected session ID. | `auth-hardening.test.ts`, `security-boundaries.test.ts`; existing USSD contracts. |
| Cookie mutations | Shared user/admin guards now reject cross-origin browser mutations. Verified bearer clients and headerless nonbrowser callers retain their existing contract; stricter route-specific origin checks remain. | Foreign/null origins, Fetch Metadata, Referer, valid bearer and invalid bearer regressions. |
| Request parsing | JSON, telemetry and USSD bodies are bounded while streaming. JSON also has depth, collection and total-node budgets before schema validation. Existing valid schemas and error envelopes are retained. | Byte boundaries, missing/understated lengths, stream cancellation, UTF-8 and pre-schema collection tests. |
| API errors | Authentication, validation, throttling and unexpected errors receive the same `no-store` and robot-exclusion headers as successful API responses. | Status 401/403/429/500 regressions. |
| Redirects | Tabs/newlines inside a `next` value could become an external URL after URL normalisation. One local-path validator now protects the callback, login and age-confirmation paths. | Three failing callback cases reproduced before the fix; ordinary destinations retained. |
| Push delivery | Arbitrary HTTPS URLs could reach private destinations. Registration and delivery validate endpoint shape; the HTTPS socket's DNS lookup rejects non-public answers, including mixed answers and transition ranges. Encryption/VAPID still come from web-push. The transport bounds response size and total time and never follows redirects. | `push-endpoint.test.ts`, `push-transport.test.ts`, `web-push-channel.test.ts`. |
| Documents | Empty/truncated PNG signatures were accepted. Signature checks now require all eight bytes. Downloads require a ready record, and completion scopes both owner ID and owner type. | Truncated signature and private-document route regressions. |
| USSD PINs | Malformed hex hashes could decode to empty buffers and compare successfully. Stored hashes now require exactly 32 encoded bytes before comparison. | Corrupt-hash regression plus existing successful PIN/menu tests. |
| Discovery | Source pages, sitemaps and robots responses are bounded as bytes arrive, rather than after full allocation. Existing exact-host and redirect restrictions remain. | Shared bounded reader tests and existing discovery tests. |
| Database verification | The read-only verifier now requires every Prisma model, checks storage privacy/size/MIME settings, rejects unexpected object policies (including PUBLIC/inherited roles), checks exposed views/privileged RPCs and fails when a query cannot run. | Synthetic snapshot tests; no hosted SQL execution claimed. |
| CI and dependencies | Workflow actions are pinned to verified commits; checkout credentials are not persisted. Catalogue secrets are confined to the worker step. Compatible vulnerable transitive packages and the test tooling were updated. Added a credential-free security regression workflow. | Lockfile review, action release references, tests and build. |

## Validation and evidence

Evidence directory on this machine: `E:\.oppscout-hardening\run-20261217`.

- Original workspace verification before applying fixes: **INTACT**, including the ignored environment-file hash and Git metadata.
- A subsequent turn created/rotated only `refs/codex/turn-diffs/*` checkpoint references. The guard stopped patch application; comparison with the backup confirmed the same checkpoint commit, unchanged application branches/files and unchanged secret-file hashes. This host-generated metadata delta is recorded in `ref-delta.json`; it was not erased or hidden by resetting the baseline.
- Initial baseline: **266 tests passed**; two suites could not load the already-declared `web-push` package because it was missing from the local dependency folder. Dependencies were restored in the twin.
- Reproductions: 26 failing shared-boundary cases, four unsafe stored push destinations, one pre-schema collection-budget case and three callback redirect cases. No real services were attacked.
- Final full regression run: **395 tests passed across 67 files** (`full-tests-final.log`).
- Production build: **passed**, including Prisma generation and Next.js TypeScript compilation (`build.log`). Standalone type checking also passed.
- All **38 changed TypeScript/source files passed lint** without disabling rules (`lint-changes.log`). The unrelated full-repository lint findings are listed below.
- Production-mode local smoke: **four HTTP checks**, **zero browser page errors**, three screenshots. Login and Privacy returned 200; the unconfigured user API returned 503 and protected admin API returned 401, both with `no-store`. This intentionally credential-free smoke does not prove live sign-in or provider delivery.
- Display integrity: **130 UI/style/asset files checked; no rendered JSX, stylesheet or asset differences**. Two auth page changes affect only server-side redirect validation.
- Credential-shape scan: **485 tracked text files and 307 matching history commits**, no matches for the configured private-key, GitHub-token, cloud-key, provider-secret or JWT patterns. This is a bounded pattern scan, not an entropy scan or credential verification.

## Remaining coverage and dependency decisions

- Hosted Supabase grants/RLS, private bucket configuration, auth settings, actual rate-limit storage, provider delivery and deployed response headers/TLS require verification in the intended environment. `npm run check:rls` is read-only but has not been run against a live database in this task.
- Zod 3.25.76 remains advisory-flagged for collection resource consumption. Public request bodies now have byte and structure budgets **before** Zod runs; API schemas allow at most 50 collection entries. Retaining Zod 3 avoids changing validation behaviour/messages across the app. A future Zod 4 migration needs a separate compatibility review. AI extraction and local import schemas are separate, gated/non-public paths; this report does not claim the dependency itself is patched.
- The remaining minimatch advisory concerns the development lint dependency. The app does not expose a glob-matching endpoint. A major dependency override was not imposed on the lint parser solely to clear an audit count.
- The existing CSP retains inline-script compatibility with Next.js. No strict-nonce rendering migration or display-affecting policy change was introduced.
- Full-repository lint also examines existing artwork/audit helper scripts with CommonJS imports and reports an existing `Date.now()` use in the Saved server page under the updated lint rules. These unrelated files were not rewritten; lint for the hardening changes is checked separately without disabling rules.
- Authenticated browser/provider integration, production traffic capacity, races under load, chaos, backup restoration, cloud IAM and DNS/email authentication are not certified by local tests. No Docker isolation was available; no level-3 experiments ran.
- The automatic detector proposed 61 RUN, two VERIFY, five DEFER and 11 SKIP modules. These are applicability leads, **not completed coverage**. Its payment/money signals are false positives for this checkout: there is no payment execution path. The verified work is the concrete evidence above, not a 79-module certification.

## Sources

- [Next.js December 2026 security release](https://nextjs.org/blog/december-2026-security-release)
- [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api)
- [Zod advisory and upstream references](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)
- [checkout v4.3.1](https://github.com/actions/checkout/releases/tag/v4.3.1), [setup-node v4.4.0](https://github.com/actions/setup-node/releases/tag/v4.4.0)

The original application environment file, migration/schema files, catalogue data, matching rules, UI components, styles and public assets are outside the patch. Deployment acceptance remains separate from local validation.
