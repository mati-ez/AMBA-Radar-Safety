import React, {useState} from 'react';
import {ExternalLink, FileText, Map as MapIcon, Navigation, WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {buildGoogleMapsEmbedUrl, buildGoogleMapsSearchUrl} from '../../lib/calculations';
import type {AddressInfo} from '../../types';

interface MapPreviewProps {
  address: AddressInfo;
  zone?: string;
  compact?: boolean;
}

export const MapPreview: React.FC<MapPreviewProps> = ({address, zone = '', compact = false}) => {
  const isOnline = useOnlineStatus();
  const [preferText, setPreferText] = useState(false);

  const hasAddress = Boolean(address.streetAndNumber.trim() || address.localityOrDistrict.trim());
  const fullAddress = [address.streetAndNumber.trim(), address.localityOrDistrict.trim() || zone.trim()]
    .filter(Boolean)
    .join(', ');

  const canShowMap = isOnline && hasAddress && !preferText;
  const embedUrl = buildGoogleMapsEmbedUrl(address.streetAndNumber, address.localityOrDistrict || zone);
  const externalUrl = buildGoogleMapsSearchUrl({address, zone});

  return (
    <div
      className="overflow-hidden rounded-2xl border"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'var(--bg-surface-muted)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5"
        style={{borderColor: 'var(--border-subtle)'}}
      >
        <div className="flex items-center gap-2 text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
          {isOnline ? (
            <MapIcon className="h-3.5 w-3.5" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" style={{color: 'var(--status-amber)'}} aria-hidden="true" />
          )}
          <span>{canShowMap ? 'Vista de mapa' : 'Referencia offline en texto'}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {isOnline && hasAddress && (
            <button
              type="button"
              onClick={() => setPreferText((v) => !v)}
              className="tap-feedback flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {preferText ? (
                <>
                  <MapIcon className="h-3 w-3" aria-hidden="true" />
                  <span>Ver mapa</span>
                </>
              ) : (
                <>
                  <FileText className="h-3 w-3" aria-hidden="true" />
                  <span>Solo texto</span>
                </>
              )}
            </button>
          )}
          {hasAddress && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-feedback flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <span>Abrir Maps</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {canShowMap ? (
        <div className="relative w-full" style={{height: compact ? '190px' : '240px'}}>
          <iframe
            title={`Mapa de ${fullAddress}`}
            src={embedUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="h-full w-full border-0"
          />
        </div>
      ) : null}

      <div className="space-y-2.5 p-3.5 text-xs" style={{color: 'var(--text-primary)'}}>
        {!isOnline && (
          <p className="font-medium" style={{color: 'var(--status-amber)'}}>
            Sin conexión: el mapa embebido no está disponible. Usá estas referencias escritas.
          </p>
        )}

        {hasAddress ? (
          <div>
            <p className="font-semibold" style={{color: 'var(--text-primary)'}}>
              {fullAddress}
            </p>
            {address.floorOrUnit.trim() && (
              <p className="mt-0.5" style={{color: 'var(--text-secondary)'}}>
                Acceso: {address.floorOrUnit}
              </p>
            )}
          </div>
        ) : (
          <p style={{color: 'var(--text-secondary)'}}>
            Completá calle/altura y localidad para generar el mapa y la ficha offline.
          </p>
        )}

        {address.offlineReference.trim() && (
          <div className="flex items-start gap-2 pt-1">
            <Navigation
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              style={{color: 'var(--accent-primary)'}}
              aria-hidden="true"
            />
            <div>
              <span className="font-semibold" style={{color: 'var(--text-primary)'}}>
                Referencia:{' '}
              </span>
              <span style={{color: 'var(--text-secondary)'}}>{address.offlineReference}</span>
            </div>
          </div>
        )}

        {address.planBReturn.trim() && (
          <div className="flex items-start gap-2">
            <MapIcon
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              style={{color: 'var(--accent-secondary)'}}
              aria-hidden="true"
            />
            <div>
              <span className="font-semibold" style={{color: 'var(--text-primary)'}}>
                Plan B vuelta:{' '}
              </span>
              <span style={{color: 'var(--text-secondary)'}}>{address.planBReturn}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
