import React, { useEffect, useState } from 'react';
import {
  LogOut,
  Mail,
  RotateCcw,
  Trash2,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import {
  DIETARY_TAG_LABELS,
  TRAVEL_INTEREST_OPTIONS,
  TRAVEL_PACE_LABELS,
  type DietaryTag,
  type HouseholdInfo,
  type Preferences,
  type TravelPace,
  type UserProfile,
} from '../types';
import { ConfirmDialog, inputClass, labelClass } from './ui';

interface ProfileViewProps {
  user: UserProfile;
  household: HouseholdInfo;
  isOwner: boolean;
  members: UserProfile[];
  preferences: Preferences;
  hasDemoData: boolean;
  onSavePreferences: (payload: Partial<Preferences>) => Promise<void>;
  onUpdateName: (name: string) => Promise<void>;
  onUpdatePartnerEmail: (email: string | null) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
  onLogout: () => Promise<void>;
}

const DIETARY_KEYS: DietaryTag[] = [
  'vegano',
  'vegetariano',
  'sin_gluten',
  'sin_lactosa',
  'local',
  'especialidad',
];

const PACE_KEYS: TravelPace[] = ['relajado', 'equilibrado', 'intenso'];

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  household,
  isOwner,
  members,
  preferences,
  hasDemoData,
  onSavePreferences,
  onUpdateName,
  onUpdatePartnerEmail,
  onLoadDemo,
  onClearDemo,
  onLogout,
}) => {
  const [nameDraft, setNameDraft] = useState(user.name);
  const [savingName, setSavingName] = useState(false);

  const [partnerEmailDraft, setPartnerEmailDraft] = useState(household.partnerEmail || '');
  const [savingPartner, setSavingPartner] = useState(false);
  const [partnerError, setPartnerError] = useState('');
  const [confirmRemovePartner, setConfirmRemovePartner] = useState(false);

  const [dietary, setDietary] = useState<DietaryTag[]>(preferences.dietary_preferences || []);
  const [defaultBudget, setDefaultBudget] = useState(preferences.default_budget || 1800);
  const [interests, setInterests] = useState<string[]>(preferences.travel_interests || []);
  const [pace, setPace] = useState<TravelPace>(preferences.travel_pace || 'equilibrado');
  const [accommPref, setAccommPref] = useState(preferences.accommodation_preferences || '');
  const [transportPref, setTransportPref] = useState(preferences.transport_preferences || '');
  const [savingPref, setSavingPref] = useState(false);

  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [busyDemo, setBusyDemo] = useState(false);

  useEffect(() => {
    setNameDraft(user.name);
  }, [user.name]);

  useEffect(() => {
    setPartnerEmailDraft(household.partnerEmail || '');
  }, [household.partnerEmail]);

  useEffect(() => {
    setDietary(preferences.dietary_preferences || []);
    setDefaultBudget(preferences.default_budget || 1800);
    setInterests(preferences.travel_interests || []);
    setPace(preferences.travel_pace || 'equilibrado');
    setAccommPref(preferences.accommodation_preferences || '');
    setTransportPref(preferences.transport_preferences || '');
  }, [preferences]);

  const toggleDietary = (tag: DietaryTag) => {
    setDietary((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim() || nameDraft.trim() === user.name) return;
    setSavingName(true);
    try {
      await onUpdateName(nameDraft.trim());
    } finally {
      setSavingName(false);
    }
  };

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setPartnerError('');
    const normalized = partnerEmailDraft.trim().toLowerCase();
    if (!normalized || !normalized.includes('@') || !normalized.includes('.')) {
      setPartnerError('Introduce un correo de Google válido.');
      return;
    }
    if (normalized === household.ownerEmail.toLowerCase()) {
      setPartnerError('Ese es tu propio correo. Introduce el correo de Google de tu pareja.');
      return;
    }
    setSavingPartner(true);
    try {
      await onUpdatePartnerEmail(normalized);
    } catch (err) {
      setPartnerError(err instanceof Error ? err.message : 'No se pudo guardar la invitación.');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleConfirmRemovePartner = async () => {
    setSavingPartner(true);
    setPartnerError('');
    try {
      await onUpdatePartnerEmail(null);
      setConfirmRemovePartner(false);
    } catch (err) {
      setPartnerError(err instanceof Error ? err.message : 'No se pudo retirar el acceso.');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPref(true);
    try {
      await onSavePreferences({
        dietary_preferences: dietary,
        default_budget: Math.max(0, Number(defaultBudget) || 0),
        travel_interests: interests,
        travel_pace: pace,
        accommodation_preferences: accommPref.trim(),
        transport_preferences: transportPref.trim(),
      });
    } finally {
      setSavingPref(false);
    }
  };

  const handleClearDemoConfirm = async () => {
    setBusyDemo(true);
    try {
      await onClearDemo();
      setConfirmClearDemo(false);
    } finally {
      setBusyDemo(false);
    }
  };

  const handleLoadDemoClick = async () => {
    setBusyDemo(true);
    try {
      await onLoadDemo();
    } finally {
      setBusyDemo(false);
    }
  };

  const partnerJoined = Boolean(household.partnerUid);
  const partnerChanged =
    partnerEmailDraft.trim().toLowerCase() !== (household.partnerEmail || '').toLowerCase();

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6E716B]">Ajustes y preferencias</p>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1F211F] mt-1">
            Perfil y preferencias
          </h1>
          <p className="text-sm text-[#6E716B] mt-1">
            Las preferencias guardadas aquí se aplican automáticamente al crear cada nuevo viaje y al analizar vuestro itinerario.
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white hover:bg-[#FCF3F2] text-[#4A4D48] hover:text-[#B43B32] border border-[#DDD8CE] text-sm font-medium rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>

      {/* Account & Couple Space */}
      <section className="bg-white border border-[#E6E2DA] rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form onSubmit={handleSaveName} className="space-y-3">
            <h2 className="text-base font-semibold text-[#1F211F]">Tu perfil</h2>
            <div>
              <label htmlFor="profile-name" className={labelClass}>
                Nombre visible
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="profile-name"
                  type="text"
                  maxLength={80}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className={inputClass}
                />
                <button
                  type="submit"
                  disabled={savingName || !nameDraft.trim() || nameDraft.trim() === user.name}
                  className="px-4 py-2.5 min-h-[44px] bg-[#1F211F] hover:bg-[#343734] text-white text-xs font-medium rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  {savingName ? '...' : 'Actualizar'}
                </button>
              </div>
              {user.email && <p className="text-xs text-[#6E716B] mt-1.5">{user.email}</p>}
            </div>
          </form>

          <div>
            <h2 className="text-base font-semibold text-[#1F211F] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#556B50]" />
              <span>Miembros del espacio ({members.length}/2)</span>
            </h2>
            <p className="text-xs text-[#6E716B] mt-1 leading-relaxed">
              Espacio privado compartido para dos personas. Ambos editáis los mismos viajes con sincronización en directo.
            </p>
            <div className="mt-3 divide-y divide-[#F1EDE5] border border-[#EEEAE2] rounded-xl bg-[#FAF8F5]">
              {members.map((m) => (
                <div key={m.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-[#1F211F] truncate">
                    {m.name} {m.id === user.id ? '(Tú)' : ''}
                  </p>
                  <span className="text-xs text-[#6E716B] shrink-0">
                    {m.role === 'owner' ? 'Titular' : 'Pareja'}
                  </span>
                </div>
              ))}
              {members.length < 2 && (
                <div className="px-3.5 py-2.5 text-xs text-[#6E716B]">
                  {household.partnerEmail
                    ? isOwner
                      ? `Invitación pendiente para ${household.partnerEmail}. En cuanto entre con Google se unirá automáticamente.`
                      : 'Invitación pendiente de aceptar.'
                    : 'Añade abajo el correo de Google de tu pareja para darle acceso.'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Partner Invite Control (Owner only) */}
        <div className="pt-6 border-t border-[#EEEAE2]">
          {isOwner ? (
            <form onSubmit={handleSavePartner} className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#1F211F] flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-[#556B50]" />
                    <span>Invitar a tu pareja (correo de Google)</span>
                  </h3>
                  <p className="text-xs text-[#6E716B] mt-0.5 leading-relaxed">
                    {partnerJoined
                      ? `Tu pareja ya forma parte del espacio con ${household.partnerEmail}. Si cambias el correo, la cuenta anterior perderá el acceso.`
                      : 'Solo esta dirección de Gmail podrá entrar en vuestro espacio cuando pulse "Continuar con Google".'}
                  </p>
                </div>
                {household.partnerEmail && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemovePartner(true)}
                    disabled={savingPartner}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B43B32] hover:underline self-start sm:self-center whitespace-nowrap"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Quitar acceso</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-xl">
                <div className="relative flex-1">
                  <Mail className="w-4 h-4 text-[#8E918A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="partner-email"
                    type="email"
                    maxLength={200}
                    value={partnerEmailDraft}
                    onChange={(e) => {
                      setPartnerEmailDraft(e.target.value);
                      setPartnerError('');
                    }}
                    placeholder="pareja@gmail.com"
                    className={`${inputClass} pl-10`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPartner || !partnerEmailDraft.trim() || !partnerChanged}
                  className="px-4 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-xs sm:text-sm font-medium rounded-lg transition-colors disabled:opacity-45 whitespace-nowrap"
                >
                  {savingPartner
                    ? 'Guardando...'
                    : household.partnerEmail
                    ? 'Actualizar invitación'
                    : 'Guardar invitación'}
                </button>
              </div>

              {partnerError && (
                <p className="text-xs text-[#B43B32] bg-[#FCF3F2] border border-[#EBC9C6] rounded-lg px-3 py-2 max-w-xl">
                  {partnerError}
                </p>
              )}
            </form>
          ) : (
            <p className="text-xs text-[#6E716B] leading-relaxed">
              Estás compartiendo este espacio privado como pareja invitada. El titular gestiona el acceso de las dos cuentas.
            </p>
          )}
        </div>
      </section>

      {/* Reusable Travel Preferences */}
      <form
        onSubmit={handleSavePreferences}
        className="bg-white border border-[#E6E2DA] rounded-2xl p-5 sm:p-6 space-y-6"
      >
        <div>
          <h2 className="text-base font-semibold text-[#1F211F]">
            Preferencias personales de viaje
          </h2>
          <p className="text-xs text-[#6E716B] mt-1">
            Se reutilizan como valores iniciales cuando creáis un nuevo viaje y calibran las alertas de ritmo diario.
          </p>
        </div>

        {/* Dietary preferences */}
        <div>
          <span className={labelClass}>Preferencias gastronómicas</span>
          <div className="flex flex-wrap gap-2">
            {DIETARY_KEYS.map((tag) => {
              const active = dietary.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleDietary(tag)}
                  className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-colors ${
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

        {/* Travel interests */}
        <div>
          <span className={labelClass}>Intereses turísticos</span>
          <div className="flex flex-wrap gap-2">
            {TRAVEL_INTEREST_OPTIONS.map((item) => {
              const active = interests.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleInterest(item)}
                  className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-colors ${
                    active
                      ? 'bg-[#1F211F] text-white border-[#1F211F]'
                      : 'bg-white text-[#4A4D48] border-[#DDD8CE] hover:border-[#1F211F]'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {/* Travel pace */}
        <div>
          <span className={labelClass}>Ritmo de viaje</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {PACE_KEYS.map((k) => {
              const meta = TRAVEL_PACE_LABELS[k];
              const active = pace === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPace(k)}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    active
                      ? 'border-[#556B50] bg-[#F5F8F4]'
                      : 'border-[#E6E2DA] bg-white hover:border-[#CFC9BD]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#1F211F]">{meta.label}</p>
                  <p className="text-xs text-[#6E716B] mt-1 leading-relaxed">{meta.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="pref-budget" className={labelClass}>
              Presupuesto habitual (€)
            </label>
            <input
              id="pref-budget"
              type="number"
              min={0}
              max={1000000}
              step={100}
              value={defaultBudget}
              onChange={(e) => setDefaultBudget(Number(e.target.value))}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="pref-accomm" className={labelClass}>
              Preferencia de alojamiento
            </label>
            <input
              id="pref-accomm"
              type="text"
              maxLength={300}
              value={accommPref}
              onChange={(e) => setAccommPref(e.target.value)}
              placeholder="Ej. Hotel boutique céntrico o apartamento"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="pref-transport" className={labelClass}>
              Preferencia de transporte
            </label>
            <input
              id="pref-transport"
              type="text"
              maxLength={300}
              value={transportPref}
              onChange={(e) => setTransportPref(e.target.value)}
              placeholder="Ej. Tren directo o coche de alquiler"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-[#EEEAE2]">
          <button
            type="submit"
            disabled={savingPref}
            className="px-5 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
          >
            {savingPref ? 'Guardando...' : 'Guardar preferencias'}
          </button>
        </div>
      </form>

      {/* Optional Demo Data Controls */}
      <section className="bg-white border border-[#E6E2DA] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="text-base font-semibold text-[#1F211F]">Viajes de ejemplo (opcional)</h2>
          <p className="text-xs text-[#6E716B] mt-1 leading-relaxed">
            Puedes cargar dos escapadas de muestra (Kioto y Toscana) para explorar cómo se ven el itinerario, las reservas y el presupuesto, y eliminarlas en un clic sin tocar vuestros propios viajes.
          </p>
        </div>

        <div className="shrink-0">
          {hasDemoData ? (
            <button
              type="button"
              onClick={() => setConfirmClearDemo(true)}
              disabled={busyDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] bg-white hover:bg-[#FCF3F2] text-[#B43B32] border border-[#EBC9C6] text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Eliminar datos de ejemplo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLoadDemoClick}
              disabled={busyDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] bg-[#FAF8F5] hover:bg-[#F3F0EA] text-[#1F211F] border border-[#DDD8CE] text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{busyDemo ? 'Cargando...' : 'Cargar viajes de ejemplo'}</span>
            </button>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmRemovePartner}
        title="Quitar acceso de tu pareja"
        description={`Se revocará el acceso de ${household.partnerEmail || 'la cuenta invitada'} a este espacio privado. Vuestros viajes y reservas se conservarán intactos.`}
        confirmLabel="Quitar acceso"
        busy={savingPartner}
        onCancel={() => setConfirmRemovePartner(false)}
        onConfirm={handleConfirmRemovePartner}
      />

      <ConfirmDialog
        open={confirmClearDemo}
        title="Eliminar datos de demostración"
        description="Se eliminarán únicamente los viajes y lugares de ejemplo. Todos los viajes, reservas o lugares que hayáis creado vosotros se conservarán intactos."
        confirmLabel="Eliminar ejemplos"
        busy={busyDemo}
        onCancel={() => setConfirmClearDemo(false)}
        onConfirm={handleClearDemoConfirm}
      />
    </div>
  );
};
