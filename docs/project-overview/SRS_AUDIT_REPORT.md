# ResQ-Safe 360 SRS audit

For the owner-authorized AI scope and current evidence, see the [Task 18 architecture and traceability](../architecture/FOUR_MODEL_AI_ARCHITECTURE.md). Findings below retain their original evidence date.


1 December 2026 · Working-tree SRS revision 1.2 · Branch `feature/phase-1` · HEAD `02b9c8078bd4158069853a72d8a94681c8eb93a0`

## 1. Executive summary

**NOT READY — MAJOR REQUIREMENTS MISSING.** The SRS gives developers a usable contract for several safety-critical behaviors, including the five-second SOS gesture, explicit unavailable location, independent delivery receipts and the separation of responder and authority decisions. It also covers all eight development phases. It does not yet let two teams independently build interoperable ground-report, individual triage and area-risk workflows, or settle a disputed report deduction and reconcile the wallet to an approved policy.

The most consequential contradiction is the identity of Model 2. Section 14 and approved OD-10 assign it to Rescue Team Matching and Priority. The requested platform assigns Model 2 to area-level disaster risk. The area endpoint explicitly returns `UNAVAILABLE`. Relabeling the supplied priority artifact would yield an incident prediction with the wrong unit of analysis. A second safety gap concerns SOS escalation. “Immediate” needs a committed record, a defined audience and a measurable queue boundary. It cannot establish team notification, assignment or dispatch.

**Document examined.** The working [SRS](SRS.md) spans 1,602 lines, sections 1–24, three Mermaid diagrams and nine distinct relative document links, all resolving in this checkout. SHA-256 is `3011f0e3d76cec89f00eb755fe178dac3ceeb641ed9ec65107a17b2982c0e537`. Sections 3–4 declare 219 distinct FR/NFR IDs. Section 15.2 contains one row for each. This verifies identifier coverage. Many scenarios repeat the requirement and depend on an unspecified “approved” policy, which leaves the acceptance result undecidable.

**Evidence boundary.** This is a static requirements audit of a dirty worktree, including untracked modules. Earlier test and browser results below are attributed to the project trackers. No application, migration, model or acceptance suite was run for this audit. The prior interrupted task left unverified review and wallet changes, including migration `9e_add_report_review_outcomes` and a draft 25-point proposal. Their presence establishes neither migration deployment nor policy approval. The sole audit deliverable is this report.

## 2. Requirement coverage matrix

Coverage measures the specification against the requested outcome. COMPLETE applies to the behavior named in the row. PARTIAL indicates a material decision or contract is open. MISSING means the distinct contract is absent even if adjacent IDs exist. CONFLICTING identifies competing meanings that require reconciliation. TESTABLE means the expected result can be determined from the SRS for that behavior. Neither rating certifies implementation. In the tables, § numbers refer to the audited SRS.

| Feature/Area | Existing SRS Requirement ID | Coverage | Quality | Gap | Recommendation |
|---|---|---|---|---|---|
| Citizen registration, verification, resend | FR-CIT-01, FR-API-04, NFR-SEC-09, OD-24 | COMPLETE | TESTABLE | Exact inputs, limits, 30-minute expiry and generic post-commit response exist. Real email delivery still has provider dependencies. | Keep the acceptance fixtures in §15.1. Test sender integration separately. |
| Account lifecycle and recovery | FR-CIT-01, NFR-SEC-05/08 | PARTIAL | NEEDS CLARIFICATION | Verified-email reset and active-account checks exist. Bootstrap, revocation latency, support recovery and provider outage procedure remain open. | Publish the state/action matrix and recovery authority. |
| Two active citizen sessions | NFR-SEC-05/08, OD-02 (adjacent) | MISSING | NOT TESTABLE | Server serializes logins and revokes older sessions. SRS defines no cap, surface counting or eviction behavior. | Decide AUD-01. |
| Citizen profile maintenance | FR-CIT-01, FR-LB-01/02 (adjacent) | MISSING | NOT TESTABLE | Scoped identity read and public recognition do not specify editable personal fields or sensitive changes. Mobile profile service includes a mock. | Decide AUD-02. |
| Location permission, denial, GPS/manual/unavailable | FR-CIT-05/06, FR-LOC-01–04 | COMPLETE | TESTABLE | Provenance and blocked geography with no coordinates are explicit. Accuracy and age bounds remain open for proximity. | Preserve no-coordinate acceptance and decide bounds per use. |
| Standard emergency form and Quick SOS | FR-CIT-02/03/08, FR-SOS-04–06 | COMPLETE | TESTABLE | Confirmation, timeout, duplicate taps, retry, ambiguous receipt and failed local write have distinct outcomes. Post-confirmation withdrawal details remain open. | Retain timed boundary tests and specify later withdrawal separately. |
| Ground report versus emergency intake | FR-CIT-04/07, FR-OBS-01–05 | PARTIAL | NEEDS CLARIFICATION | Generic observations and optional evidence lack a separate end-to-end submission, queue and readback contract. | AUD-03/04. |
| Camera/gallery, privacy and upload | FR-CIT-07, FR-OBS-03, NFR-SEC-06 | PARTIAL | NEEDS CLARIFICATION | No agreed per-workflow capture sources, formats, limits, metadata policy or recovery after partial upload. Ground gallery evidence differs from SOS attachment references. | Specify ground and SOS capabilities per supported device. |
| Citizen status, inbox, preferences | FR-CIT-08/10, FR-NOTIF-01, NFR-NOTIF-01 | PARTIAL | NEEDS CLARIFICATION | My Reports has clear ownership. Inbox read/open/response history, device association, expiry and optional preferences need contracts. | AUD-09/10. |
| Volunteer acknowledgement, offer, decline and withdrawal | FR-CIT-11/12, FR-ASSIST-01–06, OD-21 | PARTIAL | NEEDS CLARIFICATION | Assistance lifecycle exists. Eligibility on stale fixes, withdrawal races, recipient unavailability and alternative evidence need policy. | Define recipient, helper, coordinator and team permissions at each transition. |
| Ground assessment, extraction, limitations | FR-AI-RV-01, FR-OBS-02/04, NFR-AI-01/06 | PARTIAL | NEEDS CLARIFICATION | Four validation outputs specified. No independent extraction schema, negation/uncertainty semantics or asynchronous job contract. | AUD-04/05. |
| Human report decision and further evidence | FR-OBS-04, FR-VER-03/04, FR-PEN-01/02 | PARTIAL | NEEDS CLARIFICATION | Verification, dispute and inability to verify exist. Requesting, submitting and reopening evidence as a citizen lacks a closed loop. | AUD-06. Preserve revision history and distinguish false content from deliberate fraud. |
| SOS persistence, independent escalation and triage | FR-SOS-01–06, FR-AI-RP-01–04, FR-API-04 | PARTIAL | NEEDS CLARIFICATION | Receipt and human authority specified. Eligible standard incidents vs Quick SOS, durable enqueue, urgency before assessment, and delayed/failed workers lack their own contract. | AUD-07. |
| Nearby SOS audience, rescue dispatch and history | FR-SOS-01–03, FR-RES-03/04/09, FR-ADM-10, FR-NOTIF-01 | PARTIAL | NEEDS CLARIFICATION | Inclusive 5 km, privacy and human dispatch are clear. “Authorized rescue teams” at intake versus assigned-team-only access and later acknowledgement need event-specific audiences. | Decide the pre-assignment recipient and minimal fields before enabling alerts to teams. |
| Area-level weather and ground risk, named Model 2 | FR-INT-05/06/09, FR-AI-RP-04, FR-AI-UDR-01–03, OD-10/18 | CONFLICTING | NOT TESTABLE | Existing Model 2 is incident/team matching. Cascading risks and summary counts do not define area risk. | Obtain the owner decision and specify AUD-08. |
| Admin and Rescue login surfaces | FR-DASH-01–03, FR-RES-01/08, OD-02 | COMPLETE | TESTABLE | Two separate dashboards and backend-enforced assigned-team access are explicit. | Retain wrong-surface and cross-team tests. |
| Admin users, teams, Operator grants, audit and analytics | FR-DASH-02, FR-ADM-01–11, NFR-AUD-01–03 | PARTIAL | NEEDS CLARIFICATION | Admin provisions staff and controls policy. Production jurisdiction, evidence grants, grant expiry, notification administration and scoped metrics/export definitions lack a permissions table. | Define data fields, actions, aggregates and denied-access fixtures by role and jurisdiction. |
| Rescue operational history, maps, priorities, volunteers, weather and alerts | FR-DASH-03, FR-RES-01–09, FR-ROUTE-09, FR-ASSIST-02 | PARTIAL | NEEDS CLARIFICATION | Assigned-case focus is clear. Define visibility after reassignment/closure, source age of weather and ETA, restricted volunteer data, and required alternatives. | Exercise two teams, reassignment, no location, stale sources and unavailable route service. |
| Existing points ledger, history, balance and reversals | FR-WAL-01/05–10/13, FR-VER-02 | PARTIAL | NEEDS CLARIFICATION | One atomic event, immutable history and reconciliation are specified. No migration/reuse rule links logical wallet to existing assistance ledger. | AUD-11. Include legacy credits/reversals and owner-only history. |
| Ground-report rewards and fixed deductions | FR-VER-01/03/04, FR-WAL-04/09/14, FR-PEN-01–04 | PARTIAL | NEEDS CLARIFICATION | Genuine alone is insufficient. No amount, approved usefulness test, fixed-per-report penalty, shortfall rule or per-report debit key. | AUD-12. Keep proposal inactive until approved. |
| Appeals and corrections | FR-PEN-02–04, FR-WAL-08/10 | PARTIAL | NEEDS CLARIFICATION | Independent appeal and immutable correction required. Filing window, admissible evidence, notice, decision rights and credit timing remain open. | Approve procedure and test a successful appeal with a single corrective entry. |
| Local weather and official alerts | FR-CIT-09/13, FR-INT-01–04/07–09 | PARTIAL | NEEDS CLARIFICATION | Source, time, outage, expiry, retraction and provenance specified. Provider authority, forecast fields, coverage, freshness and location tolerance undecided. | Specify forecast and official warning contracts independently. |
| Admin-created geographic alerts | FR-ADM-09, FR-INT-04/08/09 (adjacent) | PARTIAL | NEEDS CLARIFICATION | Intelligence source rules omit a full publisher lifecycle, targeting revisions and delivery of withdrawals. Local implementation labels DEMO or PLATFORM_AUTHORITY. | AUD-13. Include recipient who already opened a withdrawn alert. |
| Channels, push, email and privacy | FR-CIT-10, FR-NOTIF-01, NFR-NOTIF-01, OD-23/24 | PARTIAL | NEEDS CLARIFICATION | Email challenge creation differs from delivery. No push-token lifecycle or retry/deduplication contract across devices. Nearby radius does not authorize precise location disclosure. | AUD-09/10. Define failures per channel. |
| Routing system and alternatives | FR-ROUTE-01–09, OD-08/09 | PARTIAL | NEEDS CLARIFICATION | A*, road distance/ETA, stale evidence, failure and recalculation addressed. Graph licence/coverage, constraint authority, alternative ranking and update triggers undecided. | Approve a versioned graph and fixtures with closures, ties, no route and provider outage. |
| Offline capture, relay and sync | FR-OFF-01–12, FR-BT-01–12, FR-COM-01–08 | PARTIAL | NEEDS CLARIFICATION | Receipt separation and default 24-hour relay expiry are testable. Supported hardware, trust, queues, merge rules and recovery budgets open. | Test crashes, ambiguity, expired refresh, quota exhaustion and cross-account queues. |
| Accessibility, reliability, security and deployment | §4 NFRs, §§13/15.1/16.8 | PARTIAL | NEEDS CLARIFICATION | Detailed below. Proposed targets have no operational approval. | Close the measurable gates in §5 of this report. |
| Remaining full-platform scope | FR-MP-01–05, FR-COMP-01–05, FR-REC-01–04, FR-LIFE-01/02, FR-LEARN-01–03, FR-POLL-01, FR-LB-01/02 | PARTIAL | NEEDS CLARIFICATION | Modules and safety boundaries exist. Guardian disclosure, delegated compensation authority, relief custody, content review and conditional poll/recognition policy remain unresolved. | Preserve phased scope and approve each domain procedure before release. |

