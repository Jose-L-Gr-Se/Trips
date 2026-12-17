import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  CURATED_COVERS,
  DIETARY_TAG_LABELS,
  PLACE_CATEGORY_LABELS,
  type Activity,
  type ActivityCategory,
  type DietaryTag,
  type Place,
  type PlaceCategory,
  type Trip,
} from '../../types';
import {
  buildGoogleMapsSearchUrl,
  formatCurrency,
  formatDateShort,
  getTripDays,
  safeExternalUrl,
} from '../../lib/utils';
import { ConfirmDialog, EditorialImage, EmptyState, Modal, inputClass, labelClass } from '../ui';

interface PlacesTabProps {
  trip?: Trip | null;
  trips?: Trip[];
  places: Place[];
  onCreatePlace: (payload: Partial<Place>) => Promise<void>;
  onUpdatePlace: (id: string, payload: Partial<Place>) => Promise<void>;
  onDeletePlace: (id: string) => Promise<void>;
  onAddPlaceToItinerary?: (place: Place, targetTripId: string, date: string, startTime: string) => Promise<void>;
}

const PLACE_CATEGORIES: PlaceCategory[] = [
  'restaurante',
  'cafeteria',
  'monumento',
  'mirador',
  'museo',
  'tienda',
  'otro',
];

const DIETARY_OPTIONS: DietaryTag[] = [
  'vegano',
  'vegetariano',
  'sin_gluten',
  'sin_lactosa',
  'local',
  'especialidad',
];

