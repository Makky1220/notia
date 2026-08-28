import { Menu, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '../../ui/Button';

interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  onOpenSettings: () => void;
}

export const Header = ({ isOpen, onMenuClick, onOpenSettings }: Props) => {
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsMac(navigator.userAgent.includes('Mac'));
    }
  }, []);

  return (
    <header
      style={{ WebkitAppRegion: 'drag' } as any}
      className="flex h-9 shrink-0 items-center border-b border-app-border bg-app-base select-none"
    >
      {isMac && !isOpen && <div className="w-[70px] shrink-0" />}
      <div className="flex w-10 items-center justify-center shrink-0">
        <Button variant="icon" size="sm" onClick={onMenuClick}>
          <Menu size={18} />
        </Button>
      </div>
      <div className="flex shrink-0 items-center gap-1 absolute right-1">
        <Button
          variant="icon"
          size="sm"
          onClick={onOpenSettings}
          title="Settings"
        >
          <Settings size={18} />
        </Button>
      </div>
    </header>
  );
};
