import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  Ticket,
  Trash2,
} from 'lucide-react';
import {
  BOOKING_CATEGORY_LABELS,
  BOOKING_STATUS_LABELS,
  type Booking,
  type BookingCategory,
  type BookingStatus,
  type Trip,
} from '../../types';
import {
  buildGoogleMapsSearchUrl,
  formatCurrency,
  formatDateShort,
  safeExternalUrl,
} from '../../lib/utils';
import { ConfirmDialog, EmptyState, Modal, inputClass, labelClass } from '../ui';

interface BookingsTabProps {
  trip: Trip;
  bookings: Booking[];
  isOwner: boolean;
  onCreateBooking: (payload: Partial<Booking>) => Promise<void>;
  onUpdateBooking: (id: string, payload: Partial<Booking>) => Promise<void>;
  onDeleteBooking: (id: string) => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const BOOKING_CATEGORIES: BookingCategory[] = [
  'hotel',
  'restaurante',
  'vuelo',
  'tren',
  'entrada',
  'actividad',
  'otro_transporte',
];

const BOOKING_STATUSES: BookingStatus[] = ['pendiente', 'confirmada', 'cancelada'];

export const BookingsTab: React.FC<BookingsTabProps> = ({
  trip,
  bookings,
  isOwner,
  onCreateBooking,
  onUpdateBooking,
  onDeleteBooking,
  onNotify,
}) => {
  const [catFilter, setCatFilter] = useState<'todas' | BookingCategory>('todas');
  const [statusFilter, setStatusFilter] = useState<'todos' | BookingStatus>('todos');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [deleting, setDeleting] = useState<Booking | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [category, setCategory] = useState<BookingCategory>('hotel');
  const [date, setDate] = useState(trip.start_date);
  const [time, setTime] = useState('');
  const [address, setAddress] = useState('');
  const [price, setPrice] = useState(0);
  const [bookingCode, setBookingCode] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<BookingStatus>('confirmada');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    return bookings
      .filter((b) => (catFilter === 'todas' ? true : b.category === catFilter))
      .filter((b) => (statusFilter === 'todos' ? true : b.status === statusFilter))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [bookings, catFilter, statusFilter]);

