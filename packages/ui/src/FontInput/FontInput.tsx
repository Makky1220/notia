interface Props {
  value: string;
  placeholder?: string;
  missingFamilies?: string[];
  onChange: (value: string) => void;
}

export const FontInput = ({
  value,
  placeholder,
  missingFamilies,
  onChange,
}: Props) => {
  const warning =
    missingFamilies && missingFamilies.length > 0
      ? `Not installed: ${missingFamilies.join(', ')} — falls back to the next available family.`
      : '';
  return (
    <div className="flex w-full flex-col gap-1.5">
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-app-border-strong bg-app-surface px-3 py-2 text-sm text-app-text-primary transition-colors outline-none hover:border-app-accent focus:border-app-accent font-sans"
        spellCheck={false}
      />
      {/* 警告の有無でレイアウトが動かないよう高さを常に確保する */}
      <p
        className="line-clamp-2 min-h-8 text-xs text-app-warning"
        role="status"
        title={warning || undefined}
      >
        {warning}
      </p>
    </div>
  );
};
