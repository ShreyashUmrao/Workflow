import { useState } from 'react';
import { ArrowRight, Link2, Plus } from 'lucide-react';
import { api } from '../api';

interface EmptyWorkspaceProps {
  notice: { text: string; tone: 'info' | 'error' } | null;
  onCreateBoard: (name: string) => Promise<void>;
  onJoin: (result: { status: 'owner' | 'member' | 'pending'; boardName: string }) => Promise<void>;
}

function inviteTokenFrom(value: string): string {
  const match = value.trim().match(/\/join\/([a-f0-9]{64})(?:\/|$)/i);
  return match?.[1] ?? value.trim();
}

export function EmptyWorkspace({ notice, onCreateBoard, onJoin }: EmptyWorkspaceProps) {
  const [boardName, setBoardName] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function createBoard(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onCreateBoard(boardName.trim() || 'My Workflow');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function requestAccess(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api.requestToJoin(inviteTokenFrom(inviteLink));
      await onJoin(result);
      setMessage(
        result.status === 'pending'
          ? `Your request to join "${result.boardName}" is waiting for admin approval.`
          : `You already have access to "${result.boardName}".`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-5 py-10">
      <div className="w-full max-w-2xl">
        <div className="mb-7 text-center">
          <div
            className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Link2 className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            Your workspace is empty
          </h1>
          <p className="mt-2 text-sm" style={{ color: 'var(--text-muted)' }}>
            Workflows are private. Create one for yourself or request access with an invite link.
          </p>
        </div>

        {(notice || message) && (
          <p
            className={`mb-4 rounded-lg border px-3 py-2 text-xs ${
              notice?.tone === 'error'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {message ?? notice?.text}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <form
            onSubmit={createBoard}
            className="rounded-2xl border p-5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <Plus className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Create a private workflow</h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Only you can see it until you invite someone and approve their request.
            </p>
            <input
              value={boardName}
              onChange={(event) => setBoardName(event.target.value)}
              placeholder="Workflow name"
              aria-label="Workflow name"
              className="mt-4 w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
            <button
              type="submit"
              disabled={busy}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium text-white disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              Create workflow <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <form
            onSubmit={requestAccess}
            className="rounded-2xl border p-5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <Link2 className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Join a workflow</h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Enter an invite link to request access. The admin must approve you; paste the link again after approval to open the workflow.
            </p>
            <input
              value={inviteLink}
              onChange={(event) => setInviteLink(event.target.value)}
              placeholder="Paste invite link"
              aria-label="Invite link"
              required
              className="mt-4 w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
            <button
              type="submit"
              disabled={busy}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border py-2 text-xs font-medium disabled:opacity-60"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Request access <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
