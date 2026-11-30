# Status Lifecycle — Disaster Management System

**Document status:** Initial proposed rules  
**Audience:** All five project members  
**Purpose:** Define consistent status values and transitions across the mobile app, backend, Bluetooth communication, routing and dashboard.

> The status values below are the proposed initial contract. The team must agree on them before implementation. Keep synchronization, incident progress, verification, message delivery and assistance statuses separate.

## Status authority and reconciliation — 30 November 2026

This document owns cross-domain *proposed* state semantics. The [master SRS](project-overview/SRS.md) §12 defines proposed canonical evidence rules; [API Documentation](technical/API_DOCUMENTATION.md) and the audited Prisma schema describe current source enums. Neither proposal is an approved API enum change. OD-15 must approve actor/transition mapping, and OD-02/03/05 affect permissions, location and nearby receipts.

| Domain | Inspected source or earlier proposal | SRS target meaning and approval boundary |
|---|---|---|
| Client sync | LOCAL_ONLY, PENDING_SYNC, SYNC_IN_PROGRESS, SYNCED, SYNC_FAILED are earlier proposal labels; audited mobile model uses its own local sync values. | Local save/queue/attempt/backend-ack are client evidence. Backend acknowledgement requires an actual central response; no peer receipt promotes sync success. Exact wire labels pending OD-15. |
| Incident | Prisma IncidentStatus has RECEIVED, UNDER_REVIEW, VERIFIED, ASSIGNED, IN_PROGRESS, RESOLVED, REJECTED, DUPLICATE. | Backend owns central incident state. The incident enum value VERIFIED must not be treated as equivalent to independent VerificationStatus without an approved invariant and evidence rule. |
| Verification | Prisma VerificationStatus has UNVERIFIED, VERIFIED, REJECTED, NEEDS_MORE_INFORMATION, UNKNOWN. | SRS §12 proposes a broader review/appeal path. No automatic mapping to proposed PENDING, APPROVED, UNABLE_TO_VERIFY or APPEALED states is approved. |
| Assignment | Prisma RescueAssignmentStatus has UNASSIGNED, ASSIGNED, ACKNOWLEDGED, EN_ROUTE, ON_SCENE, COMPLETED, CANCELLED, UNABLE_TO_RESPOND. | Assignment, dispatch, responder acknowledgement, completion claim and independently verified outcome remain separate facts. A source COMPLETED value alone does not prove verified rescue. |
| Assistance | Prisma AssistanceOfferStatus has OFFERED, ACCEPTED, DECLINED, CANCELLED, IN_PROGRESS, COMPLETED, EXPIRED. | Offer/accepted/claimed completion does not independently verify assistance or credit points. New verification and appeal transitions are proposed. |
| Bluetooth/nearby | Current gateway is mock/simulated; the delivery labels below are proposals. | Peer/gateway/backend/recipient/official acceptance receipts require distinct channel-specific evidence. Mock isSent is never real receipt. |
| Notification/SOS/reward | No complete source state machine or ledger was established in inspected snapshots. | SRS §12 proposes separate notification, SOS, points, penalty and appeal histories; paths, actors, timeouts and enums pending OD-06/11/12/15. |

The older transition diagrams below remain **candidate examples**, not authoritative code behavior. A state change needs actor, prior/next state, reason, evidence, time and correlation ID under the proposed SRS. A failed or unknown downstream step must not advance an upstream state. Approved mapping must be recorded here and propagated to API, schema, UI and test documents before consumers rely on it.

## 1. Why Do We Need Different Status Types?

The system handles several independent questions:

1. **Synchronization:** Has the report reached the backend?
2. **Incident status:** What is happening with the reported incident?
3. **Verification:** Has the report been checked for reliability?
4. **Message delivery:** Was the message sent, received or relayed?
5. **Assistance:** What happened to an offer of help?
6. **Rescue assignment:** Has a team been assigned, and what is its progress?
7. **Data freshness:** Is the information current, stale or expired?

Do not put all these values into one generic `status` field. Use separate fields or records with clear names and meanings.

## 2. Local Synchronization Status

Synchronization status is maintained by the client. It does not represent the server's incident status.

| Status | Meaning |
|---|---|
| `LOCAL_ONLY` | The record exists on the device but has not been queued for upload |
| `PENDING_SYNC` | The record is waiting to be sent to the backend |
| `SYNC_IN_PROGRESS` | An upload attempt is in progress |
| `SYNCED` | The backend acknowledged that the record was stored or already existed |
| `SYNC_FAILED` | The latest attempt failed; a retry may be possible |

