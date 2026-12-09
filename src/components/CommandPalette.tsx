import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Download,
  Kanban,
  ListTodo,
  Moon,
  Plus,
  Search,
  Star,
  Sun,
} from 'lucide-react';
import type { Board, BoardSummary } from '../../shared/types';
import { PRIORITY_META } from '../utils/workflow';

interface CommandPaletteProps {
  open: boolean;
  board: Board | null;
  boards: BoardSummary[];
  theme: 'light' | 'dark';
  onClose: () => void;
  onOpenTask: (taskId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onChangeView: (view: 'board' | 'focus') => void;
  onToggleTheme: () => void;
  onOpenQuickAdd: () => void;
  onFilterBlocked: () => void;
  onFilterFocused: () => void;
  onClearFilters: () => void;
  onExportBoard: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Tasks' | 'Boards';
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({
  open,
  board,
  boards,
  theme,
  onClose,
  onOpenTask,
  onSelectBoard,
  onChangeView,
  onToggleTheme,
  onOpenQuickAdd,
  onFilterBlocked,
  onFilterFocused,
  onClearFilters,
  onExportBoard,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: 'act-new',
        group: 'Actions',
        label: 'Create new task',
        hint: 'C',
        icon: <Plus className="w-4 h-4" />,
        run: () => {
          onClose();
          onOpenQuickAdd();
        },
      },
      {
        id: 'act-board',
        group: 'Actions',
        label: 'Switch to Board view',
        hint: '1',
        icon: <Kanban className="w-4 h-4" />,
        run: () => {
          onChangeView('board');
          onClose();
        },
      },
      {
        id: 'act-focus',
        group: 'Actions',
        label: 'Switch to My Focus view',
        hint: '2',
        icon: <ListTodo className="w-4 h-4" />,
        run: () => {
          onChangeView('focus');
          onClose();
        },
      },
      {
        id: 'act-blocked',
        group: 'Actions',
        label: 'Filter: Show Blocked tasks only',
        icon: <AlertOctagon className="w-4 h-4 text-rose-500" />,
        run: () => {
          onFilterBlocked();
          onClose();
        },
      },
      {
        id: 'act-focused',
        group: 'Actions',
        label: 'Filter: Show Focused tasks only',
        icon: <Star className="w-4 h-4 text-amber-500" />,
        run: () => {
          onFilterFocused();
          onClose();
        },
      },
      {
        id: 'act-clear',
        group: 'Actions',
        label: 'Clear all filters',
        icon: <Search className="w-4 h-4" />,
        run: () => {
          onClearFilters();
          onClose();
        },
      },
      {
        id: 'act-theme',
        group: 'Actions',
        label: `Switch to ${theme === 'light' ? 'Dark' : 'Light'} theme`,
        icon: theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'act-export',
        group: 'Actions',
        label: 'Export current board as JSON',
        icon: <Download className="w-4 h-4" />,
        run: () => {
          onExportBoard();
          onClose();
        },
      },
    ];

    const colNames = new Map(board?.columns.map((c) => [c.id, c.title]) ?? []);
    const taskItems: PaletteItem[] = (board?.tasks ?? []).map((t) => ({
      id: `task-${t.id}`,
      group: 'Tasks',
      label: t.title,
      hint: `${colNames.get(t.columnId) ?? ''}${t.isBlocked ? ' · Blocked' : ''}`,
      icon: <span className={`w-2 h-2 rounded-full ${PRIORITY_META[t.priority].dotClass}`} />,
      run: () => {
        onOpenTask(t.id);
        onClose();
      },
    }));

    const boardItems: PaletteItem[] = boards
      .filter((b) => b.id !== board?.id)
      .map((b) => ({
        id: `board-${b.id}`,
        group: 'Boards',
        label: `Switch to board: ${b.name}`,
        hint: `${b.taskCount} tasks`,
        icon: <Kanban className="w-4 h-4" />,
        run: () => {
          onSelectBoard(b.id);
          onClose();
        },
      }));

    const all = [...actions, ...taskItems, ...boardItems];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 14);
    return all.filter(
      (i) => i.label.toLowerCase().includes(q) || (i.hint ?? '').toLowerCase().includes(q)
    );
  }, [
    board,
    boards,
    query,
    theme,
    onChangeView,
    onClearFilters,
    onClose,
    onExportBoard,
    onFilterBlocked,
    onFilterFocused,
    onOpenQuickAdd,
    onOpenTask,
    onSelectBoard,
    onToggleTheme,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].run();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4">
      <div className="fixed inset-0 bg-black/35 backdrop-blur-[1px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        className="relative z-10 w-full max-w-lg rounded-xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-modal)',
        }}
        onKeyDown={handleKeyDown}
      >
        <div
          className="flex items-center gap-2.5 px-3.5 py-2.5 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a task, switch views, or run a command..."
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <kbd
            className="font-mono-num text-[10px] px-1.5 py-0.5 rounded border"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No matching tasks or commands
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.run}
                  className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-[13px] transition-colors ${
                    active ? 'bg-[var(--accent-soft)]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-4 flex items-center justify-center shrink-0" style={{ color: 'var(--text-secondary)' }}>
                      {item.icon}
                    </span>
                    <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                      {item.label}
                    </span>
                  </div>
                  {item.hint && (
                    <span className="text-[11px] font-mono-num shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {item.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
