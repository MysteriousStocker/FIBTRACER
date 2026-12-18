# FibTracer — Version 2.0.0

**Worldwide Stock, 6-Indicator & Verified Fibonacci AI Research Terminal**

FibTracer is a full-stack technical research web application that combines real-time global market charting (NSE, BSE, NASDAQ, NYSE, Indices & Crypto), institutional technical indicators, TradingView-style **Swing Pro V3** speech-bubble signals, and guardrailed Gemini AI Fibonacci & upside target analysis.

> **Regulatory Disclaimer:** FibTracer is **NOT** a SEBI-registered investment advisor, research analyst, or broker. All charts, technical indicators, Fibonacci retracements, Swing Pro V3 markers, and AI-generated outputs are strictly for educational and technical research purposes only and do not constitute financial, investment, or trading advice.

---

## What's New in Version 2.0.0

- **Warm Beige UI with Preserved High-Contrast Dark Charts:** Low-glare beige application theme (`#F5EFE6` / `#FBF8F3`) paired with dark TradingView Lightweight Charts canvases for crisp candlestick readability.
- **TradingView-Style Swing Pro V3 Signals:** Bold speech-bubble pointer markers rendered directly on the chart — **BUY** (green), **STRONG BUY** (lime with bold black text), and **SELL** (red) — with configurable ATR & EMA parameters.
- **Strictly Verified Upside Profit Targets (Max 3):** Deterministic `verifyUpsideTargets()` validation guarantees every profit target (`Target 1 < Target 2 < Target 3`) sits strictly above today's live rate across all market regimes.
- **6 Synchronized Technical Indicators:** EMA 20 / 50 / 200, Supertrend (10, 3), VWAP, Volume SMA (20), RSI (14), and MACD (12, 26, 9) plotted across synchronized multi-pane charts.
- **SEBI Disclaimer & Mandatory Signup Terms:** Fixed bottom SEBI disclaimer + copyright footer on authentication screens, scrollable bottom footer inside the workspace, and server-enforced Terms & Conditions acceptance persisted during account creation.
- **Production API & Quota Resilience:** Per-model Gemini rate-limit cooldown tracking, fallback model routing, TTL response caching, in-flight request deduplication, direct Yahoo v8 JSON fallbacks, and strict JSON error handling (eliminating `Unexpected token '<'` HTML parse errors).
- **Hackathon Deliverables Included:** Presentation deck (`/FibTracer_Microsoft_Hackathon.pptx`) and HD walkthrough video (`/FibTracer_Hackathon_Demo.mp4`) served from `public/`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript (~5.8), Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React, Motion |
| **Charting & Indicators** | TradingView `lightweight-charts` v5, Custom Swing Pro V3 Canvas Primitive, TypeScript Indicator & Fibonacci Engine (`src/utils/indicators.ts`) |
| **Backend** | Node.js, Express v4 (`server.ts`), Vite v6 middleware (dev), `tsx`, `esbuild` |
| **Database & Auth** | SQLite via `@libsql/client`, `bcryptjs`, `jsonwebtoken` (JWT sessions + Terms acceptance audit) |
| **Market Data & AI** | `yahoo-finance2` (with direct Yahoo v8 JSON fallback), `@google/genai` (structured JSON + chart vision analysis) |

---

## Project Structure

```text
├── server.ts                       # Express API, SQLite schema/migrations, Yahoo & Gemini proxy, Vite/static host
├── index.html                      # HTML entry point & typography imports
├── public/                         # Static assets, docs, Hackathon PPTX & Demo MP4
├── src/
│   ├── App.tsx                     # Main workspace, search, live polling, history/compare navigation & footers
│   ├── components/
│   │   ├── AuthViews.tsx           # Login, Signup (with mandatory T&C checkbox) & Password Reset
│   │   ├── TermsModal.tsx          # Scrollable Terms & Conditions modal + SEBI_DISCLAIMER_TEXT
│   │   ├── LiveStockChart.tsx      # Multi-pane Lightweight Charts v5 + Fibonacci & target overlays
│   │   ├── SwingLabelsPrimitive.ts # Bold speech-bubble BUY / STRONG BUY / SELL chart renderer
│   │   ├── AnalysisResults.tsx     # Trade Setup, 6 Indicators, Fib Levels, S&R Zones & AI Summary
│   │   ├── ScreenshotUploader.tsx  # Chart screenshot upload & Gemini Vision analysis
│   │   ├── HistoryView.tsx         # Saved analysis history & side-by-side comparison
│   │   └── AdminView.tsx           # Admin dashboard
│   └── utils/
│       ├── indicators.ts           # Deterministic EMA/RSI/MACD/Supertrend/VWAP/Swing Pro V3 & target verifier
│       └── api.ts                  # Safe JSON fetch wrapper with structured error & session handling
├── .env.example                    # Environment variable template (never commit .env)
└── package.json                    # Scripts & dependencies (v2.0.0)
```

