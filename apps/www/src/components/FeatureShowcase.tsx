import {
  Check,
  CheckCircle2,
  FileText,
  GitBranch,
  Lock,
  Search,
} from 'lucide-react';
import { SectionHeading } from './SectionHeading';

function EditorVisual() {
  return (
    <div className="relative rounded-xl border border-app-border bg-app-surface/50 p-3 shadow-2xl shadow-black/30">
      <div className="overflow-hidden rounded-lg border border-app-border bg-app-bg">
        <div className="flex items-center gap-1.5 border-b border-app-border px-3 py-1.5 text-[10px] text-app-text-muted">
          <span className="h-2 w-2 rounded-full bg-[#ff5f57]/70" />
          <span className="h-2 w-2 rounded-full bg-[#febc2e]/70" />
          <span className="h-2 w-2 rounded-full bg-[#28c840]/70" />
          <span className="ml-2 font-mono">daily/2026-12-07.md</span>
          <span className="ml-auto rounded bg-app-hover px-1.5 py-0.5 text-[9px]">
            Split
          </span>
        </div>

        <div className="grid grid-cols-2">
          <div className="space-y-1 border-r border-app-border p-3 font-mono text-[9px] leading-relaxed text-app-text-secondary sm:text-[10px]">
            <div>
              <span className="text-[#c678dd]">#</span> Daily note
            </div>
            <div className="text-app-text-muted">tags: [pkm, writing]</div>
            <div className="pt-1">
              <span className="text-[#c678dd]">##</span> Today
            </div>
            <div>- [x] Ship the redesign</div>
            <div>
              - [ ] Link <span className="text-app-accent">[[ideas]]</span>
            </div>
            <div>
              <span className="text-[#98c379]">**Small steps.**</span>
            </div>
            <div className="text-app-text-muted">&gt; Keep it simple.</div>
            <div className="pt-1 text-[#c678dd]">
              ```ts
              <br />
              <span className="text-app-text-secondary">
                const idea = &apos;seed&apos;;
              </span>
              <br />
              ```
            </div>
            <div className="inline-block h-3 w-px animate-pulse-soft bg-app-accent align-middle" />
          </div>

          <div className="p-3">
            <div className="text-[10px] font-semibold text-app-text-primary sm:text-xs">
              Daily note
            </div>
            <div className="mt-1 flex gap-1">
              {['pkm', 'writing'].map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-app-accent/10 px-1.5 py-0.5 text-[8px] text-app-accent"
                >
                  {tag}
                </span>
              ))}
            </div>
            <div className="mt-2 text-[10px] font-semibold text-app-text-primary">
              Today
            </div>
            <div className="mt-1.5 space-y-1 text-[9px] text-app-text-secondary">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-2.5 w-2.5 text-app-success" />
                <span className="line-through opacity-60">
                  Ship the redesign
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] border border-app-border-strong" />
                Link <span className="text-app-accent">ideas</span>
              </div>
            </div>
            <div className="mt-2 text-[10px] font-semibold text-app-text-primary">
              Small steps.
            </div>
            <div className="mt-2 rounded border border-app-border bg-app-surface/60 p-1.5 font-mono text-[8px] text-app-text-muted">
              const idea = &apos;seed&apos;;
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -bottom-3 right-5 rounded-md border border-app-accent/30 bg-app-accent px-2 py-1 text-[9px] font-medium text-app-accent-fg shadow-lg">
        Live preview on
      </div>
    </div>
  );
}

const GRAPH_NODES = [
  { x: 180, y: 104, r: 11, fill: 'var(--app-accent)', label: 'Ideas' },
  { x: 92, y: 58, r: 7, fill: '#863bff', label: 'Daily' },
  { x: 82, y: 158, r: 6, fill: 'var(--app-text-muted)', label: 'Reading' },
  { x: 272, y: 52, r: 6.5, fill: 'var(--app-text-muted)', label: 'Projects' },
  { x: 286, y: 160, r: 5.5, fill: '#863bff', label: 'Archive' },
  { x: 196, y: 184, r: 4.5, fill: 'var(--app-text-muted)', label: null },
] as const;

const GRAPH_EDGES = [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
  [0, 5],
  [1, 3],
  [2, 5],
  [3, 4],
] as const;

