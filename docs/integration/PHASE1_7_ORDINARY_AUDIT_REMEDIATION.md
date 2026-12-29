# Phase 1–7 ordinary audit remediation record

Base `c7b8718b446ec0766198e0eaa63685f40141012e` (Phase 7 exact CI 51902931574). Founder approved all seven dispositions on the successor branch. Six ordinary pure calculation/validation defects are corrected here; AUD-002 remains staged for separate scoped Foundation lock review. Frozen documentation and previous refs, including accepted Phase 1 code `a6f1316064388f74331efad37e502a563b141e4b` and lock record `209ec42a567826386feb83fa8fa46b0938cc5c3c`, are unchanged.

| Finding | Corrected scope / retained regression |
|---|---|
| AUD-001 | Historical Asia/Kolkata IANA business-date projection in synthetic gym finance. Audit examples: 1900-01-01T18:35Z → 1900-01-01; 1944-01-01T18:00Z → 1944-01-02. Historical due/charge cutoff tests cover both. |
| AUD-003 | Explicit draft feature entries require dense own array slots, valid distinct strings; empty remains permitted. |
| AUD-004 | Require primitive string UUIDs; explicit frozen draft snapshot excludes extraneous fields and copies validated feature array. |
| AUD-005 | Fixed SaaS cycle calculation only accepts canonical CE 0001–9999 timestamps and rejects service-end/grace overflow, retaining 30/365-day and 72-hour policy. |
| AUD-006 | Shared IANA date-parts helper returns canonical four-digit CE date, e.g. year 0001 → 0001-01-01. Reject unsupported UTC/local years and invalid Date values. |
| AUD-007 | Initial prospective-version selection requires null transition approval; existing predecessor transition policy unchanged. |

These fixes do not change financial authority, service grants, actual payment, identity, RLS, roles, deployment or any Phase 8 functionality.

## AUD-002 — staged follow-up only; not fixed

The Phase 1 scoped Foundation lock includes the accepted staging S3 backup/restore evidence at `b8525fd31d4f903ed4e40a5713a6b32f066187d6` and accepted source `a6f1316064388f74331efad37e502a563b141e4b`. Archive and isolated restore source blobs are unchanged on the prior evidence refs and this successor: `scripts/staging/archive.mjs` = `f60cad1cbf09356a7807649b82de83ed79181391`; `scripts/staging/restore-isolated.sh` = `b086f1be6c798e8370990659878f0dd465806c87`. The original ordinary review measured synthetic primitive plaintext **134,217,701 bytes** → sealed **134,217,729 bytes** (28-byte overhead); the inner cap is **134,217,728**, outer restore max **134,217,756**. Primitive round-trip returned true. Actual CLI isolated restore was not completed or confirmed (generic failure in scratch). These observations identify a boundary concern, not proven loss, not a failed actual accepted backup/restore, and not a verified CLI failure at this size. No archive behavior or either locked file is changed by this amendment; no actual storage, production data, provider, VPS or credential access.

Future **separately approved** scoped Foundation follow-up: validate the documented envelope cap and overhead against the actual staged archive/isolated restore contract; use exclusively disposable synthetic data with below/at/above candidate boundaries: 134,217,699/700/701 plaintext bytes would seal to 134,217,727/728/729 if the measured 28-byte overhead holds; separately check 134,217,727/728/729 plaintext bytes against the outer 134,217,756 limit. These are expected arithmetic test inputs, not CLI results or a policy change. Compare exact recovered bytes and authenticated/reconciled result, require consistent admission or clear refusal on both sides, and preserve existing accepted normal restore evidence. Re-run scoped ordinary archive/restore integration and regression only after authorization. Until exact boundary behavior is verified and any needed correction independently reviewed, AUD-002 stays OPEN and staged; the historic Phase 1 Foundation lock is not silently amended.
