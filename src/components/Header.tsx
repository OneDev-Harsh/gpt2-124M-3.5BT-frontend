import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ConnectionState, HealthResponse, RootInfo, View } from "../types";
import { MoonIcon, SlidersIcon, SunIcon } from "./Icons";

interface HeaderProps {
  view: View;
  onViewChange: (view: View) => void;
  showSampling: boolean;
  onToggleSampling: () => void;
  temperature: number;
  apiUrl: string;
  connection: ConnectionState;
  health: HealthResponse | null;
  rootInfo: RootInfo | null;
  healthError: string | null;
  onSaveApiUrl: (url: string) => void;
  onRefreshHealth: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export function Header({
  view,
  onViewChange,
  showSampling,
  onToggleSampling,
  temperature,
  apiUrl,
  connection,
  health,
  rootInfo,
  onSaveApiUrl,
  onRefreshHealth,
  theme,
  onToggleTheme,
}: HeaderProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState(apiUrl);
  const anchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftUrl(apiUrl);
  }, [apiUrl]);

  useEffect(() => {
    if (!popoverOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popoverOpen]);

  const statusLabel = (() => {
    switch (connection) {
      case "ready":
        return "Ready";
      case "warming":
        return "Loading";
      case "checking":
        return "Checking";
      case "unconfigured":
        return "Not configured";
      case "offline":
        return "Offline";
    }
  })();

  const dotClass =
    connection === "ready"
      ? "is-ready"
      : connection === "warming" || connection === "checking"
      ? "is-warming"
      : connection === "offline"
      ? "is-offline"
      : "";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveApiUrl(draftUrl);
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <span className="brand-name">GPT-2 124M</span>
          <span className="brand-meta">
            {rootInfo?.model ? "3.5B SFT" : "SFT"}
          </span>
        </div>

        <div className="mode-switch" role="tablist" aria-label="Navigation">
          <button
            type="button"
            role="tab"
            aria-selected={view === "chat"}
            className={`mode-btn ${view === "chat" ? "is-active" : ""}`}
            onClick={() => onViewChange("chat")}
          >
            Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "complete"}
            className={`mode-btn ${view === "complete" ? "is-active" : ""}`}
            onClick={() => onViewChange("complete")}
          >
            Complete
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "docs"}
            className={`mode-btn ${view === "docs" ? "is-active" : ""}`}
            onClick={() => onViewChange("docs")}
          >
            Docs
          </button>
        </div>

        <div className="topbar-controls">
          {view !== "docs" && (
            <button
              type="button"
              className={`pill-btn ${showSampling ? "is-open" : ""}`}
              onClick={onToggleSampling}
              title="Sampling parameters"
              aria-expanded={showSampling}
            >
              <SlidersIcon />
              <span>Temp {temperature.toFixed(2)}</span>
            </button>
          )}

          <div className="popover-anchor" ref={anchorRef}>
            <button
              type="button"
              className={`pill-btn ${popoverOpen ? "is-open" : ""}`}
              onClick={() => setPopoverOpen((v) => !v)}
              aria-expanded={popoverOpen}
              title={`API endpoint (${statusLabel})`}
            >
              <span>API</span>
            </button>

            {popoverOpen && (
              <div className="popover" role="dialog" aria-label="API connection">
                <div className="popover-title">
                  <span>API endpoint</span>
                  <button
                    type="button"
                    className="inline-link"
                    onClick={onRefreshHealth}
                  >
                    Recheck
                  </button>
                </div>

                <form className="popover-form" onSubmit={handleSubmit}>
                  <input
                    type="text"
                    inputMode="url"
                    className="mono-input"
                    placeholder="https://your-api-url"
                    value={draftUrl}
                    onChange={(e) => setDraftUrl(e.target.value)}
                    aria-label="API base URL"
                  />
                  <button type="submit" className="btn-solid">
                    Save
                  </button>
                </form>

                <div className="preset-row">
                  <button
                    type="button"
                    className="preset-chip"
                    onClick={() => {
                      setDraftUrl("http://localhost:8080");
                      onSaveApiUrl("http://localhost:8080");
                    }}
                  >
                    localhost:8080
                  </button>
                  <button
                    type="button"
                    className="preset-chip"
                    onClick={() => {
                      setDraftUrl("http://localhost:8000");
                      onSaveApiUrl("http://localhost:8000");
                    }}
                  >
                    localhost:8000
                  </button>
                </div>

                <dl className="health-meta">
                  <dt>Status</dt>
                  <dd className="health-status">
                    <span className={`status-dot ${dotClass}`} />
                    <span>{statusLabel}</span>
                  </dd>
                  <dt>Model loaded</dt>
                  <dd>
                    {health ? (health.model_loaded ? "Yes" : "No") : "—"}
                  </dd>
                  <dt>Device</dt>
                  <dd>{health?.device ?? "—"}</dd>
                  <dt>Rate limit</dt>
                  <dd>15 req / min</dd>
                </dl>

                {/* {healthError && <p className="popover-note">{healthError}</p>}
                {!healthError && (
                  <p className="popover-note">
                    Tip: set <code>VITE_API_URL</code> on Vercel or pass{" "}
                    <code>?api=…</code> in the URL.
                  </p>
                )} */}
              </div>
            )}
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            aria-label="Toggle theme"
          >
            {theme === "light" ? <MoonIcon /> : <SunIcon />}
          </button>
        </div>
      </div>
    </header>
  );
}
