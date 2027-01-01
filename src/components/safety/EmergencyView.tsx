import React, {useEffect, useState} from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Cloud,
  CloudOff,
  ExternalLink,
  MessageCircle,
  Phone,
  Printer,
  RotateCcw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {maskSensitive, sanitizePhoneForWhatsApp, validateIMEI} from '../../lib/calculations';
import {DAILY_STREET_CHECKLIST_ITEMS, PRE_TRIP_CHECKLIST_ITEMS} from '../../lib/storage';

const CARRIER_CONTACTS = [
  {name: 'ENACOM (Bloqueo nacional IMEI)', action: '*910', href: 'tel:*910', external: false},
  {name: 'Policía / Emergencias', action: '911', href: 'tel:911', external: false},
  {name: 'Personal', action: '0800-444-0800', href: 'tel:08004440800', external: false},
  {name: 'Movistar', action: '0800-321-0611', href: 'tel:08003210611', external: false},
  {name: 'Claro', action: '0800-123-0611', href: 'tel:08001230611', external: false},
  {name: 'Tuenti (soporte digital)', action: 'Web / App', href: 'https://www.tuenti.com.ar/ayuda', external: true},
];

const REMOTE_LOCK_LINKS = [
  {
    name: 'Encontrar mi dispositivo (Google)',
    href: 'https://www.google.com/android/find/',
  },
  {
    name: 'Buscar mi iPhone (Apple iCloud)',
    href: 'https://www.icloud.com/find',
  },
  {
    name: 'Denuncias CABA (MPF / Fiscalía)',
    href: 'https://mpfciudad.gob.ar/denuncias',
  },
  {
    name: 'Seguridad Provincia (PBA)',
    href: 'https://seguridad.gba.gob.ar/',
  },
];

