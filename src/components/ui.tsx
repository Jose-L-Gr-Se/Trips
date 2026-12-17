import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Compass, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error';
  message: string;
}

export const ToastContainer: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-start gap-3 px-4 py-3 rounded-xl border bg-white text-sm text-[#1F211F] shadow-sm transition-opacity ${
            t.type === 'error' ? 'border-[#E6C5C2]' : 'border-[#D2DEC9]'
          }`}
        >
          {t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#B43B32] shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#556B50] shrink-0 mt-0.5" />
          )}
          <p className="flex-1 leading-snug">{t.message}</p>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Cerrar aviso"
            className="text-[#6E716B] hover:text-[#1F211F] p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-xl', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#1F211F]/35 backdrop-blur-[2px] p-0 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${maxWidth} bg-[#FAF8F5] md:rounded-2xl rounded-t-2xl border border-[#E6E2DA] max-h-[92vh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-5 md:px-6 py-4 border-b border-[#E6E2DA] bg-white">
          <div className="min-w-0">
            <h2 className="text-base md:text-lg font-semibold text-[#1F211F] tracking-tight truncate">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-[#6E716B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center rounded-lg text-[#6E716B] hover:text-[#1F211F] hover:bg-[#F3F0EA] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 md:px-6 py-5 flex-1">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Eliminar',
  destructive = true,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-[#4A4D48] leading-relaxed">{description}</p>
      <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-[#E6E2DA]">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#4A4D48] bg-white border border-[#E6E2DA] rounded-lg hover:bg-[#F3F0EA] transition-colors whitespace-nowrap"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`px-4 py-2.5 min-h-[44px] text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 ${
            destructive
              ? 'bg-[#B43B32] hover:bg-[#992F27]'
              : 'bg-[#556B50] hover:bg-[#445740]'
          }`}
        >
          {busy ? 'Procesando...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
};

export const EditorialImage: React.FC<{
  src?: string;
  alt: string;
  fallbackTitle?: string;
  className?: string;
}> = ({ src, alt, fallbackTitle, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFECE5] text-[#6E716B] px-4 text-center ${className}`}
      >
        <Compass className="w-6 h-6 text-[#556B50]/70 mb-2" strokeWidth={1.6} />
        {fallbackTitle && (
          <span className="text-xs font-medium text-[#4A4D48] line-clamp-2 max-w-[200px]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <div className="bg-white border border-[#E6E2DA] rounded-2xl px-6 py-12 text-center">
    <div className="w-11 h-11 rounded-xl bg-[#F3F0EA] text-[#556B50] flex items-center justify-center mx-auto mb-4">
      {icon}
    </div>
    <h3 className="text-base font-semibold text-[#1F211F]">{title}</h3>
    <p className="text-sm text-[#6E716B] max-w-md mx-auto mt-1.5 leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-5 inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#556B50] hover:bg-[#445740] rounded-lg transition-colors whitespace-nowrap"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const inputClass =
  'w-full px-3.5 py-2.5 min-h-[44px] bg-white border border-[#DDD8CE] rounded-lg text-sm text-[#1F211F] placeholder:text-[#8E918A] focus:outline-none focus:border-[#556B50] focus:ring-2 focus:ring-[#556B50]/15 transition-colors';

export const labelClass = 'block text-xs font-medium text-[#4A4D48] mb-1.5';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onSignOut?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || '';
    let friendly = 'Se ha producido un problema al sincronizar vuestros datos.';
    if (raw.includes('Quota exceeded')) {
      friendly =
        'Se ha alcanzado el límite diario gratuito de la base de datos. Vuelve a intentarlo mañana tras el reinicio automático.';
    } else if (
      raw.includes('Missing or insufficient permissions') ||
      raw.includes('PERMISSION_DENIED')
    ) {
      friendly =
        'No tienes permiso para ver este espacio o tu acceso ha sido actualizado. Vuelve a iniciar sesión o recarga la página.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('Our Trips ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-5">
          <div className="max-w-md w-full bg-white border border-[#E6E2DA] rounded-2xl p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-xl bg-[#FCF3F2] text-[#B43B32] flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold text-[#1F211F]">No se pudo cargar Our Trips</h1>
            <p className="text-sm text-[#6E716B] leading-relaxed">{this.state.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-sm font-medium rounded-lg transition-colors"
              >
                Recargar
              </button>
              {this.props.onSignOut && (
                <button
                  type="button"
                  onClick={() => {
                    this.props.onSignOut?.();
                    this.setState({ hasError: false, message: '' });
                  }}
                  className="px-4 py-2.5 min-h-[44px] bg-white hover:bg-[#F3F0EA] text-[#1F211F] border border-[#DDD8CE] text-sm font-medium rounded-lg transition-colors"
                >
                  Cerrar sesión
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
