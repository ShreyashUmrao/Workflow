import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type {
  Board,
  BoardActivityEvent,
  BoardMember,
  BoardSummary,
  Column,
  Priority,
  Subtask,
  Task,
  User,
} from '../shared/types.ts';
import { createRawSessionToken, hashPassword, hashSessionToken, verifyPassword } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'cadence.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS boards (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS columns (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    wip_limit INTEGER,
    is_done INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'medium',
    due_date TEXT,
    is_blocked INTEGER NOT NULL DEFAULT 0,
    blocked_reason TEXT NOT NULL DEFAULT '',
    is_focused INTEGER NOT NULL DEFAULT 0,
    tags TEXT NOT NULL DEFAULT '[]',
    entered_column_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT,
    locked_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS subtasks (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS board_members (
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('pending', 'approved')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (board_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS board_invites (
    board_id TEXT PRIMARY KEY REFERENCES boards(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS board_activity (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    actor_id TEXT,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    summary TEXT NOT NULL,
    snapshot_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_board_activity_board_created
    ON board_activity(board_id, created_at DESC);
`);

// Migrate legacy boards table if created before user_id was added
const boardCols = db.prepare('PRAGMA table_info(boards)').all() as Array<{ name: string }>;
if (!boardCols.some((c) => c.name === 'user_id')) {
  db.exec('ALTER TABLE boards ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE');
}
const taskCols = db.prepare('PRAGMA table_info(tasks)').all() as Array<{ name: string }>;
if (!taskCols.some((c) => c.name === 'locked_by_user_id')) {
  db.exec('ALTER TABLE tasks ADD COLUMN locked_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL');
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

function dateOffsetYmd(daysOffset: number): string {
  const d = new Date(Date.now() + daysOffset * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

export function seedStarterBoardForUser(userId: string) {
  const existingCount = db
    .prepare('SELECT COUNT(*) AS count FROM boards WHERE user_id = ?')
    .get(userId) as { count: number };
  if (existingCount.count > 0) return;

  const now = new Date().toISOString();
  const boardId = randomUUID();

  db.prepare('INSERT INTO boards (id, user_id, name, description, created_at) VALUES (?, ?, ?, ?, ?)').run(
    boardId,
    userId,
    'Product Workflow',
    'Focused task board with WIP guardrails, aging signals, and daily focus queue.',
    now
  );

  const colBacklog = randomUUID();
  const colInProgress = randomUUID();
  const colReview = randomUUID();
  const colDone = randomUUID();

  const insertCol = db.prepare(
    'INSERT INTO columns (id, board_id, title, position, wip_limit, is_done) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertCol.run(colBacklog, boardId, 'Backlog', 0, null, 0);
  insertCol.run(colInProgress, boardId, 'In Progress', 1, 3, 0);
  insertCol.run(colReview, boardId, 'Review', 2, 2, 0);
  insertCol.run(colDone, boardId, 'Done', 3, null, 1);

  const insertTask = db.prepare(`
    INSERT INTO tasks (
      id, board_id, column_id, position, title, description, priority, due_date,
      is_blocked, blocked_reason, is_focused, tags, entered_column_at, created_at, updated_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSub = db.prepare(
    'INSERT INTO subtasks (id, task_id, title, completed, position) VALUES (?, ?, ?, ?, ?)'
  );

  const t1 = randomUUID();
  insertTask.run(
    t1,
    boardId,
    colInProgress,
    0,
    'Ship keyboard command palette & quick triage',
    'Allow jumping to any task, toggling focus, and moving columns without touching the mouse.',
    'urgent',
    dateOffsetYmd(0),
    0,
    '',
    1,
    JSON.stringify(['UI', 'UX']),
    daysAgoIso(1),
    daysAgoIso(2),
    now,
    null
  );
  insertSub.run(randomUUID(), t1, 'Bind Cmd/Ctrl+K global shortcut', 1, 0);
  insertSub.run(randomUUID(), t1, 'Add J/K card navigation and Enter drawer', 1, 1);
  insertSub.run(randomUUID(), t1, 'Verify dark mode contrast on badges', 0, 2);

  const t2 = randomUUID();
  insertTask.run(
    t2,
    boardId,
    colInProgress,
    1,
    'Finalize webhook retry backoff policy',
    'Exponential backoff with jitter up to 5 attempts; dead-letter logging after final failure.',
    'high',
    dateOffsetYmd(1),
    1,
    'Waiting on staging API key rotation',
    1,
    JSON.stringify(['API', 'Ops']),
    daysAgoIso(5),
    daysAgoIso(6),
    now,
    null
  );
  insertSub.run(randomUUID(), t2, 'Draft retry schedule table', 1, 0);
  insertSub.run(randomUUID(), t2, 'Test against mock 503 endpoint', 0, 1);

  const t3 = randomUUID();
  insertTask.run(
    t3,
    boardId,
    colInProgress,
    2,
    'Audit onboarding empty states',
    'Make sure first-time boards explain WIP limits and Focus view in one glance.',
    'medium',
    dateOffsetYmd(3),
    0,
    '',
    0,
    JSON.stringify(['Design']),
    daysAgoIso(8),
    daysAgoIso(9),
    now,
    null
  );

  const t4 = randomUUID();
  insertTask.run(
    t4,
    boardId,
    colReview,
    0,
    'Export board snapshot as portable JSON',
    'One-click download from header and command palette for instant local backups.',
    'high',
    dateOffsetYmd(0),
    0,
    '',
    1,
    JSON.stringify(['Backend']),
    daysAgoIso(2),
    daysAgoIso(4),
    now,
    null
  );

  const t5 = randomUUID();
  insertTask.run(
    t5,
    boardId,
    colBacklog,
    0,
    'Add recurring weekly review checklist template',
    'Keep it lightweight: a 1-click button to spawn a Friday triage card.',
    'low',
    dateOffsetYmd(5),
    0,
    '',
    0,
    JSON.stringify(['Workflow']),
    daysAgoIso(2),
    daysAgoIso(2),
    now,
    null
  );

  const t6 = randomUUID();
  insertTask.run(
    t6,
    boardId,
    colBacklog,
    1,
    'Refine mobile swipe drawer ergonomics',
    'Ensure task detail panel is comfortable on narrow viewports.',
    'medium',
    null,
    0,
    '',
    0,
    JSON.stringify(['UI']),
    daysAgoIso(1),
    daysAgoIso(1),
    now,
    null
  );

  const t7 = randomUUID();
  insertTask.run(
    t7,
    boardId,
    colDone,
    0,
    'Set up local SQLite WAL persistence',
    'Zero-config local database file stored safely in ./data/cadence.db.',
    'medium',
    dateOffsetYmd(-1),
    0,
    '',
    0,
    JSON.stringify(['Backend']),
    daysAgoIso(1),
    daysAgoIso(3),
    now,
    daysAgoIso(1)
  );
}

function mapUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    createdAt: String(row.created_at),
  };
}

export function registerUser(input: { name: string; email: string; password: string }): User {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!name) throw new Error('Name is required');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Valid email is required');
  }
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    throw new Error('An account with this email already exists');
  }

  const userId = randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);

  db.prepare(
    'INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, name, email, passwordHash, now);

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  return mapUser(created);
}

export function loginUser(input: { email: string; password: string }): User | null {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.password) return null;

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;

  if (!verifyPassword(input.password, String(row.password_hash))) {
    return null;
  }
  return mapUser(row);
}

