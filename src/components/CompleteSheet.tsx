import { useState, type FormEvent, type KeyboardEvent } from "react";
import type { CompletionSegment } from "../types";
import { CheckIcon, CopyIcon, StopIcon } from "./Icons";

const SEEDS = [
  "In the middle of winter, the old server room",
  "def binary_search(items, target):",
  "The key trade-off between latency and quality is",
];

interface CompleteSheetProps {
  apiUrl: string;
  segments: CompletionSegment[];
  draft: string;
  isEditing: boolean;
  isGenerating: boolean;
  error: string | null;
  onDraftChange: (value: string) => void;
  onGenerateFromDraft: () => void;
  onContinueFurther: () => void;
  onRetryLast: () => void;
  onEnterEdit: () => void;
  onStop: () => void;
  onClear: () => void;
  onSaveApiUrl: (url: string) => void;
}

export function CompleteSheet({
  apiUrl,
  segments,
  draft,
  isEditing,
  isGenerating,
  error,
  onDraftChange,
  onGenerateFromDraft,
  onContinueFurther,
  onRetryLast,
  onEnterEdit,
  onStop,
  onClear,
  onSaveApiUrl,
}: CompleteSheetProps) {
  const [copied, setCopied] = useState(false);
  const [endpointDraft, setEndpointDraft] = useState("");

  // show raw editor until we have at least one generated segment
  const showEditor = isEditing || segments.length === 0;
  const fullText = segments.map((s) => s.text).join("");
  const lastModelSeg = [...segments]
    .reverse()
    .find((s) => s.source === "model");

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (draft.trim() && !isGenerating && apiUrl) {
        onGenerateFromDraft();
      }
    }
  };

  const handleCopy = async () => {
    const text = showEditor ? draft : fullText;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard might be blocked by browser permissions
    }
  };

  const handleConnectSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (endpointDraft.trim()) {
      onSaveApiUrl(endpointDraft);
    }
  };

  return (
    <div className="complete-wrap">
      <p className="spec-line">
        Raw text completion · shaded segments show model continuation
      </p>

      {!apiUrl && (
        <div className="connect-sheet">
          <label className="connect-label" htmlFor="complete-endpoint">
            Connect your running api.py server to generate completions
          </label>
          <form className="popover-form" onSubmit={handleConnectSubmit}>
            <input
              id="complete-endpoint"
              type="text"
              inputMode="url"
              className="mono-input"
              placeholder="https://your-api-url"
              value={endpointDraft}
              onChange={(e) => setEndpointDraft(e.target.value)}
            />
            <button type="submit" className="btn-solid">
              Connect
            </button>
          </form>
        </div>
      )}

      <div className="sheet-card">
        {showEditor ? (
          <textarea
            className="sheet-editor"
            placeholder="Write a starting phrase, code snippet, or paragraph…"
            value={draft}
            disabled={!apiUrl || isGenerating}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        ) : (
          <div className="woven-flow" aria-live="polite">
            {segments.map((seg) => (
              <span
                key={seg.id}
                className={seg.source === "model" ? "seg-model" : "seg-user"}
              >
                {seg.text}
              </span>
            ))}
            {isGenerating && <span className="stream-caret" />}
            {!isGenerating &&
              lastModelSeg &&
              typeof lastModelSeg.tokens === "number" && (
                <span className="seam-badge">
                  +{lastModelSeg.tokens} tokens
                  {lastModelSeg.elapsedMs
                    ? ` · ${(lastModelSeg.elapsedMs / 1000).toFixed(1)}s`
                    : ""}
                </span>
              )}
          </div>
        )}

        {error && (
          <div className="inline-error">
            <span>{error}</span>
            <button
              type="button"
              className="inline-link"
              onClick={showEditor ? onGenerateFromDraft : onRetryLast}
            >
              Retry
            </button>
          </div>
        )}

        <div className="sheet-footer">
          <div className="sheet-actions">
            {isGenerating ? (
              <button
                type="button"
                className="btn-solid"
                onClick={onStop}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <StopIcon />
                <span>Stop</span>
              </button>
            ) : showEditor ? (
              <button
                type="button"
                className="btn-solid"
                onClick={onGenerateFromDraft}
                disabled={!apiUrl || !draft.trim()}
              >
                Continue →
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-solid"
                  onClick={onContinueFurther}
                  disabled={!apiUrl || !fullText.trim()}
                >
                  Continue →
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={onRetryLast}
                  disabled={!lastModelSeg}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={onEnterEdit}
                >
                  Edit
                </button>
              </>
            )}

            {((!showEditor && fullText) || (showEditor && draft)) && (
              <>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleCopy}
                  style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                >
                  {copied ? <CheckIcon /> : <CopyIcon />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={onClear}
                  disabled={isGenerating}
                >
                  Clear
                </button>
              </>
            )}
          </div>

          <div className="composer-meta">
            {showEditor ? (
              <>
                <span className={draft.length > 2000 ? "is-near-limit" : ""}>
                  {draft.length > 2000
                    ? `${draft.length} chars (last 2000 sent)`
                    : `${draft.length}/2000`}
                </span>
                <span className="kbd-hint">Ctrl+Enter</span>
              </>
            ) : (
              <span>
                {fullText.length > 2000
                  ? `${fullText.length} chars · 2000 tail window`
                  : `${fullText.length} chars`}
              </span>
            )}
          </div>
        </div>
      </div>

      {showEditor && !draft && apiUrl && (
        <div className="seed-chips">
          {SEEDS.map((seed) => (
            <button
              key={seed}
              type="button"
              className="seed-chip"
              onClick={() => onDraftChange(seed)}
            >
              {seed}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
