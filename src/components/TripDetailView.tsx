import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Hotel,
  MapPin,
  Navigation,
  Pencil,
  Plane,
  Trash2,
  Users,
} from 'lucide-react';
import {
  ACTIVITY_CATEGORY_LABELS,
  type Activity,
  type Booking,
  type Expense,
  type Place,
  type TaskItem,
  type TravelPace,
  type Trip,
} from '../types';
import {
  buildGoogleMapsSearchUrl,
  computeTripOrganizationPercent,
  formatCurrency,
  formatDateRange,
  formatDateShort,
  getDaysUntil,
  getTripDays,
  getTripTimeStatus,
} from '../lib/utils';
import { ConfirmDialog, EditorialImage } from './ui';
import { ItineraryTab } from './trip/ItineraryTab';
import { MapTab } from './trip/MapTab';
import { BookingsTab } from './trip/BookingsTab';
import { PlacesTab, placeToActivityPayload } from './trip/PlacesTab';
import { BudgetTab } from './trip/BudgetTab';
import { TasksTab } from './trip/TasksTab';

export type TripTabId =
  | 'resumen'
  | 'itinerario'
  | 'mapa'
  | 'reservas'
  | 'lugares'
  | 'presupuesto'
  | 'tareas';

interface TripDetailViewProps {
  trip: Trip;
  isOwner: boolean;
  initialTab?: TripTabId;
  travelPace: TravelPace;
  activities: Activity[];
  bookings: Booking[];
  places: Place[];
  expenses: Expense[];
  tasks: TaskItem[];
  onBack: () => void;
  onEditTrip: (trip: Trip) => void;
  onDeleteTrip: (tripId: string) => Promise<void>;
  onUpdateTripBudget: (tripId: string, budget: number) => Promise<void>;
  onCreateActivity: (payload: Partial<Activity>) => Promise<void>;
  onUpdateActivity: (id: string, payload: Partial<Activity>) => Promise<void>;
  onDeleteActivity: (id: string) => Promise<void>;
  onCreateBooking: (payload: Partial<Booking>) => Promise<void>;
  onUpdateBooking: (id: string, payload: Partial<Booking>) => Promise<void>;
  onDeleteBooking: (id: string) => Promise<void>;
  onCreatePlace: (payload: Partial<Place>) => Promise<void>;
  onUpdatePlace: (id: string, payload: Partial<Place>) => Promise<void>;
  onDeletePlace: (id: string) => Promise<void>;
  onCreateExpense: (payload: Partial<Expense>) => Promise<void>;
  onUpdateExpense: (id: string, payload: Partial<Expense>) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onCreateTask: (payload: Partial<TaskItem>) => Promise<void>;
  onUpdateTask: (id: string, payload: Partial<TaskItem>) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const TABS: Array<{ id: TripTabId; label: string }> = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'itinerario', label: 'Itinerario' },
  { id: 'mapa', label: 'Mapa' },
  { id: 'reservas', label: 'Reservas' },
  { id: 'lugares', label: 'Lugares' },
  { id: 'presupuesto', label: 'Presupuesto' },
  { id: 'tareas', label: 'Tareas' },
];