export function createSession(userId: string): string {
  const rawToken = createRawSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 30 * 86400 * 1000).toISOString();

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expiresAt, now);

  return rawToken;
}

export function getSessionUser(rawToken: string): User | null {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(
      `
      SELECT u.*, s.expires_at FROM sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (String(row.expires_at) <= new Date().toISOString()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return mapUser(row);
}

export function deleteSession(rawToken: string): void {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

function mapColumn(row: Record<string, unknown>): Column {
  return {
    id: String(row.id),
    boardId: String(row.board_id),
    title: String(row.title),
    position: Number(row.position),
    wipLimit: row.wip_limit === null || row.wip_limit === undefined ? null : Number(row.wip_limit),
    isDone: Boolean(row.is_done),
  };
}

function mapSubtask(row: Record<string, unknown>): Subtask {
  return {
    id: String(row.id),
    taskId: String(row.task_id),
    title: String(row.title),
    completed: Boolean(row.completed),
    position: Number(row.position),
  };
}

function mapTask(row: Record<string, unknown>, subtasks: Subtask[]): Task {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(String(row.tags || '[]'));
    if (Array.isArray(parsed)) tags = parsed.map(String);
  } catch {
    tags = [];
  }
  return {
    id: String(row.id),
    boardId: String(row.board_id),
    columnId: String(row.column_id),
    position: Number(row.position),
    title: String(row.title),
    description: String(row.description ?? ''),
    priority: (row.priority as Priority) || 'medium',
    dueDate: row.due_date ? String(row.due_date) : null,
    isBlocked: Boolean(row.is_blocked),
    blockedReason: String(row.blocked_reason ?? ''),
    isFocused: Boolean(row.is_focused),
    tags,
    enteredColumnAt: String(row.entered_column_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    completedAt: row.completed_at ? String(row.completed_at) : null,
    lockedByUserId: row.locked_by_user_id ? String(row.locked_by_user_id) : null,
    lockedByName: row.locked_by_name ? String(row.locked_by_name) : null,
    subtasks,
  };
}

export function canAccessBoard(boardId: string, userId: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 AS ok FROM boards b
       LEFT JOIN board_members m ON m.board_id = b.id AND m.user_id = ? AND m.status = 'approved'
       WHERE b.id = ? AND (b.user_id = ? OR m.user_id IS NOT NULL)`
    )
    .get(userId, boardId, userId);
  return Boolean(row);
}

