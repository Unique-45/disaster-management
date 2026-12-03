# ResQ-Safe 360 faculty demonstration

The walkthrough uses a dedicated MySQL server with networking disabled, generated demo accounts, and three application surfaces on loopback. Use synthetic exercise descriptions and locations.

## Start the local demo

Required tools are Node.js with npm, MySQL 8.4 binaries (`mysql`, `mysqld`, and `mysqladmin` on PATH), Flutter with Web support, Python 3.13 with the compatible model packages, and a browser. Run from the repository root:

```bash
npm --prefix backend ci
npm --prefix dashboard ci
(cd mobile-app && flutter pub get)
bash backend/scripts/demo-env.sh
```

The model service checks for scikit-learn 1.7.2, which matches the saved artifacts. If the compatible packages are missing, create an isolated environment and point the startup command to it:

```bash
python3 -m venv /tmp/resq-ai-faculty
/tmp/resq-ai-faculty/bin/python -m pip install -r resq_ai_demo/requirements.txt
export RESQ_AI_PYTHON=/tmp/resq-ai-faculty/bin/python
```

The setup command prints the absolute path of its new `demo.env` and `accounts.json`. It generates a private temporary directory, initializes socket-only MySQL, deploys the versioned migrations, and creates the synthetic accounts and two teams. It creates new data each time. Set `DEMO_ENV` to the path printed for the database you want to reuse:

```bash
DEMO_ENV=/tmp/resq-faculty.XXXXXXXX/demo.env
bash backend/scripts/demo-start.sh "$DEMO_ENV"
```

The startup command builds and runs all three surfaces. Its environment supplies `DATABASE_URL` (temporary MySQL socket), a generated `JWT_SECRET`, `RESQ_LOCAL_DEMO=true`, `A4_PUBLIC_REGISTRATION_ENABLED=true`, and `PORT=3030`. The startup script also generates a per-run shared secret, launches the authenticated FastAPI model adapter on loopback port 8001, and sets `RESQ_AI_ORIGIN` and `RESQ_AI_SHARED_KEY` for Express. Each dashboard proxies through its own same-origin Next.js server. The Flutter browser build uses `BACKEND_URL=http://127.0.0.1:3030/api`. Check the backend with `curl -fsS http://127.0.0.1:3030/api/ready`; the body should report `ready` and the `X-A4-Readiness` response header should report `ready`.

| Surface | Address | Sign-in email |
|---|---|---|
| Flutter Citizen | http://127.0.0.1:3003 | `citizen@resq-demo.invalid` (requester), `helper@resq-demo.invalid` (contributor) |
| Admin Dashboard | http://127.0.0.1:3001 | `admin@resq-demo.invalid` (review, verification, assignment, assistance), `reviewer@resq-demo.invalid` (independent reward correction), or `operator@resq-demo.invalid` (restricted operations and final resolution) |
| Rescue Team Dashboard | http://127.0.0.1:3002 | `rescue@resq-demo.invalid` (Demo Flood Response), `reserve@resq-demo.invalid` (unassigned team for scope check) |

Look up passwords in the generated `accounts.json` using the portion of the email before `@`. Protect the file and use it only for the local demonstration. The launcher captures verification messages for synthetic addresses in the fixture’s private `mail/` directory. A third successful citizen sign-in revokes the oldest of the two existing sessions. Sign-out revokes its own session. Sessions expire after eight hours. Clients keep the session in memory, so restarting Flutter or reloading a dashboard requires sign-in again.

## Rehearse the two required workflows

With the stack running, execute the following from the repository root in a second terminal. The check creates a synthetic citizen and two exercise records in the selected demo database. It exercises both Next.js proxies, makes an independent Admin activation, checks the citizen profile, and signs out its sessions.

```bash
node backend/scripts/demo-check.mjs "$(dirname "$DEMO_ENV")"
```

If the ports are already occupied, preserve the running checkout and its generated Next.js and Flutter assets. Start the launcher in a separate copy of the implementation with its own build directories and dependencies. Set the same offset in the launcher and check terminals. For example, `RESQ_DEMO_PORT_OFFSET=11000` uses citizen 14003, Admin 14001, Rescue Team 14002, Express 14030 and FastAPI 19001.

1. For registration, open **Create exercise account** in Flutter. Enter a unique address ending in `@resq-demo.invalid` and a password of at least 15 characters. The presenter privately opens the corresponding JSON message in the fixture’s `mail/` directory. Enter its token in Flutter. Sign in as Admin, open **Account directory**, refresh and activate the verified exercise address. The citizen can now sign in. Open **User profile**, change the display name and reopen the profile to confirm it persisted.
2. For the observation workflow, use **Ground reports** in Flutter. Enter 10–2000 characters and select one to five synthetic JPEG or PNG photographs. In Admin **Ground reports**, open it, open each photograph, choose **Verify genuine**, record usefulness, enter internal notes and a contributor-visible explanation, and save. In Flutter, refresh ground-report history and read the human decision. Model assessment can finish separately.
3. For the SOS workflow, grant browser location permission at a controlled exercise location. Tap **SOS**, then confirm within five seconds. Once the receipt appears, open that incident in Admin, record **Under review**, then **Verified** after checking the location, and assign **Demo Flood Response**. In the Rescue Team Dashboard, acknowledge, then record **en route**. Refresh **My Reports** in Flutter and open the same server ID to see the status. Repeat with location permission denied to demonstrate intake without coordinates. Assignment requires an established location.

