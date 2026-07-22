interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const Sidebar = ({ isOpen, onClose }: Props) => {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-md md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`/* スマホ画面: 初期状態で非表示、isOpenのときだけスライドイン */ fixed inset-y-0 left-0 z-50 flex transform flex-col bg-gray-900 text-white transition-all duration-300 ease-in-out ${isOpen ? 'translate-x-0' : '-translate-x-full'} /* PC画面 (md以上): 通常の横並び。ボタンで幅を 64 ⇔ 0 に切り替え */ md:relative md:inset-y-0 md:mt-0 md:translate-x-0 md:transform-none ${isOpen ? 'md:w-64' : 'md:w-0 md:overflow-hidden'} `}
      >
        {/* 信号機ボタンを避けるためのヘッダー（ドラッグ可能エリア） */}
        <div
          style={{ WebkitAppRegion: 'drag' } as any}
          className="flex h-10 min-w-[16rem] shrink-0 cursor-default items-center px-4"
        >
          <span className="ml-16 text-xs font-semibold tracking-wider text-slate-400">
            <h1 className="text-xl">All Notes</h1>
          </span>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
