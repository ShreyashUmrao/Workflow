import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { AlertTriangle, CheckCircle2, MoreHorizontal, Plus, Trash2, X } from 'lucide-react';
import type { Column, Task } from '../../shared/types';
import { TaskCard } from './TaskCard';

interface ColumnViewProps {
  column: Column;
  tasks: Task[];
  totalColumnCount: number;
  columnIndex: number;
  totalColumns: number;
  selectedTaskId: string | null;
  currentUserId: string;
  onSelectTask: (taskId: string) => void;
  onOpenTask: (taskId: string) => void;
  onToggleFocus: (task: Task) => void;
  onMoveDirection: (task: Task, dir: -1 | 1) => void;
  onQuickAdd: (columnId: string, title: string) => Promise<void>;
  onUpdateColumn: (
    columnId: string,
    patch: { title?: string; wipLimit?: number | null; isDone?: boolean }
  ) => Promise<void>;
  onDeleteColumn: (columnId: string) => Promise<void>;
}

export function ColumnView({
  column,
  tasks,
  totalColumnCount,
  columnIndex,
  totalColumns,
  selectedTaskId,
  currentUserId,
  onSelectTask,
  onOpenTask,
  onToggleFocus,
  onMoveDirection,
  onQuickAdd,
  onUpdateColumn,
  onDeleteColumn,
}: ColumnViewProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: 'column', column },
  });

  const [isAdding, setIsAdding] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [showSettings, setShowSettings] = useState(false);

  const [editTitle, setEditTitle] = useState(column.title);
  const [editWip, setEditWip] = useState(column.wipLimit === null ? '' : String(column.wipLimit));
  const [editIsDone, setEditIsDone] = useState(column.isDone);

  const isAtWip = column.wipLimit !== null && totalColumnCount === column.wipLimit;
  const isOverWip = column.wipLimit !== null && totalColumnCount > column.wipLimit;

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draftTitle.trim();
    if (!trimmed) return;
    setDraftTitle('');
    await onQuickAdd(column.id, trimmed);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const parsedWip = editWip.trim() === '' ? null : Math.max(1, Number(editWip));
    await onUpdateColumn(column.id, {
      title: editTitle.trim() || column.title,
      wipLimit: Number.isNaN(parsedWip) ? null : parsedWip,
      isDone: editIsDone,
    });
    setShowSettings(false);
  }

  return (
    <section
      className="flex flex-col w-[288px] shrink-0 max-h-full rounded-xl border transition-colors"
      style={{
        backgroundColor: 'var(--bg-column)',
        borderColor: isOver ? 'var(--accent)' : 'var(--border-subtle)',
      }}
    >
      {/* Column Header */}
      <div className="relative px-3 pt-3 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {column.isDone && (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          )}
          <h2
            className="text-[13px] font-semibold truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {column.title}
          </h2>

          {/* Count + WIP badge */}
          <span
            className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-md font-medium ${
              isOverWip
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                : isAtWip
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                  : ''
            }`}
            style={
              !isOverWip && !isAtWip
                ? { backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' }
                : undefined
            }
            title={
              column.wipLimit !== null
                ? `WIP Limit: ${totalColumnCount} of ${column.wipLimit}`
                : `${totalColumnCount} tasks`
            }
          >
            {column.wipLimit !== null ? `${totalColumnCount}/${column.wipLimit}` : totalColumnCount}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsAdding(true);
            }}
            title={`Add task to ${column.title}`}
            className="p-1 rounded-md hover:bg-[var(--bg-muted)] transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setEditTitle(column.title);
              setEditWip(column.wipLimit === null ? '' : String(column.wipLimit));
              setEditIsDone(column.isDone);
              setShowSettings((v) => !v);
            }}
            title="Column settings & WIP limit"
            className="p-1 rounded-md hover:bg-[var(--bg-muted)] transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* Column Settings Popover */}
        {showSettings && (
          <div
            className="absolute right-2 top-10 z-30 w-64 rounded-lg border p-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-modal)',
            }}
          >
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Column settings
              </span>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="p-0.5 rounded hover:bg-[var(--bg-muted)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <form onSubmit={handleSaveSettings} className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Title
                </label>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  WIP limit (blank = unlimited)
                </label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  placeholder="e.g. 3"
                  value={editWip}
                  onChange={(e) => setEditWip(e.target.value)}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono-num outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={editIsDone}
                  onChange={(e) => setEditIsDone(e.target.checked)}
                  className="rounded accent-[var(--accent)]"
                />
                Mark as Done column (stops aging)
              </label>

              <div className="flex items-center justify-between pt-1">
                {totalColumns > 1 ? (
                  <button
                    type="button"
                    onClick={async () => {
                      setShowSettings(false);
                      await onDeleteColumn(column.id);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-rose-500 hover:text-rose-600 font-medium"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* WIP guardrail notice */}
      {(isOverWip || isAtWip) && (
        <div
          className={`mx-3 mb-2 flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] ${
            isOverWip
              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isOverWip
              ? `Over WIP limit (${totalColumnCount}/${column.wipLimit})`
              : `WIP limit reached (${totalColumnCount}/${column.wipLimit})`}
          </span>
        </div>
      )}

      {/* Inline quick-add form */}
      {isAdding && (
        <form onSubmit={handleAddSubmit} className="px-2.5 pb-2">
          <div
            className="rounded-lg border p-2"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--accent)',
            }}
          >
            <input
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsAdding(false);
                  setDraftTitle('');
                }
              }}
              placeholder="Task title... (Enter to add)"
              className="w-full text-[13px] bg-transparent outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            <div className="mt-2 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setDraftTitle('');
                }}
                className="px-2 py-1 rounded text-[11px] font-medium hover:bg-[var(--bg-muted)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 rounded text-[11px] font-medium text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                Add
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Droppable Tasks List */}
      <div ref={setNodeRef} className="flex-1 overflow-y-auto px-2.5 pb-2.5 space-y-2 min-h-[120px]">
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              column={column}
              isSelected={selectedTaskId === task.id}
              canMoveLeft={columnIndex > 0 && (!task.lockedByUserId || task.lockedByUserId === currentUserId)}
              canMoveRight={columnIndex < totalColumns - 1 && (!task.lockedByUserId || task.lockedByUserId === currentUserId)}
              currentUserId={currentUserId}
              onSelect={onSelectTask}
              onOpen={onOpenTask}
              onToggleFocus={onToggleFocus}
              onMoveDirection={onMoveDirection}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && !isAdding && (
          <div
            className="rounded-lg border border-dashed py-6 text-center text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            Drop cards here or click +
          </div>
        )}
      </div>

      {/* Bottom quick-add trigger */}
      {!isAdding && (
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="mx-2.5 mb-2.5 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-muted)] transition-colors"
          style={{ color: 'var(--text-muted)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          Add task
        </button>
      )}
    </section>
  );
}
