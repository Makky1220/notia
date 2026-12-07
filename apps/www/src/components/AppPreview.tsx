import {
  Bold,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code,
  FileText,
  Image,
  Italic,
  Link2,
  List,
  ListOrdered,
  Network,
  Plus,
  Quote,
  Search,
  Settings,
  Strikethrough,
  X,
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

export function AppPreview() {
  return (
    <div
      className="relative mx-auto w-full max-w-5xl select-none"
      aria-hidden="true"
    >
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-tr from-app-accent/20 via-transparent to-[#863bff]/15 blur-2xl" />

      <div className="overflow-hidden rounded-xl border border-app-border-strong bg-app-window shadow-2xl shadow-black/60">
        {/* Window chrome */}
        <div className="flex h-9 items-center gap-2 border-b border-app-border bg-app-sidebar px-3">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          </div>
          <span className="flex-1 text-center text-[10px] font-medium text-app-text-muted">
            Note App — Notes
          </span>
          <div className="flex gap-2 text-app-text-muted">
            <Search className="h-3 w-3" />
            <Network className="h-3 w-3" />
            <Settings className="h-3 w-3" />
          </div>
        </div>

        <div className="flex h-[380px] sm:h-[420px] md:h-[480px]">
          {/* Sidebar */}
          <div className="hidden w-52 shrink-0 flex-col border-r border-app-border bg-app-sidebar p-2 sm:flex">
            <div className="mb-2 flex items-center gap-0.5 text-[10px] text-app-text-muted">
              <span className="rounded bg-app-hover px-1.5 py-0.5 text-app-text-primary">
                File
              </span>
              <span className="px-1.5 py-0.5">Tags</span>
              <span className="px-1.5 py-0.5">Calendar</span>
              <span className="px-1.5 py-0.5">Trash</span>
            </div>

            <div className="mb-2 flex items-center gap-1.5 rounded-md border border-app-border bg-app-bg px-2 py-1 text-[10px] text-app-text-muted">
              <Search className="h-3 w-3" />
              Search notes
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
                <span className="truncate">Building a second brain.md</span>
              </div>
              <div className="flex items-center gap-1 px-1.5 py-1 pl-5 text-app-text-muted">
                <FileText className="h-3 w-3 shrink-0" />
                <span className="truncate">Reading list.md</span>
              </div>
              <div className="flex items-center gap-1 px-1.5 py-1 text-app-text-secondary">
                <ChevronRight className="h-3 w-3 shrink-0" />
                projects
              </div>
              <div className="flex items-center gap-1 px-1.5 py-1 text-app-text-secondary">
                <ChevronRight className="h-3 w-3 shrink-0" />
                archive
              </div>
            </div>

            <div className="mt-auto flex items-center gap-2 border-t border-app-border pt-2 text-[10px] text-app-text-muted">
              <Settings className="h-3 w-3" />
              Settings
              <span className="ml-auto rounded bg-app-hover px-1 py-0.5 text-[9px]">
                ⌘P
              </span>
            </div>
          </div>

          {/* Editor */}
          <div className="flex min-w-0 flex-1 flex-col bg-app-bg">
            <div className="flex h-8 items-center gap-1 border-b border-app-border bg-app-surface/40 px-2 text-[10px]">
              <div className="flex items-center gap-1.5 rounded-t bg-app-bg px-2 py-1.5 text-app-text-primary">
                Building a second brain.md
                <X className="h-2.5 w-2.5 text-app-text-muted" />
              </div>
              <Plus className="h-3 w-3 text-app-text-muted" />
            </div>

            <div className="flex h-8 items-center gap-2 border-b border-app-border px-3 text-app-text-muted">
              {TOOLBAR_ICONS.map((Icon, index) => (
                <Icon key={index} className="h-3 w-3" />
              ))}
              <span className="ml-auto text-[9px] text-app-text-muted">
                Editor / Split / Preview
              </span>
            </div>

            <div className="flex-1 overflow-hidden p-4 md:p-6">
              <div className="mx-auto max-w-xl font-mono text-[10px] leading-relaxed md:text-[11px]">
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {['pkm', 'writing', 'ideas'].map((tag) => (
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

      {/* Floating autosave toast */}
      <div className="absolute -bottom-12 -left-8 hidden animate-float-slow items-center gap-2 rounded-lg border border-app-border bg-app-surface/95 px-3 py-2 shadow-xl shadow-black/30 backdrop-blur lg:flex">
        <CheckCircle2 className="h-3.5 w-3.5 text-app-success" />
        <div>
          <div className="text-[10px] font-medium text-app-text-primary">
            Autosaved
          </div>
          <div className="text-[9px] text-app-text-muted">2 seconds ago</div>
        </div>
      </div>

      {/* Floating graph card */}
      <div className="absolute -right-3 -bottom-10 hidden w-64 rounded-xl border border-app-border-strong bg-app-surface/95 p-3 shadow-xl shadow-black/40 backdrop-blur md:block">
        <div className="mb-1 flex items-center justify-between text-[10px]">
          <span className="flex items-center gap-1.5 font-medium text-app-text-secondary">
            <Network className="h-3 w-3" />
            Graph view
          </span>
          <span className="text-[9px] text-app-text-muted">18 links</span>
        </div>
        <svg viewBox="0 0 224 104" className="h-24 w-full">
          <g stroke="var(--app-border-strong)" strokeWidth="1">
            <line x1="46" y1="62" x2="96" y2="30" />
            <line x1="46" y1="62" x2="92" y2="86" />
            <line x1="96" y1="30" x2="152" y2="46" />
            <line x1="92" y1="86" x2="152" y2="46" />
            <line x1="152" y1="46" x2="190" y2="24" />
            <line x1="152" y1="46" x2="182" y2="78" />
          </g>
          <circle cx="46" cy="62" r="7" fill="var(--app-accent)" />
          <circle cx="96" cy="30" r="5" fill="var(--app-text-muted)" />
          <circle cx="92" cy="86" r="4.5" fill="var(--app-text-muted)" />
          <circle cx="152" cy="46" r="6" fill="#863bff" />
          <circle cx="190" cy="24" r="3.5" fill="var(--app-text-muted)" />
          <circle cx="182" cy="78" r="4" fill="var(--app-text-muted)" />
          <text
            x="46"
            y="79"
            textAnchor="middle"
            fontSize="7"
            fill="var(--app-text-secondary)"
          >
            daily
          </text>
          <text
            x="152"
            y="63"
            textAnchor="middle"
            fontSize="7"
            fill="var(--app-text-secondary)"
          >
            ideas
          </text>
        </svg>
        <div className="mt-1 flex items-center justify-between border-t border-app-border pt-2 text-[9px] text-app-text-muted">
          <span>12 notes</span>
          <span>Force-directed</span>
        </div>
      </div>
    </div>
  );
}
