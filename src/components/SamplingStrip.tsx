import type { SamplingParams } from "../types";

interface SamplingStripProps {
  params: SamplingParams;
  defaults: SamplingParams;
  onChange: (next: SamplingParams) => void;
  onReset: () => void;
}

export function SamplingStrip({
  params,
  defaults,
  onChange,
  onReset,
}: SamplingStripProps) {
  const isModified =
    params.temperature !== defaults.temperature ||
    params.top_k !== defaults.top_k ||
    params.top_p !== defaults.top_p ||
    params.repetition_penalty !== defaults.repetition_penalty ||
    params.max_new_tokens !== defaults.max_new_tokens;

  return (
    <section className="sampling-strip" aria-label="Sampling parameters">
      <div className="sampling-inner">
        <label className="param-cell">
          <span className="param-head">
            <span className="param-label">Temp</span>
            <span className="param-val">{params.temperature.toFixed(2)}</span>
          </span>
          <input
            type="range"
            className="range-input"
            min={0}
            max={2}
            step={0.05}
            value={params.temperature}
            onChange={(e) =>
              onChange({ ...params, temperature: parseFloat(e.target.value) })
            }
          />
        </label>

        <label className="param-cell">
          <span className="param-head">
            <span className="param-label">Top K</span>
            <span className="param-val">{params.top_k}</span>
          </span>
          <input
            type="range"
            className="range-input"
            min={0}
            max={200}
            step={1}
            value={params.top_k}
            onChange={(e) =>
              onChange({ ...params, top_k: parseInt(e.target.value, 10) })
            }
          />
        </label>

        <label className="param-cell">
          <span className="param-head">
            <span className="param-label">Top P</span>
            <span className="param-val">{params.top_p.toFixed(2)}</span>
          </span>
          {/* api.py requires top_p > 0 */}
          <input
            type="range"
            className="range-input"
            min={0.05}
            max={1}
            step={0.05}
            value={params.top_p}
            onChange={(e) =>
              onChange({ ...params, top_p: parseFloat(e.target.value) })
            }
          />
        </label>

        <label className="param-cell">
          <span className="param-head">
            <span className="param-label">Rep. penalty</span>
            <span className="param-val">
              {params.repetition_penalty.toFixed(2)}
            </span>
          </span>
          <input
            type="range"
            className="range-input"
            min={1}
            max={2}
            step={0.05}
            value={params.repetition_penalty}
            onChange={(e) =>
              onChange({
                ...params,
                repetition_penalty: parseFloat(e.target.value),
              })
            }
          />
        </label>

        <label className="param-cell">
          <span className="param-head">
            <span className="param-label">Max tokens</span>
            <span className="param-val">{params.max_new_tokens}</span>
          </span>
          <input
            type="range"
            className="range-input"
            min={1}
            max={300}
            step={1}
            value={params.max_new_tokens}
            onChange={(e) =>
              onChange({
                ...params,
                max_new_tokens: parseInt(e.target.value, 10),
              })
            }
          />
        </label>

        <button
          type="button"
          className="reset-link"
          onClick={onReset}
          disabled={!isModified}
          title="Restore defaults"
        >
          Reset
        </button>
      </div>
    </section>
  );
}
