import type {
  AppData,
  AppMode,
  ExpenseCategory,
  ExpenseItem,
  JobApplication,
  SavedTransitLine,
  ThemeMode,
  TransitMode,
} from '../types';

export const STORAGE_KEYS = {
  DATA: 'amba-radar-data-v1',
  THEME: 'amba-radar-theme',
  MODE: 'amba-radar-mode',
  PRIVACY: 'amba-radar-privacy',
  SENDER_NAME: 'amba-radar-sender-name',
} as const;

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayKey().slice(0, 7);
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  const d = new Date(y, m + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const PRE_TRIP_CHECKLIST_ITEMS: Array<{id: string; label: string; detail: string}> = [
  {
    id: 'battery_powerbank',
    label: 'Batería +80% o cargador portátil',
    detail: 'Evita quedarte incomunicado si la vuelta se extiende.',
  },
  {
    id: 'sube_balance',
    label: 'SUBE con saldo ida y vuelta',
    detail: 'Contemplá un extra por si necesitás un colectivo alternativo.',
  },
  {
    id: 'offline_address',
    label: 'Dirección y Plan B anotados offline',
    detail: 'Revisá entre calles, timbre y corredor de regreso sin datos.',
  },
  {
    id: 'share_location',
    label: 'Avisar a contacto de confianza',
    detail: 'Enviá dirección, empresa y hora estimada de salida.',
  },
  {
    id: 'cv_backup',
    label: 'CV impreso y DNI físico (si piden)',
    detail: 'Llevalo en mochila o carpeta interna, no en la mano.',
  },
  {
    id: 'account_lock',
    label: 'Bloqueo por PIN/huella activo',
    detail: 'Verificá que no haya sesiones bancarias abiertas sin clave.',
  },
];

export const DAILY_STREET_CHECKLIST_ITEMS: Array<{id: string; label: string; detail: string}> = [
  {
    id: 'keep_phone_hidden',
    label: 'Guardar el celular al cruzar avenidas o bajar',
    detail: 'Chequeá la esquina adentro de un local o estación iluminada.',
  },
  {
    id: 'check_surroundings',
    label: 'Confirmar acceso y altura antes de tocar timbre',
    detail: 'Verificá que coincida con la fachada y el nombre del lugar.',
  },
  {
    id: 'no_upfront_cash',
    label: 'Recordar: nunca pagar ni dejar el DNI retenido',
    detail: 'Ningún trabajo legítimo cobra uniformes, cursos o aptos por adelantado.',
  },
  {
    id: 'return_checkin',
    label: 'Avisar al salir rumbo a casa o parada',
    detail: 'Un mensaje corto a tu contacto de confianza confirma que estás bien.',
  },
];

export const DEFAULT_APP_DATA: AppData = {
  jobs: [],
  rent: {
    monthlyGoal: 0,
    confirmedIncome: 0,
    pendingIncome: 0,
    currentSavings: 0,
    jobSearchExpenses: 0,
    dueDateDay: 10,
  },
  safety: {
    brandModel: '',
    imei1: '',
    imei2: '',
    phoneNumber: '',
    carrier: '',
    recoveryEmail: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    preTripChecklist: {},
  },
  lastBackupAt: null,
  dailyStreetChecklist: {},
  dailyStreetChecklistDate: getTodayKey(),
  transitFavorites: [],
  customFareRates: {},
  expenses: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeBooleanMap(value: unknown): Record<string, boolean> {
  if (!isRecord(value)) return {};
  const result: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'boolean') result[k] = v;
  }
  return result;
}

function sanitizeNumberMap(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) result[k] = v;
  }
  return result;
}

function sanitizeTransitLine(raw: unknown): SavedTransitLine | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.line !== 'string') return null;
  const validModes: TransitMode[] = ['bus', 'train', 'subte'];
  const mode = validModes.includes(raw.mode as TransitMode) ? (raw.mode as TransitMode) : 'bus';
  return {
    id: raw.id,
    mode,
    line: raw.line,
    branch: typeof raw.branch === 'string' ? raw.branch : '',
    stopOrStation: typeof raw.stopOrStation === 'string' ? raw.stopOrStation : '',
    fare: typeof raw.fare === 'number' && Number.isFinite(raw.fare) ? Math.max(0, raw.fare) : 0,
    frequencyMinutes:
      typeof raw.frequencyMinutes === 'number' && Number.isFinite(raw.frequencyMinutes)
        ? Math.max(1, Math.min(180, Math.round(raw.frequencyMinutes)))
        : 10,
    scheduleTimes: typeof raw.scheduleTimes === 'string' ? raw.scheduleTimes : '',
    lastService: typeof raw.lastService === 'string' ? raw.lastService : undefined,
    notes: typeof raw.notes === 'string' ? raw.notes : undefined,
  };
}

