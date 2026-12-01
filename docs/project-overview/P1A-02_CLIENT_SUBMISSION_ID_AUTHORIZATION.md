# P1A-02 — clientSubmissionId Validation Authorization

**Project:** ResQ-Safe 360 Disaster Management System  
**Task:** P1A-02 — Report Submission ID Length Validation  
**Status:** APPROVED — LIMITED IMPLEMENTATION AUTHORIZATION  
**Authorization date:** 30 November 2026

## 1. G-04 API Contract Approval

**Decision: APPROVED**

The project owner approves:

- Maximum `clientSubmissionId` length: 191 Unicode code points.
- Exactly 191 code points: accepted.
- More than 191 code points: rejected.
- Error response: HTTP 400, `VALIDATION_ERROR`.
- Apply identical validation to:
  - `/api/reports`
  - `/api/incidents`
  - `/api/emergencies`
- Preserve the existing UUID fallback when `clientSubmissionId` is omitted.

Unicode counting must use code points, not UTF-16 code units or UTF-8 bytes.

The implementation must preserve the existing validation error envelope and field-level error behavior.

## 2. G-08 Task-Specific Implementation Authorization

**Decision: APPROVED**

The owner authorizes only this bounded implementation task.

### Exact permitted files

1. `backend/src/validators/incident.validator.ts`
2. `backend/tests/validation.test.ts`

No other files may be modified.

### Required tests

- 191 ASCII characters are accepted.
- 192 ASCII characters are rejected.
- 191 Unicode code points are accepted.
- 192 Unicode code points are rejected.
- Include supplementary Unicode characters, such as emoji, to distinguish code-point counting from JavaScript UTF-16 `.length`.
- Verify the omitted-ID UUID fallback.
- Verify all three report aliases reject over-limit IDs with HTTP 400 and `VALIDATION_ERROR`.
- Verify the error identifies the relevant field.
- Verify rejected requests do not invoke the incident service.
- Preserve existing parser-error tests and all existing validation regressions.

### Explicit exclusions

- No Prisma schema or migration changes.
- No database access.
- No Flutter changes.
- No dashboard changes.
- No batch-sync or replay behavior changes.
- No dependency installation or upgrades.
- No unrelated refactoring.
- No other P1A task implementation.

## 3. Approved Test Environment

**Decision: APPROVED**

Use the existing local backend Node.js and Supertest environment.

Run the existing narrow validation suite from `backend/`.

No MySQL connection, migration, seed, production access, shared database access, or external service calls are authorized.

## 4. Git Protection

- Inspect and record the current branch, commit, and Git status before editing.
- Preserve all existing staged, unstaged, and untracked work.
- Do not reset, clean, restore, stash, or overwrite existing work.
- Do not stage or commit.
- Modify only the two authorized implementation files.

## 5. Authorization Boundary

This approval covers only P1A-02 `clientSubmissionId` validation.

It does not authorize other P1A tasks or any additional files.

**G-04: APPROVED**  
**G-08: APPROVED — P1A-02 clientSubmissionId slice only**  
**Local test environment: APPROVED**  
**Final status: AUTHORIZED FOR LIMITED IMPLEMENTATION**