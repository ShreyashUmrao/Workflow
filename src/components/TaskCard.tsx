import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertOctagon,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  LockKeyhole,
  Star,
} from 'lucide-react';
import type { Column, Task } from '../../shared/types';
import { getAgingInfo, getDueInfo, PRIORITY_META } from '../utils/workflow';

interface TaskCardProps {
  task: Task;
  column: Column;
  isSelected: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  currentUserId: string;
  isOverlay?: boolean;
  onSelect: (taskId: string) => void;
  onOpen: (taskId: string) => void;
  onToggleFocus: (task: Task) => void;
  onMoveDirection: (task: Task, dir: -1 | 1) => void;
}

export function TaskCard({
  task,
  column,
  isSelected,
  canMoveLeft,
  canMoveRight,
  currentUserId,
  isOverlay = false,
  onSelect,
  onOpen,
  onToggleFocus,
  onMoveDirection,
}: TaskCardProps) {
  const isFrozenByOther = Boolean(
    task.lockedByUserId && task.lockedByUserId !== currentUserId
  );
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', task },
    disabled: isOverlay || isFrozenByOther,
  });

  const style = isOverlay
    ? undefined
    : {
        transform: CSS.Transform.toString(transform),
        transition,
      };

  const priority = PRIORITY_META[task.priority];
  const aging = getAgingInfo(task.enteredColumnAt, column.isDone);
  const due = getDueInfo(task.dueDate, column.isDone);
  const totalSubs = task.subtasks.length;
  const doneSubs = task.subtasks.filter((s) => s.completed).length;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => {
        onSelect(task.id);
        onOpen(task.id);
      }}
      data-task-id={task.id}
      className={`group relative rounded-lg border px-3 py-2.5 select-none transition-all cursor-pointer ${
        isDragging ? 'opacity-35' : 'opacity-100'
      } ${
        isSelected
          ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
      } ${column.isDone ? 'opacity-75' : ''}`}
      // inline bg & shadow via CSS vars
      aria-label={task.title}
    >
      <div
        className="absolute inset-0 rounded-lg pointer-events-none"
        style={{
          backgroundColor: 'var(--bg-card)',
          boxShadow: isOverlay ? 'var(--shadow-card-hover)' : 'var(--shadow-card)',
          zIndex: -1,
        }}
      />

      {/* Top metadata row */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span
            className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border border-transparent"
            style={{ color: 'var(--text-secondary)' }}
            title={`Priority: ${priority.label}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${priority.dotClass}`} />
            {(task.priority === 'urgent' || task.priority === 'high') && (
              <span>{priority.label}</span>
            )}
          </span>

          {task.tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="text-[11px] px-1.5 py-0.5 rounded font-medium truncate max-w-[84px]"
              style={{
                backgroundColor: 'var(--bg-muted)',
                color: 'var(--text-secondary)',
              }}
            >
              {tag}
            </span>
          ))}
          {task.tags.length > 2 && (
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              +{task.tags.length - 2}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {aging.level !== 'none' && (
            <span
              className={`inline-flex items-center gap-0.5 text-[10px] font-mono-num px-1.5 py-0.5 rounded font-medium ${
                aging.level === 'stale'
                  ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                  : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
              }`}
              title={`Sitting in "${column.title}" for ${aging.days} days`}
            >
              <Clock className="w-2.5 h-2.5" />
              {aging.label}
            </span>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFocus(task);
            }}
            disabled={isFrozenByOther}
            title={task.isFocused ? 'Remove from Focus (F)' : 'Pin to Focus (F)'}
            className={`p-1 rounded transition-colors ${
              task.isFocused
                ? 'text-amber-500'
                : 'text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:text-amber-500'
            }`}
          >
            <Star className="w-3.5 h-3.5" fill={task.isFocused ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      {/* Title */}
      <div
        className={`text-[13.5px] font-medium leading-snug line-clamp-2 ${
          column.isDone ? 'line-through' : ''
        }`}
        style={{ color: column.isDone ? 'var(--text-muted)' : 'var(--text-primary)' }}
      >
        {task.title}
      </div>

      {task.lockedByName && (
        <div
          className="mt-1.5 flex items-center gap-1 text-[10px]"
          style={{ color: isFrozenByOther ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          <LockKeyhole className="h-3 w-3 shrink-0" />
          <span className="truncate">Working on: {task.lockedByName}</span>
        </div>
      )}

      {/* Blocked badge */}
      {task.isBlocked && (
        <div className="mt-2 flex items-start gap-1.5 rounded-md px-2 py-1 text-[11px] bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
          <AlertOctagon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="line-clamp-2">
            <strong className="font-semibold">Blocked:</strong>{' '}
            {task.blockedReason || 'Needs attention'}
          </span>
        </div>
      )}

      {/* Footer row */}
      {(due.status || totalSubs > 0 || canMoveLeft || canMoveRight) && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {due.status && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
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

            {totalSubs > 0 && (
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-mono-num"
                style={{
                  color: doneSubs === totalSubs ? '#10b981' : 'var(--text-muted)',
                }}
              >
                <CheckSquare className="w-3 h-3" />
                {doneSubs}/{totalSubs}
                <span
                  className="w-8 h-1 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-muted)' }}
                >
                  <span
                    className="block h-full rounded-full transition-all"
                    style={{
                      width: `${Math.round((doneSubs / totalSubs) * 100)}%`,
                      backgroundColor: doneSubs === totalSubs ? '#10b981' : 'var(--accent)',
                    }}
                  />
                </span>
              </span>
            )}
          </div>

          {!isOverlay && (
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
              {canMoveLeft && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveDirection(task, -1);
                  }}
                  title="Move left (H)"
                  className="p-0.5 rounded hover:bg-[var(--bg-muted)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              )}
              {canMoveRight && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveDirection(task, 1);
                  }}
                  title="Move right (L)"
                  className="p-0.5 rounded hover:bg-[var(--bg-muted)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
