import {
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  CURATED_COVERS,
  TRAVEL_INTEREST_OPTIONS,
  type Activity,
  type ActivityCategory,
  type Booking,
  type BookingCategory,
  type BookingStatus,
  type DietaryTag,
  type Expense,
  type ExpenseCategory,
  type HouseholdInfo,
  type Place,
  type PlaceCategory,
  type Preferences,
  type TaskItem,
  type TravelPace,
  type Trip,
  type UserProfile,
} from '../types';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isPermissionDeniedError,
  tsToIso,
} from './firebase';
import { safeExternalUrl } from './utils';

export const HOUSEHOLD_ID = 'our_trips';
export const PRIMARY_OWNER_EMAIL = 'viajacontumochilablog@gmail.com';

const ALLOWED_ACTIVITY_CATS = new Set<ActivityCategory>([
  'turismo',
  'restaurantes',
  'transporte',
  'alojamiento',
  'actividades',
  'descanso',
]);

const ALLOWED_BOOKING_CATS = new Set<BookingCategory>([
  'hotel',
  'restaurante',
  'vuelo',
  'tren',
  'entrada',
  'actividad',
  'otro_transporte',
]);

const ALLOWED_BOOKING_STATUSES = new Set<BookingStatus>([
  'pendiente',
  'confirmada',
  'cancelada',
]);

const ALLOWED_PLACE_CATS = new Set<PlaceCategory>([
  'restaurante',
  'cafeteria',
  'monumento',
  'mirador',
  'museo',
  'tienda',
  'otro',
]);

const ALLOWED_DIETARY = new Set<DietaryTag>([
  'vegano',
  'vegetariano',
  'sin_gluten',
  'sin_lactosa',
  'local',
  'especialidad',
]);

const ALLOWED_EXPENSE_CATS = new Set<ExpenseCategory>([
  'alojamiento',
  'transporte',
  'comida',
  'actividades',
  'entradas',
  'otros',
]);

const ALLOWED_PACES = new Set<TravelPace>(['relajado', 'equilibrado', 'intenso']);
const ALLOWED_INTERESTS = new Set<string>(TRAVEL_INTEREST_OPTIONS);
const ISO_DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const TIME_HHMM_RE = /^[0-9]{2}:[0-9]{2}$/;
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback = min): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  return Math.round(clampNum(val, min, max, fallback));
}

function clampNullableCoord(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  return n;
}

function normalizeUrlField(raw: unknown, fieldLabel = 'El enlace'): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/')) {
    if (trimmed.length > 500) {
      throw new Error(`${fieldLabel} es demasiado largo (máximo 500 caracteres).`);
    }
    return trimmed;
  }
  const safe = safeExternalUrl(trimmed);
  if (!safe || (!safe.startsWith('http://') && !safe.startsWith('https://'))) {
    throw new Error(`${fieldLabel} no es válido. Usa una dirección web que empiece por https://.`);
  }
  if (safe.length > 500) {
    throw new Error(`${fieldLabel} es demasiado largo (máximo 500 caracteres).`);
  }
  return safe;
}

function normalizeIsoDate(raw: unknown, required: boolean, fallback = ''): string {
  const s = String(raw ?? '').trim().slice(0, 10);
  if (!s) {
    if (required) return fallback || new Date().toISOString().slice(0, 10);
    return '';
  }
  if (!ISO_DATE_RE.test(s)) {
    if (required) throw new Error('Introduce una fecha válida.');
    return '';
  }
  return s;
}

function normalizeTime(raw: unknown, required: boolean, fallback = '09:00'): string {
  const s = String(raw ?? '').trim().slice(0, 5);
  if (!s) return required ? fallback : '';
  if (!TIME_HHMM_RE.test(s)) return required ? fallback : '';
  return s;
}

function normalizeDietary(list: unknown): DietaryTag[] {
  if (!Array.isArray(list)) return [];
  const unique = new Set<DietaryTag>();
  for (const item of list) {
    if (ALLOWED_DIETARY.has(item as DietaryTag)) {
      unique.add(item as DietaryTag);
    }
  }
  return Array.from(unique).slice(0, 12);
}

function normalizeInterests(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const unique = new Set<string>();
  for (const item of list) {
    if (typeof item === 'string' && ALLOWED_INTERESTS.has(item)) {
      unique.add(item);
    }
  }
  return Array.from(unique).slice(0, 20);
}

function defaultDisplayName(firebaseUser: FirebaseUser): string {
  const fromProfile = clampStr(firebaseUser.displayName, 80);
  if (fromProfile.length >= 1) return fromProfile;
  const emailPrefix = clampStr((firebaseUser.email || '').split('@')[0], 80);
  return emailPrefix || 'Viajero';
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Tu sesión ha expirado. Vuelve a iniciar sesión con Google.');
  }
  return uid;
}

function householdPath(subpath?: string): string {
  return subpath ? `households/${HOUSEHOLD_ID}/${subpath}` : `households/${HOUSEHOLD_ID}`;
}

function defaultPreferences(): Preferences {
  return {
    household_id: HOUSEHOLD_ID,
    dietary_preferences: [],
    default_budget: 1800,
    travel_interests: [],
    travel_pace: 'equilibrado',
    accommodation_preferences: '',
    transport_preferences: '',
    updated_at: new Date().toISOString(),
  };
}

function mapHousehold(id: string, data: DocumentData): HouseholdInfo {
  return {
    id,
    name: String(data.name || 'Our Trips'),
    ownerUid: String(data.ownerUid || ''),
    ownerEmail: String(data.ownerEmail || PRIMARY_OWNER_EMAIL),
    partnerUid: data.partnerUid ? String(data.partnerUid) : null,
    partnerEmail: data.partnerEmail ? String(data.partnerEmail) : null,
  };
}

function mapMember(id: string, data: DocumentData): UserProfile {
  return {
    id,
    household_id: String(data.householdId || HOUSEHOLD_ID),
    name: String(data.name || 'Viajero'),
    role: data.role === 'owner' ? 'owner' : 'partner',
    created_at: tsToIso(data.createdAt),
  };
}

function mapPreferences(data: DocumentData): Preferences {
  return {
    household_id: String(data.householdId || HOUSEHOLD_ID),
    dietary_preferences: normalizeDietary(data.dietary_preferences),
    default_budget: clampNum(data.default_budget, 0, 1000000, 1800),
    travel_interests: normalizeInterests(data.travel_interests),
    travel_pace: ALLOWED_PACES.has(data.travel_pace) ? data.travel_pace : 'equilibrado',
    accommodation_preferences: String(data.accommodation_preferences || ''),
    transport_preferences: String(data.transport_preferences || ''),
    updated_at: tsToIso(data.updatedAt),
  };
}

