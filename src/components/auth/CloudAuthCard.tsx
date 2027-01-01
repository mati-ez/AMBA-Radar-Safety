import React, {useState} from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudCheck,
  LogOut,
  MailCheck,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {BACKUP_EMAIL, HAS_AUTH_CONFIG, isAuthorizedEmail} from '../../lib/firebase';

export const CloudAuthCard: React.FC = () => {
  const {
    authUser,
    authReady,
    isCloudOwner,
    cloudNeedsMigration,
    cloudSyncing,
    data,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerification,
    refreshUser,
    signOutCloud,
    migrateLocalToCloud,
  } = useApp();

  const [mode, setMode] = useState<'google' | 'email'>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegister, setIsRegister] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleGoogle = async () => {
    setAuthError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      if (isRegister) await registerWithEmail(email.trim(), password);
      else await signInWithEmail(email.trim(), password);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con correo.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-app)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  if (!authReady) {
    return (
      <section className="surface-card rounded-2xl p-5 text-xs" style={{color: 'var(--text-secondary)'}}>
        Comprobando estado de tu sesión en la nube...
      </section>
    );
  }

  // Signed in as verified single owner
  if (authUser && isCloudOwner) {
    return (
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)'}}
            >
              <CloudCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                Sincronización en la nube activa
              </h2>
              <p className="mt-0.5 text-xs" style={{color: 'var(--text-secondary)'}}>
                Conectado como <strong style={{color: 'var(--text-primary)'}}>{authUser.email}</strong> (
                {BACKUP_EMAIL && (authUser.email ?? '').toLowerCase() === BACKUP_EMAIL
                  ? 'cuenta de respaldo'
                  : 'cuenta titular'}) · compartido solo entre las cuentas autorizadas.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOutCloud()}
            className="tap-feedback flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        </div>

        <p className="text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
          Si te roban el celular, tanto tu <strong style={{color: 'var(--text-primary)'}}>cuenta titular</strong> como tu <strong style={{color: 'var(--text-primary)'}}>cuenta de respaldo</strong> autorizadas pueden iniciar sesión desde cualquier compu o teléfono y recuperar tu IMEI, contactos, líneas, gastos y postulaciones.
          {cloudSyncing ? ' Sincronizando cambios...' : ''}
        </p>

        {cloudNeedsMigration && (data.jobs.length > 0 || (data.transitFavorites ?? []).length > 0 || data.safety.imei1) && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5"
            style={{backgroundColor: 'var(--accent-primary-soft)', borderColor: 'var(--accent-primary)'}}
          >
            <p className="text-xs font-medium" style={{color: 'var(--text-primary)'}}>
              Tu cuenta en la nube está vacía y tenés datos guardados en este dispositivo.
            </p>
            <button
              type="button"
              onClick={() => void migrateLocalToCloud()}
              disabled={cloudSyncing}
              className="tap-feedback flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-60"
              style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              <span>Subir datos locales</span>
            </button>
          </div>
        )}
      </section>
    );
  }

  // Signed in, wrong account
  if (authUser && !isAuthorizedEmail(authUser.email)) {
    return (
      <section
        className="surface-card rounded-2xl border p-5 space-y-3"
        style={{borderColor: 'var(--status-danger)'}}
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{color: 'var(--status-danger)'}} aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold" style={{color: 'var(--status-danger)'}}>
              Cuenta no autorizada
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
              Iniciaste sesión como <strong>{authUser.email}</strong>, pero la base privada está restringida exclusivamente a tu cuenta titular y tu cuenta de respaldo autorizadas. Cerrá sesión para entrar con una cuenta habilitada.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void signOutCloud()}
          className="tap-feedback flex min-h-[42px] items-center gap-2 rounded-xl border px-4 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Cerrar sesión</span>
        </button>
      </section>
    );
  }

  // Signed in as owner, waiting for email verification (Email/Password flow)
  if (authUser && !authUser.emailVerified) {
    return (
      <section
        className="surface-card rounded-2xl border p-5 space-y-3"
        style={{borderColor: 'var(--status-amber)'}}
      >
        <div className="flex items-start gap-2.5">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0" style={{color: 'var(--status-amber)'}} aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
              Verificá tu correo electrónico
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
              Por seguridad, Firestore solo habilita lectura y escritura cuando <strong>{authUser.email}</strong> está verificado. Revisá tu bandeja de entrada y tocá el enlace.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void refreshUser()}
            className="tap-feedback flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ya lo verifiqué</span>
          </button>
          <button
            type="button"
            onClick={() => void resendVerification()}
            className="tap-feedback min-h-[42px] rounded-xl border px-4 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            Reenviar enlace
          </button>
          <button
            type="button"
            onClick={() => void signOutCloud()}
            className="tap-feedback min-h-[42px] rounded-xl px-3 text-xs font-semibold"
            style={{color: 'var(--text-secondary)'}}
          >
            Salir
          </button>
        </div>
      </section>
    );
  }

  // Signed out view
  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          style={{backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)'}}
        >
          <Cloud className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
            Acceso en la nube (titular y respaldo)
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
            Iniciá sesión para sincronizar tus postulaciones, gastos, viajes y ficha de emergencia entre tu celular y cualquier computadora. Solo tu cuenta titular y tu cuenta de respaldo autorizadas tienen permiso en las reglas de seguridad.
          </p>
        </div>
      </div>

      {!HAS_AUTH_CONFIG && (
        <div
          className="flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--status-amber-soft, rgba(245, 158, 11, 0.12))',
            borderColor: 'var(--status-amber)',
            color: 'var(--text-primary)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{color: 'var(--status-amber)'}} aria-hidden="true" />
          <span>
            Faltan configurar <code className="font-mono text-[11px]">VITE_OWNER_EMAIL</code> y <code className="font-mono text-[11px]">VITE_BACKUP_EMAIL</code> en tus variables de entorno (Secrets o <code className="font-mono text-[11px]">.env.local</code>) para habilitar el inicio de sesión en la nube. El modo local sigue funcionando normal.
          </span>
        </div>
      )}

      <div className="flex w-fit rounded-xl p-1" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
        <button
          type="button"
          onClick={() => {
            setMode('google');
            setAuthError(null);
          }}
          className="tap-feedback min-h-[36px] rounded-lg px-3.5 text-xs font-semibold"
          style={
            mode === 'google'
              ? {backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)', boxShadow: 'var(--shadow-soft)'}
              : {color: 'var(--text-secondary)'}
          }
        >
          Google (listo)
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('email');
            setAuthError(null);
          }}
          className="tap-feedback min-h-[36px] rounded-lg px-3.5 text-xs font-semibold"
          style={
            mode === 'email'
              ? {backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)', boxShadow: 'var(--shadow-soft)'}
              : {color: 'var(--text-secondary)'}
          }
        >
          Email y clave
        </button>
      </div>

      {authError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs leading-relaxed"
          style={{backgroundColor: 'var(--status-danger-soft)', color: 'var(--status-danger)'}}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{authError}</span>
        </div>
      )}

      {mode === 'google' ? (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogle()}
            className="tap-feedback flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60 sm:w-auto"
            style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
          >
            <Cloud className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
          </button>
          <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
            Tip de seguridad: si tu cuenta Google usa 2FA en el teléfono, guardá los códigos de respaldo impresos en casa por si algún día perdés el celular.
          </p>
        </div>
      ) : (
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3 max-w-md">
          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
              Correo
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
              style={inputStyle}
            />
          </div>
          <div>
            <label htmlFor="auth-password" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
              Contraseña
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
              style={inputStyle}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="tap-feedback min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
              style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
            >
              {submitting ? 'Procesando...' : isRegister ? 'Crear clave' : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegister((v) => !v);
                setAuthError(null);
              }}
              className="text-xs font-semibold"
              style={{color: 'var(--accent-primary)'}}
            >
              {isRegister ? 'Ya tengo contraseña' : 'Primera vez con clave'}
            </button>
          </div>
          <p className="text-[11px] leading-relaxed" style={{color: 'var(--text-secondary)'}}>
            Para usar Email y contraseña, primero activá el proveedor <strong>Correo electrónico / contraseña</strong> en la consola de Firebase → Authentication → Sign-in method.
          </p>
        </form>
      )}
    </section>
  );
};
