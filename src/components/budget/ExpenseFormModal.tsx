import React, {useEffect, useState} from 'react';
import {Check, Repeat, X} from 'lucide-react';
import {
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type ExpenseItem,
  type ExpenseType,
} from '../../types';

interface ExpenseFormModalProps {
  isOpen: boolean;
  defaultMonth: string;
  editingExpense: ExpenseItem | null;
  onClose: () => void;
  onSave: (
    payload: Omit<ExpenseItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => void;
}

const FIXED_CATEGORIES: ExpenseCategory[] = [
  'housing',
  'utilities',
  'food',
  'transport',
  'health',
  'debt',
  'subscriptions',
  'other',
];

const VARIABLE_CATEGORIES: ExpenseCategory[] = [
  'leisure',
  'shopping',
  'subscriptions',
  'food',
  'transport',
  'health',
  'other',
];

export const ExpenseFormModal: React.FC<ExpenseFormModalProps> = ({
  isOpen,
  defaultMonth,
  editingExpense,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<ExpenseType>('fixed');
  const [category, setCategory] = useState<ExpenseCategory>('housing');
  const [month, setMonth] = useState(defaultMonth);
  const [dueDay, setDueDay] = useState('');
  const [paid, setPaid] = useState(false);
  const [recurring, setRecurring] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmount(editingExpense.amount ? String(editingExpense.amount) : '');
      setType(editingExpense.type);
      setCategory(editingExpense.category);
      setMonth(editingExpense.month);
      setDueDay(editingExpense.dueDay ? String(editingExpense.dueDay) : '');
      setPaid(editingExpense.paid);
      setRecurring(Boolean(editingExpense.recurring));
      setNotes(editingExpense.notes ?? '');
    } else {
      setTitle('');
      setAmount('');
      setType('fixed');
      setCategory('housing');
      setMonth(defaultMonth);
      setDueDay('');
      setPaid(false);
      setRecurring(true);
      setNotes('');
    }
  }, [isOpen, editingExpense, defaultMonth]);

  if (!isOpen) return null;

  const handleTypeSwitch = (nextType: ExpenseType) => {
    setType(nextType);
    if (!editingExpense) {
      if (nextType === 'fixed') {
        if (!FIXED_CATEGORIES.includes(category)) setCategory('housing');
        setRecurring(true);
      } else {
        if (!VARIABLE_CATEGORIES.includes(category)) setCategory('leisure');
        setRecurring(false);
        setPaid(true);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const parsedAmount = Math.max(0, Number(amount.replace(',', '.')) || 0);
    if (!cleanTitle) return;

    const parsedDueDay = dueDay.trim()
      ? Math.min(31, Math.max(1, Math.round(Number(dueDay) || 1)))
      : undefined;

    onSave(
      {
        title: cleanTitle.slice(0, 120),
        amount: parsedAmount,
        type,
        category,
        month: /^\d{4}-\d{2}$/.test(month) ? month : defaultMonth,
        dueDay: parsedDueDay,
        paid,
        recurring,
        notes: notes.trim() ? notes.trim().slice(0, 500) : undefined,
      },
      editingExpense?.id
    );
    onClose();
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-app)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  const categoryOptions = type === 'fixed' ? FIXED_CATEGORIES : VARIABLE_CATEGORIES;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      onClick={onClose}
    >
      <div
        className="surface-card animate-sheet-in max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl p-5 sm:max-w-lg sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 id="expense-modal-title" className="text-lg font-bold" style={{color: 'var(--text-primary)'}}>
              {editingExpense ? 'Editar gasto' : 'Nuevo gasto'}
            </h2>
            <p className="text-xs" style={{color: 'var(--text-secondary)'}}>
              Registrá gastos fijos, servicios o gustos del día a día.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="tap-feedback flex h-10 w-10 items-center justify-center rounded-xl"
            style={{backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)'}}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Tipo: Fijo / Esencial vs Variable / Gusto */}
          <div
            role="group"
            aria-label="Tipo de gasto"
            className="grid grid-cols-2 gap-1.5 rounded-2xl p-1"
            style={{backgroundColor: 'var(--bg-surface-muted)'}}
          >
            <button
              type="button"
              onClick={() => handleTypeSwitch('fixed')}
              aria-pressed={type === 'fixed'}
              className="tap-feedback min-h-[42px] rounded-xl px-3 text-xs font-semibold"
              style={
                type === 'fixed'
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--accent-primary)',
                      boxShadow: 'var(--shadow-soft)',
                    }
                  : {color: 'var(--text-secondary)'}
              }
            >
              Fijo / Esencial
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('variable')}
              aria-pressed={type === 'variable'}
              className="tap-feedback min-h-[42px] rounded-xl px-3 text-xs font-semibold"
              style={
                type === 'variable'
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--accent-secondary)',
                      boxShadow: 'var(--shadow-soft)',
                    }
                  : {color: 'var(--text-secondary)'}
              }
            >
              Variable / Gusto
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="exp-title" className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                Descripción
              </label>
              <input
                id="exp-title"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  type === 'fixed'
                    ? 'Ej: Alquiler, Edenor, Internet, Expensas'
                    : 'Ej: Café, Delivery, Ropa, Salida'
                }
                className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="exp-amount" className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                Monto ($)
              </label>
              <input
                id="exp-amount"
                type="number"
                required
                min={0}
                step="any"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Ej: 28500"
                className="font-mono-num min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="exp-month" className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                Mes
              </label>
              <input
                id="exp-month"
                type="month"
                required
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="font-mono-num min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                style={inputStyle}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="exp-category" className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                Categoría
              </label>
              <select
                id="exp-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                style={inputStyle}
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-due-day" className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                Vencimiento (día, opcional)
              </label>
              <input
                id="exp-due-day"
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="Ej: 10"
                className="font-mono-num min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
                style={inputStyle}
              />
            </div>

            <div className="flex flex-col justify-end gap-2 pb-1">
              <button
                type="button"
                role="checkbox"
                aria-checked={paid}
                onClick={() => setPaid((v) => !v)}
                className="tap-feedback flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 text-xs font-semibold"
                style={
                  paid
                    ? {
                        backgroundColor: 'var(--accent-primary-soft)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)',
                      }
                    : {
                        backgroundColor: 'var(--bg-app)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                  style={
                    paid
                      ? {
                          backgroundColor: 'var(--accent-primary)',
                          borderColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary-fg)',
                        }
                      : {backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}
                  }
                >
                  {paid && <Check className="h-3.5 w-3.5" />}
                </span>
                <span>{paid ? 'Ya está pagado' : 'Marcar como pagado'}</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            role="checkbox"
            aria-checked={recurring}
            onClick={() => setRecurring((v) => !v)}
            className="tap-feedback flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border px-3.5 text-left text-xs"
            style={
              recurring
                ? {
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--text-primary)',
                  }
                : {
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <Repeat
              className="h-4 w-4 shrink-0"
              style={{color: recurring ? 'var(--accent-primary)' : 'var(--text-secondary)'}}
              aria-hidden="true"
            />
            <span>
              <strong className="font-semibold">Gasto mensual recurrente</strong> — te permite copiarlo fácil al próximo mes.
            </span>
          </button>

          <div>
            <label htmlFor="exp-notes" className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
              Notas (opcional)
            </label>
            <textarea
              id="exp-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: alias CBU, débito automático, cuotas restantes..."
              className="w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm"
              style={inputStyle}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="tap-feedback min-h-[44px] rounded-xl border px-4 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="tap-feedback min-h-[44px] flex-1 rounded-xl px-5 text-sm font-semibold sm:flex-initial"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-fg)',
              }}
            >
              {editingExpense ? 'Guardar cambios' : 'Agregar gasto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
