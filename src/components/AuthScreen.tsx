import React, { useState } from 'react';
import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import { dataService } from '../lib/dataService';
import { formatFirestoreUserMessage } from '../lib/firebase';
import { EditorialImage } from './ui';

export interface UnauthorizedState {
  email: string;
  reason: 'unverified' | 'not_invited' | 'slot_taken';
}

interface AuthScreenProps {
  unauthorized?: UnauthorizedState | null;
  onSignOut?: () => Promise<void>;
}

const GoogleMark: React.FC = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const AuthScreen: React.FC<AuthScreenProps> = ({ unauthorized, onSignOut }) => {
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await dataService.signInWithGoogle();
    } catch (err) {
      setError(formatFirestoreUserMessage(err, 'No se pudo iniciar sesión con Google.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSignOutClick = async () => {
    if (!onSignOut) return;
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] grid grid-cols-1 lg:grid-cols-12">
      {/* Left editorial photo panel */}
      <div className="relative h-56 sm:h-64 lg:h-auto lg:col-span-6 overflow-hidden border-b lg:border-b-0 lg:border-r border-[#E6E2DA]">
        <EditorialImage
          src="/src/assets/images/trip_kyoto_morning_1797506368718.jpg"
          alt="Calle tradicional en Kioto al amanecer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-[#1F211F]/40" />
        <div className="absolute bottom-6 left-6 right-6 lg:bottom-10 lg:left-10 lg:right-10 text-white">
          <p className="text-xs font-medium tracking-wide text-white/85">Espacio privado para dos</p>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight mt-1.5 leading-tight">
            Todos nuestros viajes, rutas y lugares favoritos en un solo lugar.
          </h1>
          <p className="hidden lg:block text-sm text-white/85 mt-3 max-w-md leading-relaxed">
            Itinerarios por días, reservas compartidas, presupuesto conjunto y restaurantes guardados con calma.
          </p>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="lg:col-span-6 flex items-center justify-center px-5 py-10 md:px-12">
        <div className="w-full max-w-md">
          <span className="text-lg font-semibold tracking-tight text-[#1F211F]">Our Trips</span>

          {unauthorized ? (
            <div className="mt-6 bg-white border border-[#E6E2DA] rounded-2xl p-6 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[#FAF4E8] text-[#9A6316] flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-[#1F211F]">
                  Espacio privado restringido
                </h2>
                <p className="text-sm text-[#6E716B] mt-2 leading-relaxed">
                  {unauthorized.reason === 'unverified'
                    ? 'Tu cuenta de Google debe tener el correo electrónico verificado para poder acceder.'
                    : unauthorized.reason === 'slot_taken'
                    ? 'Este espacio privado ya tiene sus dos cuentas vinculadas. Si necesitas cambiarla, pídele al titular que actualice tu invitación en Perfil.'
                    : 'Esta cuenta todavía no está autorizada para entrar en este espacio privado.'}
                </p>
              </div>

              {unauthorized.email && (
                <div className="px-3.5 py-2.5 bg-[#FAF8F5] border border-[#EEEAE2] rounded-lg">
                  <p className="text-xs text-[#6E716B]">Sesión iniciada como</p>
                  <p className="text-sm font-medium text-[#1F211F] break-all mt-0.5">
                    {unauthorized.email}
                  </p>
                </div>
              )}

              {unauthorized.reason === 'not_invited' && (
                <p className="text-xs text-[#6E716B] leading-relaxed">
                  Si eres la pareja invitada, pide al titular que añada exactamente este correo de Google en <span className="font-medium text-[#1F211F]">Perfil &gt; Invitar a tu pareja</span> y vuelve a entrar.
                </p>
              )}

              <button
                type="button"
                onClick={handleSignOutClick}
                disabled={signingOut}
                className="w-full py-2.5 min-h-[44px] px-4 bg-[#1F211F] hover:bg-[#343734] text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <LogOut className="w-4 h-4" />
                <span>{signingOut ? 'Cerrando sesión...' : 'Cerrar sesión y probar otra cuenta'}</span>
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-[#1F211F]">
                  Bienvenidos a vuestro cuaderno de viaje
                </h2>
                <p className="text-sm text-[#6E716B] mt-2 leading-relaxed">
                  Inicia sesión con tu cuenta de Google para acceder a vuestros viajes compartidos y mantener todo sincronizado en tiempo real en ambos móviles.
                </p>
              </div>

              {error && (
                <p className="text-xs text-[#B43B32] bg-[#FCF3F2] border border-[#EBC9C6] rounded-lg px-3.5 py-2.5 leading-relaxed">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-3 min-h-[48px] px-4 bg-white hover:bg-[#F3F0EA] text-[#1F211F] border border-[#D8D3C8] text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-3 disabled:opacity-60"
              >
                <GoogleMark />
                <span>{loading ? 'Abriendo Google...' : 'Continuar con Google'}</span>
              </button>

              <div className="pt-5 border-t border-[#E6E2DA] flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#556B50] shrink-0 mt-0.5" />
                <p className="text-xs text-[#6E716B] leading-relaxed">
                  Acceso exclusivo para dos personas. Solo pueden entrar el titular y la cuenta de Google que invite desde <span className="font-medium text-[#1F211F]">Perfil</span>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
