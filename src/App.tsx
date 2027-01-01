import React, {useEffect, useMemo, useState} from 'react';
import {
  Briefcase,
  Bus,
  Calendar,
  Clock,
  Download,
  ExternalLink,
  Plus,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import {ExpensesTracker} from './components/budget/ExpensesTracker';
import {OfflineIndicator} from './components/common/OfflineIndicator';
import {PWAInstallButton} from './components/common/PWAInstallButton';
import {FollowUpModal} from './components/jobs/FollowUpModal';
import {JobCard} from './components/jobs/JobCard';
import {JobFormModal} from './components/jobs/JobFormModal';
import {BottomNav, DesktopNavTabs} from './components/layout/BottomNav';
import {Header} from './components/layout/Header';
import {EmergencyView} from './components/safety/EmergencyView';
import {BackupPanel} from './components/settings/BackupPanel';
import {TransitPanel} from './components/transit/TransitPanel';
import {AppProvider, useApp} from './context/AppContext';
import {
  buildGoogleMapsSearchUrl,
  buildWhereAmIGoingMessage,
  formatARS,
  formatInterviewDate,
  isInterviewSoon,
  needsBackupReminder,
  needsFollowUp,
  sanitizePhoneForWhatsApp,
  summarizeMonthlyExpenses,
} from './lib/calculations';
import {getCurrentMonthKey} from './lib/storage';
import {STATUS_LABELS, type JobApplication, type JobStatus, type JobTrack} from './types';

type TrackFilter = 'all' | JobTrack;
type StatusFilter = 'all' | 'active' | 'followup' | JobStatus;

const MainWorkspace: React.FC = () => {
  const {
    data,
    appMode,
    privacyMode,
    activeSection,
    setActiveSection,
    addJob,
    updateJob,
    updateJobStatus,
    deleteJob,
    duplicateJob,
    loadSampleData,
    toast,
    clearToast,
    showToast,
  } = useApp();

  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [showDiscardedInStreet, setShowDiscardedInStreet] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dismissedBackupTip, setDismissedBackupTip] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobApplication | null>(null);
  const [followUpJob, setFollowUpJob] = useState<JobApplication | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const stats = useMemo(() => {
    const active = data.jobs.filter((j) => j.status !== 'discarded').length;
    const discarded = data.jobs.filter((j) => j.status === 'discarded').length;
    const interviews = data.jobs.filter((j) => j.status === 'interview' || j.status === 'trial').length;
    const followUpCount = data.jobs.filter((j) => needsFollowUp(j)).length;
    const expenseSummary = summarizeMonthlyExpenses(data.expenses ?? [], getCurrentMonthKey());
    const availableNow = Math.max(
      0,
      data.rent.confirmedIncome + data.rent.currentSavings - (data.rent.jobSearchExpenses ?? 0)
    );
    return {active, discarded, interviews, followUpCount, expenseSummary, availableNow};
  }, [data.jobs, data.expenses, data.rent]);

  const backupDue = useMemo(
    () => needsBackupReminder(data.lastBackupAt, data.jobs.length),
    [data.lastBackupAt, data.jobs.length]
  );

  const upcomingInterviews = useMemo(() => {
    return data.jobs
      .filter((j) => j.status !== 'discarded' && isInterviewSoon(j.interviewDate, 48))
      .sort(
        (a, b) =>
          new Date(a.interviewDate ?? 0).getTime() - new Date(b.interviewDate ?? 0).getTime()
      );
  }, [data.jobs]);

  const streetZones = useMemo(() => {
    const set = new Set<string>();
    for (const j of data.jobs) {
      if (j.status === 'discarded' && !showDiscardedInStreet) continue;
      const z = (j.zone || j.address.localityOrDistrict).trim();
      if (z) set.add(z);
    }
    return Array.from(set).slice(0, 6);
  }, [data.jobs, showDiscardedInStreet]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.jobs
      .filter((job) => {
        if (appMode === 'street' && !showDiscardedInStreet && job.status === 'discarded') {
          return false;
        }
        if (trackFilter !== 'all' && job.track !== trackFilter) return false;
        if (appMode === 'street' && zoneFilter !== 'all') {
          const z = (job.zone || job.address.localityOrDistrict).trim();
          if (z !== zoneFilter) return false;
        }
        if (appMode === 'home') {
          if (statusFilter === 'active' && job.status === 'discarded') return false;
          if (statusFilter === 'followup' && !needsFollowUp(job)) return false;
          if (
            statusFilter !== 'all' &&
            statusFilter !== 'active' &&
            statusFilter !== 'followup' &&
            job.status !== statusFilter
          ) {
            return false;
          }
        }
        if (!q) return true;
        const haystack = [
          job.company,
          job.role,
          job.zone,
          job.address.streetAndNumber,
          job.address.localityOrDistrict,
          job.contactName ?? '',
          job.quickTags.join(' '),
          job.notes,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (appMode === 'street') {
          const score = (j: JobApplication) => {
            if (isInterviewSoon(j.interviewDate, 48)) return 4;
            if (j.status === 'interview' || j.status === 'trial') return 3;
            if (j.status === 'hand_delivered' || j.status === 'seen') return 2;
            if (j.status === 'discarded') return 0;
            return 1;
          };
          const diff = score(b) - score(a);
          if (diff !== 0) return diff;
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [data.jobs, trackFilter, statusFilter, zoneFilter, searchQuery, appMode, showDiscardedInStreet]);

  const handleOpenNew = () => {
    setEditingJob(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (job: JobApplication) => {
    setEditingJob(job);
    setIsFormOpen(true);
  };

  const handleSaveJob = (
    payload: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (existingId) updateJob(existingId, payload);
    else addJob(payload);
  };

  const emergencyWa = sanitizePhoneForWhatsApp(data.safety.emergencyContactPhone);

  return (
    <div id="top" className="min-h-dvh pb-20 md:pb-10 transition-colors duration-300 ease-out">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <Header />
      <OfflineIndicator />

      <main className="mx-auto max-w-6xl space-y-5 px-3 pt-4 sm:px-6 sm:pt-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <DesktopNavTabs />
          <div className="hidden md:block">
            <PWAInstallButton compact />
          </div>
        </div>

        {/* Vista Radar (Postulaciones) */}
        {activeSection === 'radar' && (
          <div className="space-y-5">
            <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                  {appMode === 'street'
                    ? 'Modo Calle · agenda inmediata, mapa offline y seguridad'
                    : 'Modo Casa · análisis de viáticos, valor/hora y gastos'}
                </p>
                <h1
                  className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl"
                  style={{color: 'var(--text-primary)', textWrap: 'balance'}}
                >
                  {appMode === 'street' ? 'Tus destinos y contactos' : 'Radar de búsquedas en el AMBA'}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {appMode === 'street' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveSection('transit')}
                      className="tap-feedback flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Bus className="h-4 w-4" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
                      <span>Viajes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection('safety')}
                      className="tap-feedback flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <ShieldAlert className="h-4 w-4" style={{color: 'var(--accent-secondary)'}} aria-hidden="true" />
                      <span>Emergencia</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleOpenNew}
                  className="tap-feedback flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap sm:flex-initial"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-fg)',
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Nueva postulación</span>
                </button>
              </div>
            </section>

            {/* Recordatorio discreto de respaldo (Modo Casa) */}
            {appMode === 'home' && backupDue && !dismissedBackupTip && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--status-amber-soft)',
                  borderColor: 'var(--status-amber)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="font-medium">
                  {data.lastBackupAt
                    ? 'Pasaron más de 7 días desde tu último respaldo JSON.'
                    : 'Recordá exportar una copia .json para no perder tus postulaciones.'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveSection('settings')}
                    className="tap-feedback flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold"
                    style={{backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)'}}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Respaldar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedBackupTip(true)}
                    aria-label="Ocultar aviso"
                    className="flex h-8 w-8 items-center justify-center rounded-lg"
                    style={{color: 'var(--text-secondary)'}}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Agenda inmediata en Modo Calle */}
            {appMode === 'street' && upcomingInterviews.length > 0 && (
              <section
                aria-label="Próximas entrevistas"
                className="surface-card rounded-2xl p-4 sm:p-5 space-y-3"
                style={{borderColor: 'var(--accent-primary)'}}
              >
                <div className="flex items-center gap-2 text-xs font-semibold" style={{color: 'var(--accent-primary)'}}>
                  <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Agenda inmediata (próximas 48 hs)</span>
                </div>
                <div className="divide-y" style={{borderColor: 'var(--border-subtle)'}}>
                  {upcomingInterviews.map((job) => {
                    const shareHref = `https://wa.me/${emergencyWa}?text=${encodeURIComponent(
                      buildWhereAmIGoingMessage(job)
                    )}`;
                    const mapsHref = buildGoogleMapsSearchUrl(job);
                    return (
                      <div
                        key={job.id}
                        className="flex flex-col gap-2.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                        style={{borderColor: 'var(--border-subtle)'}}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold" style={{color: 'var(--text-primary)'}}>
                            {job.company} · {job.role}
                          </p>
                          <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
                            {formatInterviewDate(job.interviewDate)}
                            {job.address.streetAndNumber
                              ? ` · ${job.address.streetAndNumber}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <a
                            href={shareHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tap-feedback flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
                            style={{
                              backgroundColor: 'var(--accent-secondary-soft)',
                              borderColor: 'var(--accent-secondary)',
                              color: 'var(--accent-secondary)',
                            }}
                          >
                            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Avisar</span>
                          </a>
                          {job.modality !== 'remote' && (
                            <a
                              href={mapsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="tap-feedback flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                              style={{
                                backgroundColor: 'var(--accent-primary)',
                                color: 'var(--accent-primary-fg)',
                              }}
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Mapa</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Resumen KPI en Modo Casa */}
            {appMode === 'home' && (
              <section
                aria-label="Resumen de búsquedas"
                className="grid grid-cols-2 gap-3 lg:grid-cols-4"
              >
                <div className="surface-card rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                    <span>Activas</span>
                    <Briefcase className="h-4 w-4" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
                  </div>
                  <p className="font-mono-num mt-1.5 text-2xl font-bold" style={{color: 'var(--text-primary)'}}>
                    {stats.active}
                  </p>
                </div>

                <div className="surface-card rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                    <span>Entrevistas / Prueba</span>
                    <Calendar className="h-4 w-4" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
                  </div>
                  <p className="font-mono-num mt-1.5 text-2xl font-bold" style={{color: 'var(--text-primary)'}}>
                    {stats.interviews}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setStatusFilter((prev) => (prev === 'followup' ? 'all' : 'followup'))}
                  className="surface-card tap-feedback rounded-2xl p-4 text-left"
                  style={statusFilter === 'followup' ? {borderColor: 'var(--status-amber)'} : undefined}
                >
                  <div className="flex items-center justify-between text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                    <span>Sin respuesta (3+ d)</span>
                    <Clock className="h-4 w-4" style={{color: 'var(--status-amber)'}} aria-hidden="true" />
                  </div>
                  <p
                    className="font-mono-num mt-1.5 text-2xl font-bold"
                    style={{color: stats.followUpCount > 0 ? 'var(--status-amber)' : 'var(--text-primary)'}}
                  >
                    {stats.followUpCount}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('budget')}
                  className="surface-card tap-feedback rounded-2xl p-4 text-left"
                >
                  <div className="flex items-center justify-between text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                    <span>Gastos del mes</span>
                    <Wallet className="h-4 w-4" style={{color: 'var(--accent-secondary)'}} aria-hidden="true" />
                  </div>
                  <p className="font-mono-num mt-1.5 text-xl font-bold sm:text-2xl truncate" style={{color: 'var(--text-primary)'}}>
                    {formatARS(stats.expenseSummary.totalAmount, privacyMode)}
                  </p>
                  {stats.availableNow > 0 ? (
                    <p
                      className="font-mono-num text-[11px]"
                      style={{
                        color:
                          stats.availableNow < stats.expenseSummary.totalAmount
                            ? 'var(--status-danger)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      {stats.availableNow >= stats.expenseSummary.totalAmount
                        ? `Libre ${formatARS(stats.availableNow - stats.expenseSummary.totalAmount, privacyMode)}`
                        : `Faltan ${formatARS(stats.expenseSummary.totalAmount - stats.availableNow, privacyMode)}`}
                    </p>
                  ) : stats.expenseSummary.unpaidCount > 0 ? (
                    <p className="text-[11px]" style={{color: 'var(--status-amber)'}}>
                      {stats.expenseSummary.unpaidCount}{' '}
                      {stats.expenseSummary.unpaidCount === 1 ? 'pendiente' : 'pendientes'}
                    </p>
                  ) : (
                    <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
                      Ver fijos y variables
                    </p>
                  )}
                </button>
              </section>
            )}

            {/* Filtros */}
            {data.jobs.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="relative flex-1 md:max-w-sm">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                      style={{color: 'var(--text-secondary)'}}
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar empresa, rol o zona..."
                      aria-label="Buscar postulaciones"
                      className="min-h-[44px] w-full rounded-xl border pl-10 pr-3.5 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="group"
                      aria-label="Filtrar por objetivo"
                      className="flex items-center rounded-xl p-1"
                      style={{backgroundColor: 'var(--bg-surface-muted)'}}
                    >
                      {(
                        [
                          {id: 'all', label: 'Todas'},
                          {id: 'quick_cash', label: 'Rápido'},
                          {id: 'it_career', label: 'IT'},
                        ] as const
                      ).map((item) => {
                        const active = trackFilter === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setTrackFilter(item.id)}
                            aria-pressed={active}
                            className="tap-feedback min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap"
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

                    {appMode === 'home' ? (
                      <select
                        aria-label="Filtrar por estado"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                        className="min-h-[44px] rounded-xl border px-3 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <option value="all">Todos los estados</option>
                        <option value="active">Solo activas</option>
                        <option value="followup">Para seguimiento (3+ d)</option>
                        {(Object.keys(STATUS_LABELS) as JobStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      stats.discarded > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowDiscardedInStreet((v) => !v)}
                          className="tap-feedback min-h-[40px] rounded-xl border px-3 text-xs font-semibold"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {showDiscardedInStreet
                            ? 'Ocultar descartadas'
                            : `Ver descartadas (${stats.discarded})`}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Filtros rápidos de zona en Modo Calle */}
                {appMode === 'street' && streetZones.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setZoneFilter('all')}
                      className="tap-feedback min-h-[34px] rounded-xl border px-2.5 text-xs font-semibold"
                      style={
                        zoneFilter === 'all'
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
                      Todas las zonas
                    </button>
                    {streetZones.map((zone) => (
                      <button
                        key={zone}
                        type="button"
                        onClick={() => setZoneFilter((prev) => (prev === zone ? 'all' : zone))}
                        className="tap-feedback min-h-[34px] rounded-xl border px-2.5 text-xs font-medium"
                        style={
                          zoneFilter === zone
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
                        {zone}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Lista de tarjetas o estado vacío */}
            {data.jobs.length === 0 ? (
              <section className="surface-card flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center">
                <div
                  className="flex h-14 w-14 items-center justify-center rounded-2xl"
                  style={{backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)'}}
                >
                  <Briefcase className="h-7 w-7" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-lg font-bold" style={{color: 'var(--text-primary)'}}>
                  Todavía no cargaste postulaciones
                </h2>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed" style={{color: 'var(--text-secondary)'}}>
                  Registrá cada CV enviado o entregado en mano, calculá el sueldo real descontando viáticos y tiempo de viaje, y anotá referencias offline para moverte seguro por el AMBA.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleOpenNew}
                    className="tap-feedback flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-fg)',
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Cargar primera postulación</span>
                  </button>
                  <button
                    type="button"
                    onClick={loadSampleData}
                    className="tap-feedback flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Sparkles className="h-4 w-4" style={{color: 'var(--accent-secondary)'}} aria-hidden="true" />
                    <span>Probar con ejemplos AMBA</span>
                  </button>
                </div>
                <div className="mt-5 md:hidden w-full max-w-xs">
                  <PWAInstallButton />
                </div>
              </section>
            ) : filteredJobs.length === 0 ? (
              <section className="surface-card rounded-2xl p-8 text-center">
                <p className="text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
                  Ninguna postulación coincide con los filtros actuales.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTrackFilter('all');
                    setStatusFilter('all');
                    setZoneFilter('all');
                    setSearchQuery('');
                  }}
                  className="tap-feedback mt-3 min-h-[40px] rounded-xl border px-4 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Limpiar filtros
                </button>
              </section>
            ) : (
              <>
                <section
                  aria-label="Lista de postulaciones"
                  className={`grid grid-cols-1 gap-4 ${appMode === 'street' ? 'md:grid-cols-2' : 'xl:grid-cols-2'}`}
                >
                  {filteredJobs.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      mode={appMode}
                      privacyMode={privacyMode}
                      emergencyContactPhone={data.safety.emergencyContactPhone}
                      emergencyContactName={data.safety.emergencyContactName}
                      onEdit={handleOpenEdit}
                      onDelete={deleteJob}
                      onStatusChange={updateJobStatus}
                      onFollowUp={(selected) => setFollowUpJob(selected)}
                    />
                  ))}
                </section>
                {appMode === 'home' && (
                  <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
                    * Valor hora real = sueldo neto mensual (sin viáticos) dividido por el total de horas de trabajo más el tiempo de viaje ida y vuelta.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* Vista Viajes (Colectivos, Trenes y SUBE) */}
        {activeSection === 'transit' && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                Colectivos, trenes y tarifas SUBE
              </p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl" style={{color: 'var(--text-primary)'}}>
                Transporte AMBA
              </h1>
            </div>
            <TransitPanel />
          </div>
        )}

        {/* Vista Gastos */}
        {activeSection === 'budget' && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                Control de plata y presupuesto
              </p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl" style={{color: 'var(--text-primary)'}}>
                Gastos y finanzas
              </h1>
            </div>
            <ExpensesTracker />
          </div>
        )}

        {/* Vista Seguridad */}
        {activeSection === 'safety' && (
          <div className="space-y-4">
            <div className="no-print">
              <p className="text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                Respaldo personal offline
              </p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl" style={{color: 'var(--text-primary)'}}>
                Seguridad y ficha de emergencia
              </h1>
            </div>
            <EmergencyView />
          </div>
        )}

        {/* Vista Datos / Respaldo */}
        {activeSection === 'settings' && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                Respaldo local e instalación
              </p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl" style={{color: 'var(--text-primary)'}}>
                Datos y copias de seguridad
              </h1>
            </div>
            <BackupPanel />
          </div>
        )}
      </main>

      <BottomNav />

      <JobFormModal
        isOpen={isFormOpen}
        editingJob={editingJob}
        privacyMode={privacyMode}
        onClose={() => {
          setIsFormOpen(false);
          setEditingJob(null);
        }}
        onSave={handleSaveJob}
        onDuplicate={duplicateJob}
      />

      <FollowUpModal
        job={followUpJob}
        onClose={() => setFollowUpJob(null)}
        onCopied={(msg) => showToast(msg, 'success')}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-1.5rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold md:bottom-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor:
              toast.tone === 'danger'
                ? 'var(--status-danger)'
                : toast.tone === 'warning'
                  ? 'var(--status-amber)'
                  : 'var(--accent-primary)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-elevated)',
          }}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Cerrar aviso"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{color: 'var(--text-secondary)'}}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainWorkspace />
    </AppProvider>
  );
}
