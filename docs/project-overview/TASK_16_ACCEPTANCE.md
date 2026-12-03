# Task 16 physical device, Firebase and offline communication acceptance

[The SRS](SRS.md) governs every workstream below. Approved revision 1.4 contains 223 unique requirements. FR-COMP-06 in proposed revision 1.5 remains proposed. Strict compliance remains **11/223 (4.93%)**. **Operational acceptance is blocked.** Device evidence, host evidence and exercise delivery remain separate. [Requirement matrix](TASK_13_SRS_GAP_AUDIT.md) · [Owner decisions](DEFAULT_OWNER_DECISIONS.md)

## Android-only Firebase integration resume · 2 December 2026

**Acceptance remains BLOCKED.** The supplied `mobile-app/android/app/google-services.json` matches `disaster-management-app1`, project number `988929170734`, and Gradle package `com.disastermanagement.mobile_app`. The Android Gradle plugin generates Firebase resources from the matching entry. The Android implementation uses the native Firebase Messaging SDK through a Flutter method channel. It requests Android notification permission after sign-in, checks the OS channel, polls for token changes when foregrounded, and opens the authenticated Nearby Emergency Inbox from the notification tap. The notification contains generic copy. The data payload carries opaque receipt identifiers and expiry.

Express uses the existing device bindings, scoped notification recipients and push outbox. Tokens are encrypted with AES-256-GCM and bound to an authenticated citizen session. The worker calls FCM outside SOS intake and records acceptance with the provider message ID. Retryable responses are bounded by backoff and expiry. An uncertain provider response stays unconfirmed. The native callback queues receipt evidence for authenticated foreground synchronization. A person must explicitly acknowledge a nearby notice in the app. Opening the inbox, tapping a notification and offering assistance remain distinct actions.

| Acceptance surface | SRS requirement IDs |
|---|---|
| Android configuration, permission, token binding, refresh and revocation | FR-CIT-01, FR-CIT-10, FR-NOTIF-01, FR-API-04, NFR-SEC-01, NFR-SEC-02, NFR-SEC-04, NFR-USE-02 |
| Committed SOS intake, scoped nearby recipients, separate dispatch and receipt records | FR-SOS-01, FR-SOS-02, FR-SOS-03, FR-SOS-06, FR-NOTIF-01, FR-INTG-04, NFR-NOTIF-01, NFR-PRIV-05, NFR-SAFE-01, NFR-SAFE-02 |
| Protected queue reopen, same logical submission and distinct backend receipt | FR-CIT-08, FR-OFF-01, FR-OFF-03, FR-OFF-04, FR-OFF-06, FR-OFF-08, FR-OFF-09, FR-COM-06, NFR-RES-01, NFR-RES-02 |
| Additive nullable token/provider fields, migration and disposable MySQL rehearsal | FR-API-03, NFR-DATA-03, NFR-INTEROP-02 |
| Native BLE and Wi-Fi Direct evidence outstanding | FR-BT-01, FR-BT-02, FR-BT-03, FR-BT-04, FR-BT-05, FR-BT-06, FR-BT-07, FR-BT-08, FR-BT-09, FR-BT-10, FR-BT-11, FR-BT-12, FR-COM-02, FR-COM-04, FR-COM-05, FR-COM-07, FR-COM-08 |

Live FCM acceptance, physical Android receipt and human acknowledgement currently have no live evidence. ADB reported no connected devices and the host has no configured Google application-default credentials for a live FCM send. Android background behavior, tap navigation, permission denial, process restart and Android offline recovery require a runtime device test. Nearby targeting uses the existing recent, accurate location lease. Android push can remain reachable in the background after that location lease expires, at which point nearby eligibility cannot be established from the expired fix. Doze, app force-stop and restricted background operation affect delivery and receipt upload. BLE discovery, authenticated exchange, relay integrity, deduplication, expiry, hops and reconnection, plus Wi-Fi Direct, require the OD-05 trust mechanism and supported physical peers. Existing Bluetooth simulation and host queue evidence do not exercise a radio. iOS is outside this follow-up.

