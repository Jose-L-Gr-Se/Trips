import React, { useMemo, useState } from 'react';
import { Calendar, MapPin, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import type { Activity, Booking, TaskItem, Trip, TripTimeStatus } from '../types';
import {
  computeTripOrganizationPercent,
  formatCurrency,
  formatDateRange,
  getDaysUntil,
  getTripTimeStatus,
} from '../lib/utils';
import { ConfirmDialog, EditorialImage, EmptyState, inputClass } from './ui';

interface TripsListViewProps {
  trips: Trip[];
  activities: Activity[];
  bookings: Booking[];
  tasks: TaskItem[];
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onCreateTrip: () => void;
  onEditTrip: (trip: Trip) => void;
  onDeleteTrip: (tripId: string) => Promise<void>;
}

type FilterOption = 'todos' | TripTimeStatus;

export const TripsListView: React.FC<TripsListViewProps> = ({
  trips,
  activities,
  bookings,
  tasks,
  onOpenTrip,
  onCreateTrip,
  onEditTrip,
  onDeleteTrip,
}) => {
  const [filter, setFilter] = useState<FilterOption>('todos');
  const [query, setQuery] = useState('');
  const [deletingTrip, setDeletingTrip] = useState<Trip | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const counts = useMemo(() => {
    const res = { todos: trips.length, actual: 0, futuro: 0, pasado: 0 };
    for (const t of trips) {
      res[getTripTimeStatus(t)] += 1;
    }
    return res;
  }, [trips]);

  const filteredTrips = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trips
      .filter((t) => (filter === 'todos' ? true : getTripTimeStatus(t) === filter))
      .filter((t) =>
        q
          ? t.name.toLowerCase().includes(q) ||
            t.destination.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q)
          : true
      )
      .sort((a, b) => {
        // Order: current first, then upcoming ascending, then past descending
        const sa = getTripTimeStatus(a);
        const sb = getTripTimeStatus(b);
        const rank = { actual: 0, futuro: 1, pasado: 2 };
        if (rank[sa] !== rank[sb]) return rank[sa] - rank[sb];
        if (sa === 'pasado') return b.start_date.localeCompare(a.start_date);
        return a.start_date.localeCompare(b.start_date);
      });
  }, [trips, filter, query]);

  const confirmDelete = async () => {
    if (!deletingTrip) return;
    setBusyDelete(true);
    try {
      await onDeleteTrip(deletingTrip.id);
      setDeletingTrip(null);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6E716B]">Archivo y planificación</p>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1F211F] mt-1">
            Mis viajes
          </h1>
          <p className="text-sm text-[#6E716B] mt-1">
            Organiza escapadas futuras, sigue el viaje actual y conserva el recuerdo de los pasados.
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

      {/* Filter bar + search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-xl overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              ['todos', `Todos (${counts.todos})`],
              ['actual', `Actuales (${counts.actual})`],
              ['futuro', `Futuros (${counts.futuro})`],
              ['pasado', `Pasados (${counts.pasado})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-white text-[#1F211F] shadow-xs'
                  : 'text-[#6E716B] hover:text-[#1F211F]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#8E918A] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre o destino..."
            className={`${inputClass} pl-10`}
          />
        </div>
      </div>

      {/* Trips Grid */}
      {filteredTrips.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-5 h-5" />}
          title={trips.length === 0 ? 'Todavía no hay viajes creados' : 'No hay viajes en esta vista'}
          description={
            trips.length === 0
              ? 'Empieza creando vuestro próximo destino para planificar el itinerario, las reservas y el presupuesto.'
              : 'Prueba otro filtro temporal o limpia el texto de búsqueda.'
          }
          actionLabel={trips.length === 0 ? 'Crear primer viaje' : 'Mostrar todos'}
          onAction={() => {
            if (trips.length === 0) {
              onCreateTrip();
            } else {
              setFilter('todos');
              setQuery('');
            }
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTrips.map((trip) => {
            const status = getTripTimeStatus(trip);
            const progress = computeTripOrganizationPercent(trip, tasks, bookings, activities);
            const daysLeft = getDaysUntil(trip.start_date);
            const statusLine =
              status === 'actual'
                ? 'En curso'
                : status === 'pasado'
                ? 'Finalizado'
                : daysLeft === 0
                ? 'Empieza hoy'
                : `En ${daysLeft} días`;

            return (
              <article
                key={trip.id}
                className="group bg-white border border-[#E6E2DA] hover:border-[#CFC9BD] rounded-2xl overflow-hidden flex flex-col transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenTrip(trip.id, 'resumen')}
                  className="aspect-[16/10] w-full overflow-hidden block text-left"
                >
                  <EditorialImage
                    src={trip.cover_image}
                    alt={trip.name}
                    fallbackTitle={trip.destination}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-medium ${
                          status === 'actual'
                            ? 'text-[#556B50]'
                            : status === 'futuro'
                            ? 'text-[#4A4D48]'
                            : 'text-[#8E918A]'
                        }`}
                      >
                        {statusLine}
                      </span>
                      <span className="text-[#6E716B] tabular-nums">{progress}% listo</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenTrip(trip.id, 'resumen')}
                      className="text-left block w-full mt-1.5"
                    >
                      <h2 className="text-lg font-semibold text-[#1F211F] group-hover:text-[#556B50] transition-colors leading-snug">
                        {trip.name}
                      </h2>
                    </button>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E716B] mt-2">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {trip.destination}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatDateRange(trip.start_date, trip.end_date)}
                      </span>
                    </div>

                    {trip.description && (
                      <p className="text-xs text-[#6E716B] mt-3 line-clamp-2 leading-relaxed">
                        {trip.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#F1EDE5]">
                    <div className="h-1.5 bg-[#F3F0EA] rounded-full overflow-hidden mb-3.5">
                      <div
                        className="h-full bg-[#556B50] rounded-full"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-[#4A4D48] tabular-nums">
                        <span className="font-semibold text-[#1F211F]">
                          {formatCurrency(trip.budget)}
                        </span>
                        <span aria-hidden="true" className="text-[#C8C3B8]">·</span>
                        <span className="inline-flex items-center gap-1 text-[#6E716B]">
                          <Users className="w-3.5 h-3.5" />
                          {trip.travelers_count}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTrip(trip)}
                          aria-label={`Editar ${trip.name}`}
                          className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#1F211F] hover:bg-[#F3F0EA] transition-colors flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTrip(trip)}
                          aria-label={`Eliminar ${trip.name}`}
                          className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#B43B32] hover:bg-[#FCF3F2] transition-colors flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTrip)}
        title="Eliminar viaje"
        description={
          deletingTrip
            ? `Se eliminará "${deletingTrip.name}" junto con su itinerario, reservas, presupuesto y tareas asociadas. Esta acción no se puede deshacer.`
            : ''
        }
        confirmLabel="Eliminar viaje"
        busy={busyDelete}
        onCancel={() => setDeletingTrip(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
};
