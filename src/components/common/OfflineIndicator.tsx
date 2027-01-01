import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print mx-auto mt-3 flex max-w-6xl items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-xs font-medium sm:mx-6 lg:mx-auto"
      style={{
        backgroundColor: 'var(--status-amber-soft)',
        borderColor: 'var(--status-amber)',
        color: 'var(--text-primary)',
      }}
    >
      <WifiOff className="h-4 w-4 shrink-0" style={{color: 'var(--status-amber)'}} aria-hidden="true" />
      <span>Sin conexión — Estás viendo tus datos guardados y referencias offline.</span>
    </div>
  );
};