const VALID_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'housing',
  'utilities',
  'food',
  'transport',
  'health',
  'subscriptions',
  'leisure',
  'shopping',
  'debt',
  'other',
];

function sanitizeExpense(raw: unknown): ExpenseItem | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.title !== 'string') return null;
  const title = raw.title.trim().slice(0, 120);
  if (!title) return null;
  const now = new Date().toISOString();
  const type = raw.type === 'fixed' ? 'fixed' : 'variable';
  const category = VALID_EXPENSE_CATEGORIES.includes(raw.category as ExpenseCategory)
    ? (raw.category as ExpenseCategory)
    : 'other';
  const month =
    typeof raw.month === 'string' && /^\d{4}-\d{2}$/.test(raw.month)
      ? raw.month
      : getCurrentMonthKey();
  const dueDay =
    typeof raw.dueDay === 'number' && Number.isFinite(raw.dueDay)
      ? Math.min(31, Math.max(1, Math.round(raw.dueDay)))
      : undefined;

  return {
    id: raw.id,
    title,
    amount:
      typeof raw.amount === 'number' && Number.isFinite(raw.amount)
        ? Math.min(100_000_000, Math.max(0, raw.amount))
        : 0,
    type,
    category,
    month,
    dueDay,
    paid: Boolean(raw.paid),
    recurring: typeof raw.recurring === 'boolean' ? raw.recurring : false,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim().slice(0, 500) : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  };
}

function sanitizeJob(raw: unknown): JobApplication | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.company !== 'string' || typeof raw.role !== 'string') {
    return null;
  }
  const address = isRecord(raw.address) ? raw.address : {};
  const checks = isRecord(address.checks) ? address.checks : {};
  const redFlags = isRecord(raw.redFlags) ? raw.redFlags : {};
  const track = raw.track === 'it_career' ? 'it_career' : 'quick_cash';
  const validStatuses = ['sent', 'hand_delivered', 'seen', 'interview', 'trial', 'hired', 'discarded'] as const;
  const status = validStatuses.includes(raw.status as (typeof validStatuses)[number])
    ? (raw.status as JobApplication['status'])
    : 'sent';
  const validModalities = ['onsite', 'hybrid', 'remote'] as const;
  const modality = validModalities.includes(raw.modality as (typeof validModalities)[number])
    ? (raw.modality as JobApplication['modality'])
    : 'onsite';
  const now = new Date().toISOString();

  return {
    id: raw.id,
    track,
    company: raw.company,
    role: raw.role,
    zone: typeof raw.zone === 'string' ? raw.zone : '',
    modality,
    status,
    receivedBy: typeof raw.receivedBy === 'string' ? raw.receivedBy : undefined,
    contactName: typeof raw.contactName === 'string' ? raw.contactName : undefined,
    contactPhone: typeof raw.contactPhone === 'string' ? raw.contactPhone : undefined,
    contactEmail: typeof raw.contactEmail === 'string' ? raw.contactEmail : undefined,
    estimatedGrossPay: typeof raw.estimatedGrossPay === 'number' && Number.isFinite(raw.estimatedGrossPay) ? Math.max(0, raw.estimatedGrossPay) : 0,
    dailyCommuteCost: typeof raw.dailyCommuteCost === 'number' && Number.isFinite(raw.dailyCommuteCost) ? Math.max(0, raw.dailyCommuteCost) : 0,
    workDaysPerMonth: typeof raw.workDaysPerMonth === 'number' && Number.isFinite(raw.workDaysPerMonth) && raw.workDaysPerMonth > 0 ? Math.min(31, Math.round(raw.workDaysPerMonth)) : 22,
    dailyWorkHours:
      typeof raw.dailyWorkHours === 'number' && Number.isFinite(raw.dailyWorkHours) && raw.dailyWorkHours > 0
        ? Math.min(18, Math.max(1, raw.dailyWorkHours))
        : 8,
    travelTimeMinutes: typeof raw.travelTimeMinutes === 'number' && Number.isFinite(raw.travelTimeMinutes) ? Math.max(0, Math.round(raw.travelTimeMinutes)) : 0,
    transfersCount: typeof raw.transfersCount === 'number' && Number.isFinite(raw.transfersCount) ? Math.max(0, Math.round(raw.transfersCount)) : 0,
    interviewDate: typeof raw.interviewDate === 'string' && raw.interviewDate.trim() ? raw.interviewDate : undefined,
    address: {
      streetAndNumber: typeof address.streetAndNumber === 'string' ? address.streetAndNumber : '',
      localityOrDistrict: typeof address.localityOrDistrict === 'string' ? address.localityOrDistrict : '',
      floorOrUnit: typeof address.floorOrUnit === 'string' ? address.floorOrUnit : '',
      offlineReference: typeof address.offlineReference === 'string' ? address.offlineReference : '',
      planBReturn: typeof address.planBReturn === 'string' ? address.planBReturn : '',
      checks: {
        streetVerified: Boolean(checks.streetVerified),
        localityVerified: Boolean(checks.localityVerified),
        accessVerified: Boolean(checks.accessVerified),
      },
    },
    redFlags: {
      commissionOnly: Boolean(redFlags.commissionOnly),
      payUpfrontRequired: Boolean(redFlags.payUpfrontRequired),
      noExactAddress: Boolean(redFlags.noExactAddress),
      impossibleSchedule: Boolean(redFlags.impossibleSchedule),
    },
    quickTags: Array.isArray(raw.quickTags)
      ? raw.quickTags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 12)
      : [],
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  };
}