export const PlacesTab: React.FC<PlacesTabProps> = ({
  trip = null,
  trips = [],
  places,
  onCreatePlace,
  onUpdatePlace,
  onDeletePlace,
  onAddPlaceToItinerary,
}) => {
  const [catFilter, setCatFilter] = useState<'todos' | PlaceCategory>('todos');
  const [dietFilter, setDietFilter] = useState<DietaryTag[]>([]);
  const [search, setSearch] = useState('');

  // Create/Edit place modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Place | null>(null);
  const [deleting, setDeleting] = useState<Place | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  // Add to itinerary modal
  const [schedulePlace, setSchedulePlace] = useState<Place | null>(null);
  const [scheduleTripId, setScheduleTripId] = useState<string>(trip?.id || '');
  const [scheduleDate, setScheduleDate] = useState<string>('');
  const [scheduleTime, setScheduleTime] = useState<string>('13:30');
  const [scheduling, setScheduling] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState<PlaceCategory>('restaurante');
  const [approxPrice, setApproxPrice] = useState(25);
  const [rating, setRating] = useState(4.6);
  const [openingHours, setOpeningHours] = useState('');
  const [cuisineType, setCuisineType] = useState('');
  const [dietaryTags, setDietaryTags] = useState<DietaryTag[]>([]);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [bookingUrl, setBookingUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string>(trip?.id || '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const tripNameMap = useMemo(() => new Map(trips.map((t) => [t.id, t.name])), [trips]);

  const toggleDietFilter = (tag: DietaryTag) => {
    setDietFilter((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleFormDiet = (tag: DietaryTag) => {
    setDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return places
      .filter((p) => (catFilter === 'todos' ? true : p.category === catFilter))
      .filter((p) =>
        dietFilter.length === 0 ? true : dietFilter.every((tag) => p.dietary_tags.includes(tag))
      )
      .filter((p) =>
        q
          ? p.name.toLowerCase().includes(q) ||
            p.address.toLowerCase().includes(q) ||
            p.cuisine_type.toLowerCase().includes(q) ||
            p.notes.toLowerCase().includes(q)
          : true
      );
  }, [places, catFilter, dietFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhotoUrl('');
    setAddress('');
    setCategory('restaurante');
    setApproxPrice(25);
    setRating(4.6);
    setOpeningHours('');
    setCuisineType('');
    setDietaryTags([]);
    setWebsiteUrl('');
    setBookingUrl('');
    setNotes('');
    setSelectedTripId(trip?.id || '');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: Place) => {
    setEditing(p);
    setName(p.name);
    setPhotoUrl(p.photo_url);
    setAddress(p.address);
    setCategory(p.category);
    setApproxPrice(p.approx_price || 0);
    setRating(p.rating || 4.5);
    setOpeningHours(p.opening_hours);
    setCuisineType(p.cuisine_type);
    setDietaryTags(p.dietary_tags || []);
    setWebsiteUrl(p.website_url);
    setBookingUrl(p.booking_url);
    setNotes(p.notes);
    setSelectedTripId(p.trip_id || '');
    setFormError('');
    setModalOpen(true);
  };

  const openScheduleModal = (p: Place) => {
    const defaultTrip =
      trip ||
      trips.find((t) => t.id === p.trip_id) ||
      trips[0] ||
      null;
    setSchedulePlace(p);
    setScheduleTripId(defaultTrip?.id || '');
    setScheduleDate(defaultTrip?.start_date || '');
    setScheduleTime(
      p.category === 'restaurante' ? '13:30' : p.category === 'cafeteria' ? '09:30' : '11:00'
    );
  };

  const scheduleTargetTrip = useMemo(() => {
    if (trip) return trip;
    return trips.find((t) => t.id === scheduleTripId) || null;
  }, [trip, trips, scheduleTripId]);

  const scheduleDays = useMemo(() => {
    if (!scheduleTargetTrip) return [];
    return getTripDays(scheduleTargetTrip.start_date, scheduleTargetTrip.end_date);
  }, [scheduleTargetTrip]);

  const handleConfirmSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulePlace || !scheduleTargetTrip || !scheduleDate || !onAddPlaceToItinerary) return;
    setScheduling(true);
    try {
      await onAddPlaceToItinerary(schedulePlace, scheduleTargetTrip.id, scheduleDate, scheduleTime);
      // Also associate place to the trip if it was previously unassigned
      if (!schedulePlace.trip_id) {
        await onUpdatePlace(schedulePlace.id, { trip_id: scheduleTargetTrip.id });
      }
      setSchedulePlace(null);
    } finally {
      setScheduling(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Introduce el nombre del restaurante o lugar.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload: Partial<Place> = {
        trip_id: trip ? trip.id : selectedTripId || null,
        name: name.trim(),
        photo_url: photoUrl.trim(),
        address: address.trim(),
        category,
        approx_price: Math.max(0, Number(approxPrice) || 0),
        rating: Math.min(5, Math.max(0, Number(rating) || 4.5)),
        opening_hours: openingHours.trim(),
        cuisine_type: cuisineType.trim(),
        dietary_tags: dietaryTags,
        website_url: websiteUrl.trim(),
        booking_url: bookingUrl.trim(),
        notes: notes.trim(),
      };
      if (editing) {
        await onUpdatePlace(editing.id, payload);
      } else {
        await onCreatePlace(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el lugar.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await onDeletePlace(deleting.id);
      setDeleting(null);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          {!trip && <p className="text-xs font-medium text-[#6E716B]">Biblioteca compartida</p>}
          <h2 className={trip ? 'text-lg font-semibold text-[#1F211F]' : 'text-2xl md:text-3xl font-semibold tracking-tight text-[#1F211F] mt-1'}>
            {trip ? 'Restaurantes y lugares del viaje' : 'Explorar y guardar lugares'}
          </h2>
          <p className="text-xs sm:text-sm text-[#6E716B] mt-1">
            {trip
              ? 'Guarda mesas, cafés y rincones especiales e incorpóralos directamente al itinerario.'
              : 'Reúne restaurantes, cafeterías y lugares que os gustaría visitar e inclúyelos en cualquier viaje.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Guardar lugar</span>
        </button>
      </div>

      {/* Category + Search + Dietary filters */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-xl overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => setCatFilter('todos')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                catFilter === 'todos'
                  ? 'bg-white text-[#1F211F] shadow-xs'
                  : 'text-[#6E716B] hover:text-[#1F211F]'
              }`}
            >
              Todos
            </button>
            {PLACE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  catFilter === c
                    ? 'bg-white text-[#1F211F] shadow-xs'
                    : 'text-[#6E716B] hover:text-[#1F211F]'
                }`}
              >
                {PLACE_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-[#8E918A] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar lugar o cocina..."
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        {/* Dietary filter buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#6E716B] mr-1">Preferencias alimentarias:</span>
          {DIETARY_OPTIONS.map((tag) => {
            const active = dietFilter.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleDietFilter(tag)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#556B50] text-white border-[#556B50]'
                    : 'bg-white text-[#4A4D48] border-[#E6E2DA] hover:border-[#CFC9BD]'
                }`}
              >
                {DIETARY_TAG_LABELS[tag]}
              </button>
            );
          })}
          {dietFilter.length > 0 && (
            <button
              type="button"
              onClick={() => setDietFilter([])}
              className="text-xs text-[#6E716B] hover:text-[#1F211F] underline px-2 py-1"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Places grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Utensils className="w-5 h-5" />}
          title={
            places.length === 0
              ? 'Todavía no habéis guardado lugares'
              : 'Ningún lugar coincide con los filtros'
          }
          description="Guarda restaurantes veganos, vegetarianos, sin gluten, cafeterías o monumentos con sus horarios, enlaces y notas."
          actionLabel={places.length === 0 ? 'Guardar primer lugar' : 'Limpiar filtros'}
          onAction={() => {
            if (places.length === 0) openCreate();
            else {
              setCatFilter('todos');
              setDietFilter([]);
              setSearch('');
            }
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((p) => {
            const safeWeb = safeExternalUrl(p.website_url);
            const safeBook = safeExternalUrl(p.booking_url);
            const linkedTripName = p.trip_id ? tripNameMap.get(p.trip_id) : null;

            return (
              <article
                key={p.id}
                className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden flex flex-col"
              >
                {p.photo_url && (
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-[#EEEAE2]">
                    <EditorialImage
                      src={p.photo_url}
                      alt={p.name}
                      fallbackTitle={p.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#556B50]">
                        {PLACE_CATEGORY_LABELS[p.category]}
                        {p.cuisine_type ? ` · ${p.cuisine_type}` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#1F211F] tabular-nums shrink-0">
                        <Star className="w-3.5 h-3.5 fill-[#556B50] text-[#556B50]" />
                        {Number(p.rating || 0).toFixed(1)}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-[#1F211F] mt-1.5">{p.name}</h3>

                    {!trip && linkedTripName && (
                      <p className="text-xs text-[#6E716B] mt-0.5">Viaje: {linkedTripName}</p>
                    )}

                    <div className="space-y-1 text-xs text-[#6E716B] mt-2.5">
                      {p.address && (
                        <p className="flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{p.address}</span>
                        </p>
                      )}
                      {p.opening_hours && (
                        <p className="flex items-start gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{p.opening_hours}</span>
                        </p>
                      )}
                    </div>

                    {/* Clean unboxed dietary & price metadata */}
                    {(p.approx_price > 0 || p.dietary_tags.length > 0) && (
                      <p className="text-xs text-[#4A4D48] mt-3 leading-relaxed">
                        {[
                          p.approx_price > 0 ? `~${formatCurrency(p.approx_price)} / pers.` : null,
                          ...p.dietary_tags.map((t) => DIETARY_TAG_LABELS[t] || t),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}

                    {p.notes && (
                      <p className="text-xs text-[#6E716B] mt-2.5 leading-relaxed line-clamp-3">
                        {p.notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-[#F1EDE5] space-y-3">
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs">
                      {p.address && (
                        <a
                          href={buildGoogleMapsSearchUrl(`${p.name}, ${p.address}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[#556B50] hover:text-[#445740]"
                        >
                          Google Maps
                        </a>
                      )}
                      {safeWeb && (
                        <a
                          href={safeWeb}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#4A4D48] hover:text-[#1F211F]"
                        >
                          <span>Web</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {safeBook && (
                        <a
                          href={safeBook}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#4A4D48] hover:text-[#1F211F]"
                        >
                          <span>Reservar</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {onAddPlaceToItinerary && (trip || trips.length > 0) ? (
                        <button
                          type="button"
                          onClick={() => openScheduleModal(p)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] bg-[#FAF8F5] hover:bg-[#EBF0E9] text-[#1F211F] hover:text-[#2D3B2B] border border-[#E6E2DA] text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-[#556B50]" />
                          <span>Añadir al itinerario</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          aria-label={`Editar ${p.name}`}
                          className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#1F211F] hover:bg-[#F3F0EA] flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(p)}
                          aria-label={`Eliminar ${p.name}`}
                          className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#B43B32] hover:bg-[#FCF3F2] flex items-center justify-center"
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

      {/* Create / Edit Place Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar lugar' : 'Guardar restaurante o lugar'}
        subtitle="Añade detalles útiles, preferencias alimentarias y enlaces directos."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="place-name" className={labelClass}>
                Nombre *
              </label>
              <input
                id="place-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Osteria La Porta"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="place-cat" className={labelClass}>
                Categoría
              </label>
              <select
                id="place-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as PlaceCategory)}
                className={inputClass}
              >
                {PLACE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {PLACE_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!trip && trips.length > 0 && (
            <div>
              <label htmlFor="place-trip" className={labelClass}>
                Vincular a un viaje (opcional)
              </label>
              <select
                id="place-trip"
                value={selectedTripId}
                onChange={(e) => setSelectedTripId(e.target.value)}
                className={inputClass}
              >
                <option value="">Solo en biblioteca general (Explorar)</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.destination})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="place-address" className={labelClass}>
              Dirección
            </label>
            <input
              id="place-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Calle, barrio y ciudad"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="place-price" className={labelClass}>
                Precio aprox. (€)
              </label>
              <input
                id="place-price"
                type="number"
                min={0}
                value={approxPrice}
                onChange={(e) => setApproxPrice(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="place-rating" className={labelClass}>
                Valoración (0–5)
              </label>
              <input
                id="place-rating"
                type="number"
                min={0}
                max={5}
                step={0.1}
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="place-cuisine" className={labelClass}>
                Tipo de cocina
              </label>
              <input
                id="place-cuisine"
                type="text"
                value={cuisineType}
                onChange={(e) => setCuisineType(e.target.value)}
                placeholder="Ej. Japonesa, Italiana"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="place-hours" className={labelClass}>
              Horarios
            </label>
            <input
              id="place-hours"
              type="text"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              placeholder="Ej. 12:30 – 15:00 · 19:30 – 22:30"
              className={inputClass}
            />
          </div>

          {/* Dietary preferences checkboxes */}
          <div>
            <span className={labelClass}>Opciones alimentarias</span>
            <div className="flex flex-wrap gap-2">
              {DIETARY_OPTIONS.map((tag) => {
                const active = dietaryTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleFormDiet(tag)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#556B50] text-white border-[#556B50]'
                        : 'bg-white text-[#4A4D48] border-[#DDD8CE] hover:border-[#556B50]'
                    }`}
                  >
                    {DIETARY_TAG_LABELS[tag]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="place-web" className={labelClass}>
                Enlace web
              </label>
              <input
                id="place-web"
                type="text"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="place-booking" className={labelClass}>
                Enlace de reserva
              </label>
              <input
                id="place-booking"
                type="text"
                value={bookingUrl}
                onChange={(e) => setBookingUrl(e.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="place-photo" className={labelClass}>
              Fotografía (opcional)
            </label>
            <div className="grid grid-cols-3 gap-2 mb-2.5">
              {CURATED_COVERS.slice(3, 6).map((c) => (
                <button
                  key={c.url}
                  type="button"
                  onClick={() => setPhotoUrl(photoUrl === c.url ? '' : c.url)}
                  className={`rounded-lg overflow-hidden aspect-[4/3] border-2 ${
                    photoUrl === c.url ? 'border-[#556B50]' : 'border-transparent'
                  }`}
                >
                  <EditorialImage src={c.url} alt={c.label} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
            <input
              id="place-photo"
              type="text"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="URL de fotografía o deja vacío"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="place-notes" className={labelClass}>
              Notas
            </label>
            <textarea
              id="place-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Qué plato pedir, si conviene reservar terraza, etc."
              className={`${inputClass} min-h-[72px] resize-y`}
            />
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
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Guardar lugar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Place to Itinerary Modal */}
      <Modal
        open={Boolean(schedulePlace)}
        onClose={() => setSchedulePlace(null)}
        title="Añadir al itinerario"
        subtitle={schedulePlace ? `Incorporar "${schedulePlace.name}" a la agenda del viaje.` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmSchedule} className="space-y-4">
          {!trip && (
            <div>
              <label htmlFor="sched-trip" className={labelClass}>
                Viaje destino
              </label>
              <select
                id="sched-trip"
                value={scheduleTripId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setScheduleTripId(nextId);
                  const found = trips.find((t) => t.id === nextId);
                  if (found) setScheduleDate(found.start_date);
                }}
                className={inputClass}
              >
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.destination})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="sched-day" className={labelClass}>
                Día
              </label>
              <select
                id="sched-day"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className={inputClass}
              >
                {scheduleDays.map((d, i) => (
                  <option key={d} value={d}>
                    Día {i + 1} · {formatDateShort(d)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sched-time" className={labelClass}>
                Hora
              </label>
              <input
                id="sched-time"
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={() => setSchedulePlace(null)}
              className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#4A4D48] bg-white border border-[#E6E2DA] rounded-lg hover:bg-[#F3F0EA]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={scheduling || !scheduleDate}
              className="px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#556B50] hover:bg-[#445740] rounded-lg disabled:opacity-60"
            >
              {scheduling ? 'Añadiendo...' : 'Confirmar en itinerario'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar lugar guardado"
        description={
          deleting ? `¿Seguro que quieres eliminar "${deleting.name}" de vuestros lugares?` : ''
        }
        busy={busyDelete}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};

export function placeToActivityPayload(
  place: Place,
  tripId: string,
  date: string,
  startTime: string
): Partial<Activity> {
  const categoryMap: Record<PlaceCategory, ActivityCategory> = {
    restaurante: 'restaurantes',
    cafeteria: 'restaurantes',
    monumento: 'turismo',
    mirador: 'turismo',
    museo: 'turismo',
    tienda: 'actividades',
    otro: 'actividades',
  };
  return {
    trip_id: tripId,
    title: place.name,
    description: place.cuisine_type
      ? `${PLACE_CATEGORY_LABELS[place.category]} · ${place.cuisine_type}`
      : PLACE_CATEGORY_LABELS[place.category],
    date,
    start_time: startTime,
    duration_minutes: place.category === 'restaurante' ? 90 : 60,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
    price: place.approx_price || 0,
    category: categoryMap[place.category],
    external_url: place.booking_url || place.website_url,
    notes: place.notes,
  };
}
