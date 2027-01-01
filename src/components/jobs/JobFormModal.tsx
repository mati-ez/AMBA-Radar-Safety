import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Check, Copy, Plus, X} from 'lucide-react';
import {calculateNetPay, formatARS} from '../../lib/calculations';
import {
  MODALITY_LABELS,
  STATUS_LABELS,
  TRACK_LABELS,
  type JobApplication,
  type JobStatus,
  type JobTrack,
} from '../../types';
import {MapPreview} from '../map/MapPreview';

interface JobFormModalProps {
  isOpen: boolean;
  editingJob: JobApplication | null;
  privacyMode: boolean;
  onClose: () => void;
  onSave: (job: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => void;
  onDuplicate?: (id: string) => void;
}

type FormTab = 'data' | 'address' | 'evaluation';

const QUICK_TAG_SUGGESTIONS = [
  'En blanco',
  'Franco fijo',
  'Turno tarde',
  'Cerca del tren',
  'Pedir respuesta escrita',
];

const EMPTY_FORM: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'> = {
  track: 'quick_cash',
  company: '',
  role: '',
  zone: '',
  modality: 'onsite',
  status: 'sent',
  receivedBy: '',
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  estimatedGrossPay: 0,
  dailyCommuteCost: 0,
  workDaysPerMonth: 22,
  dailyWorkHours: 8,
  travelTimeMinutes: 40,
  transfersCount: 1,
  interviewDate: '',
  address: {
    streetAndNumber: '',
    localityOrDistrict: '',
    floorOrUnit: '',
    offlineReference: '',
    planBReturn: '',
    checks: {
      streetVerified: false,
      localityVerified: false,
      accessVerified: false,
    },
  },
  redFlags: {
    commissionOnly: false,
    payUpfrontRequired: false,
    noExactAddress: false,
    impossibleSchedule: false,
  },
  quickTags: [],
  notes: '',
};