### Individual requirement review

The following rows refine the area assessments. Each ID is uniquely declared and individually linked to a §15.2 acceptance row. A COMPLETE rating covers the stated invariant, even where broader deployment remains conditional. For a PARTIAL row the gap identifies a material missing precondition, permission, failure behavior or acceptance oracle. Feasibility depends on the sources, grants, devices and approvals identified below and in sections 4–6. “Approve” in a recommendation requests a decision and does not assert approval.

| Feature/Area | Existing SRS Requirement ID | Coverage | Quality | Gap | Recommendation |
|---|---|---|---|---|---|
| Registration and recovery | FR-CIT-01 | PARTIAL | NEEDS CLARIFICATION | Sender, verified reset and deactivation procedure | Exercise challenge expiry and delivery outage |
| Emergency intake | FR-CIT-02 | PARTIAL | NEEDS CLARIFICATION | Required category and evidence contract | Specify unavailable category and receipt fields |
| Emergency entry points | FR-CIT-03 | COMPLETE | TESTABLE | Two entry actions specified | Test form and timed gesture separately |
| Ground intake | FR-CIT-04 | PARTIAL | NEEDS CLARIFICATION | No independent observation contract | Use AUD-03 |
| Location permission | FR-CIT-05 | COMPLETE | TESTABLE | Consent and fallback specified | Deny permission and inspect provenance |
| Missing coordinates | FR-CIT-06 | COMPLETE | TESTABLE | Explicit unavailable state specified | Trace null coordinates through owner readback |
| Optional media | FR-CIT-07 | PARTIAL | NEEDS CLARIFICATION | Device and input limits undecided | Test valid, malformed and partial attachment |
| My Reports | FR-CIT-08 | COMPLETE | TESTABLE | Owner and receipt boundaries defined | Compare local, committed and cross-account reads |
| Alert display | FR-CIT-09 | PARTIAL | NEEDS CLARIFICATION | Source-specific freshness policy open | Test current, expired and outage results |
| Notification preferences | FR-CIT-10 | PARTIAL | NEEDS CLARIFICATION | Mandatory versus optional event settings | Decide per audience and channel |
| Assistance participation | FR-CIT-11 | PARTIAL | NEEDS CLARIFICATION | Low-risk task catalogue open | Whitelist permitted offers |
| Assistance progress | FR-CIT-12 | COMPLETE | TESTABLE | Offer and completion distinguished | Exercise claim without independent confirmation |
| Freshness labels | FR-CIT-13 | PARTIAL | NEEDS CLARIFICATION | Age limits depend on source | Set thresholds for reports, routes and alerts |
| Assigned incident access | FR-RES-01 | PARTIAL | NEEDS CLARIFICATION | End of access on handoff unresolved | Test a previous assignee |
| Incident detail | FR-RES-02 | PARTIAL | NEEDS CLARIFICATION | Permitted fields vary by assignment | Publish field grants |
| Assignment lifecycle | FR-RES-03 | PARTIAL | NEEDS CLARIFICATION | Reassignment, refusal and closure procedure | Specify competing updates |
| Assignment progress | FR-RES-04 | COMPLETE | TESTABLE | Independent from incident resolution | Assert acknowledged assignment leaves case open |
| Team capacity | FR-RES-05 | PARTIAL | NEEDS CLARIFICATION | Availability and freshness undefined | Define capacity and stale-team handling |
| Field updates | FR-RES-06 | PARTIAL | NEEDS CLARIFICATION | Permitted updates and corrections | Define evidence and concurrent edits |
| Field claims | FR-RES-07 | COMPLETE | TESTABLE | Confirmation requires separate authority | Test unverified responder update |
| Rescue surface | FR-RES-08 | COMPLETE | TESTABLE | Separate from Admin Dashboard | Reject wrong-surface login |
| Authority list | FR-ADM-01 | PARTIAL | NEEDS CLARIFICATION | Jurisdiction selector unspecified | Deny neighboring jurisdiction |
| Incident details | FR-ADM-02 | PARTIAL | NEEDS CLARIFICATION | Required source fields and unknown values | Freeze list/detail DTOs |
| Map view | FR-ADM-03 | PARTIAL | NEEDS CLARIFICATION | Quality bounds on valid fixes | Test missing, stale and manual pins |
| Incident filters | FR-ADM-04 | PARTIAL | NEEDS CLARIFICATION | Approved filters and pagination | Specify stable ordering and combination |
| Verification | FR-ADM-05 | PARTIAL | NEEDS CLARIFICATION | Evidence and delegated scope unresolved | Test self-review and cross-jurisdiction decisions |
| Status updates | FR-ADM-06 | PARTIAL | NEEDS CLARIFICATION | Conflicts and reopening unresolved | Set guard and revision behavior |
| Assignment controls | FR-ADM-07 | PARTIAL | NEEDS CLARIFICATION | Team eligibility and competing assignments | Define hard exclusions |
| Server-side checks | FR-ADM-08 | COMPLETE | TESTABLE | UI visibility confers no grant | Test forbidden direct requests |
| Evidence display | FR-ADM-09 | PARTIAL | NEEDS CLARIFICATION | Source-specific freshness rules | Specify stale and unknown labels |
| Decision audit | FR-ADM-10 | PARTIAL | NEEDS CLARIFICATION | Retention and auditor access | Set event catalog and redaction |
| Unavailable data | FR-ADM-11 | COMPLETE | TESTABLE | Explicit loading, empty and failure | Test failed refresh with a cached result |
| Offline capture | FR-OFF-01 | PARTIAL | NEEDS CLARIFICATION | Eligible platforms and reports | Define durable write boundary |
| Queue retention | FR-OFF-02 | PARTIAL | NEEDS CLARIFICATION | Expiry and user removal authority | Test logout and storage pressure |
| Retry | FR-OFF-03 | PARTIAL | NEEDS CLARIFICATION | Class of transient failure | Publish retryable codes |
| Deduplication | FR-OFF-04 | COMPLETE | TESTABLE | Single logical report on replay | Repeat after lost response |
| Conflict handling | FR-OFF-05 | PARTIAL | NEEDS CLARIFICATION | Conflict winner and review path | Decide merge versus human review |
| Receipt display | FR-OFF-06 | COMPLETE | TESTABLE | Channel evidence separated | Test peer receipt without backend commit |
| Delayed timestamps | FR-OFF-07 | PARTIAL | NEEDS CLARIFICATION | Clock-skew tolerance | Test aged and future device clocks |
| Partial attachment | FR-OFF-08 | PARTIAL | NEEDS CLARIFICATION | Recovery after interrupted transfer | Define manifest and resume outcome |
| Durability | FR-OFF-09 | PARTIAL | NEEDS CLARIFICATION | Platform and secure store open | Verify restart on each approved platform |
| Retry budget | FR-OFF-10 | PARTIAL | NEEDS CLARIFICATION | Bounds and jitter unspecified | Set caps and expiry |
| Per-item outcome | FR-OFF-11 | PARTIAL | NEEDS CLARIFICATION | Outcome codes and conflict retention | Test mixed batch and lost acknowledgement |
| Queue priority | FR-OFF-12 | PARTIAL | NEEDS CLARIFICATION | Eviction, expiry and quotas | Prioritize by approved safety rules |
| Permitted exchange | FR-BT-01 | PARTIAL | NEEDS CLARIFICATION | Payload set and device matrix | Approve transport envelope |
| Store and forward | FR-BT-02 | PARTIAL | NEEDS CLARIFICATION | Relay permissions and queue rules | Exercise delayed gateway |
| Relay expiry | FR-BT-03 | PARTIAL | NEEDS CLARIFICATION | Authorized refresh and clock trust | Test 24-hour boundary and refresh |
| Duplicate envelope | FR-BT-04 | PARTIAL | NEEDS CLARIFICATION | Stable key and replay retention | Specify dedupe horizon |
| Peer receipt | FR-BT-05 | COMPLETE | TESTABLE | Transport acceptance only | Verify offline peer cannot imply backend receipt |
| Envelope validation | FR-BT-06 | PARTIAL | NEEDS CLARIFICATION | Size, trust and integrity limits | Approve versioned validator |
| Transport failure | FR-BT-07 | COMPLETE | TESTABLE | Denial and unsupported capability distinguished | Exercise permission denial |
| Hardware feasibility | FR-BT-08 | PARTIAL | NEEDS CLARIFICATION | Supported matrix undecided | Require real-device evidence |
| Peer trust | FR-BT-09 | PARTIAL | NEEDS CLARIFICATION | Key provisioning, revocation and replay | Approve trust lifecycle |
| Suspension | FR-BT-10 | PARTIAL | NEEDS CLARIFICATION | Background restrictions vary by OS | Specify resume behavior by platform |
| Relay budget | FR-BT-11 | PARTIAL | NEEDS CLARIFICATION | Hop, battery and rate bounds | Test exhaustion and expiry |
| Receipt levels | FR-BT-12 | COMPLETE | TESTABLE | Peer and gateway evidence separate | Trace one message across boundaries |
| Source authorization | FR-INT-01 | PARTIAL | NEEDS CLARIFICATION | Providers and licence unspecified | Approve feed inventory |
| Metadata | FR-INT-02 | PARTIAL | NEEDS CLARIFICATION | Missing upstream event and update times | Define timestamp provenance |
| Freshness | FR-INT-03 | PARTIAL | NEEDS CLARIFICATION | Thresholds by data class | Approve stale cutoffs |
| Alert delivery | FR-INT-04 | PARTIAL | NEEDS CLARIFICATION | Audience and frequency per alert type | Specify delivery and withdrawal |
| Cascading risk | FR-INT-05 | PARTIAL | NEEDS CLARIFICATION | Supported relationships and evidence open | Define model and validation separately from area risk |
| Source classes | FR-INT-06 | COMPLETE | TESTABLE | Observations, external alerts and inference distinct | Render all three at one location |
| Alert categories | FR-INT-07 | PARTIAL | NEEDS CLARIFICATION | Severity mapping and notification policy | Publish classification contract |
| Alert updates | FR-INT-08 | PARTIAL | NEEDS CLARIFICATION | Expiry and withdrawal propagation rules | Test out-of-order update |
| Road graph | FR-ROUTE-01 | PARTIAL | NEEDS CLARIFICATION | Licence, version and coverage | Freeze acceptance graph |
| Closure provenance | FR-ROUTE-02 | PARTIAL | NEEDS CLARIFICATION | Who confirms closure and expiry | Define review and staleness |
| Route objective | FR-ROUTE-03 | PARTIAL | NEEDS CLARIFICATION | Cost weights and endpoint matching | Choose objective and tolerances |
| Alternatives | FR-ROUTE-04 | PARTIAL | NEEDS CLARIFICATION | Ranking and acceptable diversity | Specify valid alternatives or explicit absence |
| Hard constraints | FR-ROUTE-05 | PARTIAL | NEEDS CLARIFICATION | Prohibitions and vehicle eligibility open | Test blocked sole path |
| Route freshness | FR-ROUTE-06 | PARTIAL | NEEDS CLARIFICATION | Maximum age and source timestamp | Define stale-route UI behavior |
| Routing failures | FR-ROUTE-07 | PARTIAL | NEEDS CLARIFICATION | Error vocabulary and timeout | Distinguish invalid, no path and outage |
| Recalculation | FR-ROUTE-08 | PARTIAL | NEEDS CLARIFICATION | Trigger, cooldown and user override | Test a closure during an active trip |
| Simulation design | FR-AI-RL-01 | PARTIAL | NEEDS CLARIFICATION | State, actions, rewards and permitted data | Approve simulation specification |
| Baseline | FR-AI-RL-02 | PARTIAL | NEEDS CLARIFICATION | Comparable metrics and scenario set | Benchmark against conventional A* |
| Simulation only | FR-AI-RL-03 | COMPLETE | TESTABLE | Operational authority excluded | Verify simulator cannot dispatch |
| Aggregate analysis | FR-AI-UDR-01 | PARTIAL | NEEDS CLARIFICATION | Purpose, audience and outputs undecided | Approve objective before collecting data |
| Data permissions | FR-AI-UDR-02 | PARTIAL | NEEDS CLARIFICATION | Permitted fields and retention | Specify lawful data and deletion |
| Analytical summaries | FR-AI-UDR-03 | PARTIAL | NEEDS CLARIFICATION | Suppression and small cohorts | Test low counts and missing periods |
| Incident prioritization | FR-AI-RP-01 | PARTIAL | NEEDS CLARIFICATION | Individual triage versus team-ranking inputs | Separate contracts under OD-10 |
| Human control | FR-AI-RP-02 | COMPLETE | TESTABLE | Recommendations cannot decide dispatch | Test no assignment on recommendation |
| Override | FR-AI-RP-03 | PARTIAL | NEEDS CLARIFICATION | Criteria, oversight and audit fields | Define review and override fixtures |
| Central orchestration | FR-AI-CORE-01 | PARTIAL | NEEDS CLARIFICATION | Purpose and module interfaces conditional | Approve consumers before enabling |
| Provenance | FR-AI-CORE-02 | PARTIAL | NEEDS CLARIFICATION | Timeout, stale and contradiction policy | Propagate unavailable per source |
| Authorization | FR-AI-CORE-03 | PARTIAL | NEEDS CLARIFICATION | Field grants across AI boundaries | Test least-privilege service identities |
| Relief need | FR-REC-01 | PARTIAL | NEEDS CLARIFICATION | Categories and recording authority | Set need validation and duplicate rules |
| Resource inventory | FR-REC-02 | PARTIAL | NEEDS CLARIFICATION | Owners, capacity and expiry | Exercise stale inventory |
| Distribution | FR-REC-03 | PARTIAL | NEEDS CLARIFICATION | Who may allocate and attest receipt | Test partial delivery and reconciliation |
| Recovery updates | FR-REC-04 | PARTIAL | NEEDS CLARIFICATION | Transitions and correction authority | Define reinstatement and history |
| Contract approval | FR-INTG-01 | PARTIAL | NEEDS CLARIFICATION | Named producers and consumer versions | Record sign-offs per change |
| Shared semantics | FR-INTG-02 | PARTIAL | NEEDS CLARIFICATION | Enum, time and error mappings | Run cross-client contract fixtures |
| Database boundary | FR-INTG-03 | COMPLETE | TESTABLE | Clients use backend interfaces | Inspect and deny direct client database access |
| Partial failure | FR-INTG-04 | PARTIAL | NEEDS CLARIFICATION | Per-service fallback and timeout | Inject upstream outage per endpoint |
| Nearby audience | FR-SOS-01 | PARTIAL | NEEDS CLARIFICATION | Current range inclusive, reliable fix and reachability undefined | Test exactly 5 km and uncertain position |
| Team escalation | FR-SOS-02 | PARTIAL | NEEDS CLARIFICATION | Pre-assignment audience and visible fields | Approve role-specific event matrix |
| Channel status | FR-SOS-03 | PARTIAL | NEEDS CLARIFICATION | Channel-specific evidence and failure codes | Map provider response to actual receipt level |
| Accidental activation | FR-SOS-04 | PARTIAL | NEEDS CLARIFICATION | Accessible equivalent not selected | Run timer and accessibility scenarios |
| Standard report | FR-SOS-05 | COMPLETE | TESTABLE | Dedicated form and missing location supported | Verify form opens without transmitting |
| Quick SOS | FR-SOS-06 | COMPLETE | TESTABLE | Five-second deadline and cancellation defined | Test deadline, late location and duplicate taps |
| Internet boundary | FR-COM-01 | COMPLETE | TESTABLE | Central records via backend | Check authenticated central receipt |
| Direct Wi-Fi | FR-COM-02 | PARTIAL | NEEDS CLARIFICATION | Discovery, endpoints and trust open | Approve device and endpoint matrix |
| Gateway | FR-COM-03 | PARTIAL | NEEDS CLARIFICATION | Owner, durable custody and retry | Verify restart before forwarding |
| BLE relay | FR-COM-04 | PARTIAL | NEEDS CLARIFICATION | Keys, hop limits and replay window | Exercise stale and repeated envelopes |
| Channel boundaries | FR-COM-05 | COMPLETE | TESTABLE | Four communication paths distinguished | Test isolated transports |
| Central sync | FR-COM-06 | PARTIAL | NEEDS CLARIFICATION | Actor/key scope and conflict semantics | Define idempotent per-item response |
| Safe tasks | FR-ASSIST-01 | PARTIAL | NEEDS CLARIFICATION | Approved category and responder boundary | Decide low-risk catalogue |
| Assistance notices | FR-ASSIST-02 | PARTIAL | NEEDS CLARIFICATION | Recipient and channel guarantees | Test failed delivery |
| Assistance lifecycle | FR-ASSIST-03 | PARTIAL | NEEDS CLARIFICATION | Dispute, closure and unreachable recipient | Set transition roles |
| Alternative verification | FR-ASSIST-04 | PARTIAL | NEEDS CLARIFICATION | Approved substitute evidence missing | Define independent reviewer and standard |
| Official rescue boundary | FR-ASSIST-05 | COMPLETE | TESTABLE | Assistance cannot verify rescue | Test completion without dispatch or points |
| Observation types | FR-OBS-01 | PARTIAL | NEEDS CLARIFICATION | Structured category vocabulary open | Version supported observations |
| Observation provenance | FR-OBS-02 | PARTIAL | NEEDS CLARIFICATION | Location quality and collection age | Define field and validation contract |
| Photo evidence | FR-OBS-03 | PARTIAL | NEEDS CLARIFICATION | Ownership, retry, media limits | Exercise rejected image and delayed attachment |
| Observation review | FR-OBS-04 | PARTIAL | NEEDS CLARIFICATION | Correction, further evidence and reopening | Specify AUD-06 |
| Observation status | FR-OBS-05 | PARTIAL | NEEDS CLARIFICATION | Expiry by observation type | Set stale and superseded labels |
| Useful report | FR-VER-01 | PARTIAL | NEEDS CLARIFICATION | Usefulness test, verifier and value open | Approve independent eligibility |
| Assistance verification | FR-VER-02 | PARTIAL | NEEDS CLARIFICATION | Alternative evidence absent | Separate recipient and Admin verification |
| Disputed claim | FR-VER-03 | PARTIAL | NEEDS CLARIFICATION | Appeal and evidence lifecycle open | Define revision and decision permissions |
| No automatic penalty | FR-VER-04 | COMPLETE | TESTABLE | Unverifiable or honest error cannot trigger debit | Assert invariant at every non-fraud transition |
| Authoritative history | FR-WAL-01 | PARTIAL | NEEDS CLARIFICATION | Demo ledger migration and states unspecified | Reconcile existing credit/reversal history |
| Non-monetary points | FR-WAL-02 | COMPLETE | TESTABLE | Points and money distinct | Test wallet labels and separation |
| Redemption gate | FR-WAL-03 | COMPLETE | TESTABLE | Approval prerequisites explicit | Verify disabled actions before approvals |
| Reward categories | FR-WAL-04 | PARTIAL | NEEDS CLARIFICATION | Values, caps, effective dates and eligibility open | Approve versioned rules |
| Unique contribution | FR-WAL-05 | PARTIAL | NEEDS CLARIFICATION | Source key across categories/open policies | Test replay across rule changes |
| Balance totals | FR-WAL-06 | PARTIAL | NEEDS CLARIFICATION | Pending, shortfall and reversal arithmetic | Approve ledger equations |
| Atomic posting | FR-WAL-07 | PARTIAL | NEEDS CLARIFICATION | Logical event key across report and match | Test commit failure, retry and simultaneous writes |
| History privacy | FR-WAL-08 | PARTIAL | NEEDS CLARIFICATION | Contributor-safe rationale versus internal notes | Define disclosure fields |
| Verification gate | FR-WAL-09 | COMPLETE | TESTABLE | Unverified/disputed claims cannot earn credit | Test pending and rejected claims |
| Corrections | FR-WAL-10 | PARTIAL | NEEDS CLARIFICATION | Original-entry reference and negative balance rule | Decide shortfall and double reversal |
| Payout disabled | FR-WAL-11 | COMPLETE | TESTABLE | No approved funding/provider | Test both API and UI remain gated |
| Conditional redemption | FR-WAL-12 | PARTIAL | NEEDS CLARIFICATION | Provider, funding and failure reconciliation open | Specify only after OD-13 approval |
| Reward notices | FR-WAL-13 | PARTIAL | NEEDS CLARIFICATION | Channel and retries open | Test post-commit delivery failure |
| Fraud threshold | FR-PEN-01 | PARTIAL | NEEDS CLARIFICATION | Deliberateness required, evidence standard open | Distinguish factual error from fabrication |
| Independent sanction | FR-PEN-02 | PARTIAL | NEEDS CLARIFICATION | Conflict checks, notice and authority procedure open | Define separate reviewer and block missing approvals |
| Appeal | FR-PEN-03 | PARTIAL | NEEDS CLARIFICATION | Time window, independence, corrective posting | Specify tracked review and immutable correction |
| Conflicts | FR-PEN-04 | PARTIAL | NEEDS CLARIFICATION | Self-decision prohibited, other conflicts undefined | Define recusals and audit denied attempts |
| Leaderboard | FR-LB-01 | PARTIAL | NEEDS CLARIFICATION | Ties, time windows and disputed points | Approve aggregation period |
| Visibility | FR-LB-02 | PARTIAL | NEEDS CLARIFICATION | Consent and allowed profile fields | Test opt-out and re-identification risk |
| Content approval | FR-LEARN-01 | PARTIAL | NEEDS CLARIFICATION | Responsible editor and review period | Define content governance |
| Offline instructions | FR-LEARN-02 | PARTIAL | NEEDS CLARIFICATION | Supported content, expiry and storage | Test stale emergency guidance offline |
| Safety notices | FR-LEARN-03 | COMPLETE | TESTABLE | Official emergency guidance boundary clear | Inspect enabled learning views |
| Case intake | FR-MP-01 | PARTIAL | NEEDS CLARIFICATION | Guardian authority, data rights and required fields | Approve protected intake procedure |
| Sightings and search | FR-MP-02 | PARTIAL | NEEDS CLARIFICATION | Match threshold and independent evidence | Test mistaken identity and correction |
| Restricted viewing | FR-MP-03 | PARTIAL | NEEDS CLARIFICATION | Role, field and purpose grants | Test search/photo access across cases |
| Disclosure | FR-MP-04 | PARTIAL | NEEDS CLARIFICATION | Emergency override and retention rules | Approve evidence and guardian safeguards |
| Application intake | FR-COMP-01 | PARTIAL | NEEDS CLARIFICATION | Program, eligibility and lawful fields | Approve scheme and required documents |
| Application status | FR-COMP-02 | PARTIAL | NEEDS CLARIFICATION | Approved reasons and settlement evidence source | Test unknown versus paid |
| Document privacy | FR-COMP-03 | PARTIAL | NEEDS CLARIFICATION | Field access, retention and deletion periods | Approve per-record controls |
| Delegated decisions | FR-COMP-04 | PARTIAL | NEEDS CLARIFICATION | Authority and policy version absent | Verify delegation before approval |
| Lifecycle scope | FR-LIFE-01 | PARTIAL | NEEDS CLARIFICATION | Responsible roles and phase exit definitions | Set lifecycle handoffs |
| Recovery evidence | FR-LIFE-02 | PARTIAL | NEEDS CLARIFICATION | Outcome verification and audit procedure | Define event and ownership matrix |
| Missing location | FR-LOC-01 | COMPLETE | TESTABLE | No fabricated coordinates across consumers | Trace through storage, maps and assignment |
| Source provenance | FR-LOC-02 | COMPLETE | TESTABLE | Manual, last-known and GPS remain distinct | Verify provenance through replay |
| Geographic verification | FR-LOC-03 | PARTIAL | NEEDS CLARIFICATION | Authorized procedure to establish a fix | Define evidence and reviewer |
| Historical ambiguity | FR-LOC-04 | PARTIAL | NEEDS CLARIFICATION | Review procedure and access | Forbid bulk coordinate-only correction |
| Conditional polls | FR-POLL-01 | PARTIAL | NEEDS CLARIFICATION | Consent, targeting and retention open | Approve purpose and eligibility before activation |
| Consumer inventory | FR-API-01 | PARTIAL | NEEDS CLARIFICATION | Sign-off and supported versions | Record affected consumers |
| Compatibility | FR-API-02 | PARTIAL | NEEDS CLARIFICATION | Alias/deprecation window open | Run old/new consumer fixtures |
| Migration approval | FR-API-03 | PARTIAL | NEEDS CLARIFICATION | Physical package and recovery particulars | Require rehearsed migration and reconciliation |
| Two dashboards | FR-DASH-01 | COMPLETE | TESTABLE | Exactly two operational web surfaces | Test role and surface matrix |
| Admin and Operator | FR-DASH-02 | PARTIAL | NEEDS CLARIFICATION | Delegation and jurisdiction details incomplete | Define field/action matrix |
| Assigned-team functions | FR-DASH-03 | PARTIAL | NEEDS CLARIFICATION | History access on transfer unspecified | Test active, closed and unrelated cases |
| Resolution recommendation | FR-RES-09 | PARTIAL | NEEDS CLARIFICATION | Reasoned decision specified, reopening unclear | Define rejection and continued assignment |
| Adapters | FR-COM-07 | PARTIAL | NEEDS CLARIFICATION | Supported transports and fallback | Approve a compatibility matrix |
| Relay expiry | FR-COM-08 | PARTIAL | NEEDS CLARIFICATION | Refresh authority open | Test default 24-hour expiry and stop on sync |
| Volunteer offers | FR-ASSIST-06 | PARTIAL | NEEDS CLARIFICATION | Withdrawal, refusal and team readback | Document event transitions |
| Case closure | FR-MP-05 | PARTIAL | NEEDS CLARIFICATION | Family verification and reopening authority | Define audited contact and recovery |
| Processing | FR-COMP-05 | PARTIAL | NEEDS CLARIFICATION | Payment provider and settlement reconciliation | Test rejected/delayed callbacks after approval |
| Recognition catalogue | FR-WAL-14 | PARTIAL | NEEDS CLARIFICATION | Approved versions and dispute policy absent | Preserve genuine reporting during abuse review |
| Intelligence provenance | FR-INT-09 | PARTIAL | NEEDS CLARIFICATION | News corroboration and provider trust open | Define source verification |
| A* outputs | FR-ROUTE-09 | PARTIAL | NEEDS CLARIFICATION | Coverage threshold and ETA assumptions | Compare known path metrics and reject remote endpoints |
| Authenticity | FR-AI-RV-01 | PARTIAL | NEEDS CLARIFICATION | Four labels required, duplicate evidence and thresholds undefined | Test calibrated abstention and duplicate examples |
| Matching and priority | FR-AI-RP-04 | CONFLICTING | NOT TESTABLE | Requested Model 2 means area risk, while OD-10 names matching | Preserve OD-10 pending explicit owner revision |
| Experiment reporting | FR-AI-RL-04 | PARTIAL | NEEDS CLARIFICATION | Acceptance tolerance and reproducibility particulars | Freeze seed, dataset and metrics |
| Event delivery | FR-NOTIF-01 | PARTIAL | NEEDS CLARIFICATION | Pre-assignment recipients, devices, retries open | Specify AUD-09/10 |
| Versioned interface | FR-API-04 | PARTIAL | NEEDS CLARIFICATION | Concrete error/receipt/status schemas incomplete | Publish cross-client contract |
| Evidence states | NFR-SAFE-01 | COMPLETE | TESTABLE | Local, backend and outcome claims differ | Test each with absent downstream evidence |
| Unsupported guarantees | NFR-SAFE-02 | COMPLETE | TESTABLE | No unproven safety/delivery claim | Inspect simulated and outage displays |
| Stale data | NFR-SAFE-03 | PARTIAL | NEEDS CLARIFICATION | Source-specific expiry and stale cutoffs | Determine stale thresholds |
| Authorization | NFR-SEC-01 | PARTIAL | NEEDS CLARIFICATION | Role, resource and jurisdiction grants open | Test positive and negative matrix |
| Secrets | NFR-SEC-02 | COMPLETE | TESTABLE | No public client secrets or committed keys | Scan distributed artifacts |
| Input validation | NFR-SEC-03 | PARTIAL | NEEDS CLARIFICATION | Per-contract limits missing | Specify field/size and malformed cases |
| Sensitive data | NFR-SEC-04 | PARTIAL | NEEDS CLARIFICATION | Data use, field grants and retention | Approve classification and redaction |
| Session proof | NFR-SEC-05 | PARTIAL | NEEDS CLARIFICATION | Token lifetimes, recovery and active cap | Decide AUD-01 |
| Evidence upload | NFR-SEC-06 | PARTIAL | NEEDS CLARIFICATION | Media limits, retention, scanning and access | Approve upload and expired URL tests |
| Abuse control | NFR-SEC-07 | PARTIAL | NEEDS CLARIFICATION | Counter keys and fair handling per action | Separate OD-19 from OD-24 rules |
| Location privacy | NFR-PRIV-01 | PARTIAL | NEEDS CLARIFICATION | Purpose and consent for proximity processing | Specify deletion and denied permission |
| Synthetic test data | NFR-PRIV-02 | COMPLETE | TESTABLE | Real personal data requires prior approval | Review fixture provenance |
| Retention | NFR-PRIV-03 | PARTIAL | NEEDS CLARIFICATION | Most data classes lack schedules | Define retention and backup deletion |
| Minimization | NFR-PRIV-04 | PARTIAL | NEEDS CLARIFICATION | Purpose-dependent fields open | Map permitted fields per workflow |
| Offline resilience | NFR-RES-01 | PARTIAL | NEEDS CLARIFICATION | Supported platform and failure targets | Test restart and durable write failure |
| Retry safety | NFR-RES-02 | PARTIAL | NEEDS CLARIFICATION | Operation-specific idempotency contracts incomplete | Simulate lost response and replay |
| Time integrity | NFR-DATA-01 | PARTIAL | NEEDS CLARIFICATION | Clock skew and freshness limits | Distinguish observed, captured and received times |
| Unknown values | NFR-DATA-02 | COMPLETE | TESTABLE | Missing information cannot become verified | Test absence throughout projection |
| Status wording | NFR-USE-01 | PARTIAL | NEEDS CLARIFICATION | User comprehension and language matrix open | Test reported versus acknowledged with users |
| Failure feedback | NFR-USE-02 | PARTIAL | NEEDS CLARIFICATION | Accessibility and retry guidance per device | Test denied permissions and dependency loss |
| Contract governance | NFR-INTEROP-01 | PARTIAL | NEEDS CLARIFICATION | Concrete approved schemas pending | Version producer/consumer fixtures |
| Prediction provenance | NFR-AI-01 | PARTIAL | NEEDS CLARIFICATION | Confidence semantics per model unclear | Record version, abstention and limitations |
| Human authority | NFR-AI-02 | COMPLETE | TESTABLE | Models cannot dispatch or override humans | Test service failure and recommendation isolation |
| Reproducible evaluation | NFR-AI-03 | PARTIAL | NEEDS CLARIFICATION | Datasets and promotion thresholds absent | Freeze baseline and split before evaluation |
| Protected actions | NFR-AUD-01 | PARTIAL | NEEDS CLARIFICATION | Retention, read access and integrity open | Approve immutable event schema |
| Maintainability | NFR-MAINT-01 | PARTIAL | NEEDS CLARIFICATION | Interface owners and supported versions | Define contract checks and retirement policy |
| Performance and scale | NFR-PERF-01 | PARTIAL | NOT TESTABLE | Workload and percentile targets are proposals | Approve load profile and queue latency budgets |
| Service continuity | NFR-AVAIL-01 | PARTIAL | NOT TESTABLE | SLO, RTO and RPO unapproved | Approve tier targets and recovery owner |
| Location quality | NFR-LOC-01 | PARTIAL | NEEDS CLARIFICATION | Accuracy bounds and clock tolerance | Test invalid, stale and unavailable values |
| Receipt evidence | NFR-NOTIF-01 | PARTIAL | NEEDS CLARIFICATION | Provider/device evidence mapping undecided | Verify one channel failure independently |
| Change compatibility | NFR-INTEROP-02 | PARTIAL | NEEDS CLARIFICATION | Compatibility lifetime and deprecation schedule | Test old and new clients |
| Sensitive decisions | NFR-AUD-02 | PARTIAL | NEEDS CLARIFICATION | Retention and review authority | Audit disclosures and corrections |
| Accessibility | NFR-ACCESS-01 | PARTIAL | NOT TESTABLE | Standard, languages, devices and success criteria pending | Approve assistive-tech and timed SOS tests |
| Failure boundaries | NFR-AI-04 | PARTIAL | NEEDS CLARIFICATION | Fallback and data rights per model | Test timeout, outage and withdrawal |
| Fairness | NFR-AI-05 | PARTIAL | NEEDS CLARIFICATION | Subgroups, tolerance and reviewer authority | Approve evaluation protocol |
| Backup and restore | NFR-AVAIL-02 | PARTIAL | NEEDS CLARIFICATION | Cadence and evidence thresholds open | Restore isolated backup and reconcile ledger |
| Monitoring | NFR-OBSERV-01 | PARTIAL | NEEDS CLARIFICATION | Alert thresholds, retention and responders open | Inject failure and verify escalation |
| Credential lifecycle | NFR-SEC-08 | PARTIAL | NEEDS CLARIFICATION | Expiry, reset delivery and revocation details | Test stale grants and outage |
| Rate limits | NFR-SEC-09 | PARTIAL | NEEDS CLARIFICATION | Some OD-19 keys/boundaries remain open | Exercise exact OD-24 limits and concurrent retries |
| Coordinates | NFR-PRIV-05 | PARTIAL | NEEDS CLARIFICATION | Purpose and production jurisdiction grants | Audit cross-team and emergency disclosure |
| Retention after resolution | NFR-PRIV-06 | PARTIAL | NEEDS CLARIFICATION | 90-day default exists, exceptions and backup behavior open | Test expiry, anonymization and audit |
| Audit hygiene | NFR-AUD-03 | PARTIAL | NEEDS CLARIFICATION | Retention and audit storage controls open | Check prohibited secrets and privileged access |
| Model pipelines | NFR-AI-06 | PARTIAL | NEEDS CLARIFICATION | Dataset provenance, approval thresholds and rollback | Separate per-task model evaluation |
| Versioned migrations | NFR-DATA-03 | COMPLETE | TESTABLE | Disposable rehearsal and recovery documentation required | Verify evidence for each physical change |