export function isBoardAdmin(boardId: string, userId: string): boolean {
  const row = db
    .prepare('SELECT 1 AS ok FROM boards WHERE id = ? AND user_id = ?')
    .get(boardId, userId);
  return Boolean(row);
}

export function listBoardMembers(boardId: string): Omit<BoardMember, 'isOnline'>[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email FROM boards b
       INNER JOIN users u ON u.id = b.user_id
       WHERE b.id = ?
       UNION
       SELECT u.id, u.name, u.email FROM board_members m
       INNER JOIN users u ON u.id = m.user_id
       WHERE m.board_id = ? AND m.status = 'approved'
       ORDER BY name COLLATE NOCASE`
    )
    .all(boardId, boardId) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    userId: String(row.id),
    name: String(row.name),
    email: String(row.email),
  }));
}

function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createBoardInvite(boardId: string, userId: string): string | null {
  if (!isBoardAdmin(boardId, userId)) return null;
  const token = randomBytes(32).toString('hex');
  db.prepare(
    `INSERT INTO board_invites (board_id, token_hash, created_at) VALUES (?, ?, ?)
     ON CONFLICT(board_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at`
  ).run(boardId, hashInviteToken(token), new Date().toISOString());
  return token;
}

export function requestBoardJoin(
  userId: string,
  token: string
): { status: 'owner' | 'member' | 'pending'; boardName: string } | null {
  const board = db
    .prepare(
      `SELECT b.id, b.name, b.user_id
       FROM board_invites i INNER JOIN boards b ON b.id = i.board_id
       WHERE i.token_hash = ?`
    )
    .get(hashInviteToken(token)) as { id: string; name: string; user_id: string } | undefined;
  if (!board) return null;
  if (board.user_id === userId) return { status: 'owner', boardName: board.name };

  const existing = db
    .prepare('SELECT status FROM board_members WHERE board_id = ? AND user_id = ?')
    .get(board.id, userId) as { status: string } | undefined;
  if (existing?.status === 'approved') return { status: 'member', boardName: board.name };
  if (existing?.status === 'pending') return { status: 'pending', boardName: board.name };

  db.prepare(
    `INSERT INTO board_members (board_id, user_id, status, created_at) VALUES (?, ?, 'pending', ?)
     ON CONFLICT(board_id, user_id) DO UPDATE SET status = 'pending', created_at = excluded.created_at`
  ).run(board.id, userId, new Date().toISOString());
  return { status: 'pending', boardName: board.name };
}

export function listBoardJoinRequests(
  boardId: string,
  userId: string
): Array<{ userId: string; name: string; email: string; createdAt: string }> | null {
  if (!isBoardAdmin(boardId, userId)) return null;
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, m.created_at
       FROM board_members m INNER JOIN users u ON u.id = m.user_id
       WHERE m.board_id = ? AND m.status = 'pending'
       ORDER BY m.created_at ASC`
    )
    .all(boardId) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    userId: String(row.id),
    name: String(row.name),
    email: String(row.email),
    createdAt: String(row.created_at),
  }));
}

