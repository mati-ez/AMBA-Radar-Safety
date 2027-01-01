import React, {useEffect, useMemo, useState} from 'react';
import {
  Bus,
  ChevronDown,
  Clock,
  ExternalLink,
  Plus,
  RotateCcw,
  Trash2,
  TrainFront,
  X,
} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {formatARS, getNextSavedDeparture} from '../../lib/calculations';
import {
  AMBA_FARE_UPDATED_LABEL,
  AMBA_TRAIN_LINES,
  DEFAULT_FARE_PRESETS,
  OFFICIAL_SUBE_FARES_URL,
  OFFICIAL_TRANSIT_TOOLS,
  resolveFarePrice,
  SUBE_FACTS,
} from '../../lib/transitData';
import {TRANSIT_MODE_LABELS, type SavedTransitLine, type TransitMode} from '../../types';
import {NearbyOsmStops} from './NearbyOsmStops';
import {TransitRoutePlanner} from './TransitRoutePlanner';

const EMPTY_LINE: Omit<SavedTransitLine, 'id'> = {
  mode: 'bus',
  line: '',
  branch: '',
  stopOrStation: '',
  fare: 1002.8,
  frequencyMinutes: 10,
  scheduleTimes: '',
  lastService: '',
  notes: '',
};

export const TransitPanel: React.FC = () => {
  const {
    data,
    privacyMode,
    addTransitFavorite,
    deleteTransitFavorite,
    updateFareOverride,
    resetFareOverrides,
    applyCommuteCostToJob,
    showToast,
  } = useApp();

  const [now, setNow] = useState(() => new Date());
  const [subeRegistered, setSubeRegistered] = useState(true);
  const [socialTariff, setSocialTariff] = useState(false);
  const [applyRedSube, setApplyRedSube] = useState(true);
  const [legs, setLegs] = useState<string[]>(['bus_nac_6_12']);
  const [daysPerMonth, setDaysPerMonth] = useState(22);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [showFareEditor, setShowFareEditor] = useState(false);
  const [showTrainLines, setShowTrainLines] = useState(false);
  const [transitToolTab, setTransitToolTab] = useState<'google' | 'osm'>('google');
  const [userLocation, setUserLocation] = useState<google.maps.LatLngLiteral | null>(null);

  const [showAddLine, setShowAddLine] = useState(false);
  const [lineDraft, setLineDraft] = useState<Omit<SavedTransitLine, 'id'>>(EMPTY_LINE);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const favorites = data.transitFavorites ?? [];
  const activeJobs = useMemo(
    () => data.jobs.filter((j) => j.status !== 'discarded'),
    [data.jobs]
  );

  const fareCalculation = useMemo(() => {
    const legBreakdown = legs.map((presetId, idx) => {
      const preset = DEFAULT_FARE_PRESETS.find((p) => p.id === presetId) ?? DEFAULT_FARE_PRESETS[0];
      let base = resolveFarePrice(preset, data.customFareRates);
      if (!subeRegistered && preset.unregisteredMultiplier && preset.unregisteredMultiplier > 1) {
        base *= preset.unregisteredMultiplier;
      }
      if (socialTariff) {
        base *= SUBE_FACTS.socialDiscountFactor;
      }
      let redSubeFactor = 1;
      if (applyRedSube) {
        if (idx === 1) redSubeFactor = SUBE_FACTS.redSubeSecondLegFactor;
        else if (idx >= 2) redSubeFactor = SUBE_FACTS.redSubeThirdLegFactor;
      }
      return {
        idx,
        preset,
        amount: base * redSubeFactor,
        redSubeFactor,
      };
    });

    const oneWay = legBreakdown.reduce((sum, l) => sum + l.amount, 0);
    const roundTrip = oneWay * 2;
    const monthly = roundTrip * Math.max(1, Math.min(31, daysPerMonth || 22));
    return {legBreakdown, oneWay, roundTrip, monthly};
  }, [legs, data.customFareRates, subeRegistered, socialTariff, applyRedSube, daysPerMonth]);

  const handleLegChange = (idx: number, presetId: string) => {
    setLegs((prev) => prev.map((val, i) => (i === idx ? presetId : val)));
  };

  const handleAddLeg = () => {
    if (legs.length >= 3) return;
    setLegs((prev) => [...prev, 'train_sec_1']);
  };

  const handleRemoveLeg = (idx: number) => {
    if (legs.length <= 1) return;
    setLegs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleApplyToJob = () => {
    if (!selectedJobId) {
      showToast('Elegí una postulación para cargar el viático diario', 'warning');
      return;
    }
    applyCommuteCostToJob(selectedJobId, Math.round(fareCalculation.roundTrip), daysPerMonth);
  };

  const handleAddFavoriteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lineDraft.line.trim()) {
      showToast('Escribí el número de línea o nombre del tren/subte', 'warning');
      return;
    }
    addTransitFavorite({
      ...lineDraft,
      line: lineDraft.line.trim(),
      branch: lineDraft.branch.trim(),
      stopOrStation: lineDraft.stopOrStation.trim(),
      fare: Math.max(0, Number(lineDraft.fare) || 0),
      frequencyMinutes: Math.max(1, Number(lineDraft.frequencyMinutes) || 10),
      scheduleTimes: lineDraft.scheduleTimes.trim(),
      lastService: lineDraft.lastService?.trim() || undefined,
      notes: lineDraft.notes?.trim() || undefined,
    });
    setLineDraft(EMPTY_LINE);
    setShowAddLine(false);
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-app)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  const hasCustomFares = Object.keys(data.customFareRates ?? {}).length > 0;

  return (
    <div className="space-y-5">
      {/* Selector minimal entre Google Maps y OpenStreetMap (fuentes separadas) */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label="Fuente de transporte"
          className="inline-flex w-full items-center rounded-2xl p-1 sm:w-auto"
          style={{backgroundColor: 'var(--bg-surface-muted)'}}
        >
          {(
            [
              {id: 'google', label: 'Calcular viaje', hint: 'Google'},
              {id: 'osm', label: 'Paradas cerca', hint: 'OSM'},
            ] as const
          ).map((tab) => {
            const active = transitToolTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTransitToolTab(tab.id)}
                className="tap-feedback flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap sm:flex-initial"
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
                <span>{tab.label}</span>
                <span className="text-[10px] font-medium opacity-75">· {tab.hint}</span>
              </button>
            );
          })}
        </div>

        {transitToolTab === 'google' ? (
          <TransitRoutePlanner
            activeJobs={activeJobs}
            userLocation={userLocation}
            onLocationChange={setUserLocation}
          />
        ) : (
          <NearbyOsmStops
            userLocation={userLocation}
            onLocationChange={setUserLocation}
            onSaveStopLine={addTransitFavorite}
          />
        )}
      </div>

      {/* Accesos rápidos minimalistas */}
      <section aria-label="Accesos rápidos en vivo" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {OFFICIAL_TRANSIT_TOOLS.map((tool) => {
          const href =
            tool.id === 'gmaps_nearby_transit' && userLocation
              ? `https://www.google.com/maps/search/?api=1&query=parada+colectivo+o+estacion+tren&center=${userLocation.lat},${userLocation.lng}`
              : tool.url;
          return (
            <a
              key={tool.id}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-feedback surface-card flex min-h-[48px] items-center justify-between gap-2 rounded-xl px-3.5 py-2.5"
            >
              <span className="truncate text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
                {tool.name}
              </span>
              <ExternalLink
                className="h-3.5 w-3.5 shrink-0"
                style={{color: 'var(--text-secondary)'}}
                aria-hidden="true"
              />
            </a>
          );
        })}
      </section>

      {/* Calculadora de boleto SUBE AMBA */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
              Calculadora de pasajes SUBE
            </h2>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              {AMBA_FARE_UPDATED_LABEL} · Saldo de emergencia: {formatARS(-SUBE_FACTS.negativeBalance, false)} ·{' '}
              <a
                href={OFFICIAL_SUBE_FARES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
                style={{color: 'var(--accent-primary)'}}
              >
                Tarifas oficiales
              </a>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFareEditor((v) => !v)}
            className="tap-feedback min-h-[36px] rounded-xl border px-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {showFareEditor ? 'Cerrar tarifas' : 'Editar tarifas'}
          </button>
        </div>

        {/* Toggles SUBE */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubeRegistered((v) => !v)}
            aria-pressed={subeRegistered}
            className="tap-feedback min-h-[38px] rounded-xl border px-3 text-xs font-semibold"
            style={
              subeRegistered
                ? {backgroundColor: 'var(--accent-primary-soft)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)'}
                : {backgroundColor: 'var(--status-amber-soft)', borderColor: 'var(--status-amber)', color: 'var(--status-amber)'}
            }
          >
            {subeRegistered ? 'SUBE registrada' : 'SUBE sin registrar (tarifa doble)'}
          </button>

          <button
            type="button"
            onClick={() => setSocialTariff((v) => !v)}
            aria-pressed={socialTariff}
            className="tap-feedback min-h-[38px] rounded-xl border px-3 text-xs font-semibold"
            style={
              socialTariff
                ? {backgroundColor: 'var(--accent-primary-soft)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)'}
                : {backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)'}
            }
          >
            Tarifa Social (-55%)
          </button>

          <button
            type="button"
            onClick={() => setApplyRedSube((v) => !v)}
            aria-pressed={applyRedSube}
            className="tap-feedback min-h-[38px] rounded-xl border px-3 text-xs font-semibold"
            style={
              applyRedSube
                ? {backgroundColor: 'var(--accent-primary-soft)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)'}
                : {backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)'}
            }
          >
            Red SUBE (trasbordos)
          </button>
        </div>

        {/* Tramos de ida */}
        <div className="space-y-2.5">
          {fareCalculation.legBreakdown.map(({idx, amount, redSubeFactor}) => (
            <div key={idx} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center gap-2">
                <span
                  className="font-mono-num w-16 shrink-0 text-xs font-semibold"
                  style={{color: 'var(--text-secondary)'}}
                >
                  {idx === 0 ? 'Tramo 1' : `Tramo ${idx + 1}`}
                </span>
                <select
                  aria-label={`Tarifa tramo ${idx + 1}`}
                  value={legs[idx]}
                  onChange={(e) => handleLegChange(idx, e.target.value)}
                  className="min-h-[42px] flex-1 rounded-xl border px-3 text-xs font-medium"
                  style={inputStyle}
                >
                  {['Nación (AMBA)', 'CABA', 'Provincia (GBA)', 'Trenes AMBA', 'Subte CABA'].map((group) => (
                    <optgroup key={group} label={group}>
                      {DEFAULT_FARE_PRESETS.filter((p) => p.jurisdiction === group).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.jurisdiction} · {p.label} ({formatARS(resolveFarePrice(p, data.customFareRates), false, 0)})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2 pl-[72px] sm:justify-end sm:pl-0">
                <span className="font-mono-num text-xs font-bold" style={{color: 'var(--text-primary)'}}>
                  {formatARS(amount, privacyMode, 2)}
                  {redSubeFactor < 1 && (
                    <span className="ml-1.5 font-normal" style={{color: 'var(--accent-primary)'}}>
                      (-{Math.round((1 - redSubeFactor) * 100)}%)
                    </span>
                  )}
                </span>
                {legs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveLeg(idx)}
                    aria-label={`Quitar tramo ${idx + 1}`}
                    className="tap-feedback flex h-8 w-8 items-center justify-center rounded-lg"
                    style={{color: 'var(--text-secondary)'}}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {legs.length < 3 && (
              <button
                type="button"
                onClick={handleAddLeg}
                className="tap-feedback flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar trasbordo</span>
              </button>
            )}

            <label className="flex items-center gap-2 text-xs" style={{color: 'var(--text-secondary)'}}>
              <span>Días por mes:</span>
              <input
                type="number"
                min={1}
                max={31}
                value={daysPerMonth}
                onChange={(e) => setDaysPerMonth(Math.max(1, Math.min(31, Number(e.target.value) || 22)))}
                className="font-mono-num min-h-[36px] w-16 rounded-lg border px-2 text-center text-xs font-semibold"
                style={inputStyle}
              />
            </label>
          </div>
        </div>

        {/* Resultado */}
        <div
          className="grid grid-cols-1 gap-3 rounded-xl p-4 sm:grid-cols-3"
          style={{backgroundColor: 'var(--bg-surface-muted)'}}
        >
          <div>
            <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>Solo ida</p>
            <p className="font-mono-num mt-0.5 text-lg font-bold" style={{color: 'var(--text-primary)'}}>
              {formatARS(fareCalculation.oneWay, privacyMode, 2)}
            </p>
          </div>
          <div>
            <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>Ida y vuelta (diario)</p>
            <p className="font-mono-num mt-0.5 text-lg font-bold" style={{color: 'var(--accent-primary)'}}>
              {formatARS(fareCalculation.roundTrip, privacyMode, 2)}
            </p>
          </div>
          <div>
            <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
              Total mensual ({daysPerMonth} d)
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-bold" style={{color: 'var(--text-primary)'}}>
              {formatARS(fareCalculation.monthly, privacyMode, 0)}
            </p>
          </div>
        </div>

        {/* Aplicar viático directamente a una postulación */}
        {activeJobs.length > 0 && (
          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
            <select
              aria-label="Seleccionar postulación"
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="min-h-[42px] flex-1 rounded-xl border px-3 text-xs font-medium"
              style={inputStyle}
            >
              <option value="">Elegí una postulación para cargar este viático...</option>
              {activeJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company} — {j.role}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleApplyToJob}
              className="tap-feedback min-h-[42px] rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
              style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
            >
              Aplicar viático diario
            </button>
          </div>
        )}

        {/* Editor de tarifas de referencia */}
        {showFareEditor && (
          <div
            className="space-y-3 rounded-xl border p-4"
            style={{backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)'}}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
                Ajustar valores si aumentó el boleto
              </p>
              {hasCustomFares && (
                <button
                  type="button"
                  onClick={resetFareOverrides}
                  className="tap-feedback flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs font-medium"
                  style={{color: 'var(--text-secondary)'}}
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Restaurar base</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {DEFAULT_FARE_PRESETS.map((preset) => (
                <label key={preset.id} className="flex items-center justify-between gap-2 text-[11px]" style={{color: 'var(--text-secondary)'}}>
                  <span className="truncate">
                    <strong style={{color: 'var(--text-primary)'}}>{preset.jurisdiction}</strong> · {preset.label}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    value={resolveFarePrice(preset, data.customFareRates)}
                    onChange={(e) => updateFareOverride(preset.id, Math.max(0, Number(e.target.value) || 0))}
                    className="font-mono-num min-h-[34px] w-24 shrink-0 rounded-lg border px-2 text-right text-xs font-semibold"
                    style={inputStyle}
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Mis líneas y paradas frecuentes (offline) */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
              Mis líneas y horarios guardados (offline)
            </h2>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              Si cargás horarios de salida (ej. <code className="font-mono-num">06:15, 06:30, 06:45</code>), ves la cuenta regresiva según tu grilla.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddLine((v) => !v)}
            className="tap-feedback flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
            style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{showAddLine ? 'Cerrar' : 'Guardar línea'}</span>
          </button>
        </div>

        {showAddLine && (
          <form
            onSubmit={handleAddFavoriteSubmit}
            className="space-y-3 rounded-xl border p-4"
            style={{backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)'}}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="tl-mode" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Transporte
                </label>
                <select
                  id="tl-mode"
                  value={lineDraft.mode}
                  onChange={(e) => setLineDraft((p) => ({...p, mode: e.target.value as TransitMode}))}
                  className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                  style={inputStyle}
                >
                  {(Object.keys(TRANSIT_MODE_LABELS) as TransitMode[]).map((m) => (
                    <option key={m} value={m}>
                      {TRANSIT_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tl-line" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Línea / Tren *
                </label>
                <input
                  id="tl-line"
                  type="text"
                  required
                  value={lineDraft.line}
                  onChange={(e) => setLineDraft((p) => ({...p, line: e.target.value}))}
                  placeholder="Ej: 132 o Sarmiento"
                  className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="tl-branch" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Ramal / Sentido
                </label>
                <input
                  id="tl-branch"
                  type="text"
                  value={lineDraft.branch}
                  onChange={(e) => setLineDraft((p) => ({...p, branch: e.target.value}))}
                  placeholder="Ej: Morón → Once"
                  className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="tl-stop" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Parada / Estación
                </label>
                <input
                  id="tl-stop"
                  type="text"
                  value={lineDraft.stopOrStation}
                  onChange={(e) => setLineDraft((p) => ({...p, stopOrStation: e.target.value}))}
                  placeholder="Ej: Rivadavia y Pueyrredón"
                  className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="tl-fare" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Precio pasaje ($)
                </label>
                <input
                  id="tl-fare"
                  type="number"
                  min={0}
                  step={10}
                  value={lineDraft.fare || ''}
                  onChange={(e) => setLineDraft((p) => ({...p, fare: Number(e.target.value) || 0}))}
                  className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="tl-freq" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Frecuencia típica (min)
                </label>
                <input
                  id="tl-freq"
                  type="number"
                  min={1}
                  max={180}
                  value={lineDraft.frequencyMinutes}
                  onChange={(e) => setLineDraft((p) => ({...p, frequencyMinutes: Number(e.target.value) || 10}))}
                  className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                  style={inputStyle}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="tl-times" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Horarios de salida (opcional, separados por coma)
                </label>
                <input
                  id="tl-times"
                  type="text"
                  value={lineDraft.scheduleTimes}
                  onChange={(e) => setLineDraft((p) => ({...p, scheduleTimes: e.target.value}))}
                  placeholder="Ej: 06:10, 06:25, 06:40, 07:00"
                  className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-xs"
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="tl-last" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Último servicio
                </label>
                <input
                  id="tl-last"
                  type="text"
                  value={lineDraft.lastService ?? ''}
                  onChange={(e) => setLineDraft((p) => ({...p, lastService: e.target.value}))}
                  placeholder="Ej: 23:10"
                  className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                  style={inputStyle}
                />
              </div>
            </div>
            <div>
              <label htmlFor="tl-notes" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                Nota rápida
              </label>
              <input
                id="tl-notes"
                type="text"
                value={lineDraft.notes ?? ''}
                onChange={(e) => setLineDraft((p) => ({...p, notes: e.target.value}))}
                placeholder="Ej: Ojo cartel, tomar ramal por Av. Rivadavia"
                className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                style={inputStyle}
              />
            </div>
            <button
              type="submit"
              className="tap-feedback min-h-[42px] rounded-xl px-4 text-xs font-semibold"
              style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
            >
              Guardar en favoritos
            </button>
          </form>
        )}

        {favorites.length === 0 ? (
          <div
            className="rounded-xl p-4 text-xs leading-relaxed"
            style={{backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)'}}
          >
            Todavía no guardaste líneas frecuentes. Agregá tu colectivo, tren o subte de todos los días para consultar parada, precio, frecuencia y último servicio sin gastar datos.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {favorites.map((item) => {
              const nextDep = getNextSavedDeparture(item.scheduleTimes, now);
              const Icon = item.mode === 'bus' ? Bus : TrainFront;
              return (
                <article
                  key={item.id}
                  className="flex flex-col gap-2.5 rounded-xl border p-4"
                  style={{backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)'}}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                        <Icon className="h-3.5 w-3.5 shrink-0" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
                        <span>{TRANSIT_MODE_LABELS[item.mode]}</span>
                        {item.lastService && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">Último {item.lastService}</span>
                          </>
                        )}
                      </p>
                      <h3 className="mt-0.5 text-base font-bold" style={{color: 'var(--text-primary)'}}>
                        {item.line}
                        {item.branch ? (
                          <span className="ml-2 text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                            {item.branch}
                          </span>
                        ) : null}
                      </h3>
                      {item.stopOrStation && (
                        <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
                          {item.stopOrStation}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteTransitFavorite(item.id)}
                      aria-label={`Eliminar ${item.line}`}
                      className="tap-feedback flex h-8 w-8 items-center justify-center rounded-lg"
                      style={{color: 'var(--status-danger)'}}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="font-mono-num font-bold" style={{color: 'var(--text-primary)'}}>
                      {formatARS(item.fare, privacyMode, item.fare % 1 !== 0 ? 2 : 0)}
                    </span>
                    <span style={{color: 'var(--text-secondary)'}}>
                      Cada ~{item.frequencyMinutes} min
                    </span>
                  </div>

                  {nextDep && (
                    <div
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs"
                      style={{
                        backgroundColor: 'var(--accent-primary-soft)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Próximo en grilla: <strong className="font-mono-num">{nextDep.nextTime}</strong>{' '}
                        ({nextDep.minutesAway === 0 ? 'ahora' : `en ${nextDep.minutesAway} min`})
                        {nextDep.followingTime ? ` · sig. ${nextDep.followingTime}` : ''}
                      </span>
                    </div>
                  )}

                  {item.notes && (
                    <p className="text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
                      {item.notes}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Directorio rápido de trenes AMBA (plegable para mantener la vista limpia) */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTrainLines((v) => !v)}
          aria-expanded={showTrainLines}
          className="tap-feedback flex min-h-[52px] w-full items-center justify-between gap-3 px-5 py-3 text-left"
        >
          <span className="flex items-center gap-2 text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
            <TrainFront className="h-4 w-4" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
            <span>Horarios por línea de tren (AMBA)</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${showTrainLines ? 'rotate-180' : ''}`}
            style={{color: 'var(--text-secondary)'}}
            aria-hidden="true"
          />
        </button>

        {showTrainLines && (
          <div className="divide-y border-t px-5 pb-2" style={{borderColor: 'var(--border-subtle)'}}>
            {AMBA_TRAIN_LINES.map((train) => (
              <a
                key={train.name}
                href={train.quickUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="tap-feedback flex min-h-[46px] items-center justify-between gap-3 py-2"
                style={{borderColor: 'var(--border-subtle)'}}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
                    {train.name}
                  </p>
                  <p className="truncate text-xs" style={{color: 'var(--text-secondary)'}}>
                    {train.corridor}
                  </p>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
