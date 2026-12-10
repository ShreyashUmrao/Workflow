import { useState } from 'react';
import {
  AlertOctagon,
  ChevronDown,
  Command,
  Download,
  History,
  HelpCircle,
  Kanban,
  ListTodo,
  LogOut,
  Moon,
  Plus,
  Search,
  Star,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { Board, BoardMember, BoardSummary, Priority, User } from '../../shared/types';
import { DEFAULT_FILTERS, hasActiveFilters, type Filters } from '../utils/workflow';

interface TopBarProps {
  user: User;
  boards: BoardSummary[];
  currentBoard: Board | null;
  members: BoardMember[];
  viewMode: 'board' | 'focus';
  theme: 'light' | 'dark';
  filters: Filters;
  focusCount: number;
  blockedCount: number;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: (name: string) => Promise<void>;
  onDeleteBoard: (boardId: string) => Promise<void>;
  onChangeView: (view: 'board' | 'focus') => void;
  onToggleTheme: () => void;
  onChangeFilters: (next: Filters) => void;
  onOpenQuickAdd: () => void;
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
  onManageAccess: () => void;
  onOpenActivity: () => void;
  onExportBoard: () => void;
  onLogout: () => Promise<void>;
}

export function TopBar({
  user,
  boards,
  currentBoard,
  members,
  viewMode,
  theme,
  filters,
  focusCount,
  blockedCount,
  onSelectBoard,
  onCreateBoard,
  onDeleteBoard,
  onChangeView,
  onToggleTheme,
  onChangeFilters,
  onOpenQuickAdd,
  onOpenPalette,
  onOpenShortcuts,
  onManageAccess,
  onOpenActivity,
  onExportBoard,
  onLogout,
}: TopBarProps) {
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');

  const userInitial = (user.name.trim()[0] || user.email[0] || 'U').toUpperCase();

  const filtered = hasActiveFilters(filters);
  const ownedBoardCount = boards.filter((board) => board.isOwner).length;
  const onlineCount = members.filter((member) => member.isOnline).length;

  async function handleCreateBoard(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newBoardName.trim();
    if (!trimmed) return;
    setNewBoardName('');
    setCreatingBoard(false);
    setBoardMenuOpen(false);
    await onCreateBoard(trimmed);
  }

  return (
    <header
      className="border-b px-3 py-2.5 flex flex-col gap-2.5 shrink-0 sm:px-5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Row 1: Brand / Board switcher / View switch / Primary actions */}
      <div className="flex items-center justify-between gap-2 flex-wrap sm:gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          {/* Brand mark */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className="w-6 h-6 rounded-md flex items-center justify-center text-white text-xs font-bold"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              C
            </div>
            <span className="text-sm font-semibold tracking-tight hidden sm:inline" style={{ color: 'var(--text-primary)' }}>
              Cadence
            </span>
          </div>

          <span style={{ color: 'var(--border-strong)' }}>/</span>

          {/* Board Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setBoardMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-[var(--bg-muted)] transition-colors"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="truncate max-w-[180px]">{currentBoard?.name ?? 'Loading...'}</span>
              <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
            </button>

            {boardMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => {
                    setBoardMenuOpen(false);
                    setCreatingBoard(false);
                  }}
                />
                <div
                  className="absolute left-0 top-9 z-40 w-64 rounded-xl border p-1.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    boxShadow: 'var(--shadow-modal)',
                  }}
                >
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Boards
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-0.5">
                    {boards.map((b) => {
                      const active = b.id === currentBoard?.id;
                      return (
                        <div
                          key={b.id}
                          className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-xs cursor-pointer ${
                            active ? 'bg-[var(--accent-soft)] font-semibold' : 'hover:bg-[var(--bg-muted)]'
                          }`}
                          style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                          onClick={() => {
                            onSelectBoard(b.id);
                            setBoardMenuOpen(false);
                          }}
                        >
                          <span className="truncate">{b.name}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {b.taskCount}
                            </span>
                            {ownedBoardCount > 1 && b.isOwner && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setBoardMenuOpen(false);
                                  void onDeleteBoard(b.id);
                                }}
                                title="Delete board"
                                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-rose-500"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-1.5 pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    {creatingBoard ? (
                      <form onSubmit={handleCreateBoard} className="p-1 space-y-1.5">
                        <input
                          autoFocus
                          value={newBoardName}
                          onChange={(e) => setNewBoardName(e.target.value)}
                          placeholder="New board name..."
                          className="w-full rounded-md border px-2 py-1 text-xs outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: 'var(--bg-app)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setCreatingBoard(false)}
                            className="px-2 py-0.5 text-[11px] rounded hover:bg-[var(--bg-muted)]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-2.5 py-0.5 text-[11px] rounded font-medium text-white"
                            style={{ backgroundColor: 'var(--accent)' }}
                          >
                            Create
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCreatingBoard(true)}
                        className="w-full flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium hover:bg-[var(--bg-muted)]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        New board
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Dual View Switcher */}
          <div
            className="inline-flex items-center rounded-lg border p-0.5"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => onChangeView('board')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'board' ? 'shadow-xs' : 'hover:text-[var(--text-primary)]'
              }`}
              style={{
                backgroundColor: viewMode === 'board' ? 'var(--bg-surface)' : 'transparent',
                color: viewMode === 'board' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <Kanban className="w-3.5 h-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => onChangeView('focus')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'focus' ? 'shadow-xs' : 'hover:text-[var(--text-primary)]'
              }`}
              style={{
                backgroundColor: viewMode === 'focus' ? 'var(--bg-surface)' : 'transparent',
                color: viewMode === 'focus' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <ListTodo className="w-3.5 h-3.5" />
              My Focus
              {focusCount > 0 && (
                <span className="font-mono-num text-[10px] px-1 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  {focusCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setMembersOpen((open) => !open)}
              aria-expanded={membersOpen}
              aria-label={`Board members: ${onlineCount} online`}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs hover:bg-[var(--bg-muted)] transition-colors"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{onlineCount} online</span>
            </button>
            {membersOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMembersOpen(false)} />
                <div
                  className="absolute right-0 top-9 z-40 w-64 rounded-xl border p-2 shadow-lg"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    boxShadow: 'var(--shadow-modal)',
                  }}
                >
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Board members
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {onlineCount} online
                    </span>
                  </div>
                  {members.length === 0 ? (
                    <p className="px-2 py-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                      Loading member presence...
                    </p>
                  ) : (
                    <ul className="max-h-64 overflow-y-auto">
                      {members.map((member) => (
                        <li key={member.userId} className="flex items-center gap-2.5 rounded-lg px-2 py-2">
                          <span
                            className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            {(member.name.trim()[0] || member.email[0] || 'U').toUpperCase()}
                            <span
                              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 ${
                                member.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                              style={{ borderColor: 'var(--bg-surface)' }}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                              {member.name}{member.userId === user.id ? ' (you)' : ''}
                            </span>
                            <span className="block text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {member.isOnline ? 'Online' : 'Offline'}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
          {currentBoard?.isOwner && (
            <button
              type="button"
              onClick={onManageAccess}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs hover:bg-[var(--bg-muted)] transition-colors"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Access</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenActivity}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs hover:bg-[var(--bg-muted)] transition-colors"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="View activity history and replay"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">History</span>
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            className="inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs hover:bg-[var(--bg-muted)] transition-colors"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            title="Command Palette (Ctrl/Cmd + K)"
          >
            <Command className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Commands</span>
            <kbd
              className="font-mono-num text-[10px] px-1 py-0.2 rounded border"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onExportBoard}
            title="Export board as JSON"
            className="p-1.5 rounded-lg border hover:bg-[var(--bg-muted)] transition-colors"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Keyboard shortcuts (?)"
            className="p-1.5 rounded-lg border hover:bg-[var(--bg-muted)] transition-colors"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            className="p-1.5 rounded-lg border hover:bg-[var(--bg-muted)] transition-colors"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:opacity-95 transition-opacity"
            style={{ backgroundColor: 'var(--accent)' }}
            title="New Task (C)"
          >
            <Plus className="w-3.5 h-3.5" />
            New Task
          </button>

          {/* User account menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((v) => !v)}
              title={`${user.name} (${user.email})`}
              aria-label="Account menu"
              className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold border hover:opacity-90 transition-opacity"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-strong)',
                color: 'var(--accent)',
              }}
            >
              {userInitial}
            </button>

            {userMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setUserMenuOpen(false)} />
                <div
                  className="absolute right-0 top-9 z-40 w-56 rounded-xl border p-1.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    boxShadow: 'var(--shadow-modal)',
                  }}
                >
                  <div className="px-2.5 py-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {user.name}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {user.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setUserMenuOpen(false);
                      await onLogout();
                    }}
                    className="mt-1 w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Lightweight Filter Bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative w-52 sm:w-64">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            value={filters.query}
            onChange={(e) => onChangeFilters({ ...filters, query: e.target.value })}
            placeholder="Filter tasks, tags, blockers..."
            className="w-full rounded-lg border pl-8 pr-7 py-1 text-xs outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
          {filters.query && (
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, query: '' })}
              className="absolute right-2 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <select
          value={filters.priority}
          onChange={(e) =>
            onChangeFilters({ ...filters, priority: e.target.value as Priority | 'all' })
          }
          aria-label="Filter by priority"
          className="rounded-lg border px-2.5 py-1 text-xs outline-none cursor-pointer focus:border-[var(--accent)]"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <option value="all">All priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={filters.due}
          onChange={(e) =>
            onChangeFilters({
              ...filters,
              due: e.target.value as Filters['due'],
            })
          }
          aria-label="Filter by due date"
          className="rounded-lg border px-2.5 py-1 text-xs outline-none cursor-pointer focus:border-[var(--accent)]"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <option value="all">Any due date</option>
          <option value="overdue">Overdue</option>
          <option value="today">Due today</option>
          <option value="week">Due this week</option>
        </select>

        <button
          type="button"
          onClick={() => onChangeFilters({ ...filters, focusedOnly: !filters.focusedOnly })}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
            filters.focusedOnly
              ? 'border-amber-500/40 bg-amber-500/12 text-amber-600 dark:text-amber-400'
              : 'hover:bg-[var(--bg-muted)]'
          }`}
          style={
            !filters.focusedOnly
              ? { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
              : undefined
          }
        >
          <Star className="w-3 h-3" fill={filters.focusedOnly ? 'currentColor' : 'none'} />
          Focused
        </button>

        <button
          type="button"
          onClick={() => onChangeFilters({ ...filters, blockedOnly: !filters.blockedOnly })}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
            filters.blockedOnly
              ? 'border-rose-500/40 bg-rose-500/12 text-rose-600 dark:text-rose-400'
              : 'hover:bg-[var(--bg-muted)]'
          }`}
          style={
            !filters.blockedOnly
              ? { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
              : undefined
          }
        >
          <AlertOctagon className="w-3 h-3" />
          Blocked {blockedCount > 0 ? `(${blockedCount})` : ''}
        </button>

        {filtered && (
          <button
            type="button"
            onClick={() => onChangeFilters(DEFAULT_FILTERS)}
            className="text-xs font-medium px-2 py-1 rounded hover:bg-[var(--bg-muted)]"
            style={{ color: 'var(--accent)' }}
          >
            Clear filters
          </button>
        )}
      </div>
    </header>
  );
}
