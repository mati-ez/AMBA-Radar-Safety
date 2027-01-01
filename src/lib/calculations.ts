import type {ExpenseCategory, ExpenseItem, JobApplication, RentTracker} from '../types';

export interface NetPayBreakdown {
  grossPay: number;
  monthlyCommuteCost: number;
  realNetPay: number;
  commuteSharePercent: number;
  monthlyCommuteHours: number;
  monthlyTotalCommittedHours: number;
  effectiveHourlyRate: number;
}

export function calculateNetPay(
  job: Pick<
    JobApplication,
    'estimatedGrossPay' | 'dailyCommuteCost' | 'workDaysPerMonth' | 'travelTimeMinutes' | 'modality' | 'dailyWorkHours'
  >
): NetPayBreakdown {
  const grossPay = Math.max(0, job.estimatedGrossPay || 0);
  const workDays = job.modality === 'remote' ? 0 : Math.max(0, job.workDaysPerMonth || 0);
  const monthlyWorkDays = Math.max(1, job.workDaysPerMonth || 22);
  const dailyWorkHours = Math.max(1, job.dailyWorkHours || 8);

  const monthlyCommuteCost = Math.max(0, job.dailyCommuteCost || 0) * workDays;
  const realNetPay = grossPay - monthlyCommuteCost;
  const commuteSharePercent = grossPay > 0 ? Math.min(999, Math.round((monthlyCommuteCost / grossPay) * 100)) : 0;
  const monthlyCommuteHours = Number(((Math.max(0, job.travelTimeMinutes || 0) * 2 * workDays) / 60).toFixed(1));
  const monthlyTotalCommittedHours = Number((dailyWorkHours * monthlyWorkDays + monthlyCommuteHours).toFixed(1));
  const effectiveHourlyRate =
    monthlyTotalCommittedHours > 0 ? Math.round(realNetPay / monthlyTotalCommittedHours) : 0;

  return {
    grossPay,
    monthlyCommuteCost,
    realNetPay,
    commuteSharePercent,
    monthlyCommuteHours,
    monthlyTotalCommittedHours,
    effectiveHourlyRate,
  };
}

export function daysSince(isoDate: string): number {
  const timestamp = new Date(isoDate).getTime();
  if (!Number.isFinite(timestamp)) return 0;
  const diffMs = Date.now() - timestamp;
  return Math.max(0, Math.floor(diffMs / 86_400_000));
}

export function countRedFlags(job: JobApplication): number {
  const {commissionOnly, payUpfrontRequired, noExactAddress, impossibleSchedule} = job.redFlags;
  return [commissionOnly, payUpfrontRequired, noExactAddress, impossibleSchedule].filter(Boolean).length;
}

export function classifyRedFlags(job: JobApplication): {critical: string[]; warnings: string[]} {
  const critical: string[] = [];
  const warnings: string[] = [];
  if (job.redFlags.payUpfrontRequired) critical.push('Piden pago previo');
  if (job.redFlags.noExactAddress) critical.push('Sin dirección exacta');
  if (job.redFlags.commissionOnly) warnings.push('Solo comisión');
  if (job.redFlags.impossibleSchedule) warnings.push('Horario inviable');
  return {critical, warnings};
}

export function countAddressChecks(job: JobApplication): {done: number; total: number} {
  if (job.modality === 'remote') return {done: 3, total: 3};
  const {streetVerified, localityVerified, accessVerified} = job.address.checks;
  const done = [streetVerified, localityVerified, accessVerified].filter(Boolean).length;
  return {done, total: 3};
}

export function needsFollowUp(job: JobApplication): boolean {
  if (job.status === 'hired' || job.status === 'discarded' || job.status === 'interview' || job.status === 'trial') {
    return false;
  }
  return daysSince(job.updatedAt) >= 3;
}

export function isInterviewSoon(isoDate?: string, withinHours = 48): boolean {
  if (!isoDate) return false;
  const target = new Date(isoDate).getTime();
  if (!Number.isFinite(target)) return false;
  const diffMs = target - Date.now();
  return diffMs >= -3 * 3_600_000 && diffMs <= withinHours * 3_600_000;
}

export function needsBackupReminder(lastBackupAt: string | null, jobsCount: number): boolean {
  if (jobsCount === 0) return false;
  if (!lastBackupAt) return true;
  return daysSince(lastBackupAt) >= 7;
}

export interface RentProgressSummary {
  totalConfirmedCovered: number;
  totalWithPending: number;
  searchExpenses: number;
  netSavings: number;
  remainingConfirmed: number;
  remainingWithPending: number;
  percentConfirmed: number;
  percentWithPending: number;
  daysUntilDue: number;
  urgency: 'ok' | 'warning' | 'urgent';
  nextDueDateLabel: string;
}