### Proposed transitions

```text
LOCAL_ONLY
    |
    v
PENDING_SYNC
    |
    v
SYNC_IN_PROGRESS
    |              \
    v               v
SYNCED          SYNC_FAILED
                    |
                    v
               PENDING_SYNC
```

### Rules

- Do not mark a record `SYNCED` just because an HTTP request started.
- A timeout does not prove the server failed to store the report.
- Retry using the same stable report ID.
- The backend must handle duplicate submissions safely.
- A report can be synchronized while its incident is still unverified or unresolved.
- Keep local synchronization status separate from server-managed incident status.

## 3. Incident Status

Incident status describes the operational handling of a report after the server receives it.

| Status | Meaning |
|---|---|
| `RECEIVED` | The backend has stored the report |
| `UNDER_REVIEW` | An authorized operator is assessing the report |
| `VERIFIED` | The report has met the project's verification criteria |
| `ASSIGNED` | A responder or rescue team has been assigned |
| `IN_PROGRESS` | Authorized response activity is underway |
| `RESOLVED` | An authorized person has recorded that the incident is resolved |
| `REJECTED` | An authorized review determined that the report should not proceed |
| `DUPLICATE` | The report duplicates another report, with a reference to the primary report where possible |

### Proposed normal flow

```text
RECEIVED
    |
    v
UNDER_REVIEW
    |
    +---------> REJECTED
    |
    v
VERIFIED
    |
    v
ASSIGNED
    |
    v
IN_PROGRESS
    |
    v
RESOLVED
```

This is a simplified example. Not every incident must follow exactly this path. For example, an incident might be resolved without a rescue-team assignment.

### Rules

- The backend validates every status transition.
- Only authorized roles may change operational status.
- Record who changed the status, when and the reason where appropriate.
- A report must not be considered verified just because it was received.
- `RESOLVED` means an authorized person recorded the resolution; it is not independent proof beyond the available evidence.
- A duplicate should retain a link to the primary report when possible.
- The team must decide whether reopening a resolved incident is supported.

## 4. Verification Status

Verification is separate from operational incident progress.

| Status | Meaning |
|---|---|
| `UNVERIFIED` | No verification decision has been made |
| `VERIFIED` | The report met the defined verification criteria |
| `REJECTED` | The report failed the verification process |
| `NEEDS_MORE_INFORMATION` | Additional information is required |
| `UNKNOWN` | Verification state is unavailable or not yet synchronized |

### Rules

- Receiving a Bluetooth message does not verify the report.
- Preserve information about the source of each report.
- A stale report must not be silently presented as current.
- Define who may verify reports and what evidence or procedure is required.
- Preserve verification history when a decision changes.

The team may simplify the workflow, but the meaning of each stored field must remain unambiguous.

## 5. Bluetooth Message Delivery Status

Message delivery status describes the transmission of a particular message, not the progress of the incident.

| Status | Meaning |
|---|---|
| `CREATED` | The message was created on the sender's device |
| `QUEUED` | The message is waiting to be transmitted |
| `SENT` | The sender's transport layer reports that it transmitted the message |
| `RECEIVED_BY_DEVICE` | A compatible receiving device acknowledged receipt |
| `RELAYED` | A device forwarded the message according to the protocol |
| `SYNCED_TO_SERVER` | The backend acknowledged that the eligible message or report was stored |
| `DELIVERY_FAILED` | A transmission attempt failed or timed out |
| `EXPIRED` | The message is no longer eligible for delivery or relay under the expiry policy |

### Rules

- `SENT` does not mean `RECEIVED_BY_DEVICE`.
- `RECEIVED_BY_DEVICE` does not mean `SYNCED_TO_SERVER`.
- `SYNCED_TO_SERVER` does not mean the incident is verified or rescue is underway.
- Retries must preserve the message ID.
- Receiving devices should detect duplicates using the message ID.
- Expired messages must not be relayed as current emergencies.
- Define acknowledgements, retry limits and expiry rules in `BLUETOOTH_PROTOCOL.md`.

## 6. Assistance Offer Status

An assistance offer is not the same as a rescue assignment or a completed rescue.

| Status | Meaning |
|---|---|
| `OFFERED` | A person has offered help |
| `ACCEPTED` | An authorized recipient or coordinator accepted the offer |
| `DECLINED` | The offer was declined |
| `CANCELLED` | The offer was withdrawn or cancelled |
| `IN_PROGRESS` | The agreed assistance activity has begun |
| `COMPLETED` | An authorized participant marked the assistance activity completed |
| `EXPIRED` | The offer is no longer active |