## 3. Missing requirements and proposed acceptance criteria

AUD-01 through AUD-13 are proposed identifiers in this report only. Priorities are audit recommendations. Dependencies name the decisions or contracts that must precede adoption. Existing IDs in section 2 should be refined in place wherever they already own the behavior.

| Proposed ID | Priority | Proposed requirement | Why it is needed | Dependencies | Observable acceptance criteria |
|---|---|---|---|---|---|
| AUD-01 | High | Define a maximum of two concurrent active citizen mobile sessions, the counted surfaces and the eviction rule. | Login and revocation alone allow different third-login behavior. | OD-02, owner confirmation of cap, device/surface and expiry semantics | Race three successful logins. Exactly two tokens retain protected access. Under the current demo rule the oldest active session loses access. Test logout, expiry, account disablement and an unrelated account. |
| AUD-02 | Medium | Specify citizen profile read/edit fields and reauthentication or separate procedures for sensitive changes. | Contribution profile and citizen account profile expose different data. | OD-02/14, approved fields and ownership | Owner updates an allowed field, reads it back after login, and receives a visible failure for invalid input. A second citizen cannot read or edit it. Privilege and verified-email fields cannot be changed through a profile edit. |
| AUD-03 | High | Give local ground reports their own categories, timestamp/location provenance, optional camera/gallery attachment and idempotent committed receipt. | An observation must reach review without initiating emergency escalation. | FR-OBS-01–03, OD-03/14/15, platform and media limits | Submit with photo, without photo and after camera denial. Retry identical content after a lost response and obtain one report. Reject conflicting content under the same ID. No SOS event or assignment is created. |
| AUD-04 | High | Separate accepted ground reports from asynchronous assessment jobs, including failure, retry, expiry of worker claims and human readback. | Slow inference must not lose evidence or postpone intake. | FR-AI-RV-01, service identity, approved retry/timeout bounds | With inference offline, obtain a committed report and an explicit job state. Crash a worker, recover or requeue under policy, then race two workers. Persist one attributable result for that assessment version while preserving review history. |
| AUD-05 | High | Define separately the authenticity result and extracted ground indicators, with input provenance, uncertainty and limitations. | A phrase match can report a negated hazard. A confidence score for authenticity does not validate location, an image or an extracted fact. | OD-18/22, permitted text/duplicate inputs, annotated fixtures | Compare “road blocked,” “road is not blocked” and ambiguous text. Meet approved extraction expectations or flag uncertainty. Record version, time and source. Test each approved authenticity class, duplicate context absent and review during model outage. |
| AUD-06 | High | Define a ground-report evidence request, citizen response and renewed human decision, with separate public explanation and private reviewer evidence. | Requesting more information has little value if the contributor cannot respond to the same report. | FR-OBS-04, FR-VER-03/04, OD-02/11/14/20 | Reviewer requests evidence. Only the reporter may supplement that report. Two reviewers submit conflicting revisions; only one takes effect. History preserves actor, time, reasons and evidence versions. Pending, insufficient and rejected claims produce no deduction. |
| AUD-07 | Critical | Define atomic SOS persistence and escalation independent of inference, plus an independently versioned per-incident advisory triage job. | Team matching and area risk answer different questions. Waiting for either could hide an accepted emergency. | OD-06/10/15/20/23, eligible standard SOS events, initial urgency and latency policy | With all models unavailable, commit one incident, history and eligible escalation work before returning receipt. Replay produces one event. Authorized staff see initial priority and later reasons or failure. Nearby eligibility failure leaves the incident available. No automatic team assignment occurs. |
| AUD-08 | Critical | Define area-risk assessment as a separate geographical/time-window product with weather and permitted ground evidence, subject to an owner decision on OD-10. | Counts and individual incident priority cannot establish regional risk. | Area definition, approved sources, aggregation/privacy rules, data rights, evaluation and promotion authority | For approved fixtures, record area, validity window, source coverage, method/version, uncertainty and result. Insufficient, stale or truncated evidence produces the approved degraded/unavailable state. Compare with a baseline on held-out places and times. No incident is dispatched by this output. |
| AUD-09 | High | Specify ordered, owner-scoped inbox events, opening, response, expiry, withdrawal, deduplication and permitted preferences by event and channel. | Inbox creation, opening and volunteering have different evidentiary value. | OD-07/14/15/23, lawful participation, audience rules | Replay one event for two eligible recipients. Each sees exactly one private entry. Cross-account access fails. Opening does not volunteer. Late responses after closure or expiry fail visibly. Corrected or withdrawn alerts keep their history. |
| AUD-10 | High | Specify push-token registration, rotation, invalidation and per-device delivery attempts, including retry budget, privacy-minimized payload and permanent failures. | Delivery on a shared or reassigned device can expose an emergency. | Provider/platform approval, consent, device lifecycle, retention and operating budget | Rotate a token, log out, reassign the device and simulate provider timeout/invalid token. No subsequent personal event targets the former binding. Retries are bounded and deduplicated. Provider acceptance, device display and user action remain separate. |
| AUD-11 | High | Extend the existing assistance points ledger as the single source of points history, preserving prior balances, policy versions and source identities. | The target ER diagram could otherwise lead to a second independently writable balance. | FR-WAL-01/05–10, OD-11/12/16, migration and privacy approval | Rehearse with existing credits and reversals. Before/after balances and item IDs reconcile. Concurrent approvals for one eligible contribution post once. Failed writes roll back. Citizen readback omits internal evidence. |
| AUD-12 | Critical if sanctions enabled | Record the fixed-per-confirmed-report proposal, authority, activation gate, uniqueness rule and shortfall handling. Keep a factual false finding separate from an independently authorized finding of deliberate misuse. | A proposed 25-point deduction has no approved value, debt rule or sanction schedule. | FR-PEN-01–04, FR-WAL-07/10, OD-11/12, notice and executable appeal workflow | With approval absent, all outcomes produce zero report debits. If adopted, test one approved fixed debit per logical report under replay/concurrency, independent authorization and notice. Test balances below, equal to and above the amount against the approved rule. Successful appeal posts exactly one linked correction. |
| AUD-13 | High | Specify Admin/platform alert publication, versioned targeting and expiry/withdrawal separately from authenticated official-source ingestion and simulation. | A platform publication can otherwise appear to be a government warning. | FR-INT-01–04/07–09, OD-07/14/15, publisher grants and geospatial policy | Hidden draft is unreadable to recipients. Authorized publication reaches only eligible areas during validity. Reject stale revisions. Resolve/withdraw an opened alert and show its changed status. Outage of the official feed leaves provenance unchanged. |