The launcher checks the Python environment before startup. When compatible packages are missing, the model panel reports unavailable and human review and rule-based emergency intake remain usable. To reproduce the model evaluation and retained failure-path assertions, use the commands in the [sprint verification report](SPRINT_VERIFICATION.md).

## Present the connected workflow

1. Sign in to Flutter as **Citizen**. Open **Write a detailed report**. Use a synthetic description such as “Faculty exercise — floodwater blocking the north gate.” Set **Flood**, choose **High**, open **Manual Coordinates** and enter `19.076` latitude and `72.8777` longitude. Select **Save**, then submit and wait for **Report Received by Server**. Open **My Reports**.
2. Sign in to **Admin Dashboard** as **Admin** and open **Incidents**. Refresh, select the new flood report, and compare its client and backend timestamps. Set **Under review**, then **Verified**, with exercise reasons. Open the same detail after each change if needed.
3. In the verified incident, choose **Demo Flood Response** and select **Assign Rescue Team**. This records an assignment and leaves team acknowledgement pending.
4. Sign in to **Rescue Team Dashboard** as **Rescue Lead**. Refresh, open the assignment, review the synthetic coordinates, select **Acknowledge assignment**, then **Record en route**. Admin refresh and citizen **My Reports** show **In progress**. The Reserve Lead account cannot see this team's assignments.
5. In Citizen, tap **SOS**, observe the five-second countdown, and tap again to confirm. A missing permission or GPS fix produces **Location unavailable**. Demo a second attempt by selecting **Cancel SOS**, or wait for expiry. A report without an established location can be reviewed but cannot be geographically verified or assigned. The manual flood report remains the assignment example.
6. Sign in a second citizen window as **Community Helper**. In Citizen's **Get help**, create a **Drinking water** request for 12 units using “Demo ward” as the general area. In the Helper's session, create a matching offer for at least 12 units.
7. In Admin **Assistance & rewards**, refresh and create a match. Optionally enter the verified flood incident ID for team visibility. The Helper refreshes and selects **Accept match**, **Start assistance**, and **Submit completion evidence**. The requester refreshes and selects **Confirm received help**. Admin refreshes, selects **Verify**, adds the synthetic evidence reviewed, and records the decision.
8. Open **Rewards** in the Helper's Flutter session. The ledger should show one **+25 points** transaction, **First Contribution**, and achievement progress. Refreshing or replaying verification preserves the single transaction. The ledger uses a local exercise policy and recognition points. Optionally enable **Share my points** to put the Helper on the local leaderboard under a generated alias, then turn it off.
9. Rescue can record arrival and use **Recommend resolution** after entering field evidence. In Admin, sign in as **Operator**, open the current recommendation and enter a reason before approving it or returning it for more evidence. Check the citizen's resulting status.
10. Open Admin **Risk predictions**. In **Report Validation**, keep the sample synthetic text, confirm it is synthetic, and select **Run Report Validation**. In **Incident Priority**, use Flood, severity 4, 12 affected people, and 1 competing incident. Confirm the values are synthetic and select **Run Incident Priority**. Compare each result's label, model score, input features, prediction time and artifact fingerprint. These are advisory scores from models trained on simulated data.

The startup command loads `resq_ai_demo/validator.joblib` and `priority.joblib` without retraining. Report validation uses the existing character TF-IDF and logistic regression pipeline. Priority uses the existing random forest with integer-encoded category in the order Flood, Fire, Earthquake, Accident, Medical, followed by severity, affected people and competing incidents. The demo does not send incident database records to Python. It presents local sample inference without running the separate rule-based team ranking or reinforcement learning. Run `(cd resq_ai_demo && "${RESQ_AI_PYTHON:-python3}" -B -m unittest -v test_all)` for the component checks. The Model 2 fusion, Model 3 ranking and Model 4 route exercise use the isolated prototype.

## Demonstrate offline storage on Android

The browser client requires a backend connection for submission. Use a native Android debug build for the durable queue. A compatible Android SDK, authorized device or emulator, and location settings are required.

- Emulator from the repository root: `cd mobile-app && flutter run -d <android-device-id> --dart-define=BACKEND_URL=http://10.0.2.2:3030/api`.
- USB-connected Android device: run `adb reverse tcp:3030 tcp:3030`, then `cd mobile-app && flutter run -d <android-device-id> --dart-define=BACKEND_URL=http://127.0.0.1:3030/api`. Debug-only Android settings allow HTTP to the local development addresses. List IDs with `flutter devices`.

Sign in while connected. In **Settings**, turn the connection simulation switch off and submit a synthetic detailed report. Open **My Reports** and confirm that the app says it is waiting to sync. Close the app, restore connectivity, reopen, and sign in to the same account. On startup and every 20 seconds while the app is open, the queue attempts eligible synchronization. You can also toggle the connection simulation on or use **Sync now**. Verify the same report ID and original timestamp in Admin. The **Delayed receipt** label applies when reported and received timestamps differ by more than one minute.

The file queue uses an atomic app-private JSON write per account. To show the automated restart, network-failure and failed-write evidence, run `(cd mobile-app && flutter test --no-pub test/remote/authenticated_offline_queue_test.dart)`. A physical Android and iOS walkthrough is still pending. Bluetooth, local Wi-Fi relay, SMS, live push, durable browser storage, and offline submission of assistance listings are unavailable.

## Stop and reuse

Use Ctrl-C in the startup terminal. To stop only the matching disposable MySQL process as well, use the socket from the printed environment path:

