# API Error Model

| Field | Value |
| :--- | :--- |
| **Document ID** | `API-01` |
| **Title** | API Error Model |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | G — API |

## 1. Purpose
Defines the standardized machine-readable error contract for `/api/v1` endpoints, preventing cross-tenant resource enumeration and sensitive data leakage.

## 2. Standard Error Envelope (`PROPOSED`)
```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "The requested resource was not found.",
    "correlationId": "req_01J...",
    "details": []
  }
}
```

## 3. Canonical Error Codes
| Code | HTTP | Usage & Enumeration-Safety Rule |
| :--- | :--- | :--- |
| `INVALID_INPUT` / `VALIDATION_ERROR` | `400` | Except AUTH API-005 credential/context denials, schema/DTO validation failures (sanitized field list). |
| `AUTHENTICATION_REQUIRED` | `401` | Missing, expired, wrong-audience or revoked session. |
| `INVALID_CREDENTIALS` | `401` | Uniform message and constant-work timing for unknown gym, unknown user, wrong password, cross-gym credentials, missing or invalid discoveryContext (null, empty, malformed, wrong binding, expired, used or replayed), invalid API-005 fields, or disabled account pre-auth. |
| `TEMP_PASSWORD_CHANGE_REQUIRED` | `403` | Member authenticated with temporary password; blocks non-reset routes. |
| `PERMISSION_DENIED` | `403` | Authenticated actor lacks RBAC permission. |
| `SUBSCRIPTION_EXPIRED` | `403` | Tenant SaaS expired; blocks restricted Owner/Staff operations. |
| `TENANT_SUSPENDED` / `TENANT_LOCKED` | `403` | Administrative restriction active (`REQ-016`). |
| `RESOURCE_NOT_FOUND` | `404` | **Used for both non-existent IDs and cross-tenant IDs** (no cross-tenant leakage). |
| `CONFLICT` / `DUPLICATE_OPERATION` | `409` | Overlapping membership, authorized gym-code collision (public signup gets a uniform receipt), overpayment, or idempotency conflict. |
| `RATE_LIMITED` | `429` | Auth or API rate limit exceeded (`Retry-After` header). |
| `PROVIDER_ERROR` | `502` | Upstream gateway/messaging failure (never exposes raw provider secrets). |
| `INTERNAL_ERROR` | `500` | Generic message; stack trace logged via Pino with `correlationId` only. |

## Decision and challenge errors

Use 401 for invalid or replayed proof, 403 POLICY_NOT_ENABLED for gated operations, 403 TEMP_PASSWORD_CHANGE_REQUIRED outside the exchange and 409 for conflicting versions or effect keys. Uniform recovery receipts never disclose existence. No secrets or raw evidence in errors.

Use 426 UPGRADE_REQUIRED for unsupported Android builds. 503 SERVICE_UNAVAILABLE covers maintenance and unavailable authority. Private API-054 has empty status-only responses.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Machine-readable API error model and anti-leakage rules. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Challenge errors | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-003`) · Uniform pre-auth error semantics for discovery/login | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A003, K03 · uniform identity errors | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
