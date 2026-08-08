# FibTracer - Automated Fibonacci Retracement & Technical Analysis Platform
## Executive Project & Strategy Specification

---

### Executive Summary
**FibTracer** is an AI-powered technical analysis solution designed to eliminate manual subjectivity and calculation errors in stock and financial market swing trading. By coupling state-of-the-art Multimodal Vision AI with precision coordinate-mapping algorithms, FibTracer delivers instant, mathematical Fibonacci retracement overlays and actionable trade setups from raw chart screenshots.

---

### 1. Introduction: Why This Website was Created
In financial market trading, **Fibonacci Retracement** is one of the most widely adopted technical analysis tools utilized by institutional traders, hedge funds, and retail investors to predict price reversal points. However, practical application suffers from several critical bottlenecks:

*   **Subjectivity in Swing Point Selection:** Different traders pick conflicting swing highs and lows, resulting in inconsistent analysis and poor risk management.
*   **Manual Friction & Sizing Latency:** Drawing levels manually across multiple charts and timeframes during live market sessions wastes crucial execution time.
*   **Beginner Barrier to Entry:** Novice traders struggle to identify valid trends, differentiate between consolidations and impulses, and compute appropriate stop-loss buffers.
*   **Emotional Trading:** Without objective, automated confluence scoring, traders frequently enter trades prematurely before healthy pullbacks occur.

**FibTracer solves these challenges** by providing an end-to-end automated platform that ingests any standard stock chart screenshot, evaluates structural price action, automatically aligns precision mathematical coordinates, and generates standardized, objective trade plans within seconds.

---

### 2. System Architecture & How the Website Works
The platform operates on an efficient 5-stage pipeline connecting the user interface, backend processing, AI vision models, and HTML5 canvas rendering:

```
+-------------------------------------------------------------------------+
|                              USER WORKFLOW                              |
+-------------------------------------------------------------------------+
    [1. Secure Login] ---> [2. Upload Chart Screenshot (TradingView / Broker)]
                                         |
                                         v
+-------------------------------------------------------------------------+
|                         BACKEND & AI PROCESSING                         |
+-------------------------------------------------------------------------+
    [Express API] ===(Base64 Image)===> [Google Gemini 3.1 Vision AI]
                                         |
                                         |--- Evaluates Swing A & B
                                         |--- Extracts Y-Axis Bounding Boxes
                                         |--- Calculates 23.6% - 78.6% Levels
                                         |--- Formats JSON Setup & Strategy
                                         v
+-------------------------------------------------------------------------+
|                      CLIENT VISUALIZATION ENGINE                        |
+-------------------------------------------------------------------------+
    [Coordinate Normalization] ---> [HTML5 Canvas Pixel-Perfect Overlay]
                                   + [Interactive Trade Setup Dashboard]
                                   + [Historical SQLite Persistence]
```

#### Detailed Step-by-Step Operation:
1.  **User Authentication:** Secure session handling with salted password hashing and JWT token validation to isolate user data and historical analyses.
2.  **Image Ingestion & Preprocessing:** Client captures and validates candlestick/bar chart screenshots (drag-and-drop or file selector) and encodes the image into optimized base64 payload.
3.  **Multimodal AI Vision Extraction:** The server routes the visual payload to Gemini Vision. The model performs OCR and spatial recognition to detect:
    *   The asset name, timeframe, and current market price.
    *   The market trend structure (Uptrend / Downtrend / Consolidation).
    *   The primary swing low (Point A) and swing high (Point B) based on true candle wicks.
    *   The physical bounding box coordinates (`yBox`) of the printed Y-axis price labels.
4.  **Scale Calibration & Coordinate Normalization:** The client math engine converts the relative Y-axis coordinates into an exact scale factor, mapping Fibonacci price levels to the exact pixel heights of the original chart image.
5.  **Interactive Canvas Rendering:** The original chart is painted on an HTML5 canvas, and color-coded Fibonacci level lines (0%, 23.6%, 38.2%, 50%, 61.8%, 78.6%, 100%) with price tags, the Buy/Sell Zone box, and swing anchor markers are rendered on top.
6.  **Trade Setup Summary:** The user receives an actionable breakdown including Buy Zone range, Risk-Reward parameters, Stop Loss recommendations, Profit Targets (T1 & T2), and AI rationale.