---

## Local Setup & Running

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```
   - `GEMINI_API_KEY` — Your Google Gemini API key (server-side only).
   - `JWT_SECRET` — A strong random string for signing user sessions.
   - `APP_URL` — `http://localhost:3000` for local runs.

3. **Run in development mode (port 3000):**
   ```bash
   npm run dev
   ```

4. **Type-check & build for production:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## Pushing Version 2 to GitHub

If you are pushing from your local copy or updating an existing GitHub repository:

```bash
# 1. Initialize git (skip if already a git repo)
git init
git branch -M main

# 2. Connect your GitHub repository (skip if remote 'origin' already exists)
git remote add origin https://github.com/<your-username>/<your-repo-name>.git

# 3. Verify no secrets or database files are staged
git status

# 4. Commit and tag Version 2.0.0
git add .
git commit -m "Release FibTracer v2.0.0: Beige UI, Swing Pro V3, verified upside targets, SEBI footer & T&C"
git tag -a v2.0.0 -m "FibTracer Version 2.0.0"

# 5. Push branch and tag to GitHub
git push -u origin main
git push origin v2.0.0
```

> **Note:** In Google AI Studio, you can also sync directly using the built-in **GitHub** button in the top toolbar to push straight to a new or existing repository.

---

## Future Backend Error Recovery Guide (Pulling from GitHub to AI Studio)

If FibTracer encounters a backend error in the future (e.g., Gemini API quota/model update, Yahoo Finance endpoint change, SQLite error, or Express crash), follow these steps to pull the code back into Google AI Studio, fix it, and republish:

### Step 1 — Pull / Import the Repository into Google AI Studio
1. Open **Google AI Studio** (`https://aistudio.google.com`) and go to **Build**.
2. Click **Import from GitHub** (or the GitHub icon in the Build workspace) and select your FibTracer repository and branch (`main` or tag `v2.0.0`).
3. Wait for AI Studio to clone the repository and install dependencies (`npm install`).

### Step 2 — Re-verify Secrets & Environment Variables
1. Open the **Secrets / Environment Variables** panel in AI Studio.
2. Confirm `GEMINI_API_KEY` is present and valid (and `JWT_SECRET` if you set a custom value).
3. Never hardcode API keys directly into source files.

### Step 3 — Diagnose & Fix the Backend Error in AI Studio
Copy the exact error message or HTTP status from your browser console / server logs and prompt AI Studio Build, or check these common failure points in `server.ts`:

- **Error: `429 RESOURCE_EXHAUSTED` (Gemini Rate Limit)**
  - Cause: Free-tier RPM/RPD limit hit on the primary Gemini model.
  - Fix: Check `GEMINI_MODELS` and cooldown/fallback routing in `server.ts`, switch to a higher-quota tier key, or adjust cache TTL (`ANALYSIS_CACHE_TTL_MS`).
- **Error: `Unexpected token '<', "<!doctype "... is not valid JSON`**
  - Cause: An upstream provider (Yahoo Finance) returned an HTML error page or an API route wasn't matched.
  - Fix: Check `fetchJsonSafe()` and `searchSymbolsResilient()` in `server.ts`, and confirm Express's `/api/*` JSON 404 & error-handling middleware remain intact.
- **Error: `SQLITE_CORRUPT` or missing column after schema updates**
  - Cause: Pre-existing `database.sqlite` missing a newly added column or corrupted file.
  - Fix: Check `ensureDatabaseReady()` in `server.ts` — add an additive `ALTER TABLE` migration (matching the existing `history` and `users` migration loops).
- **Error: Dev Server Fails to Start (`EADDRINUSE` / Port Conflict)**
  - Cause: Process attempted to bind port `8080` or Vite HMR port `24678`.
  - Fix: Verify `resolveServerPort()` defaults to port `3000` and Vite runs with `hmr: false` when `DISABLE_HMR=true`.

### Step 4 — Verify, Push v2.x to GitHub, and Republish
1. Run a clean check before publishing:
   ```bash
   npm run lint
   npm run build
   ```
2. Test login, stock search (`RELIANCE.NS` / `AAPL`), live chart rendering, and **Analyse with Gemini AI**.
3. Push the fix back to GitHub (e.g., tag `v2.0.1`) via AI Studio's GitHub sync or `git push`.
4. Click **Publish** in AI Studio to redeploy the updated production build.
