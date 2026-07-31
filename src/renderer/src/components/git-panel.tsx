import { useState } from 'react';
import {
  GitBranch,
  ArrowUp,
  ArrowDown,
  Plus,
  Minus,
  RotateCw,
  GitCommitHorizontal,
  GitPullRequest,
  FileText,
} from 'lucide-react';
import { type GitStatusResult, type GitChange } from '#preload/index.d';

interface Props {
  folderPath: string;
  gitStatus: GitStatusResult | null;
  isGitRepo: boolean;
  onInit: () => Promise<void>;
  onStage: (files: string[]) => Promise<void>;
  onUnstage: (files: string[]) => Promise<void>;
  onCommit: (message: string) => Promise<void>;
  onPush: () => Promise<boolean | { error: string }>;
  onPull: () => Promise<void>;
  onAddRemote: (url: string) => Promise<void>;
  onOpenDiff: (filePath: string, staged: boolean) => void;
  onRefreshStatus: () => Promise<void>;
}

const ChangeGroup = ({
  title,
  changes,
  staged,
  onStage,
  onUnstage,
  onOpenDiff,
}: {
  title: string;
  changes: GitChange[] | string[];
  staged: boolean;
  onStage?: (files: string[]) => void;
  onUnstage?: (files: string[]) => void;
  onOpenDiff?: (filePath: string, staged: boolean) => void;
}) => {
  const items = Array.isArray(changes) ? changes : [];

  if (items.length === 0) return null;

  return (
    <div className="mb-1">
      <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-app-text-muted">
        {title} ({items.length})
      </div>
      {items.map((item) => {
        const path = typeof item === 'string' ? item : item.path;
        const status = typeof item === 'string' ? '?' : item.status;
        return (
          <div
            key={path}
            className="group flex cursor-pointer items-center gap-1 px-3 py-1 text-xs text-app-text-secondary hover:bg-app-surface-hover"
          >
            <span
              className="flex-1 truncate"
              onClick={() => onOpenDiff?.(path, staged)}
            >
              <span className="mr-1 text-app-text-muted">
                {status === 'M' && 'M'}
                {status === 'D' && 'D'}
                {status === 'A' && 'A'}
                {status === '?' && '?'}
                {status === 'C' && 'C'}
                {status === 'R' && 'R'}
              </span>
              {path}
            </span>
            {staged ? (
              <button
                onClick={() => onUnstage?.([path])}
                className="shrink-0 rounded p-0.5 text-app-text-muted opacity-0 transition-opacity hover:text-app-warning group-hover:opacity-100"
                title="Unstage"
              >
                <Minus size={14} />
              </button>
            ) : (
              <button
                onClick={() => onStage?.([path])}
                className="shrink-0 rounded p-0.5 text-app-text-muted opacity-0 transition-opacity hover:text-app-success group-hover:opacity-100"
                title="Stage"
              >
                <Plus size={14} />
              </button>
            )}
            <button
              onClick={() => onOpenDiff?.(path, staged)}
              className="shrink-0 rounded p-0.5 text-app-text-muted opacity-0 transition-opacity hover:text-app-info group-hover:opacity-100"
              title="View diff"
            >
              <FileText size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};

const GitPanel = ({
  folderPath: _folderPath,
  gitStatus,
  isGitRepo,
  onInit,
  onStage,
  onUnstage,
  onCommit,
  onPush,
  onPull,
  onAddRemote,
  onOpenDiff,
  onRefreshStatus,
}: Props) => {
  const [commitMessage, setCommitMessage] = useState('');
  const [showRemoteInput, setShowRemoteInput] = useState(false);
  const [remoteUrl, setRemoteUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isGitRepo || !gitStatus?.isRepo) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
        <GitBranch size={32} className="text-app-text-muted" />
        <p className="text-sm text-app-text-muted">
          This folder is not a git repository.
        </p>
        <button
          onClick={async () => {
            setIsLoading(true);
            try {
              await onInit();
              await onRefreshStatus();
            } finally {
              setIsLoading(false);
            }
          }}
          disabled={isLoading}
          className="rounded-md bg-app-accent-active px-4 py-2 text-sm text-app-accent-fg transition-colors hover:bg-app-accent-hover disabled:opacity-50"
        >
          {isLoading ? 'Initializing...' : 'Initialize Repository'}
        </button>
      </div>
    );
  }

  const handleCommit = async () => {
    if (!commitMessage.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      await onCommit(commitMessage.trim());
      setCommitMessage('');
      await onRefreshStatus();
    } catch {
      setError('Commit failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePush = async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (showRemoteInput && remoteUrl.trim()) {
        await onAddRemote(remoteUrl.trim());
        setShowRemoteInput(false);
        setRemoteUrl('');
      }
      const result = await onPush();
      if (
        typeof result === 'object' &&
        'error' in result &&
        result.error === 'no_remote'
      ) {
        setShowRemoteInput(true);
        return;
      }
      await onRefreshStatus();
    } catch {
      setError('Push failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePull = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await onPull();
      await onRefreshStatus();
    } catch {
      setError('Pull failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-app-border bg-app-base px-3 py-2">
        <div className="flex items-center gap-1.5">
          <GitBranch size={14} className="text-app-accent" />
          <span className="text-sm font-medium text-app-text-primary">
            {gitStatus.branch}
          </span>
          {(gitStatus.ahead ?? 0) > 0 && (
            <span className="rounded bg-app-warning/20 px-1.5 py-0.5 text-[10px] text-app-warning">
              ↑{gitStatus.ahead}
            </span>
          )}
          {(gitStatus.behind ?? 0) > 0 && (
            <span className="rounded bg-app-info/20 px-1.5 py-0.5 text-[10px] text-app-info">
              ↓{gitStatus.behind}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handlePull}
            disabled={isLoading || !gitStatus.hasRemote}
            className="rounded p-1 text-app-text-muted transition-colors hover:text-app-text-secondary hover:bg-app-surface-hover disabled:opacity-30"
            title="Pull"
          >
            <ArrowDown size={14} />
          </button>
          <button
            onClick={handlePush}
            disabled={isLoading}
            className="rounded p-1 text-app-text-muted transition-colors hover:text-app-text-secondary hover:bg-app-surface-hover disabled:opacity-30"
            title="Push"
          >
            <ArrowUp size={14} />
          </button>
          <button
            onClick={onRefreshStatus}
            disabled={isLoading}
            className="rounded p-1 text-app-text-muted transition-colors hover:text-app-text-secondary hover:bg-app-surface-hover disabled:opacity-30"
            title="Refresh"
          >
            <RotateCw size={14} className={isLoading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {gitStatus.conflicted && gitStatus.conflicted.length > 0 && (
          <div className="mx-3 mb-2 rounded-md border border-app-danger bg-app-danger/20 px-3 py-2">
            <p className="text-xs font-medium text-app-danger">
              {gitStatus.conflicted.length} conflict(s) to resolve
            </p>
            {gitStatus.conflicted.map((c) => (
              <p key={c.path} className="mt-1 text-xs text-app-danger">
                {c.path}
              </p>
            ))}
          </div>
        )}

        <ChangeGroup
          title="Staged"
          changes={gitStatus.staged ?? []}
          staged={true}
          onUnstage={onUnstage}
          onOpenDiff={onOpenDiff}
        />
        <ChangeGroup
          title="Changes"
          changes={gitStatus.unstaged ?? []}
          staged={false}
          onStage={onStage}
          onOpenDiff={onOpenDiff}
        />
        <ChangeGroup
          title="Untracked"
          changes={gitStatus.untracked ?? []}
          staged={false}
          onStage={onStage}
          onOpenDiff={onOpenDiff}
        />

        {(!gitStatus.staged || gitStatus.staged.length === 0) &&
          (!gitStatus.unstaged || gitStatus.unstaged.length === 0) &&
          (!gitStatus.untracked || gitStatus.untracked.length === 0) && (
            <div className="flex flex-col items-center gap-2 py-8 text-app-text-muted">
              <GitPullRequest size={24} />
              <p className="text-xs">No changes</p>
            </div>
          )}
      </div>

      {showRemoteInput && (
        <div className="border-t border-app-border bg-app-base px-3 py-2">
          <p className="mb-1 text-[11px] text-app-text-muted">
            No remote configured. Enter remote URL:
          </p>
          <input
            type="text"
            value={remoteUrl}
            onChange={(e) => setRemoteUrl(e.target.value)}
            placeholder="https://github.com/..."
            className="w-full rounded border border-app-border-strong bg-app-surface px-2 py-1 text-xs text-app-text-primary outline-none placeholder:text-app-text-muted focus:border-app-accent-active"
          />
          <button
            onClick={handlePush}
            disabled={isLoading || !remoteUrl.trim()}
            className="mt-2 w-full rounded bg-app-accent-active py-1.5 text-xs text-app-accent-fg transition-colors hover:bg-app-accent-hover disabled:opacity-50"
          >
            Add Remote & Push
          </button>
        </div>
      )}

      <div className="border-t border-app-border bg-app-surface p-3">
        <textarea
          value={commitMessage}
          onChange={(e) => setCommitMessage(e.target.value)}
          placeholder="Commit message..."
          rows={2}
          className="w-full resize-none rounded border border-app-border-strong bg-app-base px-2 py-1.5 text-xs text-app-text-primary outline-none placeholder:text-app-text-muted focus:border-app-accent-active"
        />
        <button
          onClick={handleCommit}
          disabled={
            isLoading ||
            !commitMessage.trim() ||
            ((!gitStatus.staged || gitStatus.staged.length === 0) &&
              (!gitStatus.unstaged || gitStatus.unstaged.length === 0) &&
              (!gitStatus.untracked || gitStatus.untracked.length === 0))
          }
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded bg-app-success-bg py-1.5 text-xs text-app-accent-fg transition-colors hover:bg-app-success-bg-hover disabled:opacity-50"
        >
          <GitCommitHorizontal size={14} />
          Commit
        </button>
        {error && <p className="mt-1 text-[11px] text-app-danger">{error}</p>}
      </div>
    </div>
  );
};

export default GitPanel;
