import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import type { Board, BoardActivityEvent } from '../../shared/types';
import { api } from '../api';

interface ActivityReplayModalProps {
  board: Board;
  refreshKey: number;
  onClose: () => void;
}

export function ActivityReplayModal({ board, refreshKey, onClose }: ActivityReplayModalProps) {
  const [events, setEvents] = useState<BoardActivityEvent[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.getBoardActivity(board.id)
      .then((latestFirst) => {
        if (!active) return;
        setEvents(latestFirst.reverse());
        setSelectedIndex(Math.max(0, latestFirst.length - 1));
        setError(null);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [board.id, refreshKey]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setSelectedIndex((index) => Math.min(events.length - 1, index + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [events.length, playing]);

  useEffect(() => {
    if (playing && selectedIndex >= events.length - 1) setPlaying(false);
  }, [events.length, playing, selectedIndex]);

  const selected = events[selectedIndex];
  const snapshot = selected?.snapshot;
  const eventTime = useMemo(
    () => (selected ? new Date(selected.createdAt).toLocaleString() : ''),
    [selected]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-replay-title"
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b p-5" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <h2 id="activity-replay-title" className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Activity history & replay
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Review recorded workflow changes. Replay is a read-only snapshot and does not change the live board.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 hover:bg-[var(--bg-muted)]">
            <X className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>Loading activity…</div>
        ) : error ? (
          <div role="alert" className="p-8 text-center text-xs text-rose-500">{error}</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            No activity recorded yet. Changes made from now on will appear here.
          </div>
        ) : (
          <>
            <div className="grid min-h-0 flex-1 gap-4 overflow-hidden p-5 md:grid-cols-[minmax(0,1fr)_280px]">
              <div className="min-h-0 overflow-auto">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {selected?.summary}
                    </p>
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {selected?.actorName} · {eventTime}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-1 text-[10px] font-medium" style={{ color: 'var(--accent)' }}>
                    {selectedIndex + 1} / {events.length}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {(snapshot?.columns ?? []).map((column) => (
                    <div key={column.id} className="min-h-24 rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{column.title}</h3>
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {snapshot?.tasks.filter((task) => task.columnId === column.id).length ?? 0}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {(snapshot?.tasks ?? [])
                          .filter((task) => task.columnId === column.id)
                          .map((task) => (
                            <article key={task.id} className="rounded-lg border p-2" style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)' }}>
                              <p className="text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>{task.title}</p>
                              <div className="mt-1 flex flex-wrap gap-1">
                                <span className="rounded px-1.5 py-0.5 text-[9px]" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                                  {task.priority}
                                </span>
                                {task.lockedByName && (
                                  <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-700 dark:text-amber-300">
                                    {task.lockedByName}
                                  </span>
                                )}
                              </div>
                            </article>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <aside className="min-h-0 overflow-auto border-t pt-3 md:border-l md:border-t-0 md:pl-4 md:pt-0" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Timeline</h3>
                <ol className="space-y-1">
                  {events.map((event, index) => (
                    <li key={event.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIndex(index);
                          setPlaying(false);
                        }}
                        className={`w-full rounded-lg px-2.5 py-2 text-left ${index === selectedIndex ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-muted)]'}`}
                        style={{ color: index === selectedIndex ? 'var(--accent)' : 'var(--text-primary)' }}
                      >
                        <span className="block truncate text-[11px] font-medium">{event.summary}</span>
                        <span className="mt-0.5 block text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {event.actorName} · {new Date(event.createdAt).toLocaleString()}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </aside>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <button type="button" aria-label="First event" onClick={() => { setSelectedIndex(0); setPlaying(false); }} className="rounded-md p-1.5 hover:bg-[var(--bg-muted)]">
                <SkipBack className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
              </button>
              <button type="button" aria-label={playing ? 'Pause replay' : 'Play replay'} onClick={() => setPlaying((value) => !value)} className="rounded-md p-1.5 hover:bg-[var(--bg-muted)]">
                {playing ? <Pause className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} /> : <Play className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />}
              </button>
              <button type="button" aria-label="Next event" onClick={() => setSelectedIndex((index) => Math.min(events.length - 1, index + 1))} className="rounded-md p-1.5 hover:bg-[var(--bg-muted)]">
                <SkipForward className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
              </button>
              <input
                type="range"
                min={0}
                max={events.length - 1}
                value={selectedIndex}
                aria-label="Replay timeline"
                onChange={(event) => { setSelectedIndex(Number(event.target.value)); setPlaying(false); }}
                className="min-w-28 flex-1 accent-[var(--accent)]"
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