export function calculateRentProgress(rent: RentTracker): RentProgressSummary {
  const goal = Math.max(0, rent.monthlyGoal || 0);
  const confirmed = Math.max(0, rent.confirmedIncome || 0);
  const pending = Math.max(0, rent.pendingIncome || 0);
  const savings = Math.max(0, rent.currentSavings || 0);
  const searchExpenses = Math.max(0, rent.jobSearchExpenses || 0);
  const netSavings = Math.max(0, savings - searchExpenses);

  const totalConfirmedCovered = confirmed + netSavings;
  const totalWithPending = totalConfirmedCovered + pending;
  const remainingConfirmed = Math.max(0, goal - totalConfirmedCovered);
  const remainingWithPending = Math.max(0, goal - totalWithPending);
  const percentConfirmed = goal > 0 ? Math.min(100, Math.round((totalConfirmedCovered / goal) * 100)) : 0;
  const percentWithPending = goal > 0 ? Math.min(100, Math.round((totalWithPending / goal) * 100)) : 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDay = Math.min(31, Math.max(1, rent.dueDateDay || 10));

  const clampDay = (year: number, monthIndex: number, day: number) => {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return new Date(year, monthIndex, Math.min(day, lastDay));
  };

  let dueDate = clampDay(today.getFullYear(), today.getMonth(), dueDay);
  if (dueDate.getTime() < today.getTime()) {
    dueDate = clampDay(today.getFullYear(), today.getMonth() + 1, dueDay);
  }
  const daysUntilDue = Math.round((dueDate.getTime() - today.getTime()) / 86_400_000);

  let urgency: RentProgressSummary['urgency'] = 'ok';
  if (goal > 0 && remainingConfirmed > 0) {
    if (daysUntilDue <= 5) urgency = 'urgent';
    else if (daysUntilDue <= 12) urgency = 'warning';
  }

  const nextDueDateLabel = dueDate.toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'short',
  });

  return {
    totalConfirmedCovered,
    totalWithPending,
    searchExpenses,
    netSavings,
    remainingConfirmed,
    remainingWithPending,
    percentConfirmed,
    percentWithPending,
    daysUntilDue,
    urgency,
    nextDueDateLabel,
  };
}

export interface MonthlyExpenseSummary {
  month: string;
  items: ExpenseItem[];
  totalAmount: number;
  fixedTotal: number;
  variableTotal: number;
  paidTotal: number;
  unpaidTotal: number;
  unpaidCount: number;
  fixedSharePercent: number;
  variableSharePercent: number;
  byCategory: Array<{category: ExpenseCategory; total: number; percent: number; count: number}>;
}

