import React from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  MapPin,
  Plus,
  Ticket,
} from 'lucide-react';
import {
  BOOKING_CATEGORY_LABELS,
  BOOKING_STATUS_LABELS,
  type Activity,
  type Booking,
  type TaskItem,
  type Trip,
  type UserProfile,
} from '../types';
import {
  computeTripOrganizationPercent,
  formatCurrency,
  formatDateRange,
  formatDateShort,
  getDaysUntil,
  getTripTimeStatus,
} from '../lib/utils';
import { EditorialImage, EmptyState } from './ui';

interface HomeViewProps {
  user: UserProfile;
  trips: Trip[];
  activities: Activity[];
  bookings: Booking[];
  tasks: TaskItem[];
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onCreateTrip: () => void;
  onToggleTask: (task: TaskItem) => void;
  onNavigate: (section: 'trips' | 'explore' | 'profile') => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  user,
  trips,
  activities,
  bookings,
  tasks,
  onOpenTrip,
  onCreateTrip,
  onToggleTask,
  onNavigate,
}) => {
  // Featured trip: prefer next upcoming trip, then current active trip, then most recent
  const upcomingTrips = trips
    .filter((t) => getTripTimeStatus(t) === 'futuro')
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const currentTrips = trips.filter((t) => getTripTimeStatus(t) === 'actual');
  const featuredTrip = upcomingTrips[0] || currentTrips[0] || trips[trips.length - 1] || null;

  const tripNameMap = new Map(trips.map((t) => [t.id, t.name]));

  const pendingTasks = tasks
    .filter((t) => !t.completed)
    .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
    .slice(0, 6);

  const upcomingBookings = bookings
    .filter((b) => b.status !== 'cancelada')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 5);

  const featuredProgress = featuredTrip
    ? computeTripOrganizationPercent(featuredTrip, tasks, bookings, activities)
    : 0;

  const featuredDaysLeft = featuredTrip ? getDaysUntil(featuredTrip.start_date) : 0;
  const featuredStatus = featuredTrip ? getTripTimeStatus(featuredTrip) : 'futuro';

  const countdownLabel = (() => {
    if (!featuredTrip) return '';
    if (featuredStatus === 'actual') return 'En curso ahora';
    if (featuredStatus === 'pasado') return 'Viaje completado';
    if (featuredDaysLeft === 0) return 'Empieza hoy';
    if (featuredDaysLeft === 1) return 'Falta 1 día';
    return `Faltan ${featuredDaysLeft} días`;
  })();

  return (
    <div className="space-y-10">
      {/* Quiet editorial greeting row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6E716B]">Inicio</p>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1F211F] mt-1">
            Hola, {user.name}
          </h1>
          <p className="text-sm text-[#6E716B] mt-1">
            {trips.length === 0
              ? 'Vuestro cuaderno de viajes está listo para el primer destino.'
              : `${trips.length} ${trips.length === 1 ? 'viaje guardado' : 'viajes guardados'} · ${pendingTasks.length} ${pendingTasks.length === 1 ? 'tarea pendiente' : 'tareas pendientes'}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateTrip}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo viaje</span>
        </button>
      </div>

      {/* Featured Upcoming Trip */}
      {featuredTrip ? (
        <section className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 relative min-h-[240px] sm:min-h-[300px] lg:min-h-[360px]">
            <EditorialImage
              src={featuredTrip.cover_image}
              alt={featuredTrip.name}
              fallbackTitle={featuredTrip.destination}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#556B50] font-medium">
                <span>{featuredStatus === 'actual' ? 'Viaje en curso' : 'Próximo viaje'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{countdownLabel}</span>
              </div>

              <h2 className="text-2xl font-semibold tracking-tight text-[#1F211F] mt-2">
                {featuredTrip.name}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#4A4D48] mt-2.5">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#6E716B]" />
                  {featuredTrip.destination}
                </span>
                <span aria-hidden="true" className="text-[#C8C3B8]">·</span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#6E716B]" />
                  {formatDateRange(featuredTrip.start_date, featuredTrip.end_date)}
                </span>
              </div>

              {featuredTrip.description && (
                <p className="text-sm text-[#6E716B] mt-4 leading-relaxed line-clamp-3">
                  {featuredTrip.description}
                </p>
              )}

              {/* Organization progress */}
              <div className="mt-6 pt-5 border-t border-[#EEEAE2]">
                <div className="flex items-baseline justify-between text-xs mb-2">
                  <span className="font-medium text-[#4A4D48]">Organización del viaje</span>
                  <span className="font-semibold text-[#1F211F] tabular-nums">{featuredProgress}%</span>
                </div>
                <div className="h-2 bg-[#F3F0EA] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#556B50] rounded-full transition-all duration-300"
                    style={{ width: `${featuredProgress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-[#6E716B] mt-3 tabular-nums">
                  <span>
                    {activities.filter((a) => a.trip_id === featuredTrip.id).length} actividades
                  </span>
                  <span>
                    {bookings.filter((b) => b.trip_id === featuredTrip.id && b.status === 'confirmada').length} reservas confirmadas
                  </span>
                  <span>{formatCurrency(featuredTrip.budget)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 mt-6 pt-5 border-t border-[#EEEAE2]">
              <button
                type="button"
                onClick={() => onOpenTrip(featuredTrip.id, 'resumen')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#1F211F] hover:bg-[#343734] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
              >
                <span>Abrir viaje</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenTrip(featuredTrip.id, 'itinerario')}
                className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] bg-white hover:bg-[#F3F0EA] text-[#1F211F] border border-[#DDD8CE] text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
              >
                Ver itinerario
              </button>
            </div>
          </div>
        </section>
      ) : (
        <EmptyState
          icon={<Calendar className="w-5 h-5" />}
          title="Aún no tenéis ningún viaje creado"
          description="Crea vuestro primer destino para empezar a organizar el itinerario por días, reservas, lugares y presupuesto."
          actionLabel="Crear primer viaje"
          onAction={onCreateTrip}
        />
      )}

      {/* Two-column editorial overview: Pending Tasks & Upcoming Bookings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Pending tasks */}
        <section className="lg:col-span-6">
          <div className="flex items-baseline justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-[#1F211F] tracking-tight">
                Tareas pendientes
              </h2>
              <p className="text-xs text-[#6E716B] mt-0.5">
                Marca las gestiones que ya tengáis resueltas.
              </p>
            </div>
            {featuredTrip && (
              <button
                type="button"
                onClick={() => onOpenTrip(featuredTrip.id, 'tareas')}
                className="text-xs font-medium text-[#556B50] hover:text-[#445740] whitespace-nowrap"
              >
                Ver checklist
              </button>
            )}
          </div>

          <div className="bg-white border border-[#E6E2DA] rounded-2xl divide-y divide-[#EEEAE2]">
            {pendingTasks.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm font-medium text-[#1F211F]">Todo al día</p>
                <p className="text-xs text-[#6E716B] mt-1">
                  No hay tareas pendientes en vuestros viajes activos.
                </p>
              </div>
            ) : (
              pendingTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-start gap-3.5 px-4 sm:px-5 py-3.5 hover:bg-[#FAF8F5] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task)}
                    aria-label={`Completar tarea ${task.title}`}
                    className="mt-0.5 w-5 h-5 rounded-md border border-[#CFCAC0] hover:border-[#556B50] flex items-center justify-center shrink-0 transition-colors"
                  >
                    {task.completed && <Check className="w-3.5 h-3.5 text-[#556B50]" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenTrip(task.trip_id, 'tareas')}
                      className="text-left text-sm font-medium text-[#1F211F] hover:text-[#556B50] transition-colors block truncate w-full"
                    >
                      {task.title}
                    </button>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#6E716B] mt-0.5">
                      <span className="truncate max-w-[180px]">
                        {tripNameMap.get(task.trip_id) || 'Viaje'}
                      </span>
                      {task.due_date && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Límite {formatDateShort(task.due_date)}</span>
                        </>
                      )}
                      {task.category && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{task.category}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Upcoming bookings */}
        <section className="lg:col-span-6">
          <div className="flex items-baseline justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-[#1F211F] tracking-tight">
                Próximas reservas
              </h2>
              <p className="text-xs text-[#6E716B] mt-0.5">
                Alojamientos, vuelos, trenes y mesas confirmadas o pendientes.
              </p>
            </div>
            {featuredTrip && (
              <button
                type="button"
                onClick={() => onOpenTrip(featuredTrip.id, 'reservas')}
                className="text-xs font-medium text-[#556B50] hover:text-[#445740] whitespace-nowrap"
              >
                Ver reservas
              </button>
            )}
          </div>

          <div className="bg-white border border-[#E6E2DA] rounded-2xl divide-y divide-[#EEEAE2]">
            {upcomingBookings.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <Ticket className="w-5 h-5 text-[#8E918A] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#1F211F]">Sin reservas registradas</p>
                <p className="text-xs text-[#6E716B] mt-1">
                  Guarda vuelos, hoteles y entradas dentro de cada viaje.
                </p>
              </div>
            ) : (
              upcomingBookings.map((booking) => (
                <button
                  key={booking.id}
                  type="button"
                  onClick={() => onOpenTrip(booking.trip_id, 'reservas')}
                  className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-[#FAF8F5] transition-colors flex items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1F211F] truncate">{booking.name}</p>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#6E716B] mt-0.5">
                      <span>{BOOKING_CATEGORY_LABELS[booking.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatDateShort(booking.date)}
                        {booking.time ? `, ${booking.time}` : ''}
                      </span>
                      {booking.booking_code && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#4A4D48]">{booking.booking_code}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-medium block ${
                        booking.status === 'confirmada' ? 'text-[#445740]' : 'text-[#9A6316]'
                      }`}
                    >
                      {BOOKING_STATUS_LABELS[booking.status]}
                    </span>
                    {booking.price > 0 && (
                      <span className="text-xs text-[#6E716B] tabular-nums block mt-0.5">
                        {formatCurrency(booking.price)}
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Other trips quick strip */}
      {trips.length > 1 && (
        <section>
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-lg font-semibold text-[#1F211F] tracking-tight">
              Otros viajes en vuestro cuaderno
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('trips')}
              className="text-xs font-medium text-[#556B50] hover:text-[#445740] whitespace-nowrap"
            >
              Ver todos
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {trips
              .filter((t) => t.id !== featuredTrip?.id)
              .slice(0, 3)
              .map((trip) => {
                const status = getTripTimeStatus(trip);
                const statusText =
                  status === 'actual' ? 'En curso' : status === 'futuro' ? 'Próximo' : 'Pasado';
                return (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => onOpenTrip(trip.id, 'resumen')}
                    className="group text-left bg-white border border-[#E6E2DA] hover:border-[#CFC9BD] rounded-2xl overflow-hidden transition-colors flex flex-col"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden">
                      <EditorialImage
                        src={trip.cover_image}
                        alt={trip.name}
                        fallbackTitle={trip.destination}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#6E716B]">
                          <span className={status === 'actual' ? 'text-[#556B50] font-medium' : ''}>
                            {statusText}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{trip.destination}</span>
                        </div>
                        <h3 className="text-base font-semibold text-[#1F211F] mt-1 group-hover:text-[#556B50] transition-colors">
                          {trip.name}
                        </h3>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#6E716B] mt-4 pt-3 border-t border-[#F1EDE5] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatDateRange(trip.start_date, trip.end_date)}
                        </span>
                        <span className="font-medium text-[#1F211F]">
                          {formatCurrency(trip.budget)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
          </div>
        </section>
      )}
    </div>
  );
};
