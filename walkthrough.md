# Security Summary

A full-stack security hardening, multi-tenant access control, and role isolation pass was completed across Kestrel CRM covering Firebase security rules, the Express API server, background job routes, AI outbound proxy calls, CSV/form/email/AI sanitization, and admin isolation.

## Issues Resolved

| Area | Issue Identified | Fix Implemented |
| :--- | :--- | :--- |
| **HTTP Headers & CORS** | Missing standard Helmet middleware and explicit Origin allowlisting policy on `/api/*`. | Added `helmet` (preserving iframe rendering with `xFrameOptions: false`) and strict `CORS_ALLOWED_ORIGINS` + same-origin verification returning `403` for untrusted origins. |
| **API Input Schemas** | Manual unvalidated JSON keys on `/api/ai/*`, `/api/email/smtp-send`, and `/api/jobs/enqueue`. | Added strict `.strict()` Zod schemas across all AI routes, SMTP relay, job enqueueing, and admin announcements so unexpected or malformed keys fail fast with `400`. |
| **SSRF & DNS Rebinding** | Custom AI endpoint validation checked host strings syntactically without verifying resolved DNS A/AAAA records. | Added async DNS resolution checks (`validateExternalAiEndpointWithDns`) in `src/lib/aiChatService.ts` and `server.ts` to block loopback, RFC1918 private networks, link-local, and cloud metadata IPs. |
| **Multi-Tenant & Suspension Rules** | Missing active account status check, workspace suspension enforcement, `staffVisibilityMode` server locks, and `inviteCodes` rule gating. | Hardened `firestore.rules` and `src/lib/firestoreApi.ts` with `isCallerStatusActive()`, `isWorkspaceActive()`, strict `company_admin` ownership checks on `inviteCodes`, and field-level protection blocking `company_staff` from altering `staffVisibilityMode`, storage settings, or team records. |
| **XSS & Prompt Injection** | CSV imports, inbound lead forms, custom field values, and nested AI JSON responses lacked deep text sanitization. | Applied `sanitizeExternalText` and `sanitizeAiPayload` across `src/lib/aiChatService.ts`, `src/utils/csvImportSchema.ts`, `src/hooks/useCrmData.ts`, and `server.ts`. |
| **Staff Visibility & Invites** | Staff Visibility toggle, cryptographic invite code lifecycle, and Workspace Suspended lock screen were incomplete in the UI. | Wired `createStaffInvite`/`revokeStaffInvite` (using `crypto.getRandomValues`), `staffVisibilityMode` filtering (`all` vs `assigned`), and workspace suspension screen across `useCrmData.ts`, `SettingsView.tsx`, `AdminConsole.tsx`, and `CrmWorkspace.tsx`. |

## Safeguards Verified

| Control Domain | Verified Enforcement Mechanism |
| :--- | :--- |
| **Zero Secret Exposure** | BYOK AI keys, OAuth tokens, and SMTP passwords remain strictly in session memory/client storage headers (`x-gemini-api-key`, `Authorization`), never persisted to Firestore or `localStorage`, and scrubbed via `redactSecretsForLog`. |
| **Default-Deny Firestore Rules** | `firestore.rules` terminates with `allow read, write: if false;`, isolates tenant subcollections to `companyId`/`ownerId` matching verified tokens, and locks `licenses` and `system_announcements` to `request.auth.token.admin == true`. |
| **Hidden Master Admin Isolation** | `/admin`, `/admin.html`, `/kestrel-ops-9x4m7q`, and `/api/master/*` return strict `404 Not Found` unless the caller holds a verified Firebase ID token with `admin === true` or a valid HMAC-signed HttpOnly session cookie. |
| **Dependency Supply Chain Audit** | `bun audit` reported 13 transitive findings confined to legacy `@firebase/*` compat packages, dev-only `eslint`, and `@google/genai` transitive `ws`, none of which have non-breaking direct patches; all runtime dependencies (`helmet`, `zod`, `express`) are clean. |

## PoC Verification

### 1. Cross-Tenant Isolation & Workspace Suspension Lockout
- **Verified**: Cross-tenant `GET`, `POST`, and `DELETE` requests from User B against User A's workspace (`/api/firestore/workspaces/user_a_uid/contacts`, `/api/firestore/workspaces/user_a_uid/inviteCodes`) return `403 Forbidden`.
- **Verified**: When a workspace is flagged suspended (`isWorkspaceSuspended` / `workspace.suspended == true`), root workspace metadata remains readable for displaying the Workspace Suspended lock screen while all subcollection reads and workspace mutations return `403 Forbidden`.

### 2. Master Admin Cryptographic 404 Gate
- **Verified**: Unauthenticated requests and authenticated customer/staff requests (including spoofed email claims with `admin: false`) to `/admin`, `/admin.html`, `/kestrel-ops-9x4m7q`, `/api/master/status`, and `/api/master/announcements` return `404 Not Found`.
- **Verified**: Only callers with verified Firebase custom claim `admin === true` receive `200`/`201` responses and can publish active notices to `/api/system/announcements`.

### 3. SSRF & DNS-Rebinding Prevention
- **Verified**: `/api/email/smtp-send` and `/api/ai/chat` reject private/loopback/metadata hosts (`169.254.169.254`, `10.0.0.15`, `127.0.0.1`) even when spoofed behind a public-looking hostname via DNS resolution checks (`400` error blocking private IP targets).

### 4. XSS, CSV Formula, & AI Output Sanitization
- **Verified**: `sanitizeExternalText`, `sanitizeAiPayload`, and `validateContactCsvImport` strip `<script>` blocks, inline event handlers (`onerror=`, `onclick=`), and `javascript:` URIs from imported CSV rows, inbound lead submissions, and nested AI structured responses.

### 5. Staff Privilege Escalation & Visibility Enforcement
- **Verified**: `company_staff` requests to `PATCH /api/firestore/workspaces/:id` containing `{ staffVisibilityMode: 'all' }`, `POST .../teamMembers/*`, `POST .../inviteCodes/*`, or `DELETE /api/firestore/workspaces/:id` are rejected with `403 Forbidden`.
- **Verified**: `filterRecordsForStaffVisibility` and `canAccessAssignedRecord` restrict `company_staff` to `ownerId === uid` deals and activities when `staffVisibilityMode === 'assigned'`, while granting `company_admin` full company oversight.