The guarded socket-only MySQL integration test passed after the migration. A synthetic Quick SOS committed, the existing worker created a scoped nearby notice, and the Android outbox recorded a controlled provider acceptance, an authenticated fixture receipt, and a separate fixture user acknowledgement. The same test covered replay, copied-token rejection, rotation, invalid-token cleanup, explicit revocation and authenticated logout cleanup. The logged provider message ID was a fixture. The host Flutter/Express/MySQL offline test passed after reopening its protected queue and recovering one SOS and its authoritative receipt after a lost first response. This is host evidence for internet synchronization.

The backend suite passed 226 tests, with 8 opt-in tests skipped in the standard run. The Android push MySQL exercise ran separately and passed. The five focused FCM transport tests passed on the final adapter. Flutter passed 137 tests, with its single opt-in offline test run separately and passing. Flutter analysis passed with zero issues. Gradle generated the expected Firebase resources, compiled the native messaging service and built the debug APK after an earlier storage failure. Build Tools verified its v2 signature, exact package and notification permission. APK path `mobile-app/build/app/outputs/flutter-apk/app-debug.apk`. SHA-256 `168f46749541f0a98667f310ed81331fde9ebaa6ed5144c5eb01e8ac2f40c141`.

Changed surfaces include the Android Gradle and manifest configuration, native messaging service and activity channel, Flutter citizen session and inbox, Express communication and nearby routes and worker, FCM adapter, Prisma schema/readiness and `9zz_android_fcm` migration, and the guarded integration and FCM transport tests. Repository base `5798435` on `feature/phase-1`.

