import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  createCloudExpense,
  createCloudJob,
  createCloudTransitLine,
  deleteCloudExpense,
  deleteCloudJob,
  deleteCloudTransitLine,
  fetchLegacyUserData,
  saveCloudSettings,
  timestampToIso,
  toggleCloudExpensePaid,
  updateCloudExpense,
  updateCloudJob,
  updateCloudJobCommute,
  updateCloudJobStatus,
  uploadLocalDataToCloud,
} from '../lib/cloudSync';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAuthorizedEmail,
  OperationType,
  OWNER_EMAIL,
  VAULT_ID,
} from '../lib/firebase';
import {
  createSampleAppData,
  DEFAULT_APP_DATA,
  exportAppDataToJson,
  getTodayKey,
  loadAppData,
  loadAppMode,
  loadPrivacyMode,
  loadSenderName,
  loadThemePreference,
  mergeAppData,
  parseImportedJson,
  sanitizeAppData,
  saveAppData,
  saveAppMode,
  savePrivacyMode,
  saveSenderName,
  saveThemePreference,
} from '../lib/storage';
import type {
  AppData,
  AppMode,
  AppSection,
  DeviceSafetyInfo,
  ExpenseItem,
  JobApplication,
  JobStatus,
  RentTracker,
  SavedTransitLine,
  ThemeMode,
} from '../types';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'warning' | 'danger';
}

