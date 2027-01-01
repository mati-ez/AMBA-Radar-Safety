import React, {useState} from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  buildGoogleMapsSearchUrl,
  buildWhereAmIGoingMessage,
  calculateNetPay,
  classifyRedFlags,
  countAddressChecks,
  daysSince,
  formatARS,
  formatInterviewDate,
  formatRelativeDays,
  needsFollowUp,
  sanitizePhoneForWhatsApp,
} from '../../lib/calculations';
import {
  MODALITY_LABELS,
  STATUS_LABELS,
  TRACK_LABELS,
  type AppMode,
  type JobApplication,
  type JobStatus,
} from '../../types';
import {MapPreview} from '../map/MapPreview';

interface JobCardProps {
  job: JobApplication;
  mode: AppMode;
  privacyMode: boolean;
  emergencyContactPhone?: string;
  emergencyContactName?: string;
  onEdit: (job: JobApplication) => void;
  onDelete: (id: string) => void;
  onStatusChange: (id: string, status: JobStatus) => void;
  onFollowUp: (job: JobApplication) => void;
}

const STATUS_OPTIONS: JobStatus[] = [
  'sent',
  'hand_delivered',
  'seen',
  'interview',
  'trial',
  'hired',
  'discarded',
];

function getStatusAccent(status: JobStatus): {color: string; bg: string} {
  if (status === 'hired' || status === 'interview' || status === 'trial') {
    return {color: 'var(--accent-primary)', bg: 'var(--accent-primary-soft)'};
  }
  if (status === 'discarded') {
    return {color: 'var(--text-secondary)', bg: 'var(--bg-surface-muted)'};
  }
  return {color: 'var(--status-amber)', bg: 'var(--status-amber-soft)'};
}

