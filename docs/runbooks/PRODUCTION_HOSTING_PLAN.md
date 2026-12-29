# Production Hosting Plan (Oracle Cloud)

| Field | Value |
| :--- | :--- |
| **Document ID** | `OPS-02` |
| **Title** | Production Hosting Plan |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | H — Testing & Operations |

## 1. Purpose
Outlines the planned **Oracle Cloud Infrastructure (OCI)** production hosting direction (`PROJECT_CHARTER.md` Sec 19) without assuming Always Free availability or guaranteed pricing (`[SRC-13]`).

## 2. Bootstrap Production Topology (`PROPOSED` — Phase 11)
- Proposed OCI India regions Mumbai ap-mumbai-1 or Hyderabad ap-hyderabad-1 [SRC-13a]. Measure latency, price and availability before selection.
- Evaluate paid single-node Linux, block data volume and separate encrypted object backups. No free capacity guarantee. Reprice per OPERATING_COST_MODEL and prove restore before use.
- **Network Security:** OCI VCN Security Lists / NSGs allowing only `80/443` (HTTP/HTTPS) and restricted SSH (`22` via bastion/allowlisted IP). PostgreSQL port `5432` never exposed publicly.
- **Scaling Path:** Vertical VM + Block Volume IOPS (VPU) scaling first; managed PostgreSQL or separate DB node only when tenant load justifies cost (Kubernetes/microservices remain `OUT OF SCOPE` for MVP).

## Deployment acceptance

Carry VPS F003/F006 host separation, private probes and compatible release windows to Oracle Cloud India. Verify shape memory, CPU architecture and image support, encrypted recovery throughput, region availability, quotas and measured costs before approval. BACK F008 custody and restore drills apply regardless of hosting. Shared physical resources remain a correlated risk.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | OCI production hosting plan and bootstrap topology. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · OCI region identifiers | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
