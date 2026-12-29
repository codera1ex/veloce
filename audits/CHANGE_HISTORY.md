# Change History

| Field | Value |
| :--- | :--- |
| **Document ID** | `AUD-02` |
| **Title** | Change History |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | A — Governance |

## 1. Chronological Change Log

| Date | Document / Scope | Version | Author | Summary of Change | Authorization / Audit Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `2026-12-23` | `docs/governance/PROJECT_CHARTER.md` | `1.0.0` | Antigravity | Initial greenfield Project Charter created from Founder baseline. | Superseded |
| `2026-12-23` | `docs/governance/PROJECT_CHARTER.md` | `1.0.1-draft` | Antigravity | Pre-audit review corrections (`DOC01-PRE-AUDIT-REVIEW`). | Superseded |
| `2026-12-23` | `docs/governance/PROJECT_CHARTER.md` | `1.0.2-draft` | Antigravity | Historical remediation addressed DOC01-AUD-001 through DOC01-AUD-014. DOC01-AUD-015 remained informational. | Superseded |
| `2026-12-23` | `docs/governance/PROJECT_CHARTER.md` | `1.0.3-draft` | Antigravity | Surgical remediation (`DOC01-REMEDIATION-003`) for `DOC01-AUD-005` & `008`. | Superseded. DOC01-AUD-008 remained OPEN at this revision. |
| `2026-12-23` | Phase 0 Documentation Batch (47 new documents) | `1.0.0-draft` | Antigravity | Generated Workstreams A–I under Master Architecture and Documentation Execution Contract. | Superseded |
| `2026-12-23` | `PH0-REM-A-001` | `1.0.1-draft`, charter `1.0.4-draft` | Codex | Controlled Audit A corrections and new handoff. See [finding evidence](MASTER_ISSUE_REGISTER.md). | Superseded by `PH0-REM-A-002` |
| `2026-12-24` | `PH0-REM-A-002` (Phase 0 Remediation Batch) | `1.0.1-draft` / `1.0.2-draft` | Antigravity | Remediated all 8 remaining `PH0-REAUD-A-001` findings (`PH0-AUD-A-003,008,009,013,016` & `PH0-REAUD-A-NEW-001,002,003`) across Auth, Android, Module Boundaries, Notifications, Data Dictionary, Schema/ER/Concurrency, API/Error, Security/Isolation/Testing, MVP/Traceability/Decisions, ADRs/Stack/System, Incident Plan, and Governance registers. Preserved `PROJECT_CHARTER.md` (`1.0.4-draft`) untouched. | `CANDIDATE — PENDING INDEPENDENT VERIFICATION (PH0-REAUD-A-002)` |
| 2026-12-24 | PH0-REAUD-A-002 | PH0-REM-A-002 | Independent Codex | FAIL. Original outstanding 0/5 cleared, new 1/3 cleared, 12/13 earlier corrections preserved. A-006 reopened and PH0-REAUD-A2-NEW-001 identified. Six Audit A and seven freeze groups. | Historical verdict supersedes author claims above |
| 2026-12-24 | PH0-REM-A-003 | 1.0.3-draft for affected files | Codex | Targeted documentation correction. See issue register and handoff §6 for comparison, findings, gates and planned tests. Earlier snapshots below remain historical. | PH0-REAUD-A-003 required. No implementation authority |

## Original snapshot and change attribution

A-nnn denotes PH0-AUD-A-nnn. The first batch identified README through its manifest. The original handoff digest was measured externally. All hashes below refer only to the input, including this file. See the regenerated [candidate manifest](../docs/phases/PHASE_0_HANDOFF.md) for output identities. No historical Git evidence is available.

