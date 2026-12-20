# OppScout worktree review — 17 December 2026

## Executive assessment

The workspace contains a substantial, security-focused change set: 30 tracked files are modified and 16 files are untracked. The work appears internally coherent and has strong local verification, but it is not yet release-ready from an evidence perspective.

**Bottom line:** review and merge only after the existing Zod advisory is dispositioned, the RLS/database checks are run against the intended environment, and the team confirms the workflow/dependency changes in a review environment.

## Change inventory

- 30 tracked files modified, including application routes, authentication, validation, rate limiting, push delivery, document access, USSD, scraping/discovery, workflow definitions, dependencies, and tests.
- 16 untracked files, including:
  - the security regression workflow;
  - security and RLS helper modules;
  - HTTP, redirect, origin, and push transport helpers;
  - 8 security/unit test files;
  - an existing security-hardening audit report.
- No staged changes are present.
- The starting commit is `5d53700` and the branch is `main`.

## Strengths

1. **Broad, consistent security remediation.** The changes cover a sensible set of boundaries: origin checks, authenticated quotas, bounded JSON and streaming bodies, redirect validation, private document access, USSD PIN handling, push endpoint/transport safety, and database exposure checks.
2. **Fail-closed behavior.** Redis rate-limit responses and malformed USSD/PIN or document data are handled conservatively rather than permissively.
3. **Good regression coverage.** The suite includes targeted cases for mixed push DNS answers, truncated PNG signatures, foreign-origin mutations, invalid rate counters, private document ownership, malformed callback redirects, and oversized request structures.
4. **CI intent is improved.** The new security workflow is credential-light, runs on pull requests and `main`, pins known action commits, and disables checkout credential persistence. Secret-bearing worker environment variables are also scoped more closely to their worker steps.
5. **Local verification is clean.**
   - 67 test files passed.
   - 395 tests passed.
   - TypeScript typecheck passed.
   - Production build passed.
   - Targeted security-file lint passed.
   - `git diff --check` passed.

## Critical risks and unresolved work

### 1. One high-severity production dependency advisory remains

`npm audit --omit=dev --audit-level=high` reports Zod below `4.6.6` as vulnerable to memory exhaustion in oversized constrained collections.

The patch adds pre-validation byte and node budgets, but this does not remove the advisory and should not be presented as a dependency upgrade. Zod 4 is available as a breaking upgrade, while Zod 3.25.76 is deliberately retained in the current package manifest.

**Decision required:** either migrate Zod 4 and verify validation behavior/messages, or document an explicit temporary risk acceptance tied to the pre-validation mitigations.

### 2. Hosted database controls are not yet evidenced

The RLS verifier is a sound read-only framework, but it has not been run against the real hosted Supabase database in this workspace evidence. It also cannot certify auth configuration, private bucket settings, grants, actual policies, or live provider behavior.

**Required before release:** run `npm run check:rls` with the intended environment and review the exact output, plus verify Supabase storage and auth settings in the deployed project.

### 3. The work is not yet a cleanly reviewable commit

No changes are staged, and the patch mixes:
- framework/dependency upgrades;
- 30 tracked application/workflow modifications;
- 16 untracked source/test/audit files;
- a 994-line lockfile change;
- a Next.js generated declaration update.

This is too large for one informal review. Split it into coherent commits or pull requests: framework/dependency updates, request/authentication hardening, push transport hardening, database verifier/CI, and tests/documentation.

### 4. Dependency and CI validation are partially complete

Full dependency audit reports 8 vulnerabilities:
- 1 high-severity Zod advisory;
- 7 moderate advisories in the TypeScript ESLint/minimatch toolchain.

The moderate findings are development-toolchain findings, but they still deserve a tracked follow-up rather than being treated as irrelevant.

The new security workflow runs tests and targeted lint/typecheck, but it does not run the production build, live RLS check, or full-repository lint. This is appropriate for a focused CI gate, but it is not the same as a complete release verification.

### 5. Push delivery has no deployed integration evidence

The push implementation checks endpoint shape and DNS answers and avoids redirects, but live provider delivery, DNS behavior, TLS configuration, and provider status handling remain unproven.

Before enabling the feature broadly:
- test real HTTPS subscriptions in a controlled environment;
- verify VAPID configuration and provider response semantics;
- monitor 404/410 cleanup and repeated delivery failures;
- confirm timeout and response-size limits under real provider latency.

### 6. Existing audit documentation may overstate coverage

The existing `2026-12-17-security-hardening.md` is useful evidence, but it explicitly distinguishes local validation from hosted/live verification. It should not be read as a certification of Supabase RLS, production traffic, DNS, provider delivery, or deployed response headers.

The report's final test/build evidence is reproducible in this workspace, but hosted acceptance and live credential checks remain separate work.

## Medium-priority observations

- The full-repository lint status was not established; only the security-sensitive changed files received targeted lint validation. Existing repository-wide lint findings may still block `npm run verify`.
- The package lock is materially large (545 insertions and 449 deletions). Review the lockfile's package graph and ensure no unrelated dependency drift was introduced.
- Several route and library files change one to a few lines each. Confirm every route that mutates state receives the intended origin guard and that no route bypasses it.
- The RLS script's failure mode intentionally hides raw database diagnostics. This is suitable for CI, but operators need a controlled runbook for diagnosing connectivity and permission failures.
- Test mode bypasses application rate limits for non-public clients. This is a test isolation mechanism, not a production control; production environment variables must be verified separately.

## Recommended merge sequence

1. Split and review the change set commit-by-commit.
2. Resolve Zod by migration or formal risk acceptance.
3. Run the live RLS check and capture sanitized evidence.
4. Run the production build and full verification in the target review environment.
5. Complete a live push-subscription smoke test.
6. Merge the security workflow only after the action pins and `npm ci --ignore-scripts` behavior are accepted by the team.
7. Add a short release checklist for hosted Supabase, auth, TLS, provider delivery, and Redis configuration.

## Verification summary

| Check | Result |
|---|---|
| Git patch whitespace | Passed |
| TypeScript typecheck | Passed |
| Targeted security lint | Passed |
| Unit tests | 395 passed / 67 files |
| Production build | Passed |
| Production dependency audit | 1 high, Zod |
| Full dependency audit | 8 findings: 1 high, 7 moderate |
| Hosted RLS/database verification | Not run |
| Live push/provider verification | Not run |
