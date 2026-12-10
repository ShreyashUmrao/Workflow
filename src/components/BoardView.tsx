import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { Plus } from 'lucide-react';
import type { Board, Column, Task } from '../../shared/types';
import { ColumnView } from './ColumnView';
import { TaskCard } from './TaskCard';

interface BoardViewProps {
  board: Board;
  filteredTasks: Task[];
  selectedTaskId: string | null;
  currentUserId: string;
  onSelectTask: (taskId: string) => void;
  onOpenTask: (taskId: string) => void;
  onToggleFocus: (task: Task) => void;
  onMoveDirection: (task: Task, dir: -1 | 1) => void;
  onMoveTask: (taskId: string, targetColumnId: string, targetPosition: number) => Promise<void>;
  onQuickAdd: (columnId: string, title: string) => Promise<void>;
  onAddColumn: (title: string, wipLimit: number | null) => Promise<void>;
  onUpdateColumn: (
    columnId: string,
    patch: { title?: string; wipLimit?: number | null; isDone?: boolean }
  ) => Promise<void>;
  onDeleteColumn: (columnId: string) => Promise<void>;
}

export function BoardView({
  board,
  filteredTasks,
  selectedTaskId,
  currentUserId,
  onSelectTask,
  onOpenTask,
  onToggleFocus,
  onMoveDirection,
  onMoveTask,
  onQuickAdd,
  onAddColumn,
  onUpdateColumn,
  onDeleteColumn,
}: BoardViewProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [addingCol, setAddingCol] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [newColWip, setNewColWip] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const colMap = new Map<string, Column>(board.columns.map((c) => [c.id, c]));

  function handleDragStart(event: DragStartEvent) {
    const task = board.tasks.find((t) => t.id === event.active.id) ?? null;
    setActiveTask(task);
    if (task) onSelectTask(task.id);
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveTask(null);
    if (!over) return;

    const draggedId = String(active.id);
    const overId = String(over.id);
    if (draggedId === overId) return;

    const draggedTask = board.tasks.find((t) => t.id === draggedId);
    if (!draggedTask) return;

    // Dropped onto a column directly
    const overColumn = colMap.get(overId);
    if (overColumn) {
      const colTasks = board.tasks
        .filter((t) => t.columnId === overColumn.id && t.id !== draggedId)
        .sort((a, b) => a.position - b.position);
      await onMoveTask(draggedId, overColumn.id, colTasks.length);
      return;
    }

    // Dropped onto another task
    const overTask = board.tasks.find((t) => t.id === overId);
    if (!overTask) return;

    const targetColTasks = board.tasks
      .filter((t) => t.columnId === overTask.columnId && t.id !== draggedId)
      .sort((a, b) => a.position - b.position);

    const overIdx = targetColTasks.findIndex((t) => t.id === overTask.id);
    const targetPosition = overIdx === -1 ? targetColTasks.length : overIdx;

    await onMoveTask(draggedId, overTask.columnId, targetPosition);
  }

  async function handleCreateColumn(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newColTitle.trim();
    if (!trimmed) return;
    const wip = newColWip.trim() === '' ? null : Math.max(1, Number(newColWip));
    await onAddColumn(trimmed, Number.isNaN(wip) ? null : wip);
    setNewColTitle('');
    setNewColWip('');
    setAddingCol(false);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-3 py-4 sm:px-5">
        <div className="flex items-start gap-3.5 h-full">
          {board.columns.map((column, idx) => {
            const totalInColumn = board.tasks.filter((t) => t.columnId === column.id).length;
            const visibleTasks = filteredTasks
              .filter((t) => t.columnId === column.id)
              .sort((a, b) => a.position - b.position);

            return (
              <ColumnView
                key={column.id}
                column={column}
                tasks={visibleTasks}
                totalColumnCount={totalInColumn}
                columnIndex={idx}
                totalColumns={board.columns.length}
                selectedTaskId={selectedTaskId}
                currentUserId={currentUserId}
                onSelectTask={onSelectTask}
                onOpenTask={onOpenTask}
                onToggleFocus={onToggleFocus}
                onMoveDirection={onMoveDirection}
                onQuickAdd={onQuickAdd}
                onUpdateColumn={onUpdateColumn}
                onDeleteColumn={onDeleteColumn}
              />
            );
          })}

          {/* Add Column Card */}
          <div className="w-[272px] shrink-0">
            {addingCol ? (
              <form
                onSubmit={handleCreateColumn}
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <input
                  autoFocus
                  value={newColTitle}
                  onChange={(e) => setNewColTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setAddingCol(false);
                  }}
                  placeholder="Column title (e.g. QA)"
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={newColWip}
                  onChange={(e) => setNewColWip(e.target.value)}
                  placeholder="Optional WIP limit (e.g. 3)"
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono-num outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAddingCol(false)}
                    className="px-2.5 py-1 rounded-md text-xs hover:bg-[var(--bg-muted)]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-md text-xs font-medium text-white"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    Add column
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingCol(true)}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed py-3 text-xs font-medium hover:bg-[var(--bg-muted)] transition-colors"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-muted)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Add column
              </button>
            )}
          </div>
        </div>
      </div>

      <DragOverlay>
        {activeTask && colMap.get(activeTask.columnId) ? (
          <div className="w-[270px] rotate-[1.5deg]">
            <TaskCard
              task={activeTask}
              column={colMap.get(activeTask.columnId)!}
              isSelected={false}
              canMoveLeft={false}
              canMoveRight={false}
              currentUserId={currentUserId}
              isOverlay
              onSelect={() => {}}
              onOpen={() => {}}
              onToggleFocus={() => {}}
              onMoveDirection={() => {}}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
