# Task 17 Android physical-device and Firebase staging acceptance

Task 18 added scoped Android SOS links, queue continuity on FCM token rotation, and local BLE/Wi-Fi Direct foundations. The APK used for Task 17 was preserved at `/tmp/resq-task16-preserved-debug.apk` with the original checksum below. The Task 17 device and live-provider evidence remains the acceptance record for that run. [Task 18 implementation and tests](TASK_18_IMPLEMENTATION.md)

**BLOCKED for live and physical acceptance · 2 December 2026.** The existing Android APK and local test paths were exercised. No Android device was connected and no authorized Firebase send credential was available to this environment. The SRS revision 1.4 requirements and owner decisions govern this assessment. [SRS](SRS.md) · [Task 16 implementation and evidence](TASK_16_ACCEPTANCE.md)

## Phase A · Environment and configuration

| Check | Status and evidence | SRS IDs |
|---|---|---|
| Firebase project and Android package | **TESTED.** Local Firebase configuration declares `disaster-management-app1`, project number `988929170734`, and an entry for `com.disastermanagement.mobile_app`. The Gradle application ID and APK manifest match. | FR-CIT-10, FR-NOTIF-01, NFR-NOTIF-01 |
| APK signing and manifest | **TESTED.** Existing `app-debug.apk` has one signer and verifies with APK Signature Scheme v2. SHA-256 `168f46749541f0a98667f310ed81331fde9ebaa6ed5144c5eb01e8ac2f40c141` matches Task 16. The manifest targets API 36, declares `POST_NOTIFICATIONS`, and registers the non-exported Android Firebase messaging service. The current Gradle release configuration also references debug signing. The inspected artifact is a staging debug build. | FR-CIT-10, NFR-SEC-04, NFR-USE-02, NFR-NOTIF-01 |
| Firebase send identity and staging enablement | **BLOCKED.** No explicit ADC file was configured and the well-known ADC file was absent. The Android token-encryption key and dispatch flags were unset in the current shell. No authorized staging endpoint or workload identity was supplied. No Google token exchange or FCM request was made. | FR-NOTIF-01, NFR-SEC-01, NFR-SEC-02, NFR-SEC-04 |
| Device inventory | **BLOCKED.** `adb devices -l` succeeded and listed zero devices. No Android versions, Play services versions or radio capabilities were observed. | FR-BT-08, NFR-USE-02, NFR-NOTIF-01 |

## Phases B–E · Acceptance matrix

| Requested case | Evidence level and result | Exact SRS IDs |
|---|---|---|
| Device token registration, duplicate binding, refresh and rotation, invalid destination, revocation, logout | Live lifecycle **BLOCKED**. The guarded host test uses synthetic token values and exercises the real Express APIs and MySQL. The local test checks lifecycle persistence, account/session scope and ciphertext cleanup. | FR-CIT-01, FR-CIT-10, FR-NOTIF-01, FR-API-04, NFR-SEC-01, NFR-SEC-04, NFR-RES-02 |
| Quick SOS commit, recipient selection, outbox, retry and duplicate suppression | Physical Android scenario **BLOCKED**. The host push test submits a Quick SOS through Express, then invokes nearby processing and the push worker. It exercises a qualifying recipient, controlled retry and repeat worker calls. A separate guarded scenario checks the proximity boundary and exclusion cases. | FR-CIT-03, FR-SOS-01, FR-SOS-02, FR-SOS-03, FR-SOS-04, FR-SOS-06, FR-NOTIF-01, FR-API-04, NFR-PRIV-05, NFR-RES-02 |
| Commit and notification independence from assessment | The source schedules triage and notification workers independently. The guarded faculty scenario checks the committed receipt and notification while assessment is initially pending, and checks later assessment and delayed-state behavior. Live end-to-end timing **BLOCKED**. | FR-SOS-06, FR-INTG-04, NFR-AVAIL-01, NFR-AI-04 |
| Provider acceptance | Live Firebase **BLOCKED**. The host worker recorded a controlled provider message ID and acceptance timestamp. Live provider IDs or acceptance timestamps observed in Task 17 are zero. | FR-SOS-03, FR-NOTIF-01, NFR-NOTIF-01, NFR-SAFE-02 |
| Android callback, display and tap | Physical Android **BLOCKED**. The integration test posts a fixture receipt under the authenticated binding after provider acceptance. Actual Android receipts, displays and taps observed are zero. | FR-CIT-10, FR-SOS-03, NFR-NOTIF-01, NFR-SAFE-01, NFR-USE-02 |
| Human acknowledgement | **BLOCKED**. A fixture account makes an explicit authenticated acknowledgement after opening the notice. No human action was observed on a device. | FR-SOS-03, FR-NOTIF-01, NFR-NOTIF-01, NFR-SAFE-01 |
| Foreground, background, terminated, permission denied/granted, restart | Physical Android **BLOCKED**. No runtime device, permission transitions, app process states, or operating conditions were exercised. | FR-CIT-10, FR-SOS-03, NFR-NOTIF-01, NFR-USE-02 |
| Network loss, reopening the queue, reconnection, SOS replay | Physical Android **BLOCKED**. The host rehearsal uses protected SQLite and a private loopback API, simulates a lost commit response, reopens the queue and verifies idempotent central readback. | FR-CIT-08, FR-OFF-01, FR-OFF-03, FR-OFF-04, FR-OFF-06, FR-OFF-08, FR-OFF-09, FR-COM-06, FR-API-04, NFR-RES-01, NFR-RES-02 |
| Bluetooth LE discovery, connection, transfer, receipt and replay | Each radio stage **BLOCKED**. Source inspection found the simulated Flutter gateway. Physical testing requires enrolled compatible peers and the OD-05 transport and device trust implementation. | FR-BT-01, FR-BT-02, FR-BT-03, FR-BT-04, FR-BT-05, FR-BT-06, FR-BT-07, FR-BT-08, FR-BT-09, FR-BT-10, FR-BT-11, FR-BT-12, FR-COM-04, FR-COM-05, FR-COM-06, FR-COM-07, FR-COM-08 |
| Wi-Fi Direct discovery, connection, transfer, receipt and replay | Each radio stage **BLOCKED**. No Android Wi-Fi Direct adapter was found in the inspected app source and no peer devices were available. | FR-COM-02, FR-COM-05, FR-COM-06, FR-COM-07, FR-COM-08 |

