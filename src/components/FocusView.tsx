import { useState } from 'react';
import {
  AlertOctagon,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  LockKeyhole,
  Star,
} from 'lucide-react';
import type { Board, Column, Priority, Task } from '../../shared/types';
import { getAgingInfo, getDueInfo, PRIORITY_META, todayYmd } from '../utils/workflow';

interface FocusViewProps {
  board: Board;
  filteredTasks: Task[];
  selectedTaskId: string | null;
  currentUserId: string;
  onSelectTask: (taskId: string) => void;
  onOpenTask: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<Task>) => Promise<void>;
  onMoveTask: (taskId: string, columnId: string) => Promise<void>;
}

const PRIORITY_ORDER: Priority[] = ['urgent', 'high', 'medium', 'low'];

export function FocusView({
  board,
  filteredTasks,
  selectedTaskId,
  currentUserId,
  onSelectTask,
  onOpenTask,
  onUpdateTask,
  onMoveTask,
}: FocusViewProps) {
  const [showDone, setShowDone] = useState(false);

  const colMap = new Map<string, Column>(board.columns.map((c) => [c.id, c]));
  const today = todayYmd();

  const sortTasks = (list: Task[]) =>
    [...list].sort((a, b) => {
      const pDiff = PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority);
      if (pDiff !== 0) return pDiff;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return a.position - b.position;
    });

  const activeTasks = filteredTasks.filter((t) => !colMap.get(t.columnId)?.isDone);
  const doneTasks = filteredTasks.filter((t) => Boolean(colMap.get(t.columnId)?.isDone));

  const blockedTasks = sortTasks(activeTasks.filter((t) => t.isBlocked));
  const focusQueue = sortTasks(
    activeTasks.filter(
      (t) => !t.isBlocked && (t.isFocused || (t.dueDate !== null && t.dueDate <= today))
    )
  );
  const focusIds = new Set(focusQueue.map((t) => t.id));
  const blockedIds = new Set(blockedTasks.map((t) => t.id));
  const pipelineTasks = sortTasks(
    activeTasks.filter((t) => !focusIds.has(t.id) && !blockedIds.has(t.id))
  );

  const agingCount = activeTasks.filter(
    (t) => getAgingInfo(t.enteredColumnAt, false).level !== 'none'
  ).length;

  function cyclePriority(task: Task) {
    const idx = PRIORITY_ORDER.indexOf(task.priority);
    const next = PRIORITY_ORDER[(idx + 1) % PRIORITY_ORDER.length];
    void onUpdateTask(task.id, { priority: next });
  }

  function renderRow(task: Task) {
    const col = colMap.get(task.columnId);
    const isDone = Boolean(col?.isDone);
    const pMeta = PRIORITY_META[task.priority];
    const aging = getAgingInfo(task.enteredColumnAt, isDone);
    const due = getDueInfo(task.dueDate, isDone);
    const totalSubs = task.subtasks.length;
    const doneSubs = task.subtasks.filter((s) => s.completed).length;
    const isSelected = selectedTaskId === task.id;
    const isFrozenByOther = Boolean(
      task.lockedByUserId && task.lockedByUserId !== currentUserId
    );

    return (
      <div
        key={task.id}
        data-task-id={task.id}
        onClick={() => {
          onSelectTask(task.id);
          onOpenTask(task.id);
        }}
        className={`group flex items-center justify-between gap-3 px-3.5 py-2.5 border-b last:border-b-0 cursor-pointer transition-colors ${
          isSelected ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-card-hover)]'
        }`}
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {/* Focus star */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void onUpdateTask(task.id, { isFocused: !task.isFocused });
            }}
            disabled={isFrozenByOther}
            title={task.isFocused ? 'Remove from Focus (F)' : 'Pin to Focus (F)'}
            className={`p-1 rounded transition-colors shrink-0 ${
              task.isFocused ? 'text-amber-500' : 'text-[var(--text-muted)] hover:text-amber-500'
            }`}
          >
            <Star className="w-4 h-4" fill={task.isFocused ? 'currentColor' : 'none'} />
          </button>

          {/* Priority cycle pill */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              cyclePriority(task);
            }}
            disabled={isFrozenByOther}
            title="Click to cycle priority"
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${pMeta.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${pMeta.dotClass}`} />
            {pMeta.label}
          </button>

          {/* Title + blocked reason */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`text-[13.5px] font-medium truncate ${isDone ? 'line-through' : ''}`}
                style={{ color: isDone ? 'var(--text-muted)' : 'var(--text-primary)' }}
              >
                {task.title}
              </span>
              {task.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="hidden sm:inline-block text-[11px] px-1.5 py-0.5 rounded shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-muted)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
            {task.lockedByName && (
              <div className="mt-0.5 flex items-center gap-1 text-[10px]" style={{ color: isFrozenByOther ? 'var(--accent)' : 'var(--text-muted)' }}>
                <LockKeyhole className="h-3 w-3 shrink-0" />
                <span className="truncate">Working on: {task.lockedByName}</span>
              </div>
            )}
            {task.isBlocked && (
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                <AlertOctagon className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  Blocked: {task.blockedReason || 'Needs attention'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right metadata */}
        <div className="flex items-center gap-2.5 shrink-0">
          {task.isBlocked && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void onUpdateTask(task.id, { isBlocked: false });
              }}
              disabled={isFrozenByOther}
              className="hidden md:inline-flex text-[11px] font-medium px-2 py-0.5 rounded border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            >
              Unblock
            </button>
          )}

          {totalSubs > 0 && (
            <span
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono-num"
              style={{ color: doneSubs === totalSubs ? '#10b981' : 'var(--text-muted)' }}
            >
              <CheckSquare className="w-3 h-3" />
              {doneSubs}/{totalSubs}
            </span>
          )}

          {aging.level !== 'none' && (
            <span
              className={`hidden sm:inline-flex items-center gap-1 text-[11px] font-mono-num px-1.5 py-0.5 rounded ${
                aging.level === 'stale'
                  ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                  : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
              }`}
              title={`In ${col?.title ?? 'column'} for ${aging.days} days`}
            >
              <Clock className="w-3 h-3" />
              {aging.label}
            </span>
          )}

          {due.status && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium min-w-[68px] justify-end ${
                due.status === 'overdue'
                  ? 'text-rose-600 dark:text-rose-400'
                  : due.status === 'today'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[var(--text-muted)]'
              }`}
            >
              <Calendar className="w-3 h-3" />
              {due.label}
            </span>
          )}

          {/* Column switcher */}
          <select
            value={task.columnId}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => void onMoveTask(task.id, e.target.value)}
            disabled={isFrozenByOther}
            aria-label="Task column"
            className="rounded-md border px-2 py-1 text-[11px] font-medium outline-none cursor-pointer focus:border-[var(--accent)]"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {board.columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-5 py-5">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Daily execution pulse bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              Today & Focus
            </div>
            <div className="mt-0.5 text-lg font-semibold font-mono-num" style={{ color: 'var(--text-primary)' }}>
              {focusQueue.length}
            </div>
          </div>
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              Blocked
            </div>
            <div
              className={`mt-0.5 text-lg font-semibold font-mono-num ${
                blockedTasks.length > 0 ? 'text-rose-500' : ''
              }`}
              style={blockedTasks.length === 0 ? { color: 'var(--text-primary)' } : undefined}
            >
              {blockedTasks.length}
            </div>
          </div>
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              Aging (3d+)
            </div>
            <div
              className={`mt-0.5 text-lg font-semibold font-mono-num ${
                agingCount > 0 ? 'text-amber-500' : ''
              }`}
              style={agingCount === 0 ? { color: 'var(--text-primary)' } : undefined}
            >
              {agingCount}
            </div>
          </div>
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              Completed
            </div>
            <div className="mt-0.5 text-lg font-semibold font-mono-num text-emerald-500">
              {doneTasks.length}
            </div>
          </div>
        </div>

        {/* Section 1: Today & Focus Queue */}
        <section
          className="rounded-xl border overflow-hidden"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="px-4 py-2.5 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-500" fill="currentColor" />
              <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Focus Queue & Due Today
              </h2>
              <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
                {focusQueue.length}
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Star any task (F) or set Due = Today
            </span>
          </div>
          {focusQueue.length > 0 ? (
            <div>{focusQueue.map(renderRow)}</div>
          ) : (
            <div className="px-4 py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Nothing pinned to Focus or due today. Press <kbd className="px-1.5 py-0.5 rounded border text-[10px]">F</kbd> on any card to focus on it.
            </div>
          )}
        </section>

        {/* Section 2: Blocked */}
        {blockedTasks.length > 0 && (
          <section
            className="rounded-xl border overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'rgba(244, 63, 94, 0.35)' }}
          >
            <div
              className="px-4 py-2.5 border-b flex items-center gap-2 bg-rose-500/8"
              style={{ borderColor: 'rgba(244, 63, 94, 0.2)' }}
            >
              <AlertOctagon className="w-4 h-4 text-rose-500" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Blocked — Needs Unblocking
              </h2>
              <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400">
                {blockedTasks.length}
              </span>
            </div>
            <div>{blockedTasks.map(renderRow)}</div>
          </section>
        )}

        {/* Section 3: Active Pipeline */}
        <section
          className="rounded-xl border overflow-hidden"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="px-4 py-2.5 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Active Pipeline
              </h2>
              <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
                {pipelineTasks.length}
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Sorted by priority & due date
            </span>
          </div>
          {pipelineTasks.length > 0 ? (
            <div>{pipelineTasks.map(renderRow)}</div>
          ) : (
            <div className="px-4 py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No other active tasks matching current filters.
            </div>
          )}
        </section>

        {/* Section 4: Completed (collapsible) */}
        {doneTasks.length > 0 && (
          <section
            className="rounded-xl border overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setShowDone((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-[var(--bg-card-hover)] transition-colors"
            >
              <div className="flex items-center gap-2">
                {showDone ? (
                  <ChevronDown className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                ) : (
                  <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                )}
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Completed
                </span>
                <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
                  {doneTasks.length}
                </span>
              </div>
            </button>
            {showDone && (
              <div className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                {doneTasks.map(renderRow)}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
