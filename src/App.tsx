import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Board, BoardMember, BoardSummary, Column, Priority, Task, User } from '../shared/types';
import { api } from './api';
import { AuthScreen } from './components/AuthScreen';
import { ActivityReplayModal } from './components/ActivityReplayModal';
import { BoardView } from './components/BoardView';
import { BoardAccessModal } from './components/BoardAccessModal';
import { CommandPalette } from './components/CommandPalette';
import { EmptyWorkspace } from './components/EmptyWorkspace';
import { FocusView } from './components/FocusView';
import { QuickAddModal } from './components/QuickAddModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TaskDrawer } from './components/TaskDrawer';
import { TopBar } from './components/TopBar';
import { DEFAULT_FILTERS, matchesFilters, todayYmd, type Filters } from './utils/workflow';

function isInputFocused(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || (el as HTMLElement).isContentEditable;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [inviteToken] = useState(() => window.location.pathname.match(/^\/join\/([a-f0-9]{64})\/?$/i)?.[1] ?? null);
  const inviteHandled = useRef(false);
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const [boardMembers, setBoardMembers] = useState<BoardMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityRefreshKey, setActivityRefreshKey] = useState(0);
  const [inviteNotice, setInviteNotice] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  const [viewMode, setViewMode] = useState<'board' | 'focus'>(() => {
    const saved = localStorage.getItem('cadence:view');
    return saved === 'focus' ? 'focus' : 'board';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('cadence:theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'warn' } | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'warn' = 'info') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('cadence:theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('cadence:view', viewMode);
  }, [viewMode]);

  const loadBoard = useCallback(async (boardId: string) => {
    const [allBoards, fullBoard] = await Promise.all([api.listBoards(), api.getBoard(boardId)]);
    setBoards(allBoards);
    setBoard(fullBoard);
    localStorage.setItem('cadence:boardId', boardId);
  }, []);

  const refreshCurrent = useCallback(async () => {
    if (!board) return;
    await loadBoard(board.id);
  }, [board, loadBoard]);

  const loadInitialWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listBoards();
      setBoards(list);
      const savedId = localStorage.getItem('cadence:boardId');
      const target = list.find((b) => b.id === savedId) ?? list[0];
      if (target) {
        const full = await api.getBoard(target.id);
        setBoard(full);
      } else {
        setBoard(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const finishLogin = useCallback(
    async (authedUser: User) => {
      setLoading(true);
      setUser(authedUser);
      if (inviteToken && !inviteHandled.current) {
        inviteHandled.current = true;
        try {
          const result = await api.requestToJoin(inviteToken);
          const notice =
            result.status === 'pending'
              ? `Your request to join "${result.boardName}" is waiting for admin approval.`
              : `You already have access to "${result.boardName}".`;
          setInviteNotice({ text: notice, tone: 'info' });
          showToast(notice);
        } catch (err) {
          const message = (err as Error).message;
          setInviteNotice({ text: message, tone: 'error' });
          showToast(message, 'warn');
        } finally {
          window.history.replaceState({}, '', '/');
        }
      }
      await loadInitialWorkspace();
    },
    [inviteToken, loadInitialWorkspace, showToast]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { user: me } = await api.me();
        if (!active) return;
        if (me) {
          await finishLogin(me);
        } else {
          setUser(null);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [finishLogin]);

  useEffect(() => {
    if (!user || !board) return;

    let active = true;
    let hasConnected = false;
    let reconnectDelay = 1000;
    let reconnectTimer = 0;
    let refreshTimer = 0;
    let socket: WebSocket | null = null;
    const boardId = board.id;
    setBoardMembers([]);

    function scheduleBoardRefresh() {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void loadBoard(boardId).catch((err: Error) => {
          showToast(`Live update failed: ${err.message}`, 'warn');
        });
      }, 75);
    }

    function connect() {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const connection = new WebSocket(
        `${protocol}//${window.location.host}/ws?boardId=${encodeURIComponent(boardId)}`
      );
      socket = connection;
      connection.addEventListener('open', () => {
        if (hasConnected) scheduleBoardRefresh();
        hasConnected = true;
        reconnectDelay = 1000;
      });
      connection.addEventListener('message', (event) => {
        try {
          const message = JSON.parse(String(event.data)) as {
            type?: string;
            boardId?: string;
            members?: BoardMember[];
          };
          if (message.boardId !== boardId) return;
          if (message.type === 'board.presence' && Array.isArray(message.members)) {
            setBoardMembers(message.members);
          } else if (message.type === 'board.deleted') {
            void loadInitialWorkspace().catch((err: Error) => {
              showToast(`Unable to refresh workflows: ${err.message}`, 'warn');
            });
          } else if (message.type === 'board.updated') {
            setActivityRefreshKey((key) => key + 1);
            scheduleBoardRefresh();
          }
        } catch (err) {
          showToast(`Invalid live update: ${(err as Error).message}`, 'warn');
        }
      });
      connection.addEventListener('close', () => {
        if (!active) return;
        reconnectTimer = window.setTimeout(connect, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      });
      connection.addEventListener('error', () => connection.close());
    }

    connect();
    return () => {
      active = false;
      window.clearTimeout(reconnectTimer);
      window.clearTimeout(refreshTimer);
      socket?.close();
    };
  }, [board?.id, loadBoard, loadInitialWorkspace, showToast, user?.id]);

  const colMap = useMemo(
    () => new Map<string, Column>((board?.columns ?? []).map((c) => [c.id, c])),
    [board]
  );

  const filteredTasks = useMemo(() => {
    if (!board) return [];
    return board.tasks.filter((t) => matchesFilters(t, filters, colMap));
  }, [board, filters, colMap]);

  const orderedNavTasks = useMemo(() => {
    if (!board) return [];
    const colOrder = new Map(board.columns.map((c, i) => [c.id, i]));
    return [...filteredTasks].sort((a, b) => {
      const ca = colOrder.get(a.columnId) ?? 0;
      const cb = colOrder.get(b.columnId) ?? 0;
      if (ca !== cb) return ca - cb;
      return a.position - b.position;
    });
  }, [board, filteredTasks]);

  const openTask = useMemo(
    () => board?.tasks.find((t) => t.id === openTaskId) ?? null,
    [board, openTaskId]
  );

  const today = todayYmd();
  const focusCount = useMemo(() => {
    if (!board) return 0;
    return board.tasks.filter((t) => {
      const col = colMap.get(t.columnId);
      if (col?.isDone) return false;
      return t.isFocused || (t.dueDate !== null && t.dueDate <= today);
    }).length;
  }, [board, colMap, today]);

  const blockedCount = useMemo(() => {
    if (!board) return 0;
    return board.tasks.filter((t) => !colMap.get(t.columnId)?.isDone && t.isBlocked).length;
  }, [board, colMap]);

  const checkWipAfterMove = useCallback(
    (targetColumnId: string, movedTaskWasInSameCol: boolean) => {
      if (!board) return;
      const col = colMap.get(targetColumnId);
      if (!col || col.wipLimit === null || movedTaskWasInSameCol) return;
      const currentCount = board.tasks.filter((t) => t.columnId === targetColumnId).length + 1;
      if (currentCount > col.wipLimit) {
        showToast(
          `WIP limit exceeded in "${col.title}" (${currentCount}/${col.wipLimit})`,
          'warn'
        );
      } else if (currentCount === col.wipLimit) {
        showToast(`"${col.title}" reached WIP limit (${currentCount}/${col.wipLimit})`, 'info');
      }
    },
    [board, colMap, showToast]
  );

  const handleUpdateTask = useCallback(
    async (taskId: string, patch: Partial<Task>) => {
      const existing = board?.tasks.find((t) => t.id === taskId);
      if (patch.columnId && existing && patch.columnId !== existing.columnId) {
        checkWipAfterMove(patch.columnId, false);
      }
      try {
        await api.updateTask(taskId, patch);
        await refreshCurrent();
      } catch (err) {
        showToast((err as Error).message, 'warn');
      }
    },
    [board, checkWipAfterMove, refreshCurrent, showToast]
  );

  const handleTaskClaim = useCallback(
    async (taskId: string, claimed: boolean) => {
      try {
        if (claimed) await api.claimTask(taskId);
        else await api.releaseTaskClaim(taskId);
        await refreshCurrent();
      } catch (err) {
        showToast((err as Error).message, 'warn');
      }
    },
    [refreshCurrent, showToast]
  );

  const handleMoveTask = useCallback(
    async (taskId: string, targetColumnId: string, targetPosition = 0) => {
      const existing = board?.tasks.find((t) => t.id === taskId);
      if (existing) {
        checkWipAfterMove(targetColumnId, existing.columnId === targetColumnId);
      }
      try {
        await api.moveTask(taskId, targetColumnId, targetPosition);
        await refreshCurrent();
      } catch (err) {
        showToast((err as Error).message, 'warn');
      }
    },
    [board, checkWipAfterMove, refreshCurrent, showToast]
  );

  const handleMoveDirection = useCallback(
    async (task: Task, dir: -1 | 1) => {
      if (!board) return;
      const idx = board.columns.findIndex((c) => c.id === task.columnId);
      const nextCol = board.columns[idx + dir];
      if (!nextCol) return;
      const targetLen = board.tasks.filter((t) => t.columnId === nextCol.id).length;
      await handleMoveTask(task.id, nextCol.id, targetLen);
    },
    [board, handleMoveTask]
  );

  const handleQuickAddColumn = useCallback(
    async (columnId: string, title: string) => {
      if (!board) return;
      const col = colMap.get(columnId);
      if (col && col.wipLimit !== null) {
        const count = board.tasks.filter((t) => t.columnId === columnId).length + 1;
        if (count > col.wipLimit) {
          showToast(`WIP limit exceeded in "${col.title}" (${count}/${col.wipLimit})`, 'warn');
        }
      }
      const created = await api.createTask({ boardId: board.id, columnId, title });
      setSelectedTaskId(created.id);
      await refreshCurrent();
    },
    [board, colMap, refreshCurrent, showToast]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if (!user || paletteOpen || quickAddOpen || shortcutsOpen || openTaskId || isInputFocused()) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'c' || key === 'n') {
        e.preventDefault();
        setQuickAddOpen(true);
      } else if (key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (key === '1') {
        setViewMode('board');
      } else if (key === '2') {
        setViewMode('focus');
      } else if (key === 'j' || e.key === 'ArrowDown') {
        if (orderedNavTasks.length === 0) return;
        e.preventDefault();
        const idx = orderedNavTasks.findIndex((t) => t.id === selectedTaskId);
        const next = orderedNavTasks[(idx + 1) % orderedNavTasks.length];
        setSelectedTaskId(next.id);
      } else if (key === 'k' || e.key === 'ArrowUp') {
        if (orderedNavTasks.length === 0) return;
        e.preventDefault();
        const idx = orderedNavTasks.findIndex((t) => t.id === selectedTaskId);
        const next =
          orderedNavTasks[idx <= 0 ? orderedNavTasks.length - 1 : idx - 1];
        setSelectedTaskId(next.id);
      } else if (e.key === 'Enter' && selectedTaskId) {
        e.preventDefault();
        setOpenTaskId(selectedTaskId);
      } else if (key === 'f' && selectedTaskId) {
        const task = board?.tasks.find((t) => t.id === selectedTaskId);
        if (task) void handleUpdateTask(task.id, { isFocused: !task.isFocused });
      } else if (key === 'b' && selectedTaskId) {
        const task = board?.tasks.find((t) => t.id === selectedTaskId);
        if (task) void handleUpdateTask(task.id, { isBlocked: !task.isBlocked });
      } else if (key === 'h' && selectedTaskId) {
        const task = board?.tasks.find((t) => t.id === selectedTaskId);
        if (task) void handleMoveDirection(task, -1);
      } else if (key === 'l' && selectedTaskId) {
        const task = board?.tasks.find((t) => t.id === selectedTaskId);
        if (task) void handleMoveDirection(task, 1);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    board,
    handleMoveDirection,
    handleUpdateTask,
    openTaskId,
    orderedNavTasks,
    paletteOpen,
    quickAddOpen,
    selectedTaskId,
    shortcutsOpen,
    user,
  ]);

  if (authChecking) {
    return (
      <div className="h-full flex items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        Loading Cadence...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onSuccess={(authedUser) => void finishLogin(authedUser)}
      />
    );
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        Loading workspace...
      </div>
    );
  }

  if (!board) {
    return (
      <div className="h-full flex flex-col">
        <EmptyWorkspace
          notice={inviteNotice}
          onCreateBoard={async (name) => {
            const created = await api.createBoard(name);
            await loadBoard(created.id);
          }}
          onJoin={async (result) => {
            const notice =
              result.status === 'pending'
                ? `Your request to join "${result.boardName}" is waiting for admin approval.`
                : `You already have access to "${result.boardName}".`;
            setInviteNotice({ text: notice, tone: 'info' });
            if (result.status !== 'pending') await loadInitialWorkspace();
          }}
        />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <TopBar
        user={user}
        boards={boards}
        currentBoard={board}
        members={boardMembers}
        viewMode={viewMode}
        theme={theme}
        filters={filters}
        focusCount={focusCount}
        blockedCount={blockedCount}
        onSelectBoard={(id) => void loadBoard(id)}
        onCreateBoard={async (name) => {
          const created = await api.createBoard(name);
          await loadBoard(created.id);
          showToast(`Created board "${created.name}"`);
        }}
        onDeleteBoard={async (id) => {
          await api.deleteBoard(id);
          const list = await api.listBoards();
          setBoards(list);
          if (list[0]) await loadBoard(list[0].id);
        }}
        onChangeView={setViewMode}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onChangeFilters={setFilters}
        onOpenQuickAdd={() => setQuickAddOpen(true)}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onManageAccess={() => setAccessOpen(true)}
        onOpenActivity={() => setActivityOpen(true)}
        onExportBoard={() => {
          window.open(`/api/boards/${board.id}/export`, '_blank');
        }}
        onLogout={async () => {
          await api.logout();
          setUser(null);
          setBoard(null);
          setBoards([]);
          setSelectedTaskId(null);
          setOpenTaskId(null);
        }}
      />

      {viewMode === 'board' ? (
        <BoardView
          board={board}
          currentUserId={user.id}
          filteredTasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          onSelectTask={setSelectedTaskId}
          onOpenTask={setOpenTaskId}
          onToggleFocus={(task) => void handleUpdateTask(task.id, { isFocused: !task.isFocused })}
          onMoveDirection={(task, dir) => void handleMoveDirection(task, dir)}
          onMoveTask={handleMoveTask}
          onQuickAdd={handleQuickAddColumn}
          onAddColumn={async (title, wipLimit) => {
            await api.createColumn(board.id, { title, wipLimit });
            await refreshCurrent();
          }}
          onUpdateColumn={async (colId, patch) => {
            await api.updateColumn(colId, patch);
            await refreshCurrent();
          }}
          onDeleteColumn={async (colId) => {
            await api.deleteColumn(colId);
            await refreshCurrent();
          }}
        />
      ) : (
        <FocusView
          board={board}
          currentUserId={user.id}
          filteredTasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          onSelectTask={setSelectedTaskId}
          onOpenTask={setOpenTaskId}
          onUpdateTask={handleUpdateTask}
          onMoveTask={async (taskId, columnId) => {
            const targetLen = board.tasks.filter((t) => t.columnId === columnId).length;
            await handleMoveTask(taskId, columnId, targetLen);
          }}
        />
      )}

      <TaskDrawer
        task={openTask}
        currentUserId={user.id}
        columns={board.columns}
        onClose={() => setOpenTaskId(null)}
        onClaimTask={handleTaskClaim}
        onUpdateTask={handleUpdateTask}
        onDeleteTask={async (taskId) => {
          await api.deleteTask(taskId);
          if (selectedTaskId === taskId) setSelectedTaskId(null);
          await refreshCurrent();
        }}
        onAddSubtask={async (taskId, title) => {
          await api.addSubtask(taskId, title);
          await refreshCurrent();
        }}
        onToggleSubtask={async (subId, completed) => {
          await api.updateSubtask(subId, { completed });
          await refreshCurrent();
        }}
        onDeleteSubtask={async (subId) => {
          await api.deleteSubtask(subId);
          await refreshCurrent();
        }}
      />

      <QuickAddModal
        open={quickAddOpen}
        columns={board.columns}
        onClose={() => setQuickAddOpen(false)}
        onCreate={async (input: {
          columnId: string;
          title: string;
          priority: Priority;
          dueDate: string | null;
          isFocused: boolean;
          tags: string[];
        }) => {
          const created = await api.createTask({
            boardId: board.id,
            ...input,
            atTop: true,
          });
          setSelectedTaskId(created.id);
          await refreshCurrent();
        }}
      />

      <CommandPalette
        open={paletteOpen}
        board={board}
        boards={boards}
        theme={theme}
        onClose={() => setPaletteOpen(false)}
        onOpenTask={(id) => {
          setSelectedTaskId(id);
          setOpenTaskId(id);
        }}
        onSelectBoard={(id) => void loadBoard(id)}
        onChangeView={setViewMode}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenQuickAdd={() => setQuickAddOpen(true)}
        onFilterBlocked={() => setFilters((f) => ({ ...f, blockedOnly: true }))}
        onFilterFocused={() => setFilters((f) => ({ ...f, focusedOnly: true }))}
        onClearFilters={() => setFilters(DEFAULT_FILTERS)}
        onExportBoard={() => window.open(`/api/boards/${board.id}/export`, '_blank')}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      {accessOpen && (
        <BoardAccessModal
          board={board}
          onClose={() => setAccessOpen(false)}
          onRequestsChanged={() => loadBoard(board.id)}
        />
      )}
      {activityOpen && (
        <ActivityReplayModal
          board={board}
          refreshKey={activityRefreshKey}
          onClose={() => setActivityOpen(false)}
        />
      )}

      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-lg ${
            toast.tone === 'warn'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300 backdrop-blur-md'
              : 'border-[var(--border-strong)]'
          }`}
          style={
            toast.tone === 'info'
              ? {
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }
              : undefined
          }
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default App;