```bash
mysqladmin --no-defaults --socket="$(dirname "$DEMO_ENV")/mysql.sock" -uroot shutdown
```

Bring up an existing demo MySQL instance with its original data directory and socket, or create a fresh test instance with `demo-env.sh`. Keep the presentation database separate from databases used for automated tests. See [Demo progress](DEMO_PROGRESS.md) for verified behavior and pending requirements.

## Weather, area alerts, ground reports and nearby assistance

Provision a fresh disposable fixture for the walkthrough. Use the path printed by the first command in the second command.

```bash
bash backend/scripts/demo-env.sh
FORECAST_PROVIDER=open-meteo bash backend/scripts/demo-start.sh /tmp/resq-faculty.XXXXXXXX/demo.env
```

The demo launcher applies any missing migrations to its validated socket-only fixture before building. It enables the local ground-report service and in-app SOS inbox, and builds Flutter with `RESQ_LOCAL_DEMO` and `RESQ_GROUND_REPORTS` enabled. The existing Citizen App, Admin Dashboard and Rescue Team Dashboard use ports 3003, 3001 and 3002 respectively. Express uses 3030 and the private model service uses 8001. Existing demo accounts come from the fixture’s private credential file.

1. Sign in as a citizen. Open **Alerts**. The external warning feed displays unavailable when no authorized feed is configured. Open **Local weather** and choose a location or enter coordinates. Use a public location for a forecast walkthrough. Read the Open-Meteo source, model time and last update.
2. In the Admin Dashboard, open **Disaster alerts**. Create a draft with a synthetic area centered on the test location. Publish it, then use **Area disaster alerts** and **Use current location** in Flutter. Open the item to view details. Resolve it in Admin and observe the changed status on the next feed check. The demo marking stays visible.
3. Open two separate signed-in citizen browser profiles and grant browser geolocation permission for controlled positions within 5 km. Keep the helper app open so its foreground fix stays fresh. Open **Nearby emergency inbox** in the helper. In the reporter, arm Quick SOS, allow the GPS preparation to complete inside the five-second window, and confirm. Verify the incident receipt, then open and respond to the entry in the helper’s inbox. Check the reporter’s Incident Details, Admin incident view and assigned Rescue Team view. A position that is late or unavailable still allows emergency reporting. Device push is unavailable in this setup.
4. Submit a synthetic ground observation with a small JPEG/PNG through **Ground reports**. In the Admin Dashboard, open the observation, compare the advisory text and per-photo findings with the images and enter a human decision with a note. Link it to a verified incident to show the text summary on its active team assignment.
5. Use **Request supplies for this incident** or the helper’s **Create assistance offer** action. Admin matches compatible records after the linked incident is verified. Follow the existing acceptance, fulfillment, independent verification and points workflow.

See the [implementation progress and contracts](IMPLEMENTATION_PROGRESS.md) for exact test evidence, provider setup and remaining gates.

## Asynchronous intelligence and SOS triage

The launcher applies the intelligence migration to its isolated fixture and enables the worker with `EMERGENCY_TRIAGE_ENABLED=true`. Follow the startup commands above to load the new build. If a prior demo uses the same loopback ports, stop its launcher before starting the updated one.

1. Submit a source-labeled synthetic ground report with a description and one to five photographs. The citizen receipt can show **Advisory assessment queued**. Refresh ground-report history to see completion or failure. In Admin **Ground reports**, refresh and open the report to see Model 1 findings, limitations, comparison and attempt history. Admin can verify, reject, request further evidence or requeue an unsuccessful assessment.
2. Confirm a synthetic Quick SOS. Open the committed incident in Admin **Incidents** and check **Advisory emergency triage**. The initial priority is visible before the worker's assessment. Nearby inbox creation has its own worker. Follow the usual authorized verification and assignment steps, then open the assigned incident in the Rescue Team Dashboard.
3. For a verified location, use **Check area weather** on either dashboard, and inspect the separately labeled counts and platform alerts. These are observations and published alerts. Area scoring remains unavailable. Ground-report review does not award or deduct points in this build.

## Ground-report decisions and contribution points

1. In Admin **Ground report review**, inspect the advisory findings and evidence. Choose **Unable to verify**, **Request further evidence** or a supported final decision. To **Confirm report as false**, enter internal evidence and a separate explanation suitable for the contributor. Save the decision and refresh the citizen’s ground-report history to see its reason. The ground-report points policy is disabled.
2. To demonstrate a wallet change, use the existing assistance request/offer workflow. After recipient confirmation, have an independent Admin verify fulfillment and enter the contributor-facing explanation. The helper’s **Contribution rewards** history shows the match reference, public reason and 25-point exercise credit. The Admin ledger also shows its associated incident when one exists. A different authorized Admin can reverse the credit with a reason. Both entries remain in the history.

## Task 4 deployment and recovery checks

Use Node.js 22, MySQL 8.4, Flutter with Web support and Python 3.13. Provision a new disposable fixture as above. Task 4 uses offset 12000. Both dashboard rewrites are built with `RESQ_BACKEND_ORIGIN`, so rebuild if the backend address changes. Flutter’s `BACKEND_URL`, `RESQ_LOCAL_DEMO`, `RESQ_REGISTRATION` and `RESQ_GROUND_REPORTS` are build-time defines.

