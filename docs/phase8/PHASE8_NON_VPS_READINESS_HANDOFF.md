# Phase 8 non-VPS readiness handoff

**Disposition:** ordinary fictional engineering and nonsecret readiness planning complete; actual communication service, provider onboarding, protected data operations and acceptance remain OPEN. No provider account, credentials, message, purchase, paid commitment, personal data, or VPS action was used. Phase 9 remains paused.

**Verified baseline:** `2109c3a3af6155ac7886c8cc9d51d17e9c6e0069` — [CI 51952621136](https://github.com/codera1ex/saas/actions/runs/51952621136), 197/197 Jest, 12/12 browser checks, ordinary 39/66-table restores and archive 5/5. The three Phase8 pure modules cover immutable schedule/history, reviewed fictional template selection, exact quota reservation/consume/release/reconciliation, and fictional attempt history. The Gym shell preview is read-only. These are not deployed notification services or provider proof.

## 1. Founder decisions and remaining inputs

| Decision | Status and next approval |
|---|---|
| DEC-016 | Approved gym-owned registered SMS sender and official WhatsApp number/WABA, subject to each gym's eligibility. No shared fallback sender or unofficial automation. |
| DEC-017 | Approved gym-funded hard quota, no wallet. **Open:** actual signed rates, billable unit by channel/use case, versioned limit per gym/channel/period, funding/collection arrangement and reconciliation ownership. Recommend configurable per-gym caps with no implicit unlimited route. |
| DEC-018 | Approved provider direction on 26 Dec 2026 at 20:08 IST: AWS End User Messaging SMS (India DLT), Meta official WhatsApp Cloud API, Firebase FCM Android, and existing in-app channel design. Provider choice is not account registration, commercial acceptance or permission to send. **Open:** exact approved templates, purpose/channel classifications, reminder timings/languages, quiet hours, supported delivery/evidence/retry rules and provider compatibility. |
| DEC-027 | Approved expired workspace: suppress new token registration and push; retain authorized previously published own history. |
| DEC-034 | Approved verified preference evidence, Member choice, optional affirmative opt-in, mandatory documented authority only, withdrawal respected. **Open:** counsel-reviewed notice versions, purpose/channel classification and retention, acceptable evidence capture and support process. |
| DEC-019 / DEC-021 / DEC-022 / DEC-042 | Retention/erasure by class, applicable legal/privacy review before affected processing, pilot thresholds and exact supported dependency/toolchain verification remain separate gates. No indefinite-retention or commercial/legal claim. |

**Recommended Founder review (draft, not activated):** configurable membership reminder once before expiry (e.g. D−3) and on expiry (D0), in-app first; optional SMS/WhatsApp/push only with current eligible channel evidence. Dues/reminders remain Owner manual until explicit approved schedule; no automatic dunning, automatic channel cascade or payment link. Choose quiet hours in Asia/Kolkata and approved language/locale per gym, respect withdrawal and changed or settled obligations. Initial official sandbox should allow **no automatic retry** until verified definitive non-acceptance and provider-specific bounds are reviewed; later decide maximum attempts, backoff, expiry/TTL and reconciliation responsibility per channel. Unknown outcomes hold, never automatically retry. Fictional example counts/delays are not policy defaults.

## 2. Official provider readiness, non-VPS

The following is a **documentary checklist**, not instructions to send or create accounts. Founder/gym authorized representatives must supply verified nonsecret approval receipts and custody status; do not put credentials, tokens, real recipient data or legal identifiers into Git, logs or review chat.

| Channel and approved direction | Required readiness evidence (OPEN) | Primary official references |
|---|---|---|
| SMS — AWS End User Messaging, India local DLT | Gym legal eligibility and registered principal entity; sender/header, approved content template, required telemarketer-chain approval and opt-in evidence. AWS registration must match the gym sender and local route in an eligible region; official AWS documentation currently lists Mumbai and Hyderabad. No generic international sender as fallback. Confirm account/sender route status and permitted billing unit/encoding; sandbox only with authorized verified test destination, then separate production-access approval. | [India registration](https://docs.aws.amazon.com/sms-voice/latest/userguide/registrations-sms-senderid-india.html), [sender ID/region](https://docs.aws.amazon.com/sms-voice/latest/userguide/registrations-sms-senderid-india-support.html), [DLT chains](https://docs.aws.amazon.com/sms-voice/latest/userguide/registrations-sms-senderid-india-register.html), [sandbox](https://docs.aws.amazon.com/sms-voice/latest/userguide/sandbox.html), [current pricing](https://aws.amazon.com/end-user-messaging/pricing/) |
| WhatsApp — Meta official Cloud API | Verified gym ownership of WABA and business number; eligible onboarding/approved application and account permissions reviewed by authorized owner, per-gym template approval/category/language, affirmative recipient opt-in and withdrawal, including any mandatory service choice when provider terms require opt-in. Confirm supported provider status/billing terms and official sandbox evidence with authorized test recipient; no WhatsApp user-session automation, shared sender or unauthorized messaging. | [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview), [WABA account reference](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account), [template review status](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates), [business messaging policy](https://business.whatsapp.com/policy/), [solution provider app review](https://developers.facebook.com/docs/whatsapp/solution-providers/app-review/sample-submission) |
| Android push — Firebase FCM | Authorized project and Android app ownership, supported Expo/native integration and Android permission behavior reviewed; explicit Member binding/revocation evidence. Record backend acknowledgement separately from device receipt, and test registration, rotation, logout/workspace change, expired suppression and invalid-token removal on approved test build. No broad/topic fan-out without reviewed eligible recipient scope; no raw token in logs. Actual P9 device receipt is separate. | [FCM architecture](https://firebase.google.com/docs/cloud-messaging/fcm-architecture), [Android setup](https://firebase.google.com/docs/cloud-messaging/android/get-started), [Android receipt](https://firebase.google.com/docs/cloud-messaging/android/receive-messages), [current billing terms](https://firebase.google.com/pricing) |
| In-app — internal | Actual approved owning application transaction and Member own-history projection; no external provider. Delivery means authorized local publication with visible time, not a queued draft. | Frozen NOT, API-045/051, REQ-027/037. |

Nothing here attests rates, approvals or credentials. Obtain current account-specific written terms and evidence, including units, taxes/fees, rate/cap lifecycle and billing for accepted/failed/segmented messages, before setting a commercial cap. Firebase pricing alone is not total app operating cost.

## 3. Review-only reminder catalog

Draft original copy, fictional placeholders, no real names/numbers/payment IDs. Confirm each route's actual template category, placeholders, language and opt-in/notice before using. Do not infer mandatory basis from the message topic.

| Proposed purpose | Draft copy | Proposed scheduling / privacy rule |
|---|---|---|
| Membership renewal reminder | "{GYM_NAME}: Your membership is nearing its end. Open the Member app to review your membership details." | Optional D−3/D0 configurable example; suppress changed/renewed obligation. No automatic renewal or payment. |
| Agreed dues reminder | "{GYM_NAME}: A gym account reminder is available. Open the Member app to review your details." | Owner manual only until timing/consent approval; no amount or financial detail in external preview, no coercive collection copy. WhatsApp dues purpose blocked pending explicit provider/counsel eligibility. |
| Gym service notice | "{GYM_NAME}: A service update is available. Open the Member app for details." | Owner-reviewed notice; optional unless specifically documented mandatory authority with approved route. |
| Push/in-app generic notification | "You have a gym update. Open the Member app for details." | No sensitive lock-screen data. Private content only in authorized app view. |

Meta's official messaging policy lists debt collection among prohibited activities. A gym's agreed-payment reminder is not automatically an eligible WhatsApp use case; keep it unavailable there until provider/counsel can confirm the actual purpose is allowed. Never relabel a prohibited collection purpose to obtain template approval. Record a distinct reviewed version per channel, purpose, locale and immutable render. Evidence fields for the **review packet**, not Git secrets: template reference/version, approved route/category, sample variable types and locale, approval receipt reference, notice version, consent classification, activation date and reviewer; no actual activation until approved. Sender brand rights remain DEC-001.

## 4. Actual engineering scope and frozen traceability

Repository tree at the verified baseline has Phase2–4 migration journals, no dedicated Phase8 owning service or registered Phase8 migration. Notification implementation paths are the three pure `packages/contracts/src/notification-*-preview.ts` modules, corresponding ordinary unit tests and preview page. Do not confuse those with the persisted entities and routes below. The accepted earlier identity, jobs and finance foundations do not grant notification authority by implication.

| Frozen requirement / checks | Actual remaining acceptance (all OPEN) |
|---|---|
| REQ-026 / T-026, API-045/065, ENT-22/22B/23/23B/23C/26/30 | Reviewed Owner-only scheduling and verified consent record within existing tenant ownership; atomic request/occurrence/recipient snapshot, quota reservation, scoped job and audit. Each independent authorized occurrence once, no unapproved audience or duplicate effects. |
| REQ-027 / T-027, API-045/051 | Authorized in-app due publication once; own published content and safe status; no early publish or stale pending work after suppression. |
| REQ-028 / T-028, API-052/064/079, ENT-24/25 | Reviewed verified own device lifecycle and authorized push integration in P8; actual signed Android receipt/logout and workspace-change evidence in P9. |
| REQ-029 / T-029, API-045/062/063/065 | Approved registered India sender/template, current consent and scoped SMS sandbox evidence with acceptance distinct from delivery, verified permanent/unknown outcomes and withdrawal. |
| REQ-030 / T-030, API-045/062/063/065 | Official approved WABA/template, opted-in approved scope and sandbox receipt evidence; no unofficial or revoked route. |
| REQ-037 / T-037, API-051, ENT-22/22B/23 | Backend authorized own published immutable content/status only; P9 Android history proof. No drafts, suppressed items, other audience or internal delivery/consent details. |

The frozen RTM also maps ordinary reviewed integration/authorization/audit gates T-043/044/045 and relevant ISO gates; these remain evidence requirements for separately reviewed authorized execution, not a claim of independent security closure. See [NOT](../architecture/NOTIFICATION_ARCHITECTURE.md), [MVP](../requirements/MVP_REQUIREMENTS.md), [RTM](../requirements/TRACEABILITY_MATRIX.md), [API](../api/API_CONTRACTS.md), [ENT](../database/DATA_DICTIONARY.md), [DEC](../requirements/OPEN_DECISIONS.md).

**Engineering handoff (review required, not an executable privilege or dispatch design):**
- Reviewed owning service, protected recipient/consent, scope and audit contracts aligned to WF14–16, existing approved boundaries and infrastructure. No broadened role, raw grants, alternate identity or shared sender; unknown authority denies. Persistent implementation and migration review are not completed by this report.
- Entity and migration review for ENT-22, 22B, 23, 23B, 23C, existing ENT-24/25/26/30 linkages and immutable evidence. Review quota storage separately: frozen ENT quota counters are INT; synthetic exact large strings do not prove persistence range. Constrain actual approved policy to reviewed storage bounds or separately approve a compatible change; verify rollback/restore. Review retention under DEC-019/021.
- Trusted scheduling/worker owner must demonstrate durable idempotency, immutable content/version and original occurrence, authoritative eligibility/withdrawal checks, atomic quotas, lifecycle suppression and recovery, bounded reviewed attempt policy, accepted vs confirmed delivered, original-period reconciliation and redacted audit. No actual provider receipt parser, worker, device service or protected history implemented.
- Provider-specific contract review with selected official provider: approved namespace/custody, supported receipt integrity and evidence semantics, timeout/non-acceptance distinction, billable evidence, conflict holds and reconciliation. Separate controlled provider and tenant integration test approvals required. No live provider use here.

## 5. Sequence and acceptance split

| Gate | Responsible owner / environment | Status |
|---|---|---|
| DEC review, neutral copy, traceability, public official documentation and nonsecret checklist | Founder / Engineering, no VPS | **Prepared** (this document); commercial/notice/timing choices pending. |
| Actual sender/account approvals, commercial/cost/consent/legal evidence | Founder + gym representatives + qualified counsel, no VPS required for review | **OPEN**; no account access or actions performed. |
| Reviewed actual owning-service/persistence and ordinary isolated integration candidate | Engineering + independent reviewer; can begin separately in local disposable environment after boundary approval, no VPS required | **OPEN / blocked on genuine authority and requirements**, not a synthetic fixture gap. |
| Authorized provider sandbox and signed device test evidence | Authorized operators with official test account/recipient/device | **OPEN**; not authorized or performed, cannot be inferred from offline fixture CI. |
| Named private target staging, operational suppression continuity/reopening, representative load/capacity, backup/custody and release acceptance | Dedicated ExGYM staging operators; VPS deferred at Founder's direction | **DEFERRED**; existing Phase1 foundation acceptance unaffected. P9/P10/precommercial gates remain separate. |

Next concrete action: Founder completes policy choices and nonsecret account/eligibility review packet; separately identify reviewed owning-service authority and implementation review owner. Only then schedule controlled integration and provider tests under explicit authorization. Do not add more fictional screens or claim Phase8 operational PASS from these preparatory documents.
