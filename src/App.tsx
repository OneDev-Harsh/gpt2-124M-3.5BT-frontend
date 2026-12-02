import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatSheet } from "./components/ChatSheet";
import { CompleteSheet } from "./components/CompleteSheet";
import { DocsSheet } from "./components/DocsSheet";
import { Header } from "./components/Header";
import { SamplingStrip } from "./components/SamplingStrip";
import {
  DEFAULT_SAMPLING,
  fetchHealth,
  fetchRootInfo,
  generateCompletion,
  persistApiUrl,
  resolveInitialApiUrl,
  sanitizeHistory,
  streamChat,
} from "./lib/api";
import type {
  ChatMessageItem,
  CompletionSegment,
  ConnectionState,
  HealthResponse,
  Mode,
  RootInfo,
  SamplingParams,
  View,
} from "./types";

const THEME_KEY = "gpt2_folio_theme";

function getViewFromPath(pathname: string): View {
  if (pathname === "/docs" || pathname === "/docs/") return "docs";
  if (pathname === "/complete" || pathname === "/complete/") return "complete";
  return "chat";
}

function pathForView(view: View): string {
  if (view === "docs") return "/docs";
  if (view === "complete") return "/complete";
  return "/";
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getInitialTheme(): "light" | "dark" {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore
  }
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

// api.py strips trailing/leading whitespace on /generate, so add a space back at the seam when needed
function joinSeamText(prefix: string, completion: string): string {
  if (!completion) return "";
  if (/\s$/.test(prefix)) return completion;
  if (/^[.,!?;:)\]}"'’]/.test(completion)) return completion;
  return ` ${completion}`;
}

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">(getInitialTheme);
  const [view, setView] = useState<View>(() =>
    typeof window !== "undefined"
      ? getViewFromPath(window.location.pathname)
      : "chat"
  );
  const [lastMode, setLastMode] = useState<Mode>(() =>
    typeof window !== "undefined" &&
    getViewFromPath(window.location.pathname) === "complete"
      ? "complete"
      : "chat"
  );
  const [showSampling, setShowSampling] = useState(false);

  const [chatParams, setChatParams] = useState<SamplingParams>(
    () => ({ ...DEFAULT_SAMPLING.chat })
  );
  const [completeParams, setCompleteParams] = useState<SamplingParams>(
    () => ({ ...DEFAULT_SAMPLING.complete })
  );

  const [apiUrl, setApiUrl] = useState<string>(resolveInitialApiUrl);
  const [connection, setConnection] = useState<ConnectionState>(() =>
    resolveInitialApiUrl() ? "checking" : "unconfigured"
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [rootInfo, setRootInfo] = useState<RootInfo | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [turns, setTurns] = useState<ChatMessageItem[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const [segments, setSegments] = useState<CompletionSegment[]>([]);
  const [completeDraft, setCompleteDraft] = useState("");
  const [isEditingComplete, setIsEditingComplete] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const chatAbortRef = useRef<AbortController | null>(null);
  const completeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const checkHealth = useCallback(
    async (targetUrl: string, signal?: AbortSignal) => {
      if (!targetUrl) {
        setConnection("unconfigured");
        setHealth(null);
        setRootInfo(null);
        setHealthError(null);
        return;
      }

      setConnection((prev) => (prev === "ready" ? prev : "checking"));
      setHealthError(null);

      try {
        const res = await fetchHealth(targetUrl, signal);
        if (signal?.aborted) return;
        setHealth(res);
        setConnection(res.model_loaded ? "ready" : "warming");

        const info = await fetchRootInfo(targetUrl, signal);
        if (!signal?.aborted && info) {
          setRootInfo(info);
        }
      } catch (err) {
        if (signal?.aborted) return;
        setHealth(null);
        setConnection("offline");
        setHealthError(
          err instanceof Error ? err.message : "Failed to connect to api.py"
        );
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void checkHealth(apiUrl, controller.signal);
    return () => controller.abort();
  }, [apiUrl, checkHealth]);

  // keep polling while weights are still downloading/loading
  useEffect(() => {
    if (connection !== "warming" || !apiUrl) return;
    const timer = window.setTimeout(() => {
      void checkHealth(apiUrl);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [connection, apiUrl, checkHealth]);

  const handleSaveApiUrl = useCallback((raw: string) => {
    const normalized = persistApiUrl(raw);
    setRootInfo(null);
    setHealth(null);
    // blank input resets back to env var or localhost default
    setApiUrl(normalized || resolveInitialApiUrl());
  }, []);

  const validHistoryCount = useMemo(
    () =>
      sanitizeHistory(
        turns
          .filter((t) => !t.streaming && !t.error && t.assistant.trim())
          .map((t) => ({ user: t.user, assistant: t.assistant }))
      ).length,
    [turns]
  );

  const runChatTurn = useCallback(
    async (
      turnId: string,
      userMessage: string,
      priorTurns: ChatMessageItem[]
    ) => {
      if (!apiUrl) return;
      chatAbortRef.current?.abort();
      const controller = new AbortController();
      chatAbortRef.current = controller;

      setIsStreaming(true);
      const history = sanitizeHistory(
        priorTurns
          .filter((t) => !t.error && t.assistant.trim().length > 0)
          .map((t) => ({ user: t.user, assistant: t.assistant }))
      );

      try {
        await streamChat(
          apiUrl,
          {
            message: userMessage,
            history,
            ...chatParams,
          },
          {
            onToken: (token) => {
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === turnId
                    ? { ...t, assistant: t.assistant + token }
                    : t
                )
              );
            },
            onDone: (tokensGenerated, elapsedMs) => {
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === turnId
                    ? {
                        ...t,
                        tokens: tokensGenerated,
                        elapsedMs,
                        streaming: false,
                      }
                    : t
                )
              );
            },
          },
          controller.signal
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId
                ? { ...t, streaming: false, aborted: true }
                : t
            )
          );
        } else {
          const message =
            err instanceof Error ? err.message : "Streaming request failed.";
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId
                ? { ...t, streaming: false, error: message }
                : t
            )
          );
        }
      } finally {
        if (chatAbortRef.current === controller) {
          chatAbortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [apiUrl, chatParams]
  );

  const handleSendChat = useCallback(
    (message: string) => {
      const turnId = makeId();
      const newTurn: ChatMessageItem = {
        id: turnId,
        user: message,
        assistant: "",
        streaming: true,
      };
      const prior = turns;
      setTurns((prev) => [...prev, newTurn]);
      void runChatTurn(turnId, message, prior);
    },
    [turns, runChatTurn]
  );

  const handleRetryChatTurn = useCallback(
    (turnId: string) => {
      if (isStreaming) return;
      const idx = turns.findIndex((t) => t.id === turnId);
      if (idx === -1) return;
      const target = turns[idx];
      const prior = turns.slice(0, idx);

      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? {
                ...t,
                assistant: "",
                tokens: undefined,
                elapsedMs: undefined,
                aborted: false,
                error: undefined,
                streaming: true,
              }
            : t
        )
      );
      void runChatTurn(turnId, target.user, prior);
    },
    [isStreaming, turns, runChatTurn]
  );

  const runCompletion = useCallback(
    async (baseSegments: CompletionSegment[], rawPromptText: string) => {
      if (!apiUrl || !rawPromptText.trim()) return;
      completeAbortRef.current?.abort();
      const controller = new AbortController();
      completeAbortRef.current = controller;

      setIsGenerating(true);
      setCompleteError(null);

      try {
        // cap prompt to last 2000 chars so chaining "continue" doesn't hit pydantic's max_length
        const res = await generateCompletion(
          apiUrl,
          {
            prompt: rawPromptText.slice(-2000),
            ...completeParams,
          },
          controller.signal
        );

        if (!res.completion) {
          setSegments(baseSegments);
          setCompleteError(
            "Model stopped immediately (<|endoftext|>). Try adjusting temperature or retrying."
          );
          return;
        }

        const modelSeg: CompletionSegment = {
          id: makeId(),
          text: joinSeamText(rawPromptText, res.completion),
          source: "model",
          tokens: res.tokens_generated,
          elapsedMs: res.elapsedMs,
        };
        setSegments([...baseSegments, modelSeg]);
        setIsEditingComplete(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setCompleteError(
          err instanceof Error ? err.message : "Completion request failed."
        );
      } finally {
        if (completeAbortRef.current === controller) {
          completeAbortRef.current = null;
        }
        setIsGenerating(false);
      }
    },
    [apiUrl, completeParams]
  );

  const handleGenerateFromDraft = useCallback(() => {
    if (!completeDraft.trim() || isGenerating) return;
    const base: CompletionSegment[] = [
      { id: makeId(), text: completeDraft, source: "user" },
    ];
    void runCompletion(base, completeDraft);
  }, [completeDraft, isGenerating, runCompletion]);

  const handleContinueFurther = useCallback(() => {
    if (isGenerating || segments.length === 0) return;
    const combined = segments.map((s) => s.text).join("");
    void runCompletion(segments, combined);
  }, [isGenerating, segments, runCompletion]);

  const handleRetryLastCompletion = useCallback(() => {
    if (isGenerating || segments.length === 0) return;
    const last = segments[segments.length - 1];
    const base = last.source === "model" ? segments.slice(0, -1) : segments;
    const baseText = base.map((s) => s.text).join("");
    if (!baseText.trim()) return;
    void runCompletion(base, baseText);
  }, [isGenerating, segments, runCompletion]);

  const handleEnterEditComplete = useCallback(() => {
    if (isGenerating) return;
    setCompleteDraft(segments.map((s) => s.text).join(""));
    setIsEditingComplete(true);
    setCompleteError(null);
  }, [isGenerating, segments]);

  const handleClearComplete = useCallback(() => {
    if (isGenerating) return;
    setSegments([]);
    setCompleteDraft("");
    setIsEditingComplete(true);
    setCompleteError(null);
  }, [isGenerating]);

  const handleStopActive = useCallback(() => {
    chatAbortRef.current?.abort();
    completeAbortRef.current?.abort();
  }, []);

  const handleViewChange = useCallback((nextView: View) => {
    setView(nextView);
    if (nextView === "chat" || nextView === "complete") {
      setLastMode(nextView);
    }
    if (typeof window !== "undefined") {
      const targetPath = pathForView(nextView) + window.location.search;
      if (window.location.pathname + window.location.search !== targetPath) {
        window.history.pushState(null, "", targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = getViewFromPath(window.location.pathname);
      setView(next);
      if (next === "chat" || next === "complete") {
        setLastMode(next);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isStreaming || isGenerating) {
          handleStopActive();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (view === "chat" && !isStreaming) {
          setTurns([]);
        } else if (view === "complete" && !isGenerating) {
          handleClearComplete();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    view,
    isStreaming,
    isGenerating,
    handleStopActive,
    handleClearComplete,
  ]);

  // remember last chat/complete mode when browsing docs so sampling sliders stay relevant
  const activeMode: Mode = view === "docs" ? lastMode : view;
  const activeParams = activeMode === "chat" ? chatParams : completeParams;
  const setActiveParams =
    activeMode === "chat" ? setChatParams : setCompleteParams;

  return (
    <div className="shell">
      <Header
        view={view}
        onViewChange={handleViewChange}
        showSampling={showSampling}
        onToggleSampling={() => setShowSampling((v) => !v)}
        temperature={activeParams.temperature}
        apiUrl={apiUrl}
        connection={connection}
        health={health}
        rootInfo={rootInfo}
        healthError={healthError}
        onSaveApiUrl={handleSaveApiUrl}
        onRefreshHealth={() => void checkHealth(apiUrl)}
        theme={theme}
        onToggleTheme={() =>
          setTheme((t) => (t === "light" ? "dark" : "light"))
        }
      />

      {showSampling && view !== "docs" && (
        <SamplingStrip
          params={activeParams}
          defaults={DEFAULT_SAMPLING[activeMode]}
          onChange={setActiveParams}
          onReset={() => setActiveParams({ ...DEFAULT_SAMPLING[activeMode] })}
        />
      )}

      <main className="workspace">
        {view === "chat" ? (
          <ChatSheet
            apiUrl={apiUrl}
            connection={connection}
            turns={turns}
            historyCount={validHistoryCount}
            isStreaming={isStreaming}
            onSend={handleSendChat}
            onStop={handleStopActive}
            onRetryTurn={handleRetryChatTurn}
            onClear={() => setTurns([])}
            onSaveApiUrl={handleSaveApiUrl}
          />
        ) : view === "complete" ? (
          <CompleteSheet
            apiUrl={apiUrl}
            segments={segments}
            draft={completeDraft}
            isEditing={isEditingComplete}
            isGenerating={isGenerating}
            error={completeError}
            onDraftChange={setCompleteDraft}
            onGenerateFromDraft={handleGenerateFromDraft}
            onContinueFurther={handleContinueFurther}
            onRetryLast={handleRetryLastCompletion}
            onEnterEdit={handleEnterEditComplete}
            onStop={handleStopActive}
            onClear={handleClearComplete}
            onSaveApiUrl={handleSaveApiUrl}
          />
        ) : (
          <DocsSheet apiUrl={apiUrl} />
        )}
      </main>
    </div>
  );
}

export default App;