export function summarizeMonthlyExpenses(expenses: ExpenseItem[], month: string): MonthlyExpenseSummary {
  const items = expenses
    .filter((e) => e.month === month)
    .sort((a, b) => {
      if (a.paid !== b.paid) return a.paid ? 1 : -1;
      if (a.type !== b.type) return a.type === 'fixed' ? -1 : 1;
      const dayA = a.dueDay ?? 99;
      const dayB = b.dueDay ?? 99;
      if (dayA !== dayB) return dayA - dayB;
      return b.amount - a.amount;
    });

  let fixedTotal = 0;
  let variableTotal = 0;
  let paidTotal = 0;
  let unpaidTotal = 0;
  let unpaidCount = 0;
  const catTotals = new Map<ExpenseCategory, {total: number; count: number}>();

  for (const item of items) {
    if (item.type === 'fixed') fixedTotal += item.amount;
    else variableTotal += item.amount;

    if (item.paid) paidTotal += item.amount;
    else {
      unpaidTotal += item.amount;
      unpaidCount += 1;
    }

    const prev = catTotals.get(item.category) ?? {total: 0, count: 0};
    catTotals.set(item.category, {total: prev.total + item.amount, count: prev.count + 1});
  }

  const totalAmount = fixedTotal + variableTotal;
  const fixedSharePercent = totalAmount > 0 ? Math.round((fixedTotal / totalAmount) * 100) : 0;
  const variableSharePercent = totalAmount > 0 ? Math.max(0, 100 - fixedSharePercent) : 0;

  const byCategory = Array.from(catTotals.entries())
    .map(([category, info]) => ({
      category,
      total: info.total,
      count: info.count,
      percent: totalAmount > 0 ? Math.round((info.total / totalAmount) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    month,
    items,
    totalAmount,
    fixedTotal,
    variableTotal,
    paidTotal,
    unpaidTotal,
    unpaidCount,
    fixedSharePercent,
    variableSharePercent,
    byCategory,
  };
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  const label = new Date(y, m, 1).toLocaleDateString('es-AR', {month: 'long', year: 'numeric'});
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatARS(amount: number, privacyMode = false, decimals = 0): string {
  if (privacyMode) return '$ •••••';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(decimals > 0 ? amount : Math.round(amount));
  return `${sign}$ ${abs.toLocaleString('es-AR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function maskSensitive(value: string, privacyMode: boolean, placeholder = '••••••••'): string {
  if (!value) return 'Sin cargar';
  return privacyMode ? placeholder : value;
}

export function formatInterviewDate(isoDate?: string): string {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeDays(isoDate: string): string {
  const days = daysSince(isoDate);
  if (days === 0) return 'hoy';
  if (days === 1) return 'hace 1 día';
  return `hace ${days} días`;
}

export function buildGoogleMapsSearchUrl(job: Pick<JobApplication, 'address' | 'zone'>): string {
  const parts = [job.address.streetAndNumber, job.address.localityOrDistrict || job.zone, 'Argentina']
    .map((p) => p.trim())
    .filter(Boolean);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`;
}

export function buildGoogleMapsEmbedUrl(streetAndNumber: string, localityOrDistrict: string): string {
  const query = [streetAndNumber, localityOrDistrict, 'Argentina']
    .map((p) => p.trim())
    .filter(Boolean)
    .join(', ');
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
}

export function sanitizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('549') || digits.startsWith('54')) return digits;
  if (digits.startsWith('0')) return `549${digits.slice(1)}`;
  return `549${digits}`;
}

export function buildWhereAmIGoingMessage(job: JobApplication): string {
  const addr = [job.address.streetAndNumber, job.address.localityOrDistrict || job.zone]
    .filter(Boolean)
    .join(', ');
  const mapsUrl = addr ? buildGoogleMapsSearchUrl(job) : '';
  return [
    `Hola, te aviso a dónde voy:`,
    `Empresa: ${job.company} (${job.role})`,
    addr ? `Dirección: ${addr}` : null,
    job.address.floorOrUnit ? `Acceso/piso: ${job.address.floorOrUnit}` : null,
    job.interviewDate ? `Horario: ${formatInterviewDate(job.interviewDate)}` : null,
    job.address.planBReturn ? `Plan B vuelta: ${job.address.planBReturn}` : null,
    mapsUrl ? `Mapa: ${mapsUrl}` : null,
    `Te aviso cuando llegue y cuando salga.`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Valida un IMEI de 15 dígitos usando el algoritmo de Luhn.
 */
export function validateIMEI(raw: string): 'empty' | 'valid' | 'invalid_length' | 'invalid_checksum' {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 'empty';
  if (digits.length !== 15) return 'invalid_length';
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let digit = Number(digits[i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0 ? 'valid' : 'invalid_checksum';
}

export interface NextDepartureResult {
  nextTime: string;
  minutesAway: number;
  followingTime?: string;
}

/**
 * Calcula la próxima salida únicamente desde los horarios guardados por el usuario (HH:MM).
 * No inventa datos GPS en tiempo real.
 */
export function getNextSavedDeparture(scheduleTimes: string, now = new Date()): NextDepartureResult | null {
  const parsed = scheduleTimes
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter((s) => /^\d{1,2}:\d{2}$/.test(s))
    .map((s) => {
      const [hStr, mStr] = s.split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      if (h < 0 || h > 23 || m < 0 || m > 59) return null;
      return {
        label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
        totalMinutes: h * 60 + m,
      };
    })
    .filter((item): item is {label: string; totalMinutes: number} => item !== null)
    .sort((a, b) => a.totalMinutes - b.totalMinutes);

  if (parsed.length === 0) return null;

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const upcomingIdx = parsed.findIndex((p) => p.totalMinutes >= nowMinutes);

  if (upcomingIdx >= 0) {
    const next = parsed[upcomingIdx];
    const following = parsed[upcomingIdx + 1] ?? parsed[0];
    return {
      nextTime: next.label,
      minutesAway: next.totalMinutes - nowMinutes,
      followingTime: parsed.length > 1 ? following.label : undefined,
    };
  }

  // Todos pasaron hoy -> próximo es el primero de mañana
  const firstTomorrow = parsed[0];
  return {
    nextTime: firstTomorrow.label,
    minutesAway: 24 * 60 - nowMinutes + firstTomorrow.totalMinutes,
    followingTime: parsed.length > 1 ? parsed[1].label : undefined,
  };
}
