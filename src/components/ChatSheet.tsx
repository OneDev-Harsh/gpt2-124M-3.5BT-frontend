import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ChatMessageItem, ConnectionState } from "../types";
import { ArrowUpIcon, CheckIcon, CopyIcon, StopIcon } from "./Icons";

const STARTERS = [
  "Explain how attention works in three clear sentences.",
  "Write a short reflection on why small language models matter.",
  "Give me three practical habits for writing cleaner code.",
];

interface ChatSheetProps {
  apiUrl: string;
  connection: ConnectionState;
  turns: ChatMessageItem[];
  historyCount: number;
  isStreaming: boolean;
  onSend: (message: string) => void;
  onStop: () => void;
  onRetryTurn: (id: string) => void;
  onClear: () => void;
  onSaveApiUrl: (url: string) => void;
}

export function ChatSheet({
  apiUrl,
  connection,
  turns,
  historyCount,
  isStreaming,
  onSend,
  onStop,
  onRetryTurn,
  onClear,
  onSaveApiUrl,
}: ChatSheetProps) {
  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [endpointDraft, setEndpointDraft] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: isStreaming ? "auto" : "smooth",
      block: "end",
    });
  }, [turns.length, turns[turns.length - 1]?.assistant, isStreaming]);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const submitMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;
    onSend(trimmed.slice(0, 2000));
    setDraft("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitMessage(draft);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // ignore clipboard error
    }
  };

  const handleConnectSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (endpointDraft.trim()) {
      onSaveApiUrl(endpointDraft);
    }
  };

  return (
    <>
      {turns.length === 0 ? (
        <div className="empty-folio">
          <p className="spec-line">
            124M parameters · 1024 context · Streaming chat
            {connection === "warming" ? " · Loading weights…" : ""}
          </p>

          {!apiUrl ? (
            <div className="connect-sheet">
              <label className="connect-label" htmlFor="inline-endpoint">
                Connect your running api.py server to begin
              </label>
              <form className="popover-form" onSubmit={handleConnectSubmit}>
                <input
                  id="inline-endpoint"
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
              <div className="preset-row">
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => onSaveApiUrl("http://localhost:8080")}
                >
                  localhost:8080
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => onSaveApiUrl("http://localhost:8000")}
                >
                  localhost:8000
                </button>
              </div>
            </div>
          ) : (
            <div className="starter-list">
              {STARTERS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="starter-item"
                  onClick={() => submitMessage(prompt)}
                >
                  <span>{prompt}</span>
                  <span className="starter-arrow">→</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="transcript" aria-live="polite">
          {turns.map((turn) => {
            const secs =
              turn.elapsedMs && turn.elapsedMs > 0
                ? turn.elapsedMs / 1000
                : null;
            const tokPerSec =
              secs && turn.tokens && turn.tokens > 0
                ? (turn.tokens / secs).toFixed(1)
                : null;

            return (
              <article key={turn.id} className="turn-group">
                <div className="margin-row">
                  <span className="margin-tag">You</span>
                  <div className="user-body">{turn.user}</div>
                </div>

                <div className="margin-row">
                  <span className="margin-tag">GPT-2</span>
                  <div>
                    <div
                      className={`assistant-body ${
                        !turn.assistant && turn.streaming
                          ? "is-empty-waiting"
                          : ""
                      }`}
                    >
                      {turn.assistant}
                      {turn.streaming && <span className="stream-caret" />}
                    </div>

                    {turn.error && (
                      <div className="inline-error">
                        <span>{turn.error}</span>
                        <button
                          type="button"
                          className="inline-link"
                          onClick={() => onRetryTurn(turn.id)}
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {!turn.streaming && turn.assistant && (
                      <div className="turn-foot">
                        {typeof turn.tokens === "number" && (
                          <span>{turn.tokens} tokens</span>
                        )}
                        {secs !== null && <span>{secs.toFixed(1)}s</span>}
                        {tokPerSec && <span>{tokPerSec} tok/s</span>}
                        {turn.aborted && <span>Stopped</span>}
                        <button
                          type="button"
                          className="turn-action"
                          onClick={() => handleCopy(turn.id, turn.assistant)}
                        >
                          {copiedId === turn.id ? (
                            <>
                              <CheckIcon />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <CopyIcon />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
          <div ref={bottomRef} />
        </div>
      )}

      <div className="composer-dock">
        <div className="composer-box">
          <textarea
            ref={textareaRef}
            className="composer-textarea"
            rows={1}
            maxLength={2000}
            placeholder={
              apiUrl ? "Ask anything…" : "Set api.py endpoint above to chat…"
            }
            value={draft}
            disabled={!apiUrl}
            onChange={(e) => {
              setDraft(e.target.value);
              adjustHeight();
            }}
            onKeyDown={handleKeyDown}
          />
          <div className="composer-bar">
            <div className="composer-meta">
              <span className={draft.length >= 1800 ? "is-near-limit" : ""}>
                {draft.length}/2000
              </span>
              <span>{historyCount}/10 turns</span>
              {turns.length > 0 && !isStreaming && (
                <button
                  type="button"
                  className="inline-link"
                  onClick={onClear}
                >
                  Clear
                </button>
              )}
            </div>

            <div className="composer-actions">
              <span className="kbd-hint">
                {isStreaming ? "Esc to stop" : "Enter to send"}
              </span>
              {isStreaming ? (
                <button
                  type="button"
                  className="send-btn"
                  onClick={onStop}
                  aria-label="Stop generation"
                  title="Stop (Esc)"
                >
                  <StopIcon />
                </button>
              ) : (
                <button
                  type="button"
                  className="send-btn"
                  onClick={() => submitMessage(draft)}
                  disabled={!apiUrl || !draft.trim()}
                  aria-label="Send message"
                  title="Send (Enter)"
                >
                  <ArrowUpIcon />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