### Rules

- An offer does not guarantee that help will arrive.
- Never display `OFFERED` as an accepted rescue.
- Define who can accept, decline, cancel or complete an offer.
- Store relevant timestamps and incident/offer IDs.
- Protect the location and contact information of helpers and affected people.

## 7. Rescue Assignment Status

If the project includes formal rescue-team allocation, keep its status separate from individual assistance offers.

| Status | Meaning |
|---|---|
| `UNASSIGNED` | No team has been assigned |
| `ASSIGNED` | A team has been assigned |
| `ACKNOWLEDGED` | The assigned team acknowledged the assignment |
| `EN_ROUTE` | The team reports it is travelling to the incident |
| `ON_SCENE` | The team reports it has reached the scene |
| `COMPLETED` | The team reports that the assigned task is complete |
| `CANCELLED` | An authorized coordinator cancelled the assignment |
| `UNABLE_TO_RESPOND` | The assigned team cannot respond |

The team must agree on the allowed transitions and permissions.

Do not infer these statuses automatically from a route calculation or a Bluetooth message.

## 8. Data Freshness Status

Freshness indicates how old or reliable a data item may be. It is not the same as incident status.

| Status | Meaning |
|---|---|
| `CURRENT` | Data meets the freshness rule for its data type |
| `STALE` | Data is older than the preferred freshness window |
| `EXPIRED` | Data is past its validity or expiry time |
| `UNKNOWN` | Freshness cannot be determined |

The team must define different freshness thresholds for different data types. A weather warning, road closure, incident report and last-known location may need different time windows.

### Rules

- Store the timestamp used to calculate freshness.
- Show last-known location with its timestamp.
- Never present an old location as the person's current position.
- Display when a weather alert or road closure was last updated.
- Historical data may remain useful, but it must be labelled appropriately.
- When the device is offline, show that server updates may be missing.

## 9. Current and Last-Known Location

The system must distinguish between:

- `currentLocation`: a recent location fix obtained with permission.
- `lastKnownLocation`: the most recent available fix, which may be old.
- `locationCapturedAt`: when the device obtained the fix.
- `locationSource`: for example `GPS`, `USER_PIN` or `LAST_KNOWN`.
- `locationSharedAt`: when the location was shared, if applicable.

### Rules

- Never assume an old location is the person's current position.
- Display the location timestamp or age.
- Respect permission and consent requirements.
- Restrict access to sensitive location history.
- Define retention and deletion rules in `SECURITY_AND_PRIVACY.md`.

## 10. Weather Alert Status

The UI may normalize weather alerts into these display states:

| Status | Meaning |
|---|---|
| `ACTIVE` | The source indicates an active alert and it is within its validity period |
| `UPCOMING` | The alert is issued for a future validity period |
| `EXPIRED` | The alert's validity period has ended |
| `STALE` | The system cannot confirm that its stored copy is current |
| `UNKNOWN` | Status or validity cannot be determined |

The backend must not invent an official alert status. Preserve source and retrieval timestamps and document the normalization rules.

## 11. Status Changes and Audit Trail

For important status changes, store:

- Entity ID.
- Previous status.
- New status.
- Actor or system process that made the change.
- Timestamp.
- Reason or notes where appropriate.
- Source or request ID where useful.

The backend must validate status transitions and authorization. Clients must not bypass these checks by sending arbitrary status values.

## 12. UI Display Rules

The mobile app and dashboard must:

- Use consistent labels for the same status.
- Distinguish local pending-sync records from server-received reports.
- Clearly mark unverified reports.
- Display timestamps and freshness for potentially stale information.
- Distinguish assistance offered, accepted, in progress and completed.
- Avoid promising delivery, rescue or safety without evidence.
- Display a useful state when data is unavailable or a request fails.

## 13. Decisions to Finalize Before Implementation

The team must agree on:

- Final incident transition rules and permitted roles.
- Whether and how incidents can be reopened.
- Verification criteria and authorized verifiers.
- Duplicate-report handling.
- Assistance offer acceptance and cancellation rules.
- Rescue assignment transitions.
- Freshness thresholds for locations, road closures and weather alerts.
- Bluetooth acknowledgement, retry, relay and expiry rules.

Record approved changes in this file and update the related API, database, Bluetooth and testing documentation.