interface AppContextValue {
  data: AppData;
  theme: ThemeMode;
  appMode: AppMode;
  privacyMode: boolean;
  senderName: string;
  activeSection: AppSection;
  toast: ToastMessage | null;
  authUser: User | null;
  authReady: boolean;
  isCloudOwner: boolean;
  cloudNeedsMigration: boolean;
  cloudSyncing: boolean;
  setActiveSection: (section: AppSection) => void;
  toggleTheme: () => void;
  setAppMode: (mode: AppMode) => void;
  togglePrivacyMode: () => void;
  setSenderName: (name: string) => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  clearToast: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshUser: () => Promise<void>;
  signOutCloud: () => Promise<void>;
  migrateLocalToCloud: () => Promise<void>;
  addJob: (job: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateJob: (id: string, job: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateJobStatus: (id: string, status: JobStatus) => void;
  applyCommuteCostToJob: (id: string, dailyCost: number, workDaysPerMonth: number) => void;
  deleteJob: (id: string) => void;
  duplicateJob: (id: string) => void;
  updateRent: (rent: RentTracker) => void;
  addExpense: (expense: Omit<ExpenseItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateExpense: (id: string, expense: Omit<ExpenseItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  toggleExpensePaid: (id: string) => void;
  deleteExpense: (id: string) => void;
  copyRecurringExpenses: (fromMonth: string, toMonth: string) => void;
  updateSafety: (safety: DeviceSafetyInfo) => void;
  togglePreTripItem: (itemId: string) => void;
  toggleDailyStreetItem: (itemId: string) => void;
  resetChecklists: (target: 'preTrip' | 'dailyStreet') => void;
  addTransitFavorite: (line: Omit<SavedTransitLine, 'id'>) => void;
  deleteTransitFavorite: (id: string) => void;
  updateFareOverride: (presetId: string, price: number) => void;
  resetFareOverrides: () => void;
  exportBackup: () => void;
  previewImportBackup: (jsonText: string) => {data: AppData | null; error: string | null};
  confirmImportBackup: (imported: AppData, strategy: 'merge' | 'replace') => void;
  loadSampleData: () => void;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function generateId(prefix = 'item'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: unknown}).code)
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Cerraste la ventana de Google antes de terminar.';
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana de Google. Permití pop-ups para este sitio.';
    case 'auth/cancelled-popup-request':
      return 'Se canceló el intento anterior de inicio de sesión.';
    case 'auth/operation-not-allowed':
      return 'Email y contraseña todavía no está habilitado en Firebase Console → Authentication → Sign-in method. Podés entrar con Google.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos.';
    case 'auth/email-already-in-use':
      return 'Ese correo ya tiene una clave creada. Cambiá a "Entrar" para iniciar sesión.';
    case 'auth/weak-password':
      return 'Elegí una contraseña de al menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'El formato del correo no es válido.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Esperá un momento y volvé a probar.';
    case 'auth/network-request-failed':
      return 'Sin conexión. Revisá internet para iniciar sesión.';
    default:
      return error instanceof Error ? error.message : 'No se pudo completar el inicio de sesión.';
  }
}

function hasMeaningfulLocalData(current: AppData): boolean {
  return (
    current.jobs.length > 0 ||
    (current.transitFavorites ?? []).length > 0 ||
    (current.expenses ?? []).length > 0 ||
    Boolean(current.safety.imei1.trim()) ||
    Boolean(current.safety.brandModel.trim()) ||
    Boolean(current.safety.emergencyContactPhone.trim()) ||
    current.rent.monthlyGoal > 0
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const AppProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemePreference());
  const [appMode, setAppModeState] = useState<AppMode>(() => loadAppMode());
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => loadPrivacyMode());
  const [senderName, setSenderNameState] = useState<string>(() => loadSenderName());
  const [activeSection, setActiveSection] = useState<AppSection>('radar');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudSyncing, setCloudSyncing] = useState<boolean>(false);
  const [cloudNeedsMigration, setCloudNeedsMigration] = useState<boolean>(false);

  const toastTimerRef = useRef<number | null>(null);
  const senderSyncTimerRef = useRef<number | null>(null);
  const dataRef = useRef<AppData>(data);
  const senderNameRef = useRef<string>(senderName);
  const settingsDocExistsRef = useRef<boolean>(false);
  const cloudJobIdsRef = useRef<Set<string>>(new Set());
  const cloudTransitIdsRef = useRef<Set<string>>(new Set());
  const cloudExpenseIdsRef = useRef<Set<string>>(new Set());
  const cloudStateRef = useRef({
    jobsLoaded: false,
    transitLoaded: false,
    expensesLoaded: false,
    settingsLoaded: false,
    jobsEmpty: true,
    transitEmpty: true,
    expensesEmpty: true,
    settingsEmpty: true,
  });

  dataRef.current = data;
  senderNameRef.current = senderName;

  const isCloudOwner = Boolean(
    authUser && authUser.emailVerified && isAuthorizedEmail(authUser.email)
  );

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({id: Date.now(), text, tone});
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const runCloudTask = useCallback(
    async (task: () => Promise<void>, onErrorText = 'Cambio guardado local (sin sincronizar ahora)') => {
      setCloudSyncing(true);
      try {
        await task();
      } catch (err) {
        console.warn('Cloud sync warning:', err);
        showToast(onErrorText, 'warning');
      } finally {
        setCloudSyncing(false);
      }
    },
    [showToast]
  );

  const persistSettingsCloud = useCallback(
    (nextData: AppData, nextSenderName: string) => {
      void runCloudTask(async () => {
        const existed = settingsDocExistsRef.current;
        await saveCloudSettings(nextData, nextSenderName, existed);
        if (!existed) {
          settingsDocExistsRef.current = true;
          cloudStateRef.current.settingsEmpty = false;
          setCloudNeedsMigration(false);
        }
      });
    },
    [runCloudTask]
  );

  useEffect(() => {
    saveAppData(data);
  }, [data]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#1A1B26' : '#F7F4EF');
    }
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    saveAppMode(appMode);
  }, [appMode]);

  useEffect(() => {
    savePrivacyMode(privacyMode);
  }, [privacyMode]);

  useEffect(() => {
    saveSenderName(senderName);
  }, [senderName]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (senderSyncTimerRef.current) window.clearTimeout(senderSyncTimerRef.current);
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Firestore real-time listeners (shared recovery vault strictly for primary + trusted backup emails)
  useEffect(() => {
    if (!authReady || !authUser || !isCloudOwner) {
      settingsDocExistsRef.current = false;
      cloudJobIdsRef.current = new Set();
      cloudTransitIdsRef.current = new Set();
      cloudExpenseIdsRef.current = new Set();
      cloudStateRef.current = {
        jobsLoaded: false,
        transitLoaded: false,
        expensesLoaded: false,
        settingsLoaded: false,
        jobsEmpty: true,
        transitEmpty: true,
        expensesEmpty: true,
        settingsEmpty: true,
      };
      setCloudNeedsMigration(false);
      return;
    }

    let cancelled = false;
    let legacyChecked = false;
    const isPrimary = OWNER_EMAIL !== '' && (authUser.email ?? '').toLowerCase() === OWNER_EMAIL;

    const recomputeMigration = () => {
      const s = cloudStateRef.current;
      if (!s.jobsLoaded || !s.transitLoaded || !s.expensesLoaded || !s.settingsLoaded) return;
      const cloudEmpty = s.jobsEmpty && s.transitEmpty && s.expensesEmpty && s.settingsEmpty;
      if (cloudEmpty && isPrimary && !legacyChecked) {
        legacyChecked = true;
        void (async () => {
          const legacy = await fetchLegacyUserData(authUser.uid);
          if (cancelled || !legacy) {
            if (!cancelled) setCloudNeedsMigration(hasMeaningfulLocalData(dataRef.current));
            return;
          }
          setCloudSyncing(true);
          try {
            await uploadLocalDataToCloud(legacy.data, legacy.senderName, settingsDocExistsRef.current);
            settingsDocExistsRef.current = true;
            cloudStateRef.current.settingsEmpty = false;
            setCloudNeedsMigration(false);
            showToast('Tus datos anteriores se movieron al vault compartido con tu respaldo', 'success');
          } catch (err) {
            console.warn('Legacy migration upload failed:', err);
            setCloudNeedsMigration(hasMeaningfulLocalData(dataRef.current));
          } finally {
            setCloudSyncing(false);
          }
        })();
        return;
      }
      setCloudNeedsMigration(cloudEmpty && hasMeaningfulLocalData(dataRef.current));
    };

    const jobsQuery = query(
      collection(db, 'vaults', VAULT_ID, 'jobs'),
      where('ownerId', '==', VAULT_ID),
      limit(100)
    );
    const transitQuery = query(
      collection(db, 'vaults', VAULT_ID, 'transitFavorites'),
      where('ownerId', '==', VAULT_ID),
      limit(50)
    );
    const expensesQuery = query(
      collection(db, 'vaults', VAULT_ID, 'expenses'),
      where('ownerId', '==', VAULT_ID),
      limit(200)
    );
    const settingsRef = doc(db, 'vaults', VAULT_ID, 'private', 'settings');

    const unsubJobs = onSnapshot(
      jobsQuery,
      (snapshot) => {
        const now = new Date().toISOString();
        cloudStateRef.current.jobsLoaded = true;
        cloudStateRef.current.jobsEmpty = snapshot.empty;
        cloudJobIdsRef.current = new Set(snapshot.docs.map((d) => d.id));

        if (
          !snapshot.empty ||
          !cloudStateRef.current.settingsEmpty ||
          !cloudStateRef.current.transitEmpty ||
          !cloudStateRef.current.expensesEmpty
        ) {
          const parsedJobs: JobApplication[] = [];
          for (const d of snapshot.docs) {
            const raw = d.data();
            const candidate = {
              ...raw,
              id: d.id,
              createdAt: timestampToIso(raw.createdAt, now),
              updatedAt: timestampToIso(raw.updatedAt, now),
            };
            const sanitized = sanitizeAppData({jobs: [candidate]})?.jobs[0];
            if (sanitized) parsedJobs.push(sanitized);
          }
          parsedJobs.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
          setData((prev) => ({...prev, jobs: parsedJobs}));
        }
        recomputeMigration();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, `vaults/${VAULT_ID}/jobs`);
        } catch (wrapped) {
          console.error(wrapped);
          showToast('No se pudieron sincronizar tus postulaciones', 'danger');
        }
      }
    );

    const unsubTransit = onSnapshot(
      transitQuery,
      (snapshot) => {
        cloudStateRef.current.transitLoaded = true;
        cloudStateRef.current.transitEmpty = snapshot.empty;
        cloudTransitIdsRef.current = new Set(snapshot.docs.map((d) => d.id));

        if (
          !snapshot.empty ||
          !cloudStateRef.current.settingsEmpty ||
          !cloudStateRef.current.jobsEmpty ||
          !cloudStateRef.current.expensesEmpty
        ) {
          const rawLines = snapshot.docs.map((d) => ({...d.data(), id: d.id}));
          const sanitized = sanitizeAppData({transitFavorites: rawLines});
          setData((prev) => ({...prev, transitFavorites: sanitized?.transitFavorites ?? []}));
        }
        recomputeMigration();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, `vaults/${VAULT_ID}/transitFavorites`);
        } catch (wrapped) {
          console.error(wrapped);
          showToast('No se pudieron sincronizar tus líneas guardadas', 'danger');
        }
      }
    );

    const unsubExpenses = onSnapshot(
      expensesQuery,
      (snapshot) => {
        const now = new Date().toISOString();
        cloudStateRef.current.expensesLoaded = true;
        cloudStateRef.current.expensesEmpty = snapshot.empty;
        cloudExpenseIdsRef.current = new Set(snapshot.docs.map((d) => d.id));

        if (
          !snapshot.empty ||
          !cloudStateRef.current.settingsEmpty ||
          !cloudStateRef.current.jobsEmpty ||
          !cloudStateRef.current.transitEmpty
        ) {
          const parsedExpenses: ExpenseItem[] = [];
          for (const d of snapshot.docs) {
            const raw = d.data();
            const candidate = {
              ...raw,
              id: d.id,
              createdAt: timestampToIso(raw.createdAt, now),
              updatedAt: timestampToIso(raw.updatedAt, now),
            };
            const sanitized = sanitizeAppData({expenses: [candidate]})?.expenses?.[0];
            if (sanitized) parsedExpenses.push(sanitized);
          }
          parsedExpenses.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
          setData((prev) => ({...prev, expenses: parsedExpenses}));
        }
        recomputeMigration();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, `vaults/${VAULT_ID}/expenses`);
        } catch (wrapped) {
          console.error(wrapped);
          showToast('No se pudieron sincronizar tus gastos', 'danger');
        }
      }
    );

    const unsubSettings = onSnapshot(
      settingsRef,
      (snapshot) => {
        cloudStateRef.current.settingsLoaded = true;
        cloudStateRef.current.settingsEmpty = !snapshot.exists();
        settingsDocExistsRef.current = snapshot.exists();

        if (snapshot.exists()) {
          const raw = snapshot.data();
          if (isRecord(raw)) {
            const sanitized = sanitizeAppData({
              rent: raw.rent,
              safety: raw.safety,
              lastBackupAt: raw.lastBackupAt,
              dailyStreetChecklist: raw.dailyStreetChecklist,
              dailyStreetChecklistDate: raw.dailyStreetChecklistDate,
              customFareRates: raw.customFareRates,
            });
            if (sanitized) {
              setData((prev) => ({
                ...prev,
                rent: sanitized.rent,
                safety: sanitized.safety,
                lastBackupAt: sanitized.lastBackupAt,
                dailyStreetChecklist: sanitized.dailyStreetChecklist,
                dailyStreetChecklistDate: sanitized.dailyStreetChecklistDate,
                customFareRates: sanitized.customFareRates,
              }));
            }
            if (typeof raw.senderName === 'string') {
              setSenderNameState(raw.senderName);
            }
          }
        }
        recomputeMigration();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, `vaults/${VAULT_ID}/private/settings`);
        } catch (wrapped) {
          console.error(wrapped);
          showToast('No se pudo sincronizar tu configuración privada', 'danger');
        }
      }
    );

    return () => {
      cancelled = true;
      unsubJobs();
      unsubTransit();
      unsubExpenses();
      unsubSettings();
    };
  }, [authReady, authUser, isCloudOwner, showToast]);

  // Auth actions
  const signInWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (isAuthorizedEmail(cred.user.email) && cred.user.emailVerified) {
        showToast('Sesión iniciada en la nube', 'success');
      } else {
        showToast('Revisá el estado de la cuenta en el panel', 'warning');
      }
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }, [showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        if (isAuthorizedEmail(cred.user.email) && cred.user.emailVerified) {
          showToast('Sesión iniciada en la nube', 'success');
        }
      } catch (err) {
        throw new Error(mapFirebaseAuthError(err));
      }
    },
    [showToast]
  );

  const registerWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(cred.user);
        showToast('Cuenta creada. Te enviamos un correo de verificación.', 'success');
      } catch (err) {
        throw new Error(mapFirebaseAuthError(err));
      }
    },
    [showToast]
  );

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      showToast('Enlace de verificación reenviado', 'success');
    } catch (err) {
      showToast(mapFirebaseAuthError(err), 'danger');
    }
  }, [showToast]);

  const refreshUser = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      setAuthUser(auth.currentUser);
      if (auth.currentUser.emailVerified && isAuthorizedEmail(auth.currentUser.email)) {
        showToast('Correo verificado. Sincronización activada.', 'success');
      } else {
        showToast('El correo todavía figura sin verificar', 'warning');
      }
    } catch (err) {
      showToast(mapFirebaseAuthError(err), 'danger');
    }
  }, [showToast]);

  const signOutCloud = useCallback(async () => {
    try {
      await signOut(auth);
      showToast('Sesión cerrada. Tus datos siguen guardados offline en este dispositivo.', 'success');
    } catch (err) {
      showToast(mapFirebaseAuthError(err), 'danger');
    }
  }, [showToast]);

  const migrateLocalToCloud = useCallback(async () => {
    if (!authUser || !isCloudOwner) return;
    setCloudSyncing(true);
    try {
      await uploadLocalDataToCloud(
        dataRef.current,
        senderNameRef.current,
        settingsDocExistsRef.current
      );
      settingsDocExistsRef.current = true;
      cloudStateRef.current.settingsEmpty = false;
      cloudStateRef.current.jobsEmpty = dataRef.current.jobs.length === 0;
      cloudStateRef.current.transitEmpty = (dataRef.current.transitFavorites ?? []).length === 0;
      cloudStateRef.current.expensesEmpty = (dataRef.current.expenses ?? []).length === 0;
      setCloudNeedsMigration(false);
      showToast('Datos locales subidos a tu cuenta privada', 'success');
    } catch (err) {
      console.error(err);
      showToast('No se pudieron subir todos los datos. Revisá tu conexión.', 'danger');
    } finally {
      setCloudSyncing(false);
    }
  }, [authUser, isCloudOwner, showToast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setAppMode = useCallback(
    (mode: AppMode) => {
      setAppModeState(mode);
      showToast(
        mode === 'street'
          ? 'Modo Calle activo: foco en mapa, agenda y seguridad'
          : 'Modo Casa activo: vista completa y análisis',
        'success'
      );
    },
    [showToast]
  );

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      showToast(
        next ? 'Privacidad activada: montos y datos sensibles ocultos' : 'Privacidad desactivada',
        'success'
      );
      return next;
    });
  }, [showToast]);

  const setSenderName = useCallback(
    (name: string) => {
      setSenderNameState(name);
      if (senderSyncTimerRef.current) window.clearTimeout(senderSyncTimerRef.current);
      if (authUser && isCloudOwner && settingsDocExistsRef.current) {
        senderSyncTimerRef.current = window.setTimeout(() => {
          persistSettingsCloud(dataRef.current, name);
        }, 800);
      }
    },
    [authUser, isCloudOwner, persistSettingsCloud]
  );

  const addJob = useCallback(
    (jobInput: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newJob: JobApplication = {
        ...jobInput,
        id: generateId('job'),
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        jobs: [newJob, ...prev.jobs],
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          await createCloudJob(newJob);
          cloudJobIdsRef.current.add(newJob.id);
        });
      }
      showToast('Postulación guardada', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const updateJob = useCallback(
    (id: string, jobInput: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>) => {
      const existing = dataRef.current.jobs.find((j) => j.id === id);
      const now = new Date().toISOString();
      const updatedJob: JobApplication = {
        ...jobInput,
        id,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        jobs: prev.jobs.map((job) => (job.id === id ? updatedJob : job)),
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          if (cloudJobIdsRef.current.has(id)) {
            await updateCloudJob(updatedJob);
          } else {
            await createCloudJob(updatedJob);
            cloudJobIdsRef.current.add(id);
          }
        });
      }
      showToast('Cambios guardados', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const updateJobStatus = useCallback(
    (id: string, status: JobStatus) => {
      const now = new Date().toISOString();
      const existing = dataRef.current.jobs.find((j) => j.id === id);
      setData((prev) => ({
        ...prev,
        jobs: prev.jobs.map((job) => (job.id === id ? {...job, status, updatedAt: now} : job)),
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          if (cloudJobIdsRef.current.has(id)) {
            await updateCloudJobStatus(id, status);
          } else if (existing) {
            await createCloudJob({...existing, status, updatedAt: now});
            cloudJobIdsRef.current.add(id);
          }
        });
      }
      showToast('Estado actualizado', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const applyCommuteCostToJob = useCallback(
    (id: string, dailyCost: number, workDaysPerMonth: number) => {
      const now = new Date().toISOString();
      const safeCost = Math.max(0, dailyCost);
      const safeDays = Math.max(1, Math.min(31, Math.round(workDaysPerMonth)));
      const existing = dataRef.current.jobs.find((j) => j.id === id);
      setData((prev) => ({
        ...prev,
        jobs: prev.jobs.map((job) =>
          job.id === id
            ? {...job, dailyCommuteCost: safeCost, workDaysPerMonth: safeDays, updatedAt: now}
            : job
        ),
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          if (cloudJobIdsRef.current.has(id)) {
            await updateCloudJobCommute(id, safeCost, safeDays);
          } else if (existing) {
            await createCloudJob({
              ...existing,
              dailyCommuteCost: safeCost,
              workDaysPerMonth: safeDays,
              updatedAt: now,
            });
            cloudJobIdsRef.current.add(id);
          }
        });
      }
      showToast('Viático diario aplicado a la postulación', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const deleteJob = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        jobs: prev.jobs.filter((job) => job.id !== id),
      }));
      if (authUser && isCloudOwner && cloudJobIdsRef.current.has(id)) {
        void runCloudTask(async () => {
          await deleteCloudJob(id);
          cloudJobIdsRef.current.delete(id);
        });
      }
      showToast('Postulación eliminada', 'warning');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const duplicateJob = useCallback(
    (id: string) => {
      const target = dataRef.current.jobs.find((j) => j.id === id);
      if (!target) return;
      const now = new Date().toISOString();
      const copy: JobApplication = {
        ...target,
        id: generateId('job'),
        company: `${target.company} (copia)`,
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        jobs: [copy, ...prev.jobs],
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          await createCloudJob(copy);
          cloudJobIdsRef.current.add(copy.id);
        });
      }
      showToast('Postulación duplicada', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const updateRent = useCallback(
    (rent: RentTracker) => {
      const nextData = {...dataRef.current, rent};
      setData(nextData);
      if (authUser && isCloudOwner) {
        persistSettingsCloud(nextData, senderNameRef.current);
      }
      showToast('Presupuesto actualizado', 'success');
    },
    [authUser, isCloudOwner, persistSettingsCloud, showToast]
  );

  const addExpense = useCallback(
    (expenseInput: Omit<ExpenseItem, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newExpense: ExpenseItem = {
        ...expenseInput,
        id: generateId('exp'),
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        expenses: [newExpense, ...(prev.expenses ?? [])],
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          await createCloudExpense(newExpense);
          cloudExpenseIdsRef.current.add(newExpense.id);
        });
      }
      showToast('Gasto registrado', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const updateExpense = useCallback(
    (id: string, expenseInput: Omit<ExpenseItem, 'id' | 'createdAt' | 'updatedAt'>) => {
      const existing = (dataRef.current.expenses ?? []).find((e) => e.id === id);
      const now = new Date().toISOString();
      const updatedExpense: ExpenseItem = {
        ...expenseInput,
        id,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        expenses: (prev.expenses ?? []).map((e) => (e.id === id ? updatedExpense : e)),
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          if (cloudExpenseIdsRef.current.has(id)) {
            await updateCloudExpense(updatedExpense);
          } else {
            await createCloudExpense(updatedExpense);
            cloudExpenseIdsRef.current.add(id);
          }
        });
      }
      showToast('Gasto actualizado', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const toggleExpensePaid = useCallback(
    (id: string) => {
      const existing = (dataRef.current.expenses ?? []).find((e) => e.id === id);
      if (!existing) return;
      const nextPaid = !existing.paid;
      const now = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        expenses: (prev.expenses ?? []).map((e) =>
          e.id === id ? {...e, paid: nextPaid, updatedAt: now} : e
        ),
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          if (cloudExpenseIdsRef.current.has(id)) {
            await toggleCloudExpensePaid(id, nextPaid);
          } else {
            await createCloudExpense({...existing, paid: nextPaid, updatedAt: now});
            cloudExpenseIdsRef.current.add(id);
          }
        });
      }
      showToast(nextPaid ? 'Marcado como pagado' : 'Marcado como pendiente', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        expenses: (prev.expenses ?? []).filter((e) => e.id !== id),
      }));
      if (authUser && isCloudOwner && cloudExpenseIdsRef.current.has(id)) {
        void runCloudTask(async () => {
          await deleteCloudExpense(id);
          cloudExpenseIdsRef.current.delete(id);
        });
      }
      showToast('Gasto eliminado', 'warning');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const copyRecurringExpenses = useCallback(
    (fromMonth: string, toMonth: string) => {
      const all = dataRef.current.expenses ?? [];
      const existingKeys = new Set(
        all
          .filter((e) => e.month === toMonth)
          .map((e) => `${e.title.trim().toLowerCase()}|${e.category}`)
      );
      const candidates = all.filter(
        (e) =>
          e.month === fromMonth &&
          (e.recurring || e.type === 'fixed') &&
          !existingKeys.has(`${e.title.trim().toLowerCase()}|${e.category}`)
      );
      if (candidates.length === 0) {
        showToast('No hay gastos fijos pendientes para traer del mes anterior', 'warning');
        return;
      }
      const now = new Date().toISOString();
      const copies: ExpenseItem[] = candidates.map((e) => ({
        ...e,
        id: generateId('exp'),
        month: toMonth,
        paid: false,
        createdAt: now,
        updatedAt: now,
      }));
      setData((prev) => ({
        ...prev,
        expenses: [...copies, ...(prev.expenses ?? [])],
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          for (const copy of copies) {
            await createCloudExpense(copy);
            cloudExpenseIdsRef.current.add(copy.id);
          }
        });
      }
      showToast(
        copies.length === 1
          ? 'Se trajo 1 gasto fijo pendiente'
          : `Se trajeron ${copies.length} gastos fijos pendientes`,
        'success'
      );
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const updateSafety = useCallback(
    (safety: DeviceSafetyInfo) => {
      const nextData = {...dataRef.current, safety};
      setData(nextData);
      if (authUser && isCloudOwner) {
        persistSettingsCloud(nextData, senderNameRef.current);
      }
      showToast('Ficha de seguridad guardada', 'success');
    },
    [authUser, isCloudOwner, persistSettingsCloud, showToast]
  );

  const togglePreTripItem = useCallback(
    (itemId: string) => {
      const prev = dataRef.current;
      const nextData: AppData = {
        ...prev,
        safety: {
          ...prev.safety,
          preTripChecklist: {
            ...prev.safety.preTripChecklist,
            [itemId]: !prev.safety.preTripChecklist[itemId],
          },
        },
      };
      setData(nextData);
      if (authUser && isCloudOwner) {
        persistSettingsCloud(nextData, senderNameRef.current);
      }
    },
    [authUser, isCloudOwner, persistSettingsCloud]
  );

  const toggleDailyStreetItem = useCallback(
    (itemId: string) => {
      const prev = dataRef.current;
      const nextData: AppData = {
        ...prev,
        dailyStreetChecklistDate: getTodayKey(),
        dailyStreetChecklist: {
          ...prev.dailyStreetChecklist,
          [itemId]: !prev.dailyStreetChecklist[itemId],
        },
      };
      setData(nextData);
      if (authUser && isCloudOwner) {
        persistSettingsCloud(nextData, senderNameRef.current);
      }
    },
    [authUser, isCloudOwner, persistSettingsCloud]
  );

  const resetChecklists = useCallback(
    (target: 'preTrip' | 'dailyStreet') => {
      const prev = dataRef.current;
      const nextData: AppData =
        target === 'preTrip'
          ? {...prev, safety: {...prev.safety, preTripChecklist: {}}}
          : {...prev, dailyStreetChecklist: {}, dailyStreetChecklistDate: getTodayKey()};
      setData(nextData);
      if (authUser && isCloudOwner) {
        persistSettingsCloud(nextData, senderNameRef.current);
      }
      showToast('Checklist reiniciada', 'success');
    },
    [authUser, isCloudOwner, persistSettingsCloud, showToast]
  );

  const addTransitFavorite = useCallback(
    (lineInput: Omit<SavedTransitLine, 'id'>) => {
      const next: SavedTransitLine = {
        ...lineInput,
        id: generateId('line'),
      };
      setData((prev) => ({
        ...prev,
        transitFavorites: [next, ...(prev.transitFavorites ?? [])],
      }));
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          await createCloudTransitLine(next);
          cloudTransitIdsRef.current.add(next.id);
        });
      }
      showToast('Línea guardada para uso offline', 'success');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const deleteTransitFavorite = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        transitFavorites: (prev.transitFavorites ?? []).filter((l) => l.id !== id),
      }));
      if (authUser && isCloudOwner && cloudTransitIdsRef.current.has(id)) {
        void runCloudTask(async () => {
          await deleteCloudTransitLine(id);
          cloudTransitIdsRef.current.delete(id);
        });
      }
      showToast('Línea eliminada', 'warning');
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const updateFareOverride = useCallback(
    (presetId: string, price: number) => {
      const prev = dataRef.current;
      const nextData: AppData = {
        ...prev,
        customFareRates: {
          ...(prev.customFareRates ?? {}),
          [presetId]: Math.max(0, price),
        },
      };
      setData(nextData);
      if (authUser && isCloudOwner) {
        persistSettingsCloud(nextData, senderNameRef.current);
      }
    },
    [authUser, isCloudOwner, persistSettingsCloud]
  );

  const resetFareOverrides = useCallback(() => {
    const nextData: AppData = {...dataRef.current, customFareRates: {}};
    setData(nextData);
    if (authUser && isCloudOwner) {
      persistSettingsCloud(nextData, senderNameRef.current);
    }
    showToast('Tarifas restauradas a valores de referencia', 'success');
  }, [authUser, isCloudOwner, persistSettingsCloud, showToast]);

  const exportBackup = useCallback(() => {
    const updated = exportAppDataToJson(dataRef.current);
    setData(updated);
    if (authUser && isCloudOwner) {
      persistSettingsCloud(updated, senderNameRef.current);
    }
    showToast('Respaldo JSON descargado', 'success');
  }, [authUser, isCloudOwner, persistSettingsCloud, showToast]);

  const previewImportBackup = useCallback((jsonText: string) => {
    return parseImportedJson(jsonText);
  }, []);

  const confirmImportBackup = useCallback(
    (imported: AppData, strategy: 'merge' | 'replace') => {
      const prev = dataRef.current;
      const next = strategy === 'merge' ? mergeAppData(prev, imported) : imported;
      setData(next);
      if (authUser && isCloudOwner) {
        void runCloudTask(async () => {
          if (strategy === 'replace') {
            const nextJobIds = new Set(next.jobs.map((j) => j.id));
            for (const oldId of Array.from(cloudJobIdsRef.current)) {
              if (!nextJobIds.has(oldId)) await deleteCloudJob(oldId);
            }
            const nextLineIds = new Set((next.transitFavorites ?? []).map((l) => l.id));
            for (const oldLineId of Array.from(cloudTransitIdsRef.current)) {
              if (!nextLineIds.has(oldLineId)) await deleteCloudTransitLine(oldLineId);
            }
            const nextExpenseIds = new Set((next.expenses ?? []).map((e) => e.id));
            for (const oldExpId of Array.from(cloudExpenseIdsRef.current)) {
              if (!nextExpenseIds.has(oldExpId)) await deleteCloudExpense(oldExpId);
            }
          }
          await saveCloudSettings(next, senderNameRef.current, settingsDocExistsRef.current);
          settingsDocExistsRef.current = true;
          for (const job of next.jobs) {
            if (cloudJobIdsRef.current.has(job.id)) {
              await updateCloudJob(job);
            } else {
              await createCloudJob(job);
              cloudJobIdsRef.current.add(job.id);
            }
          }
          for (const line of next.transitFavorites ?? []) {
            if (!cloudTransitIdsRef.current.has(line.id)) {
              await createCloudTransitLine(line);
              cloudTransitIdsRef.current.add(line.id);
            }
          }
          for (const exp of next.expenses ?? []) {
            if (cloudExpenseIdsRef.current.has(exp.id)) {
              await updateCloudExpense(exp);
            } else {
              await createCloudExpense(exp);
              cloudExpenseIdsRef.current.add(exp.id);
            }
          }
          setCloudNeedsMigration(false);
        });
      }
      showToast(
        strategy === 'merge'
          ? `Datos combinados (${next.jobs.length} postulaciones, ${(next.expenses ?? []).length} gastos)`
          : `Respaldo reemplazado (${next.jobs.length} postulaciones, ${(next.expenses ?? []).length} gastos)`,
        'success'
      );
    },
    [authUser, isCloudOwner, runCloudTask, showToast]
  );

  const loadSampleData = useCallback(() => {
    const sample = createSampleAppData();
    setData(sample);
    if (authUser && isCloudOwner) {
      void runCloudTask(async () => {
        await uploadLocalDataToCloud(sample, senderNameRef.current, settingsDocExistsRef.current);
        settingsDocExistsRef.current = true;
        setCloudNeedsMigration(false);
      });
    }
    showToast('Ejemplos de AMBA cargados para probar la app', 'success');
  }, [authUser, isCloudOwner, runCloudTask, showToast]);

  const resetAllData = useCallback(() => {
    const prevJobs = Array.from(cloudJobIdsRef.current);
    const prevLines = Array.from(cloudTransitIdsRef.current);
    const prevExpenses = Array.from(cloudExpenseIdsRef.current);
    setData(DEFAULT_APP_DATA);
    if (authUser && isCloudOwner) {
      void runCloudTask(async () => {
        for (const jobId of prevJobs) {
          await deleteCloudJob(jobId);
        }
        for (const lineId of prevLines) {
          await deleteCloudTransitLine(lineId);
        }
        for (const expId of prevExpenses) {
          await deleteCloudExpense(expId);
        }
        await saveCloudSettings(DEFAULT_APP_DATA, senderNameRef.current, settingsDocExistsRef.current);
        cloudJobIdsRef.current = new Set();
        cloudTransitIdsRef.current = new Set();
        cloudExpenseIdsRef.current = new Set();
        setCloudNeedsMigration(false);
      });
      showToast('Datos locales y de la nube borrados', 'warning');
    } else {
      showToast('Todos los datos locales fueron borrados', 'warning');
    }
  }, [authUser, isCloudOwner, runCloudTask, showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      theme,
      appMode,
      privacyMode,
      senderName,
      activeSection,
      toast,
      authUser,
      authReady,
      isCloudOwner,
      cloudNeedsMigration,
      cloudSyncing,
      setActiveSection,
      toggleTheme,
      setAppMode,
      togglePrivacyMode,
      setSenderName,
      showToast,
      clearToast,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resendVerification,
      refreshUser,
      signOutCloud,
      migrateLocalToCloud,
      addJob,
      updateJob,
      updateJobStatus,
      applyCommuteCostToJob,
      deleteJob,
      duplicateJob,
      updateRent,
      addExpense,
      updateExpense,
      toggleExpensePaid,
      deleteExpense,
      copyRecurringExpenses,
      updateSafety,
      togglePreTripItem,
      toggleDailyStreetItem,
      resetChecklists,
      addTransitFavorite,
      deleteTransitFavorite,
      updateFareOverride,
      resetFareOverrides,
      exportBackup,
      previewImportBackup,
      confirmImportBackup,
      loadSampleData,
      resetAllData,
    }),
    [
      data,
      theme,
      appMode,
      privacyMode,
      senderName,
      activeSection,
      toast,
      authUser,
      authReady,
      isCloudOwner,
      cloudNeedsMigration,
      cloudSyncing,
      toggleTheme,
      setAppMode,
      togglePrivacyMode,
      setSenderName,
      showToast,
      clearToast,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resendVerification,
      refreshUser,
      signOutCloud,
      migrateLocalToCloud,
      addJob,
      updateJob,
      updateJobStatus,
      applyCommuteCostToJob,
      deleteJob,
      duplicateJob,
      updateRent,
      addExpense,
      updateExpense,
      toggleExpensePaid,
      deleteExpense,
      copyRecurringExpenses,
      updateSafety,
      togglePreTripItem,
      toggleDailyStreetItem,
      resetChecklists,
      addTransitFavorite,
      deleteTransitFavorite,
      updateFareOverride,
      resetFareOverrides,
      exportBackup,
      previewImportBackup,
      confirmImportBackup,
      loadSampleData,
      resetAllData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe utilizarse dentro de AppProvider');
  return ctx;
}
