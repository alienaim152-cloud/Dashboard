# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Strict Owner Isolation & PII Protection**: `/users/{userId}` (containing `email` and workspace state) is strictly readable and writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). Blanket reads and `list` queries on `/users` are denied.
2. **Master Gate Relational Integrity**:
   - An `RP20FileMeta` document (`/users/{userId}/rp20Files/{fileId}`) or `PickingFileMeta` document (`/users/{userId}/pickingFiles/{fileId}`) cannot exist without an existing parent `/users/{userId}` document and matching `ownerId == userId == request.auth.uid`.
   - A `RP20RecordChunk` or `PickingEntryChunk` document cannot exist without its parent file document (`getAfter` verification) belonging to the same verified owner.
3. **Bounded Payloads & Anti-Exhaustion**:
   - Every document ID path parameter (`userId`, `fileId`, `chunkId`) must match `^[a-zA-Z0-9_\-]+$` and `size() <= 128`.
   - Every string enforces explicit `.size()` bounds; every array (`records`, `entries`, `parsedSheets`, `detectedDates`, `categories`, `ganttSelectedCategories`) enforces an explicit `.size() <= MAX` bound.
4. **Temporal & Identity Immutability**:
   - `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update; `ownerId`, `uid`, and `fileId` are immutable after create.

## 2. "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated read or write to `/users/{uid}` -> Denied (`request.auth == null`).
2. Unverified email user (`email_verified == false`) writing `/users/{uid}` -> Denied.
3. Cross-user `get` on `/users/{otherUid}` -> Denied (`uid != otherUid`).
4. Cross-user `list` query on `/users` collection -> Denied (no `list` permission on `/users`).
5. Shadow field injection (`isAdmin: true` or `extraGhostField: 1`) on `/users/{uid}` create or update -> Denied (`hasOnly` check).
6. Identity spoofing (`ownerId: otherUid`) when creating `/users/{uid}/rp20Files/{fileId}` -> Denied (`ownerId == request.auth.uid`).
7. ID poisoning (`fileId` length > 128 or containing `/` / `$`) -> Denied (`isValidId(fileId)`).
8. Oversized chunk array (`records.size() == 500`, exceeding 400 cap) -> Denied.
9. Client-spoofed timestamp (`createdAt` or `updatedAt` != `request.time`) -> Denied.
10. Immutable field tampering (`createdAt` or `fileId` mutated on update) -> Denied.
11. Orphaned chunk write (`/users/{uid}/rp20Files/nonexistent/chunks/chunk-0`) without parent -> Denied (`getAfter` parent check).
12. Query trust bypass (`list` on `rp20Files` without matching `ownerId == request.auth.uid`) -> Denied (`allow list` inspects `resource.data.ownerId`).
