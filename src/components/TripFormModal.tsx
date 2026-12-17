import React, { useEffect, useState } from 'react';
import { CURATED_COVERS, type Preferences, type Trip } from '../types';
import { EditorialImage, Modal, inputClass, labelClass } from './ui';
import { todayIsoDate } from '../lib/utils';

interface TripFormModalProps {
  open: boolean;
  onClose: () => void;
  initialTrip?: Trip | null;
  preferences: Preferences;
  onSave: (payload: Partial<Trip>, editingId?: string) => Promise<void>;
}

export const TripFormModal: React.FC<TripFormModalProps> = ({
  open,
  onClose,
  initialTrip,
  preferences,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [travelersCount, setTravelersCount] = useState(2);
  const [budget, setBudget] = useState(1800);
  const [accommodationName, setAccommodationName] = useState('');
  const [accommodationAddress, setAccommodationAddress] = useState('');
  const [transportMode, setTransportMode] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [coverImage, setCoverImage] = useState(CURATED_COVERS[0].url);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialTrip) {
      setName(initialTrip.name);
      setDestination(initialTrip.destination);
      setStartDate(initialTrip.start_date);
      setEndDate(initialTrip.end_date);
      setTravelersCount(initialTrip.travelers_count);
      setBudget(initialTrip.budget);
      setAccommodationName(initialTrip.accommodation_name);
      setAccommodationAddress(initialTrip.accommodation_address);
      setTransportMode(initialTrip.transport_mode);
      setDescription(initialTrip.description);
      setNotes(initialTrip.notes);
      setCoverImage(initialTrip.cover_image || CURATED_COVERS[0].url);
    } else {
      const start = todayIsoDate();
      const endObj = new Date();
      endObj.setDate(endObj.getDate() + 4);
      const end = endObj.toISOString().slice(0, 10);
      setName('');
      setDestination('');
      setStartDate(start);
      setEndDate(end);
      setTravelersCount(2);
      // Apply saved personal preferences automatically when creating a new trip
      setBudget(preferences.default_budget || 1800);
      setAccommodationName('');
      setAccommodationAddress('');
      setTransportMode(preferences.transport_preferences || '');
      setDescription('');
      const prefSummaryParts: string[] = [];
      if (preferences.accommodation_preferences) {
        prefSummaryParts.push(`Alojamiento preferido: ${preferences.accommodation_preferences}.`);
      }
      if (preferences.dietary_preferences.length > 0) {
        prefSummaryParts.push(`Preferencias gastronómicas: ${preferences.dietary_preferences.join(', ')}.`);
      }
      setNotes(prefSummaryParts.join(' '));
      setCoverImage(CURATED_COVERS[0].url);
    }
  }, [open, initialTrip, preferences]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !destination.trim() || !startDate || !endDate) {
      setError('Completa el nombre, el destino y las fechas del viaje.');
      return;
    }
    if (endDate < startDate) {
      setError('La fecha de regreso no puede ser anterior a la de salida.');
      return;
    }
    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          destination: destination.trim(),
          start_date: startDate,
          end_date: endDate,
          travelers_count: Math.max(1, Number(travelersCount) || 2),
          budget: Math.max(0, Number(budget) || 0),
          accommodation_name: accommodationName.trim(),
          accommodation_address: accommodationAddress.trim(),
          transport_mode: transportMode.trim(),
          description: description.trim(),
          notes: notes.trim(),
          cover_image: coverImage.trim(),
        },
        initialTrip?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el viaje.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialTrip ? 'Editar viaje' : 'Nuevo viaje'}
      subtitle={
        initialTrip
          ? 'Actualiza los detalles generales de vuestra escapada.'
          : 'Tus preferencias habituales de presupuesto y transporte se aplican automáticamente.'
      }
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="trip-name" className={labelClass}>
              Nombre del viaje *
            </label>
            <input
              id="trip-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Otoño en Kioto"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="trip-dest" className={labelClass}>
              Destino *
            </label>
            <input
              id="trip-dest"
              type="text"
              required
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Ej. Kioto, Japón"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="trip-start" className={labelClass}>
              Inicio *
            </label>
            <input
              id="trip-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="trip-end" className={labelClass}>
              Fin *
            </label>
            <input
              id="trip-end"
              type="date"
              required
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="trip-travelers" className={labelClass}>
              Viajeros
            </label>
            <input
              id="trip-travelers"
              type="number"
              min={1}
              max={20}
              value={travelersCount}
              onChange={(e) => setTravelersCount(Number(e.target.value))}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="trip-budget" className={labelClass}>
              Presupuesto (€)
            </label>
            <input
              id="trip-budget"
              type="number"
              min={0}
              step={50}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className={`${inputClass} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="trip-accomm" className={labelClass}>
              Alojamiento
            </label>
            <input
              id="trip-accomm"
              type="text"
              value={accommodationName}
              onChange={(e) => setAccommodationName(e.target.value)}
              placeholder="Nombre del hotel o apartamento"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="trip-accomm-addr" className={labelClass}>
              Dirección del alojamiento
            </label>
            <input
              id="trip-accomm-addr"
              type="text"
              value={accommodationAddress}
              onChange={(e) => setAccommodationAddress(e.target.value)}
              placeholder="Calle, barrio y ciudad"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="trip-transport" className={labelClass}>
            Medio de transporte
          </label>
          <input
            id="trip-transport"
            type="text"
            value={transportMode}
            onChange={(e) => setTransportMode(e.target.value)}
            placeholder="Ej. Vuelo directo + tren o coche de alquiler"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="trip-desc" className={labelClass}>
            Descripción
          </label>
          <textarea
            id="trip-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Idea general del viaje y qué os apetece vivir allí"
            className={`${inputClass} min-h-[76px] resize-y`}
          />
        </div>

        <div>
          <label htmlFor="trip-notes" className={labelClass}>
            Notas útiles
          </label>
          <textarea
            id="trip-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Recordatorios de visados, enchufes, equipaje o consejos"
            className={`${inputClass} min-h-[76px] resize-y`}
          />
        </div>

        {/* Cover image selection */}
        <div>
          <span className={labelClass}>Fotografía de portada</span>
          <div className="grid grid-cols-3 gap-2.5 mb-3">
            {CURATED_COVERS.slice(0, 3).map((cover) => {
              const selected = coverImage === cover.url;
              return (
                <button
                  key={cover.url}
                  type="button"
                  onClick={() => setCoverImage(cover.url)}
                  className={`relative rounded-xl overflow-hidden aspect-[16/10] border-2 transition-all text-left ${
                    selected ? 'border-[#556B50]' : 'border-transparent hover:border-[#D2DEC9]'
                  }`}
                >
                  <EditorialImage
                    src={cover.url}
                    alt={cover.label}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1.5">
                    <span className="text-[11px] font-medium text-white truncate block">
                      {cover.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={coverImage}
            onChange={(e) => setCoverImage(e.target.value)}
            placeholder="O pega una URL de imagen propia (https://...)"
            className={inputClass}
          />
        </div>

        {error && (
          <p className="text-xs text-[#B43B32] bg-[#FCF3F2] border border-[#EBC9C6] rounded-lg px-3.5 py-2.5">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E6E2DA]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#4A4D48] bg-white border border-[#E6E2DA] rounded-lg hover:bg-[#F3F0EA] transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#556B50] hover:bg-[#445740] rounded-lg transition-colors disabled:opacity-60"
          >
            {saving ? 'Guardando...' : initialTrip ? 'Guardar cambios' : 'Crear viaje'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
