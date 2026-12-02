/**
 * Security Rules Specification Verification Matrix ("Dirty Dozen" Payloads)
 * Maps each adversarial payload from security_spec.md to its rule enforcement gate.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read',
    operation: 'get',
    path: '/publicProfiles/u1',
    auth: null,
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'isSignedIn() on /publicProfiles/{userId} allow get',
  },
  {
    id: 2,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/u1',
    auth: { uid: 'u2', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) on /users/{userId} allow get',
  },
  {
    id: 3,
    name: 'Ghost Shadow Field on PublicProfile',
    operation: 'create',
    path: '/publicProfiles/u1',
    auth: { uid: 'u1', email_verified: true },
    payload: { uid: 'u1', displayName: 'A', handle: 'a1', isAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'data.keys().hasOnly([...]) in isValidPublicProfile()',
  },
  {
    id: 4,
    name: 'Sender Spoofing in Message',
    operation: 'create',
    path: '/chats/c1/messages/m1',
    auth: { uid: 'u2', email_verified: true },
    payload: { id: 'm1', chatId: 'c1', senderId: 'u1', text: 'spoof' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().senderId == request.auth.uid on messages allow create',
  },
  {
    id: 5,
    name: 'Non-Member Message Injection',
    operation: 'create',
    path: '/chats/c1/messages/m2',
    auth: { uid: 'u3', email_verified: true },
    payload: { id: 'm2', chatId: 'c1', senderId: 'u3', memberUids: ['u1', 'u3'] },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'isChatMember(chatId) Master Gate checking /chats/c1/members/u3',
  },
  {
    id: 6,
    name: 'Fake Client Timestamp',
    operation: 'create',
    path: '/chats/c1/messages/m3',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'm3', chatId: 'c1', senderId: 'u1', createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 7,
    name: 'Oversized ID Poisoning',
    operation: 'create',
    path: `/chats/${'x'.repeat(200)}!`,
    auth: { uid: 'u1', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(chatId) regex and size <= 128 guard',
  },
  {
    id: 8,
    name: 'Unbounded Array Overflow',
    operation: 'create',
    path: '/chats/c2',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'c2', memberUids: Array.from({ length: 25 }, (_, i) => `u${i}`) },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'isValidBoundedUidList(data.memberUids, 20)',
  },
  {
    id: 9,
    name: 'Immutable Field Mutation',
    operation: 'update',
    path: '/chats/c1/messages/m1',
    auth: { uid: 'u1', email_verified: true },
    payload: { senderId: 'u2', text: 'edited' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().senderId == existing().senderId & affectedKeys().hasOnly()',
  },
  {
    id: 10,
    name: 'Other User Message Deletion/Edit',
    operation: 'update',
    path: '/chats/c1/messages/m1',
    auth: { uid: 'u2', email_verified: true },
    payload: { deleted: true, text: '', mediaData: '' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'existing().senderId == request.auth.uid on edit/delete branches',
  },
  {
    id: 11,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/publicProfiles/u1',
    auth: { uid: 'u1', email_verified: false },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'isVerified() checking request.auth.token.email_verified == true',
  },
  {
    id: 12,
    name: 'Blanket List Scraping',
    operation: 'list',
    path: '/chats/c1/messages',
    auth: { uid: 'u2', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedBy: 'request.auth.uid in resource.data.memberUids on allow list',
  },
];
