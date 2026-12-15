# Security Specification — Rapor PBD (Multi-Device Shared Portal)

## 1. Data Invariants & Relationship Mapping
- **Central Shared Source of Truth**: `/schools/{schoolId}` managed by verified Koordinator Admin (`mimpioriza@gmail.com` or `/admins/{uid}`).
- **Cryptographic Cross-Device School Access**:
  - Admin stores a non-enumerable point-lookup document at `/school_credentials/{credHash}` where `credHash = sha256(username.toLowerCase() + ':' + password)`. `allow list: if false;` prevents enumeration.
  - A verified user on any device who enters a school's `username` + `password` computes `credHash`, retrieves `/school_credentials/{credHash}` to discover `schoolId`, and registers `/schools/{schoolId}/members/{request.auth.uid}`.
  - Firestore rules verify server-side during member creation/update that `get(/school_credentials/$(incoming().credHash)).data.schoolId == schoolId` AND `get(/schools/$(schoolId)).data.credHash == incoming().credHash`.
- **Master Gate & Instant Revocation**:
  - Every shared subcollection (`/schools/{schoolId}/rkt/{rktId}`, `/schools/{schoolId}/arkas/{arkasId}`) validates via `isSchoolMember(schoolId)` that `/schools/{schoolId}/members/{request.auth.uid}` exists AND its `credHash` still matches `/schools/{schoolId}.data.credHash`.
  - Rotating a school's password updates `credHash` on `/schools/{schoolId}`, instantaneously revoking access for stale member sessions.
- **PII & Secret Isolation (Split Collection)**:
  - Plaintext school passwords for Admin reference live exclusively in `/schools/{schoolId}/admin_meta/credentials` (`allow read, write: if isAdmin()`).
  - School members cannot list `/schools`, cannot read other schools, and cannot read `/admin_meta`.
- **Tiered Identity Updates**:
  - Tier 1 (`isAdmin()`): Full management of schools, credentials, and all subcollections.
  - Tier 2 (`isSchoolMember(schoolId)`): Can update only identity metadata and `raporScores` on their unlocked school (`affectedKeys().hasOnly(...)`), and CRUD `rkt`/`arkas` inside their unlocked school.
- **School Self-Registration & Admin Approval (`/registration_requests/{applicantUid}`)**:
  - Keyed by the applicant's verified Firebase Auth UID (`request.auth.uid == applicantUid`) so PII (`email`, `namaOperator`) is strictly readable only by the applicant themselves or `isAdmin()` (`allow list: if isAdmin()`).
  - On `create`, rules enforce `incoming().uid == request.auth.uid`, `incoming().email == request.auth.token.email` (zero email spoofing), `incoming().status == 'pending'`, and empty `approvedSchoolId`/`approvedUsername`/`adminNote` (zero self-approval).
  - On `update`, `status == 'approved'` is a **terminal state** for the applicant. Only `isAdmin()` can transition to `approved` (atomically verified with `existsAfter(/schools/$(incoming().approvedSchoolId))`) or `rejected`. An applicant may only resubmit a `rejected` request back to `pending` with strict `affectedKeys().hasOnly(...)`.
- **Legacy Migration**: `/portals/{portalId}` remains strictly owner-scoped so existing data can migrate once into `/schools/{schoolId}` without loss.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write on `/schools/{id}`, `/school_credentials/{hash}`, or `/registration_requests/{uid}`** -> `PERMISSION_DENIED`.
2. **Credential enumeration (`list` on `/school_credentials`) or request scraping (`list` on `/registration_requests` by non-admin)** -> `PERMISSION_DENIED`.
3. **Cross-school listing (`list` on `/schools` by non-admin) or cross-applicant PII read (`get` on `/registration_requests/{otherUid}`)** -> `PERMISSION_DENIED`.
4. **Password theft (`get` on `/schools/{id}/admin_meta/credentials` by school member)** -> `PERMISSION_DENIED`.
5. **Forged membership (`create` `/schools/{id}/members/{uid}` with wrong/fake `credHash`)** -> `PERMISSION_DENIED` (server-side cross-check against `/school_credentials` and `/schools/{id}.credHash` fails).
6. **Self-approval or email spoofing on `/registration_requests/{uid}`** (`status: 'approved'` on create, mismatched `email != request.auth.token.email`, or applicant attempting to update `status` to `'approved'`) -> `PERMISSION_DENIED`.
7. **Terminal state bypass on `/registration_requests/{uid}`** (applicant attempting to modify an already `'approved'` request) -> `PERMISSION_DENIED`.
8. **Tier-2 privilege escalation** (school member attempting to modify `credHash` or `username` on `/schools/{id}`) -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(...)`).
9. **Shadow field injection on create/update** (`{ ...validRkt, approvedBy: 'admin' }` or `{ ...validRequest, isAdmin: true }`) -> `PERMISSION_DENIED` (`hasOnly` rejection).
10. **Immutable field tampering** (changing `schoolId`, `uid`, `email`, or `createdAt` on update) -> `PERMISSION_DENIED`.
11. **Client timestamp forgery & ID poisoning** (`createdAt`/`updatedAt != request.time`, `schoolId` > 128 chars, or `credHash` not 64-char hex) -> `PERMISSION_DENIED`.
12. **Value poisoning on ARKAS** (`kodeArkas: 'INVALID'`, negative `hargaSatuan`, or `jumlah < 1`) -> `PERMISSION_DENIED`.