function mapTrip(id: string, data: DocumentData): Trip {
  return {
    id,
    household_id: String(data.householdId || HOUSEHOLD_ID),
    name: String(data.name || ''),
    destination: String(data.destination || ''),
    start_date: String(data.start_date || ''),
    end_date: String(data.end_date || ''),
    travelers_count: clampInt(data.travelers_count, 1, 20, 2),
    budget: clampNum(data.budget, 0, 1000000, 0),
    accommodation_name: String(data.accommodation_name || ''),
    accommodation_address: String(data.accommodation_address || ''),
    accommodation_lat: clampNullableCoord(data.accommodation_lat, -90, 90),
    accommodation_lng: clampNullableCoord(data.accommodation_lng, -180, 180),
    transport_mode: String(data.transport_mode || ''),
    description: String(data.description || ''),
    notes: String(data.notes || ''),
    cover_image: String(data.cover_image || ''),
    is_demo: Boolean(data.is_demo),
    created_at: tsToIso(data.createdAt),
    updated_at: tsToIso(data.updatedAt),
  };
}

function mapActivity(id: string, data: DocumentData): Activity {
  return {
    id,
    trip_id: String(data.trip_id || ''),
    household_id: String(data.householdId || HOUSEHOLD_ID),
    title: String(data.title || ''),
    description: String(data.description || ''),
    date: String(data.date || ''),
    start_time: String(data.start_time || '09:00'),
    duration_minutes: clampInt(data.duration_minutes, 5, 1440, 60),
    address: String(data.address || ''),
    lat: clampNullableCoord(data.lat, -90, 90),
    lng: clampNullableCoord(data.lng, -180, 180),
    price: clampNum(data.price, 0, 100000, 0),
    category: ALLOWED_ACTIVITY_CATS.has(data.category) ? data.category : 'turismo',
    external_url: String(data.external_url || ''),
    notes: String(data.notes || ''),
    completed: Boolean(data.completed),
    created_at: tsToIso(data.createdAt),
  };
}

function mapBooking(id: string, data: DocumentData): Booking {
  return {
    id,
    trip_id: String(data.trip_id || ''),
    household_id: String(data.householdId || HOUSEHOLD_ID),
    name: String(data.name || ''),
    provider: String(data.provider || ''),
    category: ALLOWED_BOOKING_CATS.has(data.category) ? data.category : 'hotel',
    date: String(data.date || ''),
    time: String(data.time || ''),
    address: String(data.address || ''),
    price: clampNum(data.price, 0, 500000, 0),
    booking_code: String(data.booking_code || ''),
    external_url: String(data.external_url || ''),
    notes: String(data.notes || ''),
    status: ALLOWED_BOOKING_STATUSES.has(data.status) ? data.status : 'pendiente',
    attachment_url: String(data.attachment_url || ''),
    attachment_name: String(data.attachment_name || ''),
    created_at: tsToIso(data.createdAt),
  };
}

function mapPlace(id: string, data: DocumentData): Place {
  return {
    id,
    trip_id: data.trip_id ? String(data.trip_id) : null,
    household_id: String(data.householdId || HOUSEHOLD_ID),
    name: String(data.name || ''),
    photo_url: String(data.photo_url || ''),
    address: String(data.address || ''),
    lat: clampNullableCoord(data.lat, -90, 90),
    lng: clampNullableCoord(data.lng, -180, 180),
    category: ALLOWED_PLACE_CATS.has(data.category) ? data.category : 'restaurante',
    approx_price: clampNum(data.approx_price, 0, 100000, 0),
    rating: clampNum(data.rating, 0, 5, 4.5),
    opening_hours: String(data.opening_hours || ''),
    cuisine_type: String(data.cuisine_type || ''),
    dietary_tags: normalizeDietary(data.dietary_tags),
    website_url: String(data.website_url || ''),
    booking_url: String(data.booking_url || ''),
    notes: String(data.notes || ''),
    is_demo: Boolean(data.is_demo),
    created_at: tsToIso(data.createdAt),
  };
}

function mapExpense(id: string, data: DocumentData): Expense {
  return {
    id,
    trip_id: String(data.trip_id || ''),
    household_id: String(data.householdId || HOUSEHOLD_ID),
    title: String(data.title || ''),
    category: ALLOWED_EXPENSE_CATS.has(data.category) ? data.category : 'otros',
    planned_amount: clampNum(data.planned_amount, 0, 500000, 0),
    actual_amount: clampNum(data.actual_amount, 0, 500000, 0),
    paid: Boolean(data.paid),
    date: String(data.date || ''),
    notes: String(data.notes || ''),
    created_at: tsToIso(data.createdAt),
  };
}

function mapTask(id: string, data: DocumentData): TaskItem {
  return {
    id,
    trip_id: String(data.trip_id || ''),
    household_id: String(data.householdId || HOUSEHOLD_ID),
    title: String(data.title || ''),
    due_date: String(data.due_date || ''),
    completed: Boolean(data.completed),
    category: String(data.category || ''),
    created_at: tsToIso(data.createdAt),
  };
}

export type HouseholdAccessResult =
  | {
      status: 'authorized';
      household: HouseholdInfo;
      isOwner: boolean;
      displayName: string;
    }
  | {
      status: 'unauthorized';
      email: string;
      reason: 'unverified' | 'not_invited' | 'slot_taken';
    };

export interface WorkspaceCollections {
  household: HouseholdInfo;
  members: UserProfile[];
  preferences: Preferences;
  trips: Trip[];
  activities: Activity[];
  bookings: Booking[];
  places: Place[];
  expenses: Expense[];
  tasks: TaskItem[];
}

function addDaysIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const dataService = {
  async signInWithGoogle(): Promise<FirebaseUser> {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  },

  async logout(): Promise<void> {
    await signOut(auth);
  },

  /**
   * Verify couple membership or atomically bootstrap/claim the single household.
   * Only the primary owner email can bootstrap; only the owner-invited partner email can claim.
   */
  async ensureHouseholdAccess(firebaseUser: FirebaseUser): Promise<HouseholdAccessResult> {
    const uid = firebaseUser.uid;
    const email = (firebaseUser.email || '').trim().toLowerCase();
    if (!email || !firebaseUser.emailVerified) {
      return { status: 'unauthorized', email, reason: 'unverified' };
    }

    const isPrimaryOwner = email === PRIMARY_OWNER_EMAIL;
    const hhRef = doc(db, 'households', HOUSEHOLD_ID);
    const hhPath = householdPath();

    let hhSnap;
    try {
      hhSnap = await getDoc(hhRef);
    } catch (error) {
      if (isPermissionDeniedError(error) && !isPrimaryOwner) {
        return { status: 'unauthorized', email, reason: 'not_invited' };
      }
      handleFirestoreError(error, OperationType.GET, hhPath);
    }

    const userRef = doc(db, 'users', uid);
    const fallbackName = defaultDisplayName(firebaseUser);

    // Case 1: First-ever sign-in by primary owner -> atomic bootstrap
    if (!hhSnap.exists()) {
      if (!isPrimaryOwner) {
        return { status: 'unauthorized', email, reason: 'not_invited' };
      }

      let userExists = false;
      try {
        const uSnap = await getDoc(userRef);
        userExists = uSnap.exists();
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }

      const memberRef = doc(db, householdPath('members'), uid);
      const prefRef = doc(db, householdPath('preferences'), 'shared');

      try {
        const batch = writeBatch(db);
        batch.set(hhRef, {
          name: 'Our Trips',
          ownerUid: uid,
          ownerEmail: PRIMARY_OWNER_EMAIL,
          partnerUid: null,
          partnerEmail: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(memberRef, {
          uid,
          householdId: HOUSEHOLD_ID,
          name: fallbackName,
          role: 'owner',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(prefRef, {
          householdId: HOUSEHOLD_ID,
          dietary_preferences: [],
          default_budget: 1800,
          travel_interests: [],
          travel_pace: 'equilibrado',
          accommodation_preferences: '',
          transport_preferences: '',
          updatedAt: serverTimestamp(),
        });
        if (!userExists) {
          batch.set(userRef, {
            uid,
            email,
            name: fallbackName,
            householdId: HOUSEHOLD_ID,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, hhPath);
      }

      return {
        status: 'authorized',
        household: {
          id: HOUSEHOLD_ID,
          name: 'Our Trips',
          ownerUid: uid,
          ownerEmail: PRIMARY_OWNER_EMAIL,
          partnerUid: null,
          partnerEmail: null,
        },
        isOwner: true,
        displayName: fallbackName,
      };
    }

    const household = mapHousehold(hhSnap.id, hhSnap.data());

    // Case 2: Already active owner or partner
    if (household.ownerUid === uid || household.partnerUid === uid) {
      let resolvedName = fallbackName;
      try {
        const uSnap = await getDoc(userRef);
        if (uSnap.exists()) {
          resolvedName = clampStr(uSnap.data().name, 80) || fallbackName;
        } else {
          await setDoc(userRef, {
            uid,
            email,
            name: fallbackName,
            householdId: HOUSEHOLD_ID,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      }

      return {
        status: 'authorized',
        household,
        isOwner: household.ownerUid === uid,
        displayName: resolvedName,
      };
    }

    // Case 3: Invited partner atomically claiming the empty partner slot
    if (household.partnerEmail && household.partnerEmail.toLowerCase() === email) {
      if (household.partnerUid !== null) {
        return { status: 'unauthorized', email, reason: 'slot_taken' };
      }

      let userExists = false;
      let resolvedName = fallbackName;
      try {
        const uSnap = await getDoc(userRef);
        if (uSnap.exists()) {
          userExists = true;
          resolvedName = clampStr(uSnap.data().name, 80) || fallbackName;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }

      const memberRef = doc(db, householdPath('members'), uid);
      try {
        const batch = writeBatch(db);
        batch.update(hhRef, {
          partnerUid: uid,
          updatedAt: serverTimestamp(),
        });
        batch.set(memberRef, {
          uid,
          householdId: HOUSEHOLD_ID,
          name: resolvedName,
          role: 'partner',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (!userExists) {
          batch.set(userRef, {
            uid,
            email,
            name: resolvedName,
            householdId: HOUSEHOLD_ID,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, hhPath);
      }

      return {
        status: 'authorized',
        household: { ...household, partnerUid: uid },
        isOwner: false,
        displayName: resolvedName,
      };
    }

    return { status: 'unauthorized', email, reason: 'not_invited' };
  },

  /**
   * Subscribe to all shared household documents & bounded subcollections for live sync between both phones.
   * Never writes back to Firestore inside any snapshot listener.
   */
  subscribeWorkspace(
    initialHousehold: HouseholdInfo,
    onUpdate: (data: WorkspaceCollections) => void,
    onError: (error: Error) => void
  ): Unsubscribe {
    const state: WorkspaceCollections = {
      household: initialHousehold,
      members: [],
      preferences: defaultPreferences(),
      trips: [],
      activities: [],
      bookings: [],
      places: [],
      expenses: [],
      tasks: [],
    };

    const ready = {
      household: false,
      members: false,
      preferences: false,
      trips: false,
      activities: false,
      bookings: false,
      places: false,
      expenses: false,
      tasks: false,
    };

    let closed = false;
    const emit = () => {
      if (closed) return;
      if (
        ready.household &&
        ready.members &&
        ready.preferences &&
        ready.trips &&
        ready.activities &&
        ready.bookings &&
        ready.places &&
        ready.expenses &&
        ready.tasks
      ) {
        onUpdate({
          ...state,
          members: [...state.members],
          trips: [...state.trips],
          activities: [...state.activities],
          bookings: [...state.bookings],
          places: [...state.places],
          expenses: [...state.expenses],
          tasks: [...state.tasks],
        });
      }
    };

    const forwardError = (op: OperationType, path: string) => (error: unknown) => {
      if (closed) return;
      try {
        handleFirestoreError(error, op, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    const scopedQuery = (sub: string, maxDocs: number) =>
      query(
        collection(db, householdPath(sub)),
        where('householdId', '==', HOUSEHOLD_ID),
        limit(maxDocs)
      );

    const unsubs: Unsubscribe[] = [
      onSnapshot(
        doc(db, 'households', HOUSEHOLD_ID),
        (snap) => {
          if (snap.exists()) {
            state.household = mapHousehold(snap.id, snap.data());
          }
          ready.household = true;
          emit();
        },
        forwardError(OperationType.GET, householdPath())
      ),
      onSnapshot(
        doc(db, householdPath('preferences'), 'shared'),
        (snap) => {
          state.preferences = snap.exists() ? mapPreferences(snap.data()) : defaultPreferences();
          ready.preferences = true;
          emit();
        },
        forwardError(OperationType.GET, householdPath('preferences/shared'))
      ),
      onSnapshot(
        scopedQuery('members', 5),
        (snap) => {
          state.members = snap.docs
            .map((d) => mapMember(d.id, d.data()))
            .sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : a.name.localeCompare(b.name)));
          ready.members = true;
          emit();
        },
        forwardError(OperationType.LIST, householdPath('members'))
      ),
      onSnapshot(
        scopedQuery('trips', 100),
        (snap) => {
          state.trips = snap.docs
            .map((d) => mapTrip(d.id, d.data()))
            .sort((a, b) => a.start_date.localeCompare(b.start_date));
          ready.trips = true;
          emit();
        },
        forwardError(OperationType.LIST, householdPath('trips'))
      ),
      onSnapshot(
        scopedQuery('activities', 500),
        (snap) => {
          state.activities = snap.docs
            .map((d) => mapActivity(d.id, d.data()))
            .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`));
          ready.activities = true;
          emit();
        },
        forwardError(OperationType.LIST, householdPath('activities'))
      ),
      onSnapshot(
        scopedQuery('bookings', 300),
        (snap) => {
          state.bookings = snap.docs
            .map((d) => mapBooking(d.id, d.data()))
            .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
          ready.bookings = true;
          emit();
        },
        forwardError(OperationType.LIST, householdPath('bookings'))
      ),
      onSnapshot(
        scopedQuery('places', 500),
        (snap) => {
          state.places = snap.docs
            .map((d) => mapPlace(d.id, d.data()))
            .sort((a, b) => b.created_at.localeCompare(a.created_at));
          ready.places = true;
          emit();
        },
        forwardError(OperationType.LIST, householdPath('places'))
      ),
      onSnapshot(
        scopedQuery('expenses', 500),
        (snap) => {
          state.expenses = snap.docs
            .map((d) => mapExpense(d.id, d.data()))
            .sort((a, b) => a.created_at.localeCompare(b.created_at));
          ready.expenses = true;
          emit();
        },
        forwardError(OperationType.LIST, householdPath('expenses'))
      ),
      onSnapshot(
        scopedQuery('tasks', 500),
        (snap) => {
          state.tasks = snap.docs
            .map((d) => mapTask(d.id, d.data()))
            .sort((a, b) => {
              if (a.completed !== b.completed) return a.completed ? 1 : -1;
              if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
              if (a.due_date) return -1;
              if (b.due_date) return 1;
              return a.created_at.localeCompare(b.created_at);
            });
          ready.tasks = true;
          emit();
        },
        forwardError(OperationType.LIST, householdPath('tasks'))
      ),
    ];

    return () => {
      closed = true;
      for (const unsub of unsubs) unsub();
    };
  },

  async updatePartnerEmail(
    currentHousehold: HouseholdInfo,
    rawEmail: string | null
  ): Promise<void> {
    requireUid();
    const trimmed = (rawEmail || '').trim().toLowerCase();
    const nextEmail = trimmed.length > 0 ? trimmed : null;

    if (nextEmail !== null) {
      if (nextEmail.length < 3 || nextEmail.length > 200 || !nextEmail.includes('@') || !nextEmail.includes('.')) {
        throw new Error('Introduce un correo de Google válido.');
      }
      if (nextEmail === currentHousehold.ownerEmail.toLowerCase()) {
        throw new Error('Ese es tu propio correo. Introduce el correo de Google de tu pareja.');
      }
    }

    if (nextEmail === (currentHousehold.partnerEmail?.toLowerCase() ?? null)) {
      return;
    }

    const hhRef = doc(db, 'households', HOUSEHOLD_ID);
    const oldPartnerUid = currentHousehold.partnerUid;
    let shouldDeleteOldMember = false;

    if (oldPartnerUid) {
      const oldMemberPath = householdPath(`members/${oldPartnerUid}`);
      try {
        const snap = await getDoc(doc(db, householdPath('members'), oldPartnerUid));
        shouldDeleteOldMember = snap.exists() && snap.data().role === 'partner';
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, oldMemberPath);
      }
    }

    try {
      const batch = writeBatch(db);
      batch.update(hhRef, {
        partnerEmail: nextEmail,
        partnerUid: null,
        updatedAt: serverTimestamp(),
      });
      if (shouldDeleteOldMember && oldPartnerUid) {
        batch.delete(doc(db, householdPath('members'), oldPartnerUid));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, householdPath());
    }
  },

  async updateProfileName(name: string): Promise<void> {
    const uid = requireUid();
    const clean = clampStr(name, 80);
    if (!clean) {
      throw new Error('Introduce un nombre visible.');
    }
    const memberRef = doc(db, householdPath('members'), uid);
    const userRef = doc(db, 'users', uid);

    try {
      const batch = writeBatch(db);
      batch.update(memberRef, {
        name: clean,
        updatedAt: serverTimestamp(),
      });
      batch.update(userRef, {
        name: clean,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, householdPath(`members/${uid}`));
    }
  },

  async savePreferences(payload: Partial<Preferences>): Promise<void> {
    requireUid();
    const prefPath = householdPath('preferences/shared');
    const prefRef = doc(db, householdPath('preferences'), 'shared');

    const updateData: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (payload.dietary_preferences !== undefined) {
      updateData.dietary_preferences = normalizeDietary(payload.dietary_preferences);
    }
    if (payload.default_budget !== undefined) {
      updateData.default_budget = clampNum(payload.default_budget, 0, 1000000, 1800);
    }
    if (payload.travel_interests !== undefined) {
      updateData.travel_interests = normalizeInterests(payload.travel_interests);
    }
    if (payload.travel_pace !== undefined) {
      updateData.travel_pace = ALLOWED_PACES.has(payload.travel_pace)
        ? payload.travel_pace
        : 'equilibrado';
    }
    if (payload.accommodation_preferences !== undefined) {
      updateData.accommodation_preferences = clampStr(payload.accommodation_preferences, 300);
    }
    if (payload.transport_preferences !== undefined) {
      updateData.transport_preferences = clampStr(payload.transport_preferences, 300);
    }

    try {
      const existing = await getDoc(prefRef);
      if (existing.exists()) {
        await updateDoc(prefRef, updateData);
      } else {
        await setDoc(prefRef, {
          householdId: HOUSEHOLD_ID,
          dietary_preferences: normalizeDietary(payload.dietary_preferences),
          default_budget: clampNum(payload.default_budget, 0, 1000000, 1800),
          travel_interests: normalizeInterests(payload.travel_interests),
          travel_pace: ALLOWED_PACES.has(payload.travel_pace as TravelPace)
            ? payload.travel_pace
            : 'equilibrado',
          accommodation_preferences: clampStr(payload.accommodation_preferences, 300),
          transport_preferences: clampStr(payload.transport_preferences, 300),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, prefPath);
    }
  },

  async createTrip(payload: Partial<Trip>): Promise<string> {
    const uid = requireUid();
    const name = clampStr(payload.name, 140);
    const destination = clampStr(payload.destination, 140);
    if (!name || !destination) {
      throw new Error('Completa el nombre y el destino del viaje.');
    }
    const startDate = normalizeIsoDate(payload.start_date, true);
    const endDate = normalizeIsoDate(payload.end_date, true, startDate);
    if (endDate < startDate) {
      throw new Error('La fecha de regreso no puede ser anterior a la de salida.');
    }
    const coverImage = normalizeUrlField(payload.cover_image, 'La URL de portada');

    const id = crypto.randomUUID();
    const path = householdPath(`trips/${id}`);
    try {
      await setDoc(doc(db, householdPath('trips'), id), {
        householdId: HOUSEHOLD_ID,
        name,
        destination,
        start_date: startDate,
        end_date: endDate,
        travelers_count: clampInt(payload.travelers_count, 1, 20, 2),
        budget: clampNum(payload.budget, 0, 1000000, 0),
        accommodation_name: clampStr(payload.accommodation_name, 160),
        accommodation_address: clampStr(payload.accommodation_address, 260),
        accommodation_lat: clampNullableCoord(payload.accommodation_lat, -90, 90),
        accommodation_lng: clampNullableCoord(payload.accommodation_lng, -180, 180),
        transport_mode: clampStr(payload.transport_mode, 140),
        description: clampStr(payload.description, 1200),
        notes: clampStr(payload.notes, 2000),
        cover_image: coverImage,
        is_demo: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateTrip(id: string, payload: Partial<Trip>): Promise<void> {
    requireUid();
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.name !== undefined) {
      const name = clampStr(payload.name, 140);
      if (!name) throw new Error('El nombre del viaje no puede estar vacío.');
      data.name = name;
    }
    if (payload.destination !== undefined) {
      const destination = clampStr(payload.destination, 140);
      if (!destination) throw new Error('El destino no puede estar vacío.');
      data.destination = destination;
    }
    if (payload.start_date !== undefined) {
      data.start_date = normalizeIsoDate(payload.start_date, true);
    }
    if (payload.end_date !== undefined) {
      data.end_date = normalizeIsoDate(payload.end_date, true);
    }
    if (
      typeof data.start_date === 'string' &&
      typeof data.end_date === 'string' &&
      data.end_date < data.start_date
    ) {
      throw new Error('La fecha de regreso no puede ser anterior a la de salida.');
    }
    if (payload.travelers_count !== undefined) {
      data.travelers_count = clampInt(payload.travelers_count, 1, 20, 2);
    }
    if (payload.budget !== undefined) {
      data.budget = clampNum(payload.budget, 0, 1000000, 0);
    }
    if (payload.accommodation_name !== undefined) {
      data.accommodation_name = clampStr(payload.accommodation_name, 160);
    }
    if (payload.accommodation_address !== undefined) {
      data.accommodation_address = clampStr(payload.accommodation_address, 260);
    }
    if (payload.accommodation_lat !== undefined) {
      data.accommodation_lat = clampNullableCoord(payload.accommodation_lat, -90, 90);
    }
    if (payload.accommodation_lng !== undefined) {
      data.accommodation_lng = clampNullableCoord(payload.accommodation_lng, -180, 180);
    }
    if (payload.transport_mode !== undefined) {
      data.transport_mode = clampStr(payload.transport_mode, 140);
    }
    if (payload.description !== undefined) {
      data.description = clampStr(payload.description, 1200);
    }
    if (payload.notes !== undefined) {
      data.notes = clampStr(payload.notes, 2000);
    }
    if (payload.cover_image !== undefined) {
      data.cover_image = normalizeUrlField(payload.cover_image, 'La URL de portada');
    }

    const path = householdPath(`trips/${id}`);
    try {
      await updateDoc(doc(db, householdPath('trips'), id), data);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteTrip(
    tripId: string,
    related: {
      activities: Activity[];
      bookings: Booking[];
      places: Place[];
      expenses: Expense[];
      tasks: TaskItem[];
    }
  ): Promise<void> {
    requireUid();
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const a of related.activities) {
      if (a.trip_id === tripId) {
        ops.push((b) => b.delete(doc(db, householdPath('activities'), a.id)));
      }
    }
    for (const bk of related.bookings) {
      if (bk.trip_id === tripId) {
        ops.push((b) => b.delete(doc(db, householdPath('bookings'), bk.id)));
      }
    }
    for (const ex of related.expenses) {
      if (ex.trip_id === tripId) {
        ops.push((b) => b.delete(doc(db, householdPath('expenses'), ex.id)));
      }
    }
    for (const tk of related.tasks) {
      if (tk.trip_id === tripId) {
        ops.push((b) => b.delete(doc(db, householdPath('tasks'), tk.id)));
      }
    }
    for (const pl of related.places) {
      if (pl.trip_id === tripId) {
        ops.push((b) =>
          b.update(doc(db, householdPath('places'), pl.id), {
            trip_id: null,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
    ops.push((b) => b.delete(doc(db, householdPath('trips'), tripId)));

    await commitInChunks(ops, OperationType.DELETE, householdPath(`trips/${tripId}`));
  },

  async createActivity(payload: Partial<Activity>): Promise<void> {
    const uid = requireUid();
    const tripId = clampStr(payload.trip_id, 128);
    if (!VALID_ID_RE.test(tripId)) {
      throw new Error('Selecciona un viaje válido para esta actividad.');
    }
    const title = clampStr(payload.title, 160);
    if (!title) throw new Error('Introduce un nombre para la actividad.');

    const id = crypto.randomUUID();
    const path = householdPath(`activities/${id}`);
    try {
      await setDoc(doc(db, householdPath('activities'), id), {
        trip_id: tripId,
        householdId: HOUSEHOLD_ID,
        title,
        description: clampStr(payload.description, 1000),
        date: normalizeIsoDate(payload.date, true),
        start_time: normalizeTime(payload.start_time, true, '09:00'),
        duration_minutes: clampInt(payload.duration_minutes, 5, 1440, 60),
        address: clampStr(payload.address, 260),
        lat: clampNullableCoord(payload.lat, -90, 90),
        lng: clampNullableCoord(payload.lng, -180, 180),
        price: clampNum(payload.price, 0, 100000, 0),
        category: ALLOWED_ACTIVITY_CATS.has(payload.category as ActivityCategory)
          ? payload.category
          : 'turismo',
        external_url: normalizeUrlField(payload.external_url),
        notes: clampStr(payload.notes, 1500),
        completed: Boolean(payload.completed),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateActivity(id: string, payload: Partial<Activity>): Promise<void> {
    requireUid();
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.title !== undefined) {
      const title = clampStr(payload.title, 160);
      if (!title) throw new Error('El nombre de la actividad no puede estar vacío.');
      data.title = title;
    }
    if (payload.description !== undefined) data.description = clampStr(payload.description, 1000);
    if (payload.date !== undefined) data.date = normalizeIsoDate(payload.date, true);
    if (payload.start_time !== undefined) data.start_time = normalizeTime(payload.start_time, true, '09:00');
    if (payload.duration_minutes !== undefined) {
      data.duration_minutes = clampInt(payload.duration_minutes, 5, 1440, 60);
    }
    if (payload.address !== undefined) data.address = clampStr(payload.address, 260);
    if (payload.lat !== undefined) data.lat = clampNullableCoord(payload.lat, -90, 90);
    if (payload.lng !== undefined) data.lng = clampNullableCoord(payload.lng, -180, 180);
    if (payload.price !== undefined) data.price = clampNum(payload.price, 0, 100000, 0);
    if (payload.category !== undefined && ALLOWED_ACTIVITY_CATS.has(payload.category)) {
      data.category = payload.category;
    }
    if (payload.external_url !== undefined) data.external_url = normalizeUrlField(payload.external_url);
    if (payload.notes !== undefined) data.notes = clampStr(payload.notes, 1500);
    if (payload.completed !== undefined) data.completed = Boolean(payload.completed);

    const path = householdPath(`activities/${id}`);
    try {
      await updateDoc(doc(db, householdPath('activities'), id), data);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteActivity(id: string): Promise<void> {
    requireUid();
    const path = householdPath(`activities/${id}`);
    try {
      await deleteDoc(doc(db, householdPath('activities'), id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createBooking(payload: Partial<Booking>): Promise<void> {
    const uid = requireUid();
    const tripId = clampStr(payload.trip_id, 128);
    if (!VALID_ID_RE.test(tripId)) {
      throw new Error('Selecciona un viaje válido para esta reserva.');
    }
    const name = clampStr(payload.name, 160);
    if (!name) throw new Error('Introduce un nombre para la reserva.');

    const id = crypto.randomUUID();
    const path = householdPath(`bookings/${id}`);
    try {
      await setDoc(doc(db, householdPath('bookings'), id), {
        trip_id: tripId,
        householdId: HOUSEHOLD_ID,
        name,
        provider: clampStr(payload.provider, 140),
        category: ALLOWED_BOOKING_CATS.has(payload.category as BookingCategory)
          ? payload.category
          : 'hotel',
        date: normalizeIsoDate(payload.date, true),
        time: normalizeTime(payload.time, false),
        address: clampStr(payload.address, 260),
        price: clampNum(payload.price, 0, 500000, 0),
        booking_code: clampStr(payload.booking_code, 80),
        external_url: normalizeUrlField(payload.external_url, 'El enlace de la reserva'),
        notes: clampStr(payload.notes, 1500),
        status: ALLOWED_BOOKING_STATUSES.has(payload.status as BookingStatus)
          ? payload.status
          : 'pendiente',
        attachment_url: normalizeUrlField(payload.attachment_url, 'El enlace del documento'),
        attachment_name: clampStr(payload.attachment_name, 200),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateBooking(id: string, payload: Partial<Booking>): Promise<void> {
    requireUid();
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.name !== undefined) {
      const name = clampStr(payload.name, 160);
      if (!name) throw new Error('El nombre de la reserva no puede estar vacío.');
      data.name = name;
    }
    if (payload.provider !== undefined) data.provider = clampStr(payload.provider, 140);
    if (payload.category !== undefined && ALLOWED_BOOKING_CATS.has(payload.category)) {
      data.category = payload.category;
    }
    if (payload.date !== undefined) data.date = normalizeIsoDate(payload.date, true);
    if (payload.time !== undefined) data.time = normalizeTime(payload.time, false);
    if (payload.address !== undefined) data.address = clampStr(payload.address, 260);
    if (payload.price !== undefined) data.price = clampNum(payload.price, 0, 500000, 0);
    if (payload.booking_code !== undefined) data.booking_code = clampStr(payload.booking_code, 80);
    if (payload.external_url !== undefined) {
      data.external_url = normalizeUrlField(payload.external_url, 'El enlace de la reserva');
    }
    if (payload.notes !== undefined) data.notes = clampStr(payload.notes, 1500);
    if (payload.status !== undefined && ALLOWED_BOOKING_STATUSES.has(payload.status)) {
      data.status = payload.status;
    }
    if (payload.attachment_url !== undefined) {
      data.attachment_url = normalizeUrlField(payload.attachment_url, 'El enlace del documento');
    }
    if (payload.attachment_name !== undefined) {
      data.attachment_name = clampStr(payload.attachment_name, 200);
    }

    const path = householdPath(`bookings/${id}`);
    try {
      await updateDoc(doc(db, householdPath('bookings'), id), data);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteBooking(id: string): Promise<void> {
    requireUid();
    const path = householdPath(`bookings/${id}`);
    try {
      await deleteDoc(doc(db, householdPath('bookings'), id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createPlace(payload: Partial<Place>): Promise<void> {
    const uid = requireUid();
    const name = clampStr(payload.name, 160);
    if (!name) throw new Error('Introduce el nombre del lugar.');

    const rawTripId = payload.trip_id ? clampStr(payload.trip_id, 128) : '';
    const tripId = rawTripId && VALID_ID_RE.test(rawTripId) ? rawTripId : null;

    const id = crypto.randomUUID();
    const path = householdPath(`places/${id}`);
    try {
      await setDoc(doc(db, householdPath('places'), id), {
        trip_id: tripId,
        householdId: HOUSEHOLD_ID,
        name,
        photo_url: normalizeUrlField(payload.photo_url, 'La URL de la foto'),
        address: clampStr(payload.address, 260),
        lat: clampNullableCoord(payload.lat, -90, 90),
        lng: clampNullableCoord(payload.lng, -180, 180),
        category: ALLOWED_PLACE_CATS.has(payload.category as PlaceCategory)
          ? payload.category
          : 'restaurante',
        approx_price: clampNum(payload.approx_price, 0, 100000, 0),
        rating: clampNum(payload.rating, 0, 5, 4.5),
        opening_hours: clampStr(payload.opening_hours, 140),
        cuisine_type: clampStr(payload.cuisine_type, 100),
        dietary_tags: normalizeDietary(payload.dietary_tags),
        website_url: normalizeUrlField(payload.website_url, 'El enlace web'),
        booking_url: normalizeUrlField(payload.booking_url, 'El enlace de reserva'),
        notes: clampStr(payload.notes, 1500),
        is_demo: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updatePlace(id: string, payload: Partial<Place>): Promise<void> {
    requireUid();
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.trip_id !== undefined) {
      const rawTripId = payload.trip_id ? clampStr(payload.trip_id, 128) : '';
      data.trip_id = rawTripId && VALID_ID_RE.test(rawTripId) ? rawTripId : null;
    }
    if (payload.name !== undefined) {
      const name = clampStr(payload.name, 160);
      if (!name) throw new Error('El nombre del lugar no puede estar vacío.');
      data.name = name;
    }
    if (payload.photo_url !== undefined) {
      data.photo_url = normalizeUrlField(payload.photo_url, 'La URL de la foto');
    }
    if (payload.address !== undefined) data.address = clampStr(payload.address, 260);
    if (payload.lat !== undefined) data.lat = clampNullableCoord(payload.lat, -90, 90);
    if (payload.lng !== undefined) data.lng = clampNullableCoord(payload.lng, -180, 180);
    if (payload.category !== undefined && ALLOWED_PLACE_CATS.has(payload.category)) {
      data.category = payload.category;
    }
    if (payload.approx_price !== undefined) {
      data.approx_price = clampNum(payload.approx_price, 0, 100000, 0);
    }
    if (payload.rating !== undefined) data.rating = clampNum(payload.rating, 0, 5, 4.5);
    if (payload.opening_hours !== undefined) data.opening_hours = clampStr(payload.opening_hours, 140);
    if (payload.cuisine_type !== undefined) data.cuisine_type = clampStr(payload.cuisine_type, 100);
    if (payload.dietary_tags !== undefined) data.dietary_tags = normalizeDietary(payload.dietary_tags);
    if (payload.website_url !== undefined) {
      data.website_url = normalizeUrlField(payload.website_url, 'El enlace web');
    }
    if (payload.booking_url !== undefined) {
      data.booking_url = normalizeUrlField(payload.booking_url, 'El enlace de reserva');
    }
    if (payload.notes !== undefined) data.notes = clampStr(payload.notes, 1500);

    const path = householdPath(`places/${id}`);
    try {
      await updateDoc(doc(db, householdPath('places'), id), data);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deletePlace(id: string): Promise<void> {
    requireUid();
    const path = householdPath(`places/${id}`);
    try {
      await deleteDoc(doc(db, householdPath('places'), id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createExpense(payload: Partial<Expense>): Promise<void> {
    const uid = requireUid();
    const tripId = clampStr(payload.trip_id, 128);
    if (!VALID_ID_RE.test(tripId)) {
      throw new Error('Selecciona un viaje válido para este gasto.');
    }
    const title = clampStr(payload.title, 160);
    if (!title) throw new Error('Introduce un concepto para el gasto.');

    const id = crypto.randomUUID();
    const path = householdPath(`expenses/${id}`);
    try {
      await setDoc(doc(db, householdPath('expenses'), id), {
        trip_id: tripId,
        householdId: HOUSEHOLD_ID,
        title,
        category: ALLOWED_EXPENSE_CATS.has(payload.category as ExpenseCategory)
          ? payload.category
          : 'otros',
        planned_amount: clampNum(payload.planned_amount, 0, 500000, 0),
        actual_amount: clampNum(payload.actual_amount, 0, 500000, 0),
        paid: Boolean(payload.paid),
        date: normalizeIsoDate(payload.date, false),
        notes: clampStr(payload.notes, 800),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateExpense(id: string, payload: Partial<Expense>): Promise<void> {
    requireUid();
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.title !== undefined) {
      const title = clampStr(payload.title, 160);
      if (!title) throw new Error('El concepto del gasto no puede estar vacío.');
      data.title = title;
    }
    if (payload.category !== undefined && ALLOWED_EXPENSE_CATS.has(payload.category)) {
      data.category = payload.category;
    }
    if (payload.planned_amount !== undefined) {
      data.planned_amount = clampNum(payload.planned_amount, 0, 500000, 0);
    }
    if (payload.actual_amount !== undefined) {
      data.actual_amount = clampNum(payload.actual_amount, 0, 500000, 0);
    }
    if (payload.paid !== undefined) data.paid = Boolean(payload.paid);
    if (payload.date !== undefined) data.date = normalizeIsoDate(payload.date, false);
    if (payload.notes !== undefined) data.notes = clampStr(payload.notes, 800);

    const path = householdPath(`expenses/${id}`);
    try {
      await updateDoc(doc(db, householdPath('expenses'), id), data);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteExpense(id: string): Promise<void> {
    requireUid();
    const path = householdPath(`expenses/${id}`);
    try {
      await deleteDoc(doc(db, householdPath('expenses'), id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createTask(payload: Partial<TaskItem>): Promise<void> {
    const uid = requireUid();
    const tripId = clampStr(payload.trip_id, 128);
    if (!VALID_ID_RE.test(tripId)) {
      throw new Error('Selecciona un viaje válido para esta tarea.');
    }
    const title = clampStr(payload.title, 200);
    if (!title) throw new Error('Escribe el título de la tarea.');

    const id = crypto.randomUUID();
    const path = householdPath(`tasks/${id}`);
    try {
      await setDoc(doc(db, householdPath('tasks'), id), {
        trip_id: tripId,
        householdId: HOUSEHOLD_ID,
        title,
        due_date: normalizeIsoDate(payload.due_date, false),
        completed: Boolean(payload.completed),
        category: clampStr(payload.category, 60),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateTask(id: string, payload: Partial<TaskItem>): Promise<void> {
    requireUid();
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.title !== undefined) {
      const title = clampStr(payload.title, 200);
      if (!title) throw new Error('El título de la tarea no puede estar vacío.');
      data.title = title;
    }
    if (payload.due_date !== undefined) data.due_date = normalizeIsoDate(payload.due_date, false);
    if (payload.completed !== undefined) data.completed = Boolean(payload.completed);
    if (payload.category !== undefined) data.category = clampStr(payload.category, 60);

    const path = householdPath(`tasks/${id}`);
    try {
      await updateDoc(doc(db, householdPath('tasks'), id), data);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteTask(id: string): Promise<void> {
    requireUid();
    const path = householdPath(`tasks/${id}`);
    try {
      await deleteDoc(doc(db, householdPath('tasks'), id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  /**
   * Explicit user action only: seeds exactly 10 sample documents in one atomic batch.
   */
  async loadDemoData(existingTrips: Trip[], existingPlaces: Place[]): Promise<boolean> {
    const uid = requireUid();
    if (existingTrips.some((t) => t.is_demo) || existingPlaces.some((p) => p.is_demo)) {
      return false;
    }

    const kyotoId = crypto.randomUUID();
    const tuscanyId = crypto.randomUUID();
    const kyotoStart = addDaysIso(28);
    const kyotoDay2 = addDaysIso(29);
    const kyotoEnd = addDaysIso(33);
    const tuscanyStart = addDaysIso(85);
    const tuscanyEnd = addDaysIso(89);

    try {
      const batch = writeBatch(db);

      // 1. Trip 1: Kyoto
      batch.set(doc(db, householdPath('trips'), kyotoId), {
        householdId: HOUSEHOLD_ID,
        name: 'Otoño en Kioto',
        destination: 'Kioto, Japón',
        start_date: kyotoStart,
        end_date: kyotoEnd,
        travelers_count: 2,
        budget: 2600,
        accommodation_name: 'Ryokan Yachiyo',
        accommodation_address: '34 Nanzenji Fukuchicho, Sakyo Ward, Kioto',
        accommodation_lat: 35.0124,
        accommodation_lng: 135.7905,
        transport_mode: 'Vuelo + tren Shinkansen',
        description: 'Seis días tranquilos entre jardines de templos, casas de té y gastronomía local.',
        notes: 'Llevar calzado cómodo fácil de quitar en templos y revisar tarjetas IC para el metro.',
        cover_image: CURATED_COVERS[0].url,
        is_demo: true,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Trip 2: Tuscany
      batch.set(doc(db, householdPath('trips'), tuscanyId), {
        householdId: HOUSEHOLD_ID,
        name: 'Escapada por la Toscana',
        destination: 'Val d’Orcia, Italia',
        start_date: tuscanyStart,
        end_date: tuscanyEnd,
        travelers_count: 2,
        budget: 1600,
        accommodation_name: 'Agriturismo Poggio Covili',
        accommodation_address: 'Via Cassia km 176, Castiglione d’Orcia',
        accommodation_lat: 43.0256,
        accommodation_lng: 11.6305,
        transport_mode: 'Coche de alquiler',
        description: 'Carreteras de cipreses, pueblos de piedra, mercados y cenas largas al aire libre.',
        notes: 'Confirmar aparcamiento gratuito en el agriturismo antes de salir.',
        cover_image: CURATED_COVERS[1].url,
        is_demo: true,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 3. Activity 1
      batch.set(doc(db, householdPath('activities'), crypto.randomUUID()), {
        trip_id: kyotoId,
        householdId: HOUSEHOLD_ID,
        title: 'Paseo por Higashiyama al amanecer',
        description: 'Recorrido sin prisas por Ninenzaka y Sannenzaka antes de que abran las tiendas.',
        date: kyotoStart,
        start_time: '08:00',
        duration_minutes: 120,
        address: 'Higashiyama Ward, Kioto',
        lat: 34.9987,
        lng: 135.7805,
        price: 0,
        category: 'turismo',
        external_url: '',
        notes: 'Mejor luz entre las 8:00 y las 9:00.',
        completed: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 4. Activity 2
      batch.set(doc(db, householdPath('activities'), crypto.randomUUID()), {
        trip_id: kyotoId,
        householdId: HOUSEHOLD_ID,
        title: 'Almuerzo shojin ryori en Shigetsu',
        description: 'Menú vegetal tradicional dentro de los jardines de Tenryu-ji.',
        date: kyotoStart,
        start_time: '13:00',
        duration_minutes: 90,
        address: '68 Sagatenryuji Susukinobabacho, Ukyo Ward, Kioto',
        lat: 35.0156,
        lng: 135.6738,
        price: 68,
        category: 'restaurantes',
        external_url: '',
        notes: 'Confirmar mesa con vistas al jardín.',
        completed: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 5. Activity 3
      batch.set(doc(db, householdPath('activities'), crypto.randomUUID()), {
        trip_id: kyotoId,
        householdId: HOUSEHOLD_ID,
        title: 'Fushimi Inari y parada de té matcha',
        description: 'Subida hasta el mirador Yotsutsuji y descanso en una casa de té cercana.',
        date: kyotoDay2,
        start_time: '09:00',
        duration_minutes: 150,
        address: '68 Fukakusa Yabunouchicho, Fushimi Ward, Kioto',
        lat: 34.9671,
        lng: 135.7727,
        price: 16,
        category: 'turismo',
        external_url: '',
        notes: 'Llevar agua para el tramo de escaleras.',
        completed: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 6. Booking 1
      batch.set(doc(db, householdPath('bookings'), crypto.randomUUID()), {
        trip_id: kyotoId,
        householdId: HOUSEHOLD_ID,
        name: 'Ryokan Yachiyo (5 noches)',
        provider: 'Reserva directa',
        category: 'hotel',
        date: kyotoStart,
        time: '15:00',
        address: '34 Nanzenji Fukuchicho, Sakyo Ward, Kioto',
        price: 920,
        booking_code: 'RYK-402',
        external_url: '',
        notes: 'Desayuno japonés incluido.',
        status: 'confirmada',
        attachment_url: '',
        attachment_name: '',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 7. Booking 2
      batch.set(doc(db, householdPath('bookings'), crypto.randomUUID()), {
        trip_id: kyotoId,
        householdId: HOUSEHOLD_ID,
        name: 'Shinkansen Nozomi Tokio–Kioto',
        provider: 'JR Central',
        category: 'tren',
        date: kyotoStart,
        time: '06:30',
        address: 'Estación de Tokio · Andén 16',
        price: 190,
        booking_code: '',
        external_url: '',
        notes: 'Reservar asientos D y E para ver el monte Fuji.',
        status: 'pendiente',
        attachment_url: '',
        attachment_name: '',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 8. Place 1
      batch.set(doc(db, householdPath('places'), crypto.randomUUID()), {
        trip_id: kyotoId,
        householdId: HOUSEHOLD_ID,
        name: 'Shigetsu · Cocina Shojin',
        photo_url: CURATED_COVERS[3].url,
        address: '68 Sagatenryuji Susukinobabacho, Kioto',
        lat: 35.0156,
        lng: 135.6738,
        category: 'restaurante',
        approx_price: 34,
        rating: 4.8,
        opening_hours: '11:00 – 14:00',
        cuisine_type: 'Japonesa tradicional',
        dietary_tags: ['vegano', 'vegetariano', 'local'],
        website_url: '',
        booking_url: '',
        notes: 'Cocina budista de temporada. Conviene reservar con antelación.',
        is_demo: true,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 9. Expense 1
      batch.set(doc(db, householdPath('expenses'), crypto.randomUUID()), {
        trip_id: kyotoId,
        householdId: HOUSEHOLD_ID,
        title: 'Alojamiento Ryokan Yachiyo',
        category: 'alojamiento',
        planned_amount: 950,
        actual_amount: 920,
        paid: true,
        date: kyotoStart,
        notes: 'Pagado en reserva anticipada.',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 10. Task 1
      batch.set(doc(db, householdPath('tasks'), crypto.randomUUID()), {
        trip_id: kyotoId,
        householdId: HOUSEHOLD_ID,
        title: 'Revisar pasaportes y seguro de viaje',
        due_date: addDaysIso(14),
        completed: false,
        category: 'Documentación',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, householdPath('trips'));
    }
  },

  async clearDemoData(data: {
    trips: Trip[];
    activities: Activity[];
    bookings: Booking[];
    places: Place[];
    expenses: Expense[];
    tasks: TaskItem[];
  }): Promise<Set<string>> {
    requireUid();
    const demoTripIds = new Set(data.trips.filter((t) => t.is_demo).map((t) => t.id));
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const a of data.activities) {
      if (demoTripIds.has(a.trip_id)) {
        ops.push((b) => b.delete(doc(db, householdPath('activities'), a.id)));
      }
    }
    for (const bk of data.bookings) {
      if (demoTripIds.has(bk.trip_id)) {
        ops.push((b) => b.delete(doc(db, householdPath('bookings'), bk.id)));
      }
    }
    for (const ex of data.expenses) {
      if (demoTripIds.has(ex.trip_id)) {
        ops.push((b) => b.delete(doc(db, householdPath('expenses'), ex.id)));
      }
    }
    for (const tk of data.tasks) {
      if (demoTripIds.has(tk.trip_id)) {
        ops.push((b) => b.delete(doc(db, householdPath('tasks'), tk.id)));
      }
    }
    for (const pl of data.places) {
      if (pl.is_demo) {
        ops.push((b) => b.delete(doc(db, householdPath('places'), pl.id)));
      } else if (pl.trip_id && demoTripIds.has(pl.trip_id)) {
        ops.push((b) =>
          b.update(doc(db, householdPath('places'), pl.id), {
            trip_id: null,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
    for (const tid of demoTripIds) {
      ops.push((b) => b.delete(doc(db, householdPath('trips'), tid)));
    }

    if (ops.length > 0) {
      await commitInChunks(ops, OperationType.DELETE, householdPath('trips'));
    }
    return demoTripIds;
  },
};

async function commitInChunks(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
  opType: OperationType,
  path: string
): Promise<void> {
  const CHUNK = 450;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const fn of ops.slice(i, i + CHUNK)) {
      fn(batch);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, opType, path);
    }
  }
}