| Configuration | Use |
|---|---|
| `DATABASE_URL`, `JWT_SECRET`, `PORT`, `NODE_ENV` | Express startup. Supply secrets from the runtime environment and use a scoped database principal outside the exercise. |
| `RESQ_LOCAL_DEMO`, `RESQ_CITIZEN_PORT`, `RESQ_DEMO_MAIL_DIR` | Loopback exercise settings created by the launcher. It checks the fixture schema, data directory and disabled TCP networking before configuring migrations. |
| `A4_PUBLIC_REGISTRATION_ENABLED`, `A4_ABUSE_HMAC_KEY`, `A4_TRUSTED_PROXIES` | Registration configuration. The launcher supplies the private exercise transport. A hosted verification provider needs a verified sender, approved transport and trust configuration. |
| `RESQ_AI_PYTHON`, `RESQ_AI_ORIGIN`, `RESQ_AI_SHARED_KEY` | The private faculty FastAPI service. The launcher sets the origin and key. Use the pinned Python requirements. |
| `FORECAST_PROVIDER=open-meteo`, `WEATHER_API_URL`, `ROUTING_SERVICE_URL` | Opt-in forecast, external weather alert client and routing adapter. Apply issuer, coverage, data rights and approval requirements before operational use. |
| `GROUND_REPORTS_ENABLED`, `NEARBY_INBOX_ENABLED`, `EMERGENCY_TRIAGE_ENABLED` | Local incident features enabled by the exercise launcher. |

The launcher runs Prisma generation and `prisma migrate deploy` on the fixture, builds Express with `npm run build`, and runs `node dist/server.js`. It builds the dashboards with `npm run build` and `npm run build:rescue`, then starts both with `next start`. Flutter uses `flutter build web` and the local static server. Python uses `python3 -B -m uvicorn private_api:app`. The launcher supplies the correct directories, flags and bindings.

For a local backup rehearsal, provision a dedicated disposable fixture, populate it with the integration scenario, and confirm its data-directory identity and disabled TCP networking. Run the following against that fixture only. Keep the dump in the private fixture directory.

```bash
FIXTURE="$(dirname "$DEMO_ENV")"
umask 077
mysqldump --no-defaults --socket="$FIXTURE/mysql.sock" -uroot \
  --single-transaction --order-by-primary --skip-dump-date --hex-blob \
  --set-gtid-purged=OFF resq_faculty_demo >"$FIXTURE/exercise-backup.sql"
mysql --no-defaults --socket="$FIXTURE/mysql.sock" -uroot \
  -e 'CREATE DATABASE resq_restore_check CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
mysql --no-defaults --socket="$FIXTURE/mysql.sock" -uroot resq_restore_check <"$FIXTURE/exercise-backup.sql"
```

Compare source and restored tables, constraints, migration checksums, histories, unique receipts and ledger entries. Record elapsed restore time and retained records if using a recovery-target rehearsal. For startup failures, check for occupied ports, MySQL `init.log` and `server.log`, both dashboard proxy readiness URLs, the Flutter bootstrap and the model health probe. Provider failure can leave optional outputs unavailable while intake continues. See the [acceptance report](FINAL_ACCEPTANCE_REPORT.md) for the tested scope and production gates.

## Citizen password recovery and active sessions

The launcher applies migration `9g_add_citizen_password_recovery` in a disposable fixture. Choose **Forgot password?** in Flutter, enter an active citizen’s verified exercise email, and find the private mailbox entry whose purpose is `password-reset`. Use the latest token within 15 minutes, set a new password and sign in again. Recovery revokes both prior citizen sessions. Use a temporary exercise account when following this walkthrough so the seeded credentials remain usable for future rehearsals.

From **User profile**, open **Active sessions**. The current session is labeled. Signing out another session revokes it immediately. Use regular **Sign out** for the current session.

The runbook’s `demo-check.mjs` creates a temporary citizen, exercises recovery and session revocation, and leaves the seeded credentials usable. Hosted password recovery requires a configured approved verification transport with explicit support for password-reset mail.

## Citizen sessions after DD-01

New citizen sign-ins issue a 15-minute access JWT and a refresh session with a seven-day absolute expiration. Existing sessions can finish their original lifetime. A fresh sign-in enables refresh. Staff dashboard session behavior is unchanged.

- The local Flutter Web launcher uses `127.0.0.1` for the page and API on separate ports. Use the printed citizen URL. Hosted deployments must use HTTPS, a same-site backend, and the exact citizen page origin in `RESQ_CITIZEN_WEB_ORIGIN`. Set cookie access and CORS only for that configured origin. Refresh secrets use the `__Host-resq_refresh` cookie. The browser retains the access JWT in memory and restores the session after reload.
- Android stores only authenticated ciphertext in its private, no-backup directory and protects the key with Android Keystore. iOS uses this-device-only Keychain storage when unlocked. A native restart needs a backend connection to validate and rotate the stored credential before it opens the citizen workspace. Native release builds require an HTTPS backend. Native debug builds accept the configured loopback and Android emulator addresses.
- If native sign-out cannot reach the backend, the app clears its local credential and says revocation could not be confirmed. Reconnect before signing out a browser session so the server can clear its HttpOnly cookie.
- The losing request in a refresh race receives HTTP 401. A consumed token cannot refresh again. A concurrent sign-out can still revoke that session when the caller also proves possession of the matching access token. If a rotation response is lost and no new credential can be recovered, sign in again.

## Task 7 disaster intelligence exercises

The launcher enables the synthetic workbench and restricted missing-person exercise on the disposable database. In **Risk predictions**, an Admin can use the intelligence workbench without any external provider credentials. Generate fresh exercise inputs from the repository root:

