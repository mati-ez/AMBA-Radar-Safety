import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BookmarkPlus,
  Bus,
  ExternalLink,
  Loader2,
  LocateFixed,
  RefreshCw,
  TrainFront,
} from 'lucide-react';
import {
  AMBA_QUICK_ZONES,
  fetchNearbyOsmStops,
  formatFreshnessDate,
  type OsmNearbyResult,
  type OsmStop,
} from '../../lib/osmTransit';
import type {SavedTransitLine, TransitMode} from '../../types';

interface NearbyOsmStopsProps {
  userLocation: {lat: number; lng: number} | null;
  onLocationChange: (loc: {lat: number; lng: number}) => void;
  onSaveStopLine: (line: Omit<SavedTransitLine, 'id'>) => void;
}

type KindFilter = 'all' | 'bus' | 'rail';

export const NearbyOsmStops: React.FC<NearbyOsmStopsProps> = ({
  userLocation,
  onLocationChange,
  onSaveStopLine,
}) => {
  const [radius, setRadius] = useState<400 | 700>(400);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [selectedZoneId, setSelectedZoneId] = useState<string>(userLocation ? 'gps' : '');
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OsmNearbyResult | null>(null);

  const activeCoords = useMemo(() => {
    if (selectedZoneId === 'gps' && userLocation) return userLocation;
    const zone = AMBA_QUICK_ZONES.find((z) => z.id === selectedZoneId);
    if (zone) return {lat: zone.lat, lng: zone.lng};
    return userLocation;
  }, [selectedZoneId, userLocation]);

  const loadStops = useCallback(
    async (coords: {lat: number; lng: number}, r: number, force = false) => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchNearbyOsmStops(coords.lat, coords.lng, r, force);
        setResult(data);
      } catch {
        setError('OpenStreetMap tardó en responder. Probá actualizar en unos segundos.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!activeCoords) return;
    void loadStops(activeCoords, radius, false);
  }, [activeCoords, radius, loadStops]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError('Tu navegador no permite obtener la ubicación GPS.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {lat: pos.coords.latitude, lng: pos.coords.longitude};
        onLocationChange(coords);
        setSelectedZoneId('gps');
        setLocating(false);
      },
      () => {
        setError('No pudimos obtener tu ubicación. Revisá el permiso de GPS o elegí una zona.');
        setLocating(false);
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 60000}
    );
  };

  const filteredStops = useMemo(() => {
    const stops = result?.stops ?? [];
    if (kindFilter === 'all') return stops;
    if (kindFilter === 'bus') return stops.filter((s) => s.kind === 'bus');
    return stops.filter((s) => s.kind === 'train' || s.kind === 'subte');
  }, [result, kindFilter]);

  const handleSave = (stop: OsmStop) => {
    const firstLine = stop.lines[0];
    const mode: TransitMode = stop.kind === 'subte' ? 'subte' : stop.kind === 'train' ? 'train' : 'bus';
    const lineLabel = firstLine
      ? firstLine.ref
      : stop.kind === 'bus'
        ? 'Colectivo'
        : stop.kind === 'subte'
          ? 'Subte'
          : 'Tren';
    onSaveStopLine({
      mode,
      line: lineLabel,
      branch: firstLine?.destination ?? '',
      stopOrStation: stop.name,
      fare: mode === 'bus' ? 1002.8 : mode === 'subte' ? 1200 : 450,
      frequencyMinutes: 10,
      scheduleTimes: '',
      notes:
        stop.lines.length > 1
          ? `También pasan: ${stop.lines.slice(1, 8).map((l) => l.ref).join(', ')}`
          : 'Guardada desde OpenStreetMap',
    });
  };

  return (
    <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
            Paradas cercanas
          </h2>
          <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
            {result?.newestEditAt
              ? `OpenStreetMap · última edición ${formatFreshnessDate(result.newestEditAt)}`
              : 'Datos comunitarios de OpenStreetMap (sin API key).'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {activeCoords && (
            <button
              type="button"
              onClick={() => void loadStops(activeCoords, radius, true)}
              disabled={loading}
              aria-label="Actualizar paradas"
              className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={handleUseGps}
            disabled={locating}
            className="tap-feedback flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-fg)',
            }}
          >
            {locating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{locating ? 'Ubicando...' : 'Mi ubicación'}</span>
          </button>
        </div>
      </div>

      {/* Selector de zona rápido + radio + tipo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Elegir zona"
          value={selectedZoneId}
          onChange={(e) => setSelectedZoneId(e.target.value)}
          className="min-h-[36px] rounded-xl border px-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <option value="" disabled>
            O elegí una zona de AMBA...
          </option>
          {userLocation && <option value="gps">Mi ubicación GPS</option>}
          {AMBA_QUICK_ZONES.map((z) => (
            <option key={z.id} value={z.id}>
              {z.label}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Radio de búsqueda"
            className="flex items-center rounded-xl p-0.5"
            style={{backgroundColor: 'var(--bg-surface-muted)'}}
          >
            {([400, 700] as const).map((r) => {
              const active = radius === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadius(r)}
                  aria-pressed={active}
                  className="tap-feedback min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold font-mono-num"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--accent-primary)',
                          boxShadow: 'var(--shadow-soft)',
                        }
                      : {color: 'var(--text-secondary)'}
                  }
                >
                  {r} m
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Filtrar por transporte"
            className="flex items-center rounded-xl p-0.5"
            style={{backgroundColor: 'var(--bg-surface-muted)'}}
          >
            {(
              [
                {id: 'all', label: 'Todas'},
                {id: 'bus', label: 'Bondi'},
                {id: 'rail', label: 'Tren'},
              ] as const
            ).map((opt) => {
              const active = kindFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKindFilter(opt.id)}
                  aria-pressed={active}
                  className="tap-feedback min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--accent-primary)',
                          boxShadow: 'var(--shadow-soft)',
                        }
                      : {color: 'var(--text-secondary)'}
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {!activeCoords && !loading && (
        <div
          className="rounded-xl px-4 py-5 text-center text-xs leading-relaxed"
          style={{backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)'}}
        >
          Tocá <strong style={{color: 'var(--text-primary)'}}>Mi ubicación</strong> o elegí una zona para ver las paradas y estaciones cercanas junto con las líneas que pasan.
        </div>
      )}

      {error && (
        <p className="text-xs font-medium" style={{color: 'var(--status-danger)'}}>
          {error}
        </p>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-6 text-xs" style={{color: 'var(--text-secondary)'}}>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Consultando paradas en OpenStreetMap...</span>
        </div>
      )}

      {!loading && activeCoords && !error && filteredStops.length === 0 && result && (
        <p className="py-4 text-center text-xs" style={{color: 'var(--text-secondary)'}}>
          No encontramos paradas en {radius} m con ese filtro. Probá ampliar a 700 m.
        </p>
      )}

      {!loading && filteredStops.length > 0 && (
        <ul className="divide-y max-h-[360px] overflow-y-auto pr-1" style={{borderColor: 'var(--border-subtle)'}}>
          {filteredStops.map((stop) => {
            const Icon = stop.kind === 'bus' ? Bus : TrainFront;
            return (
              <li
                key={stop.id}
                className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                style={{borderColor: 'var(--border-subtle)'}}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <Icon
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{
                      color: stop.kind === 'bus' ? 'var(--accent-secondary)' : 'var(--accent-primary)',
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <p className="truncate text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
                        {stop.name}
                      </p>
                      <span className="font-mono-num shrink-0 text-[11px]" style={{color: 'var(--text-secondary)'}}>
                        {stop.distanceMeters} m · {stop.walkMinutes} min
                      </span>
                    </div>

                    {stop.lines.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {stop.lines.slice(0, 10).map((line) => (
                          <span
                            key={`${stop.id}-${line.mode}-${line.ref}`}
                            title={line.destination ? `${line.name} → ${line.destination}` : line.name}
                            className="inline-flex items-center rounded-md px-1.5 py-0.5 font-mono-num text-[11px] font-semibold"
                            style={{
                              backgroundColor:
                                line.mode === 'bus'
                                  ? 'var(--accent-secondary-soft)'
                                  : 'var(--accent-primary-soft)',
                              color:
                                line.mode === 'bus'
                                  ? 'var(--accent-secondary)'
                                  : 'var(--accent-primary)',
                            }}
                          >
                            {line.ref}
                          </span>
                        ))}
                        {stop.lines.length > 10 && (
                          <span className="text-[11px] self-center" style={{color: 'var(--text-secondary)'}}>
                            +{stop.lines.length - 10}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="mt-0.5 text-[11px]" style={{color: 'var(--text-secondary)'}}>
                        Sin líneas etiquetadas en OSM
                      </p>
                    )}

                    {stop.lastEditedAt && (
                      <p className="mt-1 text-[10px]" style={{color: 'var(--text-secondary)'}}>
                        Editada {formatFreshnessDate(stop.lastEditedAt)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSave(stop)}
                    title="Guardar en offline"
                    aria-label={`Guardar ${stop.name}`}
                    className="tap-feedback flex h-8 w-8 items-center justify-center rounded-lg"
                    style={{color: 'var(--text-secondary)'}}
                  >
                    <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <a
                    href={stop.osmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Ver parada en OpenStreetMap"
                    aria-label={`Abrir ${stop.name} en OpenStreetMap`}
                    className="tap-feedback flex h-8 w-8 items-center justify-center rounded-lg"
                    style={{color: 'var(--accent-primary)'}}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="pt-1 text-[11px]" style={{color: 'var(--text-secondary)'}}>
        Datos de paradas y recorridos:{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          © OpenStreetMap contributors
        </a>
        .
      </p>
    </section>
  );
};
