import { Menu, Eye, Code, Columns2 } from 'lucide-react';
import { useEffect, useState } from 'react';

type ViewMode = 'editor' | 'split' | 'preview';

interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

const Header = ({ isOpen, onMenuClick, viewMode, onViewModeChange }: Props) => {
  const [isMac, setIsMac] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsMac(navigator.userAgent.includes('Mac'));
    }
  }, []);

  const paddingClass = !isOpen && isMac ? 'ml-20' : '';

  return (
    <header
      // 💡 isOpen が true のときのクラスに「md:bg-white md:backdrop-blur-none」を追加しました
      className={`flex h-12 items-center justify-between border-b py-2 shadow-sm transition-all select-none ${
        isOpen
          ? 'bg-black/30 backdrop-blur-md md:bg-white md:backdrop-blur-none'
          : 'bg-white'
      }`}
    >
      <div data-tauri-drag-region className="w-10 shrink-0">
        <button
          onClick={onMenuClick}
          className={`rounded p-1.5 hover:bg-gray-100 focus:outline-none ${paddingClass}`}
        >
          <Menu size={20} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => onViewModeChange('editor')}
          className={`rounded p-1.5 transition-colors ${
            viewMode === 'editor'
              ? 'bg-blue-100 text-blue-600'
              : 'text-slate-600 hover:bg-gray-100'
          } focus:outline-none`}
          title="Editor view"
        >
          <Code size={18} />
        </button>
        <button
          onClick={() => onViewModeChange('split')}
          className={`rounded p-1.5 transition-colors ${
            viewMode === 'split'
              ? 'bg-blue-100 text-blue-600'
              : 'text-slate-600 hover:bg-gray-100'
          } focus:outline-none`}
          title="Split view"
        >
          <Columns2 size={18} />
        </button>
        <button
          onClick={() => onViewModeChange('preview')}
          className={`rounded p-1.5 transition-colors ${
            viewMode === 'preview'
              ? 'bg-blue-100 text-blue-600'
              : 'text-slate-600 hover:bg-gray-100'
          } focus:outline-none`}
          title="Preview view"
        >
          <Eye size={18} />
        </button>
      </div>

      <div className="w-10 shrink-0" />
    </header>
  );
};

export default Header;
