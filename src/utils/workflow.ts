import type { Column, Priority, Task } from '../../shared/types';

export interface Filters {
  query: string;
  priority: Priority | 'all';
  due: 'all' | 'overdue' | 'today' | 'week';
  blockedOnly: boolean;
  focusedOnly: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  query: '',
  priority: 'all',
  due: 'all',
  blockedOnly: false,
  focusedOnly: false,
};

export const PRIORITY_META: Record<
  Priority,
  { label: string; rank: number; dotClass: string; badgeClass: string }
> = {
  urgent: {
    label: 'Urgent',
    rank: 0,
    dotClass: 'bg-rose-500',
    badgeClass: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/25',
  },
  high: {
    label: 'High',
    rank: 1,
    dotClass: 'bg-amber-500',
    badgeClass: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
  },
  medium: {
    label: 'Medium',
    rank: 2,
    dotClass: 'bg-indigo-500',
    badgeClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/25',
  },
  low: {
    label: 'Low',
    rank: 3,
    dotClass: 'bg-slate-400',
    badgeClass: 'text-slate-600 dark:text-slate-400 bg-slate-500/10 border-slate-500/25',
  },
};

export function todayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetYmd(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getAgingInfo(
  enteredColumnAt: string,
  isDone: boolean
): { days: number; level: 'none' | 'warm' | 'stale'; label: string } {
  if (isDone) return { days: 0, level: 'none', label: '' };
  const diffMs = Date.now() - new Date(enteredColumnAt).getTime();
  const days = Math.max(0, Math.floor(diffMs / 86400000));
  if (days >= 7) {
    return { days, level: 'stale', label: `${days}d stale` };
  }
  if (days >= 3) {
    return { days, level: 'warm', label: `${days}d` };
  }
  return { days, level: 'none', label: days > 0 ? `${days}d` : '' };
}

export function getDueInfo(
  dueDate: string | null,
  isDone: boolean
): { label: string; status: 'overdue' | 'today' | 'soon' | 'future' | 'done' | null } {
  if (!dueDate) return { label: '', status: null };
  const today = todayYmd();
  const parsed = new Date(`${dueDate}T00:00:00`);
  const shortDate = parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  if (isDone) return { label: shortDate, status: 'done' };
  if (dueDate < today) return { label: `Overdue · ${shortDate}`, status: 'overdue' };
  if (dueDate === today) return { label: 'Today', status: 'today' };

  const weekOut = offsetYmd(7);
  if (dueDate <= weekOut) return { label: shortDate, status: 'soon' };
  return { label: shortDate, status: 'future' };
}

export function hasActiveFilters(filters: Filters): boolean {
  return (
    filters.query.trim().length > 0 ||
    filters.priority !== 'all' ||
    filters.due !== 'all' ||
    filters.blockedOnly ||
    filters.focusedOnly
  );
}

export function matchesFilters(task: Task, filters: Filters, colMap: Map<string, Column>): boolean {
  const q = filters.query.trim().toLowerCase();
  if (q) {
    const inTitle = task.title.toLowerCase().includes(q);
    const inDesc = task.description.toLowerCase().includes(q);
    const inTags = task.tags.some((t) => t.toLowerCase().includes(q));
    const inReason = task.blockedReason.toLowerCase().includes(q);
    if (!inTitle && !inDesc && !inTags && !inReason) return false;
  }

  if (filters.priority !== 'all' && task.priority !== filters.priority) return false;
  if (filters.blockedOnly && !task.isBlocked) return false;
  if (filters.focusedOnly && !task.isFocused) return false;

  if (filters.due !== 'all') {
    const col = colMap.get(task.columnId);
    const isDone = Boolean(col?.isDone);
    if (isDone) return false;
    const today = todayYmd();
    if (!task.dueDate) return false;
    if (filters.due === 'overdue' && !(task.dueDate < today)) return false;
    if (filters.due === 'today' && task.dueDate !== today) return false;
    if (filters.due === 'week') {
      const weekEnd = offsetYmd(7);
      if (task.dueDate > weekEnd) return false;
    }
  }

  return true;
}