export function resolveBoardJoinRequest(
  boardId: string,
  requesterId: string,
  adminId: string,
  decision: 'approve' | 'reject'
): boolean {
  if (!isBoardAdmin(boardId, adminId)) return false;
  const result =
    decision === 'approve'
      ? db
          .prepare(
            `UPDATE board_members SET status = 'approved'
             WHERE board_id = ? AND user_id = ? AND status = 'pending'`
          )
          .run(boardId, requesterId)
      : db
          .prepare(`DELETE FROM board_members WHERE board_id = ? AND user_id = ? AND status = 'pending'`)
          .run(boardId, requesterId);
  return result.changes > 0;
}

export function isColumnOwnedBy(columnId: string, userId: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 AS ok FROM columns c
       INNER JOIN boards b ON b.id = c.board_id
       LEFT JOIN board_members m ON m.board_id = b.id AND m.user_id = ? AND m.status = 'approved'
       WHERE c.id = ? AND (b.user_id = ? OR m.user_id IS NOT NULL)`
    )
    .get(userId, columnId, userId);
  return Boolean(row);
}

export function getColumnBoardId(columnId: string): string | null {
  const row = db.prepare('SELECT board_id FROM columns WHERE id = ?').get(columnId) as
    | { board_id: string }
    | undefined;
  return row ? String(row.board_id) : null;
}

export function getTaskIdForSubtask(subtaskId: string): string | null {
  const row = db.prepare('SELECT task_id FROM subtasks WHERE id = ?').get(subtaskId) as
    | { task_id: string }
    | undefined;
  return row ? String(row.task_id) : null;
}

export function isTaskOwnedBy(taskId: string, userId: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 AS ok FROM tasks t
       INNER JOIN boards b ON b.id = t.board_id
       LEFT JOIN board_members m ON m.board_id = b.id AND m.user_id = ? AND m.status = 'approved'
       WHERE t.id = ? AND (b.user_id = ? OR m.user_id IS NOT NULL)`
    )
    .get(userId, taskId, userId);
  return Boolean(row);
}

export function isSubtaskOwnedBy(subtaskId: string, userId: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 AS ok FROM subtasks s
       INNER JOIN tasks t ON t.id = s.task_id
       INNER JOIN boards b ON b.id = t.board_id
       LEFT JOIN board_members m ON m.board_id = b.id AND m.user_id = ? AND m.status = 'approved'
       WHERE s.id = ? AND (b.user_id = ? OR m.user_id IS NOT NULL)`
    )
    .get(userId, subtaskId, userId);
  return Boolean(row);
}

export function listBoards(userId: string): BoardSummary[] {
  const rows = db
    .prepare(
      `
      SELECT b.id, b.name, b.description, b.created_at,
        (SELECT COUNT(*) FROM tasks t WHERE t.board_id = b.id) AS task_count,
        CASE WHEN b.user_id = ? THEN 1 ELSE 0 END AS is_owner
      FROM boards b
      LEFT JOIN board_members m ON m.board_id = b.id AND m.user_id = ? AND m.status = 'approved'
      WHERE b.user_id = ? OR m.user_id IS NOT NULL
      ORDER BY b.created_at ASC
    `
    )
    .all(userId, userId, userId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description ?? ''),
    createdAt: String(r.created_at),
    taskCount: Number(r.task_count ?? 0),
    isOwner: Boolean(r.is_owner),
  }));
}

export function getBoard(boardId: string, userId: string): Board | null {
  const bRow = db
    .prepare(
      `SELECT b.*, CASE WHEN b.user_id = ? THEN 1 ELSE 0 END AS is_owner
       FROM boards b LEFT JOIN board_members m
         ON m.board_id = b.id AND m.user_id = ? AND m.status = 'approved'
       WHERE b.id = ? AND (b.user_id = ? OR m.user_id IS NOT NULL)`
    )
    .get(userId, userId, boardId, userId) as Record<string, unknown> | undefined;
  if (!bRow) return null;

  const colRows = db
    .prepare('SELECT * FROM columns WHERE board_id = ? ORDER BY position ASC')
    .all(boardId) as Array<Record<string, unknown>>;

  const taskRows = db
    .prepare(
      `SELECT t.*, u.name AS locked_by_name FROM tasks t
       LEFT JOIN users u ON u.id = t.locked_by_user_id
       WHERE t.board_id = ? ORDER BY t.position ASC`
    )
    .all(boardId) as Array<Record<string, unknown>>;

  const subRows = db
    .prepare(
      `
      SELECT s.* FROM subtasks s
      INNER JOIN tasks t ON t.id = s.task_id
      WHERE t.board_id = ?
      ORDER BY s.position ASC
    `
    )
    .all(boardId) as Array<Record<string, unknown>>;

  const subsByTask = new Map<string, Subtask[]>();
  for (const s of subRows) {
    const mapped = mapSubtask(s);
    const list = subsByTask.get(mapped.taskId) ?? [];
    list.push(mapped);
    subsByTask.set(mapped.taskId, list);
  }

  return {
    id: String(bRow.id),
    name: String(bRow.name),
    description: String(bRow.description ?? ''),
    isOwner: Boolean(bRow.is_owner),
    createdAt: String(bRow.created_at),
    columns: colRows.map(mapColumn),
    tasks: taskRows.map((t) => mapTask(t, subsByTask.get(String(t.id)) ?? [])),
  };
}

export function recordBoardActivity(
  boardId: string,
  actorId: string,
  action: string,
  summary: string
): BoardActivityEvent {
  const snapshot = getBoard(boardId, actorId);
  if (!snapshot) throw new Error('Board not found or access denied');
  const actor = db.prepare('SELECT name FROM users WHERE id = ?').get(actorId) as
    | { name: string }
    | undefined;
  if (!actor) throw new Error('Activity actor not found');

  const event: BoardActivityEvent = {
    id: randomUUID(),
    boardId,
    actorId,
    actorName: actor.name,
    action,
    summary,
    createdAt: new Date().toISOString(),
    snapshot,
  };
  db.prepare(
    `INSERT INTO board_activity
      (id, board_id, actor_id, actor_name, action, summary, snapshot_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    event.id,
    event.boardId,
    event.actorId,
    event.actorName,
    event.action,
    event.summary,
    JSON.stringify(event.snapshot),
    event.createdAt
  );
  return event;
}

