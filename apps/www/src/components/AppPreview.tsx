import type { Lang } from '../i18n';
import { getDictionary } from '../i18n';
import {
  Bold,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code,
  FileText,
  Folder,
  GitBranch,
  Image,
  Italic,
  Link2,
  List,
  ListOrdered,
  Menu,
  Network,
  Quote,
  Search,
  Settings,
  Strikethrough,
  Trash2,
} from 'lucide-react';

const TOOLBAR_ICONS = [
  Bold,
  Italic,
  Strikethrough,
  Code,
  Quote,
  List,
  ListOrdered,
  Link2,
  Image,
];

interface Props {
  lang: Lang;
}

export function AppPreview({ lang }: Props) {
  const t = getDictionary(lang).appPreview;
  return (
    <div
      className="relative mx-auto w-full max-w-5xl select-none"
      aria-hidden="true"
    >
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-tr from-app-accent/20 via-transparent to-[#863bff]/15 blur-2xl" />

      <div className="overflow-hidden rounded-xl border border-app-border-strong bg-app-window shadow-2xl shadow-black/60">
        {/* Window title bar */}
        <div
          style={{ WebkitAppRegion: 'drag' } as any}
          className="flex h-9 shrink-0 items-center gap-1 border-b border-app-border bg-app-base pr-2 select-none"
        >
          <div
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className="flex shrink-0 items-center justify-center pl-2"
          >
            <button
              type="button"
              aria-label="Menu"
              className="rounded-none p-1 text-app-text-muted hover:bg-app-hover hover:text-app-text-primary"
            >
              <Menu size={16} />
            </button>
          </div>
          <div
            style={{ WebkitAppRegion: 'drag' } as any}
            className="flex min-w-0 flex-1 items-center"
          />
          <div
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className="flex shrink-0 items-center pr-1"
          >
            <button
              type="button"
              aria-label="Graph view"
              title="Graph view"
              className="rounded-none p-1 text-app-text-muted hover:bg-app-hover hover:text-app-text-primary"
            >
              <Network size={16} />
            </button>
          </div>
        </div>

        <div className="flex h-[380px] sm:h-[420px] md:h-[480px]">
          {/* Sidebar */}
          <div className="hidden w-52 shrink-0 flex-col border-r border-app-border bg-app-sidebar p-2 sm:flex">
            <div className="flex gap-0.5 mb-2">
              <button
                type="button"
                aria-pressed="true"
                className="flex shrink-0 items-center justify-center rounded-none p-1 text-app-accent border-b-2 border-app-accent"
              >
                <Folder size={14} />
              </button>
              <button
                type="button"
                className="flex shrink-0 items-center justify-center rounded-none p-1 text-app-text-muted hover:text-app-text-primary"
              >
                <Calendar size={14} />
              </button>
              <button
                type="button"
                className="flex shrink-0 items-center justify-center rounded-none p-1 text-app-text-muted hover:text-app-text-primary"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                className="flex shrink-0 items-center justify-center rounded-none p-1 text-app-text-muted hover:text-app-text-primary"
              >
                <GitBranch size={14} />
              </button>
            </div>

            <div className="mb-2 flex items-center gap-1.5 rounded-md border border-app-border bg-app-bg px-2 py-1 text-[10px] text-app-text-muted">
              <Search className="h-3 w-3" />
              {t.searchPlaceholder}
            </div>

            <div className="space-y-0.5 text-[11px]">
              <div className="flex items-center gap-1 px-1.5 py-1 text-app-text-secondary">
                <ChevronDown className="h-3 w-3 shrink-0" />
                daily
              </div>
              <div className="flex items-center gap-1 px-1.5 py-1 pl-5 text-app-text-muted">
                <FileText className="h-3 w-3 shrink-0" />
                <span className="truncate">2026-12-07.md</span>
              </div>
              <div className="flex items-center gap-1 px-1.5 py-1 pl-5 text-app-text-muted">
                <FileText className="h-3 w-3 shrink-0" />
                <span className="truncate">2026-12-06.md</span>
              </div>
              <div className="mt-1 flex items-center gap-1 px-1.5 py-1 text-app-text-secondary">
                <ChevronDown className="h-3 w-3 shrink-0" />
                notes
              </div>
              <div className="flex items-center gap-1 rounded-md bg-app-accent/15 px-1.5 py-1 pl-5 text-app-text-primary ring-1 ring-app-accent/30 ring-inset">
                <FileText className="h-3 w-3 shrink-0 text-app-accent" />
                <span className="truncate">{t.noteTitle}</span>
              </div>
              <div className="flex items-center gap-1 px-1.5 py-1 pl-5 text-app-text-muted">
                <FileText className="h-3 w-3 shrink-0" />
                <span className="truncate">Reading list.md</span>
              </div>
              <div className="mt-1 flex items-center gap-1 px-1.5 py-1 text-app-text-secondary">
                <ChevronRight className="h-3 w-3 shrink-0" />
                projects
              </div>
              <div className="mt-1 flex items-center gap-1 px-1.5 py-1 text-app-text-secondary">
                <ChevronRight className="h-3 w-3 shrink-0" />
                archive
              </div>
            </div>

            <div className="mt-auto flex items-center gap-2 border-t border-app-border pt-2 text-[10px] text-app-text-muted">
              <Settings className="h-3 w-3" />
              {t.settings}
              <span className="ml-auto rounded bg-app-hover px-1 py-0.5 text-[9px]">
                {t.shortcut}
              </span>
            </div>
          </div>

          {/* Editor */}
          <div className="flex min-w-0 flex-1 flex-col bg-app-bg">
            {/* Title bar */}
            <div className="flex shrink-0 items-center border-b border-app-border bg-app-bg px-4 py-2">
              <input
                type="text"
                defaultValue={t.noteTitleInput}
                className="flex-1 bg-transparent text-lg font-semibold text-app-text-primary outline-none placeholder:text-app-text-muted focus:ring-0"
                placeholder={t.noteTitlePlaceholder}
              />
            </div>

            {/* Tags */}
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-app-border bg-app-bg px-4 py-1.5">
              {t.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-app-accent/10 px-2 py-0.5 text-[9px] text-app-accent"
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* Toolbar */}
            <div className="flex shrink-0 items-center gap-2 border-b border-app-border px-3 text-app-text-muted">
              {TOOLBAR_ICONS.map((Icon, index) => (
                <Icon key={index} className="h-3 w-3" />
              ))}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-hidden p-4 md:p-6">
              <div className="mx-auto max-w-xl font-mono text-[10px] leading-relaxed md:text-[11px]">
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {t.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-app-accent/10 px-2 py-0.5 text-[9px] text-app-accent"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="mb-2 text-base font-semibold tracking-tight text-app-text-primary md:text-lg">
                  Building a second brain
                </div>

                <p className="mb-2 text-app-text-secondary">
                  A place to collect, connect, and{' '}
                  <span className="text-app-accent underline decoration-app-accent/40 underline-offset-2">
                    [[compost ideas]]
                  </span>{' '}
                  into something useful.
                </p>

                <div className="mb-2 space-y-1 text-app-text-secondary">
                  <div className="flex items-start gap-1.5">
                    <span className="mt-[2px] flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-[3px] bg-app-accent">
                      <CheckCircle2 className="h-2 w-2 text-app-accent-fg" />
                    </span>
                    Write every day
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="mt-[2px] h-2.5 w-2.5 shrink-0 rounded-[3px] border border-app-border-strong" />
                    Link notes with{' '}
                    <code className="rounded bg-app-surface px-1 py-0.5 text-[9px] text-app-text-primary">
                      [[wiki-links]]
                    </code>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="mt-[2px] h-2.5 w-2.5 shrink-0 rounded-[3px] border border-app-border-strong" />
                    Review the graph on Fridays
                  </div>
                </div>

                <div className="mb-2 border-l-2 border-app-accent/50 pl-2 text-app-text-muted">
                  The value is in the connections, not the notes.
                </div>

                <div className="rounded-md border border-app-border bg-app-surface/60 p-2">
                  <div className="mb-1 flex items-center gap-1 text-[9px] text-app-text-muted">
                    <Code className="h-2.5 w-2.5" />
                    ts
                  </div>
                  <pre className="text-[9px] text-app-text-secondary">
                    <code>
                      <span className="text-[#c678dd]">const</span> idea ={' '}
                      <span className="text-[#98c379]">&apos;seed&apos;</span>
                      {''};
                      <br />
                      <span className="text-[#c678dd]">export</span> {'{'} idea{' '}
                      {'}'};
                    </code>
                  </pre>
                </div>

                <span className="mt-2 inline-block h-3 w-px animate-pulse-soft bg-app-accent align-middle" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
