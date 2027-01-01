import React, {useRef, useState} from 'react';
import {AlertTriangle, Download, ShieldCheck, Sparkles, Trash2, Upload, X} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {needsBackupReminder} from '../../lib/calculations';
import type {AppData} from '../../types';
import {CloudAuthCard} from '../auth/CloudAuthCard';
import {PWAInstallButton} from '../common/PWAInstallButton';

export const BackupPanel: React.FC = () => {
  const {
    data,
    isCloudOwner,
    exportBackup,
    previewImportBackup,
    confirmImportBackup,
    loadSampleData,
    resetAllData,
    showToast,
  } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingImport, setPendingImport] = useState<AppData | null>(null);

  const backupReminder = needsBackupReminder(data.lastBackupAt, data.jobs.length);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const {data: parsed, error} = previewImportBackup(reader.result);
        if (error || !parsed) {
          showToast(error ?? 'Archivo JSON inválido', 'danger');
        } else {
          setPendingImport(parsed);
        }
      } else {
        showToast('Formato de archivo no válido', 'danger');
      }
      e.target.value = '';
    };
    reader.onerror = () => {
      showToast('No se pudo leer el archivo seleccionado', 'danger');
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const lastBackupText = data.lastBackupAt
    ? new Date(data.lastBackupAt).toLocaleString('es-AR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Todavía no realizaste ningún respaldo';

  return (
    <div className="space-y-5">
      <CloudAuthCard />

      {backupReminder && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--status-amber-soft)',
            borderColor: 'var(--status-amber)',
            color: 'var(--text-primary)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{color: 'var(--status-amber)'}} aria-hidden="true" />
          <span>
            {data.lastBackupAt
              ? 'Hace más de 7 días que no exportás un respaldo. Descargá una copia .json para proteger tus datos.'
              : 'Ya tenés postulaciones cargadas pero todavía no descargaste un respaldo .json.'}
          </span>
        </div>
      )}

      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
              Respaldo manual en archivo JSON
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
              {isCloudOwner
                ? 'Además de la nube privada, este dispositivo guarda una copia offline. Podés exportar un archivo .json extra para archivarlo donde quieras.'
                : 'Sin sesión iniciada, tus datos viven solo en este dispositivo. Exportá un respaldo .json o iniciá sesión arriba para tener copia en la nube.'}
            </p>
          </div>
        </div>

        <div
          className="mt-4 grid grid-cols-2 gap-3 rounded-xl p-4 sm:grid-cols-4"
          style={{backgroundColor: 'var(--bg-surface-muted)'}}
        >
          <div>
            <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
              Postulaciones
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-bold" style={{color: 'var(--text-primary)'}}>
              {data.jobs.length}
            </p>
          </div>
          <div>
            <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
              Gastos
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-bold" style={{color: 'var(--text-primary)'}}>
              {(data.expenses ?? []).length}
            </p>
          </div>
          <div>
            <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
              Líneas guardadas
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-bold" style={{color: 'var(--text-primary)'}}>
              {(data.transitFavorites ?? []).length}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
              Último respaldo
            </p>
            <p className="mt-0.5 text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
              {lastBackupText}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={exportBackup}
            className="tap-feedback flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-fg)',
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Exportar respaldo JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="tap-feedback flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Importar respaldo JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold" style={{color: 'var(--text-primary)'}}>
            Aplicación instalable (PWA)
          </h3>
          <p className="text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
            Instalá AMBA Radar en tu pantalla de inicio para abrirla como app y acceder a tus direcciones, líneas favoritas y ficha de emergencia sin datos móviles.
          </p>
          <PWAInstallButton />
        </section>

        <section className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold" style={{color: 'var(--text-primary)'}}>
            {data.jobs.length === 0
              ? 'Datos de prueba y limpieza'
              : isCloudOwner
                ? 'Limpieza local y en la nube'
                : 'Limpieza de datos locales'}
          </h3>
          <p className="text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
            {data.jobs.length === 0
              ? 'Podés cargar un set de ejemplo ambientado en AMBA para explorar todas las vistas.'
              : 'Para evitar pisar tus postulaciones reales, los ejemplos solo aparecen cuando la app está vacía.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {data.jobs.length === 0 && (
              <button
                type="button"
                onClick={loadSampleData}
                className="tap-feedback flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Sparkles className="h-4 w-4" style={{color: 'var(--accent-secondary)'}} aria-hidden="true" />
                <span>Cargar ejemplos AMBA</span>
              </button>
            )}

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAllData();
                    setConfirmReset(false);
                  }}
                  className="tap-feedback min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
                  style={{backgroundColor: 'var(--status-danger)', color: '#FFFFFF'}}
                >
                  Confirmar borrado
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="tap-feedback min-h-[42px] rounded-xl px-3 text-xs font-medium"
                  style={{color: 'var(--text-secondary)'}}
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="tap-feedback flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--status-danger-soft)',
                  borderColor: 'var(--status-danger)',
                  color: 'var(--status-danger)',
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Borrar todo</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Modal de confirmación para importar respaldo (Combinar vs Reemplazar) */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-confirm-title"
          onClick={() => setPendingImport(null)}
        >
          <div
            className="surface-card animate-sheet-in w-full max-w-md rounded-3xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="import-confirm-title" className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                  Confirmar importación
                </h3>
                <p className="mt-1 text-xs" style={{color: 'var(--text-secondary)'}}>
                  El archivo contiene <strong style={{color: 'var(--text-primary)'}}>{pendingImport.jobs.length}</strong> postulaciones,{' '}
                  <strong style={{color: 'var(--text-primary)'}}>{(pendingImport.expenses ?? []).length}</strong> gastos y{' '}
                  <strong style={{color: 'var(--text-primary)'}}>{(pendingImport.transitFavorites ?? []).length}</strong> líneas guardadas. Actualmente tenés{' '}
                  <strong style={{color: 'var(--text-primary)'}}>{data.jobs.length}</strong> postulaciones y{' '}
                  <strong style={{color: 'var(--text-primary)'}}>{(data.expenses ?? []).length}</strong> gastos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                aria-label="Cerrar"
                className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl"
                style={{backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)'}}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  confirmImportBackup(pendingImport, 'merge');
                  setPendingImport(null);
                }}
                className="tap-feedback flex min-h-[44px] w-full flex-col items-start justify-center rounded-xl px-4 py-2.5 text-left"
                style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
              >
                <span className="text-sm font-semibold">Combinar (recomendado)</span>
                <span className="text-[11px] opacity-90">Mantiene tus datos nuevos y suma o actualiza lo del archivo.</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  confirmImportBackup(pendingImport, 'replace');
                  setPendingImport(null);
                }}
                className="tap-feedback flex min-h-[44px] w-full flex-col items-start justify-center rounded-xl border px-4 py-2.5 text-left"
                style={{
                  backgroundColor: 'var(--status-danger-soft)',
                  borderColor: 'var(--status-danger)',
                  color: 'var(--status-danger)',
                }}
              >
                <span className="text-sm font-semibold">Reemplazar todo</span>
                <span className="text-[11px]">Sobrescribe todos los datos actuales por los del respaldo.</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