export function listBoardActivity(
  boardId: string,
  userId: string,
  limit = 100
): BoardActivityEvent[] | null {
  if (!canAccessBoard(boardId, userId)) return null;
  const rows = db
    .prepare(
      `SELECT id, board_id, actor_id, actor_name, action, summary, snapshot_json, created_at
       FROM board_activity WHERE board_id = ?
       ORDER BY created_at DESC, rowid DESC LIMIT ?`
    )
    .all(boardId, Math.max(1, Math.min(200, Math.trunc(limit)))) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: String(row.id),
    boardId: String(row.board_id),
    actorId: String(row.actor_id ?? ''),
    actorName: String(row.actor_name),
    action: String(row.action),
    summary: String(row.summary),
    createdAt: String(row.created_at),
    snapshot: JSON.parse(String(row.snapshot_json)) as Board,
  }));
}

export function createBoard(userId: string, name: string, description = ''): Board {
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO boards (id, user_id, name, description, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    userId,
    name.trim() || 'Untitled Board',
    description.trim(),
    now
  );

  const insertCol = db.prepare(
    'INSERT INTO columns (id, board_id, title, position, wip_limit, is_done) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertCol.run(randomUUID(), id, 'Backlog', 0, null, 0);
  insertCol.run(randomUUID(), id, 'In Progress', 1, 3, 0);
  insertCol.run(randomUUID(), id, 'Review', 2, 2, 0);
  insertCol.run(randomUUID(), id, 'Done', 3, null, 1);

  return getBoard(id, userId)!;
}

export function updateBoard(
  boardId: string,
  userId: string,
  patch: { name?: string; description?: string }
): Board | null {
  const existing = db
    .prepare('SELECT * FROM boards WHERE id = ? AND user_id = ?')
    .get(boardId, userId) as Record<string, unknown> | undefined;
  if (!existing) return null;
  const name = patch.name !== undefined ? patch.name.trim() || String(existing.name) : String(existing.name);
  const description = patch.description !== undefined ? patch.description : String(existing.description);
  db.prepare('UPDATE boards SET name = ?, description = ? WHERE id = ? AND user_id = ?').run(
    name,
    description,
    boardId,
    userId
  );
  return getBoard(boardId, userId);
}

export function deleteBoard(boardId: string, userId: string): boolean {
  const countRow = db
    .prepare('SELECT COUNT(*) AS count FROM boards WHERE user_id = ?')
    .get(userId) as { count: number };
  if (countRow.count <= 1) {
    throw new Error('Cannot delete the last remaining board');
  }
  const res = db.prepare('DELETE FROM boards WHERE id = ? AND user_id = ?').run(boardId, userId);
  return res.changes > 0;
}

export function createColumn(
  boardId: string,
  input: { title: string; wipLimit?: number | null; isDone?: boolean }
): Column {
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(position), -1) AS max_pos FROM columns WHERE board_id = ?')
    .get(boardId) as { max_pos: number };
  const id = randomUUID();
  const pos = Number(maxRow.max_pos) + 1;
  db.prepare(
    'INSERT INTO columns (id, board_id, title, position, wip_limit, is_done) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    boardId,
    input.title.trim() || 'New Column',
    pos,
    input.wipLimit ?? null,
    input.isDone ? 1 : 0
  );
  const row = db.prepare('SELECT * FROM columns WHERE id = ?').get(id) as Record<string, unknown>;
  return mapColumn(row);
}

