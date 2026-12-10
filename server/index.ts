import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import type { BoardMember, User } from '../shared/types.ts';
import { parseCookies } from './auth.ts';
import {
  addSubtask,
  createBoardInvite,
  createBoard,
  createColumn,
  createSession,
  createTask,
  claimTask,
  deleteBoard,
  deleteColumn,
  deleteSession,
  deleteSubtask,
  deleteTask,
  getBoard,
  getColumnBoardId,
  getSessionUser,
  getTask,
  getTaskIdForSubtask,
  isTaskClaimedByOther,
  canAccessBoard,
  isBoardAdmin,
  isColumnOwnedBy,
  isSubtaskOwnedBy,
  isTaskOwnedBy,
  listBoards,
  listBoardActivity,
  listBoardMembers,
  listBoardJoinRequests,
  loginUser,
  moveTask,
  registerUser,
  requestBoardJoin,
  resolveBoardJoinRequest,
  releaseTaskClaim,
  recordBoardActivity,
  updateBoard,
  updateColumn,
  updateSubtask,
  updateTask,
} from './db.ts';

const SESSION_COOKIE = 'cadence_session';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

interface AuthedRequest extends Request {
  user?: User;
}

function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  });
}

function attachUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) {
    const user = getSessionUser(token);
    if (user) req.user = user;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

function requireTaskClaim(taskId: string, userId: string, res: Response): boolean {
  if (!isTaskClaimedByOther(taskId, userId)) return true;
  const task = getTask(taskId);
  res.status(423).json({
    error: `Task is frozen by ${task?.lockedByName ?? 'another member'}`,
  });
  return false;
}

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(attachUser);

const server = createServer(app);
const webSocketServer = new WebSocketServer({ noServer: true });
interface BoardSocket {
  socket: WebSocket;
  userId: string;
  isAlive: boolean;
}

const boardSockets = new Map<string, Set<BoardSocket>>();

const presenceHeartbeat = setInterval(() => {
  for (const sockets of boardSockets.values()) {
    for (const entry of sockets) {
      if (!entry.isAlive) {
        entry.socket.terminate();
        continue;
      }
      entry.isAlive = false;
      entry.socket.ping();
    }
  }
}, 30000);
presenceHeartbeat.unref();

function broadcastBoardPresence(boardId: string) {
  const sockets = boardSockets.get(boardId);
  if (!sockets) return;
  const onlineUsers = new Set(
    [...sockets]
      .filter(({ socket }) => socket.readyState === WebSocket.OPEN)
      .map(({ userId }) => userId)
  );
  const members: BoardMember[] = listBoardMembers(boardId).map((member) => ({
    ...member,
    isOnline: onlineUsers.has(member.userId),
  }));
  const message = JSON.stringify({ type: 'board.presence', boardId, members });
  for (const { socket } of sockets) {
    if (socket.readyState === WebSocket.OPEN) socket.send(message);
  }
}

function broadcastBoardChange(boardId: string, deleted = false) {
  const sockets = boardSockets.get(boardId);
  if (!sockets) return;
  const message = JSON.stringify({
    type: deleted ? 'board.deleted' : 'board.updated',
    boardId,
  });
  for (const { socket } of sockets) {
    if (socket.readyState === WebSocket.OPEN) socket.send(message);
  }
}

function logBoardActivity(
  boardId: string,
  user: User,
  action: string,
  summary: string
) {
  recordBoardActivity(boardId, user.id, action, summary);
  broadcastBoardChange(boardId);
}

function closeUserBoardSockets(userId: string) {
  for (const [boardId, sockets] of boardSockets) {
    for (const entry of sockets) {
      if (entry.userId === userId) entry.socket.close(1000, 'Signed out');
    }
    if (sockets.size === 0) boardSockets.delete(boardId);
  }
}

server.on('upgrade', (request, socket, head) => {
  const origin = request.headers.origin;
  const host = request.headers.host;
  const url = new URL(request.url ?? '/', 'http://localhost');
  const boardId = url.searchParams.get('boardId');
  const token = parseCookies(request.headers.cookie)[SESSION_COOKIE];
  const user = token ? getSessionUser(token) : null;
  let originMatchesHost = false;
  if (origin && host) {
    try {
      originMatchesHost = new URL(origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      originMatchesHost = false;
    }
  }

  if (
    url.pathname !== '/ws' ||
    !originMatchesHost ||
    !boardId ||
    !user ||
    !canAccessBoard(boardId, user.id)
  ) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
    const sockets = boardSockets.get(boardId) ?? new Set<BoardSocket>();
    const entry = { socket: webSocket, userId: user.id, isAlive: true };
    sockets.add(entry);
    boardSockets.set(boardId, sockets);

    const removeSocket = () => {
      sockets.delete(entry);
      if (sockets.size === 0) boardSockets.delete(boardId);
      else broadcastBoardPresence(boardId);
    };
    broadcastBoardPresence(boardId);
    webSocket.on('pong', () => {
      entry.isAlive = true;
    });
    webSocket.on('close', removeSocket);
    webSocket.on('error', (error) => {
      console.warn('Workflow WebSocket error:', error.message);
      webSocket.terminate();
    });
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/auth/me', (req: AuthedRequest, res) => {
  res.json({ user: req.user ?? null });
});

app.post('/api/auth/register', (req: AuthedRequest, res) => {
  try {
    const { name, email, password } = req.body ?? {};
    const user = registerUser({
      name: String(name ?? ''),
      email: String(email ?? ''),
      password: String(password ?? ''),
    });
    const token = createSession(user.id);
    setSessionCookie(res, token);
    res.status(201).json({ user });
  } catch (err) {
    const msg = (err as Error).message;
    const status = msg.includes('already exists') ? 409 : 400;
    res.status(status).json({ error: msg });
  }
});

app.post('/api/auth/login', (req: AuthedRequest, res) => {
  const { email, password } = req.body ?? {};
  const user = loginUser({
    email: String(email ?? ''),
    password: String(password ?? ''),
  });
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }
  const token = createSession(user.id);
  setSessionCookie(res, token);
  res.json({ user });
});

app.post('/api/auth/logout', (req: AuthedRequest, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) deleteSession(token);
  if (req.user) closeUserBoardSockets(req.user.id);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.status(204).end();
});

