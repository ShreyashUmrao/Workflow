import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  ['Ctrl/Cmd + K', 'Open Command Palette'],
  ['C or N', 'Quick-add new task'],
  ['1 / 2', 'Switch Board / My Focus view'],
  ['J / K', 'Navigate next / previous task'],
  ['Enter', 'Open selected task drawer'],
  ['H / L', 'Move selected task left / right column'],
  ['F', 'Toggle Focus star on selected task'],
  ['B', 'Toggle Blocked status on selected task'],
  ['Esc', 'Close active drawer or modal'],
  ['?', 'Toggle this shortcuts sheet'],
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="fixed inset-0 bg-black/35 backdrop-blur-[1px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard Shortcuts"
        className="relative z-10 w-full max-w-sm rounded-xl border p-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-modal)',
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Keyboard Shortcuts
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--bg-muted)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2">
          {SHORTCUTS.map(([keys, desc]) => (
            <div key={keys} className="flex items-center justify-between gap-3 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>{desc}</span>
              <kbd
                className="font-mono-num text-[11px] px-2 py-0.5 rounded border shrink-0"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
