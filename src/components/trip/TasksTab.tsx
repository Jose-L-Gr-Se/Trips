import React, { useMemo, useState } from 'react';
import { Check, CheckSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import type { TaskItem, Trip } from '../../types';
import { formatDateShort } from '../../lib/utils';
import { ConfirmDialog, EmptyState, Modal, inputClass, labelClass } from '../ui';

interface TasksTabProps {
  trip: Trip;
  tasks: TaskItem[];
  onCreateTask: (payload: Partial<TaskItem>) => Promise<void>;
  onUpdateTask: (id: string, payload: Partial<TaskItem>) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

const STARTER_TASKS = [
  { title: 'Reservar alojamiento', category: 'Alojamiento' },
  { title: 'Comprar entradas y pases', category: 'Entradas' },
  { title: 'Reservar restaurantes principales', category: 'Restaurantes' },
  { title: 'Revisar documentación, pasaportes y seguro', category: 'Documentación' },
  { title: 'Preparar equipaje y adaptadores', category: 'Equipaje' },
];

const TASK_CATEGORIES = [
  'Alojamiento',
  'Transporte',
  'Entradas',
  'Restaurantes',
  'Equipaje',
  'Documentación',
  'General',
];

export const TasksTab: React.FC<TasksTabProps> = ({
  trip,
  tasks,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}) => {
  const [filter, setFilter] = useState<'todas' | 'pendientes' | 'completadas'>('todas');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDate, setQuickDate] = useState('');
  const [quickCategory, setQuickCategory] = useState('General');
  const [addingQuick, setAddingQuick] = useState(false);

  const [editing, setEditing] = useState<TaskItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editCategory, setEditCategory] = useState('General');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleting, setDeleting] = useState<TaskItem | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const completedCount = useMemo(() => tasks.filter((t) => t.completed).length, [tasks]);
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const filtered = useMemo(() => {
    return tasks
      .filter((t) =>
        filter === 'pendientes' ? !t.completed : filter === 'completadas' ? t.completed : true
      )
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (a.due_date || '9999').localeCompare(b.due_date || '9999');
      });
  }, [tasks, filter]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setAddingQuick(true);
    try {
      await onCreateTask({
        trip_id: trip.id,
        title: quickTitle.trim(),
        due_date: quickDate,
        category: quickCategory,
        completed: false,
      });
      setQuickTitle('');
      setQuickDate('');
    } finally {
      setAddingQuick(false);
    }
  };

  const handleAddStarterTasks = async () => {
    const existingLower = new Set(tasks.map((t) => t.title.toLowerCase()));
    for (const st of STARTER_TASKS) {
      if (!existingLower.has(st.title.toLowerCase())) {
        await onCreateTask({
          trip_id: trip.id,
          title: st.title,
          category: st.category,
          due_date: '',
          completed: false,
        });
      }
    }
  };

  const openEdit = (t: TaskItem) => {
    setEditing(t);
    setEditTitle(t.title);
    setEditDate(t.due_date || '');
    setEditCategory(t.category || 'General');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editTitle.trim()) return;
    setSavingEdit(true);
    try {
      await onUpdateTask(editing.id, {
        title: editTitle.trim(),
        due_date: editDate,
        category: editCategory,
      });
      setEditing(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await onDeleteTask(deleting.id);
      setDeleting(null);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Progress card */}
      <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-baseline justify-between text-xs mb-2">
            <span className="font-medium text-[#4A4D48]">Progreso de la checklist</span>
            <span className="font-semibold text-[#1F211F] tabular-nums">
              {completedCount} de {tasks.length} completadas ({pct}%)
            </span>
          </div>
          <div className="h-2 bg-[#F3F0EA] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#556B50] rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddStarterTasks}
          className="px-3.5 py-2 min-h-[40px] bg-[#FAF8F5] hover:bg-[#F3F0EA] text-[#1F211F] border border-[#DDD8CE] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Añadir tareas base de viaje
        </button>
      </div>

      {/* Inline quick add form */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-white border border-[#E6E2DA] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
      >
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Nueva tarea (ej. Comprar billetes de tren o preparar equipaje)..."
          className={`${inputClass} sm:col-span-6`}
        />
        <select
          value={quickCategory}
          onChange={(e) => setQuickCategory(e.target.value)}
          aria-label="Categoría de tarea"
          className={`${inputClass} sm:col-span-2`}
        >
          {TASK_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={quickDate}
          onChange={(e) => setQuickDate(e.target.value)}
          aria-label="Fecha límite"
          className={`${inputClass} sm:col-span-2 tabular-nums`}
        />
        <button
          type="submit"
          disabled={addingQuick || !quickTitle.trim()}
          className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] bg-[#556B50] hover:bg-[#445740] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Añadir</span>
        </button>
      </form>

      {/* Filter segmented bar */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-xl">
        {(
          [
            ['todas', `Todas (${tasks.length})`],
            ['pendientes', `Pendientes (${tasks.length - completedCount})`],
            ['completadas', `Completadas (${completedCount})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              filter === k
                ? 'bg-white text-[#1F211F] shadow-xs'
                : 'text-[#6E716B] hover:text-[#1F211F]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Checklist items */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-5 h-5" />}
          title={
            tasks.length === 0
              ? 'Checklist vacía'
              : 'No hay tareas en este apartado'
          }
          description="Añade recordatorios de reservas, documentación, entradas o equipaje para no olvidar nada antes de salir."
          actionLabel={tasks.length === 0 ? 'Cargar tareas base' : 'Ver todas'}
          onAction={() => {
            if (tasks.length === 0) handleAddStarterTasks();
            else setFilter('todas');
          }}
        />
      ) : (
        <div className="bg-white border border-[#E6E2DA] rounded-2xl divide-y divide-[#EEEAE2]">
          {filtered.map((task) => (
            <div
              key={task.id}
              className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAF8F5] transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onUpdateTask(task.id, { completed: !task.completed })}
                  aria-label={task.completed ? 'Marcar como pendiente' : 'Marcar como completada'}
                  className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                    task.completed
                      ? 'bg-[#556B50] border-[#556B50] text-white'
                      : 'border-[#CFCAC0] hover:border-[#556B50]'
                  }`}
                >
                  {task.completed && <Check className="w-3.5 h-3.5" />}
                </button>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium ${
                      task.completed ? 'line-through text-[#8E918A]' : 'text-[#1F211F]'
                    }`}
                  >
                    {task.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#6E716B] mt-0.5">
                    <span>{task.category || 'General'}</span>
                    {task.due_date && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Límite {formatDateShort(task.due_date)}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(task)}
                  aria-label={`Editar ${task.title}`}
                  className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#1F211F] hover:bg-[#F3F0EA] flex items-center justify-center"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(task)}
                  aria-label={`Eliminar ${task.title}`}
                  className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-[#6E716B] hover:text-[#B43B32] hover:bg-[#FCF3F2] flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Task Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Editar tarea"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label htmlFor="edit-task-title" className={labelClass}>
              Tarea *
            </label>
            <input
              id="edit-task-title"
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-task-cat" className={labelClass}>
                Categoría
              </label>
              <select
                id="edit-task-cat"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className={inputClass}
              >
                {TASK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-task-date" className={labelClass}>
                Fecha límite
              </label>
              <input
                id="edit-task-date"
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#4A4D48] bg-white border border-[#E6E2DA] rounded-lg hover:bg-[#F3F0EA]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#556B50] hover:bg-[#445740] rounded-lg"
            >
              {savingEdit ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar tarea"
        description={deleting ? `¿Seguro que quieres eliminar "${deleting.title}"?` : ''}
        busy={busyDelete}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
