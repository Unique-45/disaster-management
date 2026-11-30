# Bluetooth Protocol — Disaster Management System

**Documentation role (30 November 2026):** Candidate message-envelope and relay protocol only. [Offline and Bluetooth technical reference](technical/BLUETOOTH_OFFLINE.md) owns source evidence. The audited gateway is a mock; no radio transfer, peer receipt or production protocol is established. Peer, gateway, backend and authority acknowledgements are distinct. OD-05 and OD-15 remain pending.

**Status:** Proposed design. Validate with a real-device prototype before finalizing.

## Purpose and limitations
Bluetooth may allow nearby compatible devices to exchange limited emergency information without internet. It is not guaranteed to work across every phone, OS version, background state, or permission setting. Member 3 should prototype on target devices early. Never claim receipt without confirmation.

## Initial prototype
1. Two supported devices discover/connect.
2. Device A sends a small text-only emergency message.
3. Device B validates and stores it.
4. Device B acknowledges receipt.
5. Duplicate delivery does not create duplicate records.
6. An eligible message can later sync to the backend.

Add multi-hop relay only after basic transfer, security, and expiry rules work.

## Logical message envelope
```json
{
  "protocolVersion": 1,
  "messageId": "stable-unique-id",
  "messageType": "EMERGENCY_REPORT",
  "createdAt": "2026-10-27T10:00:00Z",
  "expiresAt": "2026-10-27T12:00:00Z",
  "originDeviceId": "pseudonymous-device-id",
  "hopCount": 0,
  "payload": {
    "incidentType": "FLOOD",
    "severity": "HIGH",
    "description": "Water is entering houses",
    "latitude": 28.6139,
    "longitude": 77.209,
    "locationCapturedAt": "2026-10-27T09:59:50Z"
  }
}
```
This is a logical example, not necessarily the exact wire encoding. Minimize personal data. Do not include names, phone numbers, or precise locations unless necessary and properly protected.

## Message types
Start with `EMERGENCY_REPORT` and `ACK`. Add `STATUS_UPDATE` only after its authority and stale-update rules are defined. Reject or safely handle unknown versions/types.

## Delivery meanings
- `CREATED`: created locally.
- `QUEUED`: waiting to transmit.
- `SENT`: transport reports a send attempt.
- `RECEIVED_BY_DEVICE`: receiving device acknowledged.
- `SYNCED_TO_SERVER`: backend acknowledged storage.
- `DELIVERY_FAILED`: attempt failed/timed out.
- `EXPIRED`: no longer eligible for delivery/relay.

ACKs should identify the acknowledged message ID and protocol version. Transport success alone is not application-level acknowledgement unless guaranteed by the implementation.

## Deduplication, expiry, relay
- Stable unique `messageId`; store recently processed IDs.
- Validate schema, version, size, timestamps and expiry.
- Agree on maximum age, hop count, retry count and storage limits before enabling relay.
- Reject malformed/oversized messages and prevent indefinite forwarding.
- Define behaviour for incorrect device clocks.
- Never relay expired messages as current emergencies.

## Trust and security
- Bluetooth messages are unverified user-supplied information.
- Do not transmit secrets, access tokens or backend credentials.
- Decide on message integrity/authenticity controls before operational reliance.
- Do not label senders verified without a defined verification mechanism.
- Never automatically execute commands received over Bluetooth.

## Integration interface
Member 3 should expose a small documented interface to Member 1, for example `startDiscovery()`, `stopDiscovery()`, `sendMessage(message)`, `onMessageReceived`, `onDeliveryStatusChanged`, and `getQueuedMessages()`. These are conceptual names; confirm exact types, async behaviour, errors and supported platforms.

## Tests
- Two real supported devices discover/connect and exchange a message.
- Receiver acknowledges; duplicate IDs are not processed twice.
- Malformed, oversized and expired messages are rejected.
- Permission denial, disconnects and timeouts are handled.
- Messages persist across app restart.
- Server synchronization is separately acknowledged.
- Platform/background limitations are documented.

## Decisions required
Supported OS versions, Bluetooth library/transport, message size, expiry/hop limits, ACK format, retry strategy, authenticity mechanism, consent/data minimization, and feasibility of multi-hop relay.
