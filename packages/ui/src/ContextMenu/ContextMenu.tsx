import { useEffect, useRef } from 'react';

export interface ContextMenuItem {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  separator?: boolean;
  danger?: boolean;
}

export const ContextMenu = ({
  position,
  items,
  onClose,
}: {
  position: { x: number; y: number };
  items: ContextMenuItem[];
  onClose: () => void;
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      className="fixed z-50 rounded-md border border-app-border-strong bg-app-surface p-1 shadow-[var(--app-shadow-lg)]"
      style={{ left: position.x, top: position.y }}
    >
      {items.map((item, index) => {
        if (item.separator) {
          return (
            <li
              key={index}
              role="separator"
              className="mx-1 my-0.5 border-t border-app-border"
            />
          );
        }
        return (
          <li
            key={index}
            role="menuitem"
            onClick={() => {
              item.onClick();
              onClose();
            }}
            className={`px-3 py-2 text-sm cursor-pointer ${item.disabled ? 'text-app-text-muted cursor-not-allowed' : item.danger ? 'text-app-danger hover:bg-app-danger hover:text-white' : 'text-app-text-primary hover:bg-app-surface-hover hover:text-app-text-primary'}`}
          >
            {item.label}
          </li>
        );
      })}
    </div>
  );
};
