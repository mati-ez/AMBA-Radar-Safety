import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {
  calculateNetPay,
  formatARS,
  formatMonthLabel,
  summarizeMonthlyExpenses,
} from '../../lib/calculations';
import {getCurrentMonthKey, shiftMonthKey} from '../../lib/storage';
import {
  EXPENSE_CATEGORY_LABELS,
  STATUS_LABELS,
  type ExpenseCategory,
  type ExpenseItem,
} from '../../types';
import {ExpenseFormModal} from './ExpenseFormModal';

type ExpenseFilter = 'all' | 'fixed' | 'variable' | 'unpaid';

export const ExpensesTracker: React.FC = () => {
  const {
    data,
    privacyMode,
    updateRent,
    addExpense,
    updateExpense,
    toggleExpensePaid,
    deleteExpense,
    copyRecurringExpenses,
  } = useApp();

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const [filter, setFilter] = useState<ExpenseFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [incomeForm, setIncomeForm] = useState(data.rent);
  const [showIncomeEditor, setShowIncomeEditor] = useState(false);

  useEffect(() => {
    setIncomeForm(data.rent);
  }, [data.rent]);

  const expenses = data.expenses ?? [];
  const currentMonthKey = getCurrentMonthKey();

  const summary = useMemo(
    () => summarizeMonthlyExpenses(expenses, selectedMonth),
    [expenses, selectedMonth]
  );

  const prevMonthKey = useMemo(() => shiftMonthKey(selectedMonth, -1), [selectedMonth]);
  const copyableFromPrev = useMemo(() => {
    const existingKeys = new Set(
      summary.items.map((e) => `${e.title.trim().toLowerCase()}|${e.category}`)
    );
    return expenses.filter(
      (e) =>
        e.month === prevMonthKey &&
        (e.recurring || e.type === 'fixed') &&
        !existingKeys.has(`${e.title.trim().toLowerCase()}|${e.category}`)
    );
  }, [expenses, prevMonthKey, summary.items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summary.items.filter((item) => {
      if (filter === 'fixed' && item.type !== 'fixed') return false;
      if (filter === 'variable' && item.type !== 'variable') return false;
      if (filter === 'unpaid' && item.paid) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.title} ${EXPENSE_CATEGORY_LABELS[item.category]} ${item.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [summary.items, filter, categoryFilter, searchQuery]);

  const totalAvailableNow = Math.max(
    0,
    (data.rent.confirmedIncome || 0) +
      (data.rent.currentSavings || 0) -
      (data.rent.jobSearchExpenses || 0)
  );
  const balanceAfterAll = totalAvailableNow - summary.totalAmount;
  const referenceBudget = data.rent.monthlyGoal > 0 ? data.rent.monthlyGoal : totalAvailableNow;
  const spentPercentOfRef =
    referenceBudget > 0 ? Math.min(100, Math.round((summary.totalAmount / referenceBudget) * 100)) : 0;
  const fixedPercentOfRef =
    referenceBudget > 0 ? Math.min(100, Math.round((summary.fixedTotal / referenceBudget) * 100)) : 0;
  const varPercentOfRef =
    referenceBudget > 0
      ? Math.min(100 - fixedPercentOfRef, Math.round((summary.variableTotal / referenceBudget) * 100))
      : 0;

  const candidateJobs = useMemo(() => {
    return data.jobs
      .filter((j) => j.status !== 'discarded' && j.estimatedGrossPay > 0)
      .map((job) => ({job, net: calculateNetPay(job)}))
      .sort((a, b) => b.net.realNetPay - a.net.realNetPay)
      .slice(0, 4);
  }, [data.jobs]);

  const todayDay = new Date().getDate();
  const isCurrentMonth = selectedMonth === currentMonthKey;

  const handleSaveExpense = (
    payload: Omit<ExpenseItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      updateExpense(existingId, payload);
    } else {
      addExpense(payload);
    }
    if (payload.month !== selectedMonth) {
      setSelectedMonth(payload.month);
    }
  };

  const handleSaveIncome = (e: React.FormEvent) => {
    e.preventDefault();
    updateRent({
      monthlyGoal: Math.max(0, Number(incomeForm.monthlyGoal) || 0),
      confirmedIncome: Math.max(0, Number(incomeForm.confirmedIncome) || 0),
      pendingIncome: Math.max(0, Number(incomeForm.pendingIncome) || 0),
      currentSavings: Math.max(0, Number(incomeForm.currentSavings) || 0),
      jobSearchExpenses: Math.max(0, Number(incomeForm.jobSearchExpenses) || 0),
      dueDateDay: Math.min(31, Math.max(1, Math.round(Number(incomeForm.dueDateDay) || 10))),
    });
    setShowIncomeEditor(false);
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-app)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  return (
    <div className="space-y-5">
      {/* Selector de mes + CTA principal */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 rounded-2xl border p-1"
          style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
        >
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
            aria-label="Mes anterior"
            className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl"
            style={{color: 'var(--text-secondary)'}}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span
            className="min-w-[140px] px-2 text-center text-sm font-bold whitespace-nowrap"
            style={{color: 'var(--text-primary)'}}
          >
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
            aria-label="Mes siguiente"
            className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl"
            style={{color: 'var(--text-secondary)'}}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {copyableFromPrev.length > 0 && (
            <button
              type="button"
              onClick={() => copyRecurringExpenses(prevMonthKey, selectedMonth)}
              className="tap-feedback flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Copy className="h-4 w-4" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
              <span>Traer {copyableFromPrev.length} fijos del mes anterior</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setIsModalOpen(true);
            }}
            className="tap-feedback flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-fg)',
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nuevo gasto</span>
          </button>
        </div>
      </section>

      {/* Hero resumen mensual */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
              Total de gastos en {formatMonthLabel(selectedMonth).toLowerCase()}
            </p>
            <h2
              className="font-mono-num mt-1 text-2xl font-bold tracking-tight sm:text-3xl"
              style={{color: 'var(--text-primary)'}}
            >
              {formatARS(summary.totalAmount, privacyMode)}
              {referenceBudget > 0 && (
                <span className="ml-2 text-sm font-medium" style={{color: 'var(--text-secondary)'}}>
                  de {formatARS(referenceBudget, privacyMode)}
                </span>
              )}
            </h2>
            {(data.rent.pendingIncome ?? 0) > 0 && (
              <p className="font-mono-num mt-1 text-xs" style={{color: 'var(--text-secondary)'}}>
                Además tenés{' '}
                <strong style={{color: 'var(--accent-primary)'}}>
                  {formatARS(data.rent.pendingIncome ?? 0, privacyMode)}
                </strong>{' '}
                por cobrar.
              </p>
            )}
          </div>

          <div
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold"
            style={
              totalAvailableNow === 0
                ? {backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)'}
                : balanceAfterAll < 0
                  ? {backgroundColor: 'var(--status-danger-soft)', color: 'var(--status-danger)'}
                  : {backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)'}
            }
          >
            {totalAvailableNow === 0 ? (
              <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : balanceAfterAll < 0 ? (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {totalAvailableNow === 0
                ? 'Cargá tus ingresos abajo'
                : balanceAfterAll < 0
                  ? `Te faltan ${formatARS(Math.abs(balanceAfterAll), privacyMode)}`
                  : `Saldo libre: ${formatARS(balanceAfterAll, privacyMode)}`}
            </span>
          </div>
        </div>

        {/* Barra segmentada: Fijos (verde salvia) + Variables / Gustos (terracota suave) */}
        <div className="mt-5">
          <div
            className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium"
            style={{color: 'var(--text-secondary)'}}
          >
            <span>
              {referenceBudget > 0
                ? `${spentPercentOfRef}% del ${data.rent.monthlyGoal > 0 ? 'tope mensual' : 'disponible'} comprometido`
                : summary.totalAmount > 0
                  ? `${summary.fixedSharePercent}% fijos · ${summary.variableSharePercent}% variables`
                  : 'Agregá tu primer gasto para ver el desglose'}
            </span>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: 'var(--accent-primary)'}} />
                Fijos
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: 'var(--accent-secondary)'}} />
                Variables
              </span>
            </div>
          </div>

          <div
            className="flex h-3.5 w-full overflow-hidden rounded-full"
            style={{backgroundColor: 'var(--bg-surface-muted)'}}
            role="progressbar"
            aria-valuenow={referenceBudget > 0 ? spentPercentOfRef : summary.fixedSharePercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Distribución de gastos fijos y variables"
          >
            <div
              className="h-full transition-all duration-500 ease-out"
              style={{
                width: `${referenceBudget > 0 ? fixedPercentOfRef : summary.fixedSharePercent}%`,
                backgroundColor: 'var(--accent-primary)',
              }}
            />
            <div
              className="h-full transition-all duration-500 ease-out"
              style={{
                width: `${referenceBudget > 0 ? varPercentOfRef : summary.variableSharePercent}%`,
                backgroundColor: 'var(--accent-secondary)',
              }}
            />
          </div>
        </div>

        <div
          className="mt-5 grid grid-cols-2 gap-3 rounded-xl p-4 sm:grid-cols-4"
          style={{backgroundColor: 'var(--bg-surface-muted)'}}
        >
          <div>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              Fijos / Esenciales
            </p>
            <p className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--accent-primary)'}}>
              {formatARS(summary.fixedTotal, privacyMode)}
            </p>
            <p className="font-mono-num text-[11px]" style={{color: 'var(--text-secondary)'}}>
              {summary.fixedSharePercent}% del total
            </p>
          </div>
          <div>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              Variables / Gustos
            </p>
            <p className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--accent-secondary)'}}>
              {formatARS(summary.variableTotal, privacyMode)}
            </p>
            <p className="font-mono-num text-[11px]" style={{color: 'var(--text-secondary)'}}>
              {summary.variableSharePercent}% del total
            </p>
          </div>
          <div>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              Ya pagado
            </p>
            <p className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--text-primary)'}}>
              {formatARS(summary.paidTotal, privacyMode)}
            </p>
          </div>
          <div>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              Pendiente ({summary.unpaidCount})
            </p>
            <p
              className="font-mono-num mt-0.5 text-sm font-bold"
              style={{color: summary.unpaidTotal > 0 ? 'var(--status-amber)' : 'var(--text-primary)'}}
            >
              {formatARS(summary.unpaidTotal, privacyMode)}
            </p>
          </div>
        </div>
      </section>

      {/* Filtros y lista de gastos */}
      <section className="space-y-3">
        {summary.items.length > 0 && (
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Filtrar gastos"
                className="flex items-center rounded-xl p-1"
                style={{backgroundColor: 'var(--bg-surface-muted)'}}
              >
                {(
                  [
                    {id: 'all', label: 'Todos'},
                    {id: 'fixed', label: 'Fijos'},
                    {id: 'variable', label: 'Variables'},
                    {id: 'unpaid', label: `Pendientes (${summary.unpaidCount})`},
                  ] as const
                ).map((item) => {
                  const active = filter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilter(item.id)}
                      aria-pressed={active}
                      className="tap-feedback min-h-[36px] rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap sm:px-3"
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

              <select
                aria-label="Filtrar por categoría"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | ExpenseCategory)}
                className="min-h-[42px] rounded-xl border px-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="all">Todas las categorías</option>
                {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex-1 md:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{color: 'var(--text-secondary)'}}
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar gasto o nota..."
                aria-label="Buscar gastos"
                className="min-h-[42px] w-full rounded-xl border pl-9 pr-3 text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>
        )}

        {summary.items.length === 0 ? (
          <div className="surface-card flex flex-col items-center justify-center rounded-2xl px-6 py-10 text-center">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)'}}
            >
              <Wallet className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-base font-bold" style={{color: 'var(--text-primary)'}}>
              Sin gastos cargados en {formatMonthLabel(selectedMonth).toLowerCase()}
            </h3>
            <p className="mt-1 max-w-md text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
              Sumá alquiler, servicios, súper, SUBE y también gastos del día a día (delivery, café, compras) para ver exactamente en qué se te va la plata.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setIsModalOpen(true);
                }}
                className="tap-feedback flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-fg)',
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Cargar primer gasto</span>
              </button>
              {copyableFromPrev.length > 0 && (
                <button
                  type="button"
                  onClick={() => copyRecurringExpenses(prevMonthKey, selectedMonth)}
                  className="tap-feedback flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Copy className="h-4 w-4" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
                  <span>Copiar del mes anterior</span>
                </button>
              )}
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="surface-card rounded-2xl p-6 text-center">
            <p className="text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
              Ningún gasto coincide con el filtro actual.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setCategoryFilter('all');
                setSearchQuery('');
              }}
              className="tap-feedback mt-3 min-h-[38px] rounded-xl border px-4 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Ver todos los gastos
            </button>
          </div>
        ) : (
          <div className="surface-card divide-y rounded-2xl" style={{borderColor: 'var(--border-subtle)'}}>
            {filteredItems.map((item) => {
              const dueSoon =
                !item.paid &&
                isCurrentMonth &&
                typeof item.dueDay === 'number' &&
                item.dueDay - todayDay <= 5;
              const isOverdue =
                !item.paid &&
                isCurrentMonth &&
                typeof item.dueDay === 'number' &&
                item.dueDay < todayDay;

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  style={{borderColor: 'var(--border-subtle)'}}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.paid}
                      aria-label={item.paid ? `Marcar ${item.title} como pendiente` : `Marcar ${item.title} como pagado`}
                      onClick={() => toggleExpensePaid(item.id)}
                      className="tap-feedback mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                      style={
                        item.paid
                          ? {
                              backgroundColor: 'var(--accent-primary)',
                              borderColor: 'var(--accent-primary)',
                              color: 'var(--accent-primary-fg)',
                            }
                          : {
                              backgroundColor: 'var(--bg-app)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      {item.paid && <Check className="h-4 w-4" />}
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p
                          className={`text-sm font-semibold ${item.paid ? 'line-through opacity-70' : ''}`}
                          style={{color: 'var(--text-primary)'}}
                        >
                          {item.title}
                        </p>
                        <span
                          className="text-[11px] font-semibold"
                          style={{
                            color: item.type === 'fixed' ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                          }}
                        >
                          {item.type === 'fixed' ? 'Fijo' : 'Variable'}
                        </span>
                        {item.recurring && (
                          <Repeat
                            className="h-3 w-3 shrink-0"
                            style={{color: 'var(--text-secondary)'}}
                            aria-label="Se repite todos los meses"
                          />
                        )}
                      </div>

                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs" style={{color: 'var(--text-secondary)'}}>
                        <span>{EXPENSE_CATEGORY_LABELS[item.category]}</span>
                        {typeof item.dueDay === 'number' && (
                          <span
                            className="inline-flex items-center gap-1 font-medium"
                            style={{
                              color: isOverdue
                                ? 'var(--status-danger)'
                                : dueSoon
                                  ? 'var(--status-amber)'
                                  : 'var(--text-secondary)',
                            }}
                          >
                            <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {isOverdue
                                ? `Venció día ${item.dueDay}`
                                : `Vence día ${item.dueDay}`}
                            </span>
                          </span>
                        )}
                      </p>

                      {item.notes && (
                        <p className="mt-1 text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pl-12 sm:justify-end sm:pl-0 shrink-0">
                    <div className="text-left sm:text-right">
                      <p
                        className={`font-mono-num text-sm font-bold ${item.paid ? 'opacity-75' : ''}`}
                        style={{color: 'var(--text-primary)'}}
                      >
                        {formatARS(item.amount, privacyMode)}
                      </p>
                      <p className="text-[11px]" style={{color: 'var(--text-secondary)'}}>
                        {item.paid ? 'Pagado' : 'Pendiente'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExpense(item);
                          setIsModalOpen(true);
                        }}
                        aria-label={`Editar ${item.title}`}
                        className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl border"
                        style={{
                          backgroundColor: 'var(--bg-app)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      {pendingDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteExpense(item.id);
                              setPendingDeleteId(null);
                            }}
                            className="tap-feedback min-h-[36px] rounded-xl px-2.5 text-xs font-semibold"
                            style={{backgroundColor: 'var(--status-danger)', color: '#FFFFFF'}}
                          >
                            Borrar
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="tap-feedback min-h-[36px] rounded-xl px-2 text-xs font-medium"
                            style={{color: 'var(--text-secondary)'}}
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(item.id)}
                          aria-label={`Eliminar ${item.title}`}
                          className="tap-feedback flex h-9 w-9 items-center justify-center rounded-xl border"
                          style={{
                            backgroundColor: 'var(--bg-app)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--status-danger)',
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Desglose por categoría */}
      {summary.byCategory.length > 0 && (
        <section className="surface-card rounded-2xl p-5 space-y-3.5">
          <div>
            <h3 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
              En qué se fue la plata este mes
            </h3>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              Distribución real por categoría en {formatMonthLabel(selectedMonth).toLowerCase()}.
            </p>
          </div>
          <div className="space-y-2.5">
            {summary.byCategory.map(({category, total, percent, count}) => (
              <div key={category} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium" style={{color: 'var(--text-primary)'}}>
                    {EXPENSE_CATEGORY_LABELS[category]}{' '}
                    <span style={{color: 'var(--text-secondary)'}}>({count})</span>
                  </span>
                  <span className="font-mono-num shrink-0 font-semibold" style={{color: 'var(--text-primary)'}}>
                    {formatARS(total, privacyMode)}{' '}
                    <span className="font-normal" style={{color: 'var(--text-secondary)'}}>
                      · {percent}%
                    </span>
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{backgroundColor: 'var(--bg-surface-muted)'}}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out"
                    style={{
                      width: `${Math.max(2, percent)}%`,
                      backgroundColor:
                        category === 'leisure' || category === 'shopping' || category === 'subscriptions'
                          ? 'var(--accent-secondary)'
                          : 'var(--accent-primary)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ingresos, ahorro y comparativa con búsquedas */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                Ingresos, ahorro y tope mensual
              </h3>
              <p className="mt-0.5 text-xs" style={{color: 'var(--text-secondary)'}}>
                Para calcular cuánto te queda libre después de todos tus gastos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIncomeEditor((v) => !v)}
              className="tap-feedback min-h-[36px] shrink-0 rounded-xl border px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {showIncomeEditor ? 'Cerrar' : 'Editar'}
            </button>
          </div>

          {!showIncomeEditor ? (
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt style={{color: 'var(--text-secondary)'}}>Ya cobrado</dt>
                <dd className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--text-primary)'}}>
                  {formatARS(data.rent.confirmedIncome, privacyMode)}
                </dd>
              </div>
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt style={{color: 'var(--text-secondary)'}}>Por cobrar</dt>
                <dd className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--accent-primary)'}}>
                  {formatARS(data.rent.pendingIncome ?? 0, privacyMode)}
                </dd>
              </div>
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt style={{color: 'var(--text-secondary)'}}>Ahorro reservado</dt>
                <dd className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--text-primary)'}}>
                  {formatARS(data.rent.currentSavings, privacyMode)}
                </dd>
              </div>
              <div className="rounded-xl p-3" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <dt style={{color: 'var(--text-secondary)'}}>Tope mensual</dt>
                <dd className="font-mono-num mt-0.5 text-sm font-bold" style={{color: 'var(--text-primary)'}}>
                  {data.rent.monthlyGoal > 0 ? formatARS(data.rent.monthlyGoal, privacyMode) : 'Sin definir'}
                </dd>
              </div>
            </dl>
          ) : (
            <form onSubmit={handleSaveIncome} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="inc-confirmed" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Ingreso ya cobrado ($)
                  </label>
                  <input
                    id="inc-confirmed"
                    type="number"
                    min={0}
                    step={500}
                    value={incomeForm.confirmedIncome || ''}
                    onChange={(e) => setIncomeForm((p) => ({...p, confirmedIncome: Number(e.target.value) || 0}))}
                    placeholder="Ej: 450000"
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="inc-pending" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Por cobrar ($)
                  </label>
                  <input
                    id="inc-pending"
                    type="number"
                    min={0}
                    step={500}
                    value={incomeForm.pendingIncome || ''}
                    onChange={(e) => setIncomeForm((p) => ({...p, pendingIncome: Number(e.target.value) || 0}))}
                    placeholder="Ej: 120000"
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="inc-savings" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Ahorro reservado ($)
                  </label>
                  <input
                    id="inc-savings"
                    type="number"
                    min={0}
                    step={500}
                    value={incomeForm.currentSavings || ''}
                    onChange={(e) => setIncomeForm((p) => ({...p, currentSavings: Number(e.target.value) || 0}))}
                    placeholder="Ej: 140000"
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="inc-goal" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Tope / presupuesto mensual ($)
                  </label>
                  <input
                    id="inc-goal"
                    type="number"
                    min={0}
                    step={500}
                    value={incomeForm.monthlyGoal || ''}
                    onChange={(e) => setIncomeForm((p) => ({...p, monthlyGoal: Number(e.target.value) || 0}))}
                    placeholder="Ej: 520000"
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="inc-search-exp" className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    Otros gastos de búsqueda ($)
                  </label>
                  <input
                    id="inc-search-exp"
                    type="number"
                    min={0}
                    step={500}
                    value={incomeForm.jobSearchExpenses || ''}
                    onChange={(e) => setIncomeForm((p) => ({...p, jobSearchExpenses: Number(e.target.value) || 0}))}
                    placeholder="SUBE, CV impreso..."
                    className="font-mono-num min-h-[42px] w-full rounded-xl border px-3 text-sm"
                    style={inputStyle}
                  />
                </div>
                <div className="flex items-end">
                  {summary.fixedTotal > 0 && (
                    <button
                      type="button"
                      onClick={() => setIncomeForm((p) => ({...p, monthlyGoal: summary.totalAmount}))}
                      className="tap-feedback min-h-[42px] w-full rounded-xl border px-3 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      Usar total del mes ({formatARS(summary.totalAmount, privacyMode)})
                    </button>
                  )}
                </div>
              </div>
              <button
                type="submit"
                className="tap-feedback min-h-[44px] w-full rounded-xl px-4 text-sm font-semibold"
                style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
              >
                Guardar ingresos y tope
              </button>
            </form>
          )}
        </section>

        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <TrendingUp className="mt-0.5 h-5 w-5 shrink-0" style={{color: 'var(--accent-primary)'}} aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
                Cómo cubriría tus gastos cada oferta
              </h3>
              <p className="mt-0.5 text-xs" style={{color: 'var(--text-secondary)'}}>
                Comparado contra{' '}
                {summary.totalAmount > 0
                  ? `los gastos cargados (${formatARS(summary.totalAmount, privacyMode)})`
                  : data.rent.monthlyGoal > 0
                    ? `tu tope mensual (${formatARS(data.rent.monthlyGoal, privacyMode)})`
                    : 'tu objetivo mensual'}
                .
              </p>
            </div>
          </div>

          {candidateJobs.length === 0 ? (
            <div
              className="rounded-xl p-4 text-xs leading-relaxed"
              style={{backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)'}}
            >
              Todavía no hay postulaciones activas con sueldo estimado. Agregá una oferta en el Radar para comparar cuánto te quedaría libre después de viajar y cubrir tus gastos.
            </div>
          ) : (
            <div className="divide-y" style={{borderColor: 'var(--border-subtle)'}}>
              {candidateJobs.map(({job, net}) => {
                const target = summary.totalAmount > 0 ? summary.totalAmount : data.rent.monthlyGoal;
                const coveragePercent = target > 0 ? Math.round((net.realNetPay / target) * 100) : null;
                const surplus = target > 0 ? net.realNetPay - target : 0;

                return (
                  <div
                    key={job.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    style={{borderColor: 'var(--border-subtle)'}}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
                        {job.company}
                      </p>
                      <p className="truncate text-xs" style={{color: 'var(--text-secondary)'}}>
                        {job.role} · {STATUS_LABELS[job.status]}
                        {net.effectiveHourlyRate > 0 ? ` · ${formatARS(net.effectiveHourlyRate, privacyMode)}/h` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono-num text-sm font-bold" style={{color: 'var(--text-primary)'}}>
                        {formatARS(net.realNetPay, privacyMode)}
                      </p>
                      {coveragePercent !== null && (
                        <p
                          className="font-mono-num text-[11px] font-medium"
                          style={{
                            color: surplus >= 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                          }}
                        >
                          {surplus >= 0
                            ? `Cubre ${coveragePercent}% · +${formatARS(surplus, privacyMode)}`
                            : `Cubre ${coveragePercent}% de tus gastos`}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ExpenseFormModal
        isOpen={isModalOpen}
        defaultMonth={selectedMonth}
        editingExpense={editingExpense}
        onClose={() => {
          setIsModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
      />
    </div>
  );
};
