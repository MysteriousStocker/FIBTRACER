import express from "express";
import path from "path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import dotenv from "dotenv";
import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";
import jsonwebtoken from "jsonwebtoken";
import fs from "fs";
import crypto from "crypto";
import YahooFinance from "yahoo-finance2";
import {
  Candle,
  Timeframe,
  AnalysisResult,
  SwingProV3Config,
  DEFAULT_SWING_PRO_CONFIG,
  computeAllIndicators,
  recalculateFibonacciAndTradeSetup,
 } from "./src/utils/indicators.js";
import type { AnalysisResult } from "./src/utils/indicators.js";

dotenv.config();

const YahooFinanceCtor: any =
  typeof YahooFinance === "function"
    ? YahooFinance
    : (YahooFinance as any)?.default;
const yahooFinance = new YahooFinanceCtor({ suppressNotices: ["yahooSurvey"] });

// Database Setup (Turso LibSQL when configured, local SQLite file otherwise)
const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
const tursoAuthToken = process.env.TURSO_AUTH_TOKEN?.trim();
const isRemoteDb = Boolean(tursoUrl);
const isServerless = Boolean(process.env.VERCEL);
const dbPath = process.env.NODE_ENV === "production" ? "/tmp/database.sqlite" : "database.sqlite";
const dbUrl = isRemoteDb ? tursoUrl! : "file:" + dbPath;
let db = createClient(
  isRemoteDb ? { url: dbUrl, authToken: tursoAuthToken } : { url: dbUrl }
);

if (isServerless && !isRemoteDb) {
  console.warn(
    "TURSO_DATABASE_URL is not set. Using ephemeral /tmp/database.sqlite; data will not persist across serverless restarts."
  );
}

const JWT_SECRET = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString("hex");
if (isServerless && !process.env.JWT_SECRET?.trim()) {
  console.warn(
    "JWT_SECRET is not set. Using a generated per-instance secret; set JWT_SECRET in Vercel Environment Variables so sessions work across serverless requests."
  );
}

let ai: GoogleGenAI | null = null;
function getAi() {
  if (!ai) {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set.");
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return ai;
}

// Lightweight in-memory TTL caches for market data
const searchCache = new Map<string, { expires: number; data: any }>();
const chartCache = new Map<string, { expires: number; data: any }>();
const quoteCache = new Map<string, { expires: number; data: any }>();

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
};