| Key | Path | Original version | Original bytes | Original SHA-256 | Related corrections |
| --- | --- | --- | --- | --- | --- |
| README | README.md | 1.0.0-draft | 2306 | CB4AC2F1D84373BCA0DCD15277E0CB832EF3238E8F4CCE93A8DCB924D3B3C3AB | A-011, A-016, A-017 |
| HIST | audits/CHANGE_HISTORY.md | 1.0.0-draft | 1398 | 1529270E26664563F0CDA755B100E5BEECC2481E6DA616D92DC8B77B3A411E1E | A-001, A-002, A-003, A-004, A-005, A-006, A-007, A-008, A-009, A-010, A-011, A-012, A-013, A-014, A-015, A-016, A-017, DOC01-AUD-008 |
| ISS | audits/MASTER_ISSUE_REGISTER.md | 1.0.0-draft | 5886 | 42BD3D626C36E6B1C7A11EBE551AE1A19C09CD59707D2598B11AD7A94A92BE4E | A-001, A-002, A-003, A-004, A-005, A-006, A-007, A-008, A-009, A-010, A-011, A-012, A-013, A-014, A-015, A-016, A-017, DOC01-AUD-008 |
| API | docs/api/API_CONTRACTS.md | 1.0.0-draft | 8976 | BE29B80DB5FC26940311B6A508A1C6E3E879CB85778DE90202CA9AE7A2756065 | A-001, A-002, A-003, A-005, A-006, A-007, A-008, A-013 |
| ERR | docs/api/API_ERROR_MODEL.md | 1.0.0-draft | 2215 | 93F782EF8F3F32ED9970A09F1372077A2F2DBD894E25CB3E74D174859770EB2F | A-003 |
| AND | docs/architecture/ANDROID_APPLICATION_ARCHITECTURE.md | 1.0.0-draft | 2364 | 3F7D5A3AC50397017F7BDBF1AC92222AF1E89E08146CF4E05F0DDF778B854222 | A-003, A-008 |
| AUTH | docs/architecture/AUTHENTICATION_DESIGN.md | 1.0.0-draft | 2724 | 3BE786EDC3F7E3A59B54D546DB217C663B4A4C2558A8566BCFB390042A52D030 | A-003, A-013 |
| RBAC | docs/architecture/AUTHORIZATION_MATRIX.md | 1.0.0-draft | 2949 | 7B17547408EE7EF41D3DC058AD42B2CA8ECD7DA8A0F712150BF4E7414754CFE0 | A-001, A-002, A-007 |
| LIFE | docs/architecture/DATA_LIFECYCLE.md | 1.0.0-draft | 2138 | BE4D8093B75DFB6D07604FFD0CC2DD315A53E52BB3CF9250F577240C8633C68B | A-007 |
| FIN | docs/architecture/FINANCIAL_RULES.md | 1.0.0-draft | 2446 | 90E43A9278C98E5475B564F39897223A82E87DF1C21D68DDC06EF1313DD07F5C | A-006 |
| MEM | docs/architecture/MEMBERSHIP_LIFECYCLE.md | 1.0.0-draft | 2406 | EC173DEEC100E44054FB5D83A63BCB4615229D850CBE9C7CB5F1A2DD92DE6740 | A-006, A-010, A-013 |
| MOD | docs/architecture/MODULE_BOUNDARIES.md | 1.0.0-draft | 2419 | 0D37A46C14522C1181278A22A4584E4C6BAD1B9202F2BEC9687AB86CA883E657 | A-008, A-010, PH0-REM-A-ADD-001 |
| NOT | docs/architecture/NOTIFICATION_ARCHITECTURE.md | 1.0.0-draft | 2187 | 698E5710894BC65C80F48C7A2A8598923F27FA2EA0F16F7D0956F2061983104B | A-008 |
| PAY | docs/architecture/PAYMENT_GATEWAY_DESIGN.md | 1.0.0-draft | 2235 | F2CD74A2BBC99412D19A945E8570E2B8C0834496CF50ECEC1A2F96B019BB5A64 | A-005, A-015 |
| SUB | docs/architecture/SUBSCRIPTION_LIFECYCLE.md | 1.0.0-draft | 2757 | FCBFC7E416C08D232ADDEC4219C85360CE85ED71007CD69A37ACF9012440617A | A-001, A-003, A-005 |
| SYS | docs/architecture/SYSTEM_ARCHITECTURE.md | 1.0.0-draft | 2289 | 0CD8BF8CA46ABD1E0030FC066E0D38D3CBA799FC0A9B2F81D425A8BD05294B18 | Unchanged |
| TEN | docs/architecture/TENANT_ISOLATION.md | 1.0.0-draft | 3732 | 9171FB57A2F06C629760D5B6722A4B3847BB7F94A1EA6BFDCEC7A0741129B248 | A-004, A-016 |
| WEB | docs/architecture/WEB_APPLICATION_ARCHITECTURE.md | 1.0.0-draft | 2014 | 1C669F4F06F8B790EBB1EC0774883240D20B78908E09E0CA1B8FE0D75949E0C9 | A-001 |
| DD | docs/database/DATA_DICTIONARY.md | 1.0.0-draft | 9474 | 0847D778014D81341FAA028A83FCFA3A60A6A4112847579705A3630E7B23F610 | A-002, A-003, A-004, A-005, A-006, A-007, A-008 |
| CON | docs/database/DATABASE_CONCURRENCY_DESIGN.md | 1.0.0-draft | 3401 | D5A84C965C7AC98CE97F72DA6C1ED0A0660D0B78B0CA647E06EF337A26E48F59 | A-005, A-006, A-016 |
| ER | docs/database/ENTITY_RELATIONSHIPS.md | 1.0.0-draft | 2062 | 74005E3EE57DF359867A2D4B0BCFABF4594388C09EE8B8D21CEE1505596D669B | A-004, A-006 |
| LS | docs/database/LOGICAL_SCHEMA.md | 1.0.0-draft | 2608 | E0B7EB00B20BD2505910322678DB2299C5985B485315AA5A1F06000051E553F4 | A-004 |
| RLS | docs/database/RLS_POLICY_DESIGN.md | 1.0.0-draft | 2737 | 4E067083BF5181FD2602406A6E1FC42D0A7A1084A30D1115289529A62B4222A1 | A-004 |
| ADR | docs/decisions/ARCHITECTURE_DECISIONS.md | 1.0.0-draft | 3385 | B7CA688E5C577C912A1AC5C2EDEBC5D3706687412E8110056B0972F895E366EE | A-013 |
| GOV | docs/governance/DEVELOPMENT_GOVERNANCE.md | 1.0.0-draft | 2906 | CA1D8572E745BFC5991EB7871D6301E520CBA0C051AF0A26D0532CE980FD085A | A-011 |
| CH | docs/governance/PROJECT_CHARTER.md | 1.0.3-draft | 50410 | 0641B78C5BAFD033F809BF6ADACF18B160518A65255681B348A8993C7EF8C628 | A-011, A-012, A-017, DOC01-AUD-008 |
| DOD | docs/phases/DEFINITION_OF_DONE.md | 1.0.0-draft | 1909 | 444AAF17BBAD8FF93201BB8732270227E2028ED0C7BADC4554A3ED951BDAC038 | A-011 |
| ROAD | docs/phases/IMPLEMENTATION_ROADMAP.md | 1.0.0-draft | 2797 | 41CB621FE89CC76EB191E1B1617115704B71D5110B924FE4A5A793A63E06C564 | A-005, A-007, A-010, A-011, A-014 |
| ACC | docs/phases/PHASE_0_ACCEPTANCE_CRITERIA.md | 1.0.0-draft | 1777 | 705774366623A7EDBE90CA57182BDE3F14E89C890914D21E0590FFFBD791C707 | A-009, A-011 |
| HAND | docs/phases/PHASE_0_HANDOFF.md | 1.0.0-draft | 10611 | 35E43140110AB84CB96EF245DA1E738315EB309C6737E393B9C813947401EFE7 | A-001, A-002, A-003, A-004, A-005, A-006, A-007, A-008, A-009, A-010, A-011, A-012, A-013, A-014, A-015, A-016, A-017, DOC01-AUD-008 |
| BR | docs/requirements/BUSINESS_RULES.md | 1.0.0-draft | 3203 | 78524478D9C0C528F4898C3D2EB489BBBCB4B99AB1BE09F8BACB62BB4D4B1969 | A-001, A-005, A-006, A-009, A-013, A-016 |
| MVP | docs/requirements/MVP_REQUIREMENTS.md | 1.0.0-draft | 5250 | 08E350CB4239B65E7C0DC8B68E1CCC7FC1F53143282BAE3BEE2440D4F2551E80 | A-009, A-013 |
| NFR | docs/requirements/NON_FUNCTIONAL_REQUIREMENTS.md | 1.0.0-draft | 2270 | 42868D80887312E2EFC27DCCF12191C4A629A61F3FE08B7DEC770D71D0228AD5 | A-014, A-016 |
| DEC | docs/requirements/OPEN_DECISIONS.md | 1.0.0-draft | 6227 | C42596ACFCBF4CECCF90D1C0BC6DCCDFF665CF4C71966A77AC2AE43A6BEE1BA1 | A-003, A-010, A-014 |
| TM | docs/requirements/TRACEABILITY_MATRIX.md | 1.0.0-draft | 7009 | BF2A4AB4E33F95B7BCD81CB3DE9A0ACC1BD379E33C79F0936902097F3E79678C | A-009 |
| RES | docs/research/RESEARCH_SOURCE_REGISTER.md | 1.0.0-draft | 7694 | CC2160E8EBE41ABEADF93407ECD5C4FF0448A2DAEFEE8FE3F84F1AB23F75F38E | A-015, DOC01-AUD-008 |
| STACK | docs/research/TECH_STACK_RESEARCH.md | 1.0.0-draft | 2970 | 2D73CA3D805100D289B382C8D3FE9BD3D71C1DCB3586E15303FBB0E1DBCB1E86 | A-013, A-015 |
| BACK | docs/runbooks/BACKUP_AND_RECOVERY_PLAN.md | 1.0.0-draft | 1564 | 7ACE2E413958C523C6A48708610E255B6B948E80F50DA93DE98FD2651760334D | A-007, A-014 |
| INC | docs/runbooks/INCIDENT_RESPONSE_PLAN.md | 1.0.0-draft | 1997 | 0B5D909C548991B7731079016438F860B241BA3587F00A1851C934999A6E4DDF | Unchanged |
| COST | docs/runbooks/OPERATING_COST_MODEL.md | 1.0.0-draft | 2230 | 96CB0E7596EFE2F09607C1FE02E5F54C4E3A977CC29C2EC571CDA5E754E7C58C | A-015 |
| PILOT | docs/runbooks/PILOT_ACCEPTANCE_PLAN.md | 1.0.0-draft | 1650 | 977615799CFFE2851D7E0F2FB272208E2CC9E283DB3F14FAC1260101A17252C6 | A-010, A-017 |
| LAUNCH | docs/runbooks/PRE_LAUNCH_CHECKLIST.md | 1.0.0-draft | 1933 | 5777BD2789C55E02971A143423ABFE3245A12A8F98095FCB1D6F1F4203DEFD42 | A-007, A-010 |
| HOST | docs/runbooks/PRODUCTION_HOSTING_PLAN.md | 1.0.0-draft | 1606 | FF07B30669761737F92F62574AFC3BF02D26315BBB8037DDF4C48AA3386B8D98 | A-015 |
| VPS | docs/runbooks/VPS_DEPLOYMENT_PLAN.md | 1.0.0-draft | 1630 | 71E378C6F62E155D18E1F86D53743970CBE552D3519B35964D87C1D72D1ADB0E | Unchanged |
| SR | docs/security/SECURITY_REQUIREMENTS.md | 1.0.0-draft | 2174 | DD632B255F585B8B8AEF700080B36BB3821A3E89C4CF2781C65CAC803D59AC9A | A-003, A-004, A-009, A-013 |
| TH | docs/security/THREAT_MODEL.md | 1.0.0-draft | 5658 | 023BE2AB91B3FA88343C447B3D11EACC48B93B08AD4CD82D4468EBDEA1CD817F | A-009, A-016 |
| ISO | docs/testing/TENANT_ISOLATION_TEST_PLAN.md | 1.0.0-draft | 2633 | B66EA9BCF2605133D9C46367FC47AA36076E892101E78BDB352BA841A5CA54D7 | A-001, A-002, A-004, A-009, A-010 |
| TEST | docs/testing/TESTING_STRATEGY.md | 1.0.0-draft | 1773 | 3A563038F70608226505C4ABBA813EA1E869BB5C53DE0CEADB0D53EDA03DA452 | A-009, A-014 |


