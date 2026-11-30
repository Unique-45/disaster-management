# Security and Privacy — Disaster Management System

**Documentation role (30 November 2026):** Preserved normative checklist and privacy principles. [Security Documentation](technical/SECURITY.md) owns dated source findings; [master SRS](project-overview/SRS.md) §§4, 13 and 22 owns proposed controls and open decisions. A checklist item is not evidence of implementation or approval.

**Status:** Initial checklist. Review before handling real personal or location data.

## Principles
- Collect only necessary data.
- Explain location permissions and use.
- Do not share current or last-known location unnecessarily.
- Use backend authentication and role-based access for protected operations.
- Validate all client and Bluetooth inputs.
- Use HTTPS in deployed environments.
- Keep secrets out of GitHub.
- Do not log credentials, tokens, or unnecessary precise location data.
- Treat citizen and Bluetooth reports as unverified until assessed.
- Label offline, stale and unconfirmed states clearly.

## Access control
The team must define roles and permissions before protected endpoints are released. Possible roles to evaluate: citizen, responder/team member, operator, administrator. Define who may see precise locations/photos, verify reports, change statuses, assign teams and access audit history.

Enforce permissions on the backend. Hiding a UI button is not security.

## Location and photos
Request location permission only when needed and explain why. Distinguish current from last-known location; store capture time/source. Restrict precise location history and private photos. Minimize metadata and define retention/deletion rules before production.

## API security
- Validate types, lengths, enums and coordinate ranges.
- Enforce authentication, authorization and appropriate rate limits.
- Prevent duplicates with stable IDs/idempotency.
- Do not allow mass assignment of server-owned verification/resolution fields.
- Use safe database query patterns.
- Return controlled errors without stack traces/secrets.
- Use request IDs for diagnosis without logging unnecessary personal data.

## Bluetooth security
Treat incoming messages as untrusted. Validate size, schema, version and expiry; deduplicate IDs; limit storage, retries and relay. Never transmit backend secrets or execute commands received over Bluetooth. Define message integrity/authenticity controls before relying on messages operationally.

## Offline device risks
Devices can be lost or shared. Store only necessary local data; use platform secure storage for secrets; do not store tokens in plaintext; define sign-out and local-data behaviour; never commit real user data.

## External services
Keep API keys on the backend, not in mobile code or public dashboard bundles. Check terms, rate limits and freshness. Preserve source/retrieval timestamps and handle outages.

## Audit and incident response
For important changes, record actor, time, previous/new status and reason where appropriate. Restrict audit access. Document handling for exposed credentials, unauthorized access, malicious reports, data correction/deletion, and compromised accounts/devices.

## Pre-demo checklist
- [ ] No credentials or real personal data in source control.
- [ ] Protected endpoints enforce server-side permissions.
- [ ] Invalid inputs are rejected.
- [ ] Precise location is restricted to authorized viewers.
- [ ] Bluetooth messages are validated and labelled unverified.
- [ ] Offline/stale data are clearly labelled.
- [ ] Photo access/size limits exist if uploads are implemented.
- [ ] Errors do not expose secrets.
- [ ] Demo accounts and sample data are clearly marked as test data.