function toDateTimeLocal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export const JobFormModal: React.FC<JobFormModalProps> = ({
  isOpen,
  editingJob,
  privacyMode,
  onClose,
  onSave,
  onDuplicate,
}) => {
  const [tab, setTab] = useState<FormTab>('data');
  const [form, setForm] = useState<Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>>(EMPTY_FORM);
  const [customTag, setCustomTag] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTab('data');
    setError(null);
    setCustomTag('');
    if (editingJob) {
      setForm({
        track: editingJob.track,
        company: editingJob.company,
        role: editingJob.role,
        zone: editingJob.zone,
        modality: editingJob.modality,
        status: editingJob.status,
        receivedBy: editingJob.receivedBy ?? '',
        contactName: editingJob.contactName ?? '',
        contactPhone: editingJob.contactPhone ?? '',
        contactEmail: editingJob.contactEmail ?? '',
        estimatedGrossPay: editingJob.estimatedGrossPay,
        dailyCommuteCost: editingJob.dailyCommuteCost,
        workDaysPerMonth: editingJob.workDaysPerMonth,
        dailyWorkHours: editingJob.dailyWorkHours ?? 8,
        travelTimeMinutes: editingJob.travelTimeMinutes,
        transfersCount: editingJob.transfersCount,
        interviewDate: toDateTimeLocal(editingJob.interviewDate),
        address: {
          ...editingJob.address,
          checks: {...editingJob.address.checks},
        },
        redFlags: {...editingJob.redFlags},
        quickTags: [...editingJob.quickTags],
        notes: editingJob.notes,
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        address: {...EMPTY_FORM.address, checks: {...EMPTY_FORM.address.checks}},
        redFlags: {...EMPTY_FORM.redFlags},
        quickTags: [],
      });
    }
  }, [isOpen, editingJob]);

  const netPreview = useMemo(() => calculateNetPay(form), [form]);

  if (!isOpen) return null;

  const toggleTag = (tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    setForm((prev) => ({
      ...prev,
      quickTags: prev.quickTags.includes(clean)
        ? prev.quickTags.filter((t) => t !== clean)
        : [...prev.quickTags, clean].slice(0, 12),
    }));
  };

  const handleAddCustomTag = () => {
    const clean = customTag.trim();
    if (!clean) return;
    if (!form.quickTags.includes(clean)) {
      setForm((prev) => ({...prev, quickTags: [...prev.quickTags, clean].slice(0, 12)}));
    }
    setCustomTag('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.company.trim() || !form.role.trim()) {
      setTab('data');
      setError('Completá el nombre de la empresa y el puesto antes de guardar.');
      return;
    }

    const payload: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'> = {
      ...form,
      company: form.company.trim(),
      role: form.role.trim(),
      zone: form.zone.trim() || form.address.localityOrDistrict.trim(),
      receivedBy: form.receivedBy?.trim() || undefined,
      contactName: form.contactName?.trim() || undefined,
      contactPhone: form.contactPhone?.trim() || undefined,
      contactEmail: form.contactEmail?.trim() || undefined,
      interviewDate: form.interviewDate ? new Date(form.interviewDate).toISOString() : undefined,
      address: {
        ...form.address,
        streetAndNumber: form.address.streetAndNumber.trim(),
        localityOrDistrict: form.address.localityOrDistrict.trim(),
        floorOrUnit: form.address.floorOrUnit.trim(),
        offlineReference: form.address.offlineReference.trim(),
        planBReturn: form.address.planBReturn.trim(),
      },
      notes: form.notes.trim(),
    };

    onSave(payload, editingJob?.id);
    onClose();
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-app)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  const labelClass = 'mb-1.5 block text-xs font-semibold';

  const flagDefinitions: Array<{
    key: keyof JobApplication['redFlags'];
    title: string;
    desc: string;
    severity: 'critical' | 'warning';
  }> = [
    {
      key: 'payUpfrontRequired',
      title: 'Piden pagar dinero por adelantado',
      desc: 'Uniforme, curso, apto médico o "kit de ingreso": alerta máxima de estafa.',
      severity: 'critical',
    },
    {
      key: 'noExactAddress',
      title: 'No dan dirección exacta ni razón social',
      desc: 'Te citan en una esquina o se niegan a confirmar piso/oficina.',
      severity: 'critical',
    },
    {
      key: 'commissionOnly',
      title: 'Solo comisión sin sueldo base',
      desc: 'Prometen ganancias altas sin básico garantizado por escrito.',
      severity: 'warning',
    },
    {
      key: 'impossibleSchedule',
      title: 'Horario inviable o riesgoso para volver',
      desc: 'Salida tarde sin transporte seguro o más horas de las acordadas.',
      severity: 'warning',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-form-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="surface-card animate-sheet-in flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mt-2.5 h-1.5 w-10 rounded-full sm:hidden"
          style={{backgroundColor: 'var(--border-subtle)'}}
          aria-hidden="true"
        />

        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-4"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <div>
            <h2 id="job-form-title" className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
              {editingJob ? 'Editar postulación' : 'Nueva postulación'}
            </h2>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              Guardado local inmediato en tu dispositivo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario"
            className="tap-feedback flex h-10 w-10 items-center justify-center rounded-xl"
            style={{backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)'}}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pt-3">
          <div
            role="tablist"
            aria-label="Secciones del formulario"
            className="grid grid-cols-3 gap-1 rounded-xl p-1"
            style={{backgroundColor: 'var(--bg-surface-muted)'}}
          >
            {(
              [
                {id: 'data', label: 'Datos'},
                {id: 'address', label: 'Dirección / Mapa'},
                {id: 'evaluation', label: 'Evaluación'},
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className="tap-feedback min-h-[38px] rounded-lg px-2 text-xs font-semibold whitespace-nowrap"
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
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium"
              style={{backgroundColor: 'var(--status-danger-soft)', color: 'var(--status-danger)'}}
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'data' && (
            <div className="space-y-4">
              <div>
                <span className={labelClass} style={{color: 'var(--text-secondary)'}}>
                  Objetivo de búsqueda
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['quick_cash', 'it_career'] as JobTrack[]).map((t) => {
                    const active = form.track === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setForm((prev) => ({...prev, track: t}))}
                        className="tap-feedback min-h-[44px] rounded-xl border px-3 text-xs font-semibold"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--accent-primary-soft)',
                                borderColor: 'var(--accent-primary)',
                                color: 'var(--accent-primary)',
                              }
                            : {
                                backgroundColor: 'var(--bg-app)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {TRACK_LABELS[t]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="jf-company" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Empresa / Local *
                  </label>
                  <input
                    id="jf-company"
                    type="text"
                    required
                    value={form.company}
                    onChange={(e) => {
                      setError(null);
                      setForm((prev) => ({...prev, company: e.target.value}));
                    }}
                    placeholder="Ej: Café Central o Estudio IT"
                    className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-role" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Puesto / Rol *
                  </label>
                  <input
                    id="jf-role"
                    type="text"
                    required
                    value={form.role}
                    onChange={(e) => {
                      setError(null);
                      setForm((prev) => ({...prev, role: e.target.value}));
                    }}
                    placeholder="Ej: Cajero / Frontend Jr"
                    className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="jf-zone" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Zona general
                  </label>
                  <input
                    id="jf-zone"
                    type="text"
                    value={form.zone}
                    onChange={(e) => setForm((prev) => ({...prev, zone: e.target.value}))}
                    placeholder="Ej: Palermo, CABA"
                    className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-modality" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Modalidad
                  </label>
                  <select
                    id="jf-modality"
                    value={form.modality}
                    onChange={(e) =>
                      setForm((prev) => ({...prev, modality: e.target.value as JobApplication['modality']}))
                    }
                    className="min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  >
                    {(['onsite', 'hybrid', 'remote'] as const).map((m) => (
                      <option key={m} value={m}>
                        {MODALITY_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="jf-status" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Estado
                  </label>
                  <select
                    id="jf-status"
                    value={form.status}
                    onChange={(e) => setForm((prev) => ({...prev, status: e.target.value as JobStatus}))}
                    className="min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  >
                    {(Object.keys(STATUS_LABELS) as JobStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Contacto directo siempre disponible */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="jf-cname" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Persona de contacto
                  </label>
                  <input
                    id="jf-cname"
                    type="text"
                    value={form.contactName ?? ''}
                    onChange={(e) => setForm((prev) => ({...prev, contactName: e.target.value}))}
                    placeholder="RRHH / Encargado"
                    className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-cphone" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    WhatsApp / Teléfono
                  </label>
                  <input
                    id="jf-cphone"
                    type="tel"
                    value={form.contactPhone ?? ''}
                    onChange={(e) => setForm((prev) => ({...prev, contactPhone: e.target.value}))}
                    placeholder="11 5555-0000"
                    className="font-mono-num min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-cemail" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Email de contacto
                  </label>
                  <input
                    id="jf-cemail"
                    type="email"
                    value={form.contactEmail ?? ''}
                    onChange={(e) => setForm((prev) => ({...prev, contactEmail: e.target.value}))}
                    placeholder="rrhh@empresa.com"
                    className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
              </div>

              {(form.status === 'hand_delivered' || form.receivedBy) && (
                <div>
                  <label htmlFor="jf-received" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    ¿Quién recibió tu CV en mano?
                  </label>
                  <input
                    id="jf-received"
                    type="text"
                    value={form.receivedBy ?? ''}
                    onChange={(e) => setForm((prev) => ({...prev, receivedBy: e.target.value}))}
                    placeholder="Nombre y turno, ej: Carla (encargada mañana)"
                    className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label htmlFor="jf-gross" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Sueldo bruto ($)
                  </label>
                  <input
                    id="jf-gross"
                    type="number"
                    min={0}
                    step={1000}
                    value={form.estimatedGrossPay || ''}
                    onChange={(e) => setForm((prev) => ({...prev, estimatedGrossPay: Number(e.target.value) || 0}))}
                    placeholder="0"
                    className="font-mono-num min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-commute" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Viático ida+vuelta
                  </label>
                  <input
                    id="jf-commute"
                    type="number"
                    min={0}
                    step={100}
                    value={form.dailyCommuteCost || ''}
                    onChange={(e) => setForm((prev) => ({...prev, dailyCommuteCost: Number(e.target.value) || 0}))}
                    placeholder="0"
                    className="font-mono-num min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-days" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Días / mes
                  </label>
                  <input
                    id="jf-days"
                    type="number"
                    min={1}
                    max={31}
                    value={form.workDaysPerMonth}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        workDaysPerMonth: Math.max(1, Math.min(31, Number(e.target.value) || 22)),
                      }))
                    }
                    className="font-mono-num min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-hours" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Horas / día
                  </label>
                  <input
                    id="jf-hours"
                    type="number"
                    min={1}
                    max={18}
                    step={0.5}
                    value={form.dailyWorkHours ?? 8}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        dailyWorkHours: Math.max(1, Math.min(18, Number(e.target.value) || 8)),
                      }))
                    }
                    className="font-mono-num min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="jf-time" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Viaje solo ida (min)
                  </label>
                  <input
                    id="jf-time"
                    type="number"
                    min={0}
                    value={form.travelTimeMinutes || ''}
                    onChange={(e) => setForm((prev) => ({...prev, travelTimeMinutes: Number(e.target.value) || 0}))}
                    className="font-mono-num min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-transfers" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Trasbordos (ida)
                  </label>
                  <input
                    id="jf-transfers"
                    type="number"
                    min={0}
                    max={10}
                    value={form.transfersCount}
                    onChange={(e) => setForm((prev) => ({...prev, transfersCount: Number(e.target.value) || 0}))}
                    className="font-mono-num min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="jf-interview" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Fecha entrevista
                  </label>
                  <input
                    id="jf-interview"
                    type="datetime-local"
                    value={form.interviewDate ?? ''}
                    onChange={(e) => setForm((prev) => ({...prev, interviewDate: e.target.value}))}
                    className="min-h-[44px] w-full rounded-xl border px-3 text-xs"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <span className={labelClass} style={{color: 'var(--text-secondary)'}}>
                  Etiquetas rápidas
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TAG_SUGGESTIONS.map((tag) => {
                    const selected = form.quickTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className="tap-feedback min-h-[34px] rounded-xl border px-2.5 text-xs font-medium"
                        style={
                          selected
                            ? {
                                backgroundColor: 'var(--accent-primary-soft)',
                                borderColor: 'var(--accent-primary)',
                                color: 'var(--accent-primary)',
                              }
                            : {
                                backgroundColor: 'var(--bg-app)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={customTag}
                    onChange={(e) => setCustomTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomTag();
                      }
                    }}
                    placeholder="Agregar etiqueta propia..."
                    className="min-h-[40px] flex-1 rounded-xl border px-3 text-xs"
                    style={inputStyle}
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomTag}
                    className="tap-feedback flex min-h-[40px] items-center gap-1 rounded-xl border px-3 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Sumar</span>
                  </button>
                </div>
                {form.quickTags.filter((t) => !QUICK_TAG_SUGGESTIONS.includes(t)).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {form.quickTags
                      .filter((t) => !QUICK_TAG_SUGGESTIONS.includes(t))
                      .map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className="tap-feedback flex min-h-[32px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--accent-primary-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          <span>{tag}</span>
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="jf-notes" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                  Notas y próximos pasos
                </label>
                <textarea
                  id="jf-notes"
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({...prev, notes: e.target.value}))}
                  placeholder="Horarios, impresiones del lugar, preguntas..."
                  className="w-full rounded-xl border p-3 text-sm"
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          {tab === 'address' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="jf-street" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Calle y altura
                  </label>
                  <input
                    id="jf-street"
                    type="text"
                    value={form.address.streetAndNumber}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        address: {...prev.address, streetAndNumber: e.target.value},
                      }))
                    }
                    placeholder="Ej: Av. Rivadavia 4520"
                    className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="jf-locality" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                    Localidad o partido
                  </label>
                  <input
                    id="jf-locality"
                    type="text"
                    value={form.address.localityOrDistrict}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        address: {...prev.address, localityOrDistrict: e.target.value},
                      }))
                    }
                    placeholder="Ej: Caballito, CABA / Morón, GBA Oeste"
                    className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="jf-floor" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                  Piso, oficina, timbre o entre calles
                </label>
                <input
                  id="jf-floor"
                  type="text"
                  value={form.address.floorOrUnit}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      address: {...prev.address, floorOrUnit: e.target.value},
                    }))
                  }
                  placeholder="Ej: Piso 3 timbre B, entre Hidalgo y Rojas"
                  className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                  style={inputStyle}
                />
              </div>

              <div>
                <label htmlFor="jf-offline-ref" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                  Referencia offline (por si te quedás sin señal)
                </label>
                <input
                  id="jf-offline-ref"
                  type="text"
                  value={form.address.offlineReference}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      address: {...prev.address, offlineReference: e.target.value},
                    }))
                  }
                  placeholder="Ej: Estación Once a 4 cuadras por Pueyrredón"
                  className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                  style={inputStyle}
                />
              </div>

              <div>
                <label htmlFor="jf-planb" className={labelClass} style={{color: 'var(--text-secondary)'}}>
                  Plan B de regreso
                </label>
                <input
                  id="jf-planb"
                  type="text"
                  value={form.address.planBReturn}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      address: {...prev.address, planBReturn: e.target.value},
                    }))
                  }
                  placeholder="Ej: Av. Rivadavia, colectivo 132 / 8 hasta 21:30"
                  className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-2">
                <span className={labelClass} style={{color: 'var(--text-secondary)'}}>
                  Verificación antes de salir
                </span>
                {(
                  [
                    {key: 'streetVerified', label: 'Calle y altura confirmadas en mapa o Street View'},
                    {key: 'localityVerified', label: 'Partido / barrio correcto (no homónimo en otra zona)'},
                    {key: 'accessVerified', label: 'Piso, timbre y persona de contacto confirmados'},
                  ] as const
                ).map((item) => {
                  const checked = form.address.checks[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          address: {
                            ...prev.address,
                            checks: {...prev.address.checks, [item.key]: !checked},
                          },
                        }))
                      }
                      className="tap-feedback flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-3.5 py-2 text-left text-xs font-medium"
                      style={
                        checked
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
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                        style={
                          checked
                            ? {
                                backgroundColor: 'var(--accent-primary)',
                                borderColor: 'var(--accent-primary)',
                                color: 'var(--accent-primary-fg)',
                              }
                            : {borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)'}
                        }
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <MapPreview address={form.address} zone={form.zone} compact />
            </div>
          )}

          {tab === 'evaluation' && (
            <div className="space-y-4">
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <p className="text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  Cálculo real descontando viáticos y tiempo de viaje
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
                      Sueldo neto real
                    </p>
                    <p className="font-mono-num text-base font-bold" style={{color: 'var(--accent-primary)'}}>
                      {formatARS(netPreview.realNetPay, privacyMode)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
                      Valor hora real
                    </p>
                    <p className="font-mono-num text-base font-bold" style={{color: 'var(--text-primary)'}}>
                      {netPreview.grossPay > 0 ? `${formatARS(netPreview.effectiveHourlyRate, privacyMode)}/h` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
                      Gasto mensual viaje
                    </p>
                    <p className="font-mono-num text-base font-semibold" style={{color: 'var(--text-primary)'}}>
                      {formatARS(netPreview.monthlyCommuteCost, privacyMode)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
                      Horas viajando / mes
                    </p>
                    <p className="font-mono-num text-base font-semibold" style={{color: 'var(--text-primary)'}}>
                      {netPreview.monthlyCommuteHours} hs
                    </p>
                  </div>
                </div>
                {form.modality !== 'remote' && netPreview.commuteSharePercent >= 15 && (
                  <p className="mt-3 text-xs font-medium" style={{color: 'var(--accent-secondary)'}}>
                    Ojo: el transporte consume aproximadamente el {netPreview.commuteSharePercent}% del sueldo estimado.
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <div>
                  <h3 className="text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
                    Alertas críticas y advertencias
                  </h3>
                  <p className="mt-0.5 text-xs" style={{color: 'var(--text-secondary)'}}>
                    Diferenciamos señales críticas (rojo) de puntos a negociar o confirmar (ámbar).
                  </p>
                </div>

                {flagDefinitions.map((flag) => {
                  const checked = form.redFlags[flag.key];
                  const isCritical = flag.severity === 'critical';
                  const activeBg = isCritical ? 'var(--status-danger-soft)' : 'var(--status-amber-soft)';
                  const activeColor = isCritical ? 'var(--status-danger)' : 'var(--status-amber)';

                  return (
                    <button
                      key={flag.key}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          redFlags: {...prev.redFlags, [flag.key]: !checked},
                        }))
                      }
                      className="tap-feedback flex min-h-[56px] w-full items-start gap-3 rounded-2xl border p-3.5 text-left"
                      style={
                        checked
                          ? {backgroundColor: activeBg, borderColor: activeColor}
                          : {backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)'}
                      }
                    >
                      <span
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                        style={
                          checked
                            ? {backgroundColor: activeColor, borderColor: activeColor, color: '#FFFFFF'}
                            : {borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)'}
                        }
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <div>
                        <p className="text-xs font-semibold" style={{color: checked ? activeColor : 'var(--text-primary)'}}>
                          {isCritical ? 'Crítica · ' : 'Advertencia · '}
                          {flag.title}
                        </p>
                        <p className="mt-0.5 text-xs" style={{color: 'var(--text-secondary)'}}>
                          {flag.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-4 pb-safe"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <div>
            {editingJob && onDuplicate && (
              <button
                type="button"
                onClick={() => {
                  onDuplicate(editingJob.id);
                  onClose();
                }}
                className="tap-feedback flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Duplicar</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="tap-feedback min-h-[44px] rounded-xl border px-4 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="tap-feedback min-h-[44px] rounded-xl px-5 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-fg)',
              }}
            >
              {editingJob ? 'Guardar cambios' : 'Agregar postulación'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