export function sanitizeAppData(raw: unknown): AppData | null {
  if (!isRecord(raw)) return null;
  const jobs = Array.isArray(raw.jobs)
    ? raw.jobs.map(sanitizeJob).filter((j): j is JobApplication => j !== null)
    : [];
  const rentRaw = isRecord(raw.rent) ? raw.rent : {};
  const safetyRaw = isRecord(raw.safety) ? raw.safety : {};
  const today = getTodayKey();
  const savedDate = typeof raw.dailyStreetChecklistDate === 'string' ? raw.dailyStreetChecklistDate : today;
  const isNewDay = savedDate !== today;

  return {
    jobs,
    rent: {
      monthlyGoal: typeof rentRaw.monthlyGoal === 'number' && Number.isFinite(rentRaw.monthlyGoal) ? Math.max(0, rentRaw.monthlyGoal) : 0,
      confirmedIncome: typeof rentRaw.confirmedIncome === 'number' && Number.isFinite(rentRaw.confirmedIncome) ? Math.max(0, rentRaw.confirmedIncome) : 0,
      pendingIncome: typeof rentRaw.pendingIncome === 'number' && Number.isFinite(rentRaw.pendingIncome) ? Math.max(0, rentRaw.pendingIncome) : 0,
      currentSavings: typeof rentRaw.currentSavings === 'number' && Number.isFinite(rentRaw.currentSavings) ? Math.max(0, rentRaw.currentSavings) : 0,
      jobSearchExpenses: typeof rentRaw.jobSearchExpenses === 'number' && Number.isFinite(rentRaw.jobSearchExpenses) ? Math.max(0, rentRaw.jobSearchExpenses) : 0,
      dueDateDay: typeof rentRaw.dueDateDay === 'number' && Number.isFinite(rentRaw.dueDateDay) ? Math.min(31, Math.max(1, Math.round(rentRaw.dueDateDay))) : 10,
    },
    safety: {
      brandModel: typeof safetyRaw.brandModel === 'string' ? safetyRaw.brandModel : '',
      imei1: typeof safetyRaw.imei1 === 'string' ? safetyRaw.imei1 : '',
      imei2: typeof safetyRaw.imei2 === 'string' ? safetyRaw.imei2 : '',
      phoneNumber: typeof safetyRaw.phoneNumber === 'string' ? safetyRaw.phoneNumber : '',
      carrier: typeof safetyRaw.carrier === 'string' ? safetyRaw.carrier : '',
      recoveryEmail: typeof safetyRaw.recoveryEmail === 'string' ? safetyRaw.recoveryEmail : '',
      emergencyContactName: typeof safetyRaw.emergencyContactName === 'string' ? safetyRaw.emergencyContactName : '',
      emergencyContactPhone: typeof safetyRaw.emergencyContactPhone === 'string' ? safetyRaw.emergencyContactPhone : '',
      preTripChecklist: sanitizeBooleanMap(safetyRaw.preTripChecklist),
    },
    lastBackupAt: typeof raw.lastBackupAt === 'string' ? raw.lastBackupAt : null,
    dailyStreetChecklist: isNewDay ? {} : sanitizeBooleanMap(raw.dailyStreetChecklist),
    dailyStreetChecklistDate: today,
    transitFavorites: Array.isArray(raw.transitFavorites)
      ? raw.transitFavorites.map(sanitizeTransitLine).filter((l): l is SavedTransitLine => l !== null)
      : [],
    customFareRates: sanitizeNumberMap(raw.customFareRates),
    expenses: Array.isArray(raw.expenses)
      ? raw.expenses.map(sanitizeExpense).filter((item): item is ExpenseItem => item !== null)
      : [],
  };
}