## PH0-FINAL-001 · 2026-12-24 · 1.0.5-draft

Founder supplied PH0-CR-001 and authorized consolidated remediation. Codex reconciled portal, recovery, Staff grants, identity ownership, contracts, evidence, gates and all eight PH0-AUD-B-001 findings. See AUD-01 and PH-04 current crosswalk. Earlier logs remain historical. Independent ChatGPT review, Founder approval and freeze pending. No Phase 1 authority.

Superseded wording preserved here only. Charter §15 previously said “Single web application serving Super Admin, Gym Owner, and fixed-role Gym Staff according to role-based access control.” Staff previously operated under “fixed, restricted permissions assigned by the system.” BR-AUTH-01 used “gym-scoped User ID and Password.” AC-REQ-033-01 allowed “authenticate scoped credentials directly or with valid bound context”. DEC-003 proposed global Staff email, DEC-023 allowed an alternative selector and DEC-004 left recovery direction open. The prior specialist sequence required A–G then H. Historical handoff annexes retain their original identifiers and line references.

## PH0-REVIEW-001 · 24 December 2026

Reviewed uploaded PH0-FINAL-001. The archive fingerprint differs from the previously reported archive. Its handoff and charter match the supplied SHA-256 values and all 47 remaining payloads match the embedded manifest. Current changes are draft specifications. The charter and historical sign-offs are unchanged.

