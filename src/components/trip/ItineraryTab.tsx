import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ACTIVITY_CATEGORY_LABELS,
  type Activity,
  type ActivityCategory,
  type TravelPace,
  type Trip,
} from '../../types';
import {
  analyzeDaySchedule,
  buildGoogleMapsSearchUrl,
  formatCurrency,
  formatDateLong,
  formatDateShort,
  formatDuration,
  getTripDays,
  minutesToTime,
  safeExternalUrl,
  timeToMinutes,
} from '../../lib/utils';
import { ConfirmDialog, EmptyState, Modal, inputClass, labelClass } from '../ui';

interface ItineraryTabProps {
  trip: Trip;
  activities: Activity[];
  travelPace: TravelPace;
  onCreateActivity: (payload: Partial<Activity>) => Promise<void>;
  onUpdateActivity: (id: string, payload: Partial<Activity>) => Promise<void>;
  onDeleteActivity: (id: string) => Promise<void>;
}

const CATEGORIES: ActivityCategory[] = [
  'turismo',
  'restaurantes',
  'transporte',
  'alojamiento',
  'actividades',
  'descanso',
];

export const ItineraryTab: React.FC<ItineraryTabProps> = ({
  trip,
  activities,
  travelPace,
  onCreateActivity,
  onUpdateActivity,
  onDeleteActivity,
}) => {
  const tripDays = useMemo(() => {
    const base = getTripDays(trip.start_date, trip.end_date);
    const extraDates = activities
      .map((a) => a.date)
      .filter((d) => d && !base.includes(d));
    return Array.from(new Set([...base, ...extraDates])).sort();
  }, [trip.start_date, trip.end_date, activities]);

  const [selectedDay, setSelectedDay] = useState<string>(tripDays[0] || trip.start_date);
  const [categoryFilter, setCategoryFilter] = useState<'todas' | ActivityCategory>('todas');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState<Activity | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  // Activity form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(selectedDay);
  const [startTime, setStartTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [address, setAddress] = useState('');
  const [price, setPrice] = useState(0);
  const [category, setCategory] = useState<ActivityCategory>('turismo');
  const [externalUrl, setExternalUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (tripDays.length > 0 && !tripDays.includes(selectedDay)) {
      setSelectedDay(tripDays[0]);
    }
  }, [tripDays, selectedDay]);

  const dayActivitiesAll = useMemo(
    () =>
      activities
        .filter((a) => a.date === selectedDay)
        .sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)),
    [activities, selectedDay]
  );

  const visibleActivities = useMemo(
    () =>
      categoryFilter === 'todas'
        ? dayActivitiesAll
        : dayActivitiesAll.filter((a) => a.category === categoryFilter),
    [dayActivitiesAll, categoryFilter]
  );

  const dayWarnings = useMemo(
    () => analyzeDaySchedule(dayActivitiesAll, travelPace),
    [dayActivitiesAll, travelPace]
  );

  const warningsByDay = useMemo(() => {
    const map = new Map<string, { hasWarning: boolean; count: number }>();
    for (const d of tripDays) {
      const list = activities.filter((a) => a.date === d);
      const analysis = analyzeDaySchedule(list, travelPace);
      map.set(d, {
        hasWarning: analysis.overlapPairs.length > 0 || analysis.isOverloaded,
        count: list.length,
      });
    }
    return map;
  }, [tripDays, activities, travelPace]);

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setDate(selectedDay || trip.start_date);
    // Suggest next available hour
    if (dayActivitiesAll.length > 0) {
      const last = dayActivitiesAll[dayActivitiesAll.length - 1];
      const nextMin = Math.min(22 * 60, timeToMinutes(last.start_time) + (last.duration_minutes || 60) + 15);
      setStartTime(minutesToTime(nextMin));
    } else {
      setStartTime('09:30');
    }
    setDurationMinutes(90);
    setAddress('');
    setPrice(0);
    setCategory('turismo');
    setExternalUrl('');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (act: Activity) => {
    setEditing(act);
    setTitle(act.title);
    setDescription(act.description);
    setDate(act.date);
    setStartTime(act.start_time || '10:00');
    setDurationMinutes(act.duration_minutes || 60);
    setAddress(act.address);
    setPrice(act.price || 0);
    setCategory(act.category);
    setExternalUrl(act.external_url);
    setNotes(act.notes);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) {
      setFormError('Indica al menos el nombre de la actividad y el día.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload: Partial<Activity> = {
        trip_id: trip.id,
        title: title.trim(),
        description: description.trim(),
        date,
        start_time: startTime || '10:00',
        duration_minutes: Math.max(5, Number(durationMinutes) || 60),
        address: address.trim(),
        price: Math.max(0, Number(price) || 0),
        category,
        external_url: externalUrl.trim(),
        notes: notes.trim(),
      };
      if (editing) {
        await onUpdateActivity(editing.id, payload);
      } else {
        await onCreateActivity(payload);
      }
      setSelectedDay(date);
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar la actividad.');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveDay = async (act: Activity, nextDate: string) => {
    if (nextDate === act.date) return;
    await onUpdateActivity(act.id, { date: nextDate });
  };

  const handleToggleCompleted = async (act: Activity) => {
    await onUpdateActivity(act.id, { completed: !act.completed });
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await onDeleteActivity(deleting.id);
      setDeleting(null);
    } finally {
      setBusyDelete(false);
    }
  };

  const selectedDayIndex = tripDays.indexOf(selectedDay);
  const totalDayCost = dayActivitiesAll.reduce((acc, a) => acc + (a.price || 0), 0);

  return (
    <div className="space-y-6">
      {/* Horizontal day agenda picker */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {tripDays.map((dayIso, idx) => {
            const active = dayIso === selectedDay;
            const meta = warningsByDay.get(dayIso);
            return (
              <button
                key={dayIso}
                type="button"
                onClick={() => setSelectedDay(dayIso)}
                className={`px-3.5 py-2.5 min-h-[54px] rounded-xl border text-left transition-colors shrink-0 ${
                  active
                    ? 'bg-[#1F211F] text-white border-[#1F211F]'
                    : 'bg-white text-[#1F211F] border-[#E6E2DA] hover:border-[#CFC9BD]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`text-[11px] font-medium ${
                      active ? 'text-white/75' : 'text-[#6E716B]'
                    }`}
                  >
                    Día {idx + 1}
                  </span>
                  {meta?.hasWarning && (
                    <AlertTriangle
                      className={`w-3.5 h-3.5 ${active ? 'text-[#F0C87A]' : 'text-[#9A6316]'}`}
                    />
                  )}
                </div>
                <div className="flex items-baseline gap-2 mt-0.5 tabular-nums">
                  <span className="text-sm font-semibold whitespace-nowrap">
                    {formatDateShort(dayIso)}
                  </span>
                  <span
                    className={`text-[11px] ${
                      active ? 'text-white/70' : 'text-[#8E918A]'
                    }`}
                  >
                    {meta?.count || 0}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Añadir actividad</span>
        </button>
      </div>

      {/* Day summary header + category filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E6E2DA]">
        <div>
          <h2 className="text-lg font-semibold text-[#1F211F] capitalize">
            {selectedDayIndex >= 0 ? `Día ${selectedDayIndex + 1} · ` : ''}
            {formatDateLong(selectedDay)}
          </h2>
          <p className="text-xs text-[#6E716B] mt-0.5 tabular-nums">
            {dayActivitiesAll.length}{' '}
            {dayActivitiesAll.length === 1 ? 'actividad' : 'actividades'} ·{' '}
            {formatDuration(dayWarnings.totalMinutes)} planificadas
            {totalDayCost > 0 ? ` · ${formatCurrency(totalDayCost)} estimados` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-xl overflow-x-auto no-scrollbar max-w-full">
          <button
            type="button"
            onClick={() => setCategoryFilter('todas')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === 'todas'
                ? 'bg-white text-[#1F211F] shadow-xs'
                : 'text-[#6E716B] hover:text-[#1F211F]'
            }`}
          >
            Todas
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white text-[#1F211F] shadow-xs'
                  : 'text-[#6E716B] hover:text-[#1F211F]'
              }`}
            >
              {ACTIVITY_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {/* Smart schedule alerts: overlaps & overloaded day */}
      {(dayWarnings.overlapPairs.length > 0 || dayWarnings.isOverloaded) && (
        <div className="bg-[#FAF4E8] border border-[#E7D4B0] rounded-xl px-4 py-3.5 space-y-2">
          {dayWarnings.overlapPairs.length > 0 && (
            <div className="flex items-start gap-2.5 text-xs text-[#7D4F0F]">
              <AlertTriangle className="w-4 h-4 text-[#9A6316] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Posible solapamiento horario: </span>
                {dayWarnings.overlapPairs
                  .map((p) => `"${p.first.title}" (${p.first.start_time}) y "${p.second.title}" (${p.second.start_time})`)
                  .join('; ')}
                . Ajusta la hora o mueve alguna actividad a otro día.
              </div>
            </div>
          )}
          {dayWarnings.isOverloaded && (
            <div className="flex items-start gap-2.5 text-xs text-[#7D4F0F]">
              <Clock className="w-4 h-4 text-[#9A6316] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Jornada cargada para vuestro ritmo: </span>
                tienes {dayWarnings.activityCount} actividades ({formatDuration(dayWarnings.totalMinutes)}). Para un ritmo {travelPace}, recomendamos hasta {dayWarnings.maxActivities} actividades o {formatDuration(dayWarnings.maxMinutes)}.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Chronological timeline agenda */}
      {visibleActivities.length === 0 ? (
        <EmptyState
          icon={<Clock className="w-5 h-5" />}
          title={
            dayActivitiesAll.length === 0
              ? 'Este día todavía está libre'
              : 'No hay actividades en esta categoría'
          }
          description={
            dayActivitiesAll.length === 0
              ? 'Añade visitas, restaurantes, traslados o pausas para construir la agenda cronológica del día.'
              : 'Cambia el filtro para ver el resto de planes de la jornada.'
          }
          actionLabel={dayActivitiesAll.length === 0 ? 'Añadir primera actividad' : 'Ver todas'}
          onAction={() => {
            if (dayActivitiesAll.length === 0) openCreateModal();
            else setCategoryFilter('todas');
          }}
        />
      ) : (
        <div className="space-y-3">
          {visibleActivities.map((act) => {
            const startMin = timeToMinutes(act.start_time);
            const endTime = minutesToTime(startMin + (act.duration_minutes || 60));
            const isOverlapping = dayWarnings.overlappingIds.has(act.id);
            const safeLink = safeExternalUrl(act.external_url);

            return (
              <div
                key={act.id}
                className={`bg-white border rounded-2xl p-4 sm:p-5 transition-colors ${
                  isOverlapping ? 'border-[#E0B872]' : 'border-[#E6E2DA]'
                } ${act.completed ? 'opacity-70' : ''}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  {/* Left time column + completion toggle */}
                  <div className="flex sm:flex-col items-center sm:items-start justify-between sm:w-28 shrink-0 gap-2">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleCompleted(act)}
                        aria-label={
                          act.completed ? 'Marcar como pendiente' : 'Marcar como completada'
                        }
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          act.completed
                            ? 'bg-[#556B50] border-[#556B50] text-white'
                            : 'border-[#CFCAC0] hover:border-[#556B50]'
                        }`}
                      >
                        {act.completed && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <div className="tabular-nums">
                        <span className="text-sm font-semibold text-[#1F211F] block leading-none">
                          {act.start_time}
                        </span>
                        <span className="text-xs text-[#8E918A] block mt-1">
                          {endTime}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs text-[#6E716B] tabular-nums">
                      {formatDuration(act.duration_minutes)}
                    </span>
                  </div>

                  {/* Main content */}
                  <div className="flex-1 min-w-0 sm:border-l sm:border-[#EEEAE2] sm:pl-5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E716B]">
                      <span className="font-medium text-[#556B50]">
                        {ACTIVITY_CATEGORY_LABELS[act.category]}
                      </span>
                      {act.price > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-[#1F211F] font-medium">
                            {formatCurrency(act.price)}
                          </span>
                        </>
                      )}
                      {isOverlapping && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#9A6316] font-medium inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Solapamiento
                          </span>
                        </>
                      )}
                    </div>

                    <h3
                      className={`text-base font-semibold text-[#1F211F] mt-1 ${
                        act.completed ? 'line-through text-[#6E716B]' : ''
                      }`}
                    >
                      {act.title}
                    </h3>

                    {act.description && (
                      <p className="text-sm text-[#4A4D48] mt-1.5 leading-relaxed">
                        {act.description}
                      </p>
                    )}

                    {act.address && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E716B] mt-2.5">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{act.address}</span>
                        </span>
                        <a
                          href={buildGoogleMapsSearchUrl(`${act.title}, ${act.address}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#556B50] hover:text-[#445740] font-medium whitespace-nowrap"
                        >
                          <Navigation className="w-3 h-3" />
                          <span>Google Maps</span>
                        </a>
                      </div>
                    )}

                    {act.notes && (
                      <p className="text-xs text-[#6E716B] bg-[#FAF8F5] border border-[#EEEAE2] rounded-lg px-3 py-2 mt-3">
                        {act.notes}
                      </p>
                    )}

                    {/* Actions row: move day, external link, edit, delete */}
                    <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-[#F3F0EA]">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-xs text-[#6E716B]">
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span className="sr-only">Cambiar de día</span>
                          <select
                            value={act.date}
                            onChange={(e) => handleMoveDay(act, e.target.value)}
                            aria-label={`Cambiar de día ${act.title}`}
                            className="bg-[#FAF8F5] border border-[#E6E2DA] rounded-md px-2 py-1 text-xs text-[#1F211F] focus:outline-none focus:border-[#556B50]"
                          >
                            {tripDays.map((d, i) => (
                              <option key={d} value={d}>
                                Día {i + 1} · {formatDateShort(d)}
                              </option>
                            ))}
                          </select>
                        </label>

                        {safeLink && (
                          <a
                            href={safeLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#556B50] hover:text-[#445740]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Enlace</span>
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(act)}
                          aria-label={`Editar ${act.title}`}
                          className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#1F211F] hover:bg-[#F3F0EA] transition-colors flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(act)}
                          aria-label={`Eliminar ${act.title}`}
                          className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#B43B32] hover:bg-[#FCF3F2] transition-colors flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Activity Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar actividad' : 'Nueva actividad'}
        subtitle="Las actividades se ordenan automáticamente por horario dentro de cada jornada."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="act-title" className={labelClass}>
              Nombre *
            </label>
            <input
              id="act-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Visita al templo Kiyomizu-dera"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="act-date" className={labelClass}>
                Día *
              </label>
              <select
                id="act-date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputClass}
              >
                {tripDays.map((d, i) => (
                  <option key={d} value={d}>
                    Día {i + 1} · {formatDateShort(d)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="act-time" className={labelClass}>
                Hora de inicio
              </label>
              <input
                id="act-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="act-duration" className={labelClass}>
                Duración (min)
              </label>
              <input
                id="act-duration"
                type="number"
                min={5}
                max={720}
                step={15}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="act-category" className={labelClass}>
                Categoría
              </label>
              <select
                id="act-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ActivityCategory)}
                className={inputClass}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {ACTIVITY_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="act-price" className={labelClass}>
                Precio estimado (€)
              </label>
              <input
                id="act-price"
                type="number"
                min={0}
                step={1}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="act-address" className={labelClass}>
              Dirección o ubicación
            </label>
            <input
              id="act-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Calle, barrio o punto de encuentro"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="act-desc" className={labelClass}>
              Descripción
            </label>
            <textarea
              id="act-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalles de la visita o experiencia"
              className={`${inputClass} min-h-[72px] resize-y`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="act-url" className={labelClass}>
                Enlace externo
              </label>
              <input
                id="act-url"
                type="text"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="act-notes" className={labelClass}>
                Notas
              </label>
              <input
                id="act-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Consejos, entradas, transporte..."
                className={inputClass}
              />
            </div>
          </div>

          {formError && (
            <p className="text-xs text-[#B43B32] bg-[#FCF3F2] border border-[#EBC9C6] rounded-lg px-3.5 py-2.5">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#4A4D48] bg-white border border-[#E6E2DA] rounded-lg hover:bg-[#F3F0EA]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#556B50] hover:bg-[#445740] rounded-lg disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Añadir actividad'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar actividad"
        description={
          deleting
            ? `¿Seguro que quieres quitar "${deleting.title}" del itinerario?`
            : ''
        }
        busy={busyDelete}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
