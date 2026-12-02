import type {
  ChatRequest,
  ChatTurn,
  GenerateRequest,
  HealthResponse,
  Mode,
  RootInfo,
  SamplingParams,
} from "../types";

const STORAGE_KEY = "gpt2_folio_api_url";

export const DEFAULT_SAMPLING: Record<Mode, SamplingParams> = {
  chat: {
    max_new_tokens: 160,
    temperature: 0.65,
    top_k: 40,
    top_p: 0.9,
    repetition_penalty: 1.15,
  },
  complete: {
    max_new_tokens: 120,
    temperature: 0.7,
    top_k: 40,
    top_p: 0.9,
    repetition_penalty: 1.1,
  },
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // assume http for local addresses and https for everything else
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed);
  return `${isLocal ? "http" : "https"}://${trimmed}`;
}

// lookup priority: ?api= param > localStorage > vite env var > local dev url
export function resolveInitialApiUrl(): string {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("api");
    if (fromQuery) {
      const normalized = normalizeBaseUrl(fromQuery);
      if (/^https?:\/\/.+/i.test(normalized)) {
        try {
          localStorage.setItem(STORAGE_KEY, normalized);
        } catch {
          // private mode / sandboxed iframe can block storage
        }
        return normalized;
      }
    }

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeBaseUrl(saved);
    } catch {
      // ignore storage errors
    }
  }

  const fromEnv = import.meta.env.VITE_API_URL;
  if (typeof fromEnv === "string" && fromEnv.trim()) {
    return normalizeBaseUrl(fromEnv);
  }

  if (
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  ) {
    return "http://localhost:8080";
  }

  return "";
}

export function persistApiUrl(url: string): string {
  const normalized = normalizeBaseUrl(url);
  try {
    if (normalized) {
      localStorage.setItem(STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  let detail = `Request failed (${res.status})`;
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") {
      detail = data.detail;
    } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
      // pydantic validation errors come back as a list of objects
      detail = data.detail
        .map((item: { msg?: string }) => item.msg || "Invalid request")
        .join("; ");
    }
  } catch {
    // non-json response, stick with status code
  }
  return new ApiError(detail, res.status);
}

function wrapNetworkError(err: unknown, baseUrl: string): never {
  if (err instanceof ApiError) throw err;
  if (err instanceof DOMException && err.name === "AbortError") throw err;
  // browsers block plain http backends when the frontend is served over https
  if (
    typeof window !== "undefined" &&
    window.location.protocol === "https:" &&
    baseUrl.startsWith("http://") &&
    !baseUrl.includes("localhost") &&
    !baseUrl.includes("127.0.0.1")
  ) {
    throw new ApiError(
      "Blocked mixed content: HTTPS site cannot reach an HTTP backend. Use an HTTPS api.py URL."
    );
  }
  throw new ApiError(
    `Cannot reach ${baseUrl || "API server"}. Check that api.py is running and CORS is reachable.`
  );
}

export async function fetchHealth(
  baseUrl: string,
  signal?: AbortSignal
): Promise<HealthResponse> {
  try {
    const res = await fetch(`${baseUrl}/health`, { signal });
    if (!res.ok) throw await parseErrorResponse(res);
    const data = (await res.json()) as Partial<HealthResponse>;
    // make sure we actually hit api.py and not an html fallback page
    if (
      typeof data?.status !== "string" ||
      typeof data?.model_loaded !== "boolean"
    ) {
      throw new ApiError(
        "Endpoint did not return valid /health JSON from api.py."
      );
    }
    return data as HealthResponse;
  } catch (err) {
    wrapNetworkError(err, baseUrl);
  }
}

export async function fetchRootInfo(
  baseUrl: string,
  signal?: AbortSignal
): Promise<RootInfo | null> {
  try {
    const res = await fetch(`${baseUrl}/`, { signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data.model === "string") {
      return data as RootInfo;
    }
    return null;
  } catch {
    return null;
  }
}

// keep max 10 non-empty turns (2000 chars max per field) to match ChatRequest
export function sanitizeHistory(turns: ChatTurn[]): ChatTurn[] {
  return turns
    .map((t) => ({
      user: t.user.trim().slice(0, 2000),
      assistant: t.assistant.trim().slice(0, 2000),
    }))
    .filter((t) => t.user.length > 0 && t.assistant.length > 0)
    .slice(-10);
}

export interface StreamHandlers {
  onToken: (token: string) => void;
  onDone: (tokensGenerated: number, elapsedMs: number) => void;
}

// using fetch + ReadableStream instead of EventSource since /chat/stream is POST
export async function streamChat(
  baseUrl: string,
  req: ChatRequest,
  handlers: StreamHandlers,
  signal?: AbortSignal
): Promise<void> {
  const startedAt = performance.now();
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        ...req,
        message: req.message.trim().slice(0, 2000),
        history: sanitizeHistory(req.history),
      }),
      signal,
    });
  } catch (err) {
    wrapNetworkError(err, baseUrl);
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  if (!res.body) {
    throw new ApiError("Streaming response body is unavailable.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let tokensGenerated = 0;
  let doneNotified = false;

  const processEventBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (!raw) continue;
      try {
        const payload = JSON.parse(raw) as {
          token?: string;
          done?: boolean;
          tokens_generated?: number;
        };
        if (typeof payload.token === "string") {
          handlers.onToken(payload.token);
        }
        if (payload.done) {
          tokensGenerated = payload.tokens_generated ?? tokensGenerated;
          doneNotified = true;
          handlers.onDone(tokensGenerated, performance.now() - startedAt);
        }
      } catch {
        // skip broken sse frame
      }
    }
  };

  // sse events can split mid-frame across network chunks, so buffer until \n\n
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.search(/\r?\n\r?\n/);
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      const match = buffer.slice(boundary).match(/^\r?\n\r?\n/);
      buffer = buffer.slice(boundary + (match ? match[0].length : 2));
      if (block.trim()) processEventBlock(block);
      boundary = buffer.search(/\r?\n\r?\n/);
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    processEventBlock(buffer);
  }
  if (!doneNotified) {
    handlers.onDone(tokensGenerated, performance.now() - startedAt);
  }
}

export async function generateCompletion(
  baseUrl: string,
  req: GenerateRequest,
  signal?: AbortSignal
): Promise<{ completion: string; tokens_generated: number; elapsedMs: number }> {
  const startedAt = performance.now();
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...req,
        prompt: req.prompt.slice(0, 2000),
      }),
      signal,
    });
  } catch (err) {
    wrapNetworkError(err, baseUrl);
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const data = (await res.json()) as {
    completion: string;
    tokens_generated: number;
  };
  return {
    completion: data.completion,
    tokens_generated: data.tokens_generated,
    elapsedMs: performance.now() - startedAt,
  };
}
