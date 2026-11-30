# Deployment Guide — Decision-Pending Placeholder

**Disposition:** Documented placeholder. No production or integrated deployment procedure can be verified from the current documentation checkout. This page does not authorize deployment or describe a running service. The proposed [master SRS](../project-overview/SRS.md) phases 8 and OD-17 govern topology, targets and release approval.

## Source-snapshot components

Separate audited branches contain a Flutter/Dart client, Express/TypeScript backend with Prisma/MySQL schema, Next.js/React dashboard and FastAPI/A* routing service. Their presence does not establish an integrated build, applied migration, configured provider, reachable database, TLS boundary or production hosting. Bluetooth is mock-only in inspected mobile source.

## Procedure to complete after decisions

1. Record approved environment, owner, host/network topology, supported clients and enabled capabilities.
2. Document required configuration *names* and secret custody without publishing values or credentials.
3. Record build revisions, dependency locks, migration/backfill/rollback sequence and synthetic-data rehearsal.
4. Define health, logs/metrics, correlation IDs, alerting, backup, restore, recovery targets and incident response under OD-17.
5. Specify smoke, integration, security, privacy, device and user-acceptance checks with links to actual [test execution records](../testing/TEST_REPORT.md).
6. Record rollback trigger, procedure, data impact and accountable operator.
7. Publish the approved capability limits; never imply official emergency readiness without owner acceptance.

**Open decisions:** OD-02/03/04/05/07/08/14/15/16/17, as applicable to enabled scope. No command, URL, environment value or service-level claim is supplied until verified.