app.get('/api/boards', requireAuth, (req: AuthedRequest, res) => {
  res.json(listBoards(req.user!.id));
});

app.post('/api/board-invites/request', requireAuth, (req: AuthedRequest, res) => {
  const token = String(req.body?.token ?? '').trim();
  if (!token) {
    res.status(400).json({ error: 'Invite token is required' });
    return;
  }
  const result = requestBoardJoin(req.user!.id, token);
  if (!result) {
    res.status(404).json({ error: 'Invite link is invalid or no longer active' });
    return;
  }
  res.json(result);
});

app.post('/api/boards', requireAuth, (req: AuthedRequest, res) => {
  const { name, description } = req.body ?? {};
  const board = createBoard(
    req.user!.id,
    String(name ?? 'Untitled Board'),
    String(description ?? '')
  );
  logBoardActivity(board.id, req.user!, 'board.created', `Created workflow "${board.name}"`);
  res.status(201).json(board);
});

app.post('/api/boards/:boardId/invite', requireAuth, (req: AuthedRequest, res) => {
  const token = createBoardInvite(String(req.params.boardId), req.user!.id);
  if (!token) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  res.json({ token });
});

app.get('/api/boards/:boardId/join-requests', requireAuth, (req: AuthedRequest, res) => {
  const requests = listBoardJoinRequests(String(req.params.boardId), req.user!.id);
  if (!requests) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  res.json(requests);
});

app.post('/api/boards/:boardId/join-requests/:userId', requireAuth, (req: AuthedRequest, res) => {
  const decision = req.body?.decision;
  if (decision !== 'approve' && decision !== 'reject') {
    res.status(400).json({ error: 'Decision must be approve or reject' });
    return;
  }
  const ok = resolveBoardJoinRequest(
    String(req.params.boardId),
    String(req.params.userId),
    req.user!.id,
    decision
  );
  if (!ok) {
    res.status(404).json({ error: 'Join request not found' });
    return;
  }
  broadcastBoardPresence(String(req.params.boardId));
  res.status(204).end();
});

app.get('/api/boards/:boardId', requireAuth, (req: AuthedRequest, res) => {
  const board = getBoard(String(req.params.boardId), req.user!.id);
  if (!board) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  res.json(board);
});

app.get('/api/boards/:boardId/activity', requireAuth, (req: AuthedRequest, res) => {
  const requestedLimit = Number(req.query.limit ?? 100);
  const limit = Number.isFinite(requestedLimit) ? Math.trunc(requestedLimit) : 100;
  const activity = listBoardActivity(String(req.params.boardId), req.user!.id, limit);
  if (!activity) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  res.json(activity);
});

