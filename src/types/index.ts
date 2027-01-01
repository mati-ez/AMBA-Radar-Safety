export type JobTrack = 'quick_cash' | 'it_career';
export type JobStatus = 'sent' | 'hand_delivered' | 'seen' | 'interview' | 'trial' | 'hired' | 'discarded';
export type AppMode = 'street' | 'home';
export type ThemeMode = 'light' | 'dark';

export interface AddressInfo {
  streetAndNumber: string;
  localityOrDistrict: string;     // Ej: "Retiro, CABA" o "Morón, GBA Oeste"
  floorOrUnit: string;            // Piso, oficina, timbre, entre calles
  offlineReference: string;       // Ej: "Estación Once a 4 cuadras por Pueyrredón"
  planBReturn: string;            // Ej: "Av. Rivadavia, colectivo hasta 21:30"
  checks: {
    streetVerified: boolean;
    localityVerified: boolean;
    accessVerified: boolean;
  };
}

export interface RedFlags {
  commissionOnly: boolean;
  payUpfrontRequired: boolean;
  noExactAddress: boolean;
  impossibleSchedule: boolean;
}

export interface JobApplication {
  id: string;
  track: JobTrack;
  company: string;
  role: string;
  zone: string;
  modality: 'onsite' | 'hybrid' | 'remote';
  status: JobStatus;
  receivedBy?: string;            // Para CV entregado en mano
  contactName?: string;           // Persona de contacto (RRHH / encargado)
  contactPhone?: string;          // Teléfono / WhatsApp de contacto
  contactEmail?: string;          // Email de contacto
  estimatedGrossPay: number;
  dailyCommuteCost: number;       // Ida y vuelta diario
  workDaysPerMonth: number;       // Default: 22
  dailyWorkHours?: number;        // Default: 8 (para valor hora real)
  travelTimeMinutes: number;
  transfersCount: number;
  interviewDate?: string;         // ISO string
  address: AddressInfo;
  redFlags: RedFlags;
  quickTags: string[];            // Ej: ["En blanco", "Franco fijo"]
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RentTracker {
  monthlyGoal: number;            // Alquiler + gastos fijos
  confirmedIncome: number;        // Ingreso ya cobrado / seguro antes del vencimiento
  pendingIncome?: number;         // Ingreso por cobrar (confirmado pero aún no acreditado)
  currentSavings: number;
  jobSearchExpenses?: number;     // Gastos del mes en entrevistas / fotocopias / SUBE
  dueDateDay: number;             // Día del mes (1-31)
}

export interface DeviceSafetyInfo {
  brandModel: string;
  imei1: string;
  imei2: string;
  phoneNumber: string;
  carrier: string;
  recoveryEmail: string;          // NUNCA almacenar contraseñas ni tokens
  emergencyContactName: string;
  emergencyContactPhone: string;
  preTripChecklist: Record<string, boolean>;
}

export type TransitMode = 'bus' | 'train' | 'subte';

export interface SavedTransitLine {
  id: string;
  mode: TransitMode;
  line: string;                   // Ej: "132", "Sarmiento", "Subte D"
  branch: string;                 // Ej: "Flores - Retiro" o "Once - Moreno"
  stopOrStation: string;          // Ej: "Estación Morón" o "Av. Rivadavia 4500"
  fare: number;                   // Precio referencia en ARS (1 tramo)
  frequencyMinutes: number;       // Frecuencia típica (ej. 10 min)
  scheduleTimes: string;          // Horarios guardados HH:MM separados por coma (opcional)
  lastService?: string;           // Ej: "23:10"
  notes?: string;
}

export type ExpenseType = 'fixed' | 'variable';

export type ExpenseCategory =
  | 'housing'
  | 'utilities'
  | 'food'
  | 'transport'
  | 'health'
  | 'subscriptions'
  | 'leisure'
  | 'shopping'
  | 'debt'
  | 'other';

export interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  type: ExpenseType;
  category: ExpenseCategory;
  month: string;                  // YYYY-MM
  dueDay?: number;                // 1-31 (opcional, ideal para fijos/servicios)
  paid: boolean;
  recurring?: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppData {
  jobs: JobApplication[];
  rent: RentTracker;
  safety: DeviceSafetyInfo;
  lastBackupAt: string | null;
  dailyStreetChecklist: Record<string, boolean>;
  dailyStreetChecklistDate?: string; // YYYY-MM-DD para reinicio automático diario
  transitFavorites?: SavedTransitLine[];
  customFareRates?: Record<string, number>;
  expenses?: ExpenseItem[];
}

export type AppSection = 'radar' | 'transit' | 'budget' | 'safety' | 'settings';

export const STATUS_LABELS: Record<JobStatus, string> = {
  sent: 'Enviada',
  hand_delivered: 'CV en mano',
  seen: 'Vista',
  interview: 'Entrevista',
  trial: 'A prueba',
  hired: 'Contratado',
  discarded: 'Descartada',
};

export const TRACK_LABELS: Record<JobTrack, string> = {
  quick_cash: 'Ingreso rápido',
  it_career: 'Carrera IT',
};

export const MODALITY_LABELS: Record<JobApplication['modality'], string> = {
  onsite: 'Presencial',
  hybrid: 'Híbrido',
  remote: 'Remoto',
};

export const TRANSIT_MODE_LABELS: Record<TransitMode, string> = {
  bus: 'Colectivo',
  train: 'Tren',
  subte: 'Subte',
};

export const EXPENSE_TYPE_LABELS: Record<ExpenseType, string> = {
  fixed: 'Fijo',
  variable: 'Variable / gusto',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  housing: 'Alquiler / Expensas',
  utilities: 'Servicios (luz, gas, internet)',
  food: 'Supermercado / Comida',
  transport: 'Transporte / SUBE',
  health: 'Salud / Farmacia',
  subscriptions: 'Suscripciones / Apps',
  leisure: 'Salidas / Delivery / Café',
  shopping: 'Compras / Ropa / Gustos',
  debt: 'Tarjeta / Cuotas / Deudas',
  other: 'Otros',
};
