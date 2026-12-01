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
/tmp/resq-ai-faculty/bin/python -m pip install -r resq_ai_demo/faculty-requirements.txt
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
2. For the observation workflow, use **Ground reports** in Flutter. Submit an exercise description and optionally a JPEG. In Admin **Ground reports**, open it, review the evidence, choose **Verify genuine**, enter internal notes and a contributor-visible explanation, and save. In Flutter, refresh ground-report history and read the human decision. Model assessment can finish separately.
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
9. Rescue can record arrival and **Recommend resolution**. Refresh Admin as **Operator** to review the field update and record **Resolved**. Check the citizen's resulting status.
10. Open Admin **Risk predictions**. In **Report Validation**, keep the sample synthetic text, confirm it is synthetic, and select **Run Report Validation**. In **Incident Priority**, use Flood, severity 4, 12 affected people, and 1 competing incident. Confirm the values are synthetic and select **Run Incident Priority**. Compare each result's label, model score, input features, prediction time and artifact fingerprint. These are advisory scores from models trained on simulated data.

The startup command loads `resq_ai_demo/validator.joblib` and `priority.joblib` without retraining. Report validation uses the existing character TF-IDF and logistic regression pipeline. Priority uses the existing random forest with integer-encoded category in the order Flood, Fire, Earthquake, Accident, Medical, followed by severity, affected people and competing incidents. The demo does not send incident database records to Python. It presents local sample inference without running the separate rule-based team ranking or reinforcement learning. To inspect the saved-artifact evaluation, run `(cd resq_ai_demo && "${RESQ_AI_PYTHON:-python3}" -B evaluate_saved.py)`.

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
4. Submit a synthetic ground observation with a small JPEG/PNG through **Ground reports**. In the Admin Dashboard, open the observation, compare the persisted advisory text assessment with the image and enter a human decision with a note. Link it to a verified incident to show the text summary on its active team assignment.
5. Use **Request supplies for this incident** or the helper’s **Create assistance offer** action. Admin matches compatible records after the linked incident is verified. Follow the existing acceptance, fulfillment, independent verification and points workflow.

See the [implementation progress and contracts](IMPLEMENTATION_PROGRESS.md) for exact test evidence, provider setup and remaining gates.

## Asynchronous intelligence and SOS triage

The launcher applies the intelligence migration to its isolated fixture and enables the worker with `EMERGENCY_TRIAGE_ENABLED=true`. Follow the startup commands above to load the new build. If a prior demo uses the same loopback ports, stop its launcher before starting the updated one.

1. Submit a source-labeled synthetic ground report with a description. The citizen receipt can show **Text assessment queued**. Refresh ground-report history to see completion or failure. In Admin **Ground reports**, refresh and open the report to see the model score and reported indicators. Admin can verify, reject, request further evidence or requeue an unsuccessful assessment.
2. Confirm a synthetic Quick SOS. Open the committed incident in Admin **Incidents** and check **Advisory emergency triage**. The initial priority is visible before the worker's assessment. Nearby inbox creation has its own worker. Follow the usual authorized verification and assignment steps, then open the assigned incident in the Rescue Team Dashboard.
3. For a verified location, use **Check area weather** on either dashboard, and inspect the separately labeled counts and platform alerts. These are observations and published alerts. Area scoring remains unavailable. Ground-report review does not award or deduct points in this build.

## Ground-report decisions and contribution points

1. In Admin **Ground report review**, inspect the advisory findings and evidence. Choose **Unable to verify**, **Request further evidence** or a supported final decision. To **Confirm report as false**, enter internal evidence and a separate explanation suitable for the contributor. Save the decision and refresh the citizen’s ground-report history to see its reason. The ground-report points policy is disabled.
2. To demonstrate a wallet change, use the existing assistance request/offer workflow. After recipient confirmation, have an independent Admin verify fulfillment and enter the contributor-facing explanation. The helper’s **Contribution rewards** history shows the match reference, public reason and 25-point exercise credit. The Admin ledger also shows its associated incident when one exists. A different authorized Admin can reverse the credit with a reason. Both entries remain in the history.