## 4. Architecture consistency and implementation evidence

| Responsibility | Inputs, outputs and sequencing observed | Availability, persistence and oversight | SRS discrepancy and verification needed |
|---|---|---|---|
| Ground-report authenticity and extraction | Express commits the report. A worker submits description text to the private FastAPI validation adapter. The adapter identifies the supplied validator artifact and simulated training data. Express also extracts declared category and phrase-based mentions. | Job attempts, lease/retry times, result and assessment time persist on GroundReport. Human notes/status and image inspection use a separate review path. | OD-22 specifies four classes. The Python kit supports duplicate comparison, but the faculty adapter sends an empty recent-report list. The connected path cannot demonstrate duplicate detection from neighboring reports. Specify evidence access, abstention, false-accusation rate, extraction accuracy and review under failure. [Worker](../../backend/src/services/groundAssessment.service.ts), [adapter](../../resq_ai_demo/faculty_api.py), [kit](../../resq_ai_demo/app.py) |
| Individual emergency triage | With the feature enabled, Quick SOS or high/critical standard incidents enqueue an initial priority in the incident transaction. A separate deterministic worker uses reported severity, category and location provenance to record priority and reasons. | Stored incident ID, engine version, queue and assessment times distinguish initial and assessed states. Admin and the assigned team can inspect advisory results. It has no team-selection or dispatch authority. | No independent SRS contract for queue selection, initial priority, deadlines, fallback or override. Approve under-triage/over-triage metrics and response-time bounds. [Triage service](../../backend/src/services/emergencyTriage.service.ts), [incident service](../../backend/src/services/incident.service.ts) |
| Area-level disaster risk | Current endpoint provides time-bounded ground counts and relevant platform alerts at a verified location. A separate forecast can be requested. A 5 km/24-hour aggregate with bounded candidate sampling is a demo choice. | Endpoint explicitly returns area risk unavailable. No approved area-score artifact, serving interface, persistence or human publication procedure was evidenced. | Define geographical unit, horizon, source eligibility, missingness, freshness, forecast calibration, event-level baseline and sparse-area privacy. Keep the existing matching workstream separately attributable until the owner reconciles OD-10. [Area endpoint](../../backend/src/routes/emergencyIntelligence.routes.ts), [implementation tracker](IMPLEMENTATION_PROGRESS.md) |
| Routing system (“Model 3” in request) | Express has an HTTP routing adapter. The separate routing ref at `1884638` contains FastAPI, a synthetic road graph, closure handling, conventional A* and tests. | SRS requires graph version, current closures, distance, ETA, coverage rejection and human operational authority. No approved operational graph/deployment identified. | Use graph fixtures and known feasible/blocked paths, compare cost and constraint satisfaction, verify recalculation and unavailable states. A* has no trained artifact or classifier confidence. RL remains a separate simulation-only experiment. [HTTP adapter](../../backend/src/integrations/routing/httpRoutingClient.ts), [routing evidence and limitations](IMPLEMENTATION_PROGRESS.md) |