```bash
node backend/scripts/intelligence-fixture.mjs area > /tmp/resq-area-exercise.json
node backend/scripts/intelligence-fixture.mjs matching > /tmp/resq-matching-exercise.json
```

- In **Area evidence assessment**, upload the area fixture, evaluate it and check the saved history. Changing the hazard flag to false produces no elevated signal under this rule. Changing coverage to truncated or removing a reviewed independent contributor makes this fixture unavailable. These results are limited to a synthetic 5 km grid and never appear in the citizen alert feed.
- In **Rescue team eligibility and ranking**, upload the matching fixture. Remove route evidence and evaluate again to see the recommendation withheld. Both evaluations leave rescue assignments untouched.
- In **Ground reports**, Admin can request more evidence and enter an explanation visible to the reporting citizen. In Flutter, refresh **Ground reports**, select **Add evidence** on that request, and submit a linked follow-up using the original category. An unrelated citizen cannot create a response.
- In the missing-person exercise, use **Settings → Missing-person exercise** in Flutter and submit synthetic aliases such as `exercise-traveler-01` and `exercise-north-sector`. In Admin, use the case panel under **Risk predictions** to assign an active exercise team. In the Rescue Team Dashboard, open its missing-person panel, load assignments and report a sighting using a synthetic reference. In Admin, review the pending sighting, confirm the match and record closure. The citizen can refresh the case from Settings. The exercise accepts identifiers only and has no real-photo, public-search, notification or disclosure pathway.

Verify provider provenance before enabling any operational routing. Flutter’s route adapter now consumes the Express contract and returns unavailable without geometry when no route service responds. The live hazard map keeps routing disabled pending approved road data and acceptance.

## Task 9 assistance, relief and compensation exercise

- In **Assistance & rewards**, use the existing citizen request, volunteer offer and completion workflow. For an unreachable recipient, one Admin records alternative evidence and enters the account ID of the independent reviewing Admin. That reviewer opens the match history and records the decision. The match history shows both actions. An unable-to-verify decision closes the review without posting a credit. Use **Load older transactions** in contributor rewards or Admin to page the same ledger.
- In Flutter **Settings → Relief & recovery exercise**, submit a relief application with a synthetic reference, area, unit, category and quantity. In Admin **Relief & recovery**, enter a stock count with the same category, area and unit. Assign a different Admin as reviewer using the case assignment form. The reviewer approves the need from **My review queue**. The stock owner or a separately delegated case-and-stock custodian reserves stock. Record handover, refresh the case in Flutter, open it and confirm receipt with an exercise reference. Reconcile in Admin.
- In the same Flutter exercise, submit a compensation application. The assigned reviewer can request evidence or record a decision with a separate applicant-visible reason. The owner chooses a synthetic text file, checks the version receipt and resubmits. To exercise an appeal, revoke the original reviewer grant and assign a different reviewer. Exercise approval does not establish financial eligibility or payment. The exercise accepts neither documents containing personal data nor amounts.
- Admin can create a dated recovery milestone linked to a verified incident. Its owner records start and submits evidence for closure. Assign a different Admin as reviewer to close it. The assigned Rescue Team can see scoped milestones while its incident assignment is active. Compensation cases and private evidence references are outside the Rescue projection.

## Task 10 protected exercise evidence

Use a newly provisioned socket-only exercise from `backend/scripts/demo-env.sh`. The private environment file holds a per-fixture encryption key. Older fixtures need their original key for any previously encrypted evidence. A missing or incorrect key prevents document retrieval. For synthetic text use a file such as `exercise.txt` containing `exercise-handover` with up to 8 KiB of lowercase exercise-prefixed lines.

- For Admin assignments, obtain the intended staff account UUID from its authenticated `GET /api/v1/auth/me` response. Open the case, select the duty, enter the account ID, exercise purpose and future expiry. Stock custody also requires an inventory record that the delegator owns and that matches the need. The same account cannot serve both duties on that case.
- From Flutter, open your own application under **Settings → Relief & recovery exercise**. Choose **Upload exercise document**, select the file and open its recorded version to preview. After a request for evidence, upload the new version and record **Resubmit**.
- In Admin, open **My review queue**, select the case and list its permitted documents. Preview or download a version. The delegating Admin can inspect assignment and access history and revoke the grant. Retry document retrieval as the former reviewer to see the access denial.
- For recovery, the milestone owner uploads **Assigned-team milestone evidence**. The active assigned Rescue Team can list and preview it from that milestone. For missing-person exercises the Admin responsible for the current search assignment reviews the protected sighting reference.

## Task 11 communication exercise

1. Use the existing disposable faculty database provisioner and launcher above. The launcher sets `COMMUNICATION_ENABLED=true` and `RESQ_LOCAL_DEMO=true` on the local backend. The two additive migrations must be applied before startup.
2. Sign in to Flutter as a fixture citizen and submit a Quick SOS. Keep its backend receipt. In the Admin communication inbox, open the urgent SOS and acknowledge it. The citizen can see the authority acknowledgement in Settings → Communication inbox. The incident keeps its existing workflow status until an authorized person changes it.
3. Use the existing human review and assignment workflow. Sign in to the assigned Rescue Team and inspect its communication inbox. Acknowledge the assignment using the field action. The citizen can retrieve the team acknowledgement. Marking a message read only records the inbox action.
4. Disconnect a dashboard and reconnect, then refresh communication or use Older notifications. A dashboard polls every ten seconds. The Admin summary shows exercise processing and recorded provider attempts. An empty attempts list is expected without a registered fixture binding.
5. The local device-binding API accepts an explicit permission grant and synthetic token. The integration test exercises outage, retry, provider acceptance, device receipt and invalid-token handling. Ordinary browser use does not register a device or send an OS notification.
6. On a supported native build with a previously authenticated account and available secure storage, create an offline SOS or queue eligible ground evidence or a community listing. Inspect pending work before reconnecting. Keep the same account and logical submission ID when retrying. A backend receipt confirms persistence. Device or peer delivery requires separate evidence. Flutter Web requires connectivity. Native steps remain a device acceptance procedure.

