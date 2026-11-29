import './App.css';
import { Button } from '@note-app/ui';
import {
  Cloud,
  Database,
  Download,
  GitBranch,
  LayoutGrid,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

type DownloadItem = {
  os: string;
  version: string;
  file: string;
  size: string;
  checksum: string;
};

const downloads: DownloadItem[] = [
  {
    os: 'macOS',
    version: '1.0.0',
    file: 'Note.App-1.0.0.dmg',
    size: '84 MB',
    checksum: 'sha256: a1b2c3d4e5f6...',
  },
  {
    os: 'Windows',
    version: '1.0.0',
    file: 'Note.App.Setup-1.0.0.exe',
    size: '78 MB',
    checksum: 'sha256: f6e5d4c3b2a1...',
  },
  {
    os: 'Linux',
    version: '1.0.0',
    file: 'Note.App-1.0.0.AppImage',
    size: '91 MB',
    checksum: 'sha256: 9e8d7c6b5a4...',
  },
];

const features = [
  {
    icon: Cloud,
    title: 'Local-first by design',
    description:
      'Your notes live as Markdown files in a vault folder you choose. No cloud account, no subscription, no vendor lock-in.',
  },
  {
    icon: Database,
    title: 'Full-text search',
    description:
      'Search across all notes instantly with SQLite FTS5. Even thousands of notes return results in milliseconds.',
  },
  {
    icon: LayoutGrid,
    title: 'Wiki-link graph',
    description:
      'Write [[WikiLinks]] in your notes and visualize connections with an interactive force-directed graph view.',
  },
  {
    icon: Sparkles,
    title: 'Markdown editor',
    description:
      'CodeMirror 6-powered editor with live preview, syntax highlighting, slash commands, and task checkboxes.',
  },
  {
    icon: GitBranch,
    title: 'Git autosave',
    description:
      'Every vault change is auto-committed to a local git repo. Version history without pushing anywhere.',
  },
  {
    icon: ShieldCheck,
    title: 'Private & secure',
    description:
      'All data stays on your machine. Themes, fonts, plugins, and settings are stored locally alongside your vault.',
  },
];

const faqs = [
  {
    question: 'Is the app really offline?',
    answer:
      'Yes. Note App is a desktop Electron application that runs entirely on your machine. Your notes, search index, and settings all live locally. No data is sent to any server.',
  },
  {
    question: 'Where are my notes stored?',
    answer:
      'You choose a vault folder on your computer. Notes are stored as `.md` Markdown files with frontmatter metadata. You own the files completely.',
  },
  {
    question: 'Can I sync across devices?',
    answer:
      'Not yet. v1 uses local git autosave for version history. You can sync your vault folder using your own tool (e.g., iCloud, Dropbox, Syncthing) if you want cross-device access.',
  },
  {
    question: 'What is the plugin marketplace?',
    answer:
      "A future feature powered by void (void-zero's Cloudflare library) that will let you discover and install community plugins directly from the app. Coming soon.",
  },
  {
    question: 'Is it open source?',
    answer:
      'Yes. The desktop app is open source and hosted on GitHub. Contributions are welcome.',
  },
];

function DownloadButton({ os, onClick }: { os: string; onClick: () => void }) {
  return (
    <Button
      variant="primary"
      size="lg"
      onClick={onClick}
      className="w-full md:w-auto"
    >
      <Download className="mr-2 h-4 w-4" />
      Download for {os}
    </Button>
  );
}

const CURRENT_YEAR = new Date().getFullYear();

export default function App() {
  return (
    <div className="min-h-screen bg-app-bg text-app-text-primary">
      {/* Hero */}
      <section className="px-4 pt-12 pb-20 md:pt-24 md:pb-32">
        <div className="max-w-5xl mx-auto text-center">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6 text-app-text-primary">
            Note App
          </h1>
          <p className="text-lg md:text-xl text-app-text-secondary mb-10 max-w-2xl mx-auto leading-relaxed">
            A local-first Markdown note app for your thoughts, ideas, and
            knowledge. Your notes stay on your machine — no cloud, no account,
            no tracking.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <DownloadButton os="macOS" onClick={() => {}} />
            <DownloadButton os="Windows" onClick={() => {}} />
            <DownloadButton os="Linux" onClick={() => {}} />
          </div>
          <p className="mt-8 text-sm text-app-text-muted">
            Latest version: 1.0.0 &bull; macOS 10.15+, Windows 10+, Linux
          </p>
          <div className="mt-16 relative">
            <div className="absolute inset-0 bg-app-surface/50 rounded-2xl blur-[40px]"></div>
            <div className="relative z-10 p-8 bg-app-surface border border-app-border rounded-2xl shadow-lg">
              <div className="flex flex-col md:flex-row gap-6 items-center">
                <div className="w-full md:w-1/2">
                  <div className="h-64 bg-app-border rounded-xl animate-pulse"></div>
                </div>
                <div className="w-full md:w-1/2 text-left">
                  <h3 className="text-lg font-semibold mb-2 text-app-text-primary">
                    Editor preview
                  </h3>
                  <p className="text-sm text-app-text-secondary">
                    Markdown editor with live preview, syntax highlighting, and
                    wiki-link support.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="px-4 py-20 bg-app-surface">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4 text-app-text-primary">
              Everything you need for notes
            </h2>
            <p className="text-lg text-app-text-secondary">
              Built for writers, developers, and anyone who thinks in Markdown.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {features.map((feature, idx) => (
              <div
                key={idx}
                className="p-6 bg-app-bg border border-app-border rounded-xl hover:border-app-accent/50 transition-colors"
              >
                <div className="w-10 h-10 bg-app-accent/10 text-app-accent rounded-lg flex items-center justify-center mb-4">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold mb-2 text-app-text-primary">
                  {feature.title}
                </h3>
                <p className="text-sm text-app-text-secondary leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Download */}
      <section className="px-4 py-20">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4 text-app-text-primary">
              Download
            </h2>
            <p className="text-lg text-app-text-secondary">
              Choose your platform. Latest stable release below.
            </p>
          </div>
          <div className="overflow-x-auto border border-app-border rounded-lg">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-app-border">
                  <th className="py-4 px-6 text-sm font-semibold text-app-text-muted">
                    Platform
                  </th>
                  <th className="py-4 px-6 text-sm font-semibold text-app-text-muted">
                    Version
                  </th>
                  <th className="py-4 px-6 text-sm font-semibold text-app-text-muted">
                    File
                  </th>
                  <th className="py-4 px-6 text-sm font-semibold text-app-text-muted">
                    Size
                  </th>
                  <th className="py-4 px-6 text-sm font-semibold text-app-text-muted">
                    Checksum
                  </th>
                  <th className="py-4 px-6 text-sm font-semibold text-app-text-muted">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {downloads.map((item, idx) => (
                  <tr
                    key={idx}
                    className={`border-b border-app-border/50 ${
                      idx % 2 === 0 ? 'bg-app-bg' : ''
                    }`}
                  >
                    <td className="py-4 px-6 text-sm text-app-text-primary">
                      {item.os}
                    </td>
                    <td className="py-4 px-6 text-sm text-app-text-secondary">
                      {item.version}
                    </td>
                    <td className="py-4 px-6 text-sm text-app-text-secondary font-mono">
                      {item.file}
                    </td>
                    <td className="py-4 px-6 text-sm text-app-text-secondary">
                      {item.size}
                    </td>
                    <td className="py-4 px-6 text-xs text-app-text-muted font-mono max-w-none">
                      {item.checksum}
                    </td>
                    <td className="py-4 px-6">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {}}
                        className="w-full"
                      >
                        Download
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-8 text-sm text-app-text-muted">
            Checksums are SHA-256. Verify your download after installation.
          </div>
        </div>
      </section>

      {/* Plugins / Marketplace (void-powered placeholder) */}
      <section className="px-4 py-20 bg-app-surface">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4 text-app-text-primary">
              Plugins & Marketplace
            </h2>
            <p className="text-lg text-app-text-secondary">
              Extend Note App with community plugins. Coming soon.
            </p>
          </div>
          <div className="p-8 bg-app-bg border border-app-border rounded-2xl text-center">
            <div className="w-16 h-16 bg-app-accent/20 text-app-accent rounded-full flex items-center justify-center mx-auto mb-6">
              <Sparkles className="h-8 w-8" />
            </div>
            <h3 className="text-xl font-semibold mb-3 text-app-text-primary">
              Marketplace coming soon
            </h3>
            <p className="text-sm text-app-text-secondary mb-6 max-w-md mx-auto leading-relaxed">
              The plugin marketplace will be powered by{' '}
              <span className="font-mono text-app-accent">void</span> (
              void-zero's Cloudflare library), running on Cloudflare Workers.
              Discover, install, and manage plugins without leaving the app.
            </p>
            <div className="flex items-center justify-center gap-3 text-xs text-app-text-muted">
              <div className="h-2 w-2 bg-app-text-muted rounded-full animate-pulse"></div>
              <div
                className="h-2 w-2 bg-app-text-muted rounded-full animate-pulse"
                style={{ animationDelay: '200ms' }}
              ></div>
              <div
                className="h-2 w-2 bg-app-text-muted rounded-full animate-pulse"
                style={{ animationDelay: '400ms' }}
              ></div>
              <span>Preparing void runtime...</span>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="px-4 py-20">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4 text-app-text-primary">
              Frequently asked questions
            </h2>
          </div>
          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="border border-app-border rounded-lg p-5 bg-app-bg"
              >
                <h3 className="text-lg font-semibold mb-2 text-app-text-primary">
                  {faq.question}
                </h3>
                <p className="text-sm text-app-text-secondary leading-relaxed">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="px-4 py-12 border-t border-app-border/30 bg-app-bg">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="text-lg font-bold text-app-text-primary">
            Note App
          </div>
          <div className="flex gap-6 text-sm text-app-text-muted">
            <a
              href="https://github.com/Makky1220/note-app-desktop"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-app-accent transition-colors"
            >
              GitHub
            </a>
            <a href="#" className="hover:text-app-accent transition-colors">
              Documentation
            </a>
            <a href="#" className="hover:text-app-accent transition-colors">
              License
            </a>
            <a href="#" className="hover:text-app-accent transition-colors">
              Privacy Policy
            </a>
          </div>
          <p className="text-xs text-app-text-muted">
            &copy; {CURRENT_YEAR} Note App. Local-first Markdown notes.
          </p>
        </div>
      </footer>
    </div>
  );
}
