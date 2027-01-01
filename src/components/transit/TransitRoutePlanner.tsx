import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {APIProvider, Map as GoogleMap, useMap, useMapsLibrary} from '@vis.gl/react-google-maps';
import {
  ArrowUpDown,
  Bus,
  ExternalLink,
  Footprints,
  Loader2,
  LocateFixed,
  Navigation,
  TrainFront,
  X,
} from 'lucide-react';
import {
  dispatchQuotaExceeded,
  isQuotaError,
  useAutocompleteSuggestions,
} from '../../hooks/useAutocompleteSuggestions';
import type {JobApplication} from '../../types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
const AMBA_CENTER: google.maps.LatLngLiteral = {lat: -34.6037, lng: -58.3816};
const AMBA_BIAS_CIRCLE = {center: AMBA_CENTER, radius: 50000};

type TransitPrefOption = 'BEST' | 'FEWER_TRANSFERS' | 'LESS_WALKING';

interface RouteEndpoint {
  label: string;
  value: string | google.maps.LatLngLiteral;
}

interface ParsedTransitStep {
  mode: string;
  durationText: string;
  distanceText: string;
  instructions: string;
  isTransit: boolean;
  lineLabel: string;
  lineColor: string;
  lineTextColor: string;
  vehicleType: string;
  vehicleName: string;
  departureStop: string;
  arrivalStop: string;
  departureTime: string;
  arrivalTime: string;
  headsign: string;
  stopCount: number;
}

interface ParsedRouteSummary {
  id: number;
  durationMillis: number;
  durationText: string;
  distanceText: string;
  summaryLine: string;
  departureLabel: string;
  arrivalLabel: string;
  warnings: string[];
  hasWalking: boolean;
  steps: ParsedTransitStep[];
}

interface TransitRoutePlannerProps {
  activeJobs: JobApplication[];
  userLocation: google.maps.LatLngLiteral | null;
  onLocationChange: (loc: google.maps.LatLngLiteral | null) => void;
}

