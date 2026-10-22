import {
  DEFAULT_GRAPH_SETTINGS,
  GRAVITY_STEP,
  LINK_DISTANCE_STEP,
  MAX_GRAVITY,
  MAX_LINK_DISTANCE,
  MIN_GRAVITY,
  MIN_LINK_DISTANCE,
  type GraphSettings as GraphSettingsValue,
} from '#shared/graph-settings';
import { Button } from '../../ui/Button';

interface Props {
  /** 現在の設定値（親側で保持する）。 */
  value: GraphSettingsValue;
  /** 値が変わったときに次の値を通知する。 */
  onChange: (next: GraphSettingsValue) => void;
}

/**
 * グラフビューの力学パラメータ（リンク距離・中心引力）を調整するスライダー。
 *
 * 制御コンポーネントで、内部状態は持たない。値は親（App）の state が持ち、
 * 変更は `onChange` で通知する。
 */
export const GraphSettings = ({ value, onChange }: Props) => {
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-md border border-app-border-strong bg-app-surface p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-app-text-primary">Link distance</p>
            <p className="mt-0.5 text-xs text-app-text-muted">
              Distance between linked notes. Larger values spread the graph out.
            </p>
          </div>
          <span className="shrink-0 font-mono text-sm text-app-text-primary">
            {value.linkDistance.toFixed(2)}
          </span>
        </div>
        <input
          type="range"
          aria-label="Link distance"
          min={MIN_LINK_DISTANCE}
          max={MAX_LINK_DISTANCE}
          step={LINK_DISTANCE_STEP}
          value={value.linkDistance}
          onChange={(e) => {
            const linkDistance = e.target.valueAsNumber;
            if (Number.isFinite(linkDistance)) {
              onChange({ ...value, linkDistance });
            }
          }}
          className="mt-2 w-full accent-app-accent"
        />
      </div>

      <div className="rounded-md border border-app-border-strong bg-app-surface p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-app-text-primary">Center gravity</p>
            <p className="mt-0.5 text-xs text-app-text-muted">
              Pull the graph toward the centre of the view. Larger values keep
              notes together.
            </p>
          </div>
          <span className="shrink-0 font-mono text-sm text-app-text-primary">
            {value.gravity.toFixed(1)}
          </span>
        </div>
        <input
          type="range"
          aria-label="Center gravity"
          min={MIN_GRAVITY}
          max={MAX_GRAVITY}
          step={GRAVITY_STEP}
          value={value.gravity}
          onChange={(e) => {
            const gravity = e.target.valueAsNumber;
            if (Number.isFinite(gravity)) {
              onChange({ ...value, gravity });
            }
          }}
          className="mt-2 w-full accent-app-accent"
        />
      </div>

      <div>
        <Button
          variant="secondary"
          size="md"
          onClick={() => onChange({ ...DEFAULT_GRAPH_SETTINGS })}
        >
          Reset to defaults
        </Button>
      </div>
    </div>
  );
};
