import { Menu } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '../../ui/Button';

interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
}

export const Header = ({ isOpen, onMenuClick }: Props) => {
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsMac(navigator.userAgent.includes('Mac'));
    }
  }, []);

  return (
    <header
      data-tauri-drag-region
      className="flex h-9 shrink-0 items-center border-b border-app-border bg-app-base select-none"
    >
      {isMac && !isOpen && <div className="w-[70px] shrink-0" />}
      <div className="flex w-10 items-center justify-center shrink-0">
        <Button variant="icon" size="sm" onClick={onMenuClick}>
          <Menu size={18} />
        </Button>
      </div>
    </header>
  );
};