---

### 3. Core Trading Strategy & Mathematical Concept

#### The Mathematical Foundation:
Fibonacci retracements are based on key mathematical ratios derived from the Fibonacci sequence (0, 1, 1, 2, 3, 5, 8, 13, 21, 34...):
*   **61.8% (The Golden Ratio $\phi$):** Found by dividing any number in the sequence by the number that immediately follows it (e.g., $34/55 \approx 0.618$).
*   **38.2%:** Found by dividing a number by the number two places to the right (e.g., $21/55 \approx 0.382$).
*   **23.6%:** Found by dividing a number by the number three places to the right (e.g., $13/55 \approx 0.236$).
*   **50.0%:** The median equilibrium retest level (standard Dow Theory retracement).
*   **78.6%:** Square root of 0.618, representing the deep retracement threshold.

#### Systematic Pullback Strategy:
| Zone / Level | Fibonacci % | Strategic Function & Execution Rule |
| :--- | :--- | :--- |
| **Swing Anchors** | 0% / 100% | Defines the active range boundary. 0% is the swing extremity; 100% is the origin. |
| **Shallow Retracement** | 23.6% | Indicates high trend velocity. Often skipped for pullbacks to avoid chasing. |
| **Prime Buy Zone** | **38.2% – 50.0%** | **High-Probability Accumulation Zone:** Institutional order flow re-enters the market to build positions with optimal risk-to-reward. |
| **Golden Ratio Level** | **61.8%** | The critical inflection point. Trend health remains intact as long as price holds above this level. |
| **Stop Loss Threshold** | Below 61.8% / 78.6% | Objective invalidation level. If breached, the trend structure is considered broken. |
| **Profit Targets** | Target 1 (100%) & Target 2 (Extension) | T1 takes profit at the prior swing high/low; T2 targets Fibonacci expansion (127.2% or 161.8%). |

---

### 4. Technology Stack & Infrastructure
FibTracer is engineered with a modular, lightweight, high-performance full-stack architecture:

| Tier / Layer | Technology Selected | Role & Architectural Rationale |
| :--- | :--- | :--- |
| **Frontend Core** | HTML5, CSS3, Vanilla JS | Zero-dependency, ultra-lightweight client execution ensuring instantaneous responsiveness and sub-second UI updates. |
| **Canvas Graphics Engine** | HTML5 Canvas 2D API | Hardware-accelerated pixel manipulation for rendering crisp overlays, labels, and bounding boxes directly over arbitrary image resolutions. |
| **Backend Server** | Node.js & Express.js (TypeScript) | Fast, asynchronous event-driven server managing API routing, payload streaming, security filters, and AI proxying. |
| **Artificial Intelligence** | Google Gemini 3.1 Pro via `@google/genai` | State-of-the-art multimodal vision model parsing visual financial charts and generating structured JSON analysis. |
| **Persistence & Database** | SQLite (WAL Mode) & Firebase | Fast, ACID-compliant local storage with write-ahead logging for zero-latency user session history and auth records. |
| **Authentication & Security** | bcryptjs & JSON Web Tokens (JWT) | Industry-standard password hashing (salt rounds = 10) and stateless token authorization. |
| **Build & Compilation** | Vite, esbuild & tsx | Modern build toolchain compiling TypeScript server bundles into high-performance standalone distributions. |

---

### 5. Security, Reliability & Enterprise Readiness
*   **Server-Side Secret Isolation:** AI API keys and database credentials reside exclusively on the server and are never exposed to client-side code or browser inspection.
*   **Automated Fallback & Retry Logic:** Robust retry handlers dynamically manage transient high-load conditions (503/429 status codes) with graceful fallback to alternative model tiers.
*   **Data Integrity & Sanitization:** Strict payload size limits (10MB) and structured schema validation protect backend endpoints from malformed inputs.
*   **Extensible Architecture:** Designed for straightforward integration with real-time brokerage APIs (e.g., Interactive Brokers, Zerodha, Alpaca) and live WebSocket ticker feeds.

---
*FibTracer Technical Documentation | Version 1.0.0 | Prepared for Executive Review*

