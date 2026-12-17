# Our Trips — Firestore Security Specification

## 1. Data Invariants
1. **Strict Two-Member Couple Access**: Only the verified owner (`viajacontumochilablog@gmail.com`) and the single verified partner whose email was explicitly saved in `/households/our_trips.partnerEmail` (and claimed as `partnerUid`) may read or write household data.
2. **Master Gate**: Every subcollection under `/households/{householdId}` validates membership against the parent `/households/{householdId}` document and binds `householdId` to `resource.data.householdId`.
3. **Referential Integrity**: Every activity, booking, expense, and task must reference a trip existing in the same household (`existsAfter`). A saved place may either have `trip_id == null` (Explore wishlist) or reference an existing trip in the same household.
4. **PII Isolation**: User email addresses are never stored on shared `members` display cards; they live exclusively inside `/users/{userId}` (strictly self-owned) and `/households/{householdId}` (readable only by the owner, the claimed partner, or the currently invited email).
5. **Temporal & Identity Integrity**: All writes require `email_verified == true`. `createdAt` and `updatedAt` are strictly validated against `request.time`. `createdAt`, `createdBy`, `householdId`, and `is_demo` are immutable after creation.
6. **Terminal State Locking**: Once a booking reaches `status == 'cancelada'`, only the household owner can update or reopen it.
7. **Atomic Partner Claim**: Claiming `partnerUid` on `/households/our_trips` must happen atomically with creating `/households/our_trips/members/{uid}` (`existsAfter`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read** of `/households/our_trips/trips/t1` -> `PERMISSION_DENIED`.
2. **Unverified email spoof**: `email: 'viajacontumochilablog@gmail.com', email_verified: false` creating `/households/our_trips` -> `PERMISSION_DENIED`.
3. **Third-user hijacking partner slot**: Stranger `evil@example.com` attempting to update `partnerUid` on `/households/our_trips` when `partnerEmail` is `partner@example.com` -> `PERMISSION_DENIED`.
4. **Partner overwriting `partnerEmail` or `ownerUid`**: Partner trying to change `partnerEmail` to someone else -> `PERMISSION_DENIED`.
5. **Cross-user PII read**: Partner or stranger calling `get` on `/users/{ownerUid}` -> `PERMISSION_DENIED`.
6. **Blanket list scraping**: Stranger running `list` on `/households/our_trips/trips` -> `PERMISSION_DENIED`.
7. **Shadow/ghost field injection**: Owner creating a trip with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
8. **Orphaned activity write**: Creating an activity with `trip_id: 'nonexistent-trip'` -> `PERMISSION_DENIED`.
9. **ID poisoning**: Creating a trip with an ID containing spaces or > 128 chars -> `PERMISSION_DENIED`.
10. **Client-forged timestamp**: Creating a trip with `createdAt` set to a past client date instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
11. **Immutable field mutation**: Updating a trip's `createdBy` or `householdId` -> `PERMISSION_DENIED`.
12. **Terminal booking mutation by partner**: Partner updating a booking whose existing `status` is `'cancelada'` -> `PERMISSION_DENIED`.