async function fetchJsonSafe(url: string): Promise<any | null> {
  try {
    const resp = await fetch(url, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    const text = await resp.text();
    const trimmed = text.trim();
    if (!resp.ok || !trimmed || trimmed.startsWith("<")) {
      return null;
    }
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

function getLookbackDate(interval: Timeframe): Date {
  const now = Date.now();
  const DAY = 86400 * 1000;
  switch (interval) {
    case "5m":
      return new Date(now - 7 * DAY);
    case "15m":
      return new Date(now - 25 * DAY);
    case "1h":
      return new Date(now - 90 * DAY);
    case "1wk":
      return new Date(now - 1095 * DAY);
    case "1d":
    default:
      return new Date(now - 365 * DAY);
  }
}

function getYahooRangeForInterval(interval: Timeframe): string {
  switch (interval) {
    case "5m":
      return "5d";
    case "15m":
      return "1mo";
    case "1h":
      return "3mo";
    case "1wk":
      return "3y";
    case "1d":
    default:
      return "1y";
  }
}

async function fetchCandlesForSymbol(symbol: string, interval: Timeframe) {
  const period1 = getLookbackDate(interval);
  let meta: any = {};
  const candles: Candle[] = [];
  const seenTimes = new Set<number>();

  try {
    const chartRes = await yahooFinance.chart(symbol, {
      period1,
      interval,
    });
    meta = (chartRes?.meta || {}) as any;
    const quotes = Array.isArray(chartRes?.quotes) ? chartRes.quotes : [];
    for (const q of quotes) {
      if (
        q &&
        q.date &&
        typeof q.open === "number" &&
        typeof q.high === "number" &&
        typeof q.low === "number" &&
        typeof q.close === "number" &&
        Number.isFinite(q.open) &&
        Number.isFinite(q.high) &&
        Number.isFinite(q.low) &&
        Number.isFinite(q.close)
      ) {
        const t = Math.floor(new Date(q.date).getTime() / 1000);
        if (!seenTimes.has(t)) {
          seenTimes.add(t);
          candles.push({
            time: t,
            open: Math.round(q.open * 10000) / 10000,
            high: Math.round(q.high * 10000) / 10000,
            low: Math.round(q.low * 10000) / 10000,
            close: Math.round(q.close * 10000) / 10000,
            volume: typeof q.volume === "number" && Number.isFinite(q.volume) ? q.volume : 0,
          });
        }
      }
    }
  } catch (err: any) {
    console.warn("Primary yahooFinance.chart failed, trying direct fallback:", String(err?.message || "").slice(0, 140));
  }

  // Fallback to direct Yahoo v8 chart JSON endpoint if primary failed or returned empty
  if (candles.length === 0) {
    const range = getYahooRangeForInterval(interval);
    const urls = [
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false`,
      `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false`,
    ];
    for (const url of urls) {
      const json = await fetchJsonSafe(url);
      const res0 = json?.chart?.result?.[0];
      if (!res0) continue;
      meta = res0.meta || {};
      const timestamps: number[] = Array.isArray(res0.timestamp) ? res0.timestamp : [];
      const quote0 = res0.indicators?.quote?.[0] || {};
      const opens: any[] = quote0.open || [];
      const highs: any[] = quote0.high || [];
      const lows: any[] = quote0.low || [];
      const closes: any[] = quote0.close || [];
      const vols: any[] = quote0.volume || [];

      for (let i = 0; i < timestamps.length; i++) {
        const t = Number(timestamps[i]);
        const o = opens[i];
        const h = highs[i];
        const l = lows[i];
        const c = closes[i];
        if (
          Number.isFinite(t) &&
          typeof o === "number" &&
          typeof h === "number" &&
          typeof l === "number" &&
          typeof c === "number" &&
          Number.isFinite(o) &&
          Number.isFinite(h) &&
          Number.isFinite(l) &&
          Number.isFinite(c) &&
          !seenTimes.has(t)
        ) {
          seenTimes.add(t);
          candles.push({
            time: Math.floor(t),
            open: Math.round(o * 10000) / 10000,
            high: Math.round(h * 10000) / 10000,
            low: Math.round(l * 10000) / 10000,
            close: Math.round(c * 10000) / 10000,
            volume: typeof vols[i] === "number" && Number.isFinite(vols[i]) ? vols[i] : 0,
          });
        }
      }
      if (candles.length > 0) break;
    }
  }

  candles.sort((a, b) => a.time - b.time);

  return {
    meta,
    candles,
  };
}

const ANALYSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    trend: { type: Type.STRING, description: "Must be UPTREND, DOWNTREND, or SIDEWAYS." },
    tradable: { type: Type.BOOLEAN },
    stockInfo: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        symbol: { type: Type.STRING },
        currency: { type: Type.STRING },
        timeframe: { type: Type.STRING },
        currentPrice: { type: Type.NUMBER },
      },
      required: ["name", "timeframe", "currentPrice"],
    },
    swingPoints: {
      type: Type.OBJECT,
      properties: {
        A: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING },
            price: { type: Type.NUMBER },
          },
          required: ["label", "price"],
        },
        B: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING },
            price: { type: Type.NUMBER },
          },
          required: ["label", "price"],
        },
      },
      required: ["A", "B"],
    },
    swingDurationBars: { type: Type.NUMBER },
    tradeSetup: {
      type: Type.OBJECT,
      properties: {
        exactBuyPrice: {
          type: Type.OBJECT,
          properties: {
            price: { type: Type.NUMBER },
            triggerCondition: { type: Type.STRING },
            confidence: { type: Type.STRING },
          },
          required: ["price", "triggerCondition", "confidence"],
        },
        exactSellPrice: {
          type: Type.OBJECT,
          properties: {
            price: { type: Type.NUMBER },
            triggerCondition: { type: Type.STRING },
            expectedGain: { type: Type.STRING },
          },
          required: ["price", "triggerCondition", "expectedGain"],
        },
        buyZone: {
          type: Type.OBJECT,
          properties: {
            from: { type: Type.NUMBER },
            to: { type: Type.NUMBER },
            confidence: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ["from", "to", "confidence", "reason"],
        },
        stopLoss: {
          type: Type.OBJECT,
          properties: {
            price: { type: Type.NUMBER },
            reason: { type: Type.STRING },
          },
          required: ["price", "reason"],
        },
        targets: {
          type: Type.ARRAY,
          description: "At most 3 ascending profit targets (Target 1, Target 2, Target 3), each strictly greater than currentPrice.",
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              price: { type: Type.NUMBER, description: "Must be strictly higher than currentPrice." },
              gain: { type: Type.STRING },
              expectedTimePeriod: { type: Type.STRING },
            },
            required: ["label", "price", "gain"],
          },
        },
        holdUntil: {
          type: Type.OBJECT,
          properties: {
            price: { type: Type.NUMBER },
            condition: { type: Type.STRING },
          },
          required: ["price", "condition"],
        },
      },
      required: ["exactBuyPrice", "exactSellPrice", "buyZone", "stopLoss", "targets", "holdUntil"],
    },
    indicatorSignals: {
      type: Type.OBJECT,
      properties: {
        rsi: { type: Type.STRING },
        macd: { type: Type.STRING },
        emaAlignment: { type: Type.STRING },
        supertrend: { type: Type.STRING },
        vwap: { type: Type.STRING },
        volumeSma: { type: Type.STRING },
        overallBias: { type: Type.STRING },
      },
      required: ["rsi", "macd", "emaAlignment", "supertrend", "vwap", "volumeSma", "overallBias"],
    },
    supportResistance: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, description: "SUPPORT or RESISTANCE" },
          price: { type: Type.NUMBER },
          strength: { type: Type.STRING, description: "STRONG, MEDIUM, or WEAK" },
          timeframe: { type: Type.STRING },
        },
        required: ["type", "price", "strength", "timeframe"],
      },
    },
    analysis: {
      type: Type.OBJECT,
      properties: {
        character: { type: Type.STRING },
        confluence: { type: Type.STRING },
        recommendation: { type: Type.STRING, description: "BUY, SELL, WAIT, or AVOID" },
        summary: { type: Type.STRING },
      },
      required: ["character", "confluence", "recommendation", "summary"],
    },
  },
  required: ["trend", "tradable", "stockInfo", "swingPoints", "tradeSetup", "indicatorSignals", "supportResistance", "analysis"],
};

const GEMINI_CANDIDATE_MODELS = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"] as const;
const modelCooldownUntil = new Map<string, number>();
const stockAnalysisCache = new Map<string, { expires: number; result: AnalysisResult }>();
const inFlightStockAnalyses = new Map<string, Promise<AnalysisResult>>();
const inFlightVisionAnalyses = new Map<string, Promise<string>>();
const recentHistoryDedupe = new Map<string, { expires: number; historyId: number }>();

function parseGeminiErrorInfo(err: any): {
  is429: boolean;
  is503: boolean;
  isAuthError: boolean;
  retryAfterSeconds: number;
  cleanMessage: string;
} {
  const rawMsg = String(err?.message || "");
  const errorStr = typeof err === "object" ? `${rawMsg} ${JSON.stringify(err)}` : String(err);

  let parsedPayload: any = null;
  if (rawMsg.trim().startsWith("{")) {
    try {
      parsedPayload = JSON.parse(rawMsg);
    } catch {
      // ignore non-JSON message
    }
  }
  const apiError = parsedPayload?.error || err?.error || err;
  const code = Number(apiError?.code ?? err?.status ?? 0);
  const statusStr = String(apiError?.status ?? err?.status ?? "");

  const is429 =
    code === 429 ||
    statusStr === "RESOURCE_EXHAUSTED" ||
    errorStr.includes("RESOURCE_EXHAUSTED") ||
    errorStr.includes("Quota exceeded") ||
    /\b429\b/.test(errorStr);

  const is503 =
    code === 503 ||
    statusStr === "UNAVAILABLE" ||
    errorStr.includes("UNAVAILABLE") ||
    /\b503\b/.test(errorStr);

  const isAuthError =
    code === 401 ||
    code === 403 ||
    statusStr === "PERMISSION_DENIED" ||
    errorStr.includes("API_KEY_INVALID") ||
    errorStr.includes("PERMISSION_DENIED");

  let retryAfterSeconds = 15;
  const details: any[] = Array.isArray(apiError?.details) ? apiError.details : [];
  for (const d of details) {
    if (typeof d?.retryDelay === "string") {
      const m = d.retryDelay.match(/([0-9.]+)s/i);
      if (m) retryAfterSeconds = Math.max(2, Math.min(60, Math.ceil(Number(m[1]))));
    }
  }
  const msgRetryMatch = errorStr.match(/Please retry in\s+([0-9.]+)s/i);
  if (msgRetryMatch) {
    retryAfterSeconds = Math.max(2, Math.min(60, Math.ceil(Number(msgRetryMatch[1]))));
  }

  const cleanMessage = String(apiError?.message || rawMsg || "Upstream AI error")
    .split("\n")[0]
    .slice(0, 220);

  return { is429, is503, isAuthError, retryAfterSeconds, cleanMessage };
}

async function invokeGeminiModel(modelName: string, contents: any, useSchema: boolean) {
  const aiClient = getAi();
  const config: Record<string, any> = {};

  if (useSchema) {
    config.responseMimeType = "application/json";
    config.responseSchema = ANALYSIS_RESPONSE_SCHEMA;
  }
  if (modelName === "gemini-4-hydrogen") {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  return aiClient.models.generateContent({
    model: modelName,
    contents,
    config: Object.keys(config).length > 0 ? config : undefined,
  });
}

async function invokeGeminiWithTimeout(modelName: string, contents: any, useSchema: boolean, timeoutMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      invokeGeminiModel(modelName, contents, useSchema),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr: any = new Error(`Model ${modelName} timed out after ${Math.round(timeoutMs / 1000)}s`);
          timeoutErr.isTimeout = true;
          reject(timeoutErr);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callGeminiWithFallback(contents: any, useSchema = false) {
  let lastError: any = null;
  const now = Date.now();

  // Phase 1: Try any candidate model that is not currently in a cooldown window
  for (let i = 0; i < GEMINI_CANDIDATE_MODELS.length; i++) {
    const modelName = GEMINI_CANDIDATE_MODELS[i];
    const cooldownUntil = modelCooldownUntil.get(modelName) ?? 0;
    if (cooldownUntil > now) {
      continue;
    }

    const hasFallback = i < GEMINI_CANDIDATE_MODELS.length - 1;
    const timeoutMs = hasFallback ? 12_000 : 25_000;

    try {
      const response = await invokeGeminiWithTimeout(modelName, contents, useSchema, timeoutMs);
      return response?.text || "";
    } catch (err: any) {
      lastError = err;
      const info = parseGeminiErrorInfo(err);
      if (err?.isTimeout) {
        modelCooldownUntil.set(modelName, Date.now() + 60_000);
        console.warn(`Gemini model ${modelName} timed out (cooldown 60s); trying fallback.`);
        continue;
      }
      if (info.is429) {
        modelCooldownUntil.set(modelName, Date.now() + info.retryAfterSeconds * 1000);
        console.warn(`Gemini model ${modelName} hit 429 rate limit (cooldown ${info.retryAfterSeconds}s); trying fallback.`);
        continue;
      }
      if (info.is503) {
        modelCooldownUntil.set(modelName, Date.now() + 60_000);
        console.warn(`Gemini model ${modelName} returned 503 UNAVAILABLE (cooldown 60s); trying fallback.`);
        continue;
      }
      throw err;
    }
  }

  // Phase 2: All models are cooling down. If the soonest cooldown expires within 20s, wait cleanly and retry once.
  let soonestModel: string = GEMINI_CANDIDATE_MODELS[0];
  let soonestUntil = Infinity;
  for (const modelName of GEMINI_CANDIDATE_MODELS) {
    const until = modelCooldownUntil.get(modelName) ?? 0;
    if (until < soonestUntil) {
      soonestUntil = until;
      soonestModel = modelName;
    }
  }

  const waitMs = Math.max(0, soonestUntil - Date.now());
  if (waitMs <= 5_000) {
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs + 350));
    }
    try {
      const response = await invokeGeminiModel(soonestModel, contents, useSchema);
      return response?.text || "";
    } catch (retryErr: any) {
      lastError = retryErr;
      const info = parseGeminiErrorInfo(retryErr);
      if (info.is429) {
        modelCooldownUntil.set(soonestModel, Date.now() + info.retryAfterSeconds * 1000);
        const rateErr: any = new Error(info.cleanMessage);
        rateErr.status = 429;
        rateErr.retryAfterSeconds = info.retryAfterSeconds;
        throw rateErr;
      }
      throw retryErr;
    }
  }

  const remainingSec = Math.max(2, Math.ceil(waitMs / 1000));
  const quotaErr: any = new Error(
    parseGeminiErrorInfo(lastError).cleanMessage || "AI rate limit exceeded."
  );
  quotaErr.status = 429;
  quotaErr.retryAfterSeconds = remainingSec;
  throw quotaErr;
}

async function ensureDatabaseReady() {
  try {
    await db.execute("SELECT * FROM sqlite_master LIMIT 1;");
  } catch (err: any) {
    if (
      !isRemoteDb &&
      (err.code === "SQLITE_CORRUPT" || err.code === "SQLITE_NOTADB" || (err.message && err.message.includes("malformed")))
    ) {
      console.log("Database corrupt, recreating...");
      if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
      if (fs.existsSync(dbPath + "-wal")) fs.unlinkSync(dbPath + "-wal");
      if (fs.existsSync(dbPath + "-shm")) fs.unlinkSync(dbPath + "-shm");
      db = createClient({ url: dbUrl });
    }
  }

  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      security_question TEXT,
      security_answer TEXT,
      accepted_terms INTEGER DEFAULT 0,
      terms_accepted_at DATETIME
    );
    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      symbol TEXT,
      stock_name TEXT,
      timeframe TEXT,
      mode TEXT DEFAULT 'search',
      currency TEXT DEFAULT 'INR',
      current_price REAL,
      exact_buy_price REAL,
      exact_sell_price REAL,
      trend TEXT,
      recommendation TEXT,
      image TEXT NOT NULL,
      analysis TEXT NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    );
  `);

  // Safe additive migration for pre-existing databases
  const tableInfo = await db.execute("PRAGMA table_info(history)");
  const existingCols = new Set(tableInfo.rows.map((r: any) => String(r.name)));
  const columnsToAdd: Array<[string, string]> = [
    ["symbol", "TEXT"],
    ["stock_name", "TEXT"],
    ["timeframe", "TEXT"],
    ["mode", "TEXT DEFAULT 'upload'"],
    ["currency", "TEXT DEFAULT 'INR'"],
    ["current_price", "REAL"],
    ["exact_buy_price", "REAL"],
    ["exact_sell_price", "REAL"],
    ["trend", "TEXT"],
    ["recommendation", "TEXT"],
  ];

  for (const [col, def] of columnsToAdd) {
    if (!existingCols.has(col)) {
      await db.execute(`ALTER TABLE history ADD COLUMN ${col} ${def}`);
    }
  }

  // Safe additive migration for pre-existing users table
  const usersTableInfo = await db.execute("PRAGMA table_info(users)");
  const existingUserCols = new Set(usersTableInfo.rows.map((r: any) => String(r.name)));
  const userColumnsToAdd: Array<[string, string]> = [
    ["accepted_terms", "INTEGER DEFAULT 0"],
    ["terms_accepted_at", "DATETIME"],
  ];
  for (const [col, def] of userColumnsToAdd) {
    if (!existingUserCols.has(col)) {
      await db.execute(`ALTER TABLE users ADD COLUMN ${col} ${def}`);
    }
  }
}

function resolveServerPort(): number {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--port" && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } else if (arg.startsWith("--port=")) {
      const parsed = Number(arg.split("=")[1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (
    process.env.NODE_ENV !== "production" &&
    Number.isFinite(nginxPort) &&
    nginxPort > 0 &&
    envPort === nginxPort
  ) {
    return Number(process.env.DEFAULT_APP_PORT) || 3000;
  }

  return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
}

let dbReadyPromise: Promise<void> | null = null;
function getDbReady(): Promise<void> {
  if (!dbReadyPromise) {
    dbReadyPromise = ensureDatabaseReady().catch((err) => {
      dbReadyPromise = null;
      throw err;
    });
  }
  return dbReadyPromise;
}

const app = express();

app.use(express.json({ limit: "25mb" }));

// Ensure database tables exist before serving API requests (important for serverless cold starts)
app.use("/api", async (req, res, next) => {
  if (req.path === "/documentation/download") {
    return next();
  }
  try {
    await getDbReady();
    next();
  } catch (err) {
    console.error("Failed to initialize database tables:", err);
    res.status(503).json({ error: "Database temporarily unavailable. Please try again." });
  }
});

  // --- Auth Endpoints ---

  app.post("/api/auth/signup", async (req, res) => {
    try {
      const { email, username, password, securityQuestion, securityAnswer, acceptedTerms } = req.body;
      if (!email || !username || !password || !securityQuestion || !securityAnswer) {
        return res.status(400).json({ error: "Missing fields. Security question and answer are required." });
      }
      if (acceptedTerms !== true) {
        return res.status(400).json({ error: "You must read and accept the Terms & Conditions to create an account." });
      }

      const gmailRegex = /^[a-zA-Z0-9][a-zA-Z0-9\.]{4,28}[a-zA-Z0-9]@gmail\.com$/;
      if (!gmailRegex.test(email.toLowerCase())) {
        return res.status(400).json({ error: "Please enter a valid Gmail address (6-30 alphanumeric characters and periods)." });
      }

      const existingUserRes = await db.execute({ sql: "SELECT * FROM users WHERE email = ?", args: [email] });
      const existingUser = existingUserRes.rows[0];
      if (existingUser) {
        return res.status(400).json({ error: "User already exists" });
      }

      const hash = await bcrypt.hash(password, 10);
      const answerHash = await bcrypt.hash(securityAnswer.toLowerCase().trim(), 10);
      const info = await db.execute({
        sql: "INSERT INTO users (email, username, password_hash, security_question, security_answer, accepted_terms, terms_accepted_at) VALUES (?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)",
        args: [email, username, hash, securityQuestion, answerHash],
      });
      const userId = Number(info.lastInsertRowid);

      const token = jsonwebtoken.sign({ id: userId, email, username }, JWT_SECRET, { expiresIn: "7d" });
      res.json({ token, user: { id: userId, email, username } });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: "Missing fields" });
      }

      const userRes = await db.execute({ sql: "SELECT * FROM users WHERE email = ?", args: [email] });
      const user = userRes.rows[0] as any;
      if (!user) {
        return res.status(400).json({ error: "Invalid credentials" });
      }

      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        return res.status(400).json({ error: "Invalid credentials" });
      }

      const token = jsonwebtoken.sign({ id: user.id, email: user.email, username: user.username }, JWT_SECRET, { expiresIn: "7d" });
      res.json({ token, user: { id: user.id, email: user.email, username: user.username } });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/auth/forgot-password/question", async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ error: "Email is required" });

      const userRes = await db.execute({ sql: "SELECT security_question FROM users WHERE email = ?", args: [email] });
      const user = userRes.rows[0] as any;
      if (!user || !user.security_question) {
        return res.status(404).json({ error: "No security question found for this email" });
      }

      res.json({ question: user.security_question });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/auth/forgot-password/reset", async (req, res) => {
    try {
      const { email, answer, newPassword } = req.body;
      if (!email || !answer || !newPassword) {
        return res.status(400).json({ error: "Missing fields" });
      }

      const userRes = await db.execute({ sql: "SELECT * FROM users WHERE email = ?", args: [email] });
      const user = userRes.rows[0] as any;
      if (!user || !user.security_answer) {
        return res.status(404).json({ error: "No account or security answer found" });
      }

      const isMatch = await bcrypt.compare(answer.toLowerCase().trim(), user.security_answer);
      if (!isMatch) {
        return res.status(400).json({ error: "Incorrect security answer" });
      }

      const hash = await bcrypt.hash(newPassword, 10);
      await db.execute({ sql: "UPDATE users SET password_hash = ? WHERE email = ?", args: [hash, email] });

      res.json({ message: "Password updated successfully" });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const token = authHeader.split(" ")[1];
      const decoded = jsonwebtoken.verify(token, JWT_SECRET) as any;

      const userRes = await db.execute({ sql: "SELECT id, email, username FROM users WHERE id = ?", args: [decoded.id] });
      const user = userRes.rows[0];
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      res.json({ user });
    } catch (err) {
      res.status(401).json({ error: "Invalid token" });
    }
  });

  // --- Auth Middleware ---

  const checkAdmin = (req: any, res: any, next: any) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const token = authHeader.split(" ")[1];
      const decoded = jsonwebtoken.verify(token, JWT_SECRET) as any;
      if (decoded.email !== "anandsagaidavid@gmail.com") {
        return res.status(403).json({ error: "Forbidden. Admin access required." });
      }
      req.user = decoded;
      next();
    } catch (err) {
      res.status(401).json({ error: "Invalid token" });
    }
  };

  const checkUser = async (req: any, res: any, next: any) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const token = authHeader.split(" ")[1];
      const decoded = jsonwebtoken.verify(token, JWT_SECRET) as any;
      const userRes = await db.execute({ sql: "SELECT id FROM users WHERE id = ?", args: [decoded.id] });
      if (!userRes.rows[0]) {
        return res.status(401).json({ error: "Session expired. Please sign in again." });
      }
      req.user = decoded;
      next();
    } catch (err) {
      res.status(401).json({ error: "Invalid token" });
    }
  };

  // --- Admin Endpoints ---

  app.get("/api/admin/users", checkAdmin, async (req, res) => {
    try {
      const usersRes = await db.execute("SELECT id, email, username, password_hash FROM users");
      res.json({ users: usersRes.rows });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.delete("/api/admin/users/:id", checkAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const parsedId = parseInt(id, 10);
      const result = await db.execute({ sql: "DELETE FROM users WHERE id = ?", args: [parsedId] });
      if (result.rowsAffected === 0) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json({ success: true });
    } catch (err) {
      console.error("Delete user error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // --- Worldwide Live Market Endpoints ---

  const POPULAR_GLOBAL_STOCKS = [
    { symbol: "RELIANCE.NS", name: "Reliance Industries Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "TCS.NS", name: "Tata Consultancy Services Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "HDFCBANK.NS", name: "HDFC Bank Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "INFY.NS", name: "Infosys Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "ICICIBANK.NS", name: "ICICI Bank Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "SBIN.NS", name: "State Bank of India", exchange: "NSE", type: "EQUITY" },
    { symbol: "BHARTIARTL.NS", name: "Bharti Airtel Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "ITC.NS", name: "ITC Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "LT.NS", name: "Larsen & Toubro Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "BAJFINANCE.NS", name: "Bajaj Finance Limited", exchange: "NSE", type: "EQUITY" },
    { symbol: "^NSEI", name: "NIFTY 50", exchange: "NSE", type: "INDEX" },
    { symbol: "^BSESN", name: "S&P BSE SENSEX", exchange: "BSE", type: "INDEX" },
    { symbol: "AAPL", name: "Apple Inc.", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "MSFT", name: "Microsoft Corporation", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "NVDA", name: "NVIDIA Corporation", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "GOOGL", name: "Alphabet Inc.", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "AMZN", name: "Amazon.com, Inc.", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "TSLA", name: "Tesla, Inc.", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "META", name: "Meta Platforms, Inc.", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "AMD", name: "Advanced Micro Devices, Inc.", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "NFLX", name: "Netflix, Inc.", exchange: "NASDAQ", type: "EQUITY" },
    { symbol: "^GSPC", name: "S&P 500", exchange: "NYSE", type: "INDEX" },
    { symbol: "^IXIC", name: "NASDAQ Composite", exchange: "NASDAQ", type: "INDEX" },
    { symbol: "BTC-USD", name: "Bitcoin USD", exchange: "CCC", type: "CRYPTOCURRENCY" },
    { symbol: "ETH-USD", name: "Ethereum USD", exchange: "CCC", type: "CRYPTOCURRENCY" },
    { symbol: "GC=F", name: "Gold Futures", exchange: "COMEX", type: "FUTURE" },
  ];

  function formatUpstreamError(err: any): string {
    const raw = String(err?.message || err || "Unknown error");
    if (raw.includes("<html") || raw.includes("<!doctype")) {
      const titleMatch = raw.match(/<title>(.*?)<\/title>/i);
      return titleMatch ? titleMatch[1] : "Upstream HTTP 500 HTML error";
    }
    return raw.slice(0, 200);
  }

  async function searchSymbolsResilient(q: string) {
    // 1. Primary: yahoo-finance2 search
    try {
      const results = await yahooFinance.search(q, { quotesCount: 12, newsCount: 0 });
      const mapped = (results?.quotes || [])
        .filter((item: any) => item && item.symbol && item.isYahooFinance !== false)
        .slice(0, 10)
        .map((item: any) => ({
          symbol: String(item.symbol),
          name: String(item.shortname || item.longname || item.symbol),
          exchange: String(item.exchDisp || item.exchange || "GLOBAL"),
          type: String(item.quoteType || "EQUITY"),
        }));
      if (mapped.length > 0) return mapped;
    } catch (err: any) {
      console.warn("Primary market search failed, trying fallback:", formatUpstreamError(err));
    }

    // 2. Fallback: direct Yahoo query2 JSON API (safe non-HTML parse)
    try {
      const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0&enableFuzzyQuery=true`;
      const json: any = await fetchJsonSafe(url);
      if (json) {
        const mapped = (json?.quotes || [])
          .filter((item: any) => item && item.symbol && item.isYahooFinance !== false)
          .slice(0, 10)
          .map((item: any) => ({
            symbol: String(item.symbol),
            name: String(item.shortname || item.longname || item.symbol),
            exchange: String(item.exchDisp || item.exchange || "GLOBAL"),
            type: String(item.quoteType || "EQUITY"),
          }));
        if (mapped.length > 0) return mapped;
      }
    } catch (err: any) {
      console.warn("Fallback query2 search failed:", formatUpstreamError(err));
    }

    // 3. Final offline/outage resilient fallback: match curated global symbols + direct ticker entry
    const ql = q.toLowerCase();
    const localMatches = POPULAR_GLOBAL_STOCKS.filter(
      (s) => s.symbol.toLowerCase().includes(ql) || s.name.toLowerCase().includes(ql)
    );
    if (localMatches.length > 0) return localMatches.slice(0, 10);

    // If user typed a ticker-like string, offer it directly so they can still load its chart
    if (/^[a-zA-Z0-9.\-^=]{1,15}$/.test(q)) {
      return [
        {
          symbol: q.toUpperCase(),
          name: `Direct Ticker (${q.toUpperCase()})`,
          exchange: "GLOBAL",
          type: "EQUITY",
        },
      ];
    }
    return [];
  }

  app.get("/api/market/search", checkUser, async (req, res) => {
    try {
      const q = String(req.query.q || "").trim();
      if (!q) return res.json({ quotes: [] });

      const cacheKey = q.toLowerCase();
      const cached = searchCache.get(cacheKey);
      if (cached && cached.expires > Date.now()) {
        return res.json({ quotes: cached.data });
      }

      const quotes = await searchSymbolsResilient(q);
      if (quotes.length > 0) {
        searchCache.set(cacheKey, { expires: Date.now() + 60_000, data: quotes });
      }
      res.json({ quotes });
    } catch (err: any) {
      console.warn("Market search unexpected error:", formatUpstreamError(err));
      res.json({ quotes: [] });
    }
  });

  app.get("/api/market/chart", checkUser, async (req, res) => {
    try {
      const symbol = String(req.query.symbol || "").trim();
      const rawInterval = String(req.query.interval || "1d").trim() as Timeframe;
      const allowed: Timeframe[] = ["5m", "15m", "1h", "1d", "1wk"];
      const interval: Timeframe = allowed.includes(rawInterval) ? rawInterval : "1d";

      if (!symbol) {
        return res.status(400).json({ error: "Symbol is required" });
      }

      const chartCacheKey = `${symbol.toUpperCase()}:${interval}`;
      const cachedChart = chartCache.get(chartCacheKey);
      if (cachedChart && cachedChart.expires > Date.now()) {
        return res.json(cachedChart.data);
      }

      const [{ meta, candles }, quoteRaw] = await Promise.all([
        fetchCandlesForSymbol(symbol, interval),
        yahooFinance.quote(symbol).catch(() => null),
      ]);

      if (candles.length === 0) {
        return res.status(404).json({ error: `No chart candles found for ${symbol} (${interval}). Try another timeframe.` });
      }

      const { indicators, snapshot } = computeAllIndicators(candles);
      const q: any = quoteRaw || {};
      const last = candles[candles.length - 1];
      const prevClose = Number(q.regularMarketPreviousClose ?? meta.chartPreviousClose ?? snapshot.previousClose ?? last.open);
      const livePrice = Number(q.regularMarketPrice ?? meta.regularMarketPrice ?? last.close);
      const change = Number(q.regularMarketChange ?? (livePrice - prevClose));
      const changePct = Number(q.regularMarketChangePercent ?? (prevClose > 0 ? (change / prevClose) * 100 : 0));

      const quote = {
        symbol: String(q.symbol || meta.symbol || symbol),
        name: String(q.longName || q.shortName || meta.longName || meta.shortName || symbol),
        exchange: String(q.fullExchangeName || q.exchange || meta.exchangeName || "GLOBAL"),
        currency: String(q.currency || meta.currency || "USD"),
        marketState: String(q.marketState || "REGULAR"),
        price: Math.round(livePrice * 10000) / 10000,
        change: Math.round(change * 10000) / 10000,
        changePercent: Math.round(changePct * 100) / 100,
        dayHigh: Number(q.regularMarketDayHigh ?? meta.regularMarketDayHigh ?? last.high),
        dayLow: Number(q.regularMarketDayLow ?? meta.regularMarketDayLow ?? last.low),
        previousClose: Math.round(prevClose * 10000) / 10000,
        volume: Number(q.regularMarketVolume ?? last.volume ?? 0),
        timestamp: Math.floor(Date.now() / 1000),
      };

      const payload = { quote, candles, indicators, snapshot, interval };
      chartCache.set(chartCacheKey, { expires: Date.now() + 10_000, data: payload });
      res.json(payload);
    } catch (err: any) {
      const msg = formatUpstreamError(err);
      console.warn("Market chart error:", msg);
      res.status(502).json({ error: `Unable to load chart data for ${req.query.symbol}. Please verify the ticker or try again.` });
    }
  });

  app.get("/api/market/quote", checkUser, async (req, res) => {
    try {
      const symbol = String(req.query.symbol || "").trim();
      if (!symbol) return res.status(400).json({ error: "Symbol is required" });

      const qCacheKey = symbol.toUpperCase();
      const cachedQ = quoteCache.get(qCacheKey);
      if (cachedQ && cachedQ.expires > Date.now()) {
        return res.json(cachedQ.data);
      }

      let q: any = await yahooFinance.quote(symbol).catch(() => null);
      if (!q || typeof q.regularMarketPrice !== "number") {
        const fallbackChart = await fetchJsonSafe(
          `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1m`
        );
        const meta = fallbackChart?.chart?.result?.[0]?.meta;
        if (meta && typeof meta.regularMarketPrice === "number") {
          q = {
            symbol: meta.symbol || symbol,
            shortName: meta.shortName || meta.longName || symbol,
            exchange: meta.exchangeName || "GLOBAL",
            currency: meta.currency || "USD",
            marketState: "REGULAR",
            regularMarketPrice: meta.regularMarketPrice,
            regularMarketPreviousClose: meta.chartPreviousClose ?? meta.previousClose ?? meta.regularMarketPrice,
            regularMarketDayHigh: meta.regularMarketDayHigh ?? meta.regularMarketPrice,
            regularMarketDayLow: meta.regularMarketDayLow ?? meta.regularMarketPrice,
            regularMarketVolume: meta.regularMarketVolume ?? 0,
          };
        }
      }

      if (!q || typeof q.regularMarketPrice !== "number") {
        return res.status(502).json({ error: "Failed to refresh live quote." });
      }

      const price = Number(q.regularMarketPrice ?? 0);
      const prevClose = Number(q.regularMarketPreviousClose ?? price);
      const change = Number(q.regularMarketChange ?? (price - prevClose));
      const changePct = Number(q.regularMarketChangePercent ?? (prevClose > 0 ? (change / prevClose) * 100 : 0));

      const payload = {
        quote: {
          symbol: String(q.symbol || symbol),
          name: String(q.longName || q.shortName || symbol),
          exchange: String(q.fullExchangeName || q.exchange || "GLOBAL"),
          currency: String(q.currency || "USD"),
          marketState: String(q.marketState || "REGULAR"),
          price: Math.round(price * 10000) / 10000,
          change: Math.round(change * 10000) / 10000,
          changePercent: Math.round(changePct * 100) / 100,
          dayHigh: Number(q.regularMarketDayHigh ?? price),
          dayLow: Number(q.regularMarketDayLow ?? price),
          previousClose: Math.round(prevClose * 10000) / 10000,
          volume: Number(q.regularMarketVolume ?? 0),
          timestamp: Math.floor(Date.now() / 1000),
        },
      };
      quoteCache.set(qCacheKey, { expires: Date.now() + 4_000, data: payload });
      res.json(payload);
    } catch (err: any) {
      console.warn("Market quote refresh skipped:", formatUpstreamError(err));
      res.status(502).json({ error: "Failed to refresh live quote." });
    }
  });

  // --- Gemini AI Live Stock Analysis Endpoint ---

  app.post("/api/analyze-stock", checkUser, async (req: any, res) => {
    try {
      const { symbol, timeframe = "1d", chartImage, stockName, currency, swingConfig } = req.body;
      if (!symbol) {
        return res.status(400).json({ error: "Stock symbol is required." });
      }

      const rawInterval = String(timeframe).trim() as Timeframe;
      const allowed: Timeframe[] = ["5m", "15m", "1h", "1d", "1wk"];
      const interval: Timeframe = allowed.includes(rawInterval) ? rawInterval : "1d";

      const parsedSwingConfig: SwingProV3Config = {
        fastLength: Math.max(2, Math.min(100, Number(swingConfig?.fastLength) || DEFAULT_SWING_PRO_CONFIG.fastLength)),
        slowLength: Math.max(5, Math.min(250, Number(swingConfig?.slowLength) || DEFAULT_SWING_PRO_CONFIG.slowLength)),
        rsiLength: Math.max(2, Math.min(50, Number(swingConfig?.rsiLength) || DEFAULT_SWING_PRO_CONFIG.rsiLength)),
        atrLength: Math.max(2, Math.min(50, Number(swingConfig?.atrLength) || DEFAULT_SWING_PRO_CONFIG.atrLength)),
        atrFactor: Math.max(0.5, Math.min(10, Number(swingConfig?.atrFactor) || DEFAULT_SWING_PRO_CONFIG.atrFactor)),
        pullbackLookback: Math.max(1, Math.min(30, Number(swingConfig?.pullbackLookback) || DEFAULT_SWING_PRO_CONFIG.pullbackLookback)),
        cooldown: Math.max(0, Math.min(50, Number(swingConfig?.cooldown ?? DEFAULT_SWING_PRO_CONFIG.cooldown))),
        useVolume: Boolean(swingConfig?.useVolume ?? DEFAULT_SWING_PRO_CONFIG.useVolume),
      };

      const [{ meta, candles }, quoteRaw] = await Promise.all([
        fetchCandlesForSymbol(symbol, interval),
        yahooFinance.quote(symbol).catch(() => null),
      ]);

      if (candles.length < 15) {
        return res.status(400).json({ error: "Not enough candle history to compute indicators and Fibonacci levels." });
      }

      const { snapshot } = computeAllIndicators(candles, parsedSwingConfig);
      const q: any = quoteRaw || {};
      const resolvedName = stockName || String(q.longName || q.shortName || meta.longName || meta.shortName || symbol);
      const resolvedCurrency = currency || String(q.currency || meta.currency || "USD");
      const livePrice = Number(q.regularMarketPrice ?? meta.regularMarketPrice ?? snapshot.currentPrice);

      const recentCandles = candles.slice(-45).map((c) => ({
        t: new Date(c.time * 1000).toISOString().slice(0, 16),
        o: c.open,
        h: c.high,
        l: c.low,
        c: c.close,
        v: c.volume,
      }));

      const sp = snapshot.swingProV3;
      const lastSigStr = sp.lastSignal
        ? `${sp.lastSignal.type} at ${sp.lastSignal.price} (${new Date(sp.lastSignal.time * 1000).toISOString().slice(0, 16)})`
        : "None";
      const curSigStr = sp.currentBarSignal
        ? `${sp.currentBarSignal.type} triggered on CURRENT latest bar at ${sp.currentBarSignal.price}`
        : "No new signal on latest bar";

      const analysisPrompt = `You are an elite global quantitative & technical market analyst combining Fibonacci Retracement methodology with institutional multi-indicator confluence and the NSE Daily Swing Pro V3 strategy.

Analyze the live stock data for ${resolvedName} (${symbol}) on the ${interval} timeframe (Currency: ${resolvedCurrency}, Current Live Price: ${livePrice}).

COMPUTED TECHNICAL INDICATORS (exact real values):
- RSI (${parsedSwingConfig.rsiLength}): ${snapshot.rsi14 ?? "N/A"} (${snapshot.rsiSignal})
- MACD (12, 26, 9): MACD=${snapshot.macd?.macd ?? "N/A"}, Signal=${snapshot.macd?.signal ?? "N/A"}, Histogram=${snapshot.macd?.histogram ?? "N/A"} (${snapshot.macd?.crossover ?? "NEUTRAL"})
- EMA ${parsedSwingConfig.fastLength}: ${snapshot.ema20 ?? "N/A"} | EMA ${parsedSwingConfig.slowLength}: ${snapshot.ema50 ?? "N/A"} | EMA 200: ${snapshot.ema200 ?? "N/A"} (Alignment: ${snapshot.emaAlignment})
- Supertrend (${parsedSwingConfig.atrLength}, ${parsedSwingConfig.atrFactor}): ${snapshot.supertrend ? `${snapshot.supertrend.value} (${snapshot.supertrend.bias})` : "N/A"}
- VWAP: ${snapshot.vwap ?? "N/A"} (Price is ${snapshot.priceVsVwap} VWAP)
- Volume: ${snapshot.volume} vs Volume SMA(20): ${snapshot.volumeSma20 ?? "N/A"} (Ratio: ${snapshot.volumeRatio ?? "N/A"}x)
- ATR (14): ${snapshot.atr14 ?? "N/A"}
- Candidate 80-bar Swing Low: ${snapshot.swingLow.price} | Swing High: ${snapshot.swingHigh.price} | Swing Bars: ${snapshot.swingDurationBars}
- NSE DAILY SWING PRO V3 STRATEGY SIGNALS (EMA ${parsedSwingConfig.fastLength}/${parsedSwingConfig.slowLength} pullback + recovery + RSI/MACD momentum + Supertrend exit, Volume Filter=${parsedSwingConfig.useVolume ? "ON" : "OFF"}):
  * Strategy Position State (inTrade): ${sp.inTrade ? "ACTIVE LONG POSITION (inTrade=true)" : "FLAT / AWAITING ENTRY (inTrade=false)"}
  * Latest Bar Signal: ${curSigStr}
  * Most Recent Historical Signal: ${lastSigStr}
  * Window Signal Counts: ${sp.totalBuys} BUY, ${sp.totalStrongBuys} STRONG BUY, ${sp.totalSells} SELL

RECENT 45 OHLCV CANDLES (oldest to newest):
${JSON.stringify(recentCandles)}

STRICT RULES:
1. Determine dominant trend: "UPTREND", "DOWNTREND", or "SIDEWAYS". Set "tradable": false ONLY if strictly flat/choppy sideways with no valid Fibonacci swing; otherwise set "tradable": true.
2. Pick the most recent COMPLETED swing move (A = origin of swing, B = termination of swing):
   - UPTREND: A = Swing Low, B = Swing High.
   - DOWNTREND: A = Swing High, B = Swing Low.
3. Combine Fibonacci Retracement (23.6%, 38.2%, 50%, 61.8%, 78.6%) with ALL 6 indicators (RSI, MACD, EMA 20/50/200, Supertrend, VWAP, Volume SMA) AND the NSE Daily Swing Pro V3 BUY / STRONG BUY / SELL state to produce:
   - "exactBuyPrice": The single exact optimal price at which the client should BUY this stock (aligned with Fibonacci support/retracement, EMA ${parsedSwingConfig.fastLength} recovery pullback, VWAP/Supertrend confluence, and Swing Pro V3 BUY/STRONG BUY criteria), plus a clear "triggerCondition" explaining when to execute, and "confidence" (HIGH/MEDIUM/LOW).
   - "exactSellPrice": The single exact optimal price at which the client should SELL/book profits (MUST be strictly higher than Current Live Price ${livePrice}; aligned with 0% swing high, 127.2% Fib extension, or overhead resistance), plus a clear "triggerCondition" and positive "expectedGain" percentage string.
   - "buyZone": 38.2% to 50% Fibonacci accumulation zone.
   - "stopLoss": Exact invalidation price beyond 61.8% Golden Ratio / Supertrend flip.
   - "targets": Up to 3 ascending profit targets (Target 1, Target 2, Target 3 — AT MOST 3 targets), EVERY target price MUST be strictly higher than Today's Live Price (${livePrice}) with positive "+X.XX%" gain and expected time period. Never return a target price equal to or below ${livePrice}.
   - "holdUntil": Key trailing support/resistance price and condition (incorporating Swing Pro V3 trailing Supertrend / EMA ${parsedSwingConfig.fastLength}/${parsedSwingConfig.slowLength} crossunder exit logic).
   - "indicatorSignals": Concise technical reading for each of the 6 indicators ("rsi", "macd", "emaAlignment", "supertrend", "vwap", "volumeSma", and "overallBias") explicitly referencing the Swing Pro V3 signal state where relevant.
   - "supportResistance": 3-5 key horizontal Support & Resistance levels derived from candle pivots, EMAs, VWAP, and Supertrend.
   - "analysis": "character", "confluence" (mentioning Swing Pro V3 BUY/STRONG BUY/SELL & Fibonacci confluence), "recommendation" ("BUY", "SELL", "WAIT", or "AVOID"), and "summary".
4. Return ONLY valid JSON matching the schema.`;

      const lastBarTime = candles[candles.length - 1]?.time ?? 0;
      const cacheKey = `${symbol.toUpperCase()}:${interval}:${JSON.stringify(parsedSwingConfig)}:${lastBarTime}:${sp.lastSignal?.type ?? "NONE"}:${sp.lastSignal?.time ?? 0}`;
      const cacheTtlMs = interval === "5m" ? 60_000 : interval === "15m" ? 90_000 : 180_000;

      let calibrated: AnalysisResult | null = null;
      const cachedEntry = stockAnalysisCache.get(cacheKey);
      if (cachedEntry && cachedEntry.expires > Date.now()) {
        const cloned: AnalysisResult = JSON.parse(JSON.stringify(cachedEntry.result));
        cloned.stockInfo = {
          ...cloned.stockInfo,
          name: resolvedName,
          symbol,
          currency: resolvedCurrency,
          timeframe: interval.toUpperCase(),
          currentPrice: livePrice,
        };
        calibrated = recalculateFibonacciAndTradeSetup(cloned);
      } else {
        let pendingPromise = inFlightStockAnalyses.get(cacheKey);
        if (!pendingPromise) {
          pendingPromise = (async () => {
            const rawText = await callGeminiWithFallback(
              [{ role: "user", parts: [{ text: analysisPrompt }] }],
              true
            );
            if (!rawText) {
              const emptyErr: any = new Error("Gemini returned an empty response. Please try again.");
              emptyErr.status = 502;
              throw emptyErr;
            }
            const match = rawText.match(/\{[\s\S]*\}/);
            if (!match) {
              const parseErr: any = new Error("Unable to parse AI analysis JSON.");
              parseErr.status = 502;
              throw parseErr;
            }
            const parsed: AnalysisResult = JSON.parse(match[0]);
            parsed.stockInfo = {
              name: resolvedName,
              symbol,
              currency: resolvedCurrency,
              timeframe: interval.toUpperCase(),
              currentPrice: livePrice,
            };
            const result = recalculateFibonacciAndTradeSetup(parsed);
            if (stockAnalysisCache.size >= 200) {
              const oldestKey = stockAnalysisCache.keys().next().value;
              if (oldestKey) stockAnalysisCache.delete(oldestKey);
            }
            stockAnalysisCache.set(cacheKey, { expires: Date.now() + cacheTtlMs, result });
            return result;
          })();
          inFlightStockAnalyses.set(cacheKey, pendingPromise);
        }

        try {
          calibrated = await pendingPromise;
        } finally {
          if (inFlightStockAnalyses.get(cacheKey) === pendingPromise) {
            inFlightStockAnalyses.delete(cacheKey);
          }
        }
      }

      const imageToSave = typeof chartImage === "string" && chartImage.startsWith("data:image/") ? chartImage : "";
      const historyDedupeKey = `${req.user.id}:${cacheKey}`;
      const existingHistory = recentHistoryDedupe.get(historyDedupeKey);

      let historyId: number;
      if (existingHistory && existingHistory.expires > Date.now()) {
        historyId = existingHistory.historyId;
      } else {
        const insertRes = await db.execute({
          sql: `INSERT INTO history (
            user_id, symbol, stock_name, timeframe, mode, currency,
            current_price, exact_buy_price, exact_sell_price, trend, recommendation, image, analysis
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            req.user.id,
            symbol,
            resolvedName,
            interval.toUpperCase(),
            "search",
            resolvedCurrency,
            livePrice,
            calibrated.tradeSetup?.exactBuyPrice?.price ?? null,
            calibrated.tradeSetup?.exactSellPrice?.price ?? null,
            calibrated.trend || "UPTREND",
            calibrated.analysis?.recommendation || "WAIT",
            imageToSave,
            JSON.stringify(calibrated),
          ],
        });
        historyId = Number(insertRes.lastInsertRowid);
        recentHistoryDedupe.set(historyDedupeKey, { expires: Date.now() + 30_000, historyId });
      }

      res.json({
        result: calibrated,
        historyId,
      });
    } catch (error: any) {
      const info = parseGeminiErrorInfo(error);
      if (info.is429) {
        const retryAfter = Number(error?.retryAfterSeconds || info.retryAfterSeconds || 15);
        console.warn(`Gemini Stock Analysis rate-limited (429): retry in ${retryAfter}s`);
        return res.status(429).json({
          error: `AI rate limit reached (free tier allows up to 5 requests/minute). Please wait ${retryAfter}s before retrying, or upgrade your Gemini API key in Settings > Secrets for higher limits.`,
          code: "RATE_LIMIT",
          retryAfterSeconds: retryAfter,
        });
      }
      if (info.is503) {
        console.warn("Gemini Stock Analysis temporarily unavailable (503)");
        return res.status(503).json({
          error: "The AI model is currently experiencing high demand. Please try again shortly.",
        });
      }
      if (info.isAuthError) {
        console.warn("Gemini Stock Analysis auth/key issue:", info.cleanMessage);
        return res.status(403).json({
          error: "Gemini API key error or insufficient permissions. Please verify your API key in Settings > Secrets.",
        });
      }
      console.error("Gemini Stock Analysis Error:", info.cleanMessage);
      const status = Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 500;
      res.status(status).json({ error: info.cleanMessage || "An unexpected error occurred during stock analysis." });
    }
  });

  // --- Optional Screenshot Upload Vision Endpoint (Preserved & Upgraded) ---

  app.post("/api/analyze", checkUser, async (req: any, res) => {
    try {
      const { b64, mt, prompt } = req.body;
      if (!b64 || !mt || !prompt) {
        return res.status(400).json({ error: "Image payload and prompt are required." });
      }

      const visionKey = `${mt}:${b64.length}:${b64.slice(0, 48)}:${b64.slice(-48)}`;
      let pendingVision = inFlightVisionAnalyses.get(visionKey);
      if (!pendingVision) {
        pendingVision = callGeminiWithFallback(
          [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType: mt, data: b64 } },
                { text: prompt },
              ],
            },
          ],
          false
        );
        inFlightVisionAnalyses.set(visionKey, pendingVision);
      }

      let resultText = "";
      try {
        resultText = await pendingVision;
      } finally {
        if (inFlightVisionAnalyses.get(visionKey) === pendingVision) {
          inFlightVisionAnalyses.delete(visionKey);
        }
      }

      let parsedMeta: Partial<AnalysisResult> | null = null;
      try {
        const match = resultText.match(/\{[\s\S]*\}/);
        if (match) {
          parsedMeta = recalculateFibonacciAndTradeSetup(JSON.parse(match[0]));
        }
      } catch {
        // Keep raw resultText fallback
      }

      if (resultText && req.user && req.user.id) {
        const imageStr = `data:${mt};base64,${b64}`;
        const finalJsonStr = parsedMeta ? JSON.stringify(parsedMeta) : resultText;
        await db.execute({
          sql: `INSERT INTO history (
            user_id, symbol, stock_name, timeframe, mode, currency,
            current_price, exact_buy_price, exact_sell_price, trend, recommendation, image, analysis
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            req.user.id,
            parsedMeta?.stockInfo?.symbol || parsedMeta?.stockInfo?.name || "CHART",
            parsedMeta?.stockInfo?.name || "Uploaded Chart",
            parsedMeta?.stockInfo?.timeframe || "1D",
            "upload",
            parsedMeta?.stockInfo?.currency || "INR",
            parsedMeta?.stockInfo?.currentPrice ?? null,
            parsedMeta?.tradeSetup?.exactBuyPrice?.price ?? null,
            parsedMeta?.tradeSetup?.exactSellPrice?.price ?? null,
            parsedMeta?.trend || null,
            parsedMeta?.analysis?.recommendation || null,
            imageStr,
            finalJsonStr,
          ],
        });
      }

      res.json({ text: parsedMeta ? JSON.stringify(parsedMeta) : resultText });
    } catch (error: any) {
      const info = parseGeminiErrorInfo(error);
      if (info.is429) {
        const retryAfter = Number(error?.retryAfterSeconds || info.retryAfterSeconds || 15);
        console.warn(`Gemini Vision API rate-limited (429): retry in ${retryAfter}s`);
        return res.status(429).json({
          error: `AI rate limit reached (free tier allows up to 5 requests/minute). Please wait ${retryAfter}s before retrying, or upgrade your Gemini API key in Settings > Secrets for higher limits.`,
          code: "RATE_LIMIT",
          retryAfterSeconds: retryAfter,
        });
      }
      if (info.is503) {
        console.warn("Gemini Vision API temporarily unavailable (503)");
        return res.status(503).json({
          error: "The AI model is currently experiencing high demand. Please try again in a few moments.",
        });
      }
      if (info.isAuthError) {
        console.warn("Gemini Vision API auth/key issue:", info.cleanMessage);
        return res.status(403).json({
          error: "Gemini API key error or insufficient permissions. Please verify your API key in Settings > Secrets.",
        });
      }
      console.error("Gemini Vision API Error:", info.cleanMessage);
      res.status(500).json({ error: info.cleanMessage || "An unexpected error occurred while analyzing the image." });
    }
  });

  // --- History Endpoints ---

  app.get("/api/history", checkUser, async (req: any, res) => {
    try {
      const historyRes = await db.execute({
        sql: `SELECT id, symbol, stock_name, timeframe, mode, currency, current_price,
                     exact_buy_price, exact_sell_price, trend, recommendation, image, analysis, timestamp
              FROM history
              WHERE user_id = ?
              ORDER BY timestamp DESC, id DESC`,
        args: [req.user.id],
      });
      res.json({ history: historyRes.rows });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.delete("/api/history/:id", checkUser, async (req: any, res) => {
    try {
      const parsedId = parseInt(req.params.id, 10);
      const result = await db.execute({
        sql: "DELETE FROM history WHERE id = ? AND user_id = ?",
        args: [parsedId, req.user.id],
      });
      if (result.rowsAffected === 0) {
        return res.status(404).json({ error: "History entry not found" });
      }
      res.json({ success: true });
    } catch (err) {
      console.error("Delete history error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // --- Documentation Endpoints ---
  app.get("/documentation.pdf", (req, res) => {
    const pdfPath = fs.existsSync(path.join(process.cwd(), "public", "documentation.pdf"))
      ? path.join(process.cwd(), "public", "documentation.pdf")
      : path.join(process.cwd(), "documentation.pdf");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="FibTracer_Documentation.pdf"');
    res.sendFile(pdfPath);
  });

  app.get("/api/documentation/download", (req, res) => {
    const pdfPath = fs.existsSync(path.join(process.cwd(), "public", "documentation.pdf"))
      ? path.join(process.cwd(), "public", "documentation.pdf")
      : path.join(process.cwd(), "documentation.pdf");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="FibTracer_Documentation.pdf"');
    res.sendFile(pdfPath);
  });

  app.get(["/documentation", "/documentation.html"], (req, res) => {
    const htmlPath = path.join(process.cwd(), "public", "documentation.html");
    res.setHeader("Content-Type", "text/html; charset=UTF-8");
    res.sendFile(htmlPath);
  });

  app.get("/documentation.md", (req, res) => {
    const mdPath = path.join(process.cwd(), "documentation.md");
    res.setHeader("Content-Type", "text/markdown; charset=UTF-8");
    res.sendFile(mdPath);
  });

  // Ensure API routes never fall through to Vite/HTML SPA fallback or Express HTML error pages
  app.all("/api/*", (req, res) => {
    res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.path}` });
  });

  app.use((err: any, req: any, res: any, next: any) => {
    if (res.headersSent) return next(err);
    const status = Number(err?.status || err?.statusCode || 500);
    if (req.path?.startsWith("/api/") || err?.type === "entity.too.large" || err instanceof SyntaxError) {
      const msg =
        err?.type === "entity.too.large"
          ? "Request payload is too large. Please compress or resize the image."
          : err instanceof SyntaxError
            ? "Invalid JSON request body."
            : err?.message || "Internal server error";
      return res.status(status).json({ error: msg });
    }
    next(err);
  });

export default app;

async function startLocalServer() {
  try {
    await getDbReady();
  } catch (err) {
    console.error("Failed to initialize database tables:", err);
  }

  const PORT = resolveServerPort();

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const disableHmr = process.env.DISABLE_HMR === "true" || Boolean(process.env.CONTROL_PLANE_PORT);
    const vite = await createViteServer({
      server: disableHmr
        ? { middlewareMode: true, hmr: false, ws: false }
        : { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
  server.on("error", (err: any) => {
    console.error(`HTTP server failed on port ${PORT}:`, err?.message || err);
  });
}

if (!isServerless) {
  startLocalServer();
}
