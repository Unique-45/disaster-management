# P1A-02 Parser Error Handling — Owner Authorization Record

**Project:** ResQ-Safe 360 Disaster Management System  
**Task:** P1A-02 — Express Parser Error Handling (First Bounded Slice)  
**Authorization date:** 30 November 2026  
**Status:** APPROVED — LIMITED IMPLEMENTATION AUTHORIZATION

## 1. G-04 — API Contract Approval

**Decision: APPROVED**

The project owner formally approves the following API error contract:

| Condition | HTTP Status | Error Code |
|---|---:|---|
| Malformed JSON request body | 400 | `BAD_REQUEST` |
| Oversized JSON request body | 413 | `PAYLOAD_TOO_LARGE` |
| Invalid request fields | 400 | `VALIDATION_ERROR` |

Additional requirements:
- Preserve the existing standard error response envelope.
- Preserve request ID consistency between response header and body.
- Do not expose request bodies, parser internals, stack traces, or sensitive details.
- Preserve existing typed application error handling.
- Preserve generic 500 error handling.
- Do not change successful API responses.

**Owner decision:** APPROVED  
**Approval basis:** Explicit project-owner approval in the project conversation, 30 November 2026.

## 2. G-08 — Task-Specific Implementation Authorization

**Decision: APPROVED**

The project owner authorizes implementation of P1A-02 first slice only.

### Exact permitted implementation files

1. `backend/src/middleware/errorHandler.ts`
2. `backend/tests/validation.test.ts`

No other source, test, configuration, database, or documentation files may be modified as part of implementation.

### Required test coverage

- Malformed JSON returns HTTP 400 and `BAD_REQUEST`.
- Oversized JSON returns HTTP 413 and `PAYLOAD_TOO_LARGE`.
- Invalid fields continue returning HTTP 400 and `VALIDATION_ERROR`.
- Test all three endpoint aliases:
  - `/api/reports`
  - `/api/incidents`
  - `/api/emergencies`
- Verify the standard response envelope.
- Verify request ID header/body consistency.
- Verify parser internals and sensitive request data are not exposed.
- Verify malformed and oversized requests do not invoke the incident service.
- Retain regression coverage for existing validation and generic 500 handling.

### Explicit exclusions

This authorization does not permit:
- Authentication or authorization changes.
- Prisma schema, migration, or database changes.
- Flutter/mobile application changes.
- Admin or Rescue Team Dashboard changes.
- Routing, AI/ML, reinforcement learning, or offline communication changes.
- Changes to other P1A tasks.
- SRS or architecture document changes.
- Refactoring unrelated code.

**Owner decision:** APPROVED  
**Authorized task:** P1A-02 first slice only  
**Authorized files:** Exactly the two files listed above.

## 3. Local Test Environment Approval

**Decision: APPROVED**

The project owner approves the following local testing scope:

- Use the existing local backend Node.js test runner and relevant Supertest tests.
- Use existing repository test configuration and fixtures.
- No production or shared database access.
- No database migrations or deployment.
- No external service calls.
- No dependency installation unless separately authorized.
- No staging or committing changes.
- Broader backend tests may run only when safe within the existing local test setup.

**Approved environment:** Existing local backend test environment  
**Owner decision:** APPROVED

## 4. Git and Change Protection

Before implementation:
- Inspect and record current branch, commit, and Git status.
- Preserve all pre-existing modified, staged, and untracked files.
- Do not reset, clean, restore, stash, or overwrite existing work.
- Do not stage or commit changes.
- Do not modify files outside the two-file implementation allowlist.

If a required change cannot be completed within the authorized scope, stop and report the blocker.

## 5. Authorization Boundary

This authorization permits only P1A-02 first-slice implementation and its approved local testing.

It does not automatically authorize:
- P1A-03, P1A-04, or P1A-05.
- Any additional files.
- Any change to the approved API contract.
- Any production or shared environment operation.

**G-04: APPROVED**  
**G-08: APPROVED — P1A-02 FIRST SLICE ONLY**  
**Local test environment: APPROVED**  
**Final authorization status: AUTHORIZED FOR LIMITED IMPLEMENTATION**