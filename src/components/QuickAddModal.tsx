import { useEffect, useState } from 'react';
import { Star, X } from 'lucide-react';
import type { Column, Priority } from '../../shared/types';
import { offsetYmd, PRIORITY_META, todayYmd } from '../utils/workflow';

interface QuickAddModalProps {
  open: boolean;
  columns: Column[];
  onClose: () => void;
  onCreate: (input: {
    columnId: string;
    title: string;
    priority: Priority;
    dueDate: string | null;
    isFocused: boolean;
    tags: string[];
  }) => Promise<void>;
}

const PRIORITIES: Priority[] = ['urgent', 'high', 'medium', 'low'];

export function QuickAddModal({ open, columns, onClose, onCreate }: QuickAddModalProps) {
  const [title, setTitle] = useState('');
  const [columnId, setColumnId] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState<string>('');
  const [isFocused, setIsFocused] = useState(false);
  const [tagsRaw, setTagsRaw] = useState('');

  useEffect(() => {
    if (open) {
      setTitle('');
      setColumnId(columns[0]?.id ?? '');
      setPriority('medium');
      setDueDate('');
      setIsFocused(false);
      setTagsRaw('');
    }
  }, [open, columns]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || !columnId) return;
    const tags = tagsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await onCreate({
      columnId,
      title: trimmed,
      priority,
      dueDate: dueDate || null,
      isFocused,
      tags,
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4">
      <div className="fixed inset-0 bg-black/35 backdrop-blur-[1px]" onClick={onClose} />
      <form
        role="dialog"
        aria-modal="true"
        aria-label="New Task"
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
        className="relative z-10 w-full max-w-md rounded-xl border p-4 space-y-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-modal)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            New Task
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--bg-muted)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs to get done?"
          className="w-full text-[15px] font-medium bg-transparent outline-none border-b pb-2"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        />

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
              Column
            </label>
            <select
              value={columnId}
              onChange={(e) => setColumnId(e.target.value)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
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
          </div>

          <div>
            <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_META[p].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-md border px-2.5 py-1 text-xs outline-none"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
          <button
            type="button"
            onClick={() => setDueDate(todayYmd())}
            className="px-2 py-1 rounded border text-[11px] hover:bg-[var(--bg-muted)]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setDueDate(offsetYmd(1))}
            className="px-2 py-1 rounded border text-[11px] hover:bg-[var(--bg-muted)]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            Tomorrow
          </button>
          <button
            type="button"
            onClick={() => setIsFocused((v) => !v)}
            className={`ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-medium ${
              isFocused
                ? 'border-amber-500/40 bg-amber-500/12 text-amber-600 dark:text-amber-400'
                : 'hover:bg-[var(--bg-muted)]'
            }`}
            style={
              !isFocused
                ? { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                : undefined
            }
          >
            <Star className="w-3 h-3" fill={isFocused ? 'currentColor' : 'none'} />
            Focus
          </button>
        </div>

        <input
          value={tagsRaw}
          onChange={(e) => setTagsRaw(e.target.value)}
          placeholder="Optional tags (comma-separated, e.g. API, UI)"
          className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        />

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-muted)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Create Task
          </button>
        </div>
      </form>
    </div>
  );
}
