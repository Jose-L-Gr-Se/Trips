import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import {
  EXPENSE_CATEGORY_LABELS,
  type Expense,
  type ExpenseCategory,
  type Trip,
} from '../../types';
import { formatCurrency, formatDateShort } from '../../lib/utils';
import { ConfirmDialog, EmptyState, Modal, inputClass, labelClass } from '../ui';

interface BudgetTabProps {
  trip: Trip;
  expenses: Expense[];
  onCreateExpense: (payload: Partial<Expense>) => Promise<void>;
  onUpdateExpense: (id: string, payload: Partial<Expense>) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onUpdateTripBudget: (budget: number) => Promise<void>;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'alojamiento',
  'transporte',
  'comida',
  'actividades',
  'entradas',
  'otros',
];

export const BudgetTab: React.FC<BudgetTabProps> = ({
  trip,
  expenses,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
  onUpdateTripBudget,
}) => {
  const [catFilter, setCatFilter] = useState<'todas' | ExpenseCategory>('todas');
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(trip.budget);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  // Expense form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('comida');
  const [plannedAmount, setPlannedAmount] = useState(0);
  const [actualAmount, setActualAmount] = useState(0);
  const [paid, setPaid] = useState(false);
  const [date, setDate] = useState(trip.start_date);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const totals = useMemo(() => {
    const planned = expenses.reduce((acc, e) => acc + (e.planned_amount || 0), 0);
    const actual = expenses.reduce((acc, e) => acc + (e.actual_amount || 0), 0);
    const remaining = (trip.budget || 0) - actual;
    const travelers = Math.max(1, trip.travelers_count || 2);
    const perPersonActual = actual / travelers;
    const perPersonPlanned = (planned || trip.budget) / travelers;
    return { planned, actual, remaining, travelers, perPersonActual, perPersonPlanned };
  }, [expenses, trip.budget, trip.travelers_count]);

  const chartData = useMemo(() => {
    return EXPENSE_CATEGORIES.map((cat) => {
      const items = expenses.filter((e) => e.category === cat);
      return {
        category: EXPENSE_CATEGORY_LABELS[cat],
        catKey: cat,
        Previsto: items.reduce((a, b) => a + (b.planned_amount || 0), 0),
        Real: items.reduce((a, b) => a + (b.actual_amount || 0), 0),
      };
    });
  }, [expenses]);

  const filtered = useMemo(
    () => (catFilter === 'todas' ? expenses : expenses.filter((e) => e.category === catFilter)),
    [expenses, catFilter]
  );

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setCategory('comida');
    setPlannedAmount(0);
    setActualAmount(0);
    setPaid(false);
    setDate(trip.start_date);
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setTitle(e.title);
    setCategory(e.category);
    setPlannedAmount(e.planned_amount || 0);
    setActualAmount(e.actual_amount || 0);
    setPaid(e.paid);
    setDate(e.date || trip.start_date);
    setNotes(e.notes);
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateTripBudget(Math.max(0, Number(budgetDraft) || 0));
    setEditingBudget(false);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Introduce un concepto para el gasto.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload: Partial<Expense> = {
        trip_id: trip.id,
        title: title.trim(),
        category,
        planned_amount: Math.max(0, Number(plannedAmount) || 0),
        actual_amount: Math.max(0, Number(actualAmount) || 0),
        paid,
        date,
        notes: notes.trim(),
      };
      if (editing) {
        await onUpdateExpense(editing.id, payload);
      } else {
        await onCreateExpense(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el gasto.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await onDeleteExpense(deleting.id);
      setDeleting(null);
    } finally {
      setBusyDelete(false);
    }
  };

  const spentPercent =
    trip.budget > 0 ? Math.min(100, Math.round((totals.actual / trip.budget) * 100)) : 0;

  return (
    <div className="space-y-8">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#6E716B]">Presupuesto inicial</span>
            {!editingBudget && (
              <button
                type="button"
                onClick={() => {
                  setBudgetDraft(trip.budget);
                  setEditingBudget(true);
                }}
                aria-label="Editar presupuesto inicial"
                className="text-[#6E716B] hover:text-[#1F211F] p-1"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {editingBudget ? (
            <form onSubmit={handleSaveBudget} className="mt-2 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                step={50}
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(Number(e.target.value))}
                className="w-full px-2 py-1 border border-[#556B50] rounded-md text-sm tabular-nums"
              />
              <button
                type="submit"
                aria-label="Guardar presupuesto"
                className="p-1.5 bg-[#556B50] text-white rounded-md"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <p className="text-xl sm:text-2xl font-semibold text-[#1F211F] mt-1.5 tabular-nums">
              {formatCurrency(trip.budget)}
            </p>
          )}
        </div>

        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5">
          <span className="text-xs text-[#6E716B]">Gastos previstos</span>
          <p className="text-xl sm:text-2xl font-semibold text-[#1F211F] mt-1.5 tabular-nums">
            {formatCurrency(totals.planned)}
          </p>
        </div>

        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5">
          <span className="text-xs text-[#6E716B]">Gastos reales</span>
          <p className="text-xl sm:text-2xl font-semibold text-[#556B50] mt-1.5 tabular-nums">
            {formatCurrency(totals.actual)}
          </p>
          <p className="text-[11px] text-[#6E716B] mt-1 tabular-nums">{spentPercent}% utilizado</p>
        </div>

        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5">
          <span className="text-xs text-[#6E716B]">Dinero restante</span>
          <p
            className={`text-xl sm:text-2xl font-semibold mt-1.5 tabular-nums ${
              totals.remaining < 0 ? 'text-[#B43B32]' : 'text-[#1F211F]'
            }`}
          >
            {formatCurrency(totals.remaining)}
          </p>
          {totals.remaining < 0 && (
            <p className="text-[11px] text-[#B43B32] mt-1">Por encima del presupuesto</p>
          )}
        </div>

        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4 sm:p-5 col-span-2 lg:col-span-1">
          <span className="text-xs text-[#6E716B]">
            Coste por persona ({totals.travelers})
          </span>
          <p className="text-xl sm:text-2xl font-semibold text-[#1F211F] mt-1.5 tabular-nums">
            {formatCurrency(totals.perPersonActual)}
          </p>
          <p className="text-[11px] text-[#6E716B] mt-1 tabular-nums">
            Previsto: {formatCurrency(totals.perPersonPlanned)}
          </p>
        </div>
      </div>

      {/* Category breakdown chart + summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E6E2DA] rounded-2xl p-5">
          <div className="flex items-baseline justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1F211F]">
                Previsto frente a gasto real
              </h3>
              <p className="text-xs text-[#6E716B] mt-0.5">Comparativa por categoría en euros</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#6E716B]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#D8D3C8]" />
                Previsto
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#556B50]" />
                Real
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" vertical={false} />
                <XAxis
                  dataKey="category"
                  tick={{ fill: '#6E716B', fontSize: 11 }}
                  axisLine={{ stroke: '#E6E2DA' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#6E716B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => formatCurrency(Number(value) || 0)}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E6E2DA',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Previsto" fill="#D8D3C8" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="Real" fill="#556B50" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E6E2DA] rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#1F211F] mb-4">Total por categoría</h3>
            <div className="space-y-3.5">
              {chartData.map((row) => {
                const maxVal = Math.max(totals.planned, totals.actual, 1);
                const pct = Math.min(100, Math.round((Math.max(row.Real, row.Previsto) / maxVal) * 100));
                return (
                  <div key={row.catKey}>
                    <div className="flex items-baseline justify-between text-xs mb-1">
                      <span className="font-medium text-[#1F211F]">{row.category}</span>
                      <span className="tabular-nums text-[#4A4D48]">
                        <strong className="font-semibold text-[#1F211F]">
                          {formatCurrency(row.Real)}
                        </strong>
                        <span className="text-[#8E918A]"> / {formatCurrency(row.Previsto)}</span>
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#F3F0EA] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#556B50] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Expense ledger */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-xl overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => setCatFilter('todas')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                catFilter === 'todas'
                  ? 'bg-white text-[#1F211F] shadow-xs'
                  : 'text-[#6E716B] hover:text-[#1F211F]'
              }`}
            >
              Todos
            </button>
            {EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  catFilter === c
                    ? 'bg-white text-[#1F211F] shadow-xs'
                    : 'text-[#6E716B] hover:text-[#1F211F]'
                }`}
              >
                {EXPENSE_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Añadir gasto</span>
          </button>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Wallet className="w-5 h-5" />}
            title="Sin gastos registrados"
            description="Registra partidas previstas y gastos reales para controlar el presupuesto y el coste por persona."
            actionLabel="Registrar primer gasto"
            onAction={openCreate}
          />
        ) : (
          <div className="bg-white border border-[#E6E2DA] rounded-2xl divide-y divide-[#EEEAE2]">
            {filtered.map((exp) => (
              <div
                key={exp.id}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#6E716B]">
                    <span className="font-medium text-[#556B50]">
                      {EXPENSE_CATEGORY_LABELS[exp.category]}
                    </span>
                    {exp.date && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatDateShort(exp.date)}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={exp.paid ? 'text-[#445740] font-medium' : 'text-[#9A6316]'}>
                      {exp.paid ? 'Pagado' : 'Pendiente'}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#1F211F] mt-0.5">{exp.title}</p>
                  {exp.notes && <p className="text-xs text-[#6E716B] mt-0.5">{exp.notes}</p>}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="text-left sm:text-right tabular-nums">
                    <p className="text-sm font-semibold text-[#1F211F]">
                      {formatCurrency(exp.actual_amount)}
                    </p>
                    <p className="text-xs text-[#8E918A]">
                      Previsto {formatCurrency(exp.planned_amount)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(exp)}
                      aria-label={`Editar ${exp.title}`}
                      className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#1F211F] hover:bg-[#F3F0EA] flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(exp)}
                      aria-label={`Eliminar ${exp.title}`}
                      className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#B43B32] hover:bg-[#FCF3F2] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expense Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar gasto' : 'Registrar gasto'}
        subtitle="Indica el importe previsto y el gasto real ya abonado."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveExpense} className="space-y-4">
          <div>
            <label htmlFor="exp-title" className={labelClass}>
              Concepto *
            </label>
            <input
              id="exp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Cena en Kiyama o billetes de tren"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exp-cat" className={labelClass}>
                Categoría
              </label>
              <select
                id="exp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className={inputClass}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EXPENSE_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-date" className={labelClass}>
                Fecha
              </label>
              <input
                id="exp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exp-planned" className={labelClass}>
                Importe previsto (€)
              </label>
              <input
                id="exp-planned"
                type="number"
                min={0}
                step={0.5}
                value={plannedAmount}
                onChange={(e) => setPlannedAmount(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="exp-actual" className={labelClass}>
                Gasto real (€)
              </label>
              <input
                id="exp-actual"
                type="number"
                min={0}
                step={0.5}
                value={actualAmount}
                onChange={(e) => setActualAmount(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#1F211F] cursor-pointer py-1">
            <input
              type="checkbox"
              checked={paid}
              onChange={(e) => {
                const next = e.target.checked;
                setPaid(next);
                if (next && actualAmount === 0 && plannedAmount > 0) {
                  setActualAmount(plannedAmount);
                }
              }}
              className="w-4 h-4 accent-[#556B50] rounded"
            />
            <span>Marcar como pagado</span>
          </label>

          <div>
            <label htmlFor="exp-notes" className={labelClass}>
              Notas
            </label>
            <input
              id="exp-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Pagado con tarjeta compartida"
              className={inputClass}
            />
          </div>

          {formError && (
            <p className="text-xs text-[#B43B32] bg-[#FCF3F2] border border-[#EBC9C6] rounded-lg px-3.5 py-2.5">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#4A4D48] bg-white border border-[#E6E2DA] rounded-lg hover:bg-[#F3F0EA]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#556B50] hover:bg-[#445740] rounded-lg disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Guardar gasto'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar gasto"
        description={
          deleting ? `¿Seguro que quieres eliminar el gasto "${deleting.title}"?` : ''
        }
        busy={busyDelete}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