**Additional intelligence scope.** The supplied `priority.joblib` uses incident features. The faculty priority adapter calls the kit with an empty team list and returns priority and confidence. Full OD-10 matching needs eligible teams, specialization, availability, capacity, road conditions and competing assignments. No matching or validation artifact provides an area-risk model. §§3.25, 14 and 22 also preserve optional User Data Analysis/Reporting, optional Central AI Integration and simulation-only RL. A four-responsibility diagram must show the disposition of those workstreams explicitly. [Faculty model service](../../resq_ai_demo/faculty_api.py), [evaluation and artifacts](../../resq_ai_demo/README.md)

**Citizen and authority applications.** Flutter has distinct ground reporting and Standard/Quick emergency flows. The latter two are alternatives within emergency reporting. The SRS describes both emergency entry points well. Its generic citizen-report sequence obscures the ground-report queue, human evidence exchange and absence of SOS side effects. The Admin review desk can inspect evidence and decisions; the Rescue app presents assigned emergencies, advisory triage and team-scoped evidence. The working session service restricts Operator availability to a local nonproduction environment. The area endpoint applies an assignment predicate to Responders; its non-Responder branch has no per-incident jurisdiction predicate. The demo cannot establish production Operator jurisdiction enforcement. [Ground screen](../../mobile-app/lib/features/report_emergency/ground_reports_screen.dart), [Admin desk](../../dashboard/src/components/GroundReportDesk.tsx), [Rescue dashboard](../../dashboard/rescue-dashboard/app/page.tsx), [session service](../../backend/src/services/session.service.ts), [area endpoint](../../backend/src/routes/emergencyIntelligence.routes.ts)

