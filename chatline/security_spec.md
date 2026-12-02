# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}` and are readable/writable only by `request.auth.uid == userId`. `/publicProfiles/{userId}` contains zero PII.
2. **Membership Authority (Master Gate)**: All chat reads, message writes, typing writes, and member lookups require verified membership in `/chats/{chatId}/members/{request.auth.uid}` (or atomic creation via `existsAfter` / `getAfter` when creating a new chat).
3. **Identity Integrity**: Users cannot spoof `uid`, `senderId`, or `createdBy`. All author/owner fields must equal `request.auth.uid`.
4. **Temporal Integrity**: `createdAt`, `updatedAt`, `lastMessageAt`, `lastSeen`, and `joinedAt` must equal `request.time` on write, and `createdAt` / `joinedAt` are immutable after creation.
5. **Bounded Arrays & String Limits**: `memberUids` and `readBy` arrays are strictly capped at `<= 20` string elements. Every string field enforces strict `.size()` bounds.
6. **Zero-Trust Queries**: Every `allow list` block evaluates `resource.data` or path ownership (`request.auth.uid == userId`) directly without `get()`/`exists()`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/publicProfiles/u1` with `auth == null`.
2. **Cross-User PII Read**: User `u2` attempts `get` on `/users/u1`.
3. **Ghost Shadow Field on PublicProfile**: User `u1` creates `/publicProfiles/u1` with extra field `isAdmin: true`.
4. **Sender Spoofing in Message**: User `u2` creates `/chats/c1/messages/m1` with `senderId: "u1"`.
5. **Non-Member Message Injection**: User `u3` (not in `/chats/c1/members`) attempts to create a message in `/chats/c1/messages/m2`.
6. **Fake Client Timestamp**: User `u1` creates a message with `createdAt: Timestamp(2020-01-01)`.
7. **Oversized ID Poisoning**: User `u1` attempts to create `/chats/<200-char-invalid-id!>` with invalid characters.
8. **Unbounded Array Overflow**: User `u1` attempts to create a chat with `memberUids` containing 25 entries.
9. **Immutable Field Mutation**: User `u1` attempts to update `senderId` or `createdAt` on an existing message.
10. **Other User's Message Deletion/Edit**: User `u2` attempts to mark User `u1`'s message `deleted: true` or edit `text`.
11. **Unverified Email Write**: User with `email_verified: false` attempts to write to `/publicProfiles/u1`.
12. **Blanket List Scraping**: User `u2` attempts `list` on `/chats/c1/messages` without filtering `memberUids` containing `u2`.
