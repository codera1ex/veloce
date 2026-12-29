# AUD-002 maintenance exception — archive size compatibility

Founder explicitly approved a narrow Phase 1 Foundation lock exception to correct AUD-002 after review of the staged evidence in `PHASE1_7_ORDINARY_AUDIT_REMEDIATION.md`. The accepted historical Foundation lock record and prior phase refs remain unchanged. This successor is a maintenance correction only; it is not a renewed operational or prelaunch acceptance.

## Correction

The existing encrypted fixture archive format has a 12-byte IV and 16-byte authentication tag (28 bytes total). Previously the archive CLI applied the 128 MiB plaintext limit to both seal and open input; the isolated restore shell already admitted the encrypted envelope at 128 MiB + 28 bytes. The archive CLI now accepts up to **134,217,728 plaintext bytes** for sealing and **134,217,756 encrypted bytes** for opening. The existing authenticated encryption primitive, isolated restore shell, key custody checks and generic failure behavior are unchanged. No actual data, keys, provider or VPS was accessed.

## Actual local CLI evidence

`python3 scripts/staging/archive-boundary-check.py` uses disposable synthetic files, a temporary external fixture key, the actual seal/open CLI, byte-by-byte equality, and no external service.

| Plaintext bytes | Encrypted bytes | Result |
|---:|---:|---|
| 134217701 | 134217729 | PASS exact-byte seal/open (previous mismatch) |
| 134217727 | 134217755 | PASS exact-byte seal/open, one byte below limit |
| 134217728 | 134217756 | PASS exact-byte seal/open at both limits |
| 134217729 | — | PASS seal refused, no output |
| 134217729 | 134217757 | PASS open refused valid authenticated synthetic fixture made with unchanged primitive, no output |

The five-case regression is permanently included in the existing ordinary hosted staging verification gate. This is archive CLI size compatibility evidence, not actual PostgreSQL restore of a 128 MiB database or a production/offsite restore drill. Previous ordinary disposable migration/restore gates are retained. Exact hosted successor CI and independent review are separate evidence; the historical Foundation lock and prior accepted operational evidence stay intact.
