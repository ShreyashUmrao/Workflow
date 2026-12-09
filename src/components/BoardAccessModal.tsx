import { useEffect, useState } from 'react';
import { Check, Copy, Link2, UserRound, X } from 'lucide-react';
import type { Board } from '../../shared/types';
import { api } from '../api';

interface BoardAccessModalProps {
  board: Board;
  onClose: () => void;
  onRequestsChanged: () => Promise<void>;
}

type JoinRequest = Awaited<ReturnType<typeof api.listJoinRequests>>[number];

export function BoardAccessModal({ board, onClose, onRequestsChanged }: BoardAccessModalProps) {
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [inviteUrl, setInviteUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadRequests() {
    setLoading(true);
    try {
      setRequests(await api.listJoinRequests(board.id));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRequests();
  }, [board.id]);

  async function createInvite() {
    setError(null);
    try {
      const { token } = await api.createBoardInvite(board.id);
      setInviteUrl(`${window.location.origin}/join/${token}`);
      setCopied(false);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setError(null);
    } catch (err) {
      setError((err as Error).message || 'Could not copy the invite link');
    }
  }

  async function resolveRequest(userId: string, decision: 'approve' | 'reject') {
    setError(null);
    try {
      await api.resolveJoinRequest(board.id, userId, decision);
      await loadRequests();
      await onRequestsChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-access-title"
        className="w-full max-w-lg rounded-2xl border p-5 shadow-2xl"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="board-access-title" className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Manage access
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              {board.name} is private. People need your approval before they can view or edit it.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 hover:bg-[var(--bg-muted)]">
            <X className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        <div className="mt-5 rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
            <Link2 className="h-4 w-4" />
            Invite people
          </div>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Invitees can request access with this link. You must approve each request.
          </p>
          {inviteUrl ? (
            <div className="mt-3 flex gap-2">
              <input
                readOnly
                aria-label="Invite link"
                value={inviteUrl}
                className="min-w-0 flex-1 rounded-lg border px-2.5 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              />
              <button
                type="button"
                onClick={() => void copyInvite()}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void createInvite()}
              className="mt-3 rounded-lg px-3 py-2 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              Generate invite link
            </button>
          )}
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              Join requests
            </h3>
            <button
              type="button"
              onClick={() => void loadRequests()}
              className="text-[11px] font-medium"
              style={{ color: 'var(--accent)' }}
            >
              Refresh
            </button>
          </div>
          {loading ? (
            <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>Loading requests...</p>
          ) : requests.length === 0 ? (
            <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>No pending requests.</p>
          ) : (
            <ul className="mt-2 max-h-56 divide-y overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
              {requests.map((request) => (
                <li key={request.userId} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <UserRound className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                        {request.name}
                      </p>
                      <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {request.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void resolveRequest(request.userId, 'reject')}
                      className="rounded-md border px-2 py-1 text-[11px]"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => void resolveRequest(request.userId, 'approve')}
                      className="rounded-md px-2 py-1 text-[11px] font-medium text-white"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      Approve
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-600">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
