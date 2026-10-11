import { useState } from 'react';

import {
  applyPluginStyles,
  getThemePacks,
  isPluginEnabled,
  setPluginEnabled,
} from '#renderer/plugins';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';

interface Props {
  activeThemeId: string;
  /** プラグインの有効/無効を変更した後に呼ばれる(テーマ一覧の再取得用) */
  onPluginsChanged?: () => void;
}

export const PluginManager = ({ activeThemeId, onPluginsChanged }: Props) => {
  const [expandedPacks, setExpandedPacks] = useState<Set<string>>(new Set());

  const packs = getThemePacks();

  const togglePack = (packId: string) => {
    setExpandedPacks((prev) => {
      const next = new Set(prev);
      if (next.has(packId)) {
        next.delete(packId);
      } else {
        next.add(packId);
      }
      return next;
    });
  };

  const handleToggle = (themeId: string, enabled: boolean) => {
    setPluginEnabled(themeId, enabled);
    applyPluginStyles();
    onPluginsChanged?.();
  };

  return (
    <div>
      <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wider text-app-text-muted">
        Plugins
      </p>
      <div className="flex flex-col gap-1.5">
        {packs.map((pack) => {
          const expanded = expandedPacks.has(pack.id);
          return (
            <div
              key={pack.id}
              className="overflow-hidden rounded-md border border-app-border-strong bg-app-surface"
            >
              <button
                type="button"
                onClick={() => togglePack(pack.id)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-app-hover"
              >
                {expanded ? (
                  <ChevronDown
                    size={14}
                    className="shrink-0 text-app-text-muted"
                  />
                ) : (
                  <ChevronRight
                    size={14}
                    className="shrink-0 text-app-text-muted"
                  />
                )}
                <span className="flex-1 truncate font-mono text-xs text-app-text-primary">
                  {pack.id}
                </span>
                <span className="shrink-0 rounded bg-app-hover-strong px-1.5 py-0.5 text-[10px] text-app-text-secondary">
                  {pack.themes.length} themes
                </span>
              </button>
              {expanded && (
                <div className="border-t border-app-border">
                  {pack.themes.map((theme) => {
                    const { id, name, version } = theme.manifest;
                    const enabled = isPluginEnabled(id);
                    const isActive = id === activeThemeId;
                    return (
                      <div
                        key={id}
                        className="flex items-center gap-2 px-3 py-2 pl-7"
                      >
                        <span className="min-w-0 flex-1 truncate text-sm text-app-text-primary">
                          {name}
                          <span className="ml-2 font-mono text-[10px] text-app-text-muted">
                            v{version}
                          </span>
                        </span>
                        {isActive && (
                          <Check
                            size={14}
                            className="shrink-0 text-app-accent"
                          />
                        )}
                        <label className="flex shrink-0 cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={enabled}
                            disabled={isActive}
                            onChange={(e) => handleToggle(id, e.target.checked)}
                            className="h-3.5 w-3.5 accent-app-accent"
                          />
                          <span className="text-xs text-app-text-secondary">
                            Enabled
                          </span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