function formatDurationMs(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

function formatDistanceMeters(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function formatClock(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es-AR', {hour: '2-digit', minute: '2-digit'});
}

function extractLineChip(line: google.maps.routes.TransitLine | null): {
  label: string;
  color: string;
  textColor: string;
  vehicleType: string;
  vehicleName: string;
} {
  const rawShort = line?.shortName?.trim() ?? '';
  const rawName = line?.name?.trim() ?? '';
  const label = rawShort || rawName || 'Transporte';
  const vehicleType = line?.vehicle?.vehicleType ?? '';
  const vehicleName = line?.vehicle?.name ?? '';
  const rawColor = line?.color?.trim() ?? '';
  const rawTextColor = line?.textColor?.trim() ?? '';
  return {
    label,
    color: /^#[0-9a-fA-F]{3,8}$/.test(rawColor) ? rawColor : '',
    textColor: /^#[0-9a-fA-F]{3,8}$/.test(rawTextColor) ? rawTextColor : '#FFFFFF',
    vehicleType,
    vehicleName,
  };
}

function parseRoute(route: google.maps.routes.Route, index: number): ParsedRouteSummary {
  const leg = route.legs?.[0];
  const durationMillis = route.durationMillis ?? leg?.durationMillis ?? 0;
  const distanceMeters = route.distanceMeters ?? leg?.distanceMeters ?? 0;

  const steps: ParsedTransitStep[] = [];
  let hasWalking = false;
  let firstDep = '';
  let lastArr = '';
  const transitLabels: string[] = [];

  for (const step of leg?.steps ?? []) {
    const mode = step.travelMode ?? 'WALKING';
    const td = step.transitDetails;
    const isTransit = mode === 'TRANSIT' || Boolean(td);
    const stepDurationMs = step.staticDurationMillis ?? 0;
    const stepDistance = step.distanceMeters ?? 0;

    if (!isTransit) {
      if (stepDistance < 25 && stepDurationMs < 30000) continue;
      hasWalking = true;
      steps.push({
        mode,
        durationText: stepDurationMs > 0 ? formatDurationMs(stepDurationMs) : '',
        distanceText: formatDistanceMeters(stepDistance),
        instructions: step.instructions?.trim() || 'Caminar',
        isTransit: false,
        lineLabel: '',
        lineColor: '',
        lineTextColor: '',
        vehicleType: '',
        vehicleName: '',
        departureStop: '',
        arrivalStop: '',
        departureTime: '',
        arrivalTime: '',
        headsign: '',
        stopCount: 0,
      });
      continue;
    }

    const chip = extractLineChip(td?.transitLine ?? null);
    const depTime = formatClock(td?.departureTime);
    const arrTime = formatClock(td?.arrivalTime);
    if (!firstDep && depTime) firstDep = depTime;
    if (arrTime) lastArr = arrTime;
    transitLabels.push(chip.label);

    steps.push({
      mode,
      durationText: stepDurationMs > 0 ? formatDurationMs(stepDurationMs) : '',
      distanceText: formatDistanceMeters(stepDistance),
      instructions: step.instructions?.trim() || '',
      isTransit: true,
      lineLabel: chip.label,
      lineColor: chip.color,
      lineTextColor: chip.textColor,
      vehicleType: chip.vehicleType,
      vehicleName: chip.vehicleName,
      departureStop: td?.departureStop?.name?.trim() ?? '',
      arrivalStop: td?.arrivalStop?.name?.trim() ?? '',
      departureTime: depTime,
      arrivalTime: arrTime,
      headsign: td?.headsign?.trim() ?? '',
      stopCount: td?.stopCount ?? 0,
    });
  }

  return {
    id: index,
    durationMillis,
    durationText: durationMillis > 0 ? formatDurationMs(durationMillis) : '—',
    distanceText: formatDistanceMeters(distanceMeters),
    summaryLine: transitLabels.length > 0 ? transitLabels.join(' → ') : 'A pie',
    departureLabel: firstDep,
    arrivalLabel: lastArr,
    warnings: route.warnings ?? [],
    hasWalking,
    steps,
  };
}

function buildGoogleMapsTransitUrl(origin: RouteEndpoint | null, destination: RouteEndpoint | null): string {
  const params = new URLSearchParams({api: '1', travelmode: 'transit'});
  if (origin) {
    params.set(
      'origin',
      typeof origin.value === 'string'
        ? origin.value
        : `${origin.value.lat},${origin.value.lng}`
    );
  }
  if (destination) {
    params.set(
      'destination',
      typeof destination.value === 'string'
        ? destination.value
        : `${destination.value.lat},${destination.value.lng}`
    );
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

interface AddressInputProps {
  id: string;
  placeholder: string;
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  onSelectEndpoint: (endpoint: RouteEndpoint) => void;
  onClear?: () => void;
  rightAction?: React.ReactNode;
}

const AddressInput: React.FC<AddressInputProps> = ({
  id,
  placeholder,
  label,
  value,
  onChangeText,
  onSelectEndpoint,
  onClear,
  rightAction,
}) => {
  const placesLib = useMapsLibrary('places');
  const [focused, setFocused] = useState(false);
  const [skipSearch, setSkipSearch] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const autocompleteOptions = useMemo<Partial<google.maps.places.AutocompleteRequest>>(
    () => ({
      language: 'es-419',
      region: 'ar',
      includedRegionCodes: ['ar'],
      locationBias: AMBA_BIAS_CIRCLE,
    }),
    []
  );

  const {suggestions, isLoading, error, retry, resetSession} = useAutocompleteSuggestions(
    focused && !skipSearch ? value : '',
    autocompleteOptions
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!placesLib || !pred) return;

      const textLabel = pred.text.text;
      setSkipSearch(true);
      onChangeText(textLabel);
      setFocused(false);

      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['location', 'formattedAddress', 'displayName'],
        });
        const loc = place.location;
        if (loc) {
          onSelectEndpoint({
            label: place.formattedAddress || textLabel,
            value: {lat: loc.lat(), lng: loc.lng()},
          });
        } else {
          onSelectEndpoint({label: textLabel, value: textLabel});
        }
        resetSession();
      } catch (err: unknown) {
        if (isQuotaError(err)) dispatchQuotaExceeded();
        console.error('Place detail fetch failed:', err);
        onSelectEndpoint({label: textLabel, value: textLabel});
      }
    },
    [placesLib, onChangeText, onSelectEndpoint, resetSession]
  );

  const showDropdown = focused && !skipSearch && value.trim().length >= 3 && (isLoading || suggestions.length > 0 || error);

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div
        className="flex min-h-[44px] items-center gap-2 rounded-xl border px-3 transition-colors"
        style={{
          backgroundColor: 'var(--bg-app)',
          borderColor: focused ? 'var(--accent-primary)' : 'var(--border-subtle)',
        }}
      >
        <input
          id={id}
          type="text"
          value={value}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setSkipSearch(false);
            onChangeText(e.target.value);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent py-2 text-sm focus:outline-none"
          style={{color: 'var(--text-primary)'}}
        />
        {value && onClear && (
          <button
            type="button"
            onClick={() => {
              setSkipSearch(false);
              onClear();
              resetSession();
            }}
            aria-label={`Limpiar ${label}`}
            className="tap-feedback flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{color: 'var(--text-secondary)'}}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        {rightAction}
      </div>

      {showDropdown && (
        <div
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 max-h-56 overflow-y-auto rounded-xl border py-1"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-elevated)',
          }}
        >
          {isLoading && suggestions.length === 0 && (
            <div className="flex items-center gap-2 px-3 py-2.5 text-xs" style={{color: 'var(--text-secondary)'}}>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Buscando direcciones...</span>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs" style={{color: 'var(--status-danger)'}}>
              <span>No se pudieron cargar sugerencias.</span>
              <button
                type="button"
                onClick={retry}
                className="font-semibold underline"
                style={{color: 'var(--accent-primary)'}}
              >
                Reintentar
              </button>
            </div>
          )}

          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || pred.text.text}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  void handleSelect(suggestion);
                }}
                className="flex min-h-[40px] w-full items-center px-3 py-2 text-left text-xs transition-colors hover:opacity-80"
                style={{color: 'var(--text-primary)'}}
              >
                <span className="line-clamp-2">{pred.text.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface RouteOverlayProps {
  route: google.maps.routes.Route | null;
}

const RouteOverlay: React.FC<RouteOverlayProps> = ({route}) => {
  const map = useMap();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const markersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    markersRef.current.forEach((m) => {
      m.map = null;
    });
    markersRef.current = [];

    if (!map || !route) return;

    let cancelled = false;
    const polylines = route.createPolylines();
    polylines.forEach((p) => {
      p.setMap(map);
    });
    polylinesRef.current = polylines;

    if (route.viewport) {
      map.fitBounds(route.viewport, 36);
    }

    route
      .createWaypointAdvancedMarkers()
      .then((markers) => {
        if (cancelled) {
          markers.forEach((m) => {
            m.map = null;
          });
          return;
        }
        markers.forEach((m) => {
          m.map = map;
        });
        markersRef.current = markers;
      })
      .catch((err: unknown) => {
        console.warn('Could not render route waypoint markers:', err);
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      markersRef.current.forEach((m) => {
        m.map = null;
      });
      markersRef.current = [];
    };
  }, [map, route]);

  return null;
};