## Task 12A ground-report walkthrough

1. Provision a fresh socket-only fixture with the existing demo instructions. The seeder grants ground review to the two designated fixture Admins. An upgraded older fixture keeps historical data and denies review until an authorized fixture administrator provisions the new grant. Use synthetic photos only.
2. In **Ground reports**, enter a description, optionally set observation time and capture location, then select 1–5 JPEG or PNG files. Use **Photograph** to preview or the remove button to change the set. Limits apply to selected bytes before encoding. Individual files must fit within 600,000 bytes and 12,000,000 pixels. The entire set must fit within 3,000,000 bytes.
3. Submit on Flutter Web with connectivity. On a supported native client, find unconfirmed submissions in **Communication inbox → Pending submissions**. Retry the original after interruption. Use **Correct report** on a validation rejection to restore the text and photos, replace a failed photo and submit under the original ID. Physical-device background behavior needs a separate acceptance run.
4. In the Admin desk, open the report and each active photograph. Check integrity references, provenance and observation time. Request further evidence with a citizen-visible reason or enter an independent decision and private rationale. A clarification may reuse the existing photo set. A media response supplies a complete replacement set. Review earlier versions in the same desk. The citizen sees the decision through report history and the enabled exercise inbox.

## Task 12B · Reviewing Model 1

Use the Task 12A synthetic intake walkthrough. Prepare the pinned CLIP snapshot and Python dependencies using the [AI instructions](../../resq_ai_demo/README.md). Start the normal local launcher with that interpreter in `RESQ_AI_PYTHON`. Open **Admin → Ground reports → Open report → Model 1 assessment history**. **Refresh assessments** shows the current evidence revision, every recorded attempt, the submitted text classification, each photograph’s result and quality, combined observations, relative prompt scores, limitations and model fingerprints. Open the original report’s review photographs to inspect the evidence. Save an independent decision through the existing form.

After completion or failure, **Request reassessment** queues another generation for the current submission. Earlier attempts remain available, including failures. A text-only clarification uses the photo set active at that evidence revision. Use `RESQ_CHECK_GROUND_MODEL=true` when running the existing HTTP smoke script to require a completed real image assessment through the Admin proxy.

## Inspect a ground-report reward

Sign in as a scoped Admin, open **Ground reports**, and select a report. Read the human review, reward eligibility, policy state and daily count. The normal fixture reports disabled issuance, including after an eligible verification. Sign in as the reporting citizen and tap the submitted report for the decision. Open the Community Assistance wallet for posted history. A reversal carries a separate entry.

To reproduce the authorized synthetic positive case, provision a **fresh** socket-only fixture with `bash backend/scripts/demo-env.sh`. From `backend`, source the exact private environment file printed by the script and run the following command.

```sh
RUN_GROUND_REWARD_EXERCISE=true COMMUNICATION_ENABLED=true GROUND_REPORTS_ENABLED=true node --import tsx --test tests/integration/ground-rewards.mysql.test.ts
```

The test requires one initial disabled policy record and verifies the socket, database name, private data directory and disabled TCP networking before inserting its test approval. It appends a disabled decision on exit. The application has no activation endpoint or enable flag.

For a future authorized deployment, restrict the application principal to SELECT on the policy register. An authorized change administrator must verify owner approval and the references for published terms, reconciliation and appeals, obtain the seed-row lock with SELECT FOR UPDATE in a transaction, append the attributed decision with its effective date and version, and commit. Follow the same lock protocol for suspension. Preserve the prior entries. Provisioning production roles and executing a real change remain pending.

## Task 13 · SOS follow-up and resolution review

Open a committed Quick SOS in **My Reports → View incident**. Enter a synthetic update in **Reporter updates** and submit it while connected. Check the receipt and read the update from the same incident in the Admin Dashboard. Review availability depends on exercise mode. Use a second citizen account to confirm that another user's follow-up is inaccessible.

In the Rescue Team Dashboard, bring the assignment to **On scene** and submit a resolution recommendation with a reason and field evidence. In the Admin Dashboard, sign in as **Operator**, open the current recommendation and record the review reason. Return a recommendation to request more evidence, or approve it to resolve the incident. Check the citizen's incident status after each decision.

The launcher continues to provision Express workers, both Next.js dashboards and Flutter Web from one private MySQL fixture. The authenticated faculty FastAPI service is enabled when the selected Python interpreter passes the dependency check. Use the documented setup at the top of this runbook and check **Backend readiness** before connecting clients.

## Task 16 host queue recovery rehearsal

Use a fresh socket-only exercise fixture from `backend/scripts/demo-env.sh`. Use its environment with the existing demo launcher. Record the backend port shown by the launcher. The Flutter test uses a separate temporary SQLite file and test key vault. Run the rehearsal within the fixture's submission limits.

Generate two synthetic photographs and run the opt-in host test from the repository root. Replace the example fixture path and use the backend port of that private demo.

