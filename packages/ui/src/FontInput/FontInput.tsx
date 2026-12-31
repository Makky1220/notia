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
      {missingFamilies && missingFamilies.length > 0 && (
        <p className="text-xs text-app-warning" role="status">
          Not installed: {missingFamilies.join(', ')} — falls back to the next
          available family.
        </p>
      )}
    </div>
  );
};
