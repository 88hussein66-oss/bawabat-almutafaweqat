# Security Specification — بوابة المتفوقات (Firestore Rules)

## 1. Data Invariants
1. **Default Deny & Verified Identity**: All paths deny access by default; Google sign-in requires `email_verified == true`, while school username+password access requires an anonymous session bound to an active cryptographic `studentClaims` or `adminInvites` (`inviteType: 'code'`) record verified by `claimId`.
2. **No Self-Assigned Admin/Supervisor Roles**: Only the current Primary Admin email configured on `/schools/main_school.primaryAdminEmail` (bootstrapped initially at `88hussein66@gmail.com`) or a user claiming a pending `/adminInvites/{inviteId}` matching their verified Google email or active code claim can obtain an `/admins/{adminId}` session via `/users/{uid}.linkedAdminId`. Primary ownership transfer updates `primaryAdminEmail` atomically and optionally revokes or demotes the previous account.
3. **One-Time Cryptographic Student Linking**: Students cannot list `/studentClaims` or `/students`. Linking a Google account to a student record requires an unlinked student (`linkedUid == ''`), a valid pending `/studentClaims/{claimId}`, and an atomic `writeBatch` marking the claim `'claimed'` (`getAfter` + `existsAfter`).
4. **PII Isolation**: `/admins` (containing Google emails and admin access codes) is never readable by students; students only read `/schoolContacts` (name, role, subjects — zero emails). `/students` (parentPhone, accessCode, linkedEmail) is readable only by admins or the linked student owner (`linkedUid == request.auth.uid` or `myStudentId()`).
5. **Private Messaging Isolation**: `/directMessages` can only be read (`get`/`list`) by the sending/owning student (`studentId == myStudentId()`) or the specifically targeted staff recipient (`recipientAdminId == request.auth.uid || recipientAdminId == myAdminId()`). Messaging is blocked when `student.messagingBlocked == true`.
6. **Master Gate for Chunks**: `/schoolFiles/{fileId}/chunks/{chunkId}` and `/scheduleImages/{imageId}/chunks/{chunkId}` always verify parent scope against `/schoolFiles/$(fileId)` and `/scheduleImages/$(imageId)` via `get()`.
7. **Temporal & Structural Integrity**: Every document enforces exact keys (`hasAll` + `hasOnly`), type & `.size()` limits on every string/array, valid ID regex (`^[a-zA-Z0-9_\-]+$`), immutable `createdAt` / `createdByUid`, and server timestamp checks (`request.time`).

## 2. The "Dirty Dozen" Payloads
1. **Self-Admin Escalation**: Student writes `/admins/{studentUid}` with `{ isPrimary: true, roleLevel: 'primary', active: true }` without an invite. -> **PERMISSION_DENIED**
2. **Email Spoofing (`email_verified: false`)**: Attacker obtains token with `email: '88hussein66@gmail.com'`, `email_verified: false` and tries reading `/students`. -> **PERMISSION_DENIED**
3. **Shadow Field Injection**: Student updates `/notices/{id}` with `{ isRead: true, priority: 'normal', updatedAt: now, hacked: true }`. -> **PERMISSION_DENIED**
4. **Blanket Student List Scraping**: Signed-in student executes `collection(db, 'students')` without `where('linkedUid', '==', uid)`. -> **PERMISSION_DENIED**
5. **Admin PII Leak to Student**: Student attempts `getDocs(collection(db, 'admins'))` to harvest staff emails. -> **PERMISSION_DENIED**
6. **Student Claims Scraping**: Student attempts `getDocs(collection(db, 'studentClaims'))` or `getDocs(collection(db, 'adminInvites'))`. -> **PERMISSION_DENIED**
7. **Cross-Student Grade Forgery**: Student creates `/grades/{id}` targeting their own `studentId` with `score: 100`. -> **PERMISSION_DENIED**
8. **Double-Claim Replay Attack**: Second Google account attempts to claim an already `'claimed'` `/studentClaims/{claimId}` or update a student where `linkedUid != ''`. -> **PERMISSION_DENIED**
9. **Non-Atomic Invite Claim**: Invited teacher sets `/adminInvites/{inviteId}.status = 'claimed'` without creating `/admins/{uid}` in the same batch. -> **PERMISSION_DENIED**
10. **Cross-Supervisor Direct Message Snooping**: Supervisor A queries `/directMessages` where `recipientAdminId == supervisorB_uid`. -> **PERMISSION_DENIED**
11. **Oversized ID / Resource Poisoning**: Client attempts to create `/students/{1500_char_id}` or injects a 500KB string into `fullName` or `subject`. -> **PERMISSION_DENIED**
12. **Client-Forged Timestamp / Blocked Messaging**: Blocked student (`messagingBlocked: true`) sends `/directMessages/{id}` or sets `createdAt` to a past timestamp instead of `request.time`. -> **PERMISSION_DENIED**
