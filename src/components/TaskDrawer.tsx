import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Calendar,
  Check,
  Clock,
  Lock,
  LockOpen,
  Plus,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { Column, Priority, Task } from '../../shared/types';
import { getAgingInfo, offsetYmd, PRIORITY_META, todayYmd } from '../utils/workflow';

interface TaskDrawerProps {
  task: Task | null;
  currentUserId: string;
  columns: Column[];
  onClose: () => void;
  onClaimTask: (taskId: string, claimed: boolean) => Promise<void>;
  onUpdateTask: (taskId: string, patch: Partial<Task>) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onAddSubtask: (taskId: string, title: string) => Promise<void>;
  onToggleSubtask: (subtaskId: string, completed: boolean) => Promise<void>;
  onDeleteSubtask: (subtaskId: string) => Promise<void>;
}

const PRIORITIES: Priority[] = ['urgent', 'high', 'medium', 'low'];

export function TaskDrawer({
  task,
  currentUserId,
  columns,
  onClose,
  onClaimTask,
  onUpdateTask,
  onDeleteTask,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: TaskDrawerProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [blockedReason, setBlockedReason] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const [newTag, setNewTag] = useState('');

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setBlockedReason(task.blockedReason);
      setNewSubtask('');
      setNewTag('');
    }
  }, [task?.id, task?.lockedByUserId]);

  useEffect(() => {
    if (!task) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, onClose]);

  if (!task) return null;

  const currentCol = columns.find((c) => c.id === task.columnId);
  const aging = getAgingInfo(task.enteredColumnAt, Boolean(currentCol?.isDone));
  const doneSubs = task.subtasks.filter((s) => s.completed).length;
  const isFrozenByOther = Boolean(
    task.lockedByUserId && task.lockedByUserId !== currentUserId
  );

  async function saveTitle() {
    const trimmed = title.trim();
    if (trimmed && trimmed !== task!.title) {
      await onUpdateTask(task!.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(task!.title);
    }
  }

  async function saveDescription() {
    if (description !== task!.description) {
      await onUpdateTask(task!.id, { description });
    }
  }

  async function saveBlockedReason() {
    if (blockedReason !== task!.blockedReason) {
      await onUpdateTask(task!.id, { blockedReason });
    }
  }

  async function handleAddSubtask(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newSubtask.trim();
    if (!trimmed) return;
    setNewSubtask('');
    await onAddSubtask(task!.id, trimmed);
  }

  async function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newTag.trim();
    if (!trimmed) return;
    setNewTag('');
    if (!task!.tags.includes(trimmed)) {
      await onUpdateTask(task!.id, { tags: [...task!.tags, trimmed] });
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside
        className="relative z-50 w-full max-w-[500px] h-full border-l flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-modal)',
        }}
      >
        {/* Top bar */}
        <div
          className="px-5 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <select
              value={task.columnId}
              onChange={(e) => void onUpdateTask(task.id, { columnId: e.target.value })}
              disabled={isFrozenByOther}
              className="rounded-md border px-2.5 py-1 text-xs font-medium outline-none cursor-pointer focus:border-[var(--accent)]"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            {aging.days > 0 && !currentCol?.isDone && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-mono-num px-2 py-0.5 rounded ${
                  aging.level === 'stale'
                    ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                    : aging.level === 'warm'
                      ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                      : ''
                }`}
                style={
                  aging.level === 'none'
                    ? { backgroundColor: 'var(--bg-muted)', color: 'var(--text-muted)' }
                    : undefined
                }
              >
                <Clock className="w-3 h-3" />
                {aging.days}d in {currentCol?.title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onClaimTask(task.id, !task.lockedByUserId)}
              disabled={isFrozenByOther}
              className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
              style={{
                borderColor: task.lockedByUserId === currentUserId ? 'var(--accent)' : 'var(--border-subtle)',
                color: task.lockedByUserId === currentUserId ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title={task.lockedByUserId === currentUserId ? 'Release task' : 'Freeze task for yourself'}
            >
              {task.lockedByUserId === currentUserId ? (
                <LockOpen className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              {task.lockedByUserId === currentUserId ? 'Release' : 'Work on this'}
            </button>
            <button
              type="button"
              onClick={() => void onUpdateTask(task.id, { isFocused: !task.isFocused })}
              disabled={isFrozenByOther}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
                task.isFocused
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  : 'border-[var(--border-subtle)] hover:bg-[var(--bg-muted)]'
              }`}
              style={!task.isFocused ? { color: 'var(--text-secondary)' } : undefined}
            >
              <Star className="w-3.5 h-3.5" fill={task.isFocused ? 'currentColor' : 'none'} />
              {task.isFocused ? 'Focused' : 'Focus'}
            </button>

            <button
              type="button"
              onClick={async () => {
                await onDeleteTask(task.id);
                onClose();
              }}
              disabled={isFrozenByOther}
              title="Delete task"
              className="p-1.5 rounded-md hover:bg-rose-500/10 text-[var(--text-muted)] hover:text-rose-500 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              className="p-1.5 rounded-md hover:bg-[var(--bg-muted)] transition-colors"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        {isFrozenByOther && (
          <div className="mx-5 mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            Frozen by <strong>{task.lockedByName ?? 'another member'}</strong>. You can view this task, but only they can edit it or release it.
          </div>
        )}
        <fieldset
          disabled={isFrozenByOther}
          className="m-0 min-h-0 flex-1 overflow-y-auto border-0 p-0 disabled:cursor-not-allowed"
        >
        <div className="px-5 py-4 space-y-5">
          {/* Editable Title */}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => void saveTitle()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            className="w-full text-lg font-semibold bg-transparent outline-none rounded px-1 -mx-1 focus:ring-2 focus:ring-[var(--accent-soft)]"
            style={{ color: 'var(--text-primary)' }}
          />

          {/* Blocked Guardrail Toggle */}
          <div
            className={`rounded-lg border p-3 transition-colors ${
              task.isBlocked ? 'bg-rose-500/8 border-rose-500/30' : ''
            }`}
            style={
              !task.isBlocked
                ? { backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)' }
                : undefined
            }
          >
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={task.isBlocked}
                  onChange={(e) =>
                    void onUpdateTask(task.id, {
                      isBlocked: e.target.checked,
                      blockedReason,
                    })
                  }
                  className="rounded accent-rose-500"
                />
                <AlertOctagon
                  className={`w-4 h-4 ${
                    task.isBlocked ? 'text-rose-500' : 'text-[var(--text-muted)]'
                  }`}
                />
                <span style={{ color: task.isBlocked ? '#e11d48' : 'var(--text-secondary)' }}>
                  Mark as Blocked
                </span>
              </label>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Shortcut: B
              </span>
            </div>
            {task.isBlocked && (
              <input
                value={blockedReason}
                onChange={(e) => setBlockedReason(e.target.value)}
                onBlur={() => void saveBlockedReason()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                placeholder="Why is this blocked? (e.g. Waiting on design sign-off)"
                className="mt-2 w-full rounded-md border px-2.5 py-1.5 text-xs outline-none focus:border-rose-500"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'rgba(244, 63, 94, 0.35)',
                  color: 'var(--text-primary)',
                }}
              />
            )}
          </div>

          {/* Priority & Due Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Priority
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRIORITIES.map((p) => {
                  const meta = PRIORITY_META[p];
                  const active = task.priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => void onUpdateTask(task.id, { priority: p })}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-all ${
                        active
                          ? `${meta.badgeClass} ring-1 ring-current`
                          : 'border-[var(--border-subtle)] hover:bg-[var(--bg-muted)]'
                      }`}
                      style={!active ? { color: 'var(--text-secondary)' } : undefined}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Due date
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1 min-w-[135px]">
                  <Calendar
                    className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="date"
                    value={task.dueDate ?? ''}
                    onChange={(e) =>
                      void onUpdateTask(task.id, { dueDate: e.target.value || null })
                    }
                    className="w-full rounded-md border pl-8 pr-2 py-1 text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-app)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void onUpdateTask(task.id, { dueDate: todayYmd() })}
                  className="px-2 py-1 rounded border text-[11px] font-medium hover:bg-[var(--bg-muted)]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => void onUpdateTask(task.id, { dueDate: offsetYmd(1) })}
                  className="px-2 py-1 rounded border text-[11px] font-medium hover:bg-[var(--bg-muted)]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  +1d
                </button>
                {task.dueDate && (
                  <button
                    type="button"
                    onClick={() => void onUpdateTask(task.id, { dueDate: null })}
                    title="Clear due date"
                    className="p-1 rounded hover:bg-[var(--bg-muted)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Tags */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
              Tags
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {task.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md font-medium"
                  style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' }}
                >
                  <Tag className="w-3 h-3" />
                  {tag}
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateTask(task.id, {
                        tags: task.tags.filter((t) => t !== tag),
                      })
                    }
                    className="hover:text-rose-500 ml-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <form onSubmit={handleAddTag} className="inline-flex">
                <input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="+ tag"
                  className="w-24 rounded-md border border-dashed px-2 py-0.5 text-xs bg-transparent outline-none focus:border-[var(--accent)]"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                />
              </form>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
              Notes
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => void saveDescription()}
              placeholder="Add context, links, or acceptance notes..."
              className="w-full rounded-lg border px-3 py-2 text-[13px] leading-relaxed outline-none resize-y focus:border-[var(--accent)]"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {/* Subtasks */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Subtasks {task.subtasks.length > 0 ? `(${doneSubs}/${task.subtasks.length})` : ''}
              </label>
            </div>

            <div className="space-y-1.5">
              {task.subtasks.map((sub) => (
                <div
                  key={sub.id}
                  className="group flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void onToggleSubtask(sub.id, !sub.completed)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                        sub.completed
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {sub.completed && <Check className="w-3 h-3" />}
                    </span>
                    <span
                      className={`text-[13px] truncate ${sub.completed ? 'line-through' : ''}`}
                      style={{ color: sub.completed ? 'var(--text-muted)' : 'var(--text-primary)' }}
                    >
                      {sub.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteSubtask(sub.id)}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-rose-500 transition-opacity"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <form onSubmit={handleAddSubtask} className="flex items-center gap-2 pt-1">
                <input
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Add a subtask..."
                  className="flex-1 rounded-md border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-muted)]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>
            </div>
          </div>
        </div>
        </fieldset>
      </aside>
    </div>
  );
}
