import { useState } from "react";
import { CheckIcon, CopyIcon } from "./Icons";

interface DocsSheetProps {
  apiUrl: string;
}

interface ParamRow {
  field: string;
  type: string;
  defaultVal: string;
  constraints: string;
}

const CHAT_PARAMS: ParamRow[] = [
  {
    field: "message",
    type: "string",
    defaultVal: "required",
    constraints: "1 – 2000 characters",
  },
  {
    field: "history",
    type: "ChatTurn[]",
    defaultVal: "[]",
    constraints: "Up to 10 turns; each { user, assistant } (1 – 2000 chars)",
  },
  {
    field: "max_new_tokens",
    type: "integer",
    defaultVal: "160",
    constraints: "1 – 300",
  },
  {
    field: "temperature",
    type: "float",
    defaultVal: "0.65",
    constraints: "0.0 – 2.0 (0.0 uses greedy decoding)",
  },
  {
    field: "top_k",
    type: "integer",
    defaultVal: "40",
    constraints: "0 – 200 (0 disables top-k filtering)",
  },
  {
    field: "top_p",
    type: "float",
    defaultVal: "0.90",
    constraints: "> 0.0 – 1.0",
  },
  {
    field: "repetition_penalty",
    type: "float",
    defaultVal: "1.15",
    constraints: "1.0 – 2.0 (applied over last 64 tokens)",
  },
];

const GENERATE_PARAMS: ParamRow[] = [
  {
    field: "prompt",
    type: "string",
    defaultVal: "required",
    constraints: "1 – 2000 characters",
  },
  {
    field: "max_new_tokens",
    type: "integer",
    defaultVal: "120",
    constraints: "1 – 300",
  },
  {
    field: "temperature",
    type: "float",
    defaultVal: "0.70",
    constraints: "0.0 – 2.0 (0.0 uses greedy decoding)",
  },
  {
    field: "top_k",
    type: "integer",
    defaultVal: "40",
    constraints: "0 – 200 (0 disables top-k filtering)",
  },
  {
    field: "top_p",
    type: "float",
    defaultVal: "0.90",
    constraints: "> 0.0 – 1.0",
  },
  {
    field: "repetition_penalty",
    type: "float",
    defaultVal: "1.10",
    constraints: "1.0 – 2.0 (applied over last 64 tokens)",
  },
];

