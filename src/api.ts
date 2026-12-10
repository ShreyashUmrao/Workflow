import type {
  Board,
  BoardActivityEvent,
  BoardSummary,
  Column,
  Priority,
  Subtask,
  Task,
  User,
} from '../shared/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  me: () => request<{ user: User | null }>('/api/auth/me'),
  register: (input: { name: string; email: string; password: string }) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  login: (input: { email: string; password: string }) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),

  requestToJoin: (token: string) =>
    request<{ status: 'owner' | 'member' | 'pending'; boardName: string }>('/api/board-invites/request', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  createBoardInvite: (boardId: string) =>
    request<{ token: string }>(`/api/boards/${boardId}/invite`, { method: 'POST' }),
  listJoinRequests: (boardId: string) =>
    request<Array<{ userId: string; name: string; email: string; createdAt: string }>>(
      `/api/boards/${boardId}/join-requests`
    ),
  resolveJoinRequest: (boardId: string, userId: string, decision: 'approve' | 'reject') =>
    request<void>(`/api/boards/${boardId}/join-requests/${userId}`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),

  listBoards: () => request<BoardSummary[]>('/api/boards'),
  getBoard: (boardId: string) => request<Board>(`/api/boards/${boardId}`),
  getBoardActivity: (boardId: string) =>
    request<BoardActivityEvent[]>(`/api/boards/${boardId}/activity?limit=100`),
  createBoard: (name: string, description = '') =>
    request<Board>('/api/boards', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    }),
  updateBoard: (boardId: string, patch: { name?: string; description?: string }) =>
    request<Board>(`/api/boards/${boardId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteBoard: (boardId: string) =>
    request<void>(`/api/boards/${boardId}`, { method: 'DELETE' }),

  createColumn: (boardId: string, input: { title: string; wipLimit?: number | null; isDone?: boolean }) =>
    request<Column>(`/api/boards/${boardId}/columns`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateColumn: (
    columnId: string,
    patch: { title?: string; wipLimit?: number | null; isDone?: boolean }
  ) =>
    request<Column>(`/api/columns/${columnId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteColumn: (columnId: string) =>
    request<void>(`/api/columns/${columnId}`, { method: 'DELETE' }),

  createTask: (input: {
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
  }) =>
    request<Task>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateTask: (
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
  ) =>
    request<Task>(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  moveTask: (taskId: string, columnId: string, position: number) =>
    request<Task>(`/api/tasks/${taskId}/move`, {
      method: 'POST',
      body: JSON.stringify({ columnId, position }),
    }),
  claimTask: (taskId: string) =>
    request<Task>(`/api/tasks/${taskId}/claim`, { method: 'POST' }),
  releaseTaskClaim: (taskId: string) =>
    request<Task>(`/api/tasks/${taskId}/claim`, { method: 'DELETE' }),
  deleteTask: (taskId: string) =>
    request<void>(`/api/tasks/${taskId}`, { method: 'DELETE' }),

  addSubtask: (taskId: string, title: string) =>
    request<Subtask>(`/api/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  updateSubtask: (subtaskId: string, patch: { title?: string; completed?: boolean }) =>
    request<Subtask>(`/api/subtasks/${subtaskId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteSubtask: (subtaskId: string) =>
    request<void>(`/api/subtasks/${subtaskId}`, { method: 'DELETE' }),
};