**Backend and storage.** The §10 diagram correctly puts Express between clients and Prisma/MySQL. §2.7 and §19 describe a historical eight-model snapshot. The working schema now declares 25 models, including credential/session, assistance, reward, ground-review, nearby-event and triage records. The §10.2 logical diagram depicts a points wallet, transactions, penalty, appeal and redemption entities. The implemented local wallet computes its balance from existing assistance credit/reversal entries. A logical wallet does not require a second balance table. §18 historical endpoint descriptions and the change-data model need versioned annotations for current routes, aliases, flags and migration scope. [Schema](../../backend/prisma/schema.prisma), [migrations](../../backend/prisma/migrations), [versioned router mounts](../../backend/src/app.ts), [ledger routes](../../backend/src/routes/community.routes.ts)

**Weather, alerts and notifications.** The current weather adapter exposes an opt-in Open-Meteo forecast, requests three days and uses a ten-minute fresh cache. These implementation choices lack approved product-level coverage and freshness thresholds. Platform alert drafts, publication, resolution and cancellation have revision checks. Citizens' nearby SOS inbox uses foreground position leases and returns push unavailable. A published platform alert, an authorized government warning, a model inference, an email challenge and a nearby SOS are separate event sources. Rescue polling can show an assigned case; it establishes no push delivery or dispatch. [Forecast](../../backend/src/routes/currentWeather.routes.ts), [platform alerts](../../backend/src/routes/disasterAlerts.routes.ts), [inbox](../../backend/src/routes/nearbyEmergency.routes.ts), [demo runbook](DEMO_RUNBOOK.md)

