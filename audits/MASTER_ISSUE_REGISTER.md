# Master Issue Register

| Field | Value |
| :--- | :--- |
| **Document ID** | `AUD-01` |
| **Title** | Master Issue Register |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | A — Governance |

## 1. Purpose
Central register preserving all independent Codex audit findings (`DOC01-AUD-001` through `DOC01-AUD-015`) and newly identified Phase 0 documentation issues.

## 2. Historical Charter Findings (`PROJECT_CHARTER.md`)

| Issue ID | Title | Severity | Status | Source | Affected Doc | Req Refs | Blocking Phase | Notes / Remediation |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `DOC01-AUD-001` | Partial-payment activation rule omitted | `High` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-019,021,023` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified in `v1.0.3-draft` audit. |
| `DOC01-AUD-002` | Independent verification mandate too narrow | `High` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-040` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-003` | Superseded RBI framework presented as current | `High` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-008,011` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified (`Id=13374`). |
| `DOC01-AUD-004` | Incorrect DPDP commencement date | `Medium` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-031,041` | Phase 0 Freeze | Closed (`13 May 2027`) & verified. |
| `DOC01-AUD-005` | WhatsApp onboarding requirements overstated | `Medium` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-030` | Phase 0 Freeze | Remediated in `v1.0.3-draft` & independently closed. |
| `DOC01-AUD-006` | TRAI regulatory applicability insufficiently qualified | `Medium` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-029` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-007` | Google Play identity requirements overgeneralized | `Medium` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-032` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-008` | Evidence provenance terminology in `PROJECT_CHARTER.md` | `Medium` | REMEDIATED — PENDING INDEPENDENT VERIFICATION | Codex Re-Audit | PROJECT_CHARTER.md 1.0.4-draft | `REQ-040` | Phase 0 Freeze | Original OPEN at 1.0.3-draft. Prior register incorrectly claimed remediation. PH0-ISS-001 is the same defect. See evidence below. |
| `DOC01-AUD-009` | Approved scope conflated with empirical assumptions | `Medium` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-006,032` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-010` | Manual membership renewal precision | `Low` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-021` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-011` | Four-channel notification ambiguity | `Low` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-027–030` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-012` | Temporary password replacement ambiguity | `Low` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-039` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-013` | Circular approval readiness | `Low` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | `REQ-040` | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-014` | Pilot success measurement quality | `Low` | `CLOSED — INDEPENDENTLY VERIFIED` | Codex Audit | `PROJECT_CHARTER.md` | — | Phase 0 Freeze | Closed in `v1.0.2-draft` & verified. |
| `DOC01-AUD-015` | Historical Git evidence unavailable | `Informational` | INFORMATIONAL LIMITATION RETAINED | Codex Audit | Workspace | — | Non-blocking | No `.git` repository exists in workspace. |

## 3. Phase 0 Batch Open Issues (Self-Identified)
| Issue ID | Title | Severity | Status | Affected Docs | Blocking Phase | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| PH0-ISS-001 | Alias of DOC01-AUD-008 | Medium | REMEDIATED — PENDING INDEPENDENT VERIFICATION | PROJECT_CHARTER.md | A, freeze and entry | Count once. Original OPEN. See charter evidence below. |
| `PH0-ISS-002` | Exact npm/pnpm/Docker package versions unpinned | `Low` | DEFERRED WITH EXPLICIT GATE | `TECH_STACK_RESEARCH.md` | Phase 1 | Exact compatible versions must be verified against live registries during Phase 1 foundation. |
| `PH0-ISS-003` | Payment gateway selection & KYC pending | `High` | DEFERRED WITH EXPLICIT GATE | `PAYMENT_GATEWAY_DESIGN.md` | Phase 7 | Razorpay vs. Cashfree selection deferred pending KYC and recurring mandate feasibility. |
| `PH0-ISS-004` | Messaging sender ownership & cost responsibility | `High` | DEFERRED WITH EXPLICIT GATE | `NOTIFICATION_ARCHITECTURE.md` | Phase 8 | Platform-owned vs. gym-owned SMS/WhatsApp senders and cost allocation deferred to Phase 8. |
| `PH0-ISS-005` | Pre-pilot DPDP Act 2023 & Rules 2025 legal review | `High` | DEFERRED WITH EXPLICIT GATE | `DATA_LIFECYCLE.md`, `PRE_LAUNCH_CHECKLIST.md` | Before first affected personal data, even before pilot | Review roles, minors, notices and legal bases under DEC-021. Synthetic only until cleared. |

## PH0-AUDIT-A-001 · corrective evidence for PH0-REM-A-001

All rows are confirmed documentation defects assigned to Codex as remediation author. Evidence uses document keys followed by one-based line numbers. Resolve paths and original versions in [change history](CHANGE_HISTORY.md). Candidate versions are in [handoff](../docs/phases/PHASE_0_HANDOFF.md). REQ and DEC columns use numeric suffixes. A dash indicates no dependent policy. The final letters identify follow-up audits. All rows also require fresh independent A review on the exact candidate. No new closure evidence exists. Decisions, provider approvals and runtime tests remain outstanding where applicable.

| Finding | Severity | Original defect | Original evidence | REQ / DEC | Affected | Blocks | Correction and impact | Candidate evidence | Independent check | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PH0-AUD-A-001 | High | Expired Owner could read operational logs | CH246 BR17 SUB36 WEB24 RBAC31 API64 | 13 16 31 38 / 7 26 27 | P4–9 | A, freeze, P1 | Billing only, deny log exposure | RBAC31 SUB44 API64 WEB24 BR49 ISO40 | Replay expired role matrix and intersection · CDF | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-002 | High | Staff CRUD exceeded duties | CH229 RBAC22–32 DD35,38,40–41 API50–60 ISO25 | 4 19 20 21 22 23 41 / 3 11 24 | P2–6 | A, freeze, P1 | Task grants and default-denied edits prevent privilege escalation | RBAC22–40 DD35–43 API50–60 ISO39 | Compare every verb, projection and protected field · CDEF | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-003 | High | Conflicting identity and recovery paths | AUTH15–32 SUB43 API19–27 AND18,27 DD30,47 SR18–21 DEC20–23 | 2 3 4 20 33 38 39 / 3 4 5 6 7 23 25 26 41 | P2–9 | A, freeze, P1 | Proof-bound transitions prevent bypass and lockout ambiguity | AUTH34–43 SUB44 API19–27,73–76 AND28–33 DD30,47 SR18–21 DEC24–28 ERR42–44 | Walk bootstrap, lost proof, reset, refresh and expired challenge · CF | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-004 | High | Incomplete actor and ownership model | TEN16–29,43–53 DD25,35–48 RLS16–50 SR16–17 ISO19–24 | 5 23 28 34 35 36 37 38 / 41 42 | P2–9 | A, freeze, P1 | Trusted scope and triple keys prevent mixed-identity references by design | TEN15–45 DD25–57 RLS15–21 SR16–17 ISO19–41 ER48–50 LS31–35 | Check every group, malformed context, pool, leases and same-gym edges · CEF | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-005 | High | Ambiguous entitlement and duplicate extensions | MVP24–32 SUB16–26,41–43 PAY19–24 API29–47 DD20,31–34 DEC25–26,31–32 | 7 8 9 10 11 12 13 14 15 / 8 9 14 15 28 29 32 33 | P3–7 | A, freeze, P1 | One cycle ledger separates receipt and effect | SUB46–53 PAY19–24 CON23–25 DD20,31–34 API91 BR46 ROAD21–25 | Race offline, manual and recurring grants through grace · DEF | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-006 | Medium | Undefined reversals and activation | BR22–33 MEM16–30 FIN16–28 DD38–43 API56–62 CON20–22 | 21 22 23 24 25 / 10 11 12 13 30 31 40 | P5–6 | A, freeze, P1 | Committed allocations and dated examples prevent double counting | FIN16–35 MEM16–30 DD38–43 API56–62 CON20–22 BR22–33 ER50 | Recalculate both windows and race posting against activation · DEF | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-007 | Medium | Deletion lacked prerequisites | BR39 RBAC32 LIFE16–23 DD23 API37–38,53–54 DEC36 ROAD22–23 BACK19 | 17 31 41 / 19 21 35 36 | P4–11 | A, freeze, P1 | Archive first, verify holds and replay to avoid resurrection | LIFE16–31 RBAC32 API77–79 DD23 BACK19 ROAD22–29 LAUNCH25–26 | Review both request chains and restore interruption · CDEFG | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-008 | Medium | Consent and device routes disagreed | CH184–190 NOT16–25 AND27–28 DD44–46 API63,69–70 MOD27 DEC33–35 | 26 27 28 29 30 37 38 / 7 16 17 18 27 34 | P8–9 | A, freeze, P1 | Canonical binding and repeated eligibility checks constrain disclosure | NOT16–33 AND28–33 API70,80–83 DD44–46 MOD35–37 | Simulate withdrawal, retry, reassignment and provider rejection · DFG | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-009 | Medium | Missing acceptance and misleading links | MVP12–64 TM12–58 ACC15–20 TEST15–21 ISO19–30 TH18–41 | all / all | P0–11 | A, freeze, P1 | Paired criteria, parent IDs and test oracles replace nominal coverage | MVP18–123 TM18–58 TEST23–71 ISO19–41 TH18–41 ACC16–20 BR41–49 SR29–36 | Trace all rows both directions, inspect negative outcomes · B–H | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-010 | Medium | Phase dependencies circular or late | ROAD18–31 MEM29 MOD25–26 ISO15–30 PILOT15–18 LAUNCH18–23 | 2 5 7 10 11 12 13 21 22 23 28 32 / 2 8 9 12 14 20 21 22 30 38 39 | P2–11 | A, freeze, P1 | Fixtures and release gates prevent premature live use | ROAD18–31 MEM29 MOD35–37 ISO15 PILOT15–18 LAUNCH18–26 DEC22–63 | Simulate missing gateway, catalog, ledger, restore and Play · BDGH | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-011 | Medium | Inconsistent approval sequence | CH44–49,420,557 GOV21–27 DOD12–14 ROAD18,31 ACC15–26 HAND17–25 | 40 / - | P0–11 | A, freeze, P1 | Separate author, independent review, H and Founder authority | CH44–49,420,557 GOV21–27 DOD12–14 ROAD18,31 ACC15–26 HAND18–25 README28–29 | Reject self-clearance, duplicate aggregate and unresolved blockers · H | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-012 | Medium | Premature remediation label and absent findings | ISS16–41 HIST18–19 HAND18,56 CH435,531,544 | 40 / - | P0 | A, freeze, P1 | Separate alias and original evidence from pending verification | ISS25,37,43–66 HIST17–21 HAND18 CH435,531,544 | Recount unique blockers and historical closures · H | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-013 | Medium | Proposals presented as approved | ADR16–25 MVP60–64 BR22,31 AUTH15–29 MEM17–24 SR18–22 API13 | 3 5 11 21 22 23 24 25 27 28 29 30 39 / 2 3 4 5 6 10 41 42 | P1–9 | Freeze, P1 | Separate outcomes from mechanisms to preserve decision rights | ADR16–42 MVP60–72 BR22,31 AUTH15–29 MEM17–24 SR18–22 API13 STACK18–24 | Inspect ADR parents, alternatives, implications and gates · BCDH | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-014 | Medium | Quality targets not measurable | NFR14–31 DEC37–39 BACK14–19 INC14–23 TEST15–21 ROAD28–29 | 1 5 22 23 24 25 31 32 34 35 36 37 38 / 2 20 22 37 | P1–11 | Freeze, P1 | Quality cases define evidence without assuming service levels | NFR14–39 DEC41,58 BACK16–19 TEST23–27 ROAD31 | Review workload, usability, cost and recovery evidence criteria · BGH | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-015 | Medium | Unsupported region, rates and runtime | RES27,30,35–41 STACK18–24 HOST15–16 COST18–25 | 5 8 11 28 29 30 32 / 2 14 16 17 18 20 | P1–11 | A, freeze, P1 | Separate pricing inputs and primary-source capability evidence | RES24–54 STACK18–24 HOST15–16 COST18–31 PAY20 | Reopen sources and verify applicable dates, headers and units · BDGH | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-016 | Low | Counts and identity inaccurate | README1–7 HAND31 TH12–14 CON12,18–28 TEN15–30 BR15–39 NFR15–31 | 40 / - | P0 | Nonblocking | Local README identity and enumerated registers enable recount | README3–9 HAND31 TH12–14 CON12,18–28 TEN15–30 BR15–49 NFR14–39 | Recount identities and expanded method/path pairs · H | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-017 | Low | Nonportable links and history wording | README13 PILOT17 HIST17–19 CH345–350 | 40 / 22 | P0–10 | Nonblocking | Relative links and accurate historical summaries | README16 PILOT17 HIST17–21 CH570 | Resolve links and compare summary against charter · H | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| DOC01-AUD-008 | Medium | Summary described as direct inspection | CH435,531,544 ISS25,37 | 40 / - | P0 | A, freeze, P1 | Separate historical summary and independent claim provenance | CH435,531,544 RES24–33 ISS25,37 | Compare specific source labels with historical evidence · H | REMEDIATED — PENDING INDEPENDENT VERIFICATION |

PH0-REM-A-ADD-001 · Medium · A/B · MOD 1.0.0-draft lines 18,20,33 allowed mutual Identity and Tenancy dependencies despite prohibiting cycles. Directly related to A-010. Codex removed the reverse dependency and specified onboarding orchestration in MOD 1.0.1-draft lines 18–20,35. REQ-002/006, P2–3. Verify dependency direction before dependent design. REMEDIATED — PENDING INDEPENDENT VERIFICATION. No change to original audit totals.

Original actionable total 18 (5 High, 11 Medium, 2 Low), including one charter issue. Fourteen A blockers and sixteen freeze and entry blockers remain subject to independent clearance. Prior closures refer only to historical evidence.

## PH0-REM-A-002 · Remediation Ledger (Addressing `PH0-REAUD-A-001` 8 Remaining Blockers/Defects)

Preserves the `PH0-REAUD-A-001` verdict (`Independent Audit A FAIL` — 13/18 original resolved + `PH0-REM-A-ADD-001` verified resolved; 5 original + 3 new findings remaining). All 8 remaining findings below are updated to **`REMEDIATED — PENDING INDEPENDENT VERIFICATION`**:

| Finding | Severity | Root Cause | Corrected Documents & Exact Refs | Affected Reqs / DECs | Verification Method (`PH0-REAUD-A-002`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `PH0-AUD-A-003` | `High` | `API-004` & `AND` disclosed gym display name/slug pre-auth while `AUTH` required anti-enumeration | `AUTH` Sec 2–3, `AND` Sec 2, `API` `API-004`, `ERR` Sec 3 | `REQ-033,038,039` / `DEC-006,026` | Verify uniform opaque `discoveryContext`, constant-work timing, no pre-auth gym disclosure (`T-042`) | `REMEDIATED — PENDING INDEPENDENT VERIFICATION` |
| `PH0-REAUD-A-NEW-001` | `High` | Missing explicit cross-module coordination paths & sync revocation rules | `MOD` Sec 3–5 (Dependency Matrix + 22 Workflows + Mermaid) | `REQ-002–041` / `DEC-042` | Trace all 22 workflows, acyclic DAG, sync revocation, worker revalidation (`T-043`) | `REMEDIATED — PENDING INDEPENDENT VERIFICATION` |
| `PH0-AUD-A-008` | `Medium` | Incomplete notification content, delivery attempts, quota ledger & idempotency persistence | `NOT` Sec 3, `DD` `ENT-22,22B,23`, `LS` Sec 2, `ER` Sec 3, `CON` Sec 2 | `REQ-026–030,037` / `DEC-016–018,027,034` | Verify content/version, recipient evidence, attempt seq, quota `FOR UPDATE`, canonical idempotency (`T-044`) | `REMEDIATED — PENDING INDEPENDENT VERIFICATION` |
| `PH0-REAUD-A-NEW-002` | `Medium` | Missing complete operation-to-audit-event obligations | `API` Sec 3 (`AUD-EVT-001`–`015`), `SR` Sec 1 | `REQ-031` / `DEC-019` | Verify all `API-001`–`067` + `BG-01`–`07` dispositions, redaction, & isolated denial `tx` (`T-045`) | `REMEDIATED — PENDING INDEPENDENT VERIFICATION` |
| `PH0-AUD-A-009` | `Medium` | Reverse `DEC-*` mismatches, `REQ-006` phase (`P3` vs `P4`), `SR-12` exception, collective `ISO-*` links, & `T-*` gaps | `TM` Sec 2, `MVP` Sec 2 & 4, `OPEN_DECISIONS`, `SR`, `ISO` Sec 2, `TEST` Sec 2 | `REQ-006,014,018,034,037,040` / `DEC-010,025,034,042` | Verify forward/reverse links, `ISO-01`–`20` mapping, `T-042`–`047` (`111` total tests) | `REMEDIATED — PENDING INDEPENDENT VERIFICATION` |
| `PH0-AUD-A-013` | `Medium` | Conflated approved technology families vs. proposed technical mechanisms | `ADR` Sec 1 (`ADR-001`–`010`), `STACK` Sec 2, `SYS` Sec 3 | `REQ-005,022` / `DEC-002,042` | Verify 7-tier classification & paise calculation vs. `BIGINT` storage distinction | `REMEDIATED — PENDING INDEPENDENT VERIFICATION` |
| `PH0-REAUD-A-NEW-003` | `Medium` | `ADR-010` & `STACK` conflicted with `SYS` on client sharing of Drizzle DB schema | `SYS` Sec 3, `ADR` `ADR-010`, `STACK` Sec 2 | `REQ-005` / `DEC-042` | Verify server-only `packages/database` vs. client-safe `contracts`/`validation` matrix (`T-046`) | `REMEDIATED — PENDING INDEPENDENT VERIFICATION` |
| `PH0-AUD-A-016` | `Low` | Stale `SR-01`–`12` count & unenumerated `12-scenario` in `INC` | `SR` Sec 1 (`16` reqs), `INC` Sec 3 (`INC-01`–`12` + restore constraint), `TEST` (`111` tests) | `REQ-040` / `DEC-036` | Recount canonical inventories & verify `INC` restore replay constraint | `REMEDIATED — PENDING INDEPENDENT VERIFICATION` |

## PH0-REM-A-003 · current disposition, 2026-12-24

PH0-REAUD-A-002 failed the preceding candidate. Preserve earlier ledgers as author claims at their dates. The second review confirmed NEW-003 and the direct Identity–Tenancy repair, reopened PH0-AUD-A-006 and found PH0-REAUD-A2-NEW-001 within the coordination gate. Original references below use the input line numbers. Corrected references use this candidate, with all dependent edits indexed in HAND §6. REQ and DEC numbers are separated by a slash. Each row passed the stated document-level author comparison, subject to its listed limitation and fresh independent PH0-REAUD-A-003 review. No runtime evidence or approval follows.

| Finding | Severity | Prior evidence and cause | Candidate correction | REQ / DEC | Planned verification and residual | Status |
|---|---|---|---|---|---|---|
| PH0-AUD-A-003 | High | AUTH21–22/40 AND16 API23 · optional proof treated as required | AUTH20–24/47–60 AND16–18 ERR29–37 API22–23 DD53 SR20 TH25 · omission only, single-use binding and fresh checks | 020 033 038 039 / 006 026 041 | T-042, timing budgets proposed | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-REAUD-A-NEW-001 | High | MOD18–29/46–54/76–97 · reciprocal calls and competing authority | MOD16–64/86–107 SYS13 · Flow owns staged coordination, leaf Jobs and scoped recovery | 005 013 016 017 026 041 / 007 035 036 042 | T-043, runtime propagation pending | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-REAUD-A2-NEW-001 | High | MOD76 DD31 API28–30 · signup lacked required plan | SUB16–54 MOD86 DD18/31 LS28 ER20 RBAC36 API28–30/42 CON29 · initialize on explicit version selection | 002 006 007 010 / 004 008 009 023 028 | T-002/006/007, pilot terms pending | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-006 | Medium | MOD93 contradicted MEM29–30 MVP105 · reopened after direct grant regression | MOD102–104 MEM24–30 FIN24 DD38–39 ER28 CON20–30 API56–58 MVP103–105 · restored three commits | 021 022 023 / 010 011 012 030 040 | T-021/022/023, exceptions gated | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-008 | Medium | NOT23 DD44–47/56–58 · no reliable occurrence, attempt or accounting scope | NOT21–52 DD44–49/61–65 LS31 ER42–47 RLS17–27 CON27 API69 ISO29/35 · frozen media, keyed events, individual holds | 026–030 037 038 / 016 017 018 027 034 | T-044, provider proof pending | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-REAUD-A-NEW-002 | Medium | API95–113 DD22/50 · grouped reads and failed identities missing | API95–205 DD21–22/52–55 PAY22 CON23 SR24 · split methods, isolated unknowns, scoped ingress and Ops evidence | 002 003 008 011 012 031 / 014 019 032 036 | T-045/047, sink drills pending | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-009 | Medium | TM18–58 DEC22–63 ISO19–41 · 43 mismatches plus unmapped supplements | TM18–73 DEC22–63 ISO19–43 TEST70–90 MVP83–123 · direct sets, supplement matrix and fixtures | 001–041 / 006 012 028 031 034 | T-040/042–047, independent semantic review | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-013 | Medium | ADR14–15/30 STACK18–24 · family approval overextended | ADR13–30 STACK18–24 SYS42 WEB13 VPS19 BR31 FIN17 DEC63 · separate precision, tooling and role | 001 005 022–025 032 035 / 002 042 | T-046, dependency approval pending | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| PH0-AUD-A-016 | Low | DD12/44–50 RES41–54 · stale entity and source totals | DD12/18–55 RES41–64 HAND §6 · count grouped names separately | 005 026–031 040 / 042 | T-040, recount on change | REMEDIATED — PENDING INDEPENDENT VERIFICATION |

## PH0-FINAL-001 · controlling disposition on 24 December 2026

Earlier ledgers and pending labels describe their own revisions. Independent PH0-AUD-B-001 confirmed Audit A PASS before minor maintenance and recorded B CONDITIONAL. Preserve both minor corrections in handoff §6. Source for F001–F008 is original independent report §AB. All rows below have status **REMEDIATED — PENDING INDEPENDENT REVIEW**. Methods are author document walkthroughs against TEST, no runtime execution.

| ID | Original gap | Correction | Evidence | Method | Remaining proof |
|---|---|---|---|---|---|
| PH0-CR-001 | Superseded portal and credentials | Founder-approved split and role flows | CH §§13/15, AUTH, RBAC, API, DD | EC-01–30/43/45 | Security and device tests |
| PH0-AUD-B-001-F001 | Shared server implementation missing | Private server ports and restricted bootstraps | SYS §3, MOD §4, ADR-010 | EC-46 and graph check | Actual builds |
| PH0-AUD-B-001-F002 | Private cache behavior unspecified | No-store, invalidation and history gates | WEB §2, TEN runtime | EC-37/38 | Browser and proxy tests |
| PH0-AUD-B-001-F003 | Health and drain conflated | Private probes, fenced shutdown | API-054, VPS F003, INC-08 | EC-36/41 | Signal and outage drills |
| PH0-AUD-B-001-F004 | Money wire format missing | Checked paise strings through every layer | FIN F004, API conditions | EC-39 | Codec and range tests |
| PH0-AUD-B-001-F005 | Lost provider result unsafe | Durable intent and reconciliation | PAY F005, DD ENT-33, MOD WF20 | EC-32/33/44 | Provider sandbox |
| PH0-AUD-B-001-F006 | High · dump rollback could erase writes | Fence releases and reconcile through final commit | VPS F006, BACK, INC-11 | EC-31/42 | WAL and recovery drill |
| PH0-AUD-B-001-F007 | Client window missing | Version and emergency gates | AND F007, ERR | EC-40 | Signed build matrix |
| PH0-AUD-B-001-F008 | Backup authority unspecified | Separate custody and completeness checks | BACK F008, RLS amended privileges | EC-34/35 | Restore drill |
| PH0-FINAL-001-D01 | Handoff still said fresh A pending after independent confirmation | Separate prior acceptance from current review | PH-04 §2, GOV §3 | Compare report and version records | Independent candidate verification |

## PH0-REVIEW-001 · input review and draft repairs

The input is the archived 1.0.5 handoff. F001–008 have corresponding documentation controls. Retain the historical audit results. This review does not supply runtime results or independent approval of its own changes.

| ID | Finding on input | Draft repair and planned check |
|---|---|---|
| R1 | Nonce digest and selector digest alone lacked a specified alias lookup key after discovery | ENT-28 internal reference and persistent dummy semantics · EC-47 |
| R2 | Public requests and issued recovery generations were insufficiently distinguished | ENT-25 budgets and authority transitions · EC-48 |
| R3 | Enrollment endpoint lacked a local post-redemption prohibition | API-034 and WF03 constrain issuance · EC-49 |
| R4 | Admin-created Owner and Staff first-use handover was incomplete | WF01, API-014/030/057/073 · EC-50/51 |
| R5 | Number correction accepted a version without a matching Member revision column | ENT-13 and API-032/077 · EC-52 |
| R6 | Allocation row named weaker pair keys than mandatory parent triples | ENT-19 explicitly matches payment and charge by Member · EC-53 |
| R7 | Audit rows required actor UUIDs without explicit principal type for services | ENT-05/27 typed evidence · EC-54 |

All seven are corrected in draft and checked for document consistency. Deployment evidence and Founder acceptance remain pending.

## PH0-FREEZE-001 · current disposition

R1–R7 retained with EC-47 through EC-54. Parent keys for ENT-19 are explicit on ENT-17 and ENT-18. F001–F008 remain specified with their runtime gates. No separate specialist pass claimed. RC1 independent verification and Founder acceptance pending.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial Master Issue Register preserving `DOC01-AUD-001`–`015` and Phase 0 issues. | Superseded by 1.0.1-draft |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Full Audit A defect ledger and alias correction | Superseded by 1.0.2-draft |
| `1.0.2-draft` | `2026-12-24` | Antigravity | `PH0-REM-A-002` · Recorded remediation evidence for all 8 remaining `PH0-REAUD-A-001` findings (`REMEDIATED — PENDING INDEPENDENT VERIFICATION`) | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · All nine · evidence and reopening register | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | PH0-REVIEW-001 · R1–R7 | Draft changes, approval pending |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Master Issue Register alignment | RC1 pending verification and acceptance |
