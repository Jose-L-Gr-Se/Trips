/**
 * Reference security rule assertions for the "Dirty Dozen" adversarial payloads.
 * Run against the Firebase Firestore Emulator with @firebase/rules-unit-testing
 * whenever validating changes locally.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: 'anon' | 'unverifiedOwner' | 'stranger' | 'partner' | 'owner';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read of trip',
    actor: 'anon',
    operation: 'get',
    path: 'households/our_trips/trips/trip-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified owner email spoof',
    actor: 'unverifiedOwner',
    operation: 'create',
    path: 'households/our_trips',
    payload: { name: 'Our Trips' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Stranger hijacking partner slot',
    actor: 'stranger',
    operation: 'update',
    path: 'households/our_trips',
    payload: { partnerUid: 'stranger-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Partner modifying partnerEmail or ownerUid',
    actor: 'partner',
    operation: 'update',
    path: 'households/our_trips',
    payload: { partnerEmail: 'other@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-user PII read on /users/{ownerUid}',
    actor: 'partner',
    operation: 'get',
    path: 'users/owner-uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Stranger list query on trips',
    actor: 'stranger',
    operation: 'list',
    path: 'households/our_trips/trips',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow ghost field injection on trip create',
    actor: 'owner',
    operation: 'create',
    path: 'households/our_trips/trips/trip-ghost',
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Orphaned activity referencing missing trip',
    actor: 'owner',
    operation: 'create',
    path: 'households/our_trips/activities/act-orphan',
    payload: { trip_id: 'does-not-exist' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Document ID poisoning exceeding 128 chars',
    actor: 'owner',
    operation: 'create',
    path: `households/our_trips/trips/${'a'.repeat(140)}`,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-forged createdAt timestamp',
    actor: 'owner',
    operation: 'create',
    path: 'households/our_trips/trips/trip-time',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable createdBy mutation on trip update',
    actor: 'partner',
    operation: 'update',
    path: 'households/our_trips/trips/trip-1',
    payload: { createdBy: 'partner-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Partner mutating cancelled terminal booking',
    actor: 'partner',
    operation: 'update',
    path: 'households/our_trips/bookings/book-cancelled',
    payload: { status: 'confirmada' },
    expected: 'PERMISSION_DENIED',
  },
];