- DATA_DICTIONARY.md — Alias binding, setup, recovery, typed audit evidence and allocation parent keys.
- AUTHENTICATION_DESIGN.md — Resolve discovery from server-held alias and separate enrollment from assisted recovery.
- RLS_POLICY_DESIGN.md — Resolve one alias without broadening tenant grants.
- AUTHORIZATION_MATRIX.md — Limit registration authority and distinguish assisted projections.
- API_CONTRACTS.md — Bind first-use, assisted recovery, aliases and number revision to existing operations.
- MODULE_BOUNDARIES.md — Align WF01 and WF03 with invitation and initial credential guards.
- SUBSCRIPTION_LIFECYCLE.md — Ensure an Admin-created gym can complete Owner onboarding.
- WEB_APPLICATION_ARCHITECTURE.md — Clarify purpose-specific onboarding and stale update UX.
- ANDROID_APPLICATION_ARCHITECTURE.md — Clarify pre-session switching and expired temporary access.
- TESTING_STRATEGY.md — Add eight regression fixtures for review corrections.
- TRACEABILITY_MATRIX.md — Index review cases and mandatory proof operations.
- Updated issue ledger, handoff and integrity manifest. No implementation or phase transition.

## PH0-FREEZE-001 · 2026-12-24 · 1.0.7-draft

PH0-FREEZE-001 · 24 December 2026 · v1.0.0-rc1. Founder decisions approved as recorded in OPEN_DECISIONS. PH0-REVIEW-001 addressed the preceding candidate. The release checks are author checks. Independent verification of the exact RC1 manifest remains required before final Founder acceptance and freeze. Phase 1 requires separate authorization.

Integrated 14 reviewed revisions. Aligned DEC-002/020/036/037/042, Owner-only permissions, monetary wire rules, allocation keys, recovery evidence, quality protocol and change control. Preserved the original snapshot and reviewed ZIP outside the repository. See PH-04 §9 for release evidence.
