import React from 'react';
import {Bus, Compass, Database, ShieldAlert, Wallet} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import type {AppSection} from '../../types';

const NAV_ITEMS: Array<{id: AppSection; label: string; icon: React.ComponentType<{className?: string}>}> = [
  {id: 'radar', label: 'Radar', icon: Compass},
  {id: 'transit', label: 'Viajes', icon: Bus},
  {id: 'budget', label: 'Gastos', icon: Wallet},
  {id: 'safety', label: 'Seguridad', icon: ShieldAlert},
  {id: 'settings', label: 'Datos', icon: Database},
];

export const BottomNav: React.FC = () => {
  const {activeSection, setActiveSection} = useApp();

  return (
    <nav
      aria-label="Navegación principal móvil"
      className="no-print fixed bottom-0 left-0 right-0 z-30 border-t backdrop-blur-md md:hidden pb-safe transition-colors duration-300 ease-out"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="grid h-14 grid-cols-5 items-center px-0.5">
        {NAV_ITEMS.map(({id, label, icon: Icon}) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              aria-current={isActive ? 'page' : undefined}
              className="tap-feedback flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5"
              style={{
                color: isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export const DesktopNavTabs: React.FC = () => {
  const {activeSection, setActiveSection} = useApp();

  return (
    <nav
      aria-label="Secciones"
      className="no-print hidden md:flex items-center gap-1 rounded-2xl p-1.5 w-fit"
      style={{
        backgroundColor: 'var(--bg-surface-muted)',
      }}
    >
      {NAV_ITEMS.map(({id, label, icon: Icon}) => {
        const isActive = activeSection === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setActiveSection(id)}
            aria-current={isActive ? 'page' : undefined}
            className="tap-feedback flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap shrink-0"
            style={
              isActive
                ? {
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--accent-primary)',
                    boxShadow: 'var(--shadow-soft)',
                  }
                : {
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
};
