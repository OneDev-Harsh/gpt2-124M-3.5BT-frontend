# GPT-2 124M — Web UI

<p>
  <img src="https://img.shields.io/badge/React-19-18181b?style=flat-square" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-18181b?style=flat-square" alt="TypeScript 5.7" />
  <img src="https://img.shields.io/badge/Vite-6-18181b?style=flat-square" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Deploy-Vercel-18181b?style=flat-square" alt="Deploy on Vercel" />
</p>

Minimal, low-noise web interface for the **GPT-2 124M** inference API. Designed around a centered 720px editorial sheet without sidebars, chat bubbles, or decorative chrome—built to deploy directly on Vercel and connect to any running `api.py` instance.

> **Companion Repositories & Artifacts**
> - **Backend API:** [`OneDev-Harsh/gpt2-124M-3.5BT-backend`](https://github.com/OneDev-Harsh/gpt2-124M-3.5BT-backend)
> - **Model Weights:** [`Harsh-Kumar-Shaw/gpt2-124M-3.5BT`](https://huggingface.co/Harsh-Kumar-Shaw/gpt2-124M-3.5BT) on Hugging Face Hub

---

## Table of Contents

- [Views & Core Interactions](#views--core-interactions)
- [Repository Layout](#repository-layout)
- [Architecture & Data Flow](#architecture--data-flow)
- [Endpoint Discovery, Health & Networking](#endpoint-discovery-health--networking)
- [Sampling Parameters](#sampling-parameters)
- [Design Tokens, Layout & Shortcuts](#design-tokens-layout--shortcuts)
- [Environment Variables & Query Overrides](#environment-variables--query-overrides)
- [Local Development & Vercel Deployment](#local-development-vercel--deployment)

---

## Views & Core Interactions

The centered navigation bar switches cleanly between three URL-synced views (`/` · `/complete` · `/docs`) with zero layout shift:

### 1. Chat (`/`) — Margin-Rule Transcript
- **Bubble-free layout:** Conversations render as a `You` / `GPT-2` left-margin script separated by hairline spacing.
- **Live SSE streaming:** Connects to `POST /chat/stream` via `fetch` + `ReadableStream` with a blinking block caret and instant auto-scroll while tokens arrive.
- **Per-turn telemetry:** Displays exact `tokens_generated`, elapsed seconds, `tok/s`, and `Stopped` status when aborted, plus a hover `Copy` action.
- **Error recovery:** Preserves the turn on `429`, `503`, or network errors with an inline `Retry` link that resends using only the preceding turns as history.
- **Budget counters:** Live composer readout shows `chars/2000` (amber warning at `>= 1800`) and valid `history` turn memory (`N/10 turns`).

### 2. Complete (`/complete`) — Inline Seam Co-Writing
- **Unified writing sheet:** Connects to `POST /generate` for raw next-token continuation without chat turn formatting.
- **Visual seam:** User-written segments stay in plain ink (`seg-user`), while GPT-2 continuations weave directly inline with a subtle background tint and dashed bottom rule (`seg-model`) plus a trailing `+N tokens · Xs` badge.
- **Seam spacing compensation:** Because `api.py` runs `.strip()` on `/generate` completions (removing GPT-2's leading word space), `joinSeamText` inserts a space at the boundary unless the prefix already ends with whitespace or the completion begins with punctuation (`.,!?;:)]}"'’`).
- **Chaining & editing:** Click **Continue →** repeatedly to extend the text (sending the trailing 2000 characters on each call), **Retry** to re-roll the last model segment, **Edit** to flatten all segments back into the editable textarea, **Copy**, or **Clear**.

### 3. Docs (`/docs`) — Built-In API Reference
- Documents every backend route (`GET /`, `GET /health`, `POST /chat`, `POST /chat/stream`, `POST /generate`, `GET /docs`), request constraints, response shapes, and HTTP status codes (`422`, `429`, `503`).
- Dynamically fills the copyable `curl` examples with your currently configured API URL (or `http://localhost:8080` locally / `https://your-api-url` remotely when unconfigured).
- Automatically hides the sampling dial while reading documentation while remembering your last active inference tab (`lastMode`).

---

## Repository Layout

| File | Role |
| --- | --- |
| [`index.html`](./index.html) | Minimal HTML entry (`title: GPT-2 124M`, SVG favicon, zero external font requests). |
| [`package.json`](./package.json) | Dependencies (`react`, `react-dom` 19) and build scripts (`vite`, `tsc -b`). |
| [`vercel.json`](./vercel.json) | Pins `"framework": "vite"`, `"outputDirectory": "dist"`, and SPA fallback rewrites to `/index.html`. |
| [`.env.example`](./.env.example) | Documents optional `VITE_API_URL` build variable. |
| [`vite.config.ts`](./vite.config.ts) | Standard Vite React plugin configuration. |
| [`tsconfig.json`](./tsconfig.json), [`tsconfig.app.json`](./tsconfig.app.json), [`tsconfig.node.json`](./tsconfig.node.json) | Strict TypeScript configs (`noUnusedLocals`, `noUnusedParameters`). |
| [`public/favicon.svg`](./public/favicon.svg) | Monochrome geometric favicon. |
| [`src/main.tsx`](./src/main.tsx) | React 19 `StrictMode` root mount. |
| [`src/App.tsx`](./src/App.tsx) | Root state, URL path routing, health polling, abort handling, and global shortcuts. |
| [`src/types.ts`](./src/types.ts) | TypeScript interfaces matching backend Pydantic schemas and UI state. |
| [`src/lib/api.ts`](./src/lib/api.ts) | URL normalization, endpoint resolution, `/health` validation, `POST /chat/stream` SSE reader, and `POST /generate` client. |
| [`src/index.css`](./src/index.css) | Light/dark CSS variables, 3-column grid header, slider styling, transcript rules, seam styles, and Docs tables. |
| [`src/components/Header.tsx`](./src/components/Header.tsx) | Centered navigation, sampling toggle (`Temp X.XX`), `API` endpoint/health popover, and theme toggle. |
| [`src/components/SamplingStrip.tsx`](./src/components/SamplingStrip.tsx) | Collapsible 5-parameter sampling strip with per-mode reset. |
| [`src/components/ChatSheet.tsx`](./src/components/ChatSheet.tsx) | Margin-rule chat view, starter prompts, inline connect sheet, and auto-resizing composer. |
| [`src/components/CompleteSheet.tsx`](./src/components/CompleteSheet.tsx) | Raw prompt textarea, inline seam viewer, starter seeds, and chaining controls. |
| [`src/components/DocsSheet.tsx`](./src/components/DocsSheet.tsx) | Static API spec tables and copyable `curl` snippets. |
| [`src/components/Icons.tsx`](./src/components/Icons.tsx) | Inline 14px SVG stroke icons (zero external icon library dependency). |

---

## Architecture & Data Flow

```mermaid
flowchart LR
    Boot["App Mount -> resolveInitialApiUrl()"] --> Health["GET /health + GET /"]
    Health -->|"model_loaded: true"| Ready["Status: Ready"]
    Health -->|"model_loaded: false"| Warm["Status: Loading (re-poll every 5s)"]
    Health -->|"error / unreachable"| Off["Status: Offline"]
    Boot -->|"empty URL on remote host"| Unconf["Inline Endpoint Connect Sheet"]

    User["User Action"] --> Chat["ChatSheet -> streamChat()"]
    User --> Comp["CompleteSheet -> generateCompletion()"]
    Chat -->|"POST /chat/stream (AbortController)"| SSE["ReadableStream -> \r\n\r\n block parser"]
    Comp -->|"POST /generate (last 2000 chars)"| Seam["joinSeamText() -> CompletionSegment[]"]
```

- **History routing:** `getViewFromPath` maps `/`, `/complete`, and `/docs` to `View`. Clicking tabs updates `window.history.pushState` while preserving `?api=...`, and a `popstate` listener keeps browser Back/Forward working.
- **Request cancellation:** Active `chatAbortRef` and `completeAbortRef` `AbortController` instances abort cleanly on `Stop`, pressing `Esc`, or starting a new request; aborted chat turns keep all streamed tokens received so far and mark `Stopped`.
- **Per-mode sampling memory:** `chatParams` and `completeParams` live independently in `App.tsx`, initialized to `DEFAULT_SAMPLING.chat` and `DEFAULT_SAMPLING.complete`.

---

## Endpoint Discovery, Health & Networking

### Resolution Precedence (`resolveInitialApiUrl`)

1. **`?api=...` query parameter:** If present and valid `http(s)://`, saves to `localStorage` (`gpt2_folio_api_url`) and connects immediately.
2. **`localStorage` override:** Any endpoint previously saved via the **API** popover or inline connect box.
3. **`VITE_API_URL` build env:** Configured in `.env` locally or Vercel Project Environment Variables.
4. **Localhost fallback:** Defaults to `http://localhost:8080` when `window.location.hostname` is `localhost` or `127.0.0.1`.
5. **Unconfigured remote fallback:** Returns `""`, rendering an inline connect prompt inside `ChatSheet` and `CompleteSheet`.

Clearing the URL input in the **API** popover and clicking **Save** removes the `localStorage` key and immediately reverts to `VITE_API_URL` or the local dev default.

### URL Normalization & Guards (`src/lib/api.ts`)

- **`normalizeBaseUrl`:** Trims whitespace, strips trailing slashes, and prepends `http://` for bare `localhost` / `127.0.0.1` inputs or `https://` for remote domains.
- **Mixed-content detection:** When hosted on HTTPS (e.g. Vercel), `wrapNetworkError` explicitly flags `http://` non-local backend URLs instead of surfacing an opaque `TypeError: fetch failed`.
- **HTML-fallback guard:** `fetchHealth` checks that `/health` JSON includes a string `status` and boolean `model_loaded` so an SPA `200 text/html` rewrite cannot falsely report `Ready`.
- **FastAPI error parsing:** `parseErrorResponse` handles both string `detail` (`429` / `503`) and array-of-objects `detail` (`422` Pydantic validation errors).
- **History sanitization (`sanitizeHistory`):** Trims `user` and `assistant`, caps each to `2000` characters, drops incomplete/empty/errored turns, and keeps at most the trailing `10` turns.

---

## Sampling Parameters

Controls stay collapsed behind the **Temp** pill in the header (`SamplingStrip.tsx`). Defaults and bounds match `ChatRequest` and `GenerateRequest` in `api.py`:

| Parameter | Chat Default | Complete Default | UI Range | Step | Notes |
| --- | --- | --- | --- | --- | --- |
| `temperature` | `0.65` | `0.70` | `0.00` – `2.00` | `0.05` | `0.00` triggers greedy decoding. |
| `top_k` | `40` | `40` | `0` – `200` | `1` | `0` disables top-K filtering. |
| `top_p` | `0.90` | `0.90` | `0.05` – `1.00` | `0.05` | Min `0.05` matches backend `gt=0.0`. |
| `repetition_penalty` | `1.15` | `1.10` | `1.00` – `2.00` | `0.05` | `1.00` disables repetition penalty. |
| `max_new_tokens` | `160` | `120` | `1` – `300` | `1` | Clamped on server by remaining `1024`-token context. |

---

## Design Tokens, Layout & Shortcuts

- **Native system typography:** Uses `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` with `tabular-nums` for telemetry and counters, reserving `ui-monospace` strictly for URL inputs and code snippets.
- **Themes:** Warm ivory paper (`#faf9f6` / `#ffffff`) in light mode and obsidian slate (`#111110` / `#181817`) in dark mode, persisted in `localStorage` (`gpt2_folio_theme`) with `prefers-color-scheme` fallback.
- **Zero-shift header:** Desktop uses a `1fr auto 1fr` CSS grid (`GPT-2 124M` left, `Chat | Complete | Docs` centered, controls right) paired with `scrollbar-gutter: stable` on `html`. Below `680px`, the 3-tab switch wraps cleanly onto a full-width second row.

### Keyboard Shortcuts

| Shortcut | Context | Action |
| --- | --- | --- |
| `Enter` | Chat composer | Send message (`Shift+Enter` inserts newline). |
| `Ctrl+Enter` / `Cmd+Enter` | Complete editor | Run raw completion (`POST /generate`). |
| `Esc` | Global / Popover | Abort active SSE stream or completion request; closes API popover. |
| `Ctrl+K` / `Cmd+K` | Global (idle) | Clear current Chat transcript or Complete sheet. |

---

## Environment Variables & Query Overrides

| Variable / Param | Where | Example | Purpose |
| --- | --- | --- | --- |
| `VITE_API_URL` | Vercel Env / `.env` | `https://your-backend.vercel.app` | Baked in at Vite build time as the default backend base URL. |
| `?api=<url>` | Browser URL | `https://your-ui.vercel.app/?api=https://your-backend.vercel.app` | Overrides and persists the backend endpoint at runtime without rebuilding. |

---

## Local Development & Vercel Deployment

### Local Development

```bash
git clone https://github.com/OneDev-Harsh/gpt2-124M-3.5BT-frontend.git
cd gpt2-124M-3.5BT-frontend

npm install
npm run dev
```

When opened on `localhost` or `127.0.0.1`, the UI connects to `http://localhost:8080` by default (you can override this in `.env` with `VITE_API_URL=...` or via the **API** popover).

To verify a production build locally:

```bash
npm run build
npm run preview
```

### Deploying to Vercel

1. Import `OneDev-Harsh/gpt2-124M-3.5BT-frontend` in Vercel (or set **Root Directory** to `frontend` if deploying from a monorepo).
2. [`vercel.json`](./vercel.json) configures Vite (`npm install`, `npm run build`, output `dist/`) and SPA rewrites so `/complete` and `/docs` resolve on hard refresh.
3. Add **`VITE_API_URL`** in **Project Settings → Environment Variables** pointing to your deployed backend HTTPS URL (for example `https://your-backend.vercel.app`), then deploy.