### Cross-document findings

| Finding | Interpretation for the baseline |
|---|---|
| The weather audit reported no Admin publish flow or structured ground-photo intake. The implementation tracker and runbook describe later Admin publication and browser gallery upload, with corresponding source in both clients and Express. | Date the audit findings and link the subsequent evidence. The newer evidence is limited to the enabled local workflow. Official warnings, native-camera acceptance and device push still require separate evidence. [Weather audit](WEATHER_ALERT_AUDIT.md), [implementation tracker](IMPLEMENTATION_PROGRESS.md), [demo progress](DEMO_PROGRESS.md) |
| The historic code-gap analysis describes the points ledger as missing. Source now shows a local exercise policy `faculty-assistance-v1`, 25 points after recipient confirmation and independent Admin verification, a distinct Admin reversal, a match lock and unique match/kind constraint. | Update the implementation snapshot. The exercise credit gives no authority for a report reward or the proposed deduction. The interrupted changes also lack current test evidence. [Historical gap register](../analysis/SRS_CODE_GAP_ANALYSIS.md), [community routes](../../backend/src/routes/community.routes.ts), [demo progress](DEMO_PROGRESS.md) |
| §15.2 has an acceptance row for every ID, yet §21.1 and §23 summarize an older worktree. Several tests and migrations now exist in source, while the deployment guide is explicitly decision-pending. | Keep historical results tied to revision, environment and feature flags. Planned tests, branch-only code and a walkthrough each establish different levels of evidence. [Test plan](../testing/TEST_PLAN.md), [test report](../testing/TEST_REPORT.md), [deployment guide](../deployment/DEPLOYMENT_GUIDE.md) |
| Semantic overlap includes FR-CIT-03 with FR-SOS-05/06, FR-RES-08 with FR-DASH-03, FR-WAL-03 with FR-WAL-11, and FR-BT-05 with FR-BT-12. OD-03/06 supply concrete rules where older sections still say pending confirmation. | Keep stable IDs and designate one normative owner for each rule. Cross-reference the rule elsewhere. Distinguish approved outcome from open implementation details. No duplicate formal IDs were found. |
| Required or conditional capabilities beyond the demo include purpose-bound Operator grants, a tracked penalty appeal, production relay, native transport evidence, an authorized warning provider/road graph, restricted missing-person disclosure and compensation settlement. | Do not close these from a mock, local fixture, planned schema or aggregate test count. Preserve full-platform dependencies and per-phase exits. [Critical blockers](../analysis/CRITICAL_BLOCKERS.md), [phase backlog](../analysis/PHASE_IMPLEMENTATION_BACKLOG.md), [readiness review](../analysis/PHASE_1_READINESS_REVIEW.md), [project progress](../../PROJECT_PROGRESS.md) |