export const TripDetailView: React.FC<TripDetailViewProps> = ({
  trip,
  isOwner,
  initialTab = 'resumen',
  travelPace,
  activities,
  bookings,
  places,
  expenses,
  tasks,
  onBack,
  onEditTrip,
  onDeleteTrip,
  onUpdateTripBudget,
  onCreateActivity,
  onUpdateActivity,
  onDeleteActivity,
  onCreateBooking,
  onUpdateBooking,
  onDeleteBooking,
  onCreatePlace,
  onUpdatePlace,
  onDeletePlace,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<TripTabId>(initialTab);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingTrip, setDeletingTrip] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [trip.id, initialTab]);

  const tripActivities = useMemo(
    () =>
      activities
        .filter((a) => a.trip_id === trip.id)
        .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`)),
    [activities, trip.id]
  );
  const tripBookings = useMemo(
    () => bookings.filter((b) => b.trip_id === trip.id),
    [bookings, trip.id]
  );
  const tripPlaces = useMemo(
    () => places.filter((p) => p.trip_id === trip.id),
    [places, trip.id]
  );
  const tripExpenses = useMemo(
    () => expenses.filter((e) => e.trip_id === trip.id),
    [expenses, trip.id]
  );
  const tripTasks = useMemo(
    () => tasks.filter((t) => t.trip_id === trip.id),
    [tasks, trip.id]
  );

  const progress = computeTripOrganizationPercent(trip, tasks, bookings, activities);
  const totalDays = Math.max(1, getTripDays(trip.start_date, trip.end_date).length);
  const actualSpent = tripExpenses.reduce((acc, e) => acc + (e.actual_amount || 0), 0);
  const pendingTasks = tripTasks.filter((t) => !t.completed);
  const nextActivities = tripActivities.filter((a) => !a.completed).slice(0, 5);
  const status = getTripTimeStatus(trip);
  const daysLeft = getDaysUntil(trip.start_date);

  const statusText =
    status === 'actual'
      ? 'Viaje en curso'
      : status === 'pasado'
      ? 'Viaje completado'
      : daysLeft === 0
      ? 'Empieza hoy'
      : `Faltan ${daysLeft} días`;

  const handleAddPlaceToItinerary = async (
    place: Place,
    targetTripId: string,
    date: string,
    startTime: string
  ) => {
    await onCreateActivity(placeToActivityPayload(place, targetTripId, date, startTime));
    onNotify('success', `"${place.name}" añadido al itinerario (${formatDateShort(date)} · ${startTime}).`);
  };

  const handleConfirmDeleteTrip = async () => {
    setDeletingTrip(true);
    try {
      await onDeleteTrip(trip.id);
      setConfirmDelete(false);
    } finally {
      setDeletingTrip(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top breadcrumb & quick actions */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#4A4D48] hover:text-[#1F211F] min-h-[40px] pr-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Mis viajes</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEditTrip(trip)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] bg-white hover:bg-[#F3F0EA] text-[#1F211F] border border-[#DDD8CE] text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Editar</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label="Eliminar viaje"
            className="p-2 min-h-[40px] min-w-[40px] bg-white hover:bg-[#FCF3F2] text-[#6E716B] hover:text-[#B43B32] border border-[#DDD8CE] rounded-lg flex items-center justify-center transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Editorial Trip Banner */}
      <section className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
        <div className="relative h-48 sm:h-64 w-full">
          <EditorialImage
            src={trip.cover_image}
            alt={trip.name}
            fallbackTitle={trip.destination}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1F211F]/80 via-[#1F211F]/25 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 sm:bottom-6 sm:left-7 sm:right-7 text-white">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-white/85">
              <span>{statusText}</span>
              <span aria-hidden="true">·</span>
              <span>{trip.destination}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{totalDays} {totalDays === 1 ? 'día' : 'días'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-1">
              {trip.name}
            </h1>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="px-3 sm:px-5 border-t border-[#E6E2DA] overflow-x-auto no-scrollbar">
          <nav aria-label="Secciones del viaje" className="flex items-center gap-1">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3.5 py-3.5 min-h-[46px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#1F211F]'
                      : 'text-[#6E716B] hover:text-[#1F211F]'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span className="absolute inset-x-3 bottom-0 h-[2px] bg-[#556B50] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </section>

      {/* Active Tab Content */}
      {activeTab === 'resumen' && (
        <div className="space-y-8">
          {/* Clean 4-column trip facts strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5">
              <span className="text-xs text-[#6E716B] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Fechas
              </span>
              <p className="text-sm sm:text-base font-semibold text-[#1F211F] mt-1.5 tabular-nums">
                {formatDateRange(trip.start_date, trip.end_date)}
              </p>
              <p className="text-xs text-[#6E716B] mt-0.5 tabular-nums">
                {totalDays} jornadas · {trip.travelers_count} viajeros
              </p>
            </div>

            <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5">
              <span className="text-xs text-[#6E716B]">Presupuesto</span>
              <p className="text-sm sm:text-base font-semibold text-[#1F211F] mt-1.5 tabular-nums">
                {formatCurrency(actualSpent)} / {formatCurrency(trip.budget)}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('presupuesto')}
                className="text-xs font-medium text-[#556B50] hover:text-[#445740] mt-0.5"
              >
                Gestionar gastos
              </button>
            </div>

            <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5">
              <span className="text-xs text-[#6E716B]">Organización</span>
              <p className="text-sm sm:text-base font-semibold text-[#1F211F] mt-1.5 tabular-nums">
                {progress}% completado
              </p>
              <div className="h-1.5 bg-[#F3F0EA] rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-[#556B50] rounded-full"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5">
              <span className="text-xs text-[#6E716B] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Resumen rápido
              </span>
              <p className="text-sm sm:text-base font-semibold text-[#1F211F] mt-1.5 tabular-nums">
                {tripActivities.length} planes · {tripBookings.length} reservas
              </p>
              <p className="text-xs text-[#6E716B] mt-0.5 tabular-nums">
                {tripPlaces.length} lugares · {pendingTasks.length} tareas pendientes
              </p>
            </div>
          </div>

          {/* Logistics & description */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#E6E2DA] rounded-2xl p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[#1F211F]">Detalles del viaje</h2>
                <p className="text-sm text-[#4A4D48] mt-2 leading-relaxed">
                  {trip.description || 'Sin descripción añadida todavía.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5 border-t border-[#EEEAE2]">
                <div>
                  <span className="text-xs font-medium text-[#6E716B] flex items-center gap-1.5">
                    <Hotel className="w-3.5 h-3.5 text-[#556B50]" />
                    Alojamiento
                  </span>
                  <p className="text-sm font-semibold text-[#1F211F] mt-1">
                    {trip.accommodation_name || 'Por definir'}
                  </p>
                  {trip.accommodation_address && (
                    <div className="mt-1 space-y-1">
                      <p className="text-xs text-[#6E716B]">{trip.accommodation_address}</p>
                      <a
                        href={buildGoogleMapsSearchUrl(
                          `${trip.accommodation_name}, ${trip.accommodation_address}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#556B50] hover:text-[#445740]"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>Abrir en Google Maps</span>
                      </a>
                    </div>
                  )}
                </div>

                <div>
                  <span className="text-xs font-medium text-[#6E716B] flex items-center gap-1.5">
                    <Plane className="w-3.5 h-3.5 text-[#556B50]" />
                    Transporte
                  </span>
                  <p className="text-sm font-semibold text-[#1F211F] mt-1">
                    {trip.transport_mode || 'Por definir'}
                  </p>
                </div>
              </div>

              {trip.notes && (
                <div className="pt-5 border-t border-[#EEEAE2]">
                  <span className="text-xs font-medium text-[#6E716B]">Notas compartidas</span>
                  <p className="text-sm text-[#4A4D48] mt-1.5 leading-relaxed whitespace-pre-line">
                    {trip.notes}
                  </p>
                </div>
              )}
            </div>

            {/* Right column: Pending tasks & upcoming activities */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-[#1F211F]">Tareas pendientes</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tareas')}
                    className="text-xs font-medium text-[#556B50] hover:text-[#445740]"
                  >
                    Ver todas
                  </button>
                </div>

                {pendingTasks.length === 0 ? (
                  <p className="text-xs text-[#6E716B] py-3">
                    No quedan tareas pendientes en este viaje.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F1EDE5]">
                    {pendingTasks.slice(0, 4).map((t) => (
                      <div key={t.id} className="py-2.5 flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => onUpdateTask(t.id, { completed: true })}
                          aria-label={`Completar ${t.title}`}
                          className="mt-0.5 w-4 h-4 rounded border border-[#CFCAC0] hover:border-[#556B50] flex items-center justify-center shrink-0"
                        >
                          {t.completed && <Check className="w-3 h-3 text-[#556B50]" />}
                        </button>
                        <div className="min-w-0">
                          <p className="text-sm text-[#1F211F] leading-snug">{t.title}</p>
                          {t.due_date && (
                            <p className="text-xs text-[#6E716B] tabular-nums mt-0.5">
                              Límite {formatDateShort(t.due_date)}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-[#1F211F]">Próximas actividades</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('itinerario')}
                    className="text-xs font-medium text-[#556B50] hover:text-[#445740]"
                  >
                    Abrir itinerario
                  </button>
                </div>

                {nextActivities.length === 0 ? (
                  <p className="text-xs text-[#6E716B] py-3">
                    Aún no hay actividades planificadas en el itinerario.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F1EDE5]">
                    {nextActivities.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setActiveTab('itinerario')}
                        className="w-full text-left py-2.5 hover:bg-[#FAF8F5] transition-colors rounded-lg px-1 -mx-1"
                      >
                        <div className="flex items-center gap-2 text-xs text-[#6E716B] tabular-nums">
                          <Clock className="w-3 h-3 text-[#556B50]" />
                          <span>
                            {formatDateShort(a.date)} · {a.start_time}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{ACTIVITY_CATEGORY_LABELS[a.category]}</span>
                        </div>
                        <p className="text-sm font-medium text-[#1F211F] mt-0.5 truncate">
                          {a.title}
                        </p>
                        {a.address && (
                          <p className="text-xs text-[#8E918A] mt-0.5 truncate flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            {a.address}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'itinerario' && (
        <ItineraryTab
          trip={trip}
          activities={tripActivities}
          travelPace={travelPace}
          onCreateActivity={onCreateActivity}
          onUpdateActivity={onUpdateActivity}
          onDeleteActivity={onDeleteActivity}
        />
      )}

      {activeTab === 'mapa' && (
        <MapTab
          trip={trip}
          activities={tripActivities}
          places={tripPlaces}
          bookings={tripBookings}
        />
      )}

      {activeTab === 'reservas' && (
        <BookingsTab
          trip={trip}
          bookings={tripBookings}
          isOwner={isOwner}
          onCreateBooking={onCreateBooking}
          onUpdateBooking={onUpdateBooking}
          onDeleteBooking={onDeleteBooking}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'lugares' && (
        <PlacesTab
          trip={trip}
          places={tripPlaces}
          onCreatePlace={onCreatePlace}
          onUpdatePlace={onUpdatePlace}
          onDeletePlace={onDeletePlace}
          onAddPlaceToItinerary={handleAddPlaceToItinerary}
        />
      )}

      {activeTab === 'presupuesto' && (
        <BudgetTab
          trip={trip}
          expenses={tripExpenses}
          onCreateExpense={onCreateExpense}
          onUpdateExpense={onUpdateExpense}
          onDeleteExpense={onDeleteExpense}
          onUpdateTripBudget={(b) => onUpdateTripBudget(trip.id, b)}
        />
      )}

      {activeTab === 'tareas' && (
        <TasksTab
          trip={trip}
          tasks={tripTasks}
          onCreateTask={onCreateTask}
          onUpdateTask={onUpdateTask}
          onDeleteTask={onDeleteTask}
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar viaje"
        description={`Se eliminará "${trip.name}" junto con todo su itinerario, reservas, presupuesto y tareas. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar viaje"
        busy={deletingTrip}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleConfirmDeleteTrip}
      />
    </div>
  );
};
