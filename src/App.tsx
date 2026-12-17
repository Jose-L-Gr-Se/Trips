import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Compass, Home, Map, Plus, User } from 'lucide-react';
import type {
  Activity,
  Booking,
  Expense,
  Place,
  Preferences,
  TaskItem,
  Trip,
  UserProfile,
} from './types';
import {
  HOUSEHOLD_ID,
  dataService,
  type WorkspaceCollections,
} from './lib/dataService';
import { auth, formatFirestoreUserMessage } from './lib/firebase';
import { formatDateShort } from './lib/utils';
import { AuthScreen, type UnauthorizedState } from './components/AuthScreen';
import { HomeView } from './components/HomeView';
import { TripsListView } from './components/TripsListView';
import { TripDetailView, type TripTabId } from './components/TripDetailView';
import { PlacesTab, placeToActivityPayload } from './components/trip/PlacesTab';
import { ProfileView } from './components/ProfileView';
import { TripFormModal } from './components/TripFormModal';
import { AppErrorBoundary, ToastContainer, type ToastMessage } from './components/ui';

type NavSection = 'home' | 'trips' | 'explore' | 'profile';

function OurTripsApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [unauthorized, setUnauthorized] = useState<UnauthorizedState | null>(null);
  const [collections, setCollections] = useState<WorkspaceCollections | null>(null);
  const [fallbackName, setFallbackName] = useState('');
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [section, setSection] = useState<NavSection>('home');
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [activeTripTab, setActiveTripTab] = useState<TripTabId>('resumen');
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const greetedUidRef = useRef<string | null>(null);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Surface Firestore listener permission/fatal errors to the ErrorBoundary
  if (fatalError) {
    throw fatalError;
  }

  // 1. Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setCollections(null);
        setUnauthorized(null);
        setLoadingWorkspace(false);
        setActiveTripId(null);
        setSection('home');
        greetedUidRef.current = null;
      }
    });
    return unsub;
  }, []);

  // 2. Verify couple membership & attach bounded live Firestore listeners
  const uid = authUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !auth.currentUser) return;
    let cancelled = false;
    let unsubWorkspace: (() => void) | null = null;
    const currentUser = auth.currentUser;

    setLoadingWorkspace(true);
    setUnauthorized(null);
    setFatalError(null);

    const connect = async () => {
      try {
        const access = await dataService.ensureHouseholdAccess(currentUser);
        if (cancelled) return;

        if (access.status === 'unauthorized') {
          setCollections(null);
          setUnauthorized({ email: access.email, reason: access.reason });
          setLoadingWorkspace(false);
          return;
        }

        setFallbackName(access.displayName);

        unsubWorkspace = dataService.subscribeWorkspace(
          access.household,
          (nextData) => {
            if (cancelled) return;
            setCollections(nextData);
            setLoadingWorkspace(false);
            if (greetedUidRef.current !== uid) {
              greetedUidRef.current = uid;
            }
          },
          (err) => {
            if (cancelled) return;
            setFatalError(err);
          }
        );
      } catch (err) {
        if (cancelled) return;
        setLoadingWorkspace(false);
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (unsubWorkspace) unsubWorkspace();
    };
  }, [authReady, uid]);

  const currentUserProfile: UserProfile | null = useMemo(() => {
    if (!authUser || !collections) return null;
    const memberCard = collections.members.find((m) => m.id === authUser.uid);
    const isOwner = collections.household.ownerUid === authUser.uid;
    return {
      id: authUser.uid,
      household_id: HOUSEHOLD_ID,
      email: authUser.email || undefined,
      name: memberCard?.name || fallbackName || authUser.displayName || 'Viajero',
      role: memberCard?.role || (isOwner ? 'owner' : 'partner'),
      created_at: memberCard?.created_at || new Date().toISOString(),
    };
  }, [authUser, collections, fallbackName]);

  const isOwner = Boolean(authUser && collections && collections.household.ownerUid === authUser.uid);

  const openTrip = (tripId: string, tab: string = 'resumen') => {
    setActiveTripId(tripId);
    setActiveTripTab((tab as TripTabId) || 'resumen');
    setSection('trips');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateSection = (next: NavSection) => {
    setSection(next);
    setActiveTripId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCreateTrip = () => {
    setEditingTrip(null);
    setTripModalOpen(true);
  };

  const handleOpenEditTrip = (trip: Trip) => {
    setEditingTrip(trip);
    setTripModalOpen(true);
  };

  /** Execute a mutation and translate structured Firestore errors into friendly Spanish messages */
  const runMutation = async <T,>(
    fn: () => Promise<T>,
    fallbackError: string
  ): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      const friendly = formatFirestoreUserMessage(err, fallbackError);
      notify('error', friendly);
      throw new Error(friendly);
    }
  };

  // ============================================================================
  // CRUD Mutations (persisted to Firestore; UI updates via live onSnapshot)
  // ============================================================================
  const handleSaveTrip = async (payload: Partial<Trip>, editingId?: string) => {
    await runMutation(async () => {
      if (editingId) {
        await dataService.updateTrip(editingId, payload);
        notify('success', 'Viaje actualizado.');
      } else {
        const createdId = await dataService.createTrip(payload);
        notify('success', `Viaje "${(payload.name || '').trim()}" creado.`);
        openTrip(createdId, 'resumen');
      }
    }, 'No se pudo guardar el viaje.');
  };

  const handleDeleteTrip = async (tripId: string) => {
    if (!collections) return;
    await runMutation(async () => {
      await dataService.deleteTrip(tripId, {
        activities: collections.activities,
        bookings: collections.bookings,
        places: collections.places,
        expenses: collections.expenses,
        tasks: collections.tasks,
      });
      if (activeTripId === tripId) setActiveTripId(null);
      notify('success', 'Viaje eliminado.');
    }, 'No se pudo eliminar el viaje.');
  };

  const handleUpdateTripBudget = async (tripId: string, budget: number) => {
    await runMutation(async () => {
      await dataService.updateTrip(tripId, { budget });
      notify('success', 'Presupuesto inicial actualizado.');
    }, 'No se pudo actualizar el presupuesto.');
  };

  const handleCreateActivity = async (payload: Partial<Activity>, silent = false) => {
    await runMutation(async () => {
      await dataService.createActivity(payload);
      if (!silent) notify('success', 'Actividad añadida al itinerario.');
    }, 'No se pudo añadir la actividad.');
  };

  const handleUpdateActivity = async (id: string, payload: Partial<Activity>) => {
    await runMutation(async () => {
      await dataService.updateActivity(id, payload);
      if (payload.date !== undefined && Object.keys(payload).length === 1) {
        notify('success', `Actividad movida al ${formatDateShort(payload.date)}.`);
      } else if (payload.completed === undefined || Object.keys(payload).length > 1) {
        notify('success', 'Actividad actualizada.');
      }
    }, 'No se pudo actualizar la actividad.');
  };

  const handleDeleteActivity = async (id: string) => {
    await runMutation(async () => {
      await dataService.deleteActivity(id);
      notify('success', 'Actividad eliminada.');
    }, 'No se pudo eliminar la actividad.');
  };

  const handleCreateBooking = async (payload: Partial<Booking>) => {
    await runMutation(async () => {
      await dataService.createBooking(payload);
      notify('success', 'Reserva guardada.');
    }, 'No se pudo guardar la reserva.');
  };

  const handleUpdateBooking = async (id: string, payload: Partial<Booking>) => {
    await runMutation(async () => {
      await dataService.updateBooking(id, payload);
      notify('success', 'Reserva actualizada.');
    }, 'No se pudo actualizar la reserva.');
  };

  const handleDeleteBooking = async (id: string) => {
    await runMutation(async () => {
      await dataService.deleteBooking(id);
      notify('success', 'Reserva eliminada.');
    }, 'No se pudo eliminar la reserva.');
  };

  const handleCreatePlace = async (payload: Partial<Place>) => {
    await runMutation(async () => {
      await dataService.createPlace(payload);
      notify('success', `"${(payload.name || '').trim()}" guardado en vuestros lugares.`);
    }, 'No se pudo guardar el lugar.');
  };

  const handleUpdatePlace = async (id: string, payload: Partial<Place>) => {
    await runMutation(async () => {
      await dataService.updatePlace(id, payload);
      notify('success', 'Lugar actualizado.');
    }, 'No se pudo actualizar el lugar.');
  };

  const handleDeletePlace = async (id: string) => {
    await runMutation(async () => {
      await dataService.deletePlace(id);
      notify('success', 'Lugar eliminado.');
    }, 'No se pudo eliminar el lugar.');
  };

  const handleCreateExpense = async (payload: Partial<Expense>) => {
    await runMutation(async () => {
      await dataService.createExpense(payload);
      notify('success', 'Gasto registrado.');
    }, 'No se pudo registrar el gasto.');
  };

  const handleUpdateExpense = async (id: string, payload: Partial<Expense>) => {
    await runMutation(async () => {
      await dataService.updateExpense(id, payload);
      notify('success', 'Gasto actualizado.');
    }, 'No se pudo actualizar el gasto.');
  };

  const handleDeleteExpense = async (id: string) => {
    await runMutation(async () => {
      await dataService.deleteExpense(id);
      notify('success', 'Gasto eliminado.');
    }, 'No se pudo eliminar el gasto.');
  };

  const handleCreateTask = async (payload: Partial<TaskItem>) => {
    await runMutation(async () => {
      await dataService.createTask(payload);
      notify('success', 'Tarea añadida.');
    }, 'No se pudo añadir la tarea.');
  };

  const handleUpdateTask = async (id: string, payload: Partial<TaskItem>) => {
    await runMutation(async () => {
      await dataService.updateTask(id, payload);
      if (Object.keys(payload).length > 1 || payload.completed === undefined) {
        notify('success', 'Tarea actualizada.');
      }
    }, 'No se pudo actualizar la tarea.');
  };

  const handleDeleteTask = async (id: string) => {
    await runMutation(async () => {
      await dataService.deleteTask(id);
      notify('success', 'Tarea eliminada.');
    }, 'No se pudo eliminar la tarea.');
  };

  const handleSavePreferences = async (payload: Partial<Preferences>) => {
    await runMutation(async () => {
      await dataService.savePreferences(payload);
      notify('success', 'Preferencias guardadas. Se aplicarán en vuestros próximos viajes.');
    }, 'No se pudieron guardar las preferencias.');
  };

  const handleUpdateName = async (name: string) => {
    await runMutation(async () => {
      await dataService.updateProfileName(name);
      notify('success', 'Nombre actualizado.');
    }, 'No se pudo actualizar tu nombre.');
  };

  const handleUpdatePartnerEmail = async (email: string | null) => {
    if (!collections) return;
    await runMutation(async () => {
      await dataService.updatePartnerEmail(collections.household, email);
      notify(
        'success',
        email
          ? `Invitación guardada para ${email}.`
          : 'Acceso de la cuenta invitada retirado.'
      );
    }, 'No se pudo actualizar la invitación.');
  };

  const handleLoadDemo = async () => {
    if (!collections) return;
    await runMutation(async () => {
      const created = await dataService.loadDemoData(collections.trips, collections.places);
      notify(
        'success',
        created ? 'Viajes de ejemplo cargados.' : 'Los viajes de ejemplo ya estaban cargados.'
      );
    }, 'No se pudieron cargar los viajes de ejemplo.');
  };

  const handleClearDemo = async () => {
    if (!collections) return;
    await runMutation(async () => {
      const removedIds = await dataService.clearDemoData({
        trips: collections.trips,
        activities: collections.activities,
        bookings: collections.bookings,
        places: collections.places,
        expenses: collections.expenses,
        tasks: collections.tasks,
      });
      if (activeTripId && removedIds.has(activeTripId)) {
        setActiveTripId(null);
      }
      notify('success', 'Datos de demostración eliminados.');
    }, 'No se pudieron eliminar los datos de ejemplo.');
  };

  const handleLogout = async () => {
    await dataService.logout();
  };

  if (!authReady || (authUser && loadingWorkspace && !collections && !unauthorized)) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-5">
        <p className="text-sm text-[#6E716B]">Cargando Our Trips...</p>
      </div>
    );
  }

  if (!authUser || unauthorized || !collections || !currentUserProfile) {
    return (
      <>
        <AuthScreen unauthorized={unauthorized} onSignOut={handleLogout} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const activeTrip = activeTripId
    ? collections.trips.find((t) => t.id === activeTripId) || null
    : null;

  const hasDemoData =
    collections.trips.some((t) => t.is_demo) || collections.places.some((p) => p.is_demo);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F211F] flex flex-col">
      {/* Desktop Top Navigation Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 backdrop-blur-sm border-b border-[#E6E2DA]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigateSection('home')}
            className="text-base md:text-lg font-semibold tracking-tight text-[#1F211F] whitespace-nowrap shrink-0"
          >
            Our Trips
          </button>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                ['home', 'Inicio'],
                ['trips', 'Mis viajes'],
                ['explore', 'Explorar'],
                ['profile', 'Perfil'],
              ] as const
            ).map(([key, label]) => {
              const active = section === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => navigateSection(key)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-[#1F211F] border-[#556B50]'
                      : 'text-[#6E716B] hover:text-[#1F211F] border-transparent'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleOpenCreateTrip}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] bg-[#556B50] hover:bg-[#445740] text-white text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo viaje</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 md:py-10 pb-24 md:pb-14">
        {section === 'home' && (
          <HomeView
            user={currentUserProfile}
            trips={collections.trips}
            activities={collections.activities}
            bookings={collections.bookings}
            tasks={collections.tasks}
            onOpenTrip={openTrip}
            onCreateTrip={handleOpenCreateTrip}
            onToggleTask={(task) => handleUpdateTask(task.id, { completed: !task.completed })}
            onNavigate={(next) => navigateSection(next)}
          />
        )}

        {section === 'trips' && !activeTrip && (
          <TripsListView
            trips={collections.trips}
            activities={collections.activities}
            bookings={collections.bookings}
            tasks={collections.tasks}
            onOpenTrip={openTrip}
            onCreateTrip={handleOpenCreateTrip}
            onEditTrip={handleOpenEditTrip}
            onDeleteTrip={handleDeleteTrip}
          />
        )}

        {section === 'trips' && activeTrip && (
          <TripDetailView
            trip={activeTrip}
            isOwner={isOwner}
            initialTab={activeTripTab}
            travelPace={collections.preferences.travel_pace}
            activities={collections.activities}
            bookings={collections.bookings}
            places={collections.places}
            expenses={collections.expenses}
            tasks={collections.tasks}
            onBack={() => setActiveTripId(null)}
            onEditTrip={handleOpenEditTrip}
            onDeleteTrip={handleDeleteTrip}
            onUpdateTripBudget={handleUpdateTripBudget}
            onCreateActivity={(p) => handleCreateActivity(p, false)}
            onUpdateActivity={handleUpdateActivity}
            onDeleteActivity={handleDeleteActivity}
            onCreateBooking={handleCreateBooking}
            onUpdateBooking={handleUpdateBooking}
            onDeleteBooking={handleDeleteBooking}
            onCreatePlace={handleCreatePlace}
            onUpdatePlace={handleUpdatePlace}
            onDeletePlace={handleDeletePlace}
            onCreateExpense={handleCreateExpense}
            onUpdateExpense={handleUpdateExpense}
            onDeleteExpense={handleDeleteExpense}
            onCreateTask={handleCreateTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onNotify={notify}
          />
        )}

        {section === 'explore' && (
          <PlacesTab
            trips={collections.trips}
            places={collections.places}
            onCreatePlace={handleCreatePlace}
            onUpdatePlace={handleUpdatePlace}
            onDeletePlace={handleDeletePlace}
            onAddPlaceToItinerary={async (place, targetTripId, date, startTime) => {
              await handleCreateActivity(
                placeToActivityPayload(place, targetTripId, date, startTime),
                true
              );
              notify('success', `"${place.name}" añadido al itinerario.`);
            }}
          />
        )}

        {section === 'profile' && (
          <ProfileView
            user={currentUserProfile}
            household={collections.household}
            isOwner={isOwner}
            members={collections.members}
            preferences={collections.preferences}
            hasDemoData={hasDemoData}
            onSavePreferences={handleSavePreferences}
            onUpdateName={handleUpdateName}
            onUpdatePartnerEmail={handleUpdatePartnerEmail}
            onLoadDemo={handleLoadDemo}
            onClearDemo={handleClearDemo}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FAF8F5]/95 backdrop-blur-md border-t border-[#E6E2DA]"
      >
        <div className="grid grid-cols-4 h-16">
          {(
            [
              { id: 'home', label: 'Inicio', icon: Home },
              { id: 'trips', label: 'Viajes', icon: Map },
              { id: 'explore', label: 'Explorar', icon: Compass },
              { id: 'profile', label: 'Perfil', icon: User },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateSection(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active ? 'text-[#556B50]' : 'text-[#6E716B]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.75} />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Trip Create / Edit Modal */}
      <TripFormModal
        open={tripModalOpen}
        onClose={() => setTripModalOpen(false)}
        initialTrip={editingTrip}
        preferences={collections.preferences}
        onSave={handleSaveTrip}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export function App() {
  return (
    <AppErrorBoundary
      onSignOut={() => {
        void dataService.logout();
      }}
    >
      <OurTripsApp />
    </AppErrorBoundary>
  );
}

export default App;
