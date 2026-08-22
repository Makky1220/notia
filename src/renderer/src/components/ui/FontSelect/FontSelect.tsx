import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Props {
  value: string;
  options: string[];
  onChange: (value: string) => void;
}

const inputClass =
  'w-full rounded-md border border-app-border-strong bg-app-surface px-3 py-2 pr-8 text-sm text-app-text-primary transition-colors outline-none hover:border-app-accent focus:border-app-accent';

export const FontSelect = ({ value, options, onChange }: Props) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const query = search.trim().toLowerCase();
  const filtered = query
    ? options.filter((font) => font.toLowerCase().includes(query))
    : options;

  const openList = () => {
    setSearch('');
    setOpen(true);
  };

  return (
    <div ref={rootRef} className="relative">
      <input
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setSearch(e.target.value);
        }}
        onFocus={openList}
        className={inputClass}
        spellCheck={false}
      />
      <button
        type="button"
        aria-label={open ? 'Close font list' : 'Open font list'}
        onClick={() => (open ? setOpen(false) : openList())}
        className="absolute right-1 top-1 flex h-[26px] w-6 cursor-pointer items-center justify-center rounded text-app-text-muted transition-colors hover:bg-app-surface-hover hover:text-app-text-secondary"
      >
        <ChevronDown
          size={14}
          className={`transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-md border border-app-border-strong bg-app-surface py-1 shadow-xl">
          {filtered.length === 0 && (
            <p className="px-3 py-1.5 text-sm text-app-text-muted">
              No matching installed fonts
            </p>
          )}
          {filtered.map((font) => (
            <button
              key={font}
              type="button"
              onClick={() => {
                onChange(font);
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm transition-colors hover:bg-app-selection ${
                font === value
                  ? 'text-app-accent'
                  : 'text-app-text-secondary hover:text-app-text-primary'
              }`}
              style={{ fontFamily: `${font}, var(--app-font-ui)` }}
            >
              {font}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
