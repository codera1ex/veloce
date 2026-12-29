# Phase 0 Handoff & Integrity Manifest

| Field | Value |
| :--- | :--- |
| **Document ID** | `PH-04` |
| **Title** | Phase 0 Handoff & Integrity Manifest |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | I — Implementation Governance |

## 1. Purpose
Use §9 for RC1, §8 for the review revision, §7 for the input baseline and §3 for the current manifest. Sections 4–6 are immutable historical evidence, including former wording, line references, counts, pending statuses and superseded discovery scenarios. Use §9 and current linked specifications for review. *(Per Section 68 of the Master Contract, this file's own final SHA-256 is reported externally in the Final Execution Report to avoid self-referential hashing.)*

## 2. Domain coverage (historical audit labels)

| Audit | Scope | Relevant Documents |
| :--- | :--- | :--- |
| **Audit A** | Governance, Requirements and Research Integrity · prior independent PASS before maintenance | `PROJECT_CHARTER.md` (current amendment pending independent review), `DEVELOPMENT_GOVERNANCE.md`, `MASTER_ISSUE_REGISTER.md`, `CHANGE_HISTORY.md`, `MVP_REQUIREMENTS.md`, `BUSINESS_RULES.md`, `NON_FUNCTIONAL_REQUIREMENTS.md`, `OPEN_DECISIONS.md`, `RESEARCH_SOURCE_REGISTER.md`, `TRACEABILITY_MATRIX.md` |
| **Audit B** | Technology & System Architecture · prior CONDITIONAL | `TECH_STACK_RESEARCH.md`, `ARCHITECTURE_DECISIONS.md`, `SYSTEM_ARCHITECTURE.md`, `MODULE_BOUNDARIES.md`, `WEB_APPLICATION_ARCHITECTURE.md`, `ANDROID_APPLICATION_ARCHITECTURE.md` |
| **Audit C** | Security & Tenancy | `TENANT_ISOLATION.md`, `AUTHENTICATION_DESIGN.md`, `AUTHORIZATION_MATRIX.md`, `SECURITY_REQUIREMENTS.md`, `THREAT_MODEL.md` |
| **Audit D** | Business & Financial Architecture | `SUBSCRIPTION_LIFECYCLE.md`, `MEMBERSHIP_LIFECYCLE.md`, `FINANCIAL_RULES.md`, `PAYMENT_GATEWAY_DESIGN.md`, `NOTIFICATION_ARCHITECTURE.md`, `DATA_LIFECYCLE.md` |
| **Audit E** | Database Architecture | `LOGICAL_SCHEMA.md`, `DATA_DICTIONARY.md`, `ENTITY_RELATIONSHIPS.md`, `RLS_POLICY_DESIGN.md`, `DATABASE_CONCURRENCY_DESIGN.md` |
| **Audit F** | API Architecture | `API_ERROR_MODEL.md`, `API_CONTRACTS.md` |
| **Audit G** | Infra, Testing & Operations | `TESTING_STRATEGY.md`, `TENANT_ISOLATION_TEST_PLAN.md`, `VPS_DEPLOYMENT_PLAN.md`, `PRODUCTION_HOSTING_PLAN.md`, `OPERATING_COST_MODEL.md`, `BACKUP_AND_RECOVERY_PLAN.md`, `INCIDENT_RESPONSE_PLAN.md`, `PRE_LAUNCH_CHECKLIST.md`, `PILOT_ACCEPTANCE_PLAN.md` |
| **Audit H** | Aggregate consistency in consolidated verification | All 48 documents. Independent ChatGPT review and Founder approval pending. |

## 3. Document Integrity Manifest (47 Pre-Handoff Files + `PHASE_0_HANDOFF.md`)

| Path | ID | Version | Size (B) | SHA-256 | Audit Status |
| :--- | :--- | :--- | ---: | :--- | :--- |
| `README.md` | `IDX-01` | `1.0.7-draft` | 3694 | `A643CFFF5E9B65D3E4B9AA79E4F4665214E46C5BD2452E4D59CFE27293202C59` | PENDING INDEPENDENT VERIFICATION |
| `audits/CHANGE_HISTORY.md` | `AUD-02` | `1.0.7-draft` | 14389 | `7080485085A9F70E4982FFD00783F92B6F7F861339DC3F08847446ED263EB44E` | PENDING INDEPENDENT VERIFICATION |
| `audits/MASTER_ISSUE_REGISTER.md` | `AUD-01` | `1.0.7-draft` | 27189 | `6AEC8DD1F80BC58037D1A3BF62D3B8D77A1CD1C6534D849F2A711FB2702D2FAD` | PENDING INDEPENDENT VERIFICATION |
| `docs/api/API_CONTRACTS.md` | `API-02` | `1.0.6-draft` | 44791 | `CDB985EA7E01F5EBCA9494E2AB341CF8F4ADA299F71047A7FE1E07F1FB6EF87A` | PENDING INDEPENDENT VERIFICATION |
| `docs/api/API_ERROR_MODEL.md` | `API-01` | `1.0.5-draft` | 3591 | `0CFBD25948A0EE5975E678A2819C9750B7FFBC000F6985D03CCCEEC94BBE9F81` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/ANDROID_APPLICATION_ARCHITECTURE.md` | `ARCH-04` | `1.0.6-draft` | 5194 | `7A5A3BFF8D093B7988DE4849973CC4E1E61D85B193EB052BEC70A55C1066EF16` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/AUTHENTICATION_DESIGN.md` | `SEC-ARCH-02` | `1.0.6-draft` | 14928 | `9352E52F64F2E17B38291C66F9939930942722FC119A2BDC3A5CCF4D1C6A6FB8` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/AUTHORIZATION_MATRIX.md` | `SEC-ARCH-03` | `1.0.7-draft` | 7612 | `AE6C426821E72D2F3EB2CF6FEA547D5E2F0737FB95545F9B1575D98FAD1D39EC` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/DATA_LIFECYCLE.md` | `BUS-ARCH-06` | `1.0.5-draft` | 4077 | `3E97CA989E959F3CEE3A853B9C55529674A13FB9AC4A90E4E06AE6B22B574E53` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/FINANCIAL_RULES.md` | `BUS-ARCH-03` | `1.0.7-draft` | 6693 | `0F6704729D2763FC2FA79D88AA8A96858A9EFBFD3DAD9D093A7E515FE11BAF21` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/MEMBERSHIP_LIFECYCLE.md` | `BUS-ARCH-02` | `1.0.3-draft` | 3841 | `21E246B4B9E967D2940D6B915E9A7E057849736B63CDB9A5CEF0984C4F2D19A7` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/MODULE_BOUNDARIES.md` | `ARCH-02` | `1.0.6-draft` | 18528 | `79F8559725060FD7DBB211AD1DEFD991F6CBEE027FAEDF5BD12DF9E01194B6A6` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/NOTIFICATION_ARCHITECTURE.md` | `BUS-ARCH-05` | `1.0.5-draft` | 10932 | `2399F063F1EC01ADA505ADCFA94E24C62AB4A14B8303FF9C903680151D8BC316` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/PAYMENT_GATEWAY_DESIGN.md` | `BUS-ARCH-04` | `1.0.5-draft` | 4802 | `4E67304E141BEA46BB26A43D051AB879CD569291D2E4041A8CA8CED4B21553CF` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/SUBSCRIPTION_LIFECYCLE.md` | `BUS-ARCH-01` | `1.0.6-draft` | 8972 | `695C22D0E6886088CBDA8328DCDAF3B94CDA4E3031DA604AE46379511CE609A4` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/SYSTEM_ARCHITECTURE.md` | `ARCH-01` | `1.0.5-draft` | 3917 | `F911270C36C388FB8C0B20E8CCAE30563F33AD54AB085AA49FBE5DB83EC9D0AA` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/TENANT_ISOLATION.md` | `SEC-ARCH-01` | `1.0.5-draft` | 5358 | `A487EDCA8CD7194B2EF909D7AC1F5DF2982FC366BC0BA316127BB461891E07E2` | PENDING INDEPENDENT VERIFICATION |
| `docs/architecture/WEB_APPLICATION_ARCHITECTURE.md` | `ARCH-03` | `1.0.7-draft` | 4567 | `F79A40EE84013ECD08E85AC44765ED682A78BFB1A6E141EBF48EA8B34D531A13` | PENDING INDEPENDENT VERIFICATION |
| `docs/database/DATA_DICTIONARY.md` | `DB-02` | `1.0.7-draft` | 29435 | `CF4785C9B9FF66720C2E0C0CA08296399EF8E95DF0F68B14EC304E61F07CC989` | PENDING INDEPENDENT VERIFICATION |
| `docs/database/DATABASE_CONCURRENCY_DESIGN.md` | `DB-05` | `1.0.5-draft` | 5708 | `7C1A835F2E2A2A40C2084BD63A57EBABB548BEF3CFA457DB818562903DB82638` | PENDING INDEPENDENT VERIFICATION |
| `docs/database/ENTITY_RELATIONSHIPS.md` | `DB-03` | `1.0.5-draft` | 4450 | `7453AA6D5FD8FF67BA7FF0998FA4B6C3C4795DC1778CDA5F4BE069B0DA854616` | PENDING INDEPENDENT VERIFICATION |
| `docs/database/LOGICAL_SCHEMA.md` | `DB-01` | `1.0.5-draft` | 4395 | `0F288B758DC44304A02C811FE185B36D45106D2A04DD6F4F7C648317F4477AB2` | PENDING INDEPENDENT VERIFICATION |
| `docs/database/RLS_POLICY_DESIGN.md` | `DB-04` | `1.0.6-draft` | 6198 | `ECFF180942809B0D1C236E10CE88274726068DE18B30E128EBC88420B4B4971A` | PENDING INDEPENDENT VERIFICATION |
| `docs/decisions/ARCHITECTURE_DECISIONS.md` | `DEC-DOC-01` | `1.0.7-draft` | 8755 | `1DF54E2CC7562CAABE78FF335830FC27016EBFD1A5B9492FAFE13645CC7455D0` | PENDING INDEPENDENT VERIFICATION |
| `docs/governance/DEVELOPMENT_GOVERNANCE.md` | `GOV-02` | `1.0.7-draft` | 4693 | `313005C32F9A75670A004032E8BB00B832D122AA49A625392A5858CD08584818` | PENDING INDEPENDENT VERIFICATION |
| `docs/governance/PROJECT_CHARTER.md` | `DOC-01` | `1.0.7-draft` | 51802 | `FD701E4C2FA71BF11BC31847ECDA766E3F0950E1AE6FF61DAA89009D5081EABB` | PENDING INDEPENDENT VERIFICATION |
| `docs/phases/DEFINITION_OF_DONE.md` | `PH-02` | `1.0.5-draft` | 2709 | `BF581AB5F10B979494690529BDC98B87A15727E46E75281F5D943886CB03D26C` | PENDING INDEPENDENT VERIFICATION |
| `docs/phases/IMPLEMENTATION_ROADMAP.md` | `PH-01` | `1.0.7-draft` | 4681 | `3C7FEBA26EC850ABDF5CF6FBB322388F327727CF4157ADF31A02EF483C565000` | PENDING INDEPENDENT VERIFICATION |
| `docs/phases/PHASE_0_ACCEPTANCE_CRITERIA.md` | `PH-03` | `1.0.7-draft` | 3134 | `CDDCF29EBD9479190C9A43AD871A8D5F4319701404430E071A70C36AFD2EBA09` | PENDING INDEPENDENT VERIFICATION |
| `docs/phases/PHASE_0_HANDOFF.md` | `PH-04` | `1.0.7-draft` | — | Reported externally | PENDING INDEPENDENT VERIFICATION |
| `docs/requirements/BUSINESS_RULES.md` | `REQ-DOC-02` | `1.0.7-draft` | 4870 | `2BA3D4926AAEE28F23312146A666455C167DE0C5D5AA25A38F960494DE8E3716` | PENDING INDEPENDENT VERIFICATION |
| `docs/requirements/MVP_REQUIREMENTS.md` | `REQ-DOC-01` | `1.0.7-draft` | 17981 | `E4BA561436C971E6DF3CE8FC1B8DF2C6F6599F56C918D6CD5FA181045432A7EF` | PENDING INDEPENDENT VERIFICATION |
| `docs/requirements/NON_FUNCTIONAL_REQUIREMENTS.md` | `REQ-DOC-03` | `1.0.7-draft` | 5150 | `2F5EE2E615CF2C33DDC5FD07DCA5412017CDCC0E7EB45FDAB3A8EA80457A7079` | PENDING INDEPENDENT VERIFICATION |
| `docs/requirements/OPEN_DECISIONS.md` | `REQ-DOC-04` | `1.0.7-draft` | 15584 | `59D436E9646A0FF575D65DA2D9571FD07BA5BB6F9B7D584BAFBA82257E4972FA` | PENDING INDEPENDENT VERIFICATION |
| `docs/requirements/TRACEABILITY_MATRIX.md` | `REQ-DOC-05` | `1.0.7-draft` | 17882 | `19717AD560F3DCBCC02DF58879C0E339E93697E46ED11AA81142784F26E65DF8` | PENDING INDEPENDENT VERIFICATION |
| `docs/research/RESEARCH_SOURCE_REGISTER.md` | `RES-01` | `1.0.5-draft` | 13040 | `880EE8C1F04D1E144F7889A9AC459C978C42F6D367E6A9BCECF377D72D1FE346` | PENDING INDEPENDENT VERIFICATION |
| `docs/research/TECH_STACK_RESEARCH.md` | `RES-02` | `1.0.7-draft` | 4179 | `8C69A0995AE7D7C67B67FFDE7EF0EF7086658751EFEB41D5A883AB9C20C6F63A` | PENDING INDEPENDENT VERIFICATION |
| `docs/runbooks/BACKUP_AND_RECOVERY_PLAN.md` | `OPS-04` | `1.0.7-draft` | 6161 | `C933AF2FBE56D2CF2670876B2B93EB5490E330DB1C5DB54E14F11369DB16EC68` | PENDING INDEPENDENT VERIFICATION |
| `docs/runbooks/INCIDENT_RESPONSE_PLAN.md` | `OPS-05` | `1.0.5-draft` | 3979 | `6E698A0B21AFA6D1D7E232B97264C77405D5197ACB025A936D02126F84558338` | PENDING INDEPENDENT VERIFICATION |
| `docs/runbooks/OPERATING_COST_MODEL.md` | `OPS-03` | `1.0.1-draft` | 2777 | `122832ADC31703AE4DE5F26ED3E6D63E500865A64C3958E5C7BB2565257C5AC3` | PENDING INDEPENDENT VERIFICATION |
| `docs/runbooks/PILOT_ACCEPTANCE_PLAN.md` | `OPS-07` | `1.0.1-draft` | 1998 | `E1270FB665835C8FD9BB448B8D224B564558E6E08191E06526AEDB553FF02EAA` | PENDING INDEPENDENT VERIFICATION |
| `docs/runbooks/PRE_LAUNCH_CHECKLIST.md` | `OPS-06` | `1.0.5-draft` | 2915 | `4B7C7C9D12F309620919ED15DFA016C7151D8B3DA18E59BC5EE889274B25025D` | PENDING INDEPENDENT VERIFICATION |
| `docs/runbooks/PRODUCTION_HOSTING_PLAN.md` | `OPS-02` | `1.0.5-draft` | 2237 | `1C8E74FAA3CBCB3BB6147AB205F52617468457E66FF64402D0C1E7D8E57B940D` | PENDING INDEPENDENT VERIFICATION |
| `docs/runbooks/VPS_DEPLOYMENT_PLAN.md` | `OPS-01` | `1.0.5-draft` | 5712 | `795571917D70F3E18BD0D92992E4B1610203494E21DC49A4D617F07BBA8D4EB4` | PENDING INDEPENDENT VERIFICATION |
| `docs/security/SECURITY_REQUIREMENTS.md` | `SEC-01` | `1.0.7-draft` | 4439 | `50D023984D68FAEE87D942EA91D81A901F4BB9018C0CEA22059FB103DA4DEA0D` | PENDING INDEPENDENT VERIFICATION |
| `docs/security/THREAT_MODEL.md` | `SEC-02` | `1.0.5-draft` | 6420 | `E780D37E9BC4FDC8CE4F1C080380E3560DA6DF07B3283116F708E9FD4C9B189B` | PENDING INDEPENDENT VERIFICATION |
| `docs/testing/TENANT_ISOLATION_TEST_PLAN.md` | `TST-02` | `1.0.5-draft` | 5559 | `28AFD574835285A59B69AD896ED279126B3A758E61244F2E652062022B23C28A` | PENDING INDEPENDENT VERIFICATION |
| `docs/testing/TESTING_STRATEGY.md` | `TST-01` | `1.0.7-draft` | 23098 | `668EDB82DB674692F8956AC8E1F14225601D91766CC5BDC5AD071BB370333F57` | PENDING INDEPENDENT VERIFICATION |

## 4. PH0-REM-A-001 execution report annex

Codex is the authorized remediation author. Batch drafting and correction confer no approval. This is a document self-review only. Require fresh independent verification outside the authoring context. No implementation, runtime tests or later audits started. The original 14 A blockers and 16 freeze and entry blockers await independent disposition. Review [finding evidence](../../audits/MASTER_ISSUE_REGISTER.md) lines 49–68 and [input identities](../../audits/CHANGE_HISTORY.md) lines 28–75. Preserve DOC01-AUD-015 as an informational limitation.

### E. Requirement regression

Original PH0-AUDIT-A-001 totals supplied in the contract are 14 complete, 22 partial, five contradictory and zero missing. The reconstructed prior row labels below yield 12 complete and 24 partial with the same five contradictions. Treat the row attribution as provisional pending comparison with the original audit. Do not infer which two rows differ.

All 41 original requirement statements are preserved. For this self-review, complete means the core outcome and denial are specified without further business interpretation. Partial means a decision can still change an observable branch, even where a safe interim rule is specified. The resulting 15 complete and 26 partial rows are a conservative assessment of effective behavior. No contradictory or missing baseline statement identified. Regression describes document review only. Technical validation and independent acceptance remain pending for every row. TM refers to [traceability](../requirements/TRACEABILITY_MATRIX.md), MVP to [acceptance definitions](../requirements/MVP_REQUIREMENTS.md). Design IDs resolve in the manifest. See [decision gates](../requirements/OPEN_DECISIONS.md) for options and [tests](../testing/TESTING_STRATEGY.md) for fixtures.

| Requirement | Prior reconstruction | Current | Criteria | Design and lines | Planned test | Decisions | Outstanding behavior | Regression |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| REQ-001 | Partial | Complete | AC-REQ-001-01, AC-REQ-001-02 | ARCH-03 · TM 18 · MVP 83 | T-001 | DEC-001, DEC-037 | Baseline specified | Preserved |
| REQ-002 | Partial | Partial · gated | AC-REQ-002-01, AC-REQ-002-02 | SEC-ARCH-02 · TM 19 · MVP 84 | T-002 | DEC-004, DEC-023, DEC-041, DEC-006, DEC-022 | Owner identity and proof | Conditional |
| REQ-003 | Partial | Partial · gated | AC-REQ-003-01, AC-REQ-003-02 | SEC-ARCH-02 · TM 20 · MVP 85 | T-003 | DEC-005, DEC-025, DEC-006, DEC-041 | MFA recovery authority | Conditional |
| REQ-004 | Partial | Partial · gated | AC-REQ-004-01, AC-REQ-004-02 | SEC-ARCH-02 · TM 21 · MVP 86 | T-004 | DEC-003, DEC-004, DEC-006, DEC-041 | Staff identifier and recovery | Conditional |
| REQ-005 | Partial | Complete | AC-REQ-005-01, AC-REQ-005-02 | SEC-ARCH-01 · TM 22 · MVP 87 | T-005 | DEC-042, DEC-002, DEC-020, DEC-037, DEC-022 | Baseline specified | Preserved |
| REQ-006 | Complete | Complete | AC-REQ-006-01, AC-REQ-006-02 | DB-01 · TM 23 · MVP 88 | T-006 | N/A fixed invariant | Baseline specified | Preserved |
| REQ-007 | Partial | Partial · gated | AC-REQ-007-01, AC-REQ-007-02 | BUS-ARCH-01 · TM 24 · MVP 89 | T-007 | DEC-008, DEC-028, DEC-022 | Plan entitlements and eligibility | Conditional |
| REQ-008 | Complete | Complete | AC-REQ-008-01, AC-REQ-008-02 | BUS-ARCH-04 · TM 25 · MVP 90 | T-008 | DEC-014, DEC-015, DEC-032, DEC-033, DEC-039 | Baseline specified | Preserved |
| REQ-009 | Partial | Partial · gated | AC-REQ-009-01, AC-REQ-009-02 | BUS-ARCH-01 · TM 26 · MVP 91 | T-009 | DEC-029, DEC-033, DEC-015, DEC-039 | Receipt versus grant | Conditional |
| REQ-010 | Partial | Partial · gated | AC-REQ-010-01, AC-REQ-010-02 | BUS-ARCH-01 · TM 27 · MVP 92 | T-010 | DEC-009, DEC-028, DEC-029, DEC-039 | Manual period length | Conditional |
| REQ-011 | Partial | Partial · gated | AC-REQ-011-01, AC-REQ-011-02 | BUS-ARCH-04 · TM 28 · MVP 93 | T-011 | DEC-014, DEC-032, DEC-015, DEC-028, DEC-039, DEC-042, DEC-022 | Mandate and late settlement | Conditional |
| REQ-012 | Partial | Partial · gated | AC-REQ-012-01, AC-REQ-012-02 | BUS-ARCH-01 · TM 29 · MVP 94 | T-012 | DEC-015, DEC-028, DEC-029, DEC-009, DEC-032, DEC-033, DEC-039 | Anchor and conversion | Conditional |
| REQ-013 | Complete | Complete | AC-REQ-013-01, AC-REQ-013-02 | BUS-ARCH-01 · TM 30 · MVP 95 | T-013 | DEC-028, DEC-022 | Baseline specified | Preserved |
| REQ-014 | Partial | Complete | AC-REQ-014-01, AC-REQ-014-02 | SEC-ARCH-03 · TM 31 · MVP 96 | T-014 | DEC-025 | Baseline specified | Preserved |
| REQ-015 | Partial | Partial · gated | AC-REQ-015-01, AC-REQ-015-02 | BUS-ARCH-01 · TM 32 · MVP 97 | T-015 | DEC-008, DEC-015 | Plan pricing and transitions | Conditional |
| REQ-016 | Partial | Partial · gated | AC-REQ-016-01, AC-REQ-016-02 | BUS-ARCH-01 · TM 33 · MVP 98 | T-016 | DEC-007 | Lock versus suspension rights | Conditional |
| REQ-017 | Partial | Partial · gated | AC-REQ-017-01, AC-REQ-017-02 | BUS-ARCH-06 · TM 34 · MVP 99 | T-017 | DEC-019, DEC-035, DEC-036 | Holds and erasure authority | Conditional |
| REQ-018 | Complete | Complete | AC-REQ-018-01, AC-REQ-018-02 | BUS-ARCH-02 · TM 35 · MVP 100 | T-018 | DEC-010 | Baseline specified | Preserved |
| REQ-019 | Contradictory | Partial · gated | AC-REQ-019-01, AC-REQ-019-02 | SEC-ARCH-03 · TM 36 · MVP 101 | T-019 | DEC-024, DEC-021 | Staff fields and minor eligibility | Conditional |
| REQ-020 | Partial | Partial · gated | AC-REQ-020-01, AC-REQ-020-02 | SEC-ARCH-02 · TM 37 · MVP 102 | T-020 | DEC-004, DEC-006, DEC-021 | Identity proof before reset | Conditional |
| REQ-021 | Partial | Partial · gated | AC-REQ-021-01, AC-REQ-021-02 | BUS-ARCH-02 · TM 38 · MVP 103 | T-021 | DEC-010, DEC-011, DEC-030, DEC-040 | Month-end and cancellation | Conditional |
| REQ-022 | Complete | Partial · gated | AC-REQ-022-01, AC-REQ-022-02 | BUS-ARCH-03 · TM 39 · MVP 104 | T-022 | DEC-012, DEC-031, DEC-040, DEC-042 | Allocation order and due dates | Conditional |
| REQ-023 | Partial | Partial · gated | AC-REQ-023-01, AC-REQ-023-02 | BUS-ARCH-02 · TM 40 · MVP 105 | T-023 | DEC-012, DEC-030, DEC-040, DEC-011, DEC-022, DEC-031 | Activation and reversal consequences | Conditional |
| REQ-024 | Contradictory | Partial · gated | AC-REQ-024-01, AC-REQ-024-02 | BUS-ARCH-03 · TM 41 · MVP 106 | T-024 | DEC-013 | Correction policy | Conditional |
| REQ-025 | Partial | Partial · gated | AC-REQ-025-01, AC-REQ-025-02 | BUS-ARCH-03 · TM 42 · MVP 107 | T-025 | DEC-013, DEC-031, DEC-022 | Reversal window | Conditional |
| REQ-026 | Partial | Partial · gated | AC-REQ-026-01, AC-REQ-026-02 | BUS-ARCH-05 · TM 43 · MVP 108 | T-026 | DEC-017, DEC-034, DEC-018 | Preference authority | Conditional |
| REQ-027 | Complete | Partial · gated | AC-REQ-027-01, AC-REQ-027-02 | BUS-ARCH-05 · TM 44 · MVP 109 | T-027 | DEC-018, DEC-034 | Schedules and classification | Conditional |
| REQ-028 | Contradictory | Partial · gated | AC-REQ-028-01, AC-REQ-028-02 | ARCH-04 · TM 45 · MVP 110 | T-028 | DEC-018, DEC-027, DEC-034, DEC-022, DEC-042 | Expired device policy | Conditional |
| REQ-029 | Partial | Partial · gated | AC-REQ-029-01, AC-REQ-029-02 | BUS-ARCH-05 · TM 46 · MVP 111 | T-029 | DEC-016, DEC-017, DEC-018, DEC-034, DEC-001, DEC-022 | Sender, consent and quota | Conditional |
| REQ-030 | Partial | Partial · gated | AC-REQ-030-01, AC-REQ-030-02 | BUS-ARCH-05 · TM 47 · MVP 112 | T-030 | DEC-016, DEC-017, DEC-018, DEC-034, DEC-001, DEC-022 | Sender, templates and consent | Conditional |
| REQ-031 | Contradictory | Complete | AC-REQ-031-01, AC-REQ-031-02 | SEC-ARCH-03 · TM 48 · MVP 113 | T-031 | DEC-019, DEC-020, DEC-036 | Baseline specified | Preserved |
| REQ-032 | Complete | Complete | AC-REQ-032-01, AC-REQ-032-02 | ARCH-04 · TM 49 · MVP 114 | T-032 | DEC-038, DEC-001, DEC-002, DEC-022, DEC-037 | Baseline specified | Preserved |
| REQ-033 | Complete | Complete | AC-REQ-033-01, AC-REQ-033-02 | SEC-ARCH-02 · TM 50 · MVP 115 | T-033 | DEC-006, DEC-041 | Baseline specified | Preserved |
| REQ-034 | Complete | Complete | AC-REQ-034-01, AC-REQ-034-02 | ARCH-04 · TM 51 · MVP 116 | T-034 | DEC-042 | Baseline specified | Preserved |
| REQ-035 | Partial | Complete | AC-REQ-035-01, AC-REQ-035-02 | ARCH-04 · TM 52 · MVP 117 | T-035 | DEC-012, DEC-031 | Baseline specified | Preserved |
| REQ-036 | Complete | Complete | AC-REQ-036-01, AC-REQ-036-02 | ARCH-04 · TM 53 · MVP 118 | T-036 | DEC-021 | Baseline specified | Preserved |
| REQ-037 | Complete | Complete | AC-REQ-037-01, AC-REQ-037-02 | ARCH-04 · TM 54 · MVP 119 | T-037 | DEC-034 | Baseline specified | Preserved |
| REQ-038 | Contradictory | Partial · gated | AC-REQ-038-01, AC-REQ-038-02 | BUS-ARCH-01 · TM 55 · MVP 120 | T-038 | DEC-007, DEC-026, DEC-027, DEC-022 | Expired challenge branch | Conditional |
| REQ-039 | Partial | Partial · gated | AC-REQ-039-01, AC-REQ-039-02 | SEC-ARCH-02 · TM 56 · MVP 121 | T-039 | DEC-004, DEC-026 | Expired mandatory exchange | Conditional |
| REQ-040 | Complete | Complete | AC-REQ-040-01, AC-REQ-040-02 | GOV-02 · TM 57 · MVP 122 | T-040 | N/A fixed invariant | Baseline specified | Preserved |
| REQ-041 | Partial | Partial · gated | AC-REQ-041-01, AC-REQ-041-02 | BUS-ARCH-06 · TM 58 · MVP 123 | T-041 | DEC-019, DEC-035, DEC-036, DEC-021 | Holds and erasure authority | Conditional |

### J. Changed-file inventory

A-nnn denotes PH0-AUD-A-nnn. Original SHA-256 values identify the pre-edit candidate. Current SHA-256 values cover complete file bytes. The external execution report supplies the output hash and size for this handoff. The three unchanged files also appear for comparison.

| Path | Original version | Candidate version | Original SHA-256 | Candidate SHA-256 | Findings |
| --- | --- | --- | --- | --- | --- |
| README.md | 1.0.0-draft | 1.0.1-draft | CB4AC2F1D84373BCA0DCD15277E0CB832EF3238E8F4CCE93A8DCB924D3B3C3AB | EB4D8A4567AF411F156648FE723A598E1D9362857C06B50A21451622F9D9C1D4 | A-011, A-016, A-017 |
| audits/CHANGE_HISTORY.md | 1.0.0-draft | 1.0.1-draft | 1529270E26664563F0CDA755B100E5BEECC2481E6DA616D92DC8B77B3A411E1E | E4877E492BC848B5B2053DB5ECD9FE726AF306496054E7A939320DF4B6ED3811 | A-001, A-002, A-003, A-004, A-005, A-006, A-007, A-008, A-009, A-010, A-011, A-012, A-013, A-014, A-015, A-016, A-017, DOC01-AUD-008 |
| audits/MASTER_ISSUE_REGISTER.md | 1.0.0-draft | 1.0.1-draft | 42BD3D626C36E6B1C7A11EBE551AE1A19C09CD59707D2598B11AD7A94A92BE4E | D1D9BA972C6AEBA75F73F28402D77D6E2A94E7F44E8F0701CEEE6473DAD490D4 | A-001, A-002, A-003, A-004, A-005, A-006, A-007, A-008, A-009, A-010, A-011, A-012, A-013, A-014, A-015, A-016, A-017, DOC01-AUD-008 |
| docs/api/API_CONTRACTS.md | 1.0.0-draft | 1.0.1-draft | BE29B80DB5FC26940311B6A508A1C6E3E879CB85778DE90202CA9AE7A2756065 | D933BDD9922A7E5FEC604DC2D97E58C383321DCDF2FA47FF329BDCE21E00C453 | A-001, A-002, A-003, A-005, A-006, A-007, A-008, A-013 |
| docs/api/API_ERROR_MODEL.md | 1.0.0-draft | 1.0.1-draft | 93F782EF8F3F32ED9970A09F1372077A2F2DBD894E25CB3E74D174859770EB2F | 88E32E4EEBA08F466CE548C807DBBB98D1889A4EC01181C4E56A7E4318BCAC00 | A-003 |
| docs/architecture/ANDROID_APPLICATION_ARCHITECTURE.md | 1.0.0-draft | 1.0.1-draft | 3F7D5A3AC50397017F7BDBF1AC92222AF1E89E08146CF4E05F0DDF778B854222 | 0456D7FB9C270C58923889ED3A10C6F09CEB0C9A646382A6FA1E2818CFB72FE4 | A-003, A-008 |
| docs/architecture/AUTHENTICATION_DESIGN.md | 1.0.0-draft | 1.0.1-draft | 3BE786EDC3F7E3A59B54D546DB217C663B4A4C2558A8566BCFB390042A52D030 | C4830377CB1AFA9510B949C6A1DFDF8C4A3B14FF4ACC491E41FF0CA767BC6699 | A-003, A-013 |
| docs/architecture/AUTHORIZATION_MATRIX.md | 1.0.0-draft | 1.0.1-draft | 7B17547408EE7EF41D3DC058AD42B2CA8ECD7DA8A0F712150BF4E7414754CFE0 | 1EEBF771CB5FCB78B2869E020C0C46B5D53517198DAB1457F76656E782CE9476 | A-001, A-002, A-007 |
| docs/architecture/DATA_LIFECYCLE.md | 1.0.0-draft | 1.0.1-draft | BE4D8093B75DFB6D07604FFD0CC2DD315A53E52BB3CF9250F577240C8633C68B | B64D57DEE1C9EAB5EFA6E44C0A7BC88D79C8A904262441D9F1019A7A435F0F08 | A-007 |
| docs/architecture/FINANCIAL_RULES.md | 1.0.0-draft | 1.0.1-draft | 90E43A9278C98E5475B564F39897223A82E87DF1C21D68DDC06EF1313DD07F5C | E5854E5F4C6B376D2D94F1D343A6C94015D914D8398B258B269779808BA0325F | A-006 |
| docs/architecture/MEMBERSHIP_LIFECYCLE.md | 1.0.0-draft | 1.0.1-draft | EC173DEEC100E44054FB5D83A63BCB4615229D850CBE9C7CB5F1A2DD92DE6740 | 04D1E7D34F46423D760AD4837300F60650401EEDCF0547F0F53720414504A0C1 | A-006, A-010, A-013 |
| docs/architecture/MODULE_BOUNDARIES.md | 1.0.0-draft | 1.0.1-draft | 0D37A46C14522C1181278A22A4584E4C6BAD1B9202F2BEC9687AB86CA883E657 | E37F197F3D11D607DDBBFC06E7B50D3A8C696D44EE0146C4DCDC66021ED9B868 | A-008, A-010, PH0-REM-A-ADD-001 |
| docs/architecture/NOTIFICATION_ARCHITECTURE.md | 1.0.0-draft | 1.0.1-draft | 698E5710894BC65C80F48C7A2A8598923F27FA2EA0F16F7D0956F2061983104B | E800CE69459175BA08EB18F21225CBF150E3CC4E29AE09A444C23577D4994417 | A-008 |
| docs/architecture/PAYMENT_GATEWAY_DESIGN.md | 1.0.0-draft | 1.0.1-draft | F2CD74A2BBC99412D19A945E8570E2B8C0834496CF50ECEC1A2F96B019BB5A64 | CD26DC0C0E16680D9D32E4E4A0A415E4EEC4F2FB6C5E78E9D02B9F4EE799FC75 | A-005, A-015 |
| docs/architecture/SUBSCRIPTION_LIFECYCLE.md | 1.0.0-draft | 1.0.1-draft | FCBFC7E416C08D232ADDEC4219C85360CE85ED71007CD69A37ACF9012440617A | A73CE60167F001BA6F581D9A154ED6384FF45C2A4772F67C21C4E1D9E952A04E | A-001, A-003, A-005 |
| docs/architecture/SYSTEM_ARCHITECTURE.md | 1.0.0-draft | 1.0.0-draft | 0CD8BF8CA46ABD1E0030FC066E0D38D3CBA799FC0A9B2F81D425A8BD05294B18 | 0CD8BF8CA46ABD1E0030FC066E0D38D3CBA799FC0A9B2F81D425A8BD05294B18 | Unchanged |
| docs/architecture/TENANT_ISOLATION.md | 1.0.0-draft | 1.0.1-draft | 9171FB57A2F06C629760D5B6722A4B3847BB7F94A1EA6BFDCEC7A0741129B248 | FA566EACBAB5496483EB5887E77E47701BAB61F4A82E6CB8388F18E75BFB9742 | A-004, A-016 |
| docs/architecture/WEB_APPLICATION_ARCHITECTURE.md | 1.0.0-draft | 1.0.1-draft | 1C669F4F06F8B790EBB1EC0774883240D20B78908E09E0CA1B8FE0D75949E0C9 | 6D59BE32DC787A8CB4DD05AAED1B39EDFA2B461162F5E95023A6E3FDD1AD7E3D | A-001 |
| docs/database/DATA_DICTIONARY.md | 1.0.0-draft | 1.0.1-draft | 0847D778014D81341FAA028A83FCFA3A60A6A4112847579705A3630E7B23F610 | 92C8653A80F052819343FAD563AA65C97608C3F713E75087998C9ADBEC343970 | A-002, A-003, A-004, A-005, A-006, A-007, A-008 |
| docs/database/DATABASE_CONCURRENCY_DESIGN.md | 1.0.0-draft | 1.0.1-draft | D5A84C965C7AC98CE97F72DA6C1ED0A0660D0B78B0CA647E06EF337A26E48F59 | EE977D4C9D0CD244357EE9B07D996D29F35682D5072A3600D4C1E33962716C0D | A-005, A-006, A-016 |
| docs/database/ENTITY_RELATIONSHIPS.md | 1.0.0-draft | 1.0.1-draft | 74005E3EE57DF359867A2D4B0BCFABF4594388C09EE8B8D21CEE1505596D669B | B8D52BAEB97EF13F6012015C28BE0F561AC2C29BFED76507AE8D21F68E5C9906 | A-004, A-006 |
| docs/database/LOGICAL_SCHEMA.md | 1.0.0-draft | 1.0.1-draft | E0B7EB00B20BD2505910322678DB2299C5985B485315AA5A1F06000051E553F4 | B1B6CAA701EE155A3535D95A240C5A4EC7E4AA21D77527A2FDC67DB2C17B2522 | A-004 |
| docs/database/RLS_POLICY_DESIGN.md | 1.0.0-draft | 1.0.1-draft | 4E067083BF5181FD2602406A6E1FC42D0A7A1084A30D1115289529A62B4222A1 | 77697B5A635AEF75596C5F48428A47154550FDA0F51DA695309427F68E0FD63A | A-004 |
| docs/decisions/ARCHITECTURE_DECISIONS.md | 1.0.0-draft | 1.0.1-draft | B7CA688E5C577C912A1AC5C2EDEBC5D3706687412E8110056B0972F895E366EE | 65D7C129E6389B23DE6CA2B7EF8C83ACF8828D9C4D8C7B861F727C43FA37984B | A-013 |
| docs/governance/DEVELOPMENT_GOVERNANCE.md | 1.0.0-draft | 1.0.1-draft | CA1D8572E745BFC5991EB7871D6301E520CBA0C051AF0A26D0532CE980FD085A | 605558186D95C0166DDB6FC837E663390DF1606A1F0CA0ECE57053664C926326 | A-011 |
| docs/governance/PROJECT_CHARTER.md | 1.0.3-draft | 1.0.4-draft | 0641B78C5BAFD033F809BF6ADACF18B160518A65255681B348A8993C7EF8C628 | 6A3834A6DBF08CB60E8A3AD4AFA1F3A2A6A1B3FDFD8E0AD359603179A782DCE6 | A-011, A-012, A-017, DOC01-AUD-008 |
| docs/phases/DEFINITION_OF_DONE.md | 1.0.0-draft | 1.0.1-draft | 444AAF17BBAD8FF93201BB8732270227E2028ED0C7BADC4554A3ED951BDAC038 | 1790E339D95DC75980604058EC40A17205993E6E8130FD192A82320F1B8948A8 | A-011 |
| docs/phases/IMPLEMENTATION_ROADMAP.md | 1.0.0-draft | 1.0.1-draft | 41CB621FE89CC76EB191E1B1617115704B71D5110B924FE4A5A793A63E06C564 | 5CCC2C72E792B5242F8DD0C846D0E3F37B14EB99044A81211404C1C42B943814 | A-005, A-007, A-010, A-011, A-014 |
| docs/phases/PHASE_0_ACCEPTANCE_CRITERIA.md | 1.0.0-draft | 1.0.1-draft | 705774366623A7EDBE90CA57182BDE3F14E89C890914D21E0590FFFBD791C707 | 36C9EB11A0F3C8B83A13298337C85B4D4391C0BE21EE534023C6FBD39B70B379 | A-009, A-011 |
| docs/phases/PHASE_0_HANDOFF.md | 1.0.0-draft | 1.0.1-draft | 35E43140110AB84CB96EF245DA1E738315EB309C6737E393B9C813947401EFE7 | External execution report | A-001, A-002, A-003, A-004, A-005, A-006, A-007, A-008, A-009, A-010, A-011, A-012, A-013, A-014, A-015, A-016, A-017, DOC01-AUD-008 |
| docs/requirements/BUSINESS_RULES.md | 1.0.0-draft | 1.0.1-draft | 78524478D9C0C528F4898C3D2EB489BBBCB4B99AB1BE09F8BACB62BB4D4B1969 | 2C203AF7D18CF3CCB402E5E5932C80D5B0B8FAF96E695411BE79A95D328264C5 | A-001, A-005, A-006, A-009, A-013, A-016 |
| docs/requirements/MVP_REQUIREMENTS.md | 1.0.0-draft | 1.0.1-draft | 08E350CB4239B65E7C0DC8B68E1CCC7FC1F53143282BAE3BEE2440D4F2551E80 | 5A82C0255A2AAEF9B11AF7B8CAE33D9538A9FDBADB645B7865B3FDC80B9689AE | A-009, A-013 |
| docs/requirements/NON_FUNCTIONAL_REQUIREMENTS.md | 1.0.0-draft | 1.0.1-draft | 42868D80887312E2EFC27DCCF12191C4A629A61F3FE08B7DEC770D71D0228AD5 | 273FF0C1FE43D8BAF1A80CD228CB777184E47FF3A38433CC8FBECBFD23C0B0B1 | A-014, A-016 |
| docs/requirements/OPEN_DECISIONS.md | 1.0.0-draft | 1.0.1-draft | C42596ACFCBF4CECCF90D1C0BC6DCCDFF665CF4C71966A77AC2AE43A6BEE1BA1 | D4B8079F23E8F0CC3687E4437D6FC7DC4951F23F4D013A7628D0F5E1190D51B7 | A-003, A-010, A-014 |
| docs/requirements/TRACEABILITY_MATRIX.md | 1.0.0-draft | 1.0.1-draft | BF2A4AB4E33F95B7BCD81CB3DE9A0ACC1BD379E33C79F0936902097F3E79678C | A568C7AD46C131ED74B848FE7B7221CC9736CFB1537ABB6A67B6DC724A66713C | A-009 |
| docs/research/RESEARCH_SOURCE_REGISTER.md | 1.0.0-draft | 1.0.1-draft | CC2160E8EBE41ABEADF93407ECD5C4FF0448A2DAEFEE8FE3F84F1AB23F75F38E | 646F4572F6A0D4590B9CC96DD0356E7A57529864F46EFFA517786CA72FAC2FDF | A-015, DOC01-AUD-008 |
| docs/research/TECH_STACK_RESEARCH.md | 1.0.0-draft | 1.0.1-draft | 2D73CA3D805100D289B382C8D3FE9BD3D71C1DCB3586E15303FBB0E1DBCB1E86 | 22CE217A5671F6A634B3A119B4615B4586095772FE9F9FE818383C393D38444A | A-013, A-015 |
| docs/runbooks/BACKUP_AND_RECOVERY_PLAN.md | 1.0.0-draft | 1.0.1-draft | 7ACE2E413958C523C6A48708610E255B6B948E80F50DA93DE98FD2651760334D | 566F4D1DEEFC27C2962D0B9C786251114A984435AFA0A3F23EF4274FF551C048 | A-007, A-014 |
| docs/runbooks/INCIDENT_RESPONSE_PLAN.md | 1.0.0-draft | 1.0.0-draft | 0B5D909C548991B7731079016438F860B241BA3587F00A1851C934999A6E4DDF | 0B5D909C548991B7731079016438F860B241BA3587F00A1851C934999A6E4DDF | Unchanged |
| docs/runbooks/OPERATING_COST_MODEL.md | 1.0.0-draft | 1.0.1-draft | 96CB0E7596EFE2F09607C1FE02E5F54C4E3A977CC29C2EC571CDA5E754E7C58C | 122832ADC31703AE4DE5F26ED3E6D63E500865A64C3958E5C7BB2565257C5AC3 | A-015 |
| docs/runbooks/PILOT_ACCEPTANCE_PLAN.md | 1.0.0-draft | 1.0.1-draft | 977615799CFFE2851D7E0F2FB272208E2CC9E283DB3F14FAC1260101A17252C6 | E1270FB665835C8FD9BB448B8D224B564558E6E08191E06526AEDB553FF02EAA | A-010, A-017 |
| docs/runbooks/PRE_LAUNCH_CHECKLIST.md | 1.0.0-draft | 1.0.1-draft | 5777BD2789C55E02971A143423ABFE3245A12A8F98095FCB1D6F1F4203DEFD42 | 5206F940D199061E560E8BFF201A8C0360DF6325B8235233662771CA0ECD2FC7 | A-007, A-010 |
| docs/runbooks/PRODUCTION_HOSTING_PLAN.md | 1.0.0-draft | 1.0.1-draft | FF07B30669761737F92F62574AFC3BF02D26315BBB8037DDF4C48AA3386B8D98 | FEC37E939E248F4A6E5E8AB39C9324B8D316BD2C464A049B037C4E8C88B400A4 | A-015 |
| docs/runbooks/VPS_DEPLOYMENT_PLAN.md | 1.0.0-draft | 1.0.0-draft | 71E378C6F62E155D18E1F86D53743970CBE552D3519B35964D87C1D72D1ADB0E | 71E378C6F62E155D18E1F86D53743970CBE552D3519B35964D87C1D72D1ADB0E | Unchanged |
| docs/security/SECURITY_REQUIREMENTS.md | 1.0.0-draft | 1.0.1-draft | DD632B255F585B8B8AEF700080B36BB3821A3E89C4CF2781C65CAC803D59AC9A | 45854F4CB36D22459919B2716C45A138141437525DAC8D585FA63EBD17108A93 | A-003, A-004, A-009, A-013 |
| docs/security/THREAT_MODEL.md | 1.0.0-draft | 1.0.1-draft | 023BE2AB91B3FA88343C447B3D11EACC48B93B08AD4CD82D4468EBDEA1CD817F | C0731F5EC8356158F6C68BF68BBFF6050C37D85F37A2DCFD0F21B67A6838F1EB | A-009, A-016 |
| docs/testing/TENANT_ISOLATION_TEST_PLAN.md | 1.0.0-draft | 1.0.1-draft | B66EA9BCF2605133D9C46367FC47AA36076E892101E78BDB352BA841A5CA54D7 | 1CE4F229F9BF903B175E45F1C2A672943EB16D7DBA5A6A580F2D02EBAD4E0DD9 | A-001, A-002, A-004, A-009, A-010 |
| docs/testing/TESTING_STRATEGY.md | 1.0.0-draft | 1.0.1-draft | 3A563038F70608226505C4ABBA813EA1E869BB5C53DE0CEADB0D53EDA03DA452 | 85BBB186E2F0E90ADC317FD334464BAC2093ED1868B7291CEA389A12BBD3AA7F | A-009, A-014 |

## 5. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Phase 0 Handoff & Integrity Manifest (48 documents). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Regenerated candidate manifest and review annex | Superseded by 1.0.2-draft |
| `1.0.2-draft` | `2026-12-24` | Antigravity | `PH0-REM-A-002` · Updated 47-file integrity manifest and `REQ-006/014/018/034/037/040` traceability after resolving all 8 remaining `PH0-REAUD-A-001` findings | Candidate pending independent verification (`PH0-REAUD-A-002`) |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · Reconciled candidate, verification annex and manifest | Pending independent PH0-REAUD-A-003 |
| 1.0.4-draft | 2026-12-24 | Codex | PH0-MAINT-A-001 · PH0-REAUD-A3-NEW-001 and PH0-REAUD-A3-NEW-002 corrected in §6 T. Original 1.0.3-draft passed independent Audit A confirmation. | Editorial delta pending independent verification and Founder approval |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · §7 and updated manifest | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Phase 0 Handoff alignment | RC1 pending verification and acceptance |

## 6. PH0-REM-A-003 execution report · 2026-12-24

### A–C · Scope, provenance and disposition

Codex Astra author review only. PH0-REAUD-A-002 failed PH0-REM-A-002. See HIST21–23 and ISS87–101 for nine original evidence locations, priorities, root causes, affected design, residuals and planned review. Addressed six Audit A groups including signup under coordination, plus approval authority for seven freeze groups. Inventory correction is nonblocking. Historical sections 4–5 and earlier audit ledgers are snapshots, including prior claims and line numbers. Current file keys use DEC18, followed by one-based lines. The manifest above identifies current documents. No implementation, deployment, Git operation or independent verdict.

Input D:\Work\gym-erp contained 48 Markdown files only, 359456 bytes, 48 distinct document IDs and paths, 47 verified manifest sizes and hashes. No unexpected input changes. No Git history (DOC01-AUD-015). Original UTF-8 LF contents captured in memory. Input charter CH9–13 version 1.0.4-draft, 50558 bytes, SHA-256 6A3834A6DBF08CB60E8A3AD4AFA1F3A2A6A1B3FDFD8E0AD359603179A782DCE6. Input handoff version 1.0.2-draft, 33109 bytes, SHA-256 BB3FBA0C98D847176FC1E1BC7BCB242D1F860046CFA6735D6CF5AB7EECC27C5C.

### D · Protected outcomes

Author review of existing constraints only. Apply each across all implicated edits. No regression found in the reconciled text.

| Invariant | Preserved behavior | Evidence |
|---|---|---|
| INV-01 | Four roles | CH227–230 RBAC17–32 |
| INV-02 | Tenant boundary | TEN16–30 RLS17–27 |
| INV-03 | Member ownership | DD61–65 ISO24/34–35 |
| INV-04 | Trusted authority | TEN17–18/43–45 |
| INV-05 | Restricted Staff | RBAC38 ISO25/39 |
| INV-06 | DOB only | RBAC40 API66 |
| INV-07 | Expired Owner log denial | SUB46 API64 ISO40 |
| INV-08 | Expired own reads | SUB38/46 AUTH45 |
| INV-09 | Manual renewal | BR24 MOD103 |
| INV-10 | No activation from posting | MEM29–30 MOD102–104 |
| INV-11 | Atomic term and charge | ER28 DD38–39 |
| INV-12 | Frozen pricing | FIN24 MEM29 |
| INV-13 | No excess or wallets | FIN18 CON21 |
| INV-14 | Audited corrections | FIN19/24 API109 |
| INV-15 | Dues survive expiry | BR27 FIN26–35 |
| INV-16 | Exclusive terms | DD38 CON20 |
| INV-17 | Separate money | FIN16 LS28–30 |
| INV-18 | Single grant | SUB58–63 CON23–25 |
| INV-19 | Archive before deletion | LIFE16–31 MOD98 |
| INV-20 | No resurrection | BACK19 INC33 TEST91 |
| INV-21 | No foreign delivery | RLS23–27 ISO29/35 |
| INV-22 | Server-only database | SYS42–50 ADR30 TEST90 |
| INV-23 | Acyclic calls | MOD44–64 |
| INV-24 | Approval boundaries | CH293–312 ADR13–30 STACK18–24 |
| INV-25 | Documentation only | README8–12 GOV22–27 |

### E–H · Identity and coordination

AUTH20–25/40–63, AND16–18, API22–24, ERR29–31 and TEST86 specify direct omission versus supplied single-use proof, state races and measurable future timing checks. Invalid supplied proof has no fallback. MOD16–29 identifies owners. MOD46–58 is the single edge list. For each declared target count one caller-to-callee edge. Removing zero-indegree nodes with Kahn's algorithm consumed 13/13 nodes and 23 edges. One valid caller-first order is Flow, Guard, Membership, Notify, Billing, Jobs, Admin, Audit, Identity, Plans, Members, Finance, Tenancy. Empty residual proves zero cycles and zero cyclic strongly connected components. No claim about future imports. MOD60–64 separates adapters, prohibits self-republication and limits retries. K01–02 resolved there and in MOD46–58, K03 MOD86, K04 MOD94, K05 MOD98, K06 MOD106, K07 MOD99–101 and NOT39–50.

Each row below inherits MOD60–64 for authority, Flow ownership, tx, failure and retry, plus API95–123. Each referenced workflow row contains the actor, ports and effects. Author result means a specified path, including denial at any unresolved gate.

| WF | Workflow | MOD line | Audit suffix by action | Review |
|---|---|---|---|---|
| 1 | Owner signup & gym creation | 86 | 004 | Defined · T-043 |
| 2 | Member registration | 87 | 009 | Defined · T-043 |
| 3 | Member credential provisioning | 88 | 009 | Defined · T-043 |
| 4 | Password reset | 89 | 002/009 | Defined · T-043 |
| 5 | Session revocation | 90 | 001/002 | Defined · T-043 |
| 6 | Device-binding invalidation | 91 | 012 or enclosing revocation | Defined · T-043 |
| 7 | Gym suspension | 92 | 005 | Defined · T-043 |
| 8 | Gym locking | 93 | 005 | Defined · T-043 |
| 9 | Subscription expiry | 94 | 015 | Defined · T-043 |
| 10 | Subscription renewal | 95 | 005/006/007/015 | Defined · T-043 |
| 11 | Gym archival | 96 | 005 | Defined · T-043 |
| 12 | Member archival | 97 | 009 | Defined · T-043 |
| 13 | Controlled permanent deletion | 98 | 005 | Defined · T-043 |
| 14 | Notification scheduling | 99 | 012/015 | Defined · T-043 |
| 15 | Notification dispatch | 100 | 015 | Defined · T-043 |
| 16 | Notification retry | 101 | 015 | Defined · T-043 |
| 17 | Membership activation | 102 | 010 | Defined · T-043 |
| 18 | Membership assignment or manual renewal | 103 | 010 | Defined · T-043 |
| 19 | Manual Member payment | 104 | 011 | Defined · T-043 |
| 20 | SaaS entitlement application | 105 | WF10 | Defined · T-043 |
| 21 | Background worker execution | 106 | 015 | Defined · T-043 |
| 22 | Backup restoration suppression | 107 | 015 | Defined · T-043 |

### I–N · Transaction and evidence results

- SUB34–35/48–62, API28–30/42, DD18/31 and TEST83 distinguish NO_PLAN from selected pending, explicit pilot and effective coverage. No default plan or grant.
- MOD102–104, MEM24–30, FIN24, CON20–30, MVP103–105 and TEST85 establish pending plus charge → separate payment → explicit eligible transition. Earlier regression restored. Order by workflow 18, 19, 17.
- NOT21–52, DD44–49/61–65, ER42–47, RLS17–27, ISO29/35/43 and TEST88 establish immutable occurrence, same-Member delivery, attempts, scoped events, held units, safe retries and publication. Unknown external outcomes stay unresolved until evidence.
- API19–85 expands 67 IDs into 72 distinct method/path combinations. API99–113 and 117–205 form the normalized operation matrix including all 7 background groups. GET dispositions at API156/159/165/173 are telemetry with protected denials. M02–04 use API119–121, DD22/52–55. M05 uses PAY22, DD21, CON23 and API105. M06 uses API123/205, BACK19 and MOD107. No uncovered operation found. See TEST89/91 for failure injection through P10.

### O–P · Direct links and supplements

Canonical DEC22–63 → TM18–58 and ISO19–41 → TM18–58. Parser strips formatting, expands ranges and compares both sets. DEC 123 forward and 126 reverse became 127 each. ISO 43 forward and seven reverse with six shared became 43 each. Zero missing forward, missing reverse or unsupported extras. All 43 input differences below. ISO stimuli and direct pairs remain intact. The inherited tenant safeguard does not test branch cardinality.

| Original differences | Resolution |
|---|---|
| DEC-006/020 | Technical issuance strength · DEC27 TM37 |
| DEC-012/035 | Behavioral allocation display · DEC33 TM52 |
| DEC-028/007 | Direct cycle of selected version · DEC49 TM24 |
| DEC-031/035 | Behavioral reversal presentation · DEC52 TM52 |
| DEC-034/038 | Expired preference restriction · DEC55 TM55 |
| ISO-01 → REQ 5 | Restored reverse entries TM 22 |
| ISO-02 → REQ 5 | Restored reverse entries TM 22 |
| ISO-03 → REQ 5 | Restored reverse entries TM 22 |
| ISO-04 → REQ 5 | Restored reverse entries TM 22 |
| ISO-05 → REQ 5 | Restored reverse entries TM 22 |
| ISO-06 → REQ 35 | Restored reverse entries TM 52 |
| ISO-07 → REQ 4, 24, 25, 26 | Restored reverse entries TM 21, 41, 42, 43 |
| ISO-08 → REQ 15 | Restored reverse entries TM 32 |
| ISO-09 → REQ 16 | Restored reverse entries TM 33 |
| ISO-10 → REQ 41 | Restored reverse entries TM 58 |
| ISO-11 → REQ 5, 26, 27, 28, 29, 30 | Restored reverse entries TM 22, 43, 44, 45, 46, 47 |
| ISO-12 → REQ 5, 25 | Restored reverse entries TM 22, 42 |
| ISO-13 → REQ 35 | Restored reverse entries TM 52 |
| ISO-14 → REQ 28, 39 | Restored reverse entries TM 45, 56 |
| ISO-15 → REQ 5 | Restored reverse entries TM 22 |
| ISO-16 → REQ 5 | Restored reverse entries TM 22 |
| ISO-17 → REQ 5, 11 | Restored reverse entries TM 22, 28 |
| ISO-18 → REQ 4, 19, 41 | Restored reverse entries TM 21, 36, 58 |
| ISO-19 → REQ 13, 31, 36, 38 | Restored reverse entries TM 30, 48, 53, 55 |
| ISO-20 → REQ 5, 14 | Restored reverse entries TM 22, 31 |
| ISO-01/006 | Removed incorrect direct link. ISO19 tests REQ-005. T-006 tests REQ-006. TM22–23 |

TM60–73 and TEST70–91 add six supplements separately from those 43 differences. T-042 through T-047 link to 5, 28, 7, 39, 4 and 3 baseline rows respectively. No missing supplement. ENT-22B is explicit at TM43–47/54–55. SR-12 stays with T-040 at SR36 and TM57. Health monitoring cannot grant audit acceptance.

### Q · Requirement assessment

In complete / partial / contradictory / missing order, original aggregate 14/22/5/0, reconstructed 12/24/5/0, first independent re-audit 16/25/0/0, second 14/26/1/0. This candidate 18/23/0/0. Complete means core outcome and denial specified, even if deployment choices remain. Partial denotes an observable decision or provider dependency, with DEC numbers below. No implementation claim. REQ-014 now uses a proposed minimal allowlist, REQ-031 covers failures, REQ-033 covers omission, REQ-037 defines publication. REQ-021 still has policy gates.

| REQ | Assessment | Reason or gate | MVP baseline + AC / TM / TEST |
|---|---|---|---|
| 001 | COMPLETE | Public navigation and protected deep links. Branding deferred | 18 + 83 / 18 / 29 |
| 002 | PARTIAL | 004/023 verification and email reuse. Signup sequence now valid | 19 + 84 / 19 / 30 |
| 003 | PARTIAL | 005/025 emergency proof custody | 20 + 85 / 20 / 31 |
| 004 | PARTIAL | 003/004 identifier and assisted recovery | 21 + 86 / 21 / 32 |
| 005 | COMPLETE | Trusted tenant context, forced policies and negative matrix | 22 + 87 / 22 / 33 |
| 006 | COMPLETE | Single profile, no plan dependency, Admin coverage through P4 | 23 + 88 / 23 / 34 |
| 007 | PARTIAL | 008/028 catalog eligibility and cycle terms. Initialization defined | 24 + 89 / 24 / 35 |
| 008 | COMPLETE | Verified online collection and cycle idempotency. Gateway choice external | 25 + 90 / 25 / 36 |
| 009 | COMPLETE | Offline receipt is independent of DEC-029 application | 26 + 91 / 26 / 37 |
| 010 | PARTIAL | 009/028/029 pilot duration and granting terms | 27 + 92 / 27 / 38 |
| 011 | PARTIAL | 014/015/028/032 provider mandate, conflicts and renewal anchor | 28 + 93 / 28 / 39 |
| 012 | PARTIAL | 015/028/029 late renewal and offline application policy | 29 + 94 / 29 / 40 |
| 013 | COMPLETE | Exact grace boundary and role restrictions | 30 + 95 / 30 / 41 |
| 014 | COMPLETE | API-067 name-only proposed allowlist excludes state transitions | 31 + 96 / 31 / 42 |
| 015 | COMPLETE | Versioned plans, monetary values deferred | 32 + 97 / 32 / 43 |
| 016 | PARTIAL | 007 differential restriction rights | 33 + 98 / 33 / 44 |
| 017 | PARTIAL | 019/035/036 retention, approval and archive replay custody | 34 + 99 / 34 / 45 |
| 018 | COMPLETE | Day and month plan creation with historical snapshots | 35 + 100 / 35 / 46 |
| 019 | PARTIAL | 021/024 identity review and Staff patch fields | 36 + 101 / 36 / 47 |
| 020 | PARTIAL | 004/006 proof and temporary credential parameters | 37 + 102 / 37 / 48 |
| 021 | PARTIAL | 010/011/040 chain, backdating and exceptions. No renewal shortcut | 38 + 103 / 38 / 49 |
| 022 | PARTIAL | 012 allocation order and due dates | 39 + 104 / 39 / 50 |
| 023 | PARTIAL | 012/040 full-payment and subsequent reversal policy. Partial discretion intact | 40 + 105 / 40 / 51 |
| 024 | COMPLETE | Owner expense capture, correction remains disabled pending policy | 41 + 106 / 41 / 52 |
| 025 | PARTIAL | 013/031 reporting windows and corrections | 42 + 107 / 42 / 53 |
| 026 | PARTIAL | 017/018/034 funding, schedules and purpose eligibility | 43 + 108 / 43 / 54 |
| 027 | PARTIAL | 018/034 reminder timing and classifications | 44 + 109 / 44 / 55 |
| 028 | PARTIAL | 018/034 effective route and consent rules, device proof pending | 45 + 110 / 45 / 56 |
| 029 | PARTIAL | 016–018/034 sender, cost, provider and consent | 46 + 111 / 46 / 57 |
| 030 | PARTIAL | 016–018/034 official sender, templates, funding and consent | 47 + 112 / 47 / 58 |
| 031 | COMPLETE | Method and worker dispositions with isolated failure evidence | 48 + 113 / 48 / 59 |
| 032 | COMPLETE | Android surfaces and logout specified. Play eligibility external | 49 + 114 / 49 / 60 |
| 033 | COMPLETE | Direct and bound paths defined, budgets proposed | 50 + 115 / 50 / 61 |
| 034 | COMPLETE | Personal profile and membership projection | 51 + 116 / 51 / 62 |
| 035 | COMPLETE | Own committed balance and history. Policy affects input ledger | 52 + 117 / 52 / 63 |
| 036 | COMPLETE | DOB only. Applicability review before collection | 53 + 118 / 53 / 64 |
| 037 | COMPLETE | Own published history and safe status | 54 + 119 / 54 / 65 |
| 038 | PARTIAL | 026/034 expired proof and withdrawal handling | 55 + 120 / 55 / 66 |
| 039 | PARTIAL | 004/026 reset and expired challenge exceptions | 56 + 121 / 56 / 67 |
| 040 | COMPLETE | Independent evidence plus separate authority, no health substitution | 57 + 122 / 57 / 68 |
| 041 | PARTIAL | 019/021/035/036 review, erasure and restore safeguards | 58 + 123 / 58 / 69 |


### R–S · Decisions and Founder questions

DEC16/22–63 preserves 34 OPEN and 8 DEFERRED. No closures. Founder retains final authority. First use is the latest safe point before the named design, processing or adoption, earlier if needed. No record independently blocks this Audit A correction or entire documentation freeze when the affected branch stays gated. Do not freeze a dependent unresolved policy as approved. Only five P1 dependencies block their respective P1 slices. Separate phase authorization always required.

B = business input (25), T = technical proposal (7), P = provider selection (3), L = applicability review (3), D = deferred operational choice (2), R = duplicate recovery authority under 005 (1), E = existing expired read-only boundary (1, exception still open). For B rows, the question is which option in DEC column 8 to authorize. Recommendations below are proposals. For every row DEC column 7 states the consequence of deferral.

| DEC line | Record | Class | First use | Recommendation |
|---|---|---|---|---|
| 22 | DEC-001 · Project / Brand Name | D | P3 | Check trademark, domain and sender rights before public naming |
| 23 | DEC-002 · Exact supported dependency versions | T | P1 | Pin after verification in P1, recheck mobile before P9 |
| 24 | DEC-003 · Staff login identifier (email vs. username) | B | P2 | Globally unique normalized Staff email in separate namespace with fixed role |
| 25 | DEC-004 · Account verification & recovery mechanics | B | P2 | Verify Owner email before activation, Owner-assisted Staff reset, authorized Member reset after proof. Avoid shared credentials |
| 26 | DEC-005 · Super Admin MFA recovery procedure | B | P2 | Require verified custody and new MFA enrollment |
| 27 | DEC-006 · Authentication numerical security parameters | T | P2 | Benchmark proposed auth parameters before adoption |
| 28 | DEC-007 · Administrative lock vs. suspension semantics | B | P2 | Lock blocks all tenant access. Suspension allows Member reads only if approved |
| 29 | DEC-008 · SaaS pricing & plan entitlements | B | P3 | Version prices and limits prospectively to preserve history |
| 30 | DEC-009 · Pilot activation duration & conversion rules | B | P4 | Agree duration in writing and stop absent affirmative renewal |
| 31 | DEC-010 · Membership chained month-end anchor behavior | B | P5 | Preserve original day where possible |
| 32 | DEC-011 · Membership backdating & cancellation policies | B | P5 | Default no backdating. Review cancellation and dues independently |
| 33 | DEC-012 · Financial due dates & payment allocation ordering | B | P5 | Explicit allocations and agreed dates avoid ambiguous settlement. No automatic dunning |
| 34 | DEC-013 · Expense correction behavior | B | P6 | Audited void and replacement without erasure |
| 35 | DEC-014 · Payment gateway selection (Razorpay vs. Cashfree) | P | P7 | Choose one after sandbox, fee and eligibility comparison |
| 36 | DEC-015 · SaaS refund, cancellation, upgrade/downgrade, late payment, renewal conflict rules | B | P4 | Prefer prospective changes. Reconcile late and competing renewal payments against one cycle. Require approved refund rules |
| 37 | DEC-016 · SMS & WhatsApp sender ownership & registration | B | P8 | Verify sender eligibility and templates before onboarding |
| 38 | DEC-017 · Messaging cost responsibility, quotas & funding model | B | P8 | Hard quota with no wallet |
| 39 | DEC-018 · Notification providers, templates, reminder schedules & consent workflow | P | P8 | Test each official channel and approve schedules and consent separately |
| 40 | DEC-019 · Data retention & controlled permanent deletion timelines | L | P4 | Review holds and erasure separately with counsel. No default indefinite retention |
| 41 | DEC-020 · Production capacity, RPO/RTO & monitoring thresholds | B | P1 | Consider pilot RPO ≤24h and RTO ≤4h subject to budget and restore proof. Approve monitoring and production targets separately |
| 42 | DEC-021 · Applicable legal requirements (DPDP, GST, Terms/Privacy) | L | P2 | Block minor enrollment absent verified safeguards. Review before collection. Tax via DEC-033 |
| 43 | DEC-022 · Pilot measurement thresholds (`SC-01`–`SC-06`) | B | P10 | Pre-register denominators, tolerances and exclusions for every criterion |
| 44 | DEC-023 · Owner identity | B | P2 | Unique canonical verified email avoids ambiguity but prevents reuse |
| 45 | DEC-024 · Staff Member edit fields | B | P5 | Name only limits takeover risk |
| 46 | DEC-025 · Admin MFA and emergency recovery | R | P2 | TOTP plus independently verified emergency custody needs protected enrollment |
| 47 | DEC-026 · Expired temporary password (SUB-EX-01) | B | P2 | Credential-only exchange avoids delayed read access |
| 48 | DEC-027 · Expired device tokens | E | P8 | Suppress registration and push, preserve history |
| 49 | DEC-028 · SaaS cycle and renewal anchor | B | P3 | Append early, restart late at settlement to avoid retroactive charge. Decide grace and zone |
| 50 | DEC-029 · Offline application and manual duration | B | P4 | Separate audited action with version duration avoids accidental extensions |
| 51 | DEC-030 · Charge interface | T | P5 | Use fixtures until P6 to avoid partial posting |
| 52 | DEC-031 · Reversal reporting | B | P6 | Reversal date keeps prior reports stable |
| 53 | DEC-032 · Mandates and conflicting settlement | T | P7 | Reconcile mandate and payments before effect, quarantine late success |
| 54 | DEC-033 · Tax and invoicing | L | P4 | Review before receipts and recheck P7 and launch to avoid retrospective changes |
| 55 | DEC-034 · Preferences, classification and opt-out | B | P8 | Verified evidence plus Member choice reduces misuse |
| 56 | DEC-035 · Erasure authority | B | P4 | Separate approval reduces misuse but may delay execution |
| 57 | DEC-036 · Restore suppression record | T | P1 | Encrypted journal outside restore set reduces resurrection at added cost |
| 58 | DEC-037 · Accessibility and workload targets | B | P1 | Set budgets before UI and load acceptance, include constrained devices |
| 59 | DEC-038 · Play account and pilot route | P | P9 | Eligible closed test track with review lead time |
| 60 | DEC-039 · Gateway-unavailable pilot exception | D | P7 | Delay unless explicit controls and Founder approval |
| 61 | DEC-040 · Activation and reversal consequences | B | P5 | Prefer explicit activation and manual reversal review. Keep partial activation discretionary |
| 62 | DEC-041 · Session representation | T | P2 | Opaque simplifies revocation at lookup cost |
| 63 | DEC-042 · Mechanisms and package choices | T | P1 | Review separately before each dependent slice with cost and compatibility evidence |

**P1 decisions.** Only 020 and 037 ask for operating targets. Technical owners prepare the other three for Founder acceptance.

| Record and owner | Before | Cost, security and design implications |
|---|---|---|
| 002 Engineering | P1 installation | Support and compatibility review before pinning limits patch exposure and avoids rebuilds. Recheck mobile. |
| 020 Founder and Ops | P1 recovery design | Choose tolerable loss, downtime and alert thresholds. Shorter windows cost storage and operator time. Test encrypted recovery. |
| 036 Ops and security | P1 backup reliance | Separate encrypted journal with restricted custody costs storage and replay effort. Prevent erased data returning. |
| 037 Founder and QA | P1 workload and UI design | Agree constrained device, accessibility and peak load profiles. Validate 8GB capacity without reducing security checks. |
| 042 Architecture | P1 first dependency adoption | Review packages, grants and transaction scope individually. Compare maintenance and migration cost, prevent schema leakage. |

### T · Documentation walkthroughs

Source PH0-REAUD-A-002 §R. Each case uses the named fixture plus RBAC19–40 and SUB34–46. A is current gym, A1 current Member, A2 peer, B foreign. Public callers have no trusted tenant until resolution. Use verified session, scoped lease or isolated Ops authority only. MOD60–64 supplies transaction and rollback for each cited domain. Reads never mutate business data. Rejection leaves no unauthorized effect. Event numbers below use API99–113/117–123, with isolated evidence on denial or rollback and ordinary read telemetry per 014. No runtime execution. C means CONSISTENT, G means CONSISTENT WITH EXPLICIT DECISION GATE. Numbers in Gate are DEC records, dashes mean no additional branch decision for the assertion. R14 deliberately replaces the defective implicit subscription expectation. Maintenance note · PH0-MAINT-A-001. Of 62 tabulated cases, 38 C and 24 G (previously 37 C and 25 G). R27 covers ordinary authorized reassignment only. Expired self-mutation remains denied pending DEC-027 (SUB46, NOT35). AUTH references for discovery and issuance below cite “Member request and response contract” (AUTH47).

| R | Initial state and actor | Authority | Expected state or failure | Event · check | Gate | Result |
|---|---|---|---|---|---|---|
| 1 | Unknown gym, public Member login | AUTH51–57 API101/119 · Identity pre-auth | Unknown code still gets uniform resolver 200. Login denies 401, ENT-29 only for failure | 003/002 · T-042 | – | C |
| 2 | Known gym, unknown Member | AUTH52–57 API119 · Identity pre-auth | Equal negative work, no session, no invented actor | 002 · T-042 | – | C |
| 3 | Same User ID in two gyms | AUTH54–58 DD35–36 · Identity | Only normalized gym and matching scoped identity can receive session | 002 · T-033/042 | – | C |
| 4 | Correct credentials submitted against another gym | AUTH23/54–57 · Identity | Uniform 401, no cross-gym session | 002 · T-033 | – | C |
| 5 | Initial temporary password | AUTH44 API24 · Identity | Restricted challenge then consume once and require fresh login | 002 · T-039 | – | C |
| 6 | Expired gym and temporary password | AUTH45 SUB46 · Identity | No normal session until approved exchange, then own reads only | 002 · T-038/039 | 026 | G |
| 7 | Reset invalidates active session | MOD89 AUTH44 · Identity | Revoke session family, proofs and bindings with reset | 002 · T-043 | 004 | G |
| 8 | Owner A requests Gym B Member | TEN43 RLS17 · Guard | 404, no foreign reads or writes | 014 · ISO-01/02 | – | C |
| 9 | Staff requests prohibited operation | RBAC38 · Guard | 403 and no effect | 011 · ISO-07 | – | C |
| 10 | Member A1 requests A2 financial record | RLS19 DD63 · Guard | No foreign totals or rows | 014 · ISO-06/13 | – | C |
| 11 | Member sends phone update | API66 RBAC40 · Members | Reject entire mixed patch, keep profile | 013 · V-14 | – | C |
| 12 | Worker lacks valid context | TEN43 MOD106 · Jobs | No execution or tenant result | 015 · ISO-04/17 | – | C |
| 13 | Expired Owner requests operational logs | SUB46 API64 · Guard | 403, billing still authorized | 014 · ISO-19 | – | C |
| 14 | Public Owner signup | SUB50 MOD86 · Tenancy | Create tenant, profile, Owner and NO_PLAN receipt only, no period | 004 · T-002/006 | 004/023 | G |
| 15 | Admin suspends active gym | MOD92 SUB45 · Admin | Revoke and suppress immediately, no unapproved exceptions | 005 · T-043 | 007 | G |
| 16 | Owner archives Member during queued dispatch | MOD97 NOT43–48 · Members | Block unsent dispatch, reconcile in-flight outcome | 009/015 · T-043/044 | – | C |
| 17 | Credential reset during device-binding operation | AUTH44 MOD89/91 · Identity | Serialize reset with rebind, no stale token | 009/013 · T-043 | – | C |
| 18 | Restricted tenant has queued jobs | MOD94 NOT33 · Jobs | Deny restricted job before side effect | 015 · T-043 | 007 | G |
| 19 | Concurrent partial payments | CON21 FIN24 · Finance | Serialize charge, commit only valid allocations within balance | 011 · V-16 | – | C |
| 20 | Owner reverses previous partial payment | FIN24–35 DD42 · Finance | Restore allocations once without deleting money history | 011 · T-022 | 031 | G |
| 21 | Duplicate SaaS webhook | PAY22 CON23 · Billing | One scoped ingress, one cycle effect | 007 · V-15 | 014/032 | G |
| 22 | Manual activation races gateway | SUB62 CON24 · Billing | One grant, hold extra funds | 005/007 · T-012 | 015/029 | G |
| 23 | Early manual Member renewal | MEM24–30 MOD102–104 · Membership | Adjacent pending term and charge, then separate posting and explicit future authorization | 010/011 · T-021 | 010/011/040 | G |
| 24 | January 31 and leap-year arithmetic | MEM20–26 · Membership operator A | Proposed February 28/29 exclusive, reject unresolved chain | 010 · T-021 | 010 | G |
| 25 | Consent withdrawn before dispatch | NOT31–33 · Notify | Withdrawal prevents handoff | 012/015 · T-044 | 034 | G |
| 26 | Previously eligible retry becomes ineligible | NOT45–50 · Notify | Cancel, release only verified unused balance | 015 · T-044 | 017/034 | G |
| 27 | Device reassignment between accounts | NOT35 DD49 · Notify | Revoke before verified rebind, reject contested claim | 013 · V-19 | – | C |
| 28 | Duplicate provider callback | NOT46–48 DD48 · Notify | One verified event and settlement at most | 015 · T-044 | 018 | G |
| 29 | Provider accepts without delivery receipt | NOT45–47 · Notify | Keep accepted, no confirmed delivery | 015 · T-044 | 018 | G |
| 30 | Template changes after message creation | NOT23–24 DD44 · Notify | Retry original version or suppress | 012/015 · T-044 | 018 | G |
| 31 | Concurrent requests exhaust quota | NOT41/50 DD46–47 · Notify | Locked cap, no second hold or spend | 015 · T-044 | 017 | G |
| 32 | Member views history | NOT52 API69 · Notify | Only own published body and safe status | 014 · T-037 | – | C |
| 33 | Member registration succeeds | API107 MOD87 · Members | Member insert and EVT-009 together | 009 · T-045 | – | C |
| 34 | Member updates DOB | API111 RBAC40 · Members | Persist DOB and field marker only | 013 · T-036/045 | – | C |
| 35 | Staff attempts financial reversal | API109/119 RBAC28 · Finance | No reversal, independent denial retained | 011 · ISO-07 | – | C |
| 36 | Mandatory audit insert fails | API95/119 MOD64 · Flow caller A | Abort mutation, isolated failure or incident | 009 · T-045 | – | C |
| 37 | Owner reverses payment | API109 FIN24 · Finance | Append reversal and EVT-011 together | 011 · T-022/045 | – | C |
| 38 | Exact payment retry | API91/121 DD55 · Finance | Original receipt, no duplicate allocation or business log | 011 · T-022/045 | – | C |
| 39 | Business rollback occurs after denial | API119 DD54 · Flow caller | Independent redacted evidence with no uncommitted parent | 004 · T-045 | – | C |
| 40 | Restored backup contains erased data | BACK19 MOD107 · Ops | Offline replay and absence checks before release | 015 · T-047 | 036 | G |
| 41 | Archived gym attempts ordinary recovery | LIFE16/27 SUB45 · Identity | No reactivation via recovery | 002 · T-043 | – | C |
| 42 | Archived credentials exist in restored snapshot | BACK19 AUTH44 · Ops | Replay suppression, old proofs and bindings remain invalid | 015 · T-047 | 036 | G |

| Edge | Source | Result and evidence or inherited row | Gate | Review |
|---|---|---|---|---|
| 1 | Resolver skipped | Member A omits property, verify normally · AUTH54 · 002 T-042 | – | C |
| 2 | Context gym differs from submitted code | Member A mismatch, reject without fallback · AUTH55–56 · 002 T-042 | – | C |
| 3 | Context expires during submission | Member A deadline passed, deny at commit · AUTH55–56/58 · 002 T-042 | – | C |
| 4 | Same ID in multiple gyms | Same fixture and evidence as R3 | – | C |
| 5 | Subscription changes during authentication | Member A proof races expiry, recompute before authority · AUTH58 · 002 T-042 | 026 | G |
| 6 | Credential reset during active worker operation | Worker A stops future dispatch and reconciles in-flight outcome · NOT43–48 · 015 T-043 | – | C |
| 7 | Member archive during dispatch | Same fixture and evidence as R16 | – | C |
| 8 | Duplicate scheduling with identical template | Owner A same intent resolves one receipt · NOT23/39–41 · 012 T-044 | – | C |
| 9 | Separate legitimate reminders with same template | Owner A independent intent or later slot creates distinct cycle · NOT23 · 012 T-044 | – | C |
| 10 | Out-of-order provider callback | Worker A retains delivered despite late acceptance · NOT46–47 · 015 T-044 | – | C |
| 11 | Provider reference reused across accounts | Worker A verifies account and sender, quarantine ambiguity · NOT46 · 015 T-044 | 018 | G |
| 12 | Retry after withdrawal | Same fixture and evidence as R26 | 017/034 | G |
| 13 | Concurrent quota reservation | Same fixture and evidence as R31 | 017 | G |
| 14 | Mandatory audit unavailable | Same fixture and evidence as R36 | – | C |
| 15 | Security evidence during rollback | Same fixture and evidence as R39 | – | C |
| 16 | Duplicate payment and duplicate audit | Same fixture and evidence as R38 | – | C |
| 17 | Indirect client database dependency | Engineering rejects transitive imports globally, retain build evidence only · SYS42–50 · T-046 | – | C |
| 18 | Restore following controlled deletion | Same fixture and evidence as R40 | 036 | G |
| 19 | Archived credentials reappear after restore | Same fixture and evidence as R42 | 036 | G |
| 20 | Cross-tenant new notification reference | Worker A swaps B attempt parent, fail without write or send · DD63–65 RLS23–27 · 015 ISO-11/14 | – | C |

Additional branches inherit the fixtures and rollback expectations in TEST79–91. AUTH51–57 rejects explicit null, empty, malformed, expired or replayed proof and accepts valid omission (C). SUB50–54 rejects stale selection, serializes concurrent first selection and gates pilot grants (G, DEC-009). API85 rejects mixed metadata (C). MEM29–30 rejects direct activation, duplicate effects and reversed evidence (G, DEC-040). NOT39–52 holds uncertain consumption, rejects conflicting events and protects content through retries (G, DEC-017/018). API117–123 separates platform, unknown and rollback evidence (C). BACK19 blocks stale or interrupted recovery (G, DEC-036).

### U · Earlier corrections

No final regression identified in these document comparisons. Prior A-006 regression restored at MOD102–104. Earlier historical evidence is retained at ISS43–85.

| Finding | Preserved rule | Candidate evidence |
|---|---|---|
| A-001 | Expired Owner cannot inspect operational logs | SUB46 ISO40 |
| A-002 | No extra Staff grants | RBAC22–40 ISO25/39 |
| A-004 | Verified tenant and self scope | TEN16–45 RLS17–27 |
| A-005 | One authorized period | SUB58–63 CON23–25 |
| A-007 | Archive and replay | LIFE16–31 BACK19 |
| A-010 | P3 and P4 profile milestones | MVP23/88 TM23 TEST34 |
| A-011 | Independent review required | GOV22–27 ACC16–26 |
| A-012 | Failure history retained | ISS72–101 HIST20–23 |
| A-014 | Quality verification | NFR18–37 TEST77–93 |
| A-015 | Provenance and cost limits | RES37–65 HOST15–16 COST18–31 |
| A-017 | Portable links | README15–26 PILOT17 |
| DOC01-AUD-008 | Source limitations | CH435/531/544 RES13–18/33 |
| PH0-REM-A-ADD-001 | No Tenancy back-call | MOD46–58 |
| PH0-REAUD-A-NEW-003 | Client package isolation | SYS42–50 VPS19 TEST90 |

### V–W · Research and recount

RES24–31/41–54 already contained families SRC-01–16, including 15 and 16, despite the prior 01–14 summary. RES56–65 adds two PostgreSQL 19 sections, OWASP and Razorpay. The result is 18 numeric families and 26 distinct source rows counting lettered entries separately. Unselected versions, KYC, actual callback identities, messaging cost, legal applicability and runtime behavior require later review.

- Manifest31–78 · 48 documents. CH5–580 · 30 sections. MVP18–58/63–72/83–123 · 41 baseline, 10 derived, 82 criteria. BR15–49 · 26 rules. SR16–34 · 16 controls. NFR18–37 · 20 quality requirements. ADR21–30 · 10 records. DEC22–63 · 42 decisions.
- DD18–55 · 33 groups, 43 names. Split slash-separated components per group. ENT-03/11/12/21/22/22B/25/26 each add one extra name, ENT-23 adds two. The input had 28 groups and 38 names. Added ENT-23B/23C/28/29/30. DD44–49 · ten notification entities including devices. LS18–36 inventories them. CON18–30 · 13 races. TEN16–30 · 15 isolation invariants.
- API19–85/99–113/127–205 · 67 IDs, 72 methods and paths, 15 policies, 7 background groups. MOD86–107 · 22 workflows. INC20–31 · 12 incidents. TEST29–75, NFR18–37, ISO19–41 and TH18–41 · 47 T, 20 Q, 20 ISO and 24 V for 24 threats, 111 planned identifiers. None executed.

### X · Change justification

33 files affected and 15 unchanged. Lines include metadata and revision entries. A numbers refer to PH0-AUD-A, K to coordination (including K03 signup) and M to operational evidence. Compare against input hashes in the original manifest captured before editing. No unrelated final delta identified. A follow-up line-offset error duplicated blocks in API, MOD and DD during editing. Reconstructed just those files and compared every document against intended text before sealing.

| Key | Candidate lines | Finding and purpose | Protected |
|---|---|---|---|
| HIST | 7, 21–23 | All nine · historical verdict and candidate attribution | Prior claims |
| ISS | 7, 85–101, 108–109 | All nine · evidence and reopening register | Original evidence |
| API | 7, 20, 23, 28, 30, 42, 48, 56–58, 61, 63, 69, 85, 99–102, 105–109, 112–205, 212–213 | A003, K03, A006, A008, M01–06, A009 · API methods, gates, audit and metadata allowlist | Roles and identifiers |
| ERR | 7, 29, 31, 37, 51–52 | A003, K03 · uniform identity errors | Uniform denial |
| AND | 7, 17, 40–41 | A003 · Android request presence | Code first |
| AUTH | 7, 22, 40, 45–63, 70–71 | A003, K03 · login paths and Owner bootstrap | Mandatory exchange |
| RBAC | 7, 36, 46–47 | K03 · pre-selection permissions | Staff limits |
| FIN | 7, 17, 24, 41–42 | A006, A013 · precision and posting boundaries | Exact amounts |
| MEM | 7, 24, 28, 30, 36–37 | A006 · authorization and reversal guards | Manual only |
| MOD | 7, 16, 18–29, 34, 36, 38–39, 42, 44–64, 78–79, 84, 86–89, 91–96, 98–107, 109, 114–115 | K01–07, A006 · service graph and workflows | Domain ownership |
| NOT | 7, 21, 23–24, 27, 35–52, 59–60 | A008 · delivery stages, accounting and publication | No unapproved sending |
| PAY | 7, 22, 30–31 | M05 · signed ingress namespace | One grant |
| SUB | 7, 16, 21–22, 34–35, 44, 46–54, 63, 69–70 | K03–04 · pre-selection and period authority | 72h and restrictions |
| SYS | 7, 13, 42, 56–57 | K03, A013 · signup and migration role | Server boundary |
| WEB | 7, 13, 35–36 | A013 · router authority | Web scope |
| DD | 7, 12, 18–19, 21, 25, 30–33, 36, 38–39, 44–48, 52–55, 61, 63–65, 72–73 | A003, K03, A006, A008, M02–05, A016 · persistence and ownership | Tenant and Member keys |
| CON | 7, 18, 20, 23, 27–30, 39–40 | K03, A006, A008, M05 · serialized effects | Non-overlap |
| ER | 7, 28, 43–46, 55, 62–63 | K03, A006, A008, M02 · cardinality and scope | Parent scope |
| LS | 7, 21, 23–24, 28, 31, 36, 47–48 | K03, A008, M02–05 · entity inventory | Isolation |
| RLS | 7, 17, 21–27, 33–34 | K03, A008, M02–03 · narrow grants | Default denial |
| ADR | 7, 14–17, 22, 30, 54–55 | A013 · evidence taxonomy | Stack families |
| HAND | 7, 31–78, 195 onward | All nine · manifest and verification report | Historical annexes |
| BR | 7, 31, 55–56 | A013 · derived precision | Precision |
| MVP | 7, 84, 88–89, 96, 103, 105, 108–109, 115, 119, 130–131 | A003, K03, A006, A008, A009 · acceptance boundaries | All baseline statements |
| DEC | 7, 27, 33, 49, 52, 61, 63, 70–71 | A009, A013, A006 · reciprocal links and first use | Authority and gates |
| TM | 7, 18–73, 80–81 | A009 · canonical reverse links and supplements | Existing valid links |
| RES | 7, 54–65, 71–72 | A003, A008, M05, A016 · direct research provenance | Prior provenance |
| STACK | 7, 18–21, 36–37 | A013 · package proposals | Family choices |
| VPS | 7, 19, 24–25 | A013 · migration role clarification | DDL separation |
| SR | 7, 20, 24, 43–44 | A003, M02–06 · authentication and evidence | Redaction |
| TH | 7, 25, 47–48 | A003 · enumeration threats | Enumeration controls |
| ISO | 7, 29, 35, 41–43, 50–51 | A008, A009 · worker and parent isolation | Negative cases |
| TEST | 7, 71–75, 77–91, 100–101 | A009 · fixtures and verification phases for all corrections | 111 planned IDs |

### Y–Z · Integrity and independent handoff

Checks 01–09, 11–15 and 22 use path, identity, definition, link and reference parsing, expanded pair and operation sets, workflow enumeration, graph sorting and byte hashes. Semantic review supplements the counts, especially actual permissions and workflow authority. Checks 10 and 16–21 use targeted text comparisons plus manual ownership, transition, approval and history review. These checks do not prove execution behavior. See manifest31–78 for all 47 non-self hashes and sizes. External report supplies final readback results and handoff identity. Recompute after any further change.

Self-review supports a fresh PH0-REAUD-A-003 only. Independent verdict and Founder approval pending. No architecture freeze, Audit B execution or Phase 1 authorization. Do not reuse the previous failed verdict as this candidate's disposition.

## 7. PH0-FINAL-001 · candidate for independent review · 24 December 2026

PH0-FINAL-001 supersedes the Phase 0 audit sequence only. Original independent Audit A passed and Audit B was conditional on the earlier baseline. Codex authors this amendment and checks C–H together, with no independent credit. A fresh independent ChatGPT review of every candidate document, affected requirement, remediation and aggregate result against exact hashes must cover security, isolation, finance, data integrity, API and operations. Resolve blockers at every severity before separate Founder approval and freeze. Retain findings and reverify changes. Phase 1 needs separate authorization. Future Codex gates remain.

### Founder amendment crosswalk

Source is Founder PH0-FINAL-001 §§6–14. Outcomes approved, numeric controls, packages and operational defaults proposed. No new role or paid OTP. See OPEN_DECISIONS Founder queue and AUD-01 controlling disposition.

| Change | Outcome | Parent | Authority | Example |
|---|---|---|---|---|
| CR-01 | Independent Admin shell, API and MFA | REQ-003 | SYS §2, AUTH §2 | EC-03 |
| CR-02 | Standard Owner dashboard | REQ-002 | WEB §1 | EC-38 |
| CR-03 | Staff restricted workspace | REQ-004 | WEB §1, RBAC | EC-13 |
| CR-04 | Owner grant catalog | REQ-004 | RBAC, ENT-32 | EC-16 |
| CR-05 | Staff selector and username | REQ-004 | API-003 | EC-14 |
| CR-06 | Code and generated domain | REQ-002 | ENT-31, API-074/075 | EC-07 |
| CR-07 | Scoped WhatsApp login | REQ-033 | API-004/005, ENT-13 | EC-01 |
| CR-08 | Remember and Change Gym | REQ-032 | AND, API-079 | EC-12 |
| CR-09 | Assisted Member recovery | REQ-020 | API-076/080–082 | EC-24 |
| CR-10 | Owner-assisted Staff recovery | REQ-004 | API-073/057 | EC-45 |
| CR-11 | Verified Owner link | REQ-002 | API-009/057 | EC-26 |
| CR-12 | Independent protected Admin recovery | REQ-003 | API-058/070 | EC-43 |
| CR-13 | Automated WhatsApp OTP deferred | REQ-020 | AUTH Recovery, NOT | EC-21 |
| CR-14 | Verified reassignment | REQ-019 | API-077 | EC-29 |
| CR-15 | Archive number protection | REQ-041 | ENT-34, LIFE | EC-28 |

### Current protected invariants

First 25 retain prior IDs. New entries separate the additional obligations. Use current source keys in OPEN_DECISIONS and the manifest.

| Invariant | Protected outcome | Source |
|---|---|---|
| INV-01 | Four roles | AUTH |
| INV-02 | Tenant boundary | TEN |
| INV-03 | Member ownership | RLS |
| INV-04 | Trusted authority | TEN |
| INV-05 | Restricted Staff | RBAC |
| INV-06 | DOB only | API-048 |
| INV-07 | Expired Owner log denial | SUB |
| INV-08 | Expired own reads | SUB |
| INV-09 | Manual renewal | MEM |
| INV-10 | No activation from posting | MEM |
| INV-11 | Atomic term and charge | MOD |
| INV-12 | Frozen pricing | FIN |
| INV-13 | No excess or wallets | FIN |
| INV-14 | Audited corrections | FIN |
| INV-15 | Dues survive expiry | FIN |
| INV-16 | Exclusive terms | CON |
| INV-17 | Separate money | FIN |
| INV-18 | Single grant | SUB |
| INV-19 | Archive before deletion | LIFE |
| INV-20 | No resurrection | BACK |
| INV-21 | No foreign delivery | NOT |
| INV-22 | Server-only database | SYS |
| INV-23 | Acyclic calls | MOD |
| INV-24 | Approval boundaries | GOV |
| INV-25 | Documentation only | GOV |
| INV-26 | Independent Admin authentication | AUTH |
| INV-27 | Separate Admin application | SYS |
| INV-28 | Standard Gym dashboard | WEB |
| INV-29 | No Staff privilege escalation | RBAC |
| INV-30 | Mandatory discovery | API-004 |
| INV-31 | Tenant WhatsApp identity | ENT-13 |
| INV-32 | No global Member number uniqueness | ENT-13 |
| INV-33 | Independent same-number accounts | AUTH |
| INV-34 | Protected recovery | AUTH |
| INV-35 | Protect committed history | VPS |

### Consolidated author verification

- C · AUTH, TEN, RBAC and WEB separate origins, session and proof stores. Only a server-resolved current actor can authorize a tenant action. EC-01–30 and ISO cases cover stale grants, cross-audience replay, recovery and ownership. Prior Handoff §6 T supplemental scenario 1 now denies omission.
- D · MEM and FIN preserve manual non-overlapping renewal, atomic pending charge at historical price, stable allocation locks and explicit activation after positive net committed allocation. Payment alone never activates. Dues survive expiry. Reversal and expense evidence remain auditable. Preserve the worked dashboard fixture and unresolved reporting choices. SUB keeps exclusive period ends, 72-hour grace then billing-only Owner, blocked Staff and own-read Member. Verified settlement has one cycle effect. NOT rechecks recipient, consent, quota and restrictions.
- E · DD and RLS bind typed parents and same-Member triples. CON serializes claims, grants, challenge consumption and payments. BACK tests snapshot completeness separately from later write and suppression recovery.
- F · Compare both API tables by expanded verb, scope and event. Staff grants intersect each listed role. API-054 is one logical contract on two private listeners. API-077 separates verified reassignment from ordinary profile edits.
- G · VPS and BACK define resource estimates, shared risks, readiness, release and recovery gates. No measured capacity or runtime proof. Prior Audit B §Z remains a regression input with F001–008 resolutions in AUD-01. Review supported versions, provider safety and deployment evidence before first use.
- H · Retain 41 requirements, 82 acceptance cases and 42 decision IDs. DEC-003 and 023 answered. Remaining 40 gated, including technical and legal work. No new pre-review product choice. 47 T + 20 Q + 20 ISO + 24 V = 111 parent verification IDs. 46 EC subcases are separately addressable (157 including subcases), all planned. Prior baseline 67 API IDs / 72 HTTP, 33 dictionary groups / 43 names, 25 invariants. Current 82 IDs / 87 HTTP, 15 audit policies, seven background groups, 38 dictionary groups / 51 names, 35 invariants. 22 workflows, 13 module nodes / 23 edges and 14 package nodes / 27 edges. No cycles in declared graphs. No code, DB or deployment tested.

### Review scope

The manifest identifies every revision. Version 1.0.5-draft marks this change set. Use AUD-01 for original defects, AUD-02 for supersessions and TEST edge cases for expected behavior. Check all changed and unchanged sources, authority gates and regression evidence against this exact identity. No freeze or implementation authorization.

## 8. PH0-REVIEW-001 · 24 December 2026 · 1.0.6-draft

**Disposition — corrected documentation candidate, pending Founder approval.** Preserve the separate Phase 1 authorization gate. Section 7 records the original author assessment. See [changes](../../audits/CHANGE_HISTORY.md) and [seven corrections](../../audits/MASTER_ISSUE_REGISTER.md). The input ZIP hash was 68637DEC2DFBE9B3228D4B81C95F761882D2B05259C2A5034E9B118A03C588D3. Input handoff SHA-256 was 2358CF448B2D3CE55214373621122028426585AD1AA1D28AD2D61C1E6BD40BBD. Compare file payloads separately from the ZIP wrapper.

The scope covers the portal split, Staff grant ceiling, gym discovery, credential and recovery contracts, ownership keys and the Audit B corrections. Keep expenses, earnings and bulk sends Owner-only. Member onboarding remains separate from assisted recovery. DEC-026 stays closed to expired exchange until explicitly resolved. The revised input contracts and negative cases are proposals subject to sign-off.

**Checks.** 48 Markdown documents, 47 embedded payload hashes, charter unchanged. Both declared graphs sort without cycles. HTTP inventory and audit index agree for 87 operations, 82 identifiers. Direct DEC and ISO pairs reconcile at 127 and 43. The original 46 edge cases plus EC-47–54 give 54 planned subcases, 165 identifiers including 111 parent cases. No new product roles, routes or logical tables. These are documentation checks only. No application, real tenant data, provider, deployment, capacity or restore exercise was run.

**First-use decisions.** Before P1 adoption check DEC-002/042 dependency versions and mechanisms. For DEC-020 distinguish pilot recovery objectives from production commitments. DEC-036 requires independent custody of suppression evidence outside the restore set. DEC-037 needs workload and accessibility acceptance targets. All 40 unresolved records keep their existing gates. The review does not authorize deployment, provider charges, architecture freeze or implementation.

## 9. PH0-FREEZE-001 · architecture v1.0.0-rc1 · 24 December 2026

PH0-FREEZE-001 · 24 December 2026 · v1.0.0-rc1. Founder decisions approved as recorded in OPEN_DECISIONS. PH0-REVIEW-001 addressed the preceding candidate. The release checks are author checks. Independent verification of the exact RC1 manifest remains required before final Founder acceptance and freeze. Phase 1 requires separate authorization.

Source of decision authority is the Founder instruction PH0-FREEZE-001 §§8–15. See DEC-002/042 and ADR for technology, FIN for exact INR transport, DEC-020/036 and BACK for pilot resilience, DEC-037 and TEST for accessibility and aggregate load, RBAC and ISO-07 for Owner-only restrictions. DEC-003/023 closed. Forty records retain gates (A 0, B 30, C 4, D 5, E 1). No new commercial policy. Change control follows GOV.

Verified original PH-04 2358CF448B2D3CE55214373621122028426585AD1AA1D28AD2D61C1E6BD40BBD and reviewed ZIP 022A700775985E2FA7B708A0AB7A8651E0006BD3E922E0E54B8872B1792B608D with PH-04 D2D35840B99368F792ACE36A8A73BA86BA5F53EC32E49E452805BB04D5AC7B9F. All 47 payload identities matched at each stage. Integrated 14 reviewed file revisions, 34 identical. Compared with the original, 28 documents changed. Individual revisions in §3 identify the latest edits. Prior review statuses and counts in §§4–8 describe their own snapshots.

Retain §7 INV-01–35 and CR-01–15, AUD-01 F001–008 and review R1–7 (EC-47–54). Checks cover 41 requirements, 42 decisions, 127 direct decision and 43 direct isolation pairs, 82 API IDs, 87 operations, 15 audit policies, 38 dictionary groups and 51 names. Acyclic declared module and package graphs retain 13/23 and 14/27 nodes/edges respectively. Planned verification comprises 47 T, 20 Q, 20 ISO and 24 V plus 54 EC (165 total). No runtime evidence, restoration drill, performance measurement, accessibility certification or provider acceptance. Existing 8 GB estimates remain projections.

Release identity is the external SHA-256 of this handoff plus the archive digest. Record independent disposition against these bytes before the Founder approves the exact candidate. No tag or publication.