export const EmergencyView: React.FC = () => {
  const {
    data,
    privacyMode,
    isCloudOwner,
    togglePrivacyMode,
    setActiveSection,
    updateSafety,
    togglePreTripItem,
    toggleDailyStreetItem,
    resetChecklists,
    showToast,
  } = useApp();

  const [safetyForm, setSafetyForm] = useState(data.safety);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setSafetyForm(data.safety);
  }, [data.safety]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSafety({
      ...safetyForm,
      brandModel: safetyForm.brandModel.trim(),
      imei1: safetyForm.imei1.trim(),
      imei2: safetyForm.imei2.trim(),
      phoneNumber: safetyForm.phoneNumber.trim(),
      carrier: safetyForm.carrier.trim(),
      recoveryEmail: safetyForm.recoveryEmail.trim(),
      emergencyContactName: safetyForm.emergencyContactName.trim(),
      emergencyContactPhone: safetyForm.emergencyContactPhone.trim(),
    });
    setEditing(false);
  };

  const imei1Status = validateIMEI(editing ? safetyForm.imei1 : data.safety.imei1);
  const imei2Status = validateIMEI(editing ? safetyForm.imei2 : data.safety.imei2);

  const renderImeiHint = (status: ReturnType<typeof validateIMEI>) => {
    if (status === 'empty') return null;
    if (status === 'valid') {
      return (
        <span className="mt-1 flex items-center gap-1 text-[11px] font-medium" style={{color: 'var(--accent-primary)'}}>
          <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>IMEI válido (15 dígitos / Luhn OK)</span>
        </span>
      );
    }
    return (
      <span className="mt-1 flex items-center gap-1 text-[11px] font-medium" style={{color: 'var(--status-amber)'}}>
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          {status === 'invalid_length'
            ? 'Debe tener exactamente 15 dígitos (*#06#)'
            : 'Revisá los dígitos: el chequeo Luhn no coincide'}
        </span>
      </span>
    );
  };

  const preTripDone = PRE_TRIP_CHECKLIST_ITEMS.filter((i) => data.safety.preTripChecklist[i.id]).length;
  const dailyDone = DAILY_STREET_CHECKLIST_ITEMS.filter((i) => data.dailyStreetChecklist[i.id]).length;

  const emergencyWa = sanitizePhoneForWhatsApp(data.safety.emergencyContactPhone);
  const emergencyWaUrl = emergencyWa
    ? `https://wa.me/${emergencyWa}?text=${encodeURIComponent('Hola, te aviso que estoy en camino / llegando al lugar de la entrevista. Cualquier cosa te escribo.')}`
    : '';

  const reportScript = [
    `Hola, necesito denunciar el robo/extravío de mi línea y bloquear el equipo.`,
    `Titular de la línea: [Tu nombre y DNI]`,
    `Número: ${data.safety.phoneNumber || '[Sin cargar]'} (${data.safety.carrier || 'Operadora'})`,
    `Equipo: ${data.safety.brandModel || '[Marca y modelo]'}`,
    `IMEI 1: ${data.safety.imei1 || '[Sin cargar]'}`,
    data.safety.imei2 ? `IMEI 2: ${data.safety.imei2}` : null,
    `Solicito número de trámite y bloqueo en la lista negativa de ENACOM (*910).`,
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(reportScript);
      showToast('Script de denuncia copiado', 'success');
    } catch {
      showToast('No se pudo copiar automáticamente', 'warning');
    }
  };

  const fullEmergencyCardText = [
    'FICHA DE EMERGENCIA — AMBA Radar & Safety',
    `Equipo: ${data.safety.brandModel || 'Sin cargar'}`,
    `Operadora: ${data.safety.carrier || 'Sin cargar'}`,
    `Tu línea: ${data.safety.phoneNumber || 'Sin cargar'}`,
    `IMEI 1: ${data.safety.imei1 || 'Sin cargar'}`,
    data.safety.imei2 ? `IMEI 2: ${data.safety.imei2}` : null,
    `Correo de recuperación: ${data.safety.recoveryEmail || 'Sin cargar'}`,
    `Contacto de emergencia: ${data.safety.emergencyContactName || 'Sin cargar'} ${data.safety.emergencyContactPhone ? `(${data.safety.emergencyContactPhone})` : ''}`.trim(),
    'Bloqueo nacional ENACOM: *910 | Emergencias: 911',
  ]
    .filter(Boolean)
    .join('\n');

  const sendCardWaUrl = emergencyWa
    ? `https://wa.me/${emergencyWa}?text=${encodeURIComponent(fullEmergencyCardText)}`
    : `https://wa.me/?text=${encodeURIComponent(fullEmergencyCardText)}`;

  const handleCopyFullCard = async () => {
    try {
      await navigator.clipboard.writeText(fullEmergencyCardText);
      showToast('Ficha completa copiada para guardar afuera', 'success');
    } catch {
      showToast('No se pudo copiar automáticamente', 'warning');
    }
  };

  const handleRevealAndCopy = async () => {
    if (privacyMode) togglePrivacyMode();
    await handleCopyScript();
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-app)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  return (
    <div className="space-y-5">
      <div className="print-only border-b pb-3 mb-4" style={{borderColor: '#CFC9BF'}}>
        <h1 className="text-xl font-bold">AMBA Radar &amp; Safety — Ficha de Emergencia</h1>
        <p className="print-muted text-xs mt-1">
          Generada el {new Date().toLocaleDateString('es-AR')} · Guardá esta hoja en casa o con un familiar de confianza. No incluye contraseñas ni tokens.
        </p>
      </div>

      <section
        className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
        style={
          isCloudOwner
            ? {
                backgroundColor: 'var(--accent-primary-soft)',
                borderColor: 'var(--accent-primary)',
              }
            : {
                backgroundColor: 'var(--status-amber-soft)',
                borderColor: 'var(--status-amber)',
              }
        }
      >
        <div className="flex min-w-0 items-start gap-2.5">
          {isCloudOwner ? (
            <Cloud className="mt-0.5 h-4 w-4 shrink-0" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
          ) : (
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0" style={{color: 'var(--status-amber)'}} aria-hidden="true" />
          )}
          <div className="text-xs leading-relaxed" style={{color: 'var(--text-primary)'}}>
            {isCloudOwner ? (
              <p>
                <strong>Copia en la nube activa:</strong> si te roban el celular, podés abrir esta app desde cualquier computadora o teléfono prestado, iniciar sesión y recuperar tu IMEI y contactos.
              </p>
            ) : (
              <p>
                <strong>Solo guardada en este celular:</strong> si te lo roban, vas a perder acceso a esta ficha. Enviásela a un familiar, imprimila o activá la nube en Datos.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyFullCard()}
            className="tap-feedback flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copiar ficha</span>
          </button>
          <a
            href={sendCardWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="tap-feedback flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <MessageCircle className="h-3.5 w-3.5" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
            <span>Enviar por WA</span>
          </a>
          {!isCloudOwner && (
            <button
              type="button"
              onClick={() => setActiveSection('settings')}
              className="tap-feedback flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
              style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
            >
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ir a nube</span>
            </button>
          )}
        </div>
      </section>

      <section className="no-print surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5">
        <div className="min-w-0">
          <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
            Kit post-robo y ficha del equipo
          </h2>
          <p className="mt-0.5 text-xs" style={{color: 'var(--text-secondary)'}}>
            Lo de abajo sirve para recuperar tu línea desde afuera. Nunca guardes contraseñas, PINs ni códigos 2FA acá.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.safety.emergencyContactPhone && (
            <>
              <a
                href={`tel:${data.safety.emergencyContactPhone.replace(/\s+/g, '')}`}
                className="tap-feedback flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Phone className="h-4 w-4" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
                <span>Llamar a {data.safety.emergencyContactName || 'contacto'}</span>
              </a>
              {emergencyWaUrl && (
                <a
                  href={emergencyWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tap-feedback flex min-h-[42px] items-center gap-2 rounded-xl px-3.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-fg)',
                  }}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Avisar por WA</span>
                </a>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="tap-feedback flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Imprimir ficha</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="surface-card print-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
              <h3 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                Datos del teléfono y contacto
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="no-print tap-feedback min-h-[36px] rounded-xl border px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {editing ? 'Cancelar' : 'Editar'}
            </button>
          </div>

          {editing ? (
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sf-model" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Marca y modelo
                  </label>
                  <input
                    id="sf-model"
                    type="text"
                    value={safetyForm.brandModel}
                    onChange={(e) => setSafetyForm((p) => ({...p, brandModel: e.target.value}))}
                    placeholder="Ej: Motorola G54"
                    className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="sf-carrier" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Operadora
                  </label>
                  <input
                    id="sf-carrier"
                    type="text"
                    value={safetyForm.carrier}
                    onChange={(e) => setSafetyForm((p) => ({...p, carrier: e.target.value}))}
                    placeholder="Personal / Movistar / Claro / Tuenti"
                    className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="sf-imei1" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    IMEI 1 (marcá *#06#)
                  </label>
                  <input
                    id="sf-imei1"
                    type="text"
                    inputMode="numeric"
                    value={safetyForm.imei1}
                    onChange={(e) => setSafetyForm((p) => ({...p, imei1: e.target.value}))}
                    placeholder="15 dígitos"
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                  {renderImeiHint(imei1Status)}
                </div>
                <div>
                  <label htmlFor="sf-imei2" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    IMEI 2 (opcional)
                  </label>
                  <input
                    id="sf-imei2"
                    type="text"
                    inputMode="numeric"
                    value={safetyForm.imei2}
                    onChange={(e) => setSafetyForm((p) => ({...p, imei2: e.target.value}))}
                    placeholder="15 dígitos"
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                  {renderImeiHint(imei2Status)}
                </div>
                <div>
                  <label htmlFor="sf-phone" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Tu número
                  </label>
                  <input
                    id="sf-phone"
                    type="tel"
                    value={safetyForm.phoneNumber}
                    onChange={(e) => setSafetyForm((p) => ({...p, phoneNumber: e.target.value}))}
                    placeholder="11 1234-5678"
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="sf-email" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Correo de recuperación
                  </label>
                  <input
                    id="sf-email"
                    type="email"
                    value={safetyForm.recoveryEmail}
                    onChange={(e) => setSafetyForm((p) => ({...p, recoveryEmail: e.target.value}))}
                    placeholder="Solo el correo, sin clave"
                    className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="sf-cname" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Contacto de emergencia
                  </label>
                  <input
                    id="sf-cname"
                    type="text"
                    value={safetyForm.emergencyContactName}
                    onChange={(e) => setSafetyForm((p) => ({...p, emergencyContactName: e.target.value}))}
                    placeholder="Nombre"
                    className="min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="sf-cphone" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Teléfono de emergencia
                  </label>
                  <input
                    id="sf-cphone"
                    type="tel"
                    value={safetyForm.emergencyContactPhone}
                    onChange={(e) => setSafetyForm((p) => ({...p, emergencyContactPhone: e.target.value}))}
                    placeholder="11 9876-5432"
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
              </div>
              <button
                type="submit"
                className="tap-feedback min-h-[44px] w-full rounded-xl text-sm font-semibold"
                style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
              >
                Guardar ficha
              </button>
            </form>
          ) : (
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt className="print-muted text-xs" style={{color: 'var(--text-secondary)'}}>
                  Equipo
                </dt>
                <dd className="mt-0.5 font-semibold" style={{color: 'var(--text-primary)'}}>
                  {data.safety.brandModel || 'Sin cargar'}
                </dd>
              </div>
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt className="print-muted text-xs" style={{color: 'var(--text-secondary)'}}>
                  Operadora y línea
                </dt>
                <dd className="font-mono-num mt-0.5 font-semibold" style={{color: 'var(--text-primary)'}}>
                  {data.safety.carrier ? `${data.safety.carrier} · ` : ''}
                  {maskSensitive(data.safety.phoneNumber, privacyMode)}
                </dd>
              </div>
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt className="print-muted text-xs" style={{color: 'var(--text-secondary)'}}>
                  IMEI 1
                </dt>
                <dd className="font-mono-num mt-0.5 text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
                  {maskSensitive(data.safety.imei1, privacyMode, '•••••••••••••••')}
                </dd>
                {!privacyMode && renderImeiHint(imei1Status)}
              </div>
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt className="print-muted text-xs" style={{color: 'var(--text-secondary)'}}>
                  IMEI 2
                </dt>
                <dd className="font-mono-num mt-0.5 text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
                  {maskSensitive(data.safety.imei2, privacyMode, '•••••••••••••••')}
                </dd>
                {!privacyMode && renderImeiHint(imei2Status)}
              </div>
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt className="print-muted text-xs" style={{color: 'var(--text-secondary)'}}>
                  Correo de recuperación
                </dt>
                <dd className="mt-0.5 truncate text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
                  {maskSensitive(data.safety.recoveryEmail, privacyMode, '••••@••••')}
                </dd>
              </div>
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt className="print-muted text-xs" style={{color: 'var(--text-secondary)'}}>
                  Contacto de emergencia
                </dt>
                <dd className="mt-0.5 text-xs font-semibold" style={{color: 'var(--text-primary)'}}>
                  {data.safety.emergencyContactName || 'Sin cargar'}
                  {data.safety.emergencyContactPhone ? (
                    <span className="font-mono-num block mt-0.5" style={{color: 'var(--text-secondary)'}}>
                      {maskSensitive(data.safety.emergencyContactPhone, privacyMode)}
                    </span>
                  ) : null}
                </dd>
              </div>
            </dl>
          )}
        </section>

        <section className="surface-card print-card rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5" style={{color: 'var(--status-danger)'}} aria-hidden="true" />
              <h3 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                Protocolo ante robo o extravío
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyScript()}
              className="no-print tap-feedback flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <ClipboardCopy className="h-3.5 w-3.5" />
              <span>Copiar</span>
            </button>
          </div>

          <ol className="space-y-1.5 text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
            <li>
              <strong style={{color: 'var(--text-primary)'}}>1.</strong> Desde otro teléfono llamá al <strong className="font-mono-num" style={{color: 'var(--text-primary)'}}>*910</strong> (ENACOM) o a tu operadora para bloquear línea e IMEI.
            </li>
            <li>
              <strong style={{color: 'var(--text-primary)'}}>2.</strong> Bloqueá/borrá el equipo desde Google o Apple y cerrá sesiones de Mercado Pago, bancos y correo.
            </li>
            <li>
              <strong style={{color: 'var(--text-primary)'}}>3.</strong> En <strong style={{color: 'var(--text-primary)'}}>CABA</strong> podés denunciar online en MPF o llamar al 911; en <strong style={{color: 'var(--text-primary)'}}>PBA</strong> en comisaría o 911 y pedí copia del acta.
            </li>
          </ol>

          {privacyMode ? (
            <div
              className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs"
              style={{backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)'}}
            >
              <span style={{color: 'var(--text-secondary)'}}>
                Script oculto por modo privacidad.
              </span>
              <button
                type="button"
                onClick={() => void handleRevealAndCopy()}
                className="tap-feedback min-h-[38px] rounded-xl px-3.5 text-xs font-semibold"
                style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
              >
                Mostrar y copiar script
              </button>
            </div>
          ) : (
            <pre
              className="overflow-x-auto whitespace-pre-wrap rounded-xl border p-3 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-sans)',
              }}
            >
              {reportScript}
            </pre>
          )}

          <div className="no-print grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CARRIER_CONTACTS.map((item) => (
              <a
                key={item.name}
                href={item.href}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
                className="tap-feedback flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 text-xs"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="truncate">{item.name}</span>
                <span className="font-mono-num flex shrink-0 items-center gap-1 font-bold" style={{color: 'var(--accent-primary)'}}>
                  <span>{item.action}</span>
                  {item.external && <ExternalLink className="h-3 w-3" aria-hidden="true" />}
                </span>
              </a>
            ))}
          </div>

          <div className="no-print border-t pt-3" style={{borderColor: 'var(--border-subtle)'}}>
            <p className="mb-2 text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
              Bloqueo remoto y denuncias online
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {REMOTE_LOCK_LINKS.map((link) => (
                <a
                  key={link.name}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tap-feedback flex min-h-[40px] items-center justify-between gap-2 rounded-xl border px-3 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="truncate">{link.name}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="no-print grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                Antes de salir (en el celular)
              </h3>
              <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
                {preTripDone}/{PRE_TRIP_CHECKLIST_ITEMS.length} completados
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetChecklists('preTrip')}
              className="tap-feedback flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium"
              style={{color: 'var(--text-secondary)'}}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reiniciar</span>
            </button>
          </div>

          <div className="space-y-2">
            {PRE_TRIP_CHECKLIST_ITEMS.map((item) => {
              const checked = Boolean(data.safety.preTripChecklist[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => togglePreTripItem(item.id)}
                  className="tap-feedback flex min-h-[52px] w-full items-start gap-3 rounded-xl border p-3 text-left"
                  style={
                    checked
                      ? {backgroundColor: 'var(--accent-primary-soft)', borderColor: 'var(--accent-primary)'}
                      : {backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)'}
                  }
                >
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                    style={
                      checked
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            borderColor: 'var(--accent-primary)',
                            color: 'var(--accent-primary-fg)',
                          }
                        : {backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}
                    }
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span>
                    <span
                      className={`block text-xs font-semibold ${checked ? 'line-through opacity-80' : ''}`}
                      style={{color: 'var(--text-primary)'}}
                    >
                      {item.label}
                    </span>
                    <span className="mt-0.5 block text-[11px]" style={{color: 'var(--text-secondary)'}}>
                      {item.detail}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                Checklist diaria en la calle
              </h3>
              <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
                {dailyDone}/{DAILY_STREET_CHECKLIST_ITEMS.length} hoy · se reinicia sola cada mañana
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetChecklists('dailyStreet')}
              className="tap-feedback flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium"
              style={{color: 'var(--text-secondary)'}}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reiniciar</span>
            </button>
          </div>

          <div className="space-y-2">
            {DAILY_STREET_CHECKLIST_ITEMS.map((item) => {
              const checked = Boolean(data.dailyStreetChecklist[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleDailyStreetItem(item.id)}
                  className="tap-feedback flex min-h-[52px] w-full items-start gap-3 rounded-xl border p-3 text-left"
                  style={
                    checked
                      ? {backgroundColor: 'var(--accent-primary-soft)', borderColor: 'var(--accent-primary)'}
                      : {backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)'}
                  }
                >
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                    style={
                      checked
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            borderColor: 'var(--accent-primary)',
                            color: 'var(--accent-primary-fg)',
                          }
                        : {backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}
                    }
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span>
                    <span
                      className={`block text-xs font-semibold ${checked ? 'line-through opacity-80' : ''}`}
                      style={{color: 'var(--text-primary)'}}
                    >
                      {item.label}
                    </span>
                    <span className="mt-0.5 block text-[11px]" style={{color: 'var(--text-secondary)'}}>
                      {item.detail}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
