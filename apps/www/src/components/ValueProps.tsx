import { CloudOff, FolderOpen, Zap } from 'lucide-react';
import { SectionHeading } from './SectionHeading';

const VALUE_PROPS = [
  {
    icon: FolderOpen,
    title: 'Your vault, your files',
    description:
      'Notes are plain Markdown files with frontmatter, stored in a folder you choose. Open them in any editor, back them up however you like, and keep them forever.',
  },
  {
    icon: CloudOff,
    title: 'No account. No cloud.',
    description:
      'There is no sign-up, no sync server, and no telemetry. Note App works exactly the same with the network unplugged.',
  },
  {
    icon: Zap,
    title: 'Fast where it matters',
    description:
      'A local SQLite index makes search instant, while the Markdown files stay the source of truth. Delete the index and rebuild it from your vault at any time.',
  },
] as const;

export function ValueProps() {
  return (
    <section
      id="why"
      className="border-t border-app-border/40 bg-app-surface/30 px-4 py-20 sm:px-6 md:py-28 lg:px-8"
    >
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Why local-first"
          title="Own your notes, literally."
          description="Most note apps keep your writing in a database you cannot see. Note App keeps it in files you can read, move, and version with the tools you already trust."
        />

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {VALUE_PROPS.map((prop) => (
            <div
              key={prop.title}
              className="group rounded-xl border border-app-border bg-app-bg/60 p-6 transition-colors hover:border-app-accent/40"
            >
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg border border-app-border bg-app-surface text-app-accent transition-colors group-hover:border-app-accent/40">
                <prop.icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-app-text-primary">
                {prop.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-app-text-secondary">
                {prop.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
