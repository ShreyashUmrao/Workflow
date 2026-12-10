export type Priority = 'urgent' | 'high' | 'medium' | 'low';

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  position: number;
}

export interface Task {
  id: string;
  boardId: string;
  columnId: string;
  position: number;
  title: string;
  description: string;
  priority: Priority;
  dueDate: string | null;
  isBlocked: boolean;
  blockedReason: string;
  isFocused: boolean;
  tags: string[];
  enteredColumnAt: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  lockedByUserId: string | null;
  lockedByName: string | null;
  subtasks: Subtask[];
}

export interface Column {
  id: string;
  boardId: string;
  title: string;
  position: number;
  wipLimit: number | null;
  isDone: boolean;
}

export interface Board {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  isOwner: boolean;
  columns: Column[];
  tasks: Task[];
}

export interface BoardSummary {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  taskCount: number;
  isOwner: boolean;
}

export interface BoardMember {
  userId: string;
  name: string;
  email: string;
  isOnline: boolean;
}

export interface BoardActivityEvent {
  id: string;
  boardId: string;
  actorId: string;
  actorName: string;
  action: string;
  summary: string;
  createdAt: string;
  snapshot: Board;
}
