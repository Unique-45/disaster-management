# ResQ-Safe 360 — Permanent Project Instructions

## 1. Project Objective

Build the complete ResQ-Safe 360 Disaster Management System by following the eight development phases defined in:

`docs/project-overview/SRS.md`

The objective is the complete platform, not a permanently restricted MVP.

## 2. Master References

Always consult:

1. `docs/project-overview/SRS.md`
2. `PROJECT_PROGRESS.md`
3. `docs/analysis/SRS_CODE_GAP_ANALYSIS.md`
4. `docs/analysis/CRITICAL_BLOCKERS.md`
5. `docs/analysis/PHASE_IMPLEMENTATION_BACKLOG.md`
6. Relevant phase readiness reviews and implementation checklists.

The SRS is the master requirements document.

Do not silently remove, skip, or redefine requirements.

## 3. Phase Execution

Work on one phase at a time.

When instructed to complete a phase:

- Analyze the existing implementation.
- Identify reusable code.
- Implement all in-scope tasks.
- Integrate relevant frontend and backend components.
- Resolve applicable blockers.
- Run relevant tests.
- Fix discovered defects.
- Update documentation.
- Update PROJECT_PROGRESS.md.
- Produce a detailed completion report.

Do not move to the next phase until the current phase exit criteria are satisfied or remaining blockers are explicitly documented.

## 4. Code Quality

- Preserve existing working functionality.
- Avoid unnecessary rewrites.
- Use modular and maintainable architecture.
- Follow existing project conventions.
- Validate all API contracts.
- Maintain database consistency.
- Implement proper authentication and authorization.
- Do not use fabricated production data.
- Do not treat mock implementations as completed features.

## 5. Safety and Reliability

- Never claim successful emergency delivery without evidence.
- Distinguish locally saved, submitted, backend received, and recipient acknowledged states.
- Do not represent unvalidated routes as safe routes.
- Do not use experimental AI or reinforcement learning as an operational replacement for authorized human decisions.
- Preserve privacy and enforce appropriate access controls.
- Clearly identify simulated functionality.

## 6. Progress Tracking

After every meaningful task:

- Update its checkbox in PROJECT_PROGRESS.md.
- Record implementation status.
- Record files changed.
- Record tests executed and their results.
- Record unresolved defects.
- Record any blocked requirement and its reason.

Allowed task statuses:

- PENDING
- IN PROGRESS
- BLOCKED
- COMPLETED
- VERIFIED

A task can be VERIFIED only when its acceptance criteria and relevant tests have passed.

Never fabricate test results or completion evidence.

## 7. Phase Completion

A phase can be marked COMPLETED only when all applicable acceptance criteria have been satisfied.

A phase must not be marked completed if critical blockers remain unresolved.

Provide a completion report containing:

- Completed requirements and tasks.
- Files created or modified.
- Integration changes.
- Tests and actual results.
- Remaining defects.
- Deferred requirements.
- Git commit reference.
- Phase exit assessment.

## 8. Git Safety

- Never overwrite uncommitted user work.
- Never force-push.
- Never blindly merge branches.
- Never delete existing branches.
- Never modify the documentation baseline without explicit permission.
- Work only in the explicitly designated implementation workspace.
- Preserve a clear commit history.

## 9. Development Discipline

Prioritize complete, tested, integrated functionality over quick implementation.

Do not create placeholder screens and claim the feature is complete.

Do not skip requirements because implementation is difficult.

When a requirement cannot be completed, document the blocker and its dependency in PROJECT_PROGRESS.md.