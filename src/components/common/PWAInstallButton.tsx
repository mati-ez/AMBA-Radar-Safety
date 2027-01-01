import React, {useState} from 'react';
import {Download, Share, X} from 'lucide-react';
import {usePWAInstall} from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`tap-feedback flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3.5 text-xs' : 'min-h-[44px] w-full px-4 text-sm'
        }`}
        style={{
          backgroundColor: 'var(--accent-primary)',
          color: 'var(--accent-primary-fg)',
        }}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>Instalar app en el celular</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`tap-feedback flex items-center justify-center gap-2 rounded-xl border font-semibold whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[40px] px-3.5 text-xs' : 'min-h-[44px] w-full px-4 text-sm'
          }`}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <Share className="h-4 w-4" aria-hidden="true" />
          <span>Cómo instalar en iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="surface-card animate-sheet-in w-full max-w-sm rounded-3xl p-6">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                  Instalar en iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar"
                  className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface-muted)'}}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm" style={{color: 'var(--text-secondary)'}}>
                <li>
                  1. Tocá el botón <strong style={{color: 'var(--text-primary)'}}>Compartir</strong> en la barra de Safari.
                </li>
                <li>
                  2. Bajá y elegí <strong style={{color: 'var(--text-primary)'}}>Agregar a inicio</strong>.
                </li>
                <li>
                  3. Confirmá con <strong style={{color: 'var(--text-primary)'}}>Agregar</strong> para usarla offline.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="tap-feedback mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-fg)',
                }}
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
