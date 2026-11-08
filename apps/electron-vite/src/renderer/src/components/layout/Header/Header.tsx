import { Menu, Network } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '../../ui/Button';

interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  mainView: 'note' | 'graph';
  onToggleMainView: () => void;
}

export const Header = ({
  isOpen,
  onMenuClick,
  mainView,
  onToggleMainView,
}: Props) => {
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsMac(navigator.userAgent.includes('Mac'));
    }
  }, []);

  return (
    <header
      style={{ WebkitAppRegion: 'drag' } as any}
      className="flex h-9 shrink-0 items-center gap-1 border-b border-app-border bg-app-base pr-2 select-none"
    >
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className={`flex shrink-0 items-center justify-center pl-2 ${
          !isOpen && isMac ? 'ml-18' : ''
        }`}
      >
        <Button variant="icon" size="sm" onClick={onMenuClick}>
          <Menu size={18} />
        </Button>
      </div>
      {/* ヘッダーの空きは drag のまま残す。 */}
      <div
        style={{ WebkitAppRegion: 'drag' } as any}
        className="flex min-w-0 flex-1 items-center"
      />
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className="flex shrink-0 items-center pr-1"
      >
        <Button
          variant="icon"
          size="sm"
          onClick={onToggleMainView}
          aria-pressed={mainView === 'graph'}
          title="Graph view"
          aria-label="Graph view"
        >
          <Network size={16} />
        </Button>
      </div>
    </header>
  );
};