app.patch('/api/boards/:boardId', requireAuth, (req: AuthedRequest, res) => {
  const updated = updateBoard(String(req.params.boardId), req.user!.id, req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  logBoardActivity(updated.id, req.user!, 'board.updated', `Updated workflow "${updated.name}"`);
  res.json(updated);
});

app.delete('/api/boards/:boardId', requireAuth, (req: AuthedRequest, res) => {
  try {
    const boardId = String(req.params.boardId);
    if (!isBoardAdmin(boardId, req.user!.id)) {
      res.status(404).json({ error: 'Board not found' });
      return;
    }
    const ok = deleteBoard(boardId, req.user!.id);
    if (!ok) {
      res.status(404).json({ error: 'Board not found' });
      return;
    }
    broadcastBoardChange(boardId, true);
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get('/api/boards/:boardId/export', requireAuth, (req: AuthedRequest, res) => {
  const board = getBoard(String(req.params.boardId), req.user!.id);
  if (!board) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  const safeName =
    board.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'board';
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}-export.json"`);
  res.json({ exportedAt: new Date().toISOString(), board });
});

app.post('/api/boards/:boardId/columns', requireAuth, (req: AuthedRequest, res) => {
  const boardId = String(req.params.boardId);
  if (!canAccessBoard(boardId, req.user!.id)) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  const { title, wipLimit, isDone } = req.body ?? {};
  const col = createColumn(boardId, {
    title: String(title ?? 'New Column'),
    wipLimit:
      wipLimit === null || wipLimit === undefined || wipLimit === '' ? null : Number(wipLimit),
    isDone: Boolean(isDone),
  });
  logBoardActivity(boardId, req.user!, 'column.created', `Added column "${col.title}"`);
  res.status(201).json(col);
});

app.patch('/api/columns/:columnId', requireAuth, (req: AuthedRequest, res) => {
  const columnId = String(req.params.columnId);
  if (!isColumnOwnedBy(columnId, req.user!.id)) {
    res.status(404).json({ error: 'Column not found' });
    return;
  }
  const { title, wipLimit, isDone } = req.body ?? {};
  const updated = updateColumn(columnId, {
    title: title !== undefined ? String(title) : undefined,
    wipLimit:
      wipLimit !== undefined
        ? wipLimit === null || wipLimit === ''
          ? null
          : Number(wipLimit)
        : undefined,
    isDone: isDone !== undefined ? Boolean(isDone) : undefined,
  });
  if (!updated) {
    res.status(404).json({ error: 'Column not found' });
    return;
  }
  logBoardActivity(updated.boardId, req.user!, 'column.updated', `Updated column "${updated.title}"`);
  res.json(updated);
});

app.delete('/api/columns/:columnId', requireAuth, (req: AuthedRequest, res) => {
  const columnId = String(req.params.columnId);
  if (!isColumnOwnedBy(columnId, req.user!.id)) {
    res.status(404).json({ error: 'Column not found' });
    return;
  }
  try {
    const boardId = getColumnBoardId(columnId);
    const ok = deleteColumn(columnId);
    if (!ok) {
      res.status(404).json({ error: 'Column not found' });
      return;
    }
    if (boardId) logBoardActivity(boardId, req.user!, 'column.deleted', 'Deleted a column');
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/tasks', requireAuth, (req: AuthedRequest, res) => {
  try {
    const body = req.body ?? {};
    const boardId = String(body.boardId);
    const columnId = String(body.columnId);
    if (!canAccessBoard(boardId, req.user!.id) || !isColumnOwnedBy(columnId, req.user!.id)) {
      res.status(404).json({ error: 'Board or column not found' });
      return;
    }
    const task = createTask({
      boardId,
      columnId,
      title: String(body.title ?? ''),
      description: body.description !== undefined ? String(body.description) : undefined,
      priority: body.priority,
      dueDate: body.dueDate ?? null,
      isFocused: Boolean(body.isFocused),
      isBlocked: Boolean(body.isBlocked),
      blockedReason: body.blockedReason ? String(body.blockedReason) : '',
      tags: Array.isArray(body.tags) ? body.tags.map(String) : undefined,
      atTop: Boolean(body.atTop),
    });
    logBoardActivity(boardId, req.user!, 'task.created', `Created task "${task.title}"`);
    res.status(201).json(task);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/tasks/:taskId/claim', requireAuth, (req: AuthedRequest, res) => {
  const taskId = String(req.params.taskId);
  if (!isTaskOwnedBy(taskId, req.user!.id)) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  const task = claimTask(taskId, req.user!.id);
  if (!task) {
    const currentTask = getTask(taskId);
    res.status(409).json({
      error: `Task is already frozen by ${currentTask?.lockedByName ?? 'another member'}`,
    });
    return;
  }
  logBoardActivity(task.boardId, req.user!, 'task.claimed', `Started working on "${task.title}"`);
  res.json(task);
});

app.delete('/api/tasks/:taskId/claim', requireAuth, (req: AuthedRequest, res) => {
  const taskId = String(req.params.taskId);
  if (!isTaskOwnedBy(taskId, req.user!.id)) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  if (!requireTaskClaim(taskId, req.user!.id, res)) return;
  releaseTaskClaim(taskId, req.user!.id);
  const task = getTask(taskId);
  if (task) logBoardActivity(task.boardId, req.user!, 'task.released', `Released "${task.title}"`);
  res.json(task);
});

app.patch('/api/tasks/:taskId', requireAuth, (req: AuthedRequest, res) => {
  const taskId = String(req.params.taskId);
  if (!isTaskOwnedBy(taskId, req.user!.id)) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  if (!requireTaskClaim(taskId, req.user!.id, res)) return;
  if (req.body?.columnId && !isColumnOwnedBy(String(req.body.columnId), req.user!.id)) {
    res.status(404).json({ error: 'Target column not found' });
    return;
  }
  try {
    const previousTask = getTask(taskId);
    const updated = updateTask(taskId, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    const moved = previousTask && previousTask.columnId !== updated.columnId;
    logBoardActivity(
      updated.boardId,
      req.user!,
      moved ? 'task.moved' : 'task.updated',
      moved ? `Moved "${updated.title}" to another column` : `Updated task "${updated.title}"`
    );
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/tasks/:taskId/move', requireAuth, (req: AuthedRequest, res) => {
  const taskId = String(req.params.taskId);
  const { columnId, position } = req.body ?? {};
  if (!isTaskOwnedBy(taskId, req.user!.id)) {
    res.status(404).json({ error: 'Task or target column not found' });
    return;
  }
  if (!requireTaskClaim(taskId, req.user!.id, res)) return;
  if (!isColumnOwnedBy(String(columnId), req.user!.id)) {
    res.status(404).json({ error: 'Task or target column not found' });
    return;
  }
  try {
    const moved = moveTask(taskId, String(columnId), Number(position ?? 0));
    if (!moved) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    logBoardActivity(moved.boardId, req.user!, 'task.moved', `Moved "${moved.title}" to another column`);
    res.json(moved);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/tasks/:taskId', requireAuth, (req: AuthedRequest, res) => {
  const taskId = String(req.params.taskId);
  if (!isTaskOwnedBy(taskId, req.user!.id)) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  if (!requireTaskClaim(taskId, req.user!.id, res)) return;
  const task = getTask(taskId);
  const ok = deleteTask(taskId);
  if (!ok) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  if (task) logBoardActivity(task.boardId, req.user!, 'task.deleted', `Deleted task "${task.title}"`);
  res.status(204).end();
});

app.post('/api/tasks/:taskId/subtasks', requireAuth, (req: AuthedRequest, res) => {
  const taskId = String(req.params.taskId);
  if (!isTaskOwnedBy(taskId, req.user!.id)) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  if (!requireTaskClaim(taskId, req.user!.id, res)) return;
  const task = getTask(taskId);
  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  const sub = addSubtask(taskId, String(req.body?.title ?? ''));
  logBoardActivity(task.boardId, req.user!, 'subtask.created', `Added a subtask to "${task.title}"`);
  res.status(201).json(sub);
});

app.patch('/api/subtasks/:subtaskId', requireAuth, (req: AuthedRequest, res) => {
  const subtaskId = String(req.params.subtaskId);
  if (!isSubtaskOwnedBy(subtaskId, req.user!.id)) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }
  const taskId = getTaskIdForSubtask(subtaskId);
  if (!taskId) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }
  if (!requireTaskClaim(taskId, req.user!.id, res)) return;
  const task = taskId ? getTask(taskId) : null;
  const updated = updateSubtask(subtaskId, req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }
  if (task) logBoardActivity(task.boardId, req.user!, 'subtask.updated', `Updated a subtask in "${task.title}"`);
  res.json(updated);
});

app.delete('/api/subtasks/:subtaskId', requireAuth, (req: AuthedRequest, res) => {
  const subtaskId = String(req.params.subtaskId);
  if (!isSubtaskOwnedBy(subtaskId, req.user!.id)) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }
  const taskId = getTaskIdForSubtask(subtaskId);
  if (!taskId) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }
  if (!requireTaskClaim(taskId, req.user!.id, res)) return;
  const task = taskId ? getTask(taskId) : null;
  const ok = deleteSubtask(subtaskId);
  if (!ok) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }
  if (task) logBoardActivity(task.boardId, req.user!, 'subtask.deleted', `Deleted a subtask from "${task.title}"`);
  res.status(204).end();
});

const DIST_DIR = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = Number(process.env.PORT ?? 3001);
server.listen(PORT, () => {
  console.log(`Cadence server listening on http://localhost:${PORT}`);
});