export function updateColumn(
  columnId: string,
  patch: { title?: string; wipLimit?: number | null; isDone?: boolean }
): Column | null {
  const existing = db.prepare('SELECT * FROM columns WHERE id = ?').get(columnId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;

  const title = patch.title !== undefined ? patch.title.trim() || String(existing.title) : String(existing.title);
  const wipLimit =
    patch.wipLimit !== undefined
      ? patch.wipLimit
      : existing.wip_limit === null
        ? null
        : Number(existing.wip_limit);
  const isDone = patch.isDone !== undefined ? (patch.isDone ? 1 : 0) : Number(existing.is_done);

  db.prepare('UPDATE columns SET title = ?, wip_limit = ?, is_done = ? WHERE id = ?').run(
    title,
    wipLimit,
    isDone,
    columnId
  );

  const updated = db.prepare('SELECT * FROM columns WHERE id = ?').get(columnId) as Record<string, unknown>;
  return mapColumn(updated);
}

export function deleteColumn(columnId: string): boolean {
  const col = db.prepare('SELECT * FROM columns WHERE id = ?').get(columnId) as Record<string, unknown> | undefined;
  if (!col) return false;
  const boardId = String(col.board_id);
  const countRow = db
    .prepare('SELECT COUNT(*) AS count FROM columns WHERE board_id = ?')
    .get(boardId) as { count: number };
  if (countRow.count <= 1) {
    throw new Error('Cannot delete the last column in a board');
  }
  db.prepare('DELETE FROM columns WHERE id = ?').run(columnId);
  reindexColumns(boardId);
  return true;
}

function reindexColumns(boardId: string) {
  const rows = db
    .prepare('SELECT id FROM columns WHERE board_id = ? ORDER BY position ASC')
    .all(boardId) as Array<{ id: string }>;
  const stmt = db.prepare('UPDATE columns SET position = ? WHERE id = ?');
  rows.forEach((r, idx) => stmt.run(idx, r.id));
}

function reindexTasks(columnId: string) {
  const rows = db
    .prepare('SELECT id FROM tasks WHERE column_id = ? ORDER BY position ASC, updated_at DESC')
    .all(columnId) as Array<{ id: string }>;
  const stmt = db.prepare('UPDATE tasks SET position = ? WHERE id = ?');
  rows.forEach((r, idx) => stmt.run(idx, r.id));
}

export function getTask(taskId: string): Task | null {
  const row = db
    .prepare(
      `SELECT t.*, u.name AS locked_by_name FROM tasks t
       LEFT JOIN users u ON u.id = t.locked_by_user_id
       WHERE t.id = ?`
    )
    .get(taskId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const subs = db
    .prepare('SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC')
    .all(taskId) as Array<Record<string, unknown>>;
  return mapTask(row, subs.map(mapSubtask));
}

export function createTask(input: {
  boardId: string;
  columnId: string;
  title: string;
  description?: string;
  priority?: Priority;
  dueDate?: string | null;
  isFocused?: boolean;
  isBlocked?: boolean;
  blockedReason?: string;
  tags?: string[];
  atTop?: boolean;
}): Task {
  const col = db.prepare('SELECT * FROM columns WHERE id = ?').get(input.columnId) as
    | Record<string, unknown>
    | undefined;
  if (!col) throw new Error('Column not found');
  if (String(col.board_id) !== input.boardId) {
    throw new Error('Column does not belong to board');
  }

  const now = new Date().toISOString();
  const id = randomUUID();

  let position = 0;
  if (input.atTop) {
    db.prepare('UPDATE tasks SET position = position + 1 WHERE column_id = ?').run(input.columnId);
    position = 0;
  } else {
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(position), -1) AS max_pos FROM tasks WHERE column_id = ?')
      .get(input.columnId) as { max_pos: number };
    position = Number(maxRow.max_pos) + 1;
  }

  const completedAt = col.is_done ? now : null;

  db.prepare(
    `
    INSERT INTO tasks (
      id, board_id, column_id, position, title, description, priority, due_date,
      is_blocked, blocked_reason, is_focused, tags, entered_column_at, created_at, updated_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    id,
    input.boardId,
    input.columnId,
    position,
    input.title.trim() || 'Untitled task',
    input.description ?? '',
    input.priority ?? 'medium',
    input.dueDate ?? null,
    input.isBlocked ? 1 : 0,
    input.blockedReason ?? '',
    input.isFocused ? 1 : 0,
    JSON.stringify(input.tags ?? []),
    now,
    now,
    now,
    completedAt
  );

  return getTask(id)!;
}

export function updateTask(
  taskId: string,
  patch: Partial<{
    title: string;
    description: string;
    priority: Priority;
    dueDate: string | null;
    isBlocked: boolean;
    blockedReason: string;
    isFocused: boolean;
    tags: string[];
    columnId: string;
  }>
): Task | null {
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;

  const now = new Date().toISOString();
  const oldColId = String(existing.column_id);
  const newColId = patch.columnId ?? oldColId;

  let enteredColumnAt = String(existing.entered_column_at);
  let completedAt = existing.completed_at ? String(existing.completed_at) : null;
  let position = Number(existing.position);

  if (newColId !== oldColId) {
    const targetCol = db.prepare('SELECT * FROM columns WHERE id = ?').get(newColId) as
      | Record<string, unknown>
      | undefined;
    if (!targetCol) throw new Error('Target column not found');
    if (String(targetCol.board_id) !== String(existing.board_id)) {
      throw new Error('Target column does not belong to task board');
    }

    enteredColumnAt = now;
    completedAt = targetCol.is_done ? now : null;
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(position), -1) AS max_pos FROM tasks WHERE column_id = ?')
      .get(newColId) as { max_pos: number };
    position = Number(maxRow.max_pos) + 1;
  }

  const title = patch.title !== undefined ? patch.title.trim() || String(existing.title) : String(existing.title);
  const description = patch.description !== undefined ? patch.description : String(existing.description);
  const priority = patch.priority ?? (String(existing.priority) as Priority);
  const dueDate = patch.dueDate !== undefined ? patch.dueDate : (existing.due_date ? String(existing.due_date) : null);
  const isBlocked = patch.isBlocked !== undefined ? (patch.isBlocked ? 1 : 0) : Number(existing.is_blocked);
  const blockedReason =
    patch.blockedReason !== undefined ? patch.blockedReason : String(existing.blocked_reason ?? '');
  const isFocused = patch.isFocused !== undefined ? (patch.isFocused ? 1 : 0) : Number(existing.is_focused);
  const tags = patch.tags !== undefined ? JSON.stringify(patch.tags) : String(existing.tags);

  db.prepare(
    `
    UPDATE tasks SET
      column_id = ?, position = ?, title = ?, description = ?, priority = ?, due_date = ?,
      is_blocked = ?, blocked_reason = ?, is_focused = ?, tags = ?,
      entered_column_at = ?, updated_at = ?, completed_at = ?
    WHERE id = ?
  `
  ).run(
    newColId,
    position,
    title,
    description,
    priority,
    dueDate,
    isBlocked,
    blockedReason,
    isFocused,
    tags,
    enteredColumnAt,
    now,
    completedAt,
    taskId
  );

  if (newColId !== oldColId) {
    reindexTasks(oldColId);
    reindexTasks(newColId);
  }

  return getTask(taskId);
}

export function claimTask(taskId: string, userId: string): Task | null {
  const result = db
    .prepare(
      `UPDATE tasks SET locked_by_user_id = ?, updated_at = ?
       WHERE id = ? AND (locked_by_user_id IS NULL OR locked_by_user_id = ?)`
    )
    .run(userId, new Date().toISOString(), taskId, userId);
  if (result.changes === 0) return null;
  return getTask(taskId);
}

export function releaseTaskClaim(taskId: string, userId: string): boolean {
  const result = db
    .prepare(
      `UPDATE tasks SET locked_by_user_id = NULL, updated_at = ?
       WHERE id = ? AND locked_by_user_id = ?`
    )
    .run(new Date().toISOString(), taskId, userId);
  return result.changes > 0;
}

export function isTaskClaimedByOther(taskId: string, userId: string): boolean {
  const row = db
    .prepare('SELECT 1 AS claimed FROM tasks WHERE id = ? AND locked_by_user_id IS NOT NULL AND locked_by_user_id != ?')
    .get(taskId, userId);
  return Boolean(row);
}

export function moveTask(taskId: string, targetColumnId: string, targetPosition: number): Task | null {
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;

  const targetCol = db.prepare('SELECT * FROM columns WHERE id = ?').get(targetColumnId) as
    | Record<string, unknown>
    | undefined;
  if (!targetCol) throw new Error('Target column not found');
  if (String(targetCol.board_id) !== String(existing.board_id)) {
    throw new Error('Target column does not belong to task board');
  }

  const oldColumnId = String(existing.column_id);
  const now = new Date().toISOString();
  const columnChanged = oldColumnId !== targetColumnId;

  const targetTasks = db
    .prepare('SELECT id FROM tasks WHERE column_id = ? AND id != ? ORDER BY position ASC')
    .all(targetColumnId, taskId) as Array<{ id: string }>;

  const clampedPos = Math.max(0, Math.min(targetPosition, targetTasks.length));
  targetTasks.splice(clampedPos, 0, { id: taskId });

  const enteredColumnAt = columnChanged ? now : String(existing.entered_column_at);
  const completedAt = columnChanged
    ? targetCol.is_done
      ? now
      : null
    : existing.completed_at
      ? String(existing.completed_at)
      : null;

  db.prepare(
    'UPDATE tasks SET column_id = ?, entered_column_at = ?, updated_at = ?, completed_at = ? WHERE id = ?'
  ).run(targetColumnId, enteredColumnAt, now, completedAt, taskId);

  const updatePos = db.prepare('UPDATE tasks SET position = ? WHERE id = ?');
  targetTasks.forEach((t, idx) => updatePos.run(idx, t.id));

  if (columnChanged) {
    reindexTasks(oldColumnId);
  }

  return getTask(taskId);
}

export function deleteTask(taskId: string): boolean {
  const existing = db.prepare('SELECT column_id FROM tasks WHERE id = ?').get(taskId) as
    | { column_id: string }
    | undefined;
  if (!existing) return false;
  const res = db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
  reindexTasks(existing.column_id);
  return res.changes > 0;
}

export function addSubtask(taskId: string, title: string): Subtask {
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(position), -1) AS max_pos FROM subtasks WHERE task_id = ?')
    .get(taskId) as { max_pos: number };
  const id = randomUUID();
  const pos = Number(maxRow.max_pos) + 1;
  db.prepare('INSERT INTO subtasks (id, task_id, title, completed, position) VALUES (?, ?, ?, 0, ?)').run(
    id,
    taskId,
    title.trim() || 'Subtask',
    pos
  );
  db.prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), taskId);
  const row = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(id) as Record<string, unknown>;
  return mapSubtask(row);
}

export function updateSubtask(
  subtaskId: string,
  patch: Partial<{ title: string; completed: boolean }>
): Subtask | null {
  const existing = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(subtaskId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;
  const title = patch.title !== undefined ? patch.title.trim() || String(existing.title) : String(existing.title);
  const completed = patch.completed !== undefined ? (patch.completed ? 1 : 0) : Number(existing.completed);
  db.prepare('UPDATE subtasks SET title = ?, completed = ? WHERE id = ?').run(title, completed, subtaskId);
  db.prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), String(existing.task_id));
  const row = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(subtaskId) as Record<string, unknown>;
  return mapSubtask(row);
}

export function deleteSubtask(subtaskId: string): boolean {
  const existing = db.prepare('SELECT task_id FROM subtasks WHERE id = ?').get(subtaskId) as
    | { task_id: string }
    | undefined;
  if (!existing) return false;
  const res = db.prepare('DELETE FROM subtasks WHERE id = ?').run(subtaskId);
  db.prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), existing.task_id);
  return res.changes > 0;
}