function CodeSnippet({ id, code }: { id: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore if clipboard access is blocked
    }
  };

  return (
    <div className="docs-code-wrap" data-snippet={id}>
      <button
        type="button"
        className="docs-copy-btn"
        onClick={handleCopy}
        aria-label="Copy snippet"
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
        <span>{copied ? "Copied" : "Copy"}</span>
      </button>
      <pre className="docs-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function SpecTable({ rows }: { rows: ParamRow[] }) {
  return (
    <div className="docs-table-wrap">
      <table className="docs-table">
        <thead>
          <tr>
            <th>Field</th>
            <th>Type</th>
            <th>Default</th>
            <th>Constraints</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.field}>
              <td className="docs-mono">{row.field}</td>
              <td className="docs-mono docs-muted">{row.type}</td>
              <td className="docs-mono">{row.defaultVal}</td>
              <td>{row.constraints}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DocsSheet({ apiUrl }: DocsSheetProps) {
  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");
  // show a placeholder url on remote hosts if no endpoint is saved yet
  const base =
    apiUrl || (isLocalHost ? "http://localhost:8080" : "https://your-api-url");

  const chatCurl = `curl -X POST ${base}/chat \\
  -H "Content-Type: application/json" \\
  -d '{
    "message": "Explain self-attention briefly.",
    "history": [],
    "max_new_tokens": 160,
    "temperature": 0.65
  }'`;

  const streamCurl = `curl -N -X POST ${base}/chat/stream \\
  -H "Content-Type: application/json" \\
  -d '{
    "message": "Explain self-attention briefly.",
    "history": [],
    "max_new_tokens": 160,
    "temperature": 0.65
  }'`;

  const generateCurl = `curl -X POST ${base}/generate \\
  -H "Content-Type: application/json" \\
  -d '{
    "prompt": "In the winter of 1998,",
    "max_new_tokens": 120,
    "temperature": 0.7
  }'`;

  return (
    <div className="docs-wrap">
      <section className="docs-intro">
        <h1 className="docs-h1">API Reference</h1>
        <p className="docs-lead">
          Public keyless inference API for the custom-trained GPT-2 124M SFT
          model. Interactive OpenAPI docs are also available on the backend at{" "}
          <span className="docs-inline-code">GET /docs</span>.
        </p>

        <dl className="docs-facts">
          <div>
            <dt>Base URL</dt>
            <dd className="docs-mono">{base}</dd>
          </div>
          <div>
            <dt>Authentication</dt>
            <dd>None (public)</dd>
          </div>
          <div>
            <dt>Context window</dt>
            <dd>1024 tokens</dd>
          </div>
          <div>
            <dt>Rate limit</dt>
            <dd>15 requests / min / IP</dd>
          </div>
        </dl>
      </section>

      <section className="docs-section">
        <div className="docs-endpoint-head">
          <span className="docs-method">GET</span>
          <code className="docs-path">/</code>
        </div>
        <p className="docs-desc">
          Returns model description, auth requirement, and available route
          summary.
        </p>
        <CodeSnippet
          id="root-res"
          code={`{
  "model": "GPT-2 124M (Custom Pretrained + SFT)",
  "auth_required": false,
  "endpoints": {
    "chat": "POST /chat",
    "chat_stream": "POST /chat/stream",
    "generate": "POST /generate",
    "docs": "GET /docs"
  }
}`}
        />
      </section>

      <section className="docs-section">
        <div className="docs-endpoint-head">
          <span className="docs-method">GET</span>
          <code className="docs-path">/health</code>
        </div>
        <p className="docs-desc">
          Reports runtime device and whether the PyTorch checkpoint has finished
          loading. Not rate-limited.
        </p>
        <CodeSnippet
          id="health-res"
          code={`{
  "status": "ok",
  "device": "cpu",
  "model_loaded": true
}`}
        />
      </section>

      <section className="docs-section">
        <div className="docs-endpoint-head">
          <span className="docs-method">POST</span>
          <code className="docs-path">/chat</code>
        </div>
        <p className="docs-desc">
          Formats <span className="docs-inline-code">history</span> and{" "}
          <span className="docs-inline-code">message</span> into{" "}
          <span className="docs-inline-code">### User:</span> /{" "}
          <span className="docs-inline-code">### Assistant:</span> turns and
          returns the full reply in one JSON response.
        </p>

        <h2 className="docs-h2">Request body (ChatRequest)</h2>
        <SpecTable rows={CHAT_PARAMS} />

        <h2 className="docs-h2">Response</h2>
        <CodeSnippet
          id="chat-res"
          code={`{
  "reply": "Self-attention lets each token weigh every earlier token...",
  "tokens_generated": 42
}`}
        />

        <h2 className="docs-h2">Example</h2>
        <CodeSnippet id="chat-curl" code={chatCurl} />
      </section>

      <section className="docs-section">
        <div className="docs-endpoint-head">
          <span className="docs-method">POST</span>
          <code className="docs-path">/chat/stream</code>
        </div>
        <p className="docs-desc">
          Same <span className="docs-inline-code">ChatRequest</span> schema as{" "}
          <span className="docs-inline-code">POST /chat</span>, streaming UTF-8
          chunks over Server-Sent Events (
          <span className="docs-inline-code">text/event-stream</span>).
        </p>

        <h2 className="docs-h2">Stream events</h2>
        <CodeSnippet
          id="stream-events"
          code={`data: {"token": "Hello"}

data: {"token": "!"}

data: {"done": true, "tokens_generated": 2}`}
        />

        <h2 className="docs-h2">Example</h2>
        <CodeSnippet id="stream-curl" code={streamCurl} />
      </section>

      <section className="docs-section">
        <div className="docs-endpoint-head">
          <span className="docs-method">POST</span>
          <code className="docs-path">/generate</code>
        </div>
        <p className="docs-desc">
          Raw next-token continuation without chat turn formatting. Prompt is
          truncated to the trailing{" "}
          <span className="docs-inline-code">block_size - 16</span> tokens if
          needed.
        </p>

        <h2 className="docs-h2">Request body (GenerateRequest)</h2>
        <SpecTable rows={GENERATE_PARAMS} />

        <h2 className="docs-h2">Response</h2>
        <CodeSnippet
          id="gen-res"
          code={`{
  "completion": "the server room stayed quiet until dawn.",
  "tokens_generated": 9
}`}
        />

        <h2 className="docs-h2">Example</h2>
        <CodeSnippet id="gen-curl" code={generateCurl} />
      </section>

      <section className="docs-section">
        <h2 className="docs-h2" style={{ marginTop: 0 }}>
          Error responses
        </h2>
        <div className="docs-table-wrap">
          <table className="docs-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Meaning</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="docs-mono">422</td>
                <td>
                  Request failed Pydantic validation (empty string, out-of-range
                  sampling parameter, or &gt; 10 history turns).
                </td>
              </tr>
              <tr>
                <td className="docs-mono">429</td>
                <td>
                  Per-IP sliding-window rate limit exceeded (default 15
                  requests/minute).
                </td>
              </tr>
              <tr>
                <td className="docs-mono">503</td>
                <td>
                  Model weights are still downloading or initializing on startup.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