```sh
export RESQ16_OFFLINE_FIXTURE=/tmp/resq-faculty.XXXXXXXX
export RESQ16_OFFLINE_PORT=3030
(
  cd backend
  node --input-type=module -e '
    import sharp from "sharp";
    const photo = sharp({create: {width: 16, height: 16, channels: 3, background: "#999999"}});
    const root = process.env.RESQ16_OFFLINE_FIXTURE;
    await photo.clone().png().toFile(root + "/task16.png");
    await photo.clone().jpeg().toFile(root + "/task16.jpg");'
)
(
  cd mobile-app
  flutter test --no-pub --reporter expanded test/integration/private_offline_recovery_test.dart
)
```

The test uses a seeded citizen credential directly from the private fixture file. Keep the fixture and its credentials out of Git. It submits a synthetic SOS and two photos via authenticated loopback HTTP, drops the first committed replies and checks same-body replay and account readback. Use the [Task 16 procedure](TASK_16_ACCEPTANCE.md#exact-prerequisites-and-physical-test-procedure) for native capture, physical offline relay and Firebase acknowledgement.

### Android-only Firebase prerequisite

The resumed Task 16 check verified the matching package and project in the file at the Android app path. The initial remediation below records the previous package mismatch.

In Firebase Console, open **Disaster Management → Project settings → General → Your apps**. Use the Android registration for `com.disastermanagement.mobile_app` in existing project `disaster-management-app1` (`988929170734`), or register that exact Android package in the same project if it is absent. Download that app's `google-services.json` to `mobile-app/android/app/google-services.json`. The supplied repository-root file is for `ResQ.Safe360.Android` and cannot be used for this build. [Android acceptance report](TASK_16_ACCEPTANCE.md#android-only-firebase-configuration-check--2-december-2026)

### Android Firebase staging rehearsal

1. Use an authorized staging backend and a freshly migrated database. Keep `COMMUNICATION_ENABLED=true`, `NEARBY_INBOX_ENABLED=true` and `ANDROID_FCM_ENABLED=true` in its protected environment. Set `ANDROID_FCM_TOKEN_KEY` to a stable, protected 32-byte value encoded as 64 hexadecimal characters. Supply Google Application Default Credentials authorized for FCM sends in project `disaster-management-app1`. Only the backend uses those credentials.
2. Build with `flutter build apk --debug --no-pub --target-platform android-arm64 --dart-define=RESQ_ANDROID_FCM=true` and the staging API build parameters. Use a Play-services Android device. Sign in with an authorized synthetic citizen, enable the OS notification permission and Emergency inbox channel, and establish a recent permitted location fix. Use another account to submit a synthetic Quick SOS nearby.
3. Record the committed SOS receipt, the scoped inbox entry, the FCM message ID and `acceptedAt`, the Android app callback and `deliveredAt`, and finally the explicit acknowledgement timestamp. Verify that a notification tap opens the inbox. Test foreground, background, permission denial, channel disablement, reconnect, cold start, reboot, token rotation, sign-out, and duplicate wake-ups. Keep location eligibility current before the SOS. Test offline queue replay separately from radio delivery.
4. Rehearse the migration on a disposable copy before activation. To suspend dispatch, disable `ANDROID_FCM_ENABLED` and retain the additive columns and history. Keep the token encryption key stable across instances during normal operation. A key replacement requires revoking affected encrypted bindings and re-registering devices. Preserve provider and receipt evidence during recovery.

See the official [Firebase Android message-priority and Doze procedure](https://firebase.google.com/docs/cloud-messaging/android-message-priority).

### Task 17 Android staging acceptance

1. Use the [Task 17 evidence matrix](TASK_17_ACCEPTANCE.md#phases-be--acceptance-matrix). Start with `adb devices -l` and record each authorized device's Android version with `adb -s <serial> shell getprop ro.build.version.release`. Verify the APK checksum and signature before installation. The Task 16 APK uses the default backend `http://127.0.0.1:3030/api`. For a private host staging backend on that port, use `adb -s <serial> reverse tcp:3030 tcp:3030` on each connected device. If an approved staging URL is required instead, build with `--dart-define=BACKEND_URL=<staging-url>` and `--dart-define=RESQ_ANDROID_FCM=true` and record the new APK checksum.
2. Enable the protected staging configuration in the preceding section. Use separate synthetic reporter and recipient accounts, and acquire a recent permitted location fix before the recipient is moved to the target app state. Include an out-of-range or stale-fix recipient control. Run Quick SOS with the assessment worker paused, verify the committed receipt and outbox processing, and then let assessment resume.
3. Record a correlation ID and independent timestamp for the SOS commit, nearby selection and outbox attempt, actual FCM message acceptance, Android callback and display, and explicit acknowledgement. Record missing evidence as unavailable. Never copy registration tokens, ADC contents, account credentials or precise location into the report. Use the same logical submission ID for offline replay and verify a single central record. Record duplicate registration, refresh, invalid-token handling, explicit revocation, and logout separately.
4. Test foreground, background, process termination, force-stop, restart, Android permission denial and grant, and network loss and recovery as separate scenarios. For Bluetooth LE and Wi-Fi Direct use compatible enrolled peers and record discovery, authorized connection, transfer, peer receipt and central replay separately after a native transport is available.

### Task 18 evidence boundaries

For an updated Task 18 APK, include a tap on a nearby SOS notification and check that it opens the matching scoped detail. Opening the detail must leave acknowledgement pending until the person explicitly acknowledges it. In a token refresh exercise, compare the old and new bindings and verify that only queued retry work transfers with its existing retry schedule. Preserve Task 17 artifact hashes when comparing outcomes.

The native BLE and Wi-Fi Direct channel can discover foreground candidates and negotiate OS links. A live relay exercise still requires enrolled peers, an authenticated transfer path and gateway custody under OD-05. Treat a candidate, a negotiated link, an encrypted local relay record and an authenticated central receipt as distinct pieces of evidence. [Implementation evidence and remaining integration](TASK_18_IMPLEMENTATION.md)

## Task 18 four-model rehearsal

Keep the standard local launcher for authenticated ground reports and model exercises. The [Python README](../../resq_ai_demo/README.md) explains how to run the isolated sample endpoints for Model 2 fixture fusion, Model 3 priority and eligible candidate preview, and Model 4 routing with A* comparison. The optional private forecast check requires an authorized user-agent identity and approved service use. Keep forecast source attribution visible and use the standard authorized alert workflow separately. See the [model contracts](../architecture/FOUR_MODEL_AI_ARCHITECTURE.md#model-api-contracts).

## Task 19 connected Phase 5 rehearsal

Use a private local demo database with migration `9zzz_phase5_assessments`. Keep the demo sender and database isolated. Set `RESQ_PHASE5_AREA=true` and `RESQ_PHASE5_WEATHER_FIXTURE=true` for the connected area exercise. The backend shares its existing private model origin and bearer key with FastAPI. Turn on the existing ground report, nearby inbox, triage and communication workers. Use `RESQ_PHASE5_MODEL3=true` to exercise private SOS advice. Only an approved routing origin and graph digest can supply candidate ETA evidence.

- Open a verified report in the Admin Dashboard. Link five distinct, current ground reports with corroborating conditions and a Model 1 v2 Correct advisory through the authorized review workflow. Choose **Assess reviewed evidence**. Review provider attribution and validity, then create the simulation draft. Sign in as a separate administrator to authorize it from Disaster alerts. Confirm the demo label and scoped in-app receipt on the existing Flutter surfaces.
- Supply current test readiness through the staff team endpoint and a simulated A* contract fixture. Submit Quick SOS. Confirm the independent nearby receipt and later staff advice. Assign through the existing authority flow and open the case on the separate Rescue Team Dashboard to see advisory priority.
- In the assigned case, use **Calculate training route** and then close the roads out of the training station. The route exercise displays the policy version, method and failure reason.
- With the above flags and a newly provisioned private MySQL fixture, run `RUN_PHASE5_MODELS_TEST=true node --import tsx --test tests/integration/phase5-models.mysql.test.ts` from `backend`. The test supplies scoped synthetic routing evidence and a controlled Model 1 worker result. Run the existing faculty test separately with a warmed CLIP snapshot to exercise real local inference against its saved artifacts.

Run `python3 -B evaluate_ground_task19.py` and `python3 -B evaluate_routes_task19.py` from `resq_ai_demo` to reproduce the model evaluations. The ground benchmark requires the pinned CLIP snapshot, installed image dependencies and the existing backend Node dependencies. See the [Task 19 completion report](TASK_19_PHASE5_INTEGRATION.md).

## Task 20 validation rehearsal

Run `python3 -B evaluate_ground_task20.py` and `python3 -B evaluate_routes_task20.py` from `resq_ai_demo`. The paired evaluation uses the saved text artifact and pinned CLIP. The controlled subset exercises fusion with fixed upstream outputs. Keep both results distinct when recording evidence.

For the connected fixture, use the Task 19 guards and start FastAPI with the pinned image model warmed. Set `RUN_PHASE5_WARM_MODEL1_TEST=true` with `RUN_PHASE5_MODELS_TEST=true` for the optional actual Model 1 path. Validate database restore only on a disposable socket-only instance using the backup procedure above. On Android, use the installed JDK 17 for the ARM64 debug build. Verify the APK separately from physical receipt and staging tests. See the [Task 20 result](TASK_20_MODEL_VALIDATION.md).

### Task 21 offline evaluation

From `resq_ai_demo`, run `python3 -B evaluate_routes_task21.py` for frozen routing comparison and `python3 -B evaluate_ground_task20.py` for the paired regression. With an authorized local evaluation corpus, run `python3 -B evaluate_ground_task21.py /path/to/manifest.json`. The JSON object carries `dataset_id`, `provenance`, `mode` (`SYNTHETIC` or `DECLARED_FIELD`) and `cases`. Each case carries its `split`, pseudonymous `event_group`, `contributor_group`, `source_group`, `description`, expected advisory label, and up to five `photos` with relative `file` and `expected_condition`. An optional `duplicate_indicators` boolean applies the existing advisory abstention. Keep the authorized photos below the manifest directory. Test only after the partitions and adjudication are locked.

Run the existing push lifecycle test with `RUN_PUSH_EXERCISE_MYSQL=true` on a dedicated fresh socket-only demo fixture. The injected sender exercises states without Firebase traffic. Retain the separate physical acceptance procedure above for a staged real-device run.

### Task 22 demo validity checks

In the area exercise, an expired assessment retains a history/validity notice and removes the current estimate and draft action. Run another scoped assessment to refresh it. Assigned team recommendations disappear when the configured routing graph no longer matches the saved provenance. The history remains visible through existing authorized views. The [Android checklist](TASK_22_EXTERNAL_DEPENDENCIES.md#android-physical-acceptance-checklist) records the exact staged device requirements. Ordinary fixture runs still use the existing fake sender.