## Executed tests

| Test | Evidence and exact result | SRS IDs exercised in Task 17 |
|---|---|---|
| Backend `npm test` | **TESTED**, 226 passed, 0 failed, 8 opt-in tests skipped. Includes five controlled FCM transport tests for payload scope, expiry, invalid destination, backoff, unconfirmed responses and acceptance. | FR-SOS-03, FR-NOTIF-01, FR-INTG-04, NFR-NOTIF-01, NFR-PRIV-05 |
| Flutter `flutter analyze --no-pub` and `flutter test --no-pub` | **TESTED**, 0 analyzer issues, 137 tests passed, 0 failed, 1 opt-in host test skipped. The Android APK was inspected independently. Quick SOS and protected queue cases ran on the host. | FR-CIT-03, FR-CIT-08, FR-SOS-04, FR-SOS-06, FR-OFF-03, FR-OFF-04, FR-OFF-09 |
| Guarded `pushExercise.mysql.test.ts` | **TESTED**, 1 passed, 0 failed. Existing outbox and session-bound lifecycle ran against fresh socket-only MySQL with a controlled provider. | FR-CIT-01, FR-SOS-01, FR-SOS-03, FR-NOTIF-01, FR-API-04, NFR-SEC-01, NFR-SEC-04, NFR-NOTIF-01 |
| Guarded `faculty-demo.mysql.test.ts` | **TESTED**, 1 passed, 0 failed. Nearby inbox, communications and triage were enabled on a separate fresh socket-only database. The test verified commit and replay, scoped notifications, initial pending triage, delayed triage, later rule-based assessment and proximity boundary cases. External inference and live Firebase were outside this run. | FR-SOS-01, FR-SOS-02, FR-SOS-03, FR-SOS-06, FR-INTG-04, FR-API-04, NFR-PRIV-05, NFR-RES-02 |
| Opt-in `private_offline_recovery_test.dart` | **TESTED**, 1 passed, 0 failed. The protected queue reopened and recovered one committed SOS and one two-photo report after their initial responses were discarded. The retry reconciled the original records over loopback Express/MySQL. | FR-CIT-08, FR-OFF-03, FR-OFF-04, FR-OFF-06, FR-OFF-08, FR-OFF-09, FR-COM-06, FR-API-04, NFR-RES-01, NFR-RES-02 |

## Scope and handoff

Task 17 changes are limited to this report, the implementation tracker, the demo runbook and project progress. The Task 16 APK was reused. No production operations were performed. Base branch `feature/phase-1`, HEAD `5798435aa7be59b344c3d8e1666d6ff5977291a2`. The SRS SHA-256 was `f4125d76500e49df31cb978379110394fd9c89a5d4b8c40fabc14bcbb344cd17` before and after the work.

See the [Task 17 staging runbook](DEMO_RUNBOOK.md#task-17-android-staging-acceptance) for the device setup and evidence fields that remain open.