  const totalConfirmed = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== 'cancelada')
        .reduce((acc, b) => acc + (b.price || 0), 0),
    [bookings]
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setProvider('');
    setCategory('hotel');
    setDate(trip.start_date);
    setTime('');
    setAddress('');
    setPrice(0);
    setBookingCode('');
    setExternalUrl('');
    setNotes('');
    setStatus('pendiente');
    setAttachmentUrl('');
    setAttachmentName('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (b: Booking) => {
    setEditing(b);
    setName(b.name);
    setProvider(b.provider);
    setCategory(b.category);
    setDate(b.date);
    setTime(b.time);
    setAddress(b.address);
    setPrice(b.price || 0);
    setBookingCode(b.booking_code);
    setExternalUrl(b.external_url);
    setNotes(b.notes);
    setStatus(b.status);
    setAttachmentUrl(b.attachment_url);
    setAttachmentName(b.attachment_name);
    setFormError('');
    setModalOpen(true);
  };

  const handleCopyCode = async (b: Booking) => {
    try {
      await navigator.clipboard.writeText(b.booking_code);
      setCopiedId(b.id);
      onNotify('success', 'Código de reserva copiado.');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify('error', 'No se pudo copiar al portapapeles.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !date) {
      setFormError('El nombre y la fecha de la reserva son obligatorios.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload: Partial<Booking> = {
        trip_id: trip.id,
        name: name.trim(),
        provider: provider.trim(),
        category,
        date,
        time: time.trim(),
        address: address.trim(),
        price: Math.max(0, Number(price) || 0),
        booking_code: bookingCode.trim(),
        external_url: externalUrl.trim(),
        notes: notes.trim(),
        status,
        attachment_url: attachmentUrl.trim(),
        attachment_name: attachmentName.trim(),
      };
      if (editing) {
        await onUpdateBooking(editing.id, payload);
      } else {
        await onCreateBooking(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar la reserva.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await onDeleteBooking(deleting.id);
      setDeleting(null);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header summary + add button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#1F211F]">Reservas y billetes</h2>
          <p className="text-xs text-[#6E716B] mt-0.5 tabular-nums">
            {bookings.filter((b) => b.status === 'confirmada').length} confirmadas ·{' '}
            {bookings.filter((b) => b.status === 'pendiente').length} pendientes · Total activo{' '}
            {formatCurrency(totalConfirmed)}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva reserva</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-xl overflow-x-auto no-scrollbar max-w-full">
          <button
            type="button"
            onClick={() => setCatFilter('todas')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              catFilter === 'todas'
                ? 'bg-white text-[#1F211F] shadow-xs'
                : 'text-[#6E716B] hover:text-[#1F211F]'
            }`}
          >
            Todas
          </button>
          {BOOKING_CATEGORIES.map((c) => (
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
              {BOOKING_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'todos' | BookingStatus)}
          aria-label="Filtrar por estado"
          className="px-3 py-2 min-h-[40px] bg-white border border-[#DDD8CE] rounded-lg text-xs font-medium text-[#1F211F] focus:outline-none focus:border-[#556B50] self-start md:self-auto"
        >
          <option value="todos">Todos los estados</option>
          {BOOKING_STATUSES.map((st) => (
            <option key={st} value={st}>
              {BOOKING_STATUS_LABELS[st]}
            </option>
          ))}
        </select>
      </div>

      {/* Bookings list */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Ticket className="w-5 h-5" />}
          title={
            bookings.length === 0
              ? 'Sin reservas registradas'
              : 'No hay reservas con este filtro'
          }
          description="Centraliza aquí vuelos, trenes, hoteles, restaurantes y entradas junto con sus códigos y enlaces a tus billetes o PDFs."
          actionLabel={bookings.length === 0 ? 'Añadir primera reserva' : 'Mostrar todas'}
          onAction={() => {
            if (bookings.length === 0) openCreate();
            else {
              setCatFilter('todas');
              setStatusFilter('todos');
            }
          }}
        />
      ) : (
        <div className="bg-white border border-[#E6E2DA] rounded-2xl divide-y divide-[#EEEAE2]">
          {filtered.map((b) => {
            const safeLink = safeExternalUrl(b.external_url);
            const safeAttachment = safeExternalUrl(b.attachment_url);
            const lockedForPartner = b.status === 'cancelada' && !isOwner;
            const statusColor =
              b.status === 'confirmada'
                ? 'text-[#445740]'
                : b.status === 'pendiente'
                ? 'text-[#9A6316]'
                : 'text-[#B43B32]';

            return (
              <div key={b.id} className="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-medium text-[#556B50]">
                        {BOOKING_CATEGORY_LABELS[b.category]}
                      </span>
                      <span aria-hidden="true" className="text-[#C8C3B8]">·</span>
                      <span className={`font-medium ${statusColor}`}>
                        {BOOKING_STATUS_LABELS[b.status]}
                      </span>
                      <span aria-hidden="true" className="text-[#C8C3B8]">·</span>
                      <span className="text-[#6E716B] tabular-nums">
                        {formatDateShort(b.date)}
                        {b.time ? ` · ${b.time}` : ''}
                      </span>
                      {b.provider && (
                        <>
                          <span aria-hidden="true" className="text-[#C8C3B8]">·</span>
                          <span className="text-[#6E716B]">{b.provider}</span>
                        </>
                      )}
                    </div>

                    <h3
                      className={`text-base font-semibold text-[#1F211F] mt-1 ${
                        b.status === 'cancelada' ? 'line-through text-[#8E918A]' : ''
                      }`}
                    >
                      {b.name}
                    </h3>

                    {b.address && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E716B] mt-1.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          {b.address}
                        </span>
                        <a
                          href={buildGoogleMapsSearchUrl(`${b.name}, ${b.address}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#556B50] hover:text-[#445740] font-medium"
                        >
                          Ver en mapa
                        </a>
                      </div>
                    )}

                    {b.notes && (
                      <p className="text-xs text-[#6E716B] mt-2 leading-relaxed">{b.notes}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 mt-3">
                      {b.booking_code && (
                        <button
                          type="button"
                          onClick={() => handleCopyCode(b)}
                          className="inline-flex items-center gap-1.5 text-xs font-mono text-[#1F211F] bg-[#FAF8F5] border border-[#E6E2DA] hover:border-[#CFC9BD] px-2.5 py-1 rounded-md transition-colors"
                        >
                          <span>{b.booking_code}</span>
                          {copiedId === b.id ? (
                            <Check className="w-3.5 h-3.5 text-[#556B50]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[#8E918A]" />
                          )}
                        </button>
                      )}

                      {safeAttachment && (
                        <a
                          href={safeAttachment}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#556B50] hover:text-[#445740]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[200px]">
                            {b.attachment_name || 'Documento adjunto'}
                          </span>
                        </a>
                      )}

                      {safeLink && (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#4A4D48] hover:text-[#1F211F]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Web de reserva</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Right price + quick status + actions */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                    <span className="text-base font-semibold text-[#1F211F] tabular-nums">
                      {b.price > 0 ? formatCurrency(b.price) : '—'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={b.status}
                        disabled={lockedForPartner}
                        onChange={(e) =>
                          onUpdateBooking(b.id, { status: e.target.value as BookingStatus })
                        }
                        aria-label={`Cambiar estado de ${b.name}`}
                        title={
                          lockedForPartner
                            ? 'Solo el titular puede modificar una reserva cancelada'
                            : undefined
                        }
                        className="bg-[#FAF8F5] border border-[#E6E2DA] rounded-md px-2 py-1 text-xs text-[#1F211F] focus:outline-none focus:border-[#556B50] disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        {BOOKING_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {BOOKING_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={lockedForPartner}
                        onClick={() => openEdit(b)}
                        aria-label={`Editar ${b.name}`}
                        title={
                          lockedForPartner
                            ? 'Solo el titular puede editar una reserva cancelada'
                            : undefined
                        }
                        className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#1F211F] hover:bg-[#F3F0EA] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(b)}
                        aria-label={`Eliminar ${b.name}`}
                        className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#B43B32] hover:bg-[#FCF3F2] flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Booking Form Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar reserva' : 'Nueva reserva'}
        subtitle="Guarda confirmaciones, códigos y enlaces a tus PDFs o billetes."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="book-name" className={labelClass}>
                Nombre de la reserva *
              </label>
              <input
                id="book-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Tren Shinkansen Tokio–Kioto"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="book-provider" className={labelClass}>
                Proveedor / Compañía
              </label>
              <input
                id="book-provider"
                type="text"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="Ej. JR Central, Booking, Iberia"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="book-cat" className={labelClass}>
                Tipo
              </label>
              <select
                id="book-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as BookingCategory)}
                className={inputClass}
              >
                {BOOKING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {BOOKING_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="book-date" className={labelClass}>
                Fecha *
              </label>
              <input
                id="book-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="book-time" className={labelClass}>
                Hora
              </label>
              <input
                id="book-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="book-price" className={labelClass}>
                Precio (€)
              </label>
              <input
                id="book-price"
                type="number"
                min={0}
                step={0.5}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="book-code" className={labelClass}>
                Código de reserva
              </label>
              <input
                id="book-code"
                type="text"
                value={bookingCode}
                onChange={(e) => setBookingCode(e.target.value)}
                placeholder="Ej. KRY-884"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="book-status" className={labelClass}>
                Estado
              </label>
              <select
                id="book-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as BookingStatus)}
                className={inputClass}
              >
                {BOOKING_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {BOOKING_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="book-address" className={labelClass}>
                Dirección
              </label>
              <input
                id="book-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Terminal, estación o dirección"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="book-url" className={labelClass}>
                Enlace externo
              </label>
              <input
                id="book-url"
                type="text"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="book-notes" className={labelClass}>
              Notas
            </label>
            <textarea
              id="book-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Política de cancelación, asientos, instrucciones de check-in..."
              className={`${inputClass} min-h-[72px] resize-y`}
            />
          </div>

          {/* External document link (Google Drive, iCloud, Dropbox, PDF URL) */}
          <div className="bg-white border border-[#E6E2DA] rounded-xl p-4 space-y-3">
            <div>
              <p className="text-xs font-medium text-[#1F211F] flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-[#556B50]" />
                <span>Enlace al documento o billete (opcional)</span>
              </p>
              <p className="text-xs text-[#6E716B] mt-0.5">
                Pega un enlace a Google Drive, iCloud, Dropbox o al PDF de confirmación.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="book-att-name" className={labelClass}>
                  Nombre del documento
                </label>
                <input
                  id="book-att-name"
                  type="text"
                  maxLength={200}
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                  placeholder="Ej. Billetes PDF o confirmación"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="book-att-url" className={labelClass}>
                  URL del documento
                </label>
                <input
                  id="book-att-url"
                  type="text"
                  maxLength={500}
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className={inputClass}
                />
              </div>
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
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Guardar reserva'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar reserva"
        description={
          deleting ? `¿Seguro que quieres eliminar "${deleting.name}"?` : ''
        }
        busy={busyDelete}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
