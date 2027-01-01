import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {AppData, ExpenseItem, JobApplication, JobStatus, SavedTransitLine} from '../types';
import {db, handleFirestoreError, OperationType, VAULT_ID} from './firebase';
import {getTodayKey, sanitizeAppData} from './storage';

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function clip(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function clampNum(value: number | undefined, min: number, max: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function safeDocId(id: string, prefix: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return ID_REGEX.test(cleaned) ? cleaned : `${prefix}-${Date.now()}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function buildJobPayload(job: JobApplication, includeCreatedAt: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: VAULT_ID,
    track: job.track === 'it_career' ? 'it_career' : 'quick_cash',
    company: clip(job.company, 160) || 'Sin nombre',
    role: clip(job.role, 160) || 'Puesto',
    zone: clip(job.zone, 120),
    modality: job.modality,
    status: job.status,
    estimatedGrossPay: clampNum(job.estimatedGrossPay, 0, 100_000_000, 0),
    dailyCommuteCost: clampNum(job.dailyCommuteCost, 0, 500_000, 0),
    workDaysPerMonth: Math.round(clampNum(job.workDaysPerMonth, 1, 31, 22)),
    dailyWorkHours: clampNum(job.dailyWorkHours, 1, 18, 8),
    travelTimeMinutes: Math.round(clampNum(job.travelTimeMinutes, 0, 600, 0)),
    transfersCount: Math.round(clampNum(job.transfersCount, 0, 20, 0)),
    address: {
      streetAndNumber: clip(job.address.streetAndNumber, 200),
      localityOrDistrict: clip(job.address.localityOrDistrict, 140),
      floorOrUnit: clip(job.address.floorOrUnit, 160),
      offlineReference: clip(job.address.offlineReference, 260),
      planBReturn: clip(job.address.planBReturn, 260),
      checks: {
        streetVerified: Boolean(job.address.checks.streetVerified),
        localityVerified: Boolean(job.address.checks.localityVerified),
        accessVerified: Boolean(job.address.checks.accessVerified),
      },
    },
    redFlags: {
      commissionOnly: Boolean(job.redFlags.commissionOnly),
      payUpfrontRequired: Boolean(job.redFlags.payUpfrontRequired),
      noExactAddress: Boolean(job.redFlags.noExactAddress),
      impossibleSchedule: Boolean(job.redFlags.impossibleSchedule),
    },
    quickTags: job.quickTags
      .map((t) => clip(t, 60))
      .filter((t) => t.length > 0)
      .slice(0, 12),
    notes: clip(job.notes, 2000),
    updatedAt: serverTimestamp(),
  };

  if (job.receivedBy?.trim()) payload.receivedBy = clip(job.receivedBy, 120);
  if (job.contactName?.trim()) payload.contactName = clip(job.contactName, 120);
  if (job.contactPhone?.trim()) payload.contactPhone = clip(job.contactPhone, 40);
  if (job.contactEmail?.trim()) payload.contactEmail = clip(job.contactEmail, 160);
  if (job.interviewDate?.trim()) payload.interviewDate = clip(job.interviewDate, 40);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();

  return payload;
}

function buildTransitPayload(line: SavedTransitLine, includeCreatedAt: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: VAULT_ID,
    mode: line.mode,
    line: clip(line.line, 60) || 'Línea',
    branch: clip(line.branch, 120),
    stopOrStation: clip(line.stopOrStation, 140),
    fare: clampNum(line.fare, 0, 100_000, 0),
    frequencyMinutes: Math.round(clampNum(line.frequencyMinutes, 1, 180, 10)),
    scheduleTimes: clip(line.scheduleTimes, 600),
    updatedAt: serverTimestamp(),
  };

  if (line.lastService?.trim()) payload.lastService = clip(line.lastService, 20);
  if (line.notes?.trim()) payload.notes = clip(line.notes, 500);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();

  return payload;
}

function buildExpensePayload(expense: ExpenseItem, includeCreatedAt: boolean): Record<string, unknown> {
  const safeMonth = /^\d{4}-\d{2}$/.test(expense.month) ? expense.month : getTodayKey().slice(0, 7);
  const payload: Record<string, unknown> = {
    ownerId: VAULT_ID,
    title: clip(expense.title, 120) || 'Gasto',
    amount: clampNum(expense.amount, 0, 100_000_000, 0),
    type: expense.type === 'fixed' ? 'fixed' : 'variable',
    category: expense.category,
    month: safeMonth,
    paid: Boolean(expense.paid),
    recurring: Boolean(expense.recurring),
    updatedAt: serverTimestamp(),
  };

  if (typeof expense.dueDay === 'number' && Number.isFinite(expense.dueDay)) {
    payload.dueDay = Math.round(clampNum(expense.dueDay, 1, 31, 10));
  }
  if (expense.notes?.trim()) {
    payload.notes = clip(expense.notes, 500);
  }
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }

  return payload;
}

function sanitizeBoolRecord(obj: Record<string, boolean>, maxEntries = 20): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(obj).slice(0, maxEntries)) {
    out[k.slice(0, 60)] = Boolean(v);
  }
  return out;
}

function sanitizeFareRecord(obj: Record<string, number> | undefined, maxEntries = 40): Record<string, number> {
  const out: Record<string, number> = {};
  if (!obj) return out;
  for (const [k, v] of Object.entries(obj).slice(0, maxEntries)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k.slice(0, 60)] = v;
    }
  }
  return out;
}

function buildSettingsPayload(
  data: AppData,
  senderName: string,
  includeCreatedAt: boolean
): Record<string, unknown> {
  const rawDate = data.dailyStreetChecklistDate ?? getTodayKey();
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayKey();

  const payload: Record<string, unknown> = {
    ownerId: VAULT_ID,
    rent: {
      monthlyGoal: clampNum(data.rent.monthlyGoal, 0, 100_000_000, 0),
      confirmedIncome: clampNum(data.rent.confirmedIncome, 0, 100_000_000, 0),
      pendingIncome: clampNum(data.rent.pendingIncome, 0, 100_000_000, 0),
      currentSavings: clampNum(data.rent.currentSavings, 0, 100_000_000, 0),
      jobSearchExpenses: clampNum(data.rent.jobSearchExpenses, 0, 100_000_000, 0),
      dueDateDay: Math.round(clampNum(data.rent.dueDateDay, 1, 31, 10)),
    },
    safety: {
      brandModel: clip(data.safety.brandModel, 120),
      imei1: clip(data.safety.imei1, 30),
      imei2: clip(data.safety.imei2, 30),
      phoneNumber: clip(data.safety.phoneNumber, 40),
      carrier: clip(data.safety.carrier, 60),
      recoveryEmail: clip(data.safety.recoveryEmail, 160),
      emergencyContactName: clip(data.safety.emergencyContactName, 100),
      emergencyContactPhone: clip(data.safety.emergencyContactPhone, 40),
      preTripChecklist: sanitizeBoolRecord(data.safety.preTripChecklist, 20),
    },
    dailyStreetChecklist: sanitizeBoolRecord(data.dailyStreetChecklist, 20),
    dailyStreetChecklistDate: safeDate,
    customFareRates: sanitizeFareRecord(data.customFareRates, 40),
    senderName: clip(senderName, 100),
    updatedAt: serverTimestamp(),
  };

  if (data.lastBackupAt?.trim()) {
    payload.lastBackupAt = clip(data.lastBackupAt, 40);
  }
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

export function timestampToIso(value: unknown, fallback: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.trim()) return value;
  return fallback;
}

export async function createCloudJob(job: JobApplication): Promise<void> {
  const id = safeDocId(job.id, 'job');
  const path = `vaults/${VAULT_ID}/jobs/${id}`;
  try {
    await setDoc(doc(db, 'vaults', VAULT_ID, 'jobs', id), buildJobPayload(job, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudJob(job: JobApplication): Promise<void> {
  const id = safeDocId(job.id, 'job');
  const path = `vaults/${VAULT_ID}/jobs/${id}`;
  try {
    await updateDoc(doc(db, 'vaults', VAULT_ID, 'jobs', id), buildJobPayload(job, false));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudJobStatus(jobId: string, status: JobStatus): Promise<void> {
  const id = safeDocId(jobId, 'job');
  const path = `vaults/${VAULT_ID}/jobs/${id}`;
  try {
    await updateDoc(doc(db, 'vaults', VAULT_ID, 'jobs', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudJobCommute(
  jobId: string,
  dailyCost: number,
  workDaysPerMonth: number
): Promise<void> {
  const id = safeDocId(jobId, 'job');
  const path = `vaults/${VAULT_ID}/jobs/${id}`;
  try {
    await updateDoc(doc(db, 'vaults', VAULT_ID, 'jobs', id), {
      dailyCommuteCost: clampNum(dailyCost, 0, 500_000, 0),
      workDaysPerMonth: Math.round(clampNum(workDaysPerMonth, 1, 31, 22)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudJob(jobId: string): Promise<void> {
  const id = safeDocId(jobId, 'job');
  const path = `vaults/${VAULT_ID}/jobs/${id}`;
  try {
    await deleteDoc(doc(db, 'vaults', VAULT_ID, 'jobs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudTransitLine(line: SavedTransitLine): Promise<void> {
  const id = safeDocId(line.id, 'line');
  const path = `vaults/${VAULT_ID}/transitFavorites/${id}`;
  try {
    await setDoc(doc(db, 'vaults', VAULT_ID, 'transitFavorites', id), buildTransitPayload(line, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudTransitLine(lineId: string): Promise<void> {
  const id = safeDocId(lineId, 'line');
  const path = `vaults/${VAULT_ID}/transitFavorites/${id}`;
  try {
    await deleteDoc(doc(db, 'vaults', VAULT_ID, 'transitFavorites', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudExpense(expense: ExpenseItem): Promise<void> {
  const id = safeDocId(expense.id, 'exp');
  const path = `vaults/${VAULT_ID}/expenses/${id}`;
  try {
    await setDoc(doc(db, 'vaults', VAULT_ID, 'expenses', id), buildExpensePayload(expense, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudExpense(expense: ExpenseItem): Promise<void> {
  const id = safeDocId(expense.id, 'exp');
  const path = `vaults/${VAULT_ID}/expenses/${id}`;
  try {
    await updateDoc(doc(db, 'vaults', VAULT_ID, 'expenses', id), buildExpensePayload(expense, false));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleCloudExpensePaid(expenseId: string, paid: boolean): Promise<void> {
  const id = safeDocId(expenseId, 'exp');
  const path = `vaults/${VAULT_ID}/expenses/${id}`;
  try {
    await updateDoc(doc(db, 'vaults', VAULT_ID, 'expenses', id), {
      paid: Boolean(paid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudExpense(expenseId: string): Promise<void> {
  const id = safeDocId(expenseId, 'exp');
  const path = `vaults/${VAULT_ID}/expenses/${id}`;
  try {
    await deleteDoc(doc(db, 'vaults', VAULT_ID, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudSettings(
  data: AppData,
  senderName: string,
  docExists: boolean
): Promise<void> {
  const path = `vaults/${VAULT_ID}/private/settings`;
  try {
    if (docExists) {
      await updateDoc(doc(db, 'vaults', VAULT_ID, 'private', 'settings'), buildSettingsPayload(data, senderName, false));
    } else {
      await setDoc(doc(db, 'vaults', VAULT_ID, 'private', 'settings'), buildSettingsPayload(data, senderName, true));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function uploadLocalDataToCloud(
  localData: AppData,
  senderName: string,
  settingsExist: boolean
): Promise<void> {
  await saveCloudSettings(localData, senderName, settingsExist);
  for (const job of localData.jobs) {
    await createCloudJob(job);
  }
  for (const line of localData.transitFavorites ?? []) {
    await createCloudTransitLine(line);
  }
  for (const expense of localData.expenses ?? []) {
    await createCloudExpense(expense);
  }
}

/**
 * One-time helper for the primary owner: if anything was saved under the legacy
 * /users/{uid}/... path before the shared backup vault existed, read it cleanly
 * so it can be migrated into /vaults/primary/... without data loss.
 */
export async function fetchLegacyUserData(uid: string): Promise<{data: AppData; senderName: string} | null> {
  try {
    const now = new Date().toISOString();
    const [jobsSnap, transitSnap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'jobs'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'transitFavorites'), where('ownerId', '==', uid), limit(50))),
      getDoc(doc(db, 'users', uid, 'private', 'settings')),
    ]);

    if (jobsSnap.empty && transitSnap.empty && !settingsSnap.exists()) {
      return null;
    }

    const jobs = jobsSnap.docs.map((d) => {
      const raw = d.data();
      return {
        ...raw,
        id: d.id,
        createdAt: timestampToIso(raw.createdAt, now),
        updatedAt: timestampToIso(raw.updatedAt, now),
      };
    });

    const transitFavorites = transitSnap.docs.map((d) => ({...d.data(), id: d.id}));
    const settingsRaw = settingsSnap.exists() ? settingsSnap.data() : {};
    const senderName = isRecord(settingsRaw) && typeof settingsRaw.senderName === 'string'
      ? settingsRaw.senderName
      : '';

    const sanitized = sanitizeAppData({
      jobs,
      transitFavorites,
      rent: isRecord(settingsRaw) ? settingsRaw.rent : undefined,
      safety: isRecord(settingsRaw) ? settingsRaw.safety : undefined,
      lastBackupAt: isRecord(settingsRaw) ? settingsRaw.lastBackupAt : undefined,
      dailyStreetChecklist: isRecord(settingsRaw) ? settingsRaw.dailyStreetChecklist : undefined,
      dailyStreetChecklistDate: isRecord(settingsRaw) ? settingsRaw.dailyStreetChecklistDate : undefined,
      customFareRates: isRecord(settingsRaw) ? settingsRaw.customFareRates : undefined,
    });

    if (!sanitized) return null;
    return {data: sanitized, senderName};
  } catch (err) {
    console.warn('Legacy migration check skipped:', err);
    return null;
  }
}
