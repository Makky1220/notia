import { type GitCommit, type GitFileStatus } from '#preload/index.d';
import {
  Clock,
  Copy,
  FileText,
  GitBranch,
  Minus,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@notia/ui';

export interface Props {
  /** Whether the git tab is currently selected. */
  isOpen: boolean;
  /** Whether git is available for the current vault. */
  gitEnabled: boolean;
  status: GitFileStatus[];
  log: GitCommit[];
  diff: string | null;
  selectedFile: string | null;
  isCommitting: boolean;
  commitMessage: string;
  onRefresh: () => void;
  onCommitMessageChange: (value: string) => void;
  onCommit: () => void;
  onStage: (path: string) => void;
  onUnstage: (path: string) => void;
  onDiscard: (path: string) => void;
  onSelectFile: (path: string | null) => void;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  ' M': { label: 'Modified', color: 'text-app-text-warning' },
  'M ': { label: 'Staged', color: 'text-app-text-success' },
  MM: { label: 'Staged + Modified', color: 'text-app-text-warning' },
  'A ': { label: 'Staged', color: 'text-app-text-success' },
  AM: { label: 'Staged + Modified', color: 'text-app-text-warning' },
  ' D': { label: 'Deleted', color: 'text-app-text-danger' },
  'D ': { label: 'Staged', color: 'text-app-text-success' },
  AD: { label: 'Staged + Deleted', color: 'text-app-text-danger' },
  '??': { label: 'Untracked', color: 'text-app-text-muted' },
  'R ': { label: 'Renamed', color: 'text-app-text-success' },
  ' C': { label: 'Copied', color: 'text-app-text-success' },
  ' T': { label: 'Type changed', color: 'text-app-text-warning' },
  ' UU': { label: 'Unmerged', color: 'text-app-text-danger' },
};

function statusBadge(xy: string) {
  const info = STATUS_LABELS[xy] ?? {
    label: xy.trim() || 'Unknown',
    color: 'text-app-text-muted',
  };
  return (
    <span
      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-mono ${info.color}`}
    >
      {info.label}
    </span>
  );
}

export function GitView({
  isOpen,
  gitEnabled,
  status,
  log,
  diff,
  selectedFile,
  isCommitting,
  commitMessage,
  onRefresh,
  onCommitMessageChange,
  onCommit,
  onStage,
  onUnstage,
  onDiscard,
  onSelectFile,
}: Props) {
  if (!isOpen) return null;

  const hasChanges = status.length > 0;
  const stagedCount = status.filter((s) => s.staged).length;

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden bg-app-surface">
      {/* Header */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-app-border bg-app-base px-3 text-sm font-medium text-app-text-primary">
        <div className="flex items-center gap-2">
          <GitBranch size={14} className="text-app-text-muted" />
          <span>Git</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="icon"
            size="sm"
            onClick={onRefresh}
            title="Refresh"
            aria-label="Refresh git status"
            disabled={!gitEnabled}
          >
            <RefreshCw size={14} />
          </Button>
        </div>
      </div>

      {!gitEnabled && (
        <div className="flex min-h-0 flex-col items-center justify-center gap-3 py-24 text-app-text-muted">
          <Clock size={32} className="shrink-0 opacity-50" />
          <p className="text-sm">
            Git is not available on this machine. Version snapshots are
            disabled.
          </p>
        </div>
      )}

      {gitEnabled && (
        <>
          {/* Commit form */}
          <div className="border-b border-app-border px-3 py-2">
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-app-text-secondary">
                <Plus size={12} className="shrink-0" />
                <span>Commit message</span>
              </label>
              <textarea
                value={commitMessage}
                onChange={(e) => onCommitMessageChange(e.target.value)}
                placeholder="e.g. chore: autosave notes"
                rows={2}
                className="min-h-[64px] w-full rounded-md border border-app-border bg-app-base px-2 py-1.5 text-xs text-app-text-primary placeholder:text-app-text-muted outline-none focus:border-app-accent disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isCommitting}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-end gap-2">
              <span className="ml-auto text-[10px] text-app-text-muted">
                {stagedCount} staged
              </span>
              <Button
                variant="primary"
                size="sm"
                onClick={onCommit}
                disabled={isCommitting || stagedCount === 0}
              >
                Commit
              </Button>
            </div>
          </div>

          {/* File list */}
          <div className="min-h-0 flex-1 overflow-y-auto border-b border-app-border">
            <div className="px-3 py-2 flex items-center justify-between border-b border-app-border bg-app-base/50">
              <span className="text-xs font-medium text-app-text-secondary">
                Changes ({hasChanges ? status.length : 0})
              </span>
              {hasChanges && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onSelectFile(null)}
                  title="Clear diff"
                  aria-label="Clear diff"
                >
                  <X size={12} />
                </Button>
              )}
            </div>
            {hasChanges ? (
              <div className="divide-y divide-app-border">
                {status.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => onSelectFile(file.path)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-app-surface-hover"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      {statusBadge(file.xy)}
                      <span className="truncate text-xs text-app-text-primary">
                        {file.path}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {!file.staged && (
                        <Button
                          variant="icon"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStage(file.path);
                          }}
                          title="Stage"
                          aria-label={`Stage ${file.path}`}
                        >
                          <Plus size={12} />
                        </Button>
                      )}
                      {file.staged && (
                        <Button
                          variant="icon"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUnstage(file.path);
                          }}
                          title="Unstage"
                          aria-label={`Unstage ${file.path}`}
                        >
                          <Minus size={12} />
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDiscard(file.path);
                          onSelectFile(null);
                        }}
                        title="Discard changes"
                        aria-label={`Discard ${file.path}`}
                      >
                        <Trash2 size={12} />
                      </Button>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex min-h-0 flex-col items-center justify-center gap-2 py-20 text-app-text-muted">
                <FileText size={32} className="shrink-0 opacity-50" />
                <p className="text-xs">No changes to commit</p>
              </div>
            )}
          </div>

          {/* Diff preview */}
          {selectedFile && diff !== null && (
            <div className="min-h-0 flex-1 border-t border-app-border flex flex-col">
              <div className="flex h-9 shrink-0 items-center justify-between border-b border-app-border bg-app-base px-3">
                <div className="flex items-center gap-2 text-xs font-medium text-app-text-secondary">
                  <FileText size={12} className="shrink-0" />
                  <span className="truncate">{selectedFile}</span>
                </div>
                {status.find((s) => s.path === selectedFile)?.untracked && (
                  <span
                    className="text-[10px] text-app-text-muted"
                    title="Untracked files have no diff to show"
                  >
                    [untracked]
                  </span>
                )}
                <Button
                  variant="icon"
                  size="sm"
                  onClick={() => onSelectFile(null)}
                  title="Close diff"
                  aria-label="Close diff"
                >
                  <X size={12} />
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-2">
                <pre className="m-0 text-xs font-mono text-app-text-primary whitespace-pre-wrap break-all">
                  {status.find((s) => s.path === selectedFile)?.untracked
                    ? '(untracked file — no diff)'
                    : diff === ''
                      ? '(no diff)'
                      : diff}
                </pre>
              </div>
            </div>
          )}

          {/* Commit log */}
          <div className="min-h-0 flex-1 border-t border-app-border flex flex-col">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-app-border bg-app-base px-3">
              <span className="text-xs font-medium text-app-text-secondary">
                Recent commits
              </span>
              <Button
                variant="icon"
                size="sm"
                onClick={onRefresh}
                title="Refresh log"
                aria-label="Refresh commit log"
              >
                <RefreshCw size={14} />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {log.length === 0 ? (
                <div className="flex min-h-0 flex-col items-center justify-center gap-2 py-20 text-app-text-muted">
                  <Clock size={32} className="shrink-0 opacity-50" />
                  <p className="text-xs">No commits yet</p>
                </div>
              ) : (
                <div className="divide-y divide-app-border">
                  {log.map((commit) => (
                    <button
                      key={commit.hash}
                      type="button"
                      onClick={() => onSelectFile(null)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-app-surface-hover"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="shrink-0 rounded-md bg-app-bg px-1.5 py-0.5 text-[10px] font-mono text-app-text-muted">
                          {commit.shortHash}
                        </span>
                        <span className="truncate text-xs text-app-text-primary">
                          {commit.subject}
                        </span>
                        <span className="ml-auto text-[10px] text-app-text-muted">
                          {commit.date.slice(0, 16)}
                        </span>
                      </div>
                      <Button
                        variant="icon"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          void navigator.clipboard.writeText(commit.hash);
                        }}
                        title="Copy hash"
                        aria-label={`Copy ${commit.shortHash}`}
                      >
                        <Copy size={12} />
                      </Button>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