## 5. Security and non-functional gaps

| Concern | What already exists in the SRS | Missing decision and acceptance evidence |
|---|---|---|
| Authentication, authorization and privacy | OD-02/14/19/24; NFR-SEC-01–09; NFR-PRIV-01–06. Coordinate access and active plus default 90-day post-resolution retention are explicit. | Define production grant issuer, jurisdiction mapping, revocation latency, staff bootstrap, secret custody and service identity. Cover push tokens, attachment metadata, AI inputs/results and backups separately from incident coordinate retention. Verify revoked, reassigned, cross-owner and cross-jurisdiction reads plus deletion and exceptional disclosure. |
| Performance, scale and reliability | §13 proposes p95 ≤2 seconds for ordinary authenticated calls on a proposed 100-user/30-minute workload, excluding external waits and attachments. | Establish volumes for incident surges, fanout, uploads and pending jobs. Define intake/queue latency, starvation, backpressure, maximum stale work and degraded behavior. Measure accepted SOS during slow inference and notification backlog. |
| Availability, deployment and disaster recovery | NFR-AVAIL-01/02; §13 proposes 99.5% availability, 4-hour RTO and 1-hour RPO. OD-16 requires rehearsed migrations. | OD-17 is open. Assign service ownership, dependency budgets, hosting topology, backup encryption, restore frequency, failover and rollback triggers. Rehearse restoration with incident histories, receipt uniqueness, wallet reconciliation and valid access grants. Proposed figures are not release commitments. |
| Data integrity, contracts and maintainability | FR-API-01–04, NFR-DATA-01–03, NFR-INTEROP-01/02 and NFR-MAINT-01 cover compatibility, schema changes and unknown values. | Define idempotency scopes/horizons, conflicting replays, per-resource revision behavior, pagination, clocks, cross-version enum handling and schema ownership. Test interrupted writes and a previous mobile client against new responses. |
| Logging, audit and operational response | NFR-OBSERV-01 and NFR-AUD-01–03 require correlation, redaction and attribution. | Approve alert thresholds, audit reader roles, retention, tamper protection, privacy-safe correlation across jobs and notifications, and an on-call decision path. Inject a delayed event and failed provider call and reconstruct the timeline without precise locations or tokens. |
| Usability, accessibility and offline resilience | NFR-ACCESS-01, NFR-USE-01/02, NFR-RES-01/02 and §20 cover accessibility, truthful failure and storage proposals. | Select supported devices, languages, assistive technology and timed-action equivalent. Define queue quota, encryption/key recovery and platform-specific guarantees. Test screen-reader SOS cancellation, write failure, restart, sign-out and inaccessible camera. |
| Testing and AI governance | §§8, 14–16 require independent model evaluation, safety tests, integration, device and UAT evidence. | Agree datasets, rights, baselines, subgroup tests, promotion threshold and rollback authority per output. For area risk use held-out spatial/temporal cases; for A* use graph feasibility and cost fixtures. Assign owners, supported builds, reproducible fixtures and pass/fail criteria to §15.2. |

Examples of wording that currently admits incompatible passing implementations include “acceptable route” (FR-ROUTE-04), “useful local disaster information” (FR-VER-01), “reachable participating” for an aged position (FR-SOS-01), and “approved” scale targets where no approval exists (NFR-PERF-01). A test can check a hard exclusion or the inclusive 5 km boundary today. It cannot determine the correct maximum age of a location fix or the required diversity of two routes until the owner supplies the rule.

## 6. Business policy decisions

| Decision | Established boundary | What the owner must decide |
|---|---|---|
| Reward eligibility and amount, OD-11/12 | Useful, independently verified information and independently confirmed assistance are distinct categories; false, duplicate or malicious reports are ineligible. The demo assistance path uses an independent Admin. | Approve categories, usefulness evidence, reviewer grants, caps, effective dates, amount and treatment of re-reviewed reports. Decide whether any other authorized reviewer can verify eligibility. |
| Fixed penalty and shortfall, OD-12 | Deliberate misuse needs documented evidence. AI suspicion, pending review, rejection, honest error or insufficient evidence alone cannot justify deduction. A fixed 25-point debit remains a proposal. | Approve or reject a fixed amount per logical report, effective date and treatment of insufficient balance. Explicitly decide whether debt, carry-forward, partial collection or declining the debit is permitted. No severity/frequency formula is authorized. |
| Independent review, appeal and reversal, OD-11/12 | FR-PEN-02/04 require independence from the contributor and original disputed decision and a conflict check. FR-PEN-03 requires a tracked appeal with an independent reviewer. FR-WAL-10 preserves the original transaction. | Decide the sanction authority, whether a specific second sign-off is required at each stage, conflict rules, notice timing, response window, evidence access, suspension and corrective posting. An ordinary verification, sanction and appeal are three different decisions. |
| Emergency audience and dispatch, OD-02/20/21/23 | Attempt nearby notification for all reachable participating users reliably within 5 km, with no added product opt-in. Protect identity and precise position. Only authorized personnel assign. | Define reachability, accuracy and fix age, geographic failure, pre-assignment team alerts, channel selection, retries and permitted payloads by audience. Define post-confirmation cancellation and notify affected audiences. |
| Official warning sources, platform alert publishers and weather, OD-07 | Require trusted authenticated sources and provenance, expiry, correction and stale/unavailable states. | Choose licensed feeds, coverage, authority, freshness thresholds, conflict resolution, Admin publishing rights and withdrawal propagation. A forecast provider does not confer official-warning authority. |
| Intelligence architecture, OD-10/18/22 | Report validation and matching/priority have approved distinct advisory purposes. RL is simulation-only under OD-09. | Resolve the Model 2 naming and scope conflict, then approve area-risk purpose/data/calibration and individual triage policy, separately from dispatch authority. |
| Identity, operations and full-platform dependency gates | OD-24 settles registration limits and verification behavior. Optional financial features remain gated by OD-13. | Confirm two-session behavior, profile controls, deployment and recovery targets, native/offline trust, road graph/closure authority, safeguarding and delegated relief/compensation authority. |

## 7. Recommended SRS modifications in dependency order

1. **§§1.4, 2.1–2.3, 3.9, 3.25–3.26, 6.4, 10, 14 and 22.** Reconcile the unit of analysis, accountable human and versioned output of ground validation/extraction, incident triage, area risk, routing and existing team matching. Record the owner disposition of OD-10; preserve stable IDs, optional modules and simulation-only RL.
2. **§§3.2, 3.12, 3.15, 10.1–10.3, 11, 11.1, 11.6, 12, 18.1 and 19.** Add separate ground and emergency sequences. Show commit, queue, per-channel attempted delivery, human verification, assignment and acknowledgement; specify deadlines, evidence requests, correction, cancellation and worker failure.
3. **§§2.3, 3.2–3.4, 3.26, 6.1–6.2, 10.3 and 13.1.** Add mobile-session scope, profile fields, production Admin/Operator jurisdiction and team grants. Supply action, field, history and denial fixtures for both dashboards.
4. **§§3.14, 3.16–3.17.1, 6.5, 10.2, 11.4, 12, 18–19 and 22.** Map the logical wallet to existing immutable assistance entries, specify ground eligibility, inactive penalty proposal, negative-balance alternatives and appeal/correction states. Link each activated rule to a dated decision.
5. **§§3.7–3.8, 3.12–3.13, 3.26, 7.3–7.5, 11.5–11.6, 18 and 20.** Define forecast, platform alert, official warning and device delivery contracts; set graph coverage, route constraints and stale/failure semantics. Preserve separate channel evidence and offline responsibilities.
6. **§§4–4.1, 8–9.1, 13–13.1, 15–15.2 and 16.8.** Replace generic acceptance prose with fixtures, role, trigger, failure, expected persisted change, denied action and measurable release threshold. Link item-specific tests, owner and evidence version.
7. **§§2.7, 5–6, 16.1–16.10, 17–19.1 and 21.1–24.** Retain the dated historical audit and add a current evidence column for source, isolated test, device acceptance and policy approval. Update the architecture diagram, logical wallet ER diagram and phase dependency diagram after decisions. Keep the academic demo exit distinct from production release.

## 8. Final readiness assessment

**NOT READY — MAJOR REQUIREMENTS MISSING.** A developer can implement the specified SOS gesture, prevent credit for an unverified contribution and enforce assigned-team visibility from existing requirements. A developer cannot determine which Model 2 to build, when an area warning is valid, who receives a new SOS before assignment, whether a confirmed false report authorizes a deduction, or what balance to display after a shortfall without making policy.

Full development readiness requires a recorded resolution of the intelligence conflict, signed-off intake/triage and delivery contracts, approved or explicitly disabled reward/penalty rules with due process, concrete operational grants, and measurable acceptance gates for enabled services. The local demo and separately approved phase work retain their own scope and evidence.
