import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  addSubtask,
  createBoard,
  createColumn,
  createTask,
  deleteBoard,
  deleteColumn,
  deleteSubtask,
  deleteTask,
  getBoard,
  getTask,
  listBoards,
  moveTask,
  updateBoard,
  updateColumn,
  updateSubtask,
  updateTask,
} from './db.ts';

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/boards', (_req, res) => {
  res.json(listBoards());
});

app.post('/api/boards', (req, res) => {
  const { name, description } = req.body ?? {};
  const board = createBoard(String(name ?? 'Untitled Board'), String(description ?? ''));
  res.status(201).json(board);
});

app.get('/api/boards/:boardId', (req, res) => {
  const board = getBoard(req.params.boardId);
  if (!board) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  res.json(board);
});

app.patch('/api/boards/:boardId', (req, res) => {
  const updated = updateBoard(req.params.boardId, req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  res.json(updated);
});

app.delete('/api/boards/:boardId', (req, res) => {
  try {
    const ok = deleteBoard(req.params.boardId);
    if (!ok) {
      res.status(404).json({ error: 'Board not found' });
      return;
    }
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get('/api/boards/:boardId/export', (req, res) => {
  const board = getBoard(req.params.boardId);
  if (!board) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  const safeName = board.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'board';
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}-export.json"`);
  res.json({ exportedAt: new Date().toISOString(), board });
});

app.post('/api/boards/:boardId/columns', (req, res) => {
  const board = getBoard(req.params.boardId);
  if (!board) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }
  const { title, wipLimit, isDone } = req.body ?? {};
  const col = createColumn(req.params.boardId, {
    title: String(title ?? 'New Column'),
    wipLimit: wipLimit === null || wipLimit === undefined || wipLimit === '' ? null : Number(wipLimit),
    isDone: Boolean(isDone),
  });
  res.status(201).json(col);
});

app.patch('/api/columns/:columnId', (req, res) => {
  const { title, wipLimit, isDone } = req.body ?? {};
  const updated = updateColumn(req.params.columnId, {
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
  res.json(updated);
});

app.delete('/api/columns/:columnId', (req, res) => {
  try {
    const ok = deleteColumn(req.params.columnId);
    if (!ok) {
      res.status(404).json({ error: 'Column not found' });
      return;
    }
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/tasks', (req, res) => {
  try {
    const body = req.body ?? {};
    const task = createTask({
      boardId: String(body.boardId),
      columnId: String(body.columnId),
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
    res.status(201).json(task);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.patch('/api/tasks/:taskId', (req, res) => {
  try {
    const updated = updateTask(req.params.taskId, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/tasks/:taskId/move', (req, res) => {
  try {
    const { columnId, position } = req.body ?? {};
    const moved = moveTask(req.params.taskId, String(columnId), Number(position ?? 0));
    if (!moved) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(moved);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/tasks/:taskId', (req, res) => {
  const ok = deleteTask(req.params.taskId);
  if (!ok) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  res.status(204).end();
});

app.post('/api/tasks/:taskId/subtasks', (req, res) => {
  const task = getTask(req.params.taskId);
  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  const sub = addSubtask(req.params.taskId, String(req.body?.title ?? ''));
  res.status(201).json(sub);
});

app.patch('/api/subtasks/:subtaskId', (req, res) => {
  const updated = updateSubtask(req.params.subtaskId, req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }
  res.json(updated);
});

app.delete('/api/subtasks/:subtaskId', (req, res) => {
  const ok = deleteSubtask(req.params.subtaskId);
  if (!ok) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }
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
app.listen(PORT, () => {
  console.log(`Cadence server listening on http://localhost:${PORT}`);
});
