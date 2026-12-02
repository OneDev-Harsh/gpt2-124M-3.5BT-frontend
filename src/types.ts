export type Mode = "chat" | "complete";
export type View = Mode | "docs";

export interface SamplingParams {
  max_new_tokens: number;
  temperature: number;
  top_k: number;
  top_p: number;
  repetition_penalty: number;
}

export interface ChatTurn {
  user: string;
  assistant: string;
}

export interface ChatRequest extends SamplingParams {
  message: string;
  history: ChatTurn[];
}

export interface GenerateRequest extends SamplingParams {
  prompt: string;
}

export interface HealthResponse {
  status: string;
  device: string;
  model_loaded: boolean;
}

export interface RootInfo {
  model: string;
  auth_required: boolean;
  endpoints: Record<string, string>;
}

export interface ChatMessageItem {
  id: string;
  user: string;
  assistant: string;
  tokens?: number;
  elapsedMs?: number;
  streaming?: boolean;
  aborted?: boolean;
  error?: string;
}

export interface CompletionSegment {
  id: string;
  text: string;
  source: "user" | "model";
  tokens?: number;
  elapsedMs?: number;
}

export type ConnectionState =
  | "unconfigured"
  | "checking"
  | "ready"
  | "warming"
  | "offline";