export function mergeAppData(current: AppData, incoming: AppData): AppData {
  const jobMap = new Map<string, JobApplication>();
  for (const job of current.jobs) jobMap.set(job.id, job);
  for (const job of incoming.jobs) {
    const existing = jobMap.get(job.id);
    if (!existing || new Date(job.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
      jobMap.set(job.id, job);
    }
  }

  const lineMap = new Map<string, SavedTransitLine>();
  for (const line of current.transitFavorites ?? []) lineMap.set(line.id, line);
  for (const line of incoming.transitFavorites ?? []) lineMap.set(line.id, line);

  const expenseMap = new Map<string, ExpenseItem>();
  for (const exp of current.expenses ?? []) expenseMap.set(exp.id, exp);
  for (const exp of incoming.expenses ?? []) {
    const existing = expenseMap.get(exp.id);
    if (!existing || new Date(exp.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
      expenseMap.set(exp.id, exp);
    }
  }

  return {
    ...current,
    jobs: Array.from(jobMap.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    ),
    rent:
      current.rent.monthlyGoal > 0
        ? current.rent
        : incoming.rent,
    safety: {
      brandModel: current.safety.brandModel || incoming.safety.brandModel,
      imei1: current.safety.imei1 || incoming.safety.imei1,
      imei2: current.safety.imei2 || incoming.safety.imei2,
      phoneNumber: current.safety.phoneNumber || incoming.safety.phoneNumber,
      carrier: current.safety.carrier || incoming.safety.carrier,
      recoveryEmail: current.safety.recoveryEmail || incoming.safety.recoveryEmail,
      emergencyContactName: current.safety.emergencyContactName || incoming.safety.emergencyContactName,
      emergencyContactPhone: current.safety.emergencyContactPhone || incoming.safety.emergencyContactPhone,
      preTripChecklist: {...incoming.safety.preTripChecklist, ...current.safety.preTripChecklist},
    },
    transitFavorites: Array.from(lineMap.values()),
    customFareRates: {...(incoming.customFareRates ?? {}), ...(current.customFareRates ?? {})},
    expenses: Array.from(expenseMap.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    ),
    lastBackupAt: incoming.lastBackupAt ?? current.lastBackupAt,
  };
}

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DATA);
    if (!raw) return DEFAULT_APP_DATA;
    const parsed: unknown = JSON.parse(raw);
    return sanitizeAppData(parsed) ?? DEFAULT_APP_DATA;
  } catch {
    return DEFAULT_APP_DATA;
  }
}

export function saveAppData(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.DATA, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadThemePreference(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function saveThemePreference(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch {
    // ignore storage errors
  }
}

export function loadAppMode(): AppMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.MODE);
    if (saved === 'street' || saved === 'home') return saved;
  } catch {
    // ignore storage errors
  }
  return 'home';
}

export function saveAppMode(mode: AppMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.MODE, mode);
  } catch {
    // ignore storage errors
  }
}

export function loadPrivacyMode(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.PRIVACY) === 'true';
  } catch {
    return false;
  }
}

export function savePrivacyMode(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PRIVACY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

export function loadSenderName(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.SENDER_NAME) ?? '';
  } catch {
    return '';
  }
}

export function saveSenderName(name: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SENDER_NAME, name);
  } catch {
    // ignore storage errors
  }
}

