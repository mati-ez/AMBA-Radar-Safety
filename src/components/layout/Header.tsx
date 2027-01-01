import React from 'react';
import {Cloud, Eye, EyeOff, Home, MapPin, Moon, Sun} from 'lucide-react';
import {useApp} from '../../context/AppContext';

export const Header: React.FC = () => {
  const {
    theme,
    toggleTheme,
    appMode,
    setAppMode,
    privacyMode,
    togglePrivacyMode,
    isCloudOwner,
    setActiveSection,
  } = useApp();

  return (
    <header
      className="no-print sticky top-0 z-30 border-b transition-colors duration-300 ease-out backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-app) 88%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-2.5 sm:px-6">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('radar');
          }}
          className="text-[15px] font-bold tracking-tight whitespace-nowrap shrink-0 sm:text-lg"
          style={{color: 'var(--text-primary)'}}
        >
          AMBA Radar
        </a>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Selector Calle / Casa */}
          <div
            role="group"
            aria-label="Modo de uso"
            className="flex items-center rounded-xl p-0.5 sm:p-1"
            style={{backgroundColor: 'var(--bg-surface-muted)'}}
          >
            <button
              type="button"
              onClick={() => setAppMode('street')}
              aria-pressed={appMode === 'street'}
              className="tap-feedback flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs font-semibold whitespace-nowrap shrink-0 sm:min-h-[36px] sm:gap-1.5 sm:px-3"
              style={
                appMode === 'street'
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--accent-primary)',
                      boxShadow: 'var(--shadow-soft)',
                    }
                  : {color: 'var(--text-secondary)'}
              }
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Calle</span>
            </button>
            <button
              type="button"
              onClick={() => setAppMode('home')}
              aria-pressed={appMode === 'home'}
              className="tap-feedback flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs font-semibold whitespace-nowrap shrink-0 sm:min-h-[36px] sm:gap-1.5 sm:px-3"
              style={
                appMode === 'home'
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--accent-primary)',
                      boxShadow: 'var(--shadow-soft)',
                    }
                  : {color: 'var(--text-secondary)'}
              }
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Casa</span>
            </button>
          </div>

          {/* Atajo Nube / Cuenta */}
          <button
            type="button"
            onClick={() => setActiveSection('settings')}
            aria-label={isCloudOwner ? 'Sincronización en la nube activa' : 'Iniciar sesión en la nube o respaldar'}
            title={isCloudOwner ? 'Nube activa' : 'Nube y respaldo'}
            className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl border shrink-0 sm:h-10 sm:w-10"
            style={
              isCloudOwner
                ? {
                    backgroundColor: 'var(--accent-primary-soft)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary)',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <Cloud className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Toggle Privacidad ($) */}
          <button
            type="button"
            onClick={togglePrivacyMode}
            aria-pressed={privacyMode}
            aria-label={privacyMode ? 'Mostrar montos y datos sensibles' : 'Ocultar montos y datos sensibles'}
            title={privacyMode ? 'Mostrar datos ($)' : 'Ocultar datos ($)'}
            className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl border shrink-0 sm:h-10 sm:w-10"
            style={
              privacyMode
                ? {
                    backgroundColor: 'var(--accent-secondary-soft)',
                    borderColor: 'var(--accent-secondary)',
                    color: 'var(--accent-secondary)',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            {privacyMode ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {/* Toggle Tema con animación de rotación y escala */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            className="tap-feedback relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border shrink-0 sm:h-10 sm:w-10"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Sun
              aria-hidden="true"
              className={`h-4 w-4 transition-all duration-300 ease-out ${
                theme === 'dark'
                  ? 'rotate-180 scale-0 opacity-0'
                  : 'rotate-0 scale-100 opacity-100'
              }`}
              style={{position: 'absolute', color: 'var(--accent-secondary)'}}
            />
            <Moon
              aria-hidden="true"
              className={`h-4 w-4 transition-all duration-300 ease-out ${
                theme === 'dark'
                  ? 'rotate-0 scale-100 opacity-100'
                  : '-rotate-180 scale-0 opacity-0'
              }`}
              style={{position: 'absolute', color: 'var(--accent-primary)'}}
            />
          </button>
        </div>
      </div>
    </header>
  );
};
