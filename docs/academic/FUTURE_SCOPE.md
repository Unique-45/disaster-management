# Future Scope and Planned System Completion

**Status:** Proposed roadmap summary aligned with the master [SRS](../project-overview/SRS.md) on 30 November 2026. The SRS is pending project-owner approval. This file does not assert implementation, testing, deployment or a committed schedule.

## Proposed delivery sequence

| SRS phase | Intended area | Present evidence and open decision |
|---|---|---|
| 1–2 | Connected citizen report/SOS, authenticated authority review, receipt/history and assignment | Separate Flutter, Express/Prisma and Next.js source snapshots exist; no integrated safe release evidence. B-01–B-03 and OD-01–03/15 block first usable emergency claims. |
| 3 | Durable local queue, synchronization, approved Bluetooth/nearby/gateway paths | Native JSON-file and web-memory mobile stores, individual retry and backend batch API are separate snapshot facts. Bluetooth is mock-only. OD-04/05 pending. |
| 4 | Source-attributed alerts/observations and conventional A* route service | FastAPI A* uses a synthetic graph; live provider/graph and mobile contract are unverified. OD-07/08/15 pending. |
| 5 | Four independent AI/ML modules | RL; User Data Analysis and Report; Rescue Prioritisation; Central AI Integration each need their own purpose, data permissions, evaluation and human oversight. No complete module is verified. OD-09/10/18 pending. |
| 6 | Community assistance, independent verification, non-monetary points ledger, penalty/appeal and optional opt-in ranking | No complete ledger/appeal implementation established. OD-11/12 pending; monetary redemption remains disabled pending OD-13. |
| 7 | Learning, missing persons, compensation, relief and recovery | Sensitive authority, privacy and workflow decisions OD-14 pending; no complete service evidence. |
| 8 | Integration, testing and deployment of approved enabled scope | No current integrated test report, production topology or restore evidence. OD-17 and owner release approval pending. |

The connected first-release boundary is a **recommendation**, not an approved decision (OD-01). Offline, Bluetooth, routing, AI and rewards may be absent from that release only when clearly unavailable and unpromised. A* is conventional routing; an RL baseline must match the chosen RL task, so A* is only a candidate baseline for a comparable routing experiment.

## Completion principles

- Preserve all final-platform requirement families unless an approved SRS change removes them.
- Keep proposal, source-snapshot evidence, executed tests and operational approval separate.
- Record one authoritative document per subject in the [inventory](../DOCUMENTATION_INVENTORY.md); do not treat old Member 1–5 assignments as current staffing.
- Never claim backend, peer, gateway, recipient or authority acknowledgement without evidence at that boundary.
- Update this summary after a dated owner decision or verified implementation change, not from a mock, checklist or source file alone.