const RoutePlannerInner: React.FC<TransitRoutePlannerProps> = ({
  activeJobs,
  userLocation,
  onLocationChange,
}) => {
  const routesLib = useMapsLibrary('routes');

  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const [originEndpoint, setOriginEndpoint] = useState<RouteEndpoint | null>(null);
  const [destEndpoint, setDestEndpoint] = useState<RouteEndpoint | null>(null);
  const [preference, setPreference] = useState<TransitPrefOption>('BEST');
  const [locating, setLocating] = useState(false);

  const [rawRoutes, setRawRoutes] = useState<google.maps.routes.Route[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [computing, setComputing] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const jobsWithAddress = useMemo(
    () =>
      activeJobs.filter(
        (j) =>
          j.modality !== 'remote' &&
          (j.address.streetAndNumber.trim() || j.address.localityOrDistrict.trim())
      ),
    [activeJobs]
  );

  const summaries = useMemo(
    () => rawRoutes.map((r, i) => parseRoute(r, i)),
    [rawRoutes]
  );
  const activeRouteObj = rawRoutes[selectedIndex] ?? null;
  const activeSummary = summaries[selectedIndex] ?? null;

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setRouteError('Tu navegador no permite obtener la ubicación GPS.');
      return;
    }
    setLocating(true);
    setRouteError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: google.maps.LatLngLiteral = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        onLocationChange(coords);
        setOriginText('Mi ubicación actual');
        setOriginEndpoint({label: 'Mi ubicación actual', value: coords});
        setLocating(false);
      },
      () => {
        setRouteError('No pudimos obtener tu ubicación. Revisá el permiso de GPS.');
        setLocating(false);
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 60000}
    );
  };

  const handleSwap = () => {
    setOriginText(destText);
    setDestText(originText);
    setOriginEndpoint(destEndpoint);
    setDestEndpoint(originEndpoint);
  };

  const handleSelectJobDestination = (jobId: string) => {
    const job = jobsWithAddress.find((j) => j.id === jobId);
    if (!job) return;
    const addr = [job.address.streetAndNumber, job.address.localityOrDistrict, 'Buenos Aires, Argentina']
      .filter(Boolean)
      .join(', ');
    const label = `${job.company} · ${job.address.streetAndNumber || job.address.localityOrDistrict}`;
    setDestText(label);
    setDestEndpoint({label, value: addr});
  };

  const computeRoute = useCallback(
    async (prefOverride?: TransitPrefOption) => {
      const activePref = prefOverride ?? preference;
      const originVal = originEndpoint?.value ?? originText.trim();
      const destVal = destEndpoint?.value ?? destText.trim();
      if (!originVal || !destVal) {
        setRouteError('Completá origen y destino para calcular el viaje.');
        return;
      }
      if (!routesLib) {
        setRouteError('Cargando el servicio de rutas. Probá de nuevo en un segundo.');
        return;
      }

      setComputing(true);
      setRouteError(null);

      try {
        const request: google.maps.routes.ComputeRoutesRequest = {
          origin: originVal,
          destination: destVal,
          travelMode: 'TRANSIT',
          computeAlternativeRoutes: true,
          language: 'es-419',
          region: 'AR',
          ...(activePref !== 'BEST'
            ? {transitPreference: {routingPreference: activePref}}
            : {}),
          fields: [
            'path',
            'legs',
            'distanceMeters',
            'durationMillis',
            'viewport',
            'warnings',
          ],
        };

        const {routes} = await routesLib.Route.computeRoutes(request);
        if (!routes || routes.length === 0) {
          setRawRoutes([]);
          setSelectedIndex(0);
          setRouteError('No encontramos recorridos en transporte público para ese tramo.');
          return;
        }
        setRawRoutes(routes);
        setSelectedIndex(0);
      } catch (err: unknown) {
        setRawRoutes([]);
        setSelectedIndex(0);
        if (isQuotaError(err)) {
          dispatchQuotaExceeded();
          setRouteError('Se alcanzó el límite de consultas de Google Maps.');
        } else {
          console.error('Error computing transit route:', err);
          setRouteError('No se pudo calcular el viaje. Verificá las direcciones o la conexión.');
        }
      } finally {
        setComputing(false);
      }
    },
    [routesLib, originEndpoint, destEndpoint, originText, destText, preference]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void computeRoute();
  };

  const mapsDirUrl = buildGoogleMapsTransitUrl(
    originEndpoint ?? (originText.trim() ? {label: originText, value: originText.trim()} : null),
    destEndpoint ?? (destText.trim() ? {label: destText, value: destText.trim()} : null)
  );

  return (
    <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
            Calcular viaje
          </h2>
          <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
            Colectivos, trenes y subtes en AMBA con Google Maps.
          </p>
        </div>

        {jobsWithAddress.length > 0 && (
          <select
            aria-label="Usar dirección de una postulación"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) handleSelectJobDestination(e.target.value);
              e.target.value = '';
            }}
            className="min-h-[34px] max-w-[200px] rounded-lg border px-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <option value="">Ir a una postulación...</option>
            {jobsWithAddress.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company}
              </option>
            ))}
          </select>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="flex items-stretch gap-2">
          <div className="min-w-0 flex-1 space-y-2">
            <AddressInput
              id="route-origin"
              label="Origen"
              placeholder="Desde dónde salís (ej: Morón)"
              value={originText}
              onChangeText={(txt) => {
                setOriginText(txt);
                setOriginEndpoint(null);
              }}
              onSelectEndpoint={(ep) => {
                setOriginText(ep.label);
                setOriginEndpoint(ep);
              }}
              onClear={() => {
                setOriginText('');
                setOriginEndpoint(null);
              }}
              rightAction={
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={locating}
                  title="Usar mi ubicación GPS"
                  aria-label="Usar mi ubicación GPS"
                  className="tap-feedback flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    color: userLocation ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {locating ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LocateFixed className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              }
            />

            <AddressInput
              id="route-destination"
              label="Destino"
              placeholder="A dónde vas (ej: Obelisco)"
              value={destText}
              onChangeText={(txt) => {
                setDestText(txt);
                setDestEndpoint(null);
              }}
              onSelectEndpoint={(ep) => {
                setDestText(ep.label);
                setDestEndpoint(ep);
              }}
              onClear={() => {
                setDestText('');
                setDestEndpoint(null);
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Invertir origen y destino"
            className="tap-feedback flex w-9 shrink-0 items-center justify-center self-center rounded-xl border min-h-[44px]"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div
            role="group"
            aria-label="Preferencia de viaje"
            className="flex items-center rounded-xl p-1"
            style={{backgroundColor: 'var(--bg-surface-muted)'}}
          >
            {(
              [
                {id: 'BEST', label: 'Mejor'},
                {id: 'FEWER_TRANSFERS', label: 'Menos trasbordos'},
                {id: 'LESS_WALKING', label: 'Caminar menos'},
              ] as const
            ).map((opt) => {
              const active = preference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPreference(opt.id);
                    if (rawRoutes.length > 0) void computeRoute(opt.id);
                  }}
                  aria-pressed={active}
                  className="tap-feedback min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold whitespace-nowrap"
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

          <button
            type="submit"
            disabled={computing || !originText.trim() || !destText.trim()}
            className="tap-feedback flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold sm:flex-initial disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-fg)',
            }}
          >
            {computing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{computing ? 'Calculando...' : 'Calcular'}</span>
          </button>
        </div>
      </form>

      {routeError && (
        <p className="text-xs font-medium" style={{color: 'var(--status-danger)'}}>
          {routeError}
        </p>
      )}

      {summaries.length > 0 && activeSummary && (
        <div className="space-y-3 pt-1">
          {summaries.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-0.5">
              {summaries.map((s) => {
                const isSelected = s.id === selectedIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedIndex(s.id)}
                    className="tap-feedback shrink-0 rounded-xl border px-3 py-2 text-left"
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary)',
                            color: 'var(--text-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-app)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    <p className="font-mono-num text-xs font-bold">{s.durationText}</p>
                    <p className="max-w-[140px] truncate text-[10px]">{s.summaryLine}</p>
                  </button>
                );
              })}
            </div>
          )}

          {/* Mapa interactivo del recorrido */}
          <div
            className="h-[260px] w-full overflow-hidden rounded-2xl border sm:h-[300px]"
            style={{borderColor: 'var(--border-subtle)'}}
          >
            <GoogleMap
              defaultCenter={userLocation ?? AMBA_CENTER}
              defaultZoom={12}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              mapTypeControl={false}
              streetViewControl={false}
              fullscreenControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{width: '100%', height: '100%'}}
            >
              <RouteOverlay route={activeRouteObj} />
            </GoogleMap>
          </div>

          {/* Resumen minimal y pasos */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono-num text-base font-bold" style={{color: 'var(--text-primary)'}}>
                {activeSummary.durationText}
              </span>
              {activeSummary.distanceText && (
                <span className="font-mono-num" style={{color: 'var(--text-secondary)'}}>
                  · {activeSummary.distanceText}
                </span>
              )}
              {activeSummary.departureLabel && activeSummary.arrivalLabel && (
                <span className="font-mono-num" style={{color: 'var(--text-secondary)'}}>
                  · {activeSummary.departureLabel} – {activeSummary.arrivalLabel}
                </span>
              )}
            </div>

            <a
              href={mapsDirUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-feedback flex items-center gap-1 text-xs font-semibold"
              style={{color: 'var(--accent-primary)'}}
            >
              <span>Abrir en Maps</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <ol className="divide-y" style={{borderColor: 'var(--border-subtle)'}}>
            {activeSummary.steps.map((step, idx) => {
              const isRail =
                step.vehicleType.includes('RAIL') ||
                step.vehicleType.includes('TRAIN') ||
                step.vehicleType.includes('SUBWAY');
              return (
                <li
                  key={idx}
                  className="flex items-start gap-3 py-2.5 first:pt-1 last:pb-1"
                  style={{borderColor: 'var(--border-subtle)'}}
                >
                  <div className="mt-0.5 shrink-0">
                    {!step.isTransit ? (
                      <Footprints className="h-4 w-4" style={{color: 'var(--text-secondary)'}} aria-hidden="true" />
                    ) : isRail ? (
                      <TrainFront className="h-4 w-4" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
                    ) : (
                      <Bus className="h-4 w-4" style={{color: 'var(--accent-secondary)'}} aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    {step.isTransit ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: step.lineColor || 'var(--accent-primary)',
                              color: step.lineColor ? step.lineTextColor : 'var(--accent-primary-fg)',
                            }}
                          >
                            {step.lineLabel}
                          </span>
                          {step.headsign && (
                            <span className="truncate text-xs font-medium" style={{color: 'var(--text-primary)'}}>
                              hacia {step.headsign}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs" style={{color: 'var(--text-secondary)'}}>
                          {step.departureStop}
                          {step.arrivalStop ? ` → ${step.arrivalStop}` : ''}
                        </p>
                        <p className="font-mono-num mt-0.5 text-[11px]" style={{color: 'var(--text-secondary)'}}>
                          {step.departureTime && step.arrivalTime
                            ? `${step.departureTime} – ${step.arrivalTime}`
                            : step.durationText}
                          {step.stopCount > 0 ? ` · ${step.stopCount} paradas` : ''}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
                        <span style={{color: 'var(--text-primary)'}}>{step.instructions}</span>
                        {step.durationText || step.distanceText
                          ? ` (${[step.durationText, step.distanceText].filter(Boolean).join(' · ')})`
                          : ''}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {(activeSummary.hasWalking || activeSummary.warnings.length > 0) && (
            <p className="text-[11px] leading-relaxed" style={{color: 'var(--text-secondary)'}}>
              {activeSummary.hasWalking
                ? 'Los tramos a pie son orientativos y pueden variar según veredas o cortes.'
                : ''}
              {activeSummary.warnings.length > 0
                ? `${activeSummary.hasWalking ? ' ' : ''}${activeSummary.warnings[0]}`
                : ''}
            </p>
          )}
        </div>
      )}
    </section>
  );
};

export const TransitRoutePlanner: React.FC<TransitRoutePlannerProps> = (props) => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (!MAPS_API_KEY) {
    return (
      <section className="surface-card rounded-2xl p-4 sm:p-5 text-xs" style={{color: 'var(--text-secondary)'}}>
        El calculador de viajes no tiene configurada la clave de Google Maps en este entorno. Podés usar los accesos rápidos de abajo.
      </section>
    );
  }

  if (!isOnline) {
    return (
      <section className="surface-card rounded-2xl p-4 sm:p-5 text-xs" style={{color: 'var(--text-secondary)'}}>
        Sin conexión a internet: el calculador de Google Maps necesita red. Tus horarios guardados y la calculadora SUBE siguen disponibles offline.
      </section>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="es-419" region="AR">
      <RoutePlannerInner {...props} />
    </APIProvider>
  );
};