export function exportAppDataToJson(data: AppData): AppData {
  const backupTimestamp = new Date().toISOString();
  const payload: AppData = {
    ...data,
    lastBackupAt: backupTimestamp,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const datePart = backupTimestamp.slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `amba-radar-backup-${datePart}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return payload;
}

export function parseImportedJson(content: string): {data: AppData | null; error: string | null} {
  try {
    const parsed: unknown = JSON.parse(content);
    const sanitized = sanitizeAppData(parsed);
    if (!sanitized) {
      return {data: null, error: 'El archivo no tiene el formato esperado de AMBA Radar.'};
    }
    return {data: sanitized, error: null};
  } catch {
    return {data: null, error: 'No se pudo leer el JSON. Verificá que el archivo no esté dañado.'};
  }
}

export function createSampleAppData(): AppData {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const daysAhead = (days: number, hour: number) => {
    const d = new Date(Date.now() + days * 86_400_000);
    d.setHours(hour, 30, 0, 0);
    return d.toISOString();
  };

  return {
    jobs: [
      {
        id: 'sample-1',
        track: 'quick_cash',
        company: 'Café Tostado & Pan',
        role: 'Encargado de mostrador / Cajero',
        zone: 'Palermo, CABA',
        modality: 'onsite',
        status: 'hand_delivered',
        receivedBy: 'Mariana (turno mañana)',
        contactName: 'Mariana',
        contactPhone: '1155550142',
        estimatedGrossPay: 680000,
        dailyCommuteCost: 2005.6,
        workDaysPerMonth: 24,
        dailyWorkHours: 7,
        travelTimeMinutes: 45,
        transfersCount: 1,
        address: {
          streetAndNumber: 'Av. Santa Fe 4210',
          localityOrDistrict: 'Palermo, CABA',
          floorOrUnit: 'Local a la calle, entre Malabia y Acevedo',
          offlineReference: 'Subte D Plaza Italia a 3 cuadras hacia el sur',
          planBReturn: 'Colectivos 152, 68 y 39 por Av. Santa Fe hasta 22:30',
          checks: {
            streetVerified: true,
            localityVerified: true,
            accessVerified: true,
          },
        },
        redFlags: {
          commissionOnly: false,
          payUpfrontRequired: false,
          noExactAddress: false,
          impossibleSchedule: false,
        },
        quickTags: ['En blanco', 'Franco fijo', 'Turno tarde'],
        notes: 'Pidieron pasar a charlar con el dueño si no llaman antes del viernes. Turno tarde 14 a 21 hs.',
        createdAt: daysAgo(5),
        updatedAt: daysAgo(5),
      },
      {
        id: 'sample-2',
        track: 'it_career',
        company: 'NubeSur Sistemas',
        role: 'Frontend React Junior',
        zone: 'Retiro, CABA',
        modality: 'hybrid',
        status: 'interview',
        contactName: 'Lucía Gómez',
        contactEmail: 'talento@nubesur.example',
        estimatedGrossPay: 1180000,
        dailyCommuteCost: 2662.8,
        workDaysPerMonth: 12,
        dailyWorkHours: 8,
        travelTimeMinutes: 55,
        transfersCount: 1,
        interviewDate: daysAhead(1, 10),
        address: {
          streetAndNumber: 'Av. Leandro N. Alem 1050',
          localityOrDistrict: 'Retiro, CABA',
          floorOrUnit: 'Piso 7, recepción pedir por Lucía Gómez',
          offlineReference: 'A 4 cuadras de estación Retiro (Subte C / tren Mitre)',
          planBReturn: 'Tren Sarmiento desde Once o colectivo 132 en Alem',
          checks: {
            streetVerified: true,
            localityVerified: true,
            accessVerified: false,
          },
        },
        redFlags: {
          commissionOnly: false,
          payUpfrontRequired: false,
          noExactAddress: false,
          impossibleSchedule: false,
        },
        quickTags: ['En blanco', 'Cerca del tren'],
        notes: 'Entrevista técnica con enfoque en TypeScript y accesibilidad. Llevar proyecto armado.',
        createdAt: daysAgo(8),
        updatedAt: daysAgo(2),
      },
      {
        id: 'sample-3',
        track: 'quick_cash',
        company: 'Comercial Oeste Express',
        role: 'Asesor comercial en calle',
        zone: 'Morón, GBA Oeste',
        modality: 'onsite',
        status: 'seen',
        estimatedGrossPay: 540000,
        dailyCommuteCost: 1485.62,
        workDaysPerMonth: 22,
        dailyWorkHours: 8,
        travelTimeMinutes: 30,
        transfersCount: 0,
        address: {
          streetAndNumber: 'Belgrano 240',
          localityOrDistrict: 'Morón, GBA Oeste',
          floorOrUnit: 'Sin especificar timbre ni oficina',
          offlineReference: 'A 2 cuadras de la estación Morón (Sarmiento)',
          planBReturn: 'Av. Rivadavia, paradas iluminadas frente a la plaza',
          checks: {
            streetVerified: true,
            localityVerified: true,
            accessVerified: false,
          },
        },
        redFlags: {
          commissionOnly: true,
          payUpfrontRequired: false,
          noExactAddress: true,
          impossibleSchedule: false,
        },
        quickTags: ['Pedir respuesta escrita'],
        notes: 'Preguntar por escrito si hay básico garantizado antes de ir a una segunda reunión.',
        createdAt: daysAgo(6),
        updatedAt: daysAgo(4),
      },
    ],
    rent: {
      monthlyGoal: 520000,
      confirmedIncome: 195000,
      pendingIncome: 120000,
      currentSavings: 140000,
      jobSearchExpenses: 18500,
      dueDateDay: 10,
    },
    safety: {
      brandModel: '',
      imei1: '',
      imei2: '',
      phoneNumber: '',
      carrier: '',
      recoveryEmail: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      preTripChecklist: {
        battery_powerbank: true,
        sube_balance: true,
      },
    },
    lastBackupAt: null,
    dailyStreetChecklist: {},
    dailyStreetChecklistDate: getTodayKey(),
    transitFavorites: [
      {
        id: 'fav-sarmiento',
        mode: 'train',
        line: 'Sarmiento',
        branch: 'Morón → Once',
        stopOrStation: 'Estación Morón',
        fare: 640,
        frequencyMinutes: 10,
        scheduleTimes: '06:00, 06:12, 06:24, 06:36, 06:48, 07:00, 07:12, 07:24, 07:36, 07:48, 08:00',
        lastService: '23:10',
        notes: '2.ª sección con SUBE registrada. Plan B: colectivo 166 o 136 por Rivadavia.',
      },
      {
        id: 'fav-132',
        mode: 'bus',
        line: '132',
        branch: 'Flores → Retiro',
        stopOrStation: 'Av. Rivadavia y Pueyrredón',
        fare: 1002.8,
        frequencyMinutes: 7,
        scheduleTimes: '',
        lastService: '00:15',
        notes: 'Chequear ramal "Retiro" (el otro termina en Cementerio).',
      },
    ],
    customFareRates: {},
    expenses: [
      {
        id: 'exp-alquiler',
        title: 'Alquiler + expensas',
        amount: 340000,
        type: 'fixed',
        category: 'housing',
        month: getCurrentMonthKey(),
        dueDay: 10,
        paid: false,
        recurring: true,
        notes: 'Transferencia al propietario antes del 10.',
        createdAt: daysAgo(3),
        updatedAt: daysAgo(3),
      },
      {
        id: 'exp-luz',
        title: 'Luz (Edenor / Edesur)',
        amount: 28500,
        type: 'fixed',
        category: 'utilities',
        month: getCurrentMonthKey(),
        dueDay: 15,
        paid: false,
        recurring: true,
        createdAt: daysAgo(3),
        updatedAt: daysAgo(3),
      },
      {
        id: 'exp-internet',
        title: 'Internet fibra',
        amount: 31000,
        type: 'fixed',
        category: 'utilities',
        month: getCurrentMonthKey(),
        dueDay: 12,
        paid: true,
        recurring: true,
        createdAt: daysAgo(4),
        updatedAt: daysAgo(2),
      },
      {
        id: 'exp-super',
        title: 'Compra supermercado',
        amount: 64000,
        type: 'fixed',
        category: 'food',
        month: getCurrentMonthKey(),
        paid: true,
        recurring: false,
        notes: 'Alimentos básicos para la semana.',
        createdAt: daysAgo(2),
        updatedAt: daysAgo(2),
      },
      {
        id: 'exp-delivery',
        title: 'Delivery / salida con amigos',
        amount: 18500,
        type: 'variable',
        category: 'leisure',
        month: getCurrentMonthKey(),
        paid: true,
        recurring: false,
        createdAt: daysAgo(1),
        updatedAt: daysAgo(1),
      },
      {
        id: 'exp-streaming',
        title: 'Spotify / streaming',
        amount: 9200,
        type: 'variable',
        category: 'subscriptions',
        month: getCurrentMonthKey(),
        dueDay: 22,
        paid: false,
        recurring: true,
        createdAt: daysAgo(2),
        updatedAt: daysAgo(2),
      },
    ],
  };
}