export const JobCard: React.FC<JobCardProps> = ({
  job,
  mode,
  privacyMode,
  emergencyContactPhone = '',
  emergencyContactName = '',
  onEdit,
  onDelete,
  onStatusChange,
  onFollowUp,
}) => {
  const [showMap, setShowMap] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const net = calculateNetPay(job);
  const flags = classifyRedFlags(job);
  const addrChecks = countAddressChecks(job);
  const followUpDue = needsFollowUp(job);
  const days = daysSince(job.updatedAt);
  const statusAccent = getStatusAccent(job.status);
  const mapsUrl = buildGoogleMapsSearchUrl(job);
  const hasAddress = Boolean(job.address.streetAndNumber.trim() || job.address.localityOrDistrict.trim());

  const emergencyWa = sanitizePhoneForWhatsApp(emergencyContactPhone);
  const shareTripUrl = `https://wa.me/${emergencyWa}?text=${encodeURIComponent(buildWhereAmIGoingMessage(job))}`;

  if (mode === 'street') {
    return (
      <article className="surface-card flex flex-col gap-3.5 rounded-2xl p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
              {TRACK_LABELS[job.track]}
              <span aria-hidden="true"> · </span>
              {STATUS_LABELS[job.status]}
              {job.zone ? (
                <>
                  <span aria-hidden="true"> · </span>
                  {job.zone}
                </>
              ) : null}
            </p>
            <h3 className="mt-1 text-lg font-bold leading-snug tracking-tight" style={{color: 'var(--text-primary)'}}>
              {job.company}
            </h3>
            <p className="text-sm font-medium" style={{color: 'var(--text-secondary)'}}>
              {job.role}
            </p>
          </div>

          {(flags.critical.length > 0 || flags.warnings.length > 0) && (
            <span
              className="flex shrink-0 items-center gap-1 text-xs font-semibold"
              style={{
                color: flags.critical.length > 0 ? 'var(--status-danger)' : 'var(--status-amber)',
              }}
              title="Revisar alertas antes de ir"
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <span>{flags.critical.length + flags.warnings.length}</span>
            </span>
          )}
        </div>

        {job.interviewDate && (
          <div
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary)',
            }}
          >
            <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Entrevista: {formatInterviewDate(job.interviewDate)}</span>
          </div>
        )}

        <div
          className="space-y-1.5 rounded-xl p-3 text-sm"
          style={{backgroundColor: 'var(--bg-surface-muted)'}}
        >
          <p className="flex items-start gap-2 font-semibold" style={{color: 'var(--text-primary)'}}>
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
            <span>
              {hasAddress
                ? [job.address.streetAndNumber, job.address.localityOrDistrict || job.zone].filter(Boolean).join(', ')
                : job.modality === 'remote'
                  ? 'Modalidad remota (sin traslado)'
                  : 'Dirección pendiente de confirmar'}
            </span>
          </p>
          {job.address.floorOrUnit && (
            <p className="pl-6 text-xs" style={{color: 'var(--text-secondary)'}}>
              Acceso: {job.address.floorOrUnit}
            </p>
          )}
          {job.address.offlineReference && (
            <p className="pl-6 text-xs" style={{color: 'var(--text-primary)'}}>
              <Navigation className="mr-1 inline h-3 w-3" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
              {job.address.offlineReference}
            </p>
          )}
          {job.address.planBReturn && (
            <p className="pl-6 text-xs" style={{color: 'var(--accent-secondary)'}}>
              Plan B vuelta: {job.address.planBReturn}
            </p>
          )}
        </div>

        {(job.contactName || job.receivedBy) && (
          <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
            Contacto:{' '}
            <strong style={{color: 'var(--text-primary)'}}>
              {job.contactName || job.receivedBy}
            </strong>
            {job.receivedBy && job.contactName && job.receivedBy !== job.contactName
              ? ` (recibió CV: ${job.receivedBy})`
              : ''}
          </p>
        )}

        {flags.critical.length > 0 && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold" style={{color: 'var(--status-danger)'}}>
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Alerta crítica: {flags.critical.join(' · ')}</span>
          </p>
        )}
        {flags.warnings.length > 0 && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium" style={{color: 'var(--status-amber)'}}>
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Precaución: {flags.warnings.join(' · ')}</span>
          </p>
        )}

        {/* Botón destacado Compartir a dónde voy */}
        {job.modality !== 'remote' && (
          <a
            href={shareTripUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="tap-feedback flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent-secondary-soft)',
              borderColor: 'var(--accent-secondary)',
              color: 'var(--accent-secondary)',
            }}
          >
            <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {emergencyContactName
                ? `Avisar a ${emergencyContactName} a dónde voy`
                : 'Compartir a dónde voy por WhatsApp'}
            </span>
          </a>
        )}

        <div className="grid grid-cols-2 gap-2">
          {job.modality !== 'remote' && hasAddress ? (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-feedback flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-fg)',
              }}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Cómo llegar</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => onEdit(job)}
              className="tap-feedback flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-fg)',
              }}
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>Completar datos</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onFollowUp(job)}
            className="tap-feedback flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Seguimiento</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-t pt-2.5" style={{borderColor: 'var(--border-subtle)'}}>
          {job.modality !== 'remote' && hasAddress ? (
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="tap-feedback flex min-h-[38px] items-center gap-1.5 text-xs font-semibold"
              style={{color: 'var(--text-secondary)'}}
            >
              {showMap ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              <span>{showMap ? 'Ocultar mapa' : 'Ver mapa y ref.'}</span>
            </button>
          ) : (
            <span className="text-xs" style={{color: 'var(--text-secondary)'}}>
              {MODALITY_LABELS[job.modality]}
            </span>
          )}

          <button
            type="button"
            onClick={() => onEdit(job)}
            className="tap-feedback flex min-h-[38px] items-center gap-1.5 px-2 text-xs font-semibold"
            style={{color: 'var(--accent-primary)'}}
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Editar</span>
          </button>
        </div>

        {showMap && <MapPreview address={job.address} zone={job.zone} compact />}
      </article>
    );
  }

  // Modo Casa (completo con sueldo neto, valor/hora real con viaje y alertas diferenciadas)
  return (
    <article className="surface-card flex flex-col gap-4 rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
            <span>{TRACK_LABELS[job.track]}</span>
            <span aria-hidden="true">·</span>
            <span>{MODALITY_LABELS[job.modality]}</span>
            {job.zone && (
              <>
                <span aria-hidden="true">·</span>
                <span>{job.zone}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{formatRelativeDays(job.updatedAt)}</span>
          </div>
          <h3 className="mt-1 text-base font-bold leading-snug tracking-tight sm:text-lg" style={{color: 'var(--text-primary)'}}>
            {job.company}
          </h3>
          <p className="text-sm" style={{color: 'var(--text-secondary)'}}>
            {job.role}
          </p>
        </div>

        <label className="sr-only" htmlFor={`status-${job.id}`}>
          Estado de {job.company}
        </label>
        <select
          id={`status-${job.id}`}
          value={job.status}
          onChange={(e) => onStatusChange(job.id, e.target.value as JobStatus)}
          className="tap-feedback min-h-[38px] shrink-0 cursor-pointer rounded-xl border px-2.5 text-xs font-semibold"
          style={{
            backgroundColor: statusAccent.bg,
            borderColor: 'transparent',
            color: statusAccent.color,
          }}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt} value={opt} style={{backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)'}}>
              {STATUS_LABELS[opt]}
            </option>
          ))}
        </select>
      </div>

      {(job.interviewDate || followUpDue) && (
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
          {job.interviewDate && (
            <span className="flex items-center gap-1.5" style={{color: 'var(--accent-primary)'}}>
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Entrevista: {formatInterviewDate(job.interviewDate)}</span>
            </span>
          )}
          {followUpDue && (
            <span className="flex items-center gap-1.5" style={{color: 'var(--status-amber)'}}>
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{days} días sin respuesta — conviene hacer seguimiento</span>
            </span>
          )}
        </div>
      )}

      <div
        className="grid grid-cols-2 gap-3 rounded-xl p-3.5 sm:grid-cols-4"
        style={{backgroundColor: 'var(--bg-surface-muted)'}}
      >
        <div>
          <p className="text-[11px] font-medium" style={{color: 'var(--text-secondary)'}}>
            Neto real / mes
          </p>
          <p className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--text-primary)'}}>
            {formatARS(net.realNetPay, privacyMode)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium" style={{color: 'var(--text-secondary)'}}>
            Valor hora real*
          </p>
          <p className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--accent-primary)'}}>
            {net.grossPay > 0 ? `${formatARS(net.effectiveHourlyRate, privacyMode)}/h` : '—'}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium" style={{color: 'var(--text-secondary)'}}>
            Viáticos / mes
          </p>
          <p
            className="font-mono-num mt-0.5 text-sm font-semibold"
            style={{
              color: net.commuteSharePercent >= 15 ? 'var(--accent-secondary)' : 'var(--text-primary)',
            }}
          >
            {job.modality === 'remote'
              ? '$ 0'
              : `${formatARS(net.monthlyCommuteCost, privacyMode)}${privacyMode ? '' : ` (${net.commuteSharePercent}%)`}`}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium" style={{color: 'var(--text-secondary)'}}>
            Viaje / trasbordos
          </p>
          <p className="font-mono-num mt-0.5 text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
            {job.modality === 'remote'
              ? 'Sin viaje'
              : `${job.travelTimeMinutes} min · ${job.transfersCount} trasb.`}
          </p>
        </div>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" style={{color: 'var(--text-secondary)'}}>
            {addrChecks.done === addrChecks.total ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
            ) : (
              <MapPin className="h-3.5 w-3.5 shrink-0" style={{color: 'var(--status-amber)'}} aria-hidden="true" />
            )}
            <span>
              {job.modality === 'remote'
                ? 'Modalidad remota'
                : `${addrChecks.done}/${addrChecks.total} verificaciones`}
            </span>
            {hasAddress && job.modality !== 'remote' && (
              <>
                <span aria-hidden="true">·</span>
                <span style={{color: 'var(--text-primary)'}}>
                  {job.address.streetAndNumber || job.address.localityOrDistrict}
                </span>
              </>
            )}
          </div>

          {(job.contactName || job.receivedBy) && (
            <span style={{color: 'var(--text-secondary)'}}>
              Contacto: <strong style={{color: 'var(--text-primary)'}}>{job.contactName || job.receivedBy}</strong>
            </span>
          )}
        </div>

        {flags.critical.length > 0 && (
          <div
            className="flex items-start gap-2 rounded-xl px-3 py-2 font-semibold"
            style={{
              backgroundColor: 'var(--status-danger-soft)',
              color: 'var(--status-danger)',
            }}
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Bandera roja crítica: {flags.critical.join(' · ')}</span>
          </div>
        )}

        {flags.warnings.length > 0 && (
          <div
            className="flex items-start gap-2 rounded-xl px-3 py-2 font-medium"
            style={{
              backgroundColor: 'var(--status-amber-soft)',
              color: 'var(--status-amber)',
            }}
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Advertencia: {flags.warnings.join(' · ')}</span>
          </div>
        )}

        {(job.quickTags.length > 0 || job.notes.trim()) && (
          <div className="space-y-1 pt-0.5">
            {job.quickTags.length > 0 && (
              <p style={{color: 'var(--text-secondary)'}}>
                Etiquetas: {job.quickTags.join(' · ')}
              </p>
            )}
            {job.notes.trim() && (
              <p className="leading-relaxed" style={{color: 'var(--text-secondary)'}}>
                {job.notes}
              </p>
            )}
          </div>
        )}
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
        style={{borderColor: 'var(--border-subtle)'}}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFollowUp(job)}
            className="tap-feedback flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary)',
            }}
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Seguimiento</span>
          </button>

          {job.modality !== 'remote' && (
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="tap-feedback flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showMap ? 'Ocultar mapa' : 'Mapa'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(job)}
            aria-label={`Editar ${job.company}`}
            className="tap-feedback flex h-10 w-10 items-center justify-center rounded-xl"
            style={{color: 'var(--text-secondary)'}}
            title="Editar"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onDelete(job.id)}
                className="tap-feedback min-h-[36px] rounded-lg px-2.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--status-danger)',
                  color: '#FFFFFF',
                }}
              >
                Borrar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="tap-feedback min-h-[36px] rounded-lg px-2 text-xs font-medium"
                style={{color: 'var(--text-secondary)'}}
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={`Eliminar ${job.company}`}
              className="tap-feedback flex h-10 w-10 items-center justify-center rounded-xl"
              style={{color: 'var(--status-danger)'}}
              title="Eliminar"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {showMap && <MapPreview address={job.address} zone={job.zone} />}
    </article>
  );
};