function GraphVisual() {
  return (
    <div className="rounded-xl border border-app-border bg-app-surface/50 p-3 shadow-2xl shadow-black/30">
      <div className="overflow-hidden rounded-lg border border-app-border bg-app-bg">
        <div className="flex items-center justify-between border-b border-app-border px-3 py-2 text-[10px]">
          <span className="font-medium text-app-text-secondary">
            Graph view
          </span>
          <span className="text-app-text-muted">12 notes · 18 links</span>
        </div>

        <svg viewBox="0 0 360 220" className="h-56 w-full sm:h-64">
          <defs>
            <radialGradient id="graph-glow" cx="50%" cy="50%" r="50%">
              <stop
                offset="0%"
                stopColor="var(--app-accent)"
                stopOpacity="0.16"
              />
              <stop
                offset="100%"
                stopColor="var(--app-accent)"
                stopOpacity="0"
              />
            </radialGradient>
          </defs>
          <circle cx="180" cy="110" r="110" fill="url(#graph-glow)" />
          <g stroke="var(--app-border-strong)" strokeWidth="1.2">
            {GRAPH_EDGES.map(([from, to]) => {
              const a = GRAPH_NODES[from];
              const b = GRAPH_NODES[to];
              return (
                <line
                  key={`${from}-${to}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                />
              );
            })}
          </g>
          {GRAPH_NODES.map((node) => (
            <g key={node.label ?? `${node.x}-${node.y}`}>
              <circle
                cx={node.x}
                cy={node.y}
                r={node.r + 5}
                fill={node.fill}
                opacity="0.12"
              />
              <circle
                cx={node.x}
                cy={node.y}
                r={node.r}
                fill={node.fill}
                className={node.label === 'Ideas' ? 'animate-pulse-soft' : ''}
              />
              {node.label ? (
                <text
                  x={node.x}
                  y={node.y + node.r + 12}
                  textAnchor="middle"
                  fontSize="9"
                  fill="var(--app-text-secondary)"
                >
                  {node.label}
                </text>
              ) : null}
            </g>
          ))}
        </svg>

        <div className="flex items-center justify-between border-t border-app-border px-3 py-2 text-[9px] text-app-text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-app-accent" /> note
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-px w-4 bg-app-border-strong" /> wiki-link
          </span>
          <span>Drag · zoom · focus</span>
        </div>
      </div>
    </div>
  );
}

const SEARCH_RESULTS = [
  {
    title: 'Building a second brain',
    before: 'Treat ',
    match: 'zettelkasten',
    after: ' as a conversation, not a filing cabinet.',
    tags: ['pkm', 'ideas'],
  },
  {
    title: 'How I take notes',
    before: 'My ',
    match: 'zettelkasten',
    after: ' has three rules: atomic, linked, and written for future me.',
    tags: ['writing'],
  },
  {
    title: 'Reading list',
    before: 'Books on ',
    match: 'zettelkasten',
    after: ', spaced repetition, and knowledge work.',
    tags: ['reading'],
  },
] as const;

function SearchVisual() {
  return (
    <div className="rounded-xl border border-app-border bg-app-surface/50 shadow-2xl shadow-black/30">
      <div className="flex items-center gap-2 border-b border-app-border bg-app-surface/60 px-3 py-2.5">
        <Search className="h-3.5 w-3.5 text-app-text-muted" />
        <span className="text-xs text-app-text-primary">zettelkasten</span>
        <span className="ml-auto rounded border border-app-border bg-app-bg px-1.5 py-0.5 font-mono text-[9px] text-app-text-muted">
          ⌘F
        </span>
      </div>

      <div className="divide-y divide-app-border/60">
        {SEARCH_RESULTS.map((result) => (
          <div
            key={result.title}
            className="px-3 py-2.5 transition-colors hover:bg-app-surface/40"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-app-text-primary">
              <FileText className="h-3 w-3 text-app-text-muted" />
              {result.title}
            </div>
            <p className="mt-1 pl-[18px] text-[10px] leading-relaxed text-app-text-muted">
              {result.before}
              <mark className="rounded bg-app-accent/20 px-0.5 text-app-accent">
                {result.match}
              </mark>
              {result.after}
            </p>
            <div className="mt-1.5 flex gap-1 pl-[18px]">
              {result.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-app-hover px-1.5 py-0.5 text-[8px] text-app-text-muted"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-app-border px-3 py-2 text-[9px] text-app-text-muted">
        <span>3 notes</span>
        <span>Indexed locally · offline</span>
      </div>
    </div>
  );
}

const COMMITS = [
  {
    message: 'chore: autosave 2026-12-07 09:41:08',
    meta: '3 files changed · just now',
    active: true,
  },
  {
    message: 'chore: autosave 2026-12-07 09:38:52',
    meta: '1 file changed · 2 minutes ago',
    active: false,
  },
  {
    message: 'chore: autosave 2026-12-07 09:36:19',
    meta: '2 files changed · 5 minutes ago',
    active: false,
  },
] as const;

function GitVisual() {
  return (
    <div className="rounded-xl border border-app-border bg-app-surface/50 shadow-2xl shadow-black/30">
      <div className="flex items-center gap-2 border-b border-app-border px-3 py-2.5 text-[10px]">
        <GitBranch className="h-3.5 w-3.5 text-app-text-muted" />
        <span className="font-mono text-app-text-secondary">vault/.git</span>
        <span className="rounded bg-app-hover px-1.5 py-0.5 font-mono text-[9px] text-app-text-muted">
          main
        </span>
        <span className="ml-auto flex items-center gap-1 text-app-success">
          <span className="h-1.5 w-1.5 rounded-full bg-app-success" />
          clean
        </span>
      </div>

      <ol className="relative m-4 space-y-4 border-l border-app-border pl-4">
        {COMMITS.map((commit) => (
          <li key={commit.message} className="relative">
            <span
              className={`absolute top-1 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-app-surface ${
                commit.active ? 'bg-app-accent' : 'bg-app-border-strong'
              }`}
            />
            <p
              className={`font-mono text-[10px] ${
                commit.active
                  ? 'text-app-text-primary'
                  : 'text-app-text-secondary'
              }`}
            >
              {commit.message}
            </p>
            <p className="mt-0.5 text-[9px] text-app-text-muted">
              {commit.meta}
            </p>
          </li>
        ))}
      </ol>

      <div className="flex items-center gap-1.5 border-t border-app-border px-3 py-2 text-[9px] text-app-text-muted">
        <Lock className="h-3 w-3" />
        Local repository · nothing pushed
      </div>
    </div>
  );
}

const FEATURES = [
  {
    id: 'editor',
    eyebrow: 'Markdown editor',
    title: 'Markdown that stays out of your way',
    description:
      'Write in plain Markdown with syntax highlighting, slash commands, and task checkboxes. Turn on live preview when you want the page to take shape as you type.',
    bullets: [
      'CodeMirror 6 with language-aware completion',
      'Live preview that keeps the cursor line raw',
      'Images by drag, drop, or paste',
    ],
    Visual: EditorVisual,
  },
  {
    id: 'graph',
    eyebrow: 'Wiki-link graph',
    title: 'Connect the dots between notes',
    description:
      'Write [[wiki-links]] and watch your notes become a map. Explore a force-directed graph, zoom, pan, and jump straight to the note behind any node.',
    bullets: [
      'Links are derived from your notes, never duplicated',
      'Drag, zoom, and focus on neighbouring notes',
      'Open the note behind a node with one click',
    ],
    Visual: GraphVisual,
  },
  {
    id: 'search',
    eyebrow: 'Local search',
    title: 'Find anything without a round-trip',
    description:
      'Every note is indexed locally with SQLite FTS5. Search titles and full text instantly, then narrow things down with tags — even when you are offline.',
    bullets: [
      'Full-text search across the whole vault',
      'Tag filters for focused browsing',
      'Works completely offline',
    ],
    Visual: SearchVisual,
  },
  {
    id: 'history',
    eyebrow: 'Git autosave',
    title: 'A safety net for every change',
    description:
      'The vault is a local Git repository. Note App auto-commits your changes every few seconds, so you can always look back — without pushing anything anywhere.',
    bullets: [
      'Automatic commits after edits settle',
      'Standard Git history you already know',
      'Initialise an existing repo, or start fresh',
    ],
    Visual: GitVisual,
  },
] as const;

export function FeatureShowcase() {
  return (
    <section id="features" className="px-4 py-20 sm:px-6 md:py-28 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="What you get"
          title="Everything in one quiet workspace"
          description="No dashboards, no notifications, no feed. Just the tools you need to write, connect, and find your notes."
        />

        <div className="mt-16 space-y-20 md:space-y-28">
          {FEATURES.map((feature, index) => (
            <div
              key={feature.id}
              className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16"
            >
              <div className={index % 2 === 1 ? 'lg:order-2' : ''}>
                <p className="text-xs font-semibold tracking-[0.2em] text-app-accent uppercase">
                  {feature.eyebrow}
                </p>
                <h3 className="mt-3 text-2xl font-semibold tracking-tight text-balance text-app-text-primary md:text-3xl">
                  {feature.title}
                </h3>
                <p className="mt-4 text-base leading-relaxed text-app-text-secondary">
                  {feature.description}
                </p>
                <ul className="mt-6 space-y-2.5">
                  {feature.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex gap-2.5 text-sm text-app-text-secondary"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-app-accent" />
                      {bullet}
                    </li>
                  ))}
                </ul>
              </div>

              <div className={index % 2 === 1 ? 'lg:order-1' : ''}>
                <feature.Visual />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