For staging setup and a device test sequence, see the [Android Firebase runbook](DEMO_RUNBOOK.md#android-firebase-staging-rehearsal).

## Android-only Firebase configuration check · 2 December 2026

This section records the initial package and file-location gate before the integration resumed.

**BLOCKED at Step 1.** The Gradle `applicationId` is `com.disastermanagement.mobile_app`. The supplied repository-root `google-services.json` identifies Firebase project `disaster-management-app1` (Disaster Management, project number `988929170734`) and lists only `ResQ.Safe360.Android`. The expected `mobile-app/android/app/google-services.json` is absent. This check used the supplied file and Gradle configuration. Firebase Console registration was not independently verified.

In Firebase Console, open **Disaster Management → Project settings → General → Your apps** and look for the Android app with the exact package `com.disastermanagement.mobile_app`. If it is absent, register that Android app within `disaster-management-app1`. Download its `google-services.json` and place it at `mobile-app/android/app/google-services.json`. Keep the repository-root file in place until its owner decides how to handle it. Use protected backend configuration for any FCM credentials. This follow-up covers Android only. The iOS records below are historical.

| Check | Result of this follow-up | Exact SRS IDs |
|---|---|---|
| Android project, package and protected Firebase configuration | Project metadata and package mismatch confirmed locally. Android Firebase initialization, dependencies, permissions and notification channel checks remain pending. | FR-CIT-10, FR-NOTIF-01, NFR-SEC-02, NFR-NOTIF-01 |
| FCM registration and SOS backend flow | No live token registration, refresh, revocation or logout test. No SOS, triage, nearby selection or outbox run for this follow-up. | FR-CIT-01, FR-SOS-01, FR-SOS-02, FR-SOS-03, FR-SOS-06, FR-NOTIF-01, FR-API-04, FR-INTG-04, NFR-SEC-01, NFR-PRIV-05 |
| Provider, Android and recipient evidence | No live send attempt. Provider acceptance, Android receipt or display, and human acknowledgement remain unverified. Foreground, background, notification tap, permission denial, restart, disconnection, retry and duplicate handling remain pending on Android. Doze and battery restrictions can delay delivery and limit background work. | FR-CIT-10, FR-SOS-03, NFR-NOTIF-01, NFR-SAFE-01, NFR-SAFE-02, NFR-USE-02 |
| BLE and Wi-Fi Direct | Physical discovery, authorized connection, SOS transfer, integrity, duplicate suppression, expiry, hop limits and reconnect recovery were not exercised. | FR-BT-01, FR-BT-02, FR-BT-03, FR-BT-04, FR-BT-05, FR-BT-06, FR-BT-07, FR-BT-08, FR-BT-09, FR-BT-10, FR-BT-11, FR-BT-12, FR-COM-02, FR-COM-04, FR-COM-05, FR-COM-07, FR-COM-08 |
| Offline SOS sync | No Android queue or internet-restoration run. The earlier protected-queue and real loopback Express/MySQL results below are host evidence. | FR-CIT-08, FR-OFF-01, FR-OFF-02, FR-OFF-03, FR-OFF-04, FR-OFF-06, FR-OFF-08, FR-OFF-09, FR-COM-06, FR-API-04, NFR-RES-01, NFR-RES-02 |

Verification in this follow-up consisted of the static package, project and file-location checks. Backend and Flutter suites, Android builds, and device acceptance stopped at the package gate. The installed `adb` could not open its local listener in the sandbox, so device availability was not established. The previously reported ARM64 APK predates this Firebase check. Code, schema, native configuration and existing Git changes were preserved. This report, `PROJECT_PROGRESS.md`, `IMPLEMENTATION_PROGRESS.md`, `DEMO_PROGRESS.md` and `DEMO_RUNBOOK.md` received documentation updates. Base commit `5798435`.

## 16A–16H result and requirement traceability

| Workstream | Result and evidence | SRS requirements |
|---|---|---|
| 16A Android | **BLOCKED** for build and device acceptance. Flutter 3.38.7 and Dart 3.10.7 on arm64 macOS detected Chrome and macOS only. No Android SDK, platform/build tools, adb or emulator sources were available. AGP, Gradle and package configuration were inspected statically. | FR-LOC-01, FR-OBS-06, FR-OFF-09, FR-BT-08 |
| 16B iOS | **BLOCKED** for build and device acceptance. Only Apple Command Line Tools were selected. Full Xcode, `simctl`, iOS runtimes and CocoaPods were unavailable. No device or simulator was detected. iOS targets 15.0 and already links Swift Package Manager. Camera, photo-library and foreground location usage descriptions exist. No native push or relay configuration was provisioned. | FR-LOC-01, FR-OBS-06, FR-OFF-09, FR-BT-08 |
| 16C Firebase | **TESTED** for exercise binding and delivery records. A copied exercise token cannot displace its binding using another device ID. Session binding, worker rotation, invalid-token handling and expiry were hardened and exercised on MySQL. **BLOCKED** for Firebase provider dispatch, device registration and physical receipt. | FR-CIT-10, FR-SOS-01–03, FR-NOTIF-01, NFR-NOTIF-01, DD-09 |
| 16D Camera and evidence | **TESTED** on the host. Android lost-picker errors now surface a generic recovery message and preserve the draft. Ground receipts require valid server time, commit and replay states, matching submission and evidence identities, and the full photo count. The live loopback test used a JPEG and PNG and rejected a corrupt second file without creating a report. **BLOCKED** for physical capture, real picker recovery and native permissions. | FR-OBS-03, FR-OBS-06, FR-OBS-07, FR-API-04, FR-OFF-08, FR-OFF-11, NFR-SEC-06 |
| 16E BLE | **TESTED** only in the existing simulation. Stopped, revoked and disposed scans discard late callbacks, expired receive fixtures are refused, and a simulated send emits no attempt or receipt. **BLOCKED** for radio discovery, enrollment and transfer. | FR-BT-03, FR-BT-05, FR-BT-07–10, FR-BT-11, FR-BT-12, OD-05 |
| 16F Wi-Fi | **BLOCKED** for Wi-Fi Direct and local/Apple networking. The repository has no native adapter or enrolled gateway to exercise. Android Wi-Fi Direct, shared LAN/hotspot and Apple networking require separate acceptance records. | FR-COM-02–08, FR-BT-09, OD-05 |
| 16G Offline SOS | **TESTED** for protected queue reopen, original ID and payload, lost commit response, same-body replay and authenticated acknowledgement against Express/MySQL. **BLOCKED** for the Citizen A → Citizen B → backend physical relay sequence and device reboot. | FR-CIT-08, FR-SOS-02, FR-SOS-06, FR-OFF-01–04, FR-OFF-06, FR-OFF-08–09, FR-API-04, FR-COM-05–08 |
| 16H Connected regression | Host and disposable MySQL regression covers SOS, scoped rescue, ground evidence, wallet, assistance, missing-person and compensation exercises. **BLOCKED** for full physical-device regression. | FR-RES-01–04, FR-RES-09, FR-DASH-02–03, FR-ASSIST-01–06, FR-WAL-08/09/15, FR-MP-01–05, FR-COMP-01–05 |

## Actual delivery and recovery evidence

- **Real Firebase staging devices registered: 0.** No staging Firebase app configuration, approved OAuth identity, APNs configuration or live token custody was provisioned. Real provider acceptance, foreground and background device receipts, and associated human acknowledgements are all zero. Test-only token hashes and synthetic delivery events do not establish any of those outcomes.
- **Exercise notification lifecycle:** the private MySQL test verifies synthetic provider acceptance, a separately persisted authenticated device report, and an explicit human-style acknowledgement from the exercise account. It denies wrong-account receipts and copied-token takeover, exercises rotation and logout revocation, stops retry at event expiry, and cancels queued siblings on permanent invalid token. Worker replay makes one exercise provider call.
- **Flutter and real loopback HTTP:** with Flutter configured offline, a synthetic SOS and JPEG/PNG ground report persisted in the existing encrypted SQLite queue using a host test vault. The test closed and reopened the queue, then called the real Express API. A test transport discarded both first HTTP 201 responses after commit. Same-body retries received HTTP 200 replays with the original IDs, and the readback found exactly one SOS and one ground report with two photos. The invalid photo request produced HTTP 400 and no completed report.
- **Fixture server time:** SOS creation was recorded at **03:45:53 IST, 2 December 2026**, with MySQL receipt at **03:45:54.133 IST**. Ground commit was **03:45:54.237 IST**, with declared and stored count both two. The host simulation does not exercise an actual process kill, internet outage, Keystore/Keychain, radio receipt, or a device reboot.
- **Schema and models:** the fresh fixtures applied all **33** existing migrations. No schema or migration was added. Existing saved artifacts and Python source were preserved. Model 2 retains OD-10 meaning.

## Exact prerequisites and physical test procedure

### Android

1. On an authorized workstation, install Android Studio and SDK Platform 36, Build Tools 36.0.0, platform-tools, command-line tools and NDK 28.2.13676358. Add a compatible Google APIs emulator image if needed. Use JDK 17 with the pinned AGP 9.1.0 and Gradle 9.3.1. The host JDK 26.0.1 is outside that wrapper's runtime matrix. Revalidate the resolved Flutter/plugins with AGP 9 after setup.
2. Run `flutter doctor --android-licenses`, `flutter doctor -v`, `adb devices -l`, `flutter emulators`, and `cd android && ./gradlew --version` from the Flutter project. Enable USB debugging and trust the authorized host on a physical device. Build with `flutter build apk --debug`, then run `flutter run -d <device-id>` using the existing demo backend configuration. Use the runbook's private debug networking or an authorized staging TLS endpoint. Check launch, account access and network/camera permission changes on the device.
3. The current Android manifest declares internet, network state and foreground location. The system picker must be verified on the resolved plugin and device. Notification, BLE and nearby Wi-Fi declarations depend on the selected native paths and OS level. Check denial and revocation instead of inferring permission from manifest entries. [Flutter Android setup](https://docs.flutter.dev/platform-integration/android/setup) · [Android Gradle plugin compatibility](https://developer.android.com/build/releases/agp-9-1-0-release-notes) · [Gradle JVM compatibility](https://docs.gradle.org/current/userguide/compatibility.html) · [Flutter AGP 9 migration](https://docs.flutter.dev/release/breaking-changes/migrate-to-built-in-kotlin)

### iOS

1. Install full Xcode on an approved host. Use `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`, `sudo xcodebuild -runFirstLaunch`, and `xcodebuild -downloadPlatform iOS`. Verify `xcodebuild -version`, `xcrun simctl list devices` and `flutter devices`. Resolve the project's Swift Package Manager plugins first and install CocoaPods if a resolved plugin requires fallback.
2. Run `flutter build ios --simulator --debug` on a supported simulator. Use an existing authorized development identity and provisioning profile for physical device build. Trust the connected iPhone and enable Developer Mode as appropriate. Check camera, library, location, notification, BLE and local-network permission changes on physical hardware after configuring each approved path. [Flutter iOS setup](https://docs.flutter.dev/platform-integration/ios/setup)

### Firebase and actual acknowledgement

1. Supply a dedicated staging Firebase project authorized for testing. Register Android `com.disastermanagement.mobile_app` and iOS `com.disastermanagement.mobileApp`, or explicitly approved staging variants. Configure the resolved Flutter SDK and app-specific identifiers. Upload an authorized staging APNs key in Firebase and approve the matching iOS push and remote-notification background capabilities. Android needs Google Play services or a supported Google APIs emulator for initial staging setup.
2. Enable the FCM HTTP v1 API and provision a staging identity with permission to send and a short-lived access token scoped to `https://www.googleapis.com/auth/firebase.messaging`. Keep credentials in authorized secret custody. Approve encrypted recoverable device destination storage and binding rules before wiring the existing outbox to live FCM. The exercise route currently accepts synthetic tokens only.
3. Register A and B under separate authorized test accounts. Test rotation, permission denial, logout, expiry, a wrong account, and replay. Keep backend commit, provider acceptance, actual foreground/background receipt and explicit acknowledgement separate. Capture record IDs and timestamps with sensitive fields omitted. Test nearby eligible citizen targeting separately from assignment-scoped responder delivery. [Firebase sender setup](https://firebase.google.com/docs/cloud-messaging/send/v1-api) · [Flutter client setup](https://firebase.google.com/docs/cloud-messaging/flutter/get-started) · [Receipt and background behavior](https://firebase.google.com/docs/cloud-messaging/flutter/receive-messages)

### Evidence and enrolled relay

1. On authorized Android/iOS devices, test camera/gallery permission denial and restoration, JPEG/PNG, one to five photos plus a rejected sixth, 600,000-byte individual and 3,000,000-byte aggregate limits, 12,000,000 decoded pixels, preview and removal. Interrupt the picker and upload, terminate and relaunch, restore connectivity, and verify the same submission ID, the original evidence digests, one committed receipt, and a conflict for changed evidence under that ID.
2. Approve staging peer identities and gateway custody, enrollment and revocation, trusted time and signed encrypted envelopes under OD-05. Choose supported transports and keep Android Wi-Fi Direct, shared LAN/hotspot and the Apple-only path separate. Evaluate a common approved BLE contract or shared LAN for cross-platform operation. Native BLE background behavior and Apple local-network permissions require their own device tests.
3. With WAN disabled and the tested radio on, confirm an SOS on device A and observe durable local save. Discover enrolled B, transfer the bounded envelope, and record peer receipt under the original ID. Test discovery denial, unknown peers, duplicate/tampered envelopes, revoked credentials, the 24-hour boundary, a fourth hop, interrupted transfer, background suspension, process restart and device reboot. Restore connectivity only on B or the gateway, verify exactly one central commit and stop forwarding. Check scoped staff review and human assignment, then reconnect A and verify citizen status. Repeat per transport with actual device and OS records. [Android BLE](https://developer.android.com/develop/connectivity/bluetooth/bt-permissions) · [Android Wi-Fi Direct](https://developer.android.com/develop/connectivity/wifi/wifi-direct) · [Apple networking guidance](https://developer.apple.com/documentation/technotes/tn3151-choosing-the-right-networking-api) · [Apple BLE background behavior](https://developer.apple.com/library/archive/documentation/NetworkingInternetWeb/Conceptual/CoreBluetooth_concepts/CoreBluetoothBackgroundProcessingForIOSApps/PerformingTasksWhileYourAppIsInTheBackground.html) · [Apple local-network privacy](https://developer.apple.com/documentation/Technotes/tn3179-understanding-local-network-privacy)

## Regression results

| Check | Baseline | Final |
|---|---:|---:|
| Backend standard run | 224 passed, 7 opt-in skips | 224 passed, 8 opt-in skips |
| Flutter standard run | 125 passed, 0 skips | 132 passed, 1 opt-in skip |
| Dashboard suites | 43 passed | 43 passed |
| Python host suite | 9 passed | 9 passed on the preserved model source |
| Builds and analysis | Prior project build baseline | Express, both dashboard builds and isolated Flutter Web passed. Flutter analyzer clean. |

Standard suites had zero failures. Backend skips are private MySQL cases that must be selected individually. The Task 16 push case passed **1/1** when selected. The Flutter host integration is opt-in and passed **1/1** with the private fixture. New Flutter host tests include five Bluetooth lifecycle and expiry cases, the Android picker recovery regression and the receipt contract regression. Native Android/iOS and emulator tests were unavailable. Task 16 compiled the Web build and exercised component tests without adding a browser runtime acceptance claim. [Host fixture commands](DEMO_RUNBOOK.md#task-16-host-queue-recovery-rehearsal)

The faculty suite passed **1/1** on a fresh disposable fixture with authenticated Python inference, after one earlier run failed because the five-photo assessment result was null. The rerun warmed the pinned CLIP process with a synthetic JPEG after the Web build finished. The inference deadline and assertions were preserved. The successful run covered five-photo evidence, the scoped SOS and rescue progression, inbox delivery and acknowledgement fixtures, wallet and assistance, synthetic missing-person and compensation cases, and citizen history. The SQL run exercised an exercise notification batch and history in 530 ms. This is fixture evidence.

## Changed files and Git

- [Exercise binding and inbox routes](../../backend/src/routes/communication.routes.ts), [worker](../../backend/src/services/communication.service.ts), [MySQL push test](../../backend/tests/integration/pushExercise.mysql.test.ts)
- [Ground-report screen](../../mobile-app/lib/features/report_emergency/ground_reports_screen.dart), [screen tests](../../mobile-app/test/features/ground_reports_screen_test.dart), [ground receipt validation](../../mobile-app/lib/data/remote/remote_emergency_repository.dart), [receipt tests](../../mobile-app/test/remote/protected_queue_test.dart)
- [Bluetooth mock](../../mobile-app/lib/services/bluetooth_gateway.dart), [mock tests](../../mobile-app/test/features/bluetooth_gateway_test.dart), [private Flutter host test](../../mobile-app/test/integration/private_offline_recovery_test.dart)
- [Project tracker](../../PROJECT_PROGRESS.md), [implementation progress](IMPLEMENTATION_PROGRESS.md), [demo progress](DEMO_PROGRESS.md), [demo runbook](DEMO_RUNBOOK.md), [acceptance report](FINAL_ACCEPTANCE_REPORT.md), [requirement evidence](TASK_13_SRS_GAP_AUDIT.md), and this report.

Branch `feature/phase-1` at `b60010d9f654ab56b7bbc4e24b8968adeef3ffea`, two commits ahead and zero behind its tracking branch. The final tree has **0 staged, 27 modified tracked and 6 untracked files**, including work already present at the start. No staging, commit, push, merge or reset occurred. The SRS SHA-256 remained `f4125d76500e49df31cb978379110394fd9c89a5d4b8c40fabc14bcbb344cd17`.

## Recommended next task

Provision one authorized Android and one authorized iOS device, the toolchains above, and the approved staging Firebase/APNs identity and token store. First record one provider-to-device-to-human acknowledgement per OS, with logout and rotation. Then provision an enrolled gateway and a second supported device for each native relay path, and complete the two-device offline SOS scenario before any field acceptance.

## Owner-authorized follow-up · 2 December 2026

The follow-up started on a clean `feature/phase-1` checkout at `5798435aa7be59b344c3d8e1666d6ff5977291a2`. It verified local tooling and regression results. The table above records the original Task 16 run.

### Build and operational evidence

| Workstream | Environment | Result |
|---|---|---|
| Android SDK and ADB | ARM64 macOS | **VERIFIED.** Installed Android CLI tools 22.0 after SHA-256 verification, SDK 36, Build Tools 36.0.0, NDK 28.2.13676358 and ADB 37.0.3. Gradle also installed SDK 35 and Android CMake 3.22.1 for the resolved JNI dependencies. Flutter Doctor passed the Android check with the installed Azul JDK 17.0.18 and accepted SDK licenses. ADB listed zero physical Android devices. [SDK tools download and checksum](https://developer.android.com/studio#command-tools) |
| Android emulator | ARM64 macOS | **BLOCKED** by available disk space. Emulator 37.3.10.0 installed and reported its version. The image download was paused, and the newly installed emulator package was removed after the volume ran out of space. Existing AVD files were preserved. No AVD was created or booted. |
| Android debug build | Isolated build directory | **VERIFIED.** The application module now applies the Kotlin plugin already declared in settings. The AGP, Gradle and Kotlin pins stayed at 9.1.0, 9.3.1 and 2.4.0. The first corrected build exhausted disk space during native library packaging. The retry completed in 75.8 seconds after the space and memory changes below. APK Signature Scheme v2 verified. Package `com.disastermanagement.mobile_app` targets API 36, declares `MainActivity` and contains the ARM64 Flutter engine. |
| iOS and CocoaPods | ARM64 macOS | **VERIFIED** for CocoaPods 1.17.0. **BLOCKED** for iOS compilation and simulators. Only Command Line Tools are selected. `xcodebuild -version` requires full Xcode, `xcrun simctl list devices` could not find `simctl`, and Flutter's simulator build could not configure the iOS target. The Runner project and shared scheme are present. The App Store inspection timed out. After the APK was retained and its intermediate files removed, the Mac had 3.1 GiB available and no separate installation volume. [Apple Xcode installation](https://developer.apple.com/xcode/resources/) |
| Firebase and APNs | Host contracts and disposable MySQL | **VERIFIED** at exercise scope. The existing FCM adapter contract tests and the synthetic token lifecycle passed. **BLOCKED** for staging. No authorized staging project configuration, FCM sender identity, APNs signing identity, protected live token store or registered device was available. The exercise worker uses synthetic tokens, and the HTTP v1 adapter has no live worker binding. Observed live provider acceptances, device receipts and human acknowledgements were all **0**. |
| Camera, BLE and Wi-Fi | Physical Android and iOS | **BLOCKED.** No supported physical device was available on the host. Camera capture and permission transitions, BLE and Wi-Fi transfer, and native reboot recovery have zero physical runs. Native relay and gateway enrollment also require implementation and verification under OD-05. |
| Offline SOS | Flutter host with Express and disposable MySQL | **VERIFIED** at host integration scope. An encrypted queue reopened and recovered the original SOS and two-photo report after their first commit responses were dropped. Both retries were read back as one committed record each. **BLOCKED** for the enrolled two-device radio handoff, peer receipt, central commit from B or gateway, and readback on A. |

### Regression rerun

| Suite or build | Actual result |
|---|---|
| Backend standard | 224 passed, 0 failed, 8 opt-in skipped. The eight guarded integration files ran separately below. |
| Flutter standard | 132 passed, 0 failed, 1 opt-in skipped. The opt-in host recovery ran separately below. |
| Dashboard and Python | 43 dashboard and 9 Python tests passed. |
| Builds and analysis | Express TypeScript build, Admin and Rescue dashboards, and isolated Flutter Web build passed. Flutter analyzer reported zero issues. |
| Socket-only MySQL | Report sync, jurisdiction, wallet, push lifecycle, and faculty workflow each passed 1/1. The faculty fixture exercised authenticated Python inference using the preserved CLIP snapshot and all 33 existing migrations. |
| Guarded MySQL | Readiness 1/1, credential migration 1/1, and A4 registration 6/6 including its five nested tests. Readiness and credentials used dedicated migrated and fresh schemas with the two required historical migrations. A4 used a separate fresh schema with all current migrations. |
| Host offline recovery | 1/1. The existing Flutter test sent synthetic SOS and JPEG/PNG evidence to the real loopback API and verified replay and readback. |

The first connected test attempts exposed fixture setup issues. The faculty model opt-in, jurisdiction staging flag and ground-report flag had to be enabled for their corresponding tests. The guarded A4 fixture was recreated on a local instance with binary logging disabled for the disposable server because the role-scoped migration account could not create triggers with default binary logging. Reruns passed on fresh fixtures with the original assertions.

### Reproduction and traceability

- Set `JAVA_HOME=$(/usr/libexec/java_home -v 17)` and `ANDROID_HOME="$HOME/Library/Android/sdk"`. Add `$JAVA_HOME/bin` and `$ANDROID_HOME/platform-tools` to `PATH`. Use `flutter doctor -v`, `adb devices -l` and `flutter build apk --debug --no-pub --target-platform android-arm64` after package resolution. The Flutter command installs the ignored Gradle wrapper launcher in a fresh checkout.
- On this 8 GiB Mac, the retry used `-Xmx2048m -XX:MaxMetaspaceSize=768m -XX:ReservedCodeCacheSize=256m`, two Gradle workers, no reusable daemon and in-process Kotlin compilation in the isolated copy. The repository retains its existing Gradle memory settings.
- The 83 MiB debug APK was retained at `/tmp/resq-owner-builds/resq-safe-arm64-debug.apk`. Its SHA-256 is `4eb31a1e7afe8cb60a1cab2a44754acfa907d3138b5f3ea20f0c2937717c5f77`. Reproduce signature validation with Android Build Tools 36.0.0 `apksigner verify --verbose` and inspect the package with `aapt2 dump badging`.
- With space for an emulator, a system image and virtual-device storage, install `emulator` and `system-images;android-34;default;arm64-v8a` with `sdkmanager`, create a separate AVD with `avdmanager`, and install the APK after `adb shell getprop sys.boot_completed` reports 1. Start the app and capture the foreground activity and any crash log. Use a Google APIs image for emulator tests that require Play services.
- Follow the [host queue recovery runbook](DEMO_RUNBOOK.md#task-16-host-queue-recovery-rehearsal) and [guarded jurisdiction run](TASK_14_OPERATIONAL_READINESS.md). Build Express with `npm run build`, then run the normal backend and dashboard `npm test` scripts and `flutter analyze --no-pub` and `flutter test --no-pub` in the Flutter project. Run `python3 -B -m unittest discover` from the model directory.
- Use a fresh private fixture for each socket-only MySQL run. Use the existing runbook's [wallet flags](DEMO_RUNBOOK.md#inspect-a-ground-report-reward), `RUN_REPORT_SYNC_MYSQL=true` for report sync, and `RUN_PUSH_EXERCISE_MYSQL=true COMMUNICATION_ENABLED=true` for push. For faculty, enable the documented demo feature flags plus `RUN_FACULTY_DEMO_TEST=true RUN_FACULTY_MODEL_TEST=true` and run with the authenticated local model service. The guarded readiness, credential and A4 files document the expected schema names, server UUID, login and migration gates.
- Use the [physical procedure above](#exact-prerequisites-and-physical-test-procedure) once the authorized devices and staging identities are available. Collect per-OS provider record ID, authenticated device receipt, and user acknowledgement separately. Collect the original submission ID and the A, B and gateway or backend timestamps for each radio path.

All **223 approved requirement IDs** have individual mappings in the [SRS traceability report](SRS_REQUIREMENT_TRACEABILITY.md). Their definition rows match revision 1.4 byte for byte and the SRS file matches the recorded SHA-256. Strict compliance remains **11/223 (4.93%)**. Native-device, Firebase staging and relay evidence remain open.

### Changed files

- [Android application Gradle configuration](../../mobile-app/android/app/build.gradle.kts)
- [SRS requirement traceability](SRS_REQUIREMENT_TRACEABILITY.md)
- [Project progress](../../PROJECT_PROGRESS.md)
- [Task 16 acceptance](TASK_16_ACCEPTANCE.md)

All four files are working-tree changes. The tool installations were outside Git and all database migrations ran in disposable fixtures.